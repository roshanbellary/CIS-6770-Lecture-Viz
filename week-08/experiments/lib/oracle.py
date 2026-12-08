"""
oracle.py --- Week 1 starter code for the {sample, logprob, conditional} oracle wrapper.

This module is the one-time "infrastructure tax" the course pays in Week 1: a thin
wrapper around a local model server that exposes exactly the oracle types the term's
theory is stated in terms of:

    - sample(...)                    -- sample access
    - logprob(...)                   -- query / evaluation access (score a given
                                         completion, or read the full next-token dist.)
    - next_token_distribution(...)   -- query access, single step, used for the
                                         Week 1 "exact appetizer"
    - ConditionalOracle (stub)       -- conditional / prefix access, filled in for
                                         Week 4; present now so the interface is stable

BACKEND: Ollama's *native* API, not its OpenAI-compatible layer.
  Two things were checked before landing here:
    1. Ollama's OpenAI-compatible endpoints (/v1/completions, /v1/chat/completions)
       do not support `logprobs` -- confirmed against current Ollama docs, and a
       request to add it (github.com/ollama/ollama/issues/16117) was closed by the
       maintainers as "not planned."
    2. Ollama's own native endpoint, /api/generate, DOES support logprobs directly
       (`"logprobs": true`, `"top_logprobs": N` in the request; a `logprobs` array
       in the response, one entry per generated token, each with the token's own
       logprob and, optionally, its top-N alternatives).
  So this module talks to Ollama's native /api/generate over plain HTTP (via the
  `requests` library) instead of the `openai` package. Nothing here needs vLLM or any
  non-Mac-friendly setup -- Ollama runs natively and well on Apple Silicon.

  Setup (once): install Ollama, then
      ollama pull gemma3:4b
  The server listens at http://localhost:11434 by default; no separate "start" step
  is normally needed beyond having the Ollama app/service running.

Design choices, and why:
  - Every request sets "stream": false, so each call returns one consolidated JSON
    object rather than a stream of partial chunks -- simpler for a teaching wrapper.
  - `sample` calls /api/generate once per completion requested (Ollama's native API
    has no "n" parameter for "give me n independent completions" the way OpenAI's
    does), and reuses the per-token logprobs the server already computed while
    generating -- no separate scoring call needed for the Week 1 lab.
  - Pins model, temperature, and seed in one place (Config) per the course's
    reproducibility contract -- change these deliberately, not implicitly.

Known limitations (flag to students, see lab spec):
  - `next_token_distribution` returns only the top `top_k` candidates (max 20).
    If the true next-token distribution has meaningful mass outside the top 20,
    the "exact" single-step entropy in the lab becomes a *lower bound*, not an
    exact value -- report the captured probability mass alongside the entropy
    number, and say explicitly if it's less than 1.
  - `logprob(prompt, completion)` (scoring a FIXED, already-known completion) has no
    direct one-call equivalent in Ollama's native API (no "echo" / teacher-forcing
    mode). This module approximates it by forcing one token at a time and reading
    that token's logprob off the top-k candidate list -- which only works if each
    successive piece of `completion` actually appears among the top `top_logprobs`
    candidates at that position. It raises a clear error rather than silently
    guessing when that fails. This is fine for short, clean-domain completions
    (a digit, a category label -- the kind Weeks 2+ labs use) and is also
    noticeably more expensive (one HTTP call per token) than the single-call
    scoring vLLM's `echo` mode would give you -- a first taste of the "rare/awkward
    event costs more to pin down" theme that recurs all term.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Dict, List, Optional, Sequence, Tuple

import requests


# --------------------------------------------------------------------------- #
# Configuration -- pin these once, per the course's reproducibility contract.
# --------------------------------------------------------------------------- #

@dataclass
class Config:
    base_url: str = "http://localhost:11434"        # Ollama's default local address
    model: str = "gemma3:4b"                         # pin the exact tag; change deliberately
    temperature: float = 1                         # sample at T=1 (see lecture gotcha)
    seed: Optional[int] = 0                          # pin for reproducibility
    max_tokens: int = 256                            # maps to Ollama's `num_predict`
    top_logprobs: int = 20                           # Ollama's native cap is 20


# --------------------------------------------------------------------------- #
# Core oracle wrapper
# --------------------------------------------------------------------------- #

@dataclass
class Completion:
    text: str
    token_logprobs: List[float]     # per-token logprob, in generation order
    tokens: List[str]

    @property
    def total_logprob(self) -> float:
        """Sum of per-token logprobs = log p(x) under the chain rule."""
        return sum(self.token_logprobs)

    @property
    def self_information(self) -> float:
        """-log p(x); the Week 1 lab's per-sample estimator of H(p)."""
        return -self.total_logprob


class Oracle:
    """
    The {sample, logprob} wrapper, talking to Ollama's native /api/generate.
    One instance per (model, config) pin.
    """

    def __init__(self, config: Config):
        self.config = config

    # ---- Low-level HTTP call -------------------------------------------- #

    def _generate(
        self,
        prompt: str,
        num_predict: int,
        logprobs: bool,
        top_logprobs: Optional[int] = None,
        temperature: Optional[float] = None,
        stop: Optional[Sequence[str]] = None,
    ) -> dict:
        payload = {
            "model": self.config.model,
            "prompt": prompt,
            "stream": False,
            "logprobs": logprobs,
            "options": {
                "temperature": (
                    temperature if temperature is not None else self.config.temperature
                ),
                "seed": self.config.seed,
                "num_predict": num_predict,
                "top_p": 1.0,
                "top_k": 0,
                "min_p": 0,
                "repeat_penalty": 1.0
            },
        }
        if top_logprobs is not None:
            payload["top_logprobs"] = top_logprobs
        if stop:
            payload["options"]["stop"] = list(stop)

        resp = requests.post(f"{self.config.base_url}/api/generate", json=payload)
        resp.raise_for_status()
        # Increment Seed after query
        if self.config.seed is not None:
            self.config.seed += 1
        return resp.json()

    # ---- Sample access -------------------------------------------------- #

    def sample(
        self,
        prompt: str,
        n: int = 1,
        temperature: Optional[float] = None,
        max_tokens: Optional[int] = None,
        stop: Optional[Sequence[str]] = None,
    ) -> List[Completion]:
        """
        Draw n i.i.d. completions from p(. | prompt). Ollama's native API has no
        built-in "n" parameter, so this issues n separate calls. Reuses the
        per-token logprobs the server reports *while generating* -- don't re-score
        via `logprob` unless you're doing the correctness check the lab spec
        suggests.
        """
        out = []
        for _ in range(n):
            data = self._generate(
                prompt,
                num_predict=max_tokens or self.config.max_tokens,
                logprobs=True,
                temperature=temperature,
                stop=stop,
            )
            
            entries = data.get("logprobs") or []
            out.append(
                Completion(
                    text=data.get("response", ""),
                    token_logprobs=[e["logprob"] for e in entries],
                    tokens=[e["token"] for e in entries],
                )
            )
        return out

    # ---- Query / evaluation access --------------------------------------- #

    def next_token_distribution(
        self, prompt: str, top_k: Optional[int] = None
    ) -> List[Tuple[str, float]]:
        """
        Return (token, probability) pairs for the next-token distribution given
        `prompt` -- the top `top_k` candidates by probability (Ollama's native cap
        is 20). See the module-level caveat: if the true distribution has real mass
        outside the top `top_k`, this is a lower bound on the true distribution,
        not the exact thing. Always check `sum(p for _, p in dist)` and report the
        gap from 1.0 alongside any entropy computed from this list.
        """
        top_k = top_k or self.config.top_logprobs
        data = self._generate(
            prompt,
            num_predict=1,
            logprobs=True,
            top_logprobs=top_k,
            temperature=1.0,
        )
        entries = data.get("logprobs") or []
        if not entries:
            return []
        candidates = entries[0].get("top_logprobs") or []
        # include the actually-sampled token too, in case it's not repeated in
        # top_logprobs by the server
        candidates = candidates + [entries[0]]
        seen = {}
        for c in candidates:
            seen[c["token"]] = c["logprob"]
        return sorted(
            ((tok, math.exp(lp)) for tok, lp in seen.items()),
            key=lambda kv: -kv[1],
        )

    @staticmethod
    def entropy_from_distribution(dist: List[Tuple[str, float]]) -> float:
        """H = -sum p_i log p_i, given (token, prob) pairs. Exact only if `dist`
        covers the full vocabulary mass -- see caveat on next_token_distribution."""
        return -sum(p * math.log(p) for _, p in dist if p > 0)

    def logprob(
        self, prompt: str, completion: str, top_logprobs: Optional[int] = None
    ) -> Completion:
        """
        Best-effort score of a FIXED, already-known completion under the model,
        via forced one-token-at-a-time decoding (see module docstring for why this
        isn't a single call). Raises ValueError if some piece of `completion`
        doesn't appear among the candidates returned at that position -- this is
        meant to fail loudly, not silently mis-score.
        """
        top_logprobs = top_logprobs or self.config.top_logprobs
        running_prompt = prompt
        remaining = completion
        token_logprobs: List[float] = []
        tokens_used: List[str] = []

        while remaining:
            data = self._generate(
                running_prompt,
                num_predict=1,
                logprobs=True,
                top_logprobs=top_logprobs,
                temperature=0.0,
            )
            entries = data.get("logprobs") or []
            if not entries:
                raise ValueError("Server returned no logprobs for a 1-token generation.")
            sampled = entries[0]
            candidates = (sampled.get("top_logprobs") or []) + [sampled]

            match = None
            for cand in sorted(candidates, key=lambda c: -len(c["token"])):
                tok = cand["token"]
                if tok and remaining.startswith(tok):
                    match = cand
                    break

            if match is None:
                raise ValueError(
                    f"Could not resolve the next token for remaining completion "
                    f"{remaining!r} within top_logprobs={top_logprobs}. Try a "
                    f"larger top_logprobs, or a cleaner-tokenized completion "
                    f"(this is the same rare/awkward-token cost the course keeps "
                    f"coming back to)."
                )

            token_logprobs.append(match["logprob"])
            tokens_used.append(match["token"])
            running_prompt += match["token"]
            remaining = remaining[len(match["token"]):]

        return Completion(text=completion, token_logprobs=token_logprobs, tokens=tokens_used)


# --------------------------------------------------------------------------- #
# Estimators -- reusable across the whole term.
# --------------------------------------------------------------------------- #

def median_of_means(values: Sequence[float], num_blocks: int) -> float:
    """
    Median-of-means estimator (Week 1, Theorem 1). Splits `values` into
    `num_blocks` contiguous blocks, averages each, returns the median of the block
    means. Caller is responsible for choosing num_blocks = O(log(1/delta)) and
    len(values) / num_blocks = O(1/eps^2) per the lecture's sample-size derivation.
    """
    m = len(values)
    if num_blocks > m:
        raise ValueError("num_blocks cannot exceed number of samples")
    block_size = m // num_blocks
    block_means = []
    for j in range(num_blocks):
        block = values[j * block_size : (j + 1) * block_size]
        block_means.append(sum(block) / len(block))
    block_means.sort()
    mid = len(block_means) // 2
    if len(block_means) % 2 == 1:
        return block_means[mid]
    return 0.5 * (block_means[mid - 1] + block_means[mid])


def self_information_entropy_estimate(
    oracle: Oracle, prompt: str, num_samples: int, num_blocks: int
) -> dict:
    """
    Week 1 lab, Part 2: estimate H(p) for the model's full-sequence distribution
    given `prompt`, via both the plain empirical mean and median-of-means over
    Y_i = -log p(x_i).

    Returns a dict with both estimates, the per-sample values (for variance /
    varentropy reporting), and the achieved sample count -- everything the lab
    writeup asks for.
    """
    completions = oracle.sample(prompt, n=num_samples,max_tokens=10)
    ys = [c.self_information for c in completions]

    plain_mean = sum(ys) / len(ys)
    mom = median_of_means(ys, num_blocks=num_blocks)


    return {
        "num_samples": num_samples,
        "plain_mean_entropy": plain_mean,
        "median_of_means_entropy": mom,
        "raw_values": ys,
    }


# --------------------------------------------------------------------------- #
# Conditional access -- STUB for Week 4. Present now so the interface is
# stable; do not implement yet (prefix-conditioning design is still open,
# see the syllabus's "Open Design Decisions").
# --------------------------------------------------------------------------- #

class ConditionalOracle:
    """
    Placeholder for Week 4 (conditional sampling / prefix-conditioning).
    Intentionally unimplemented: the exact construction (fixed generation order,
    per-step constrained decoding vs. global rejection, etc.) is still an open
    design question. Keeping the class here now means later labs can import a
    stable name without a breaking refactor once it's resolved.
    """

    def __init__(self, oracle: Oracle):
        self.oracle = oracle

    def sample_conditional(self, template: str, fixed_prefix_fields: dict):
        raise NotImplementedError(
            "Conditional sampling is a Week 4 open design question -- see the "
            "syllabus's Open Design Decisions section before implementing."
        )


if __name__ == "__main__":
    # Minimal smoke test -- requires `ollama pull gemma3:4b` and Ollama running.
    cfg = Config()
    oracle = Oracle(cfg)

    prompt = " "
    dist = oracle.next_token_distribution(prompt)
    mass = sum(p for _, p in dist)
    print(f"Top-{len(dist)} next-token mass captured: {mass:.3f}")
    print(f"Top-k entropy (lower bound if mass < 1): "
          f"{Oracle.entropy_from_distribution(dist):.3f}")
