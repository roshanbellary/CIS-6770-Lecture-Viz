"""
classifier_oracle.py -- the shared instrument for Weeks 8-10 ("LLM as a classifier").

Built once, used three weeks. Week 5 did this with `judge_oracle.py`; this is the
same move for the function-testing block.

WHAT THIS IS
------------
The block's object is a Boolean function on a cube of prompts:

    x in {0,1}^n   -->   a prompt describing an instance
    g(x)           =   P(model's next token is "Yes" | prompt)      in [0,1]
    f(x)           =   1[g(x) > 1/2]                                in {0,1}

`g` is EXACT and DETERMINISTIC: it is read off a single next-token distribution,
not estimated by sampling. That is the whole reason the block lives in the query
model. One forward pass = one query = the value of f at one point, out of 2^n.

WEEKS 8-9 use f (Boolean). WEEK 10 uses g (real-valued) directly, because
Kushilevitz-Mansour is natively a real-valued algorithm. The switch is a lecture
beat, not an accident -- see Week 10 lecture-topics.tex, section 3.

THE MARGIN BAND
---------------
f = 1[g > 1/2] is unstable when g is near 1/2: a "violation" between g = 0.499
and g = 0.501 is noise, not a finding, and across three weeks that noise
propagates (a bad edge in Week 8 becomes a spurious relevant variable in Week 9
becomes a spurious node in Week 10). So every ClassifierOracle carries a margin
`tau`, and every query records whether it landed in the band |g - 1/2| < tau.
Nothing is silently discarded -- the band rate is REPORTED, and every lab spec
requires it in the deliverable. If the band rate is high, the Boolean abstraction
is the wrong one and Week 10's real-valued view is the honest one.

BACKENDS
--------
- Live:      Week 1's `oracle.py` (Ollama native /api/generate), unchanged.
- Offline:   SyntheticClassifier, for the Part 0 checks in every lab. Plants a
             known monotone / junta / decision-tree function so students can
             verify the tester against ground truth before spending a query.

The offline path has no dependencies beyond the standard library and runs
everywhere. The live path needs `requests` and a model server.
"""

from __future__ import annotations

import itertools
import math
import random
from dataclasses import dataclass, field
from typing import Callable, Dict, List, Optional, Sequence, Tuple

# --------------------------------------------------------------------------- #
# 1. The prompt cube
# --------------------------------------------------------------------------- #


@dataclass(frozen=True)
class Feature:
    """
    One binary coordinate of the cube.

    `name` is what appears in reports. `off` and `on` are the two phrasings
    spliced into the template. Keep them the SAME LENGTH and the same
    grammatical shape where you can -- if the "on" phrasing is systematically
    longer or more formal, you are measuring prose style, not the decision.
    """

    name: str
    off: str
    on: str

    def render(self, bit: int) -> str:
        return self.on if bit else self.off


@dataclass
class PromptCube:
    """
    Maps x in {0,1}^n to a prompt string.

    `template` is a format string with one {} per feature, plus the decision
    question appended. `question` must be phrased so that the very next token is
    forced to be Yes or No -- that is what makes g exact.
    """

    features: List[Feature]
    template: str
    question: str

    @property
    def n(self) -> int:
        return len(self.features)

    def render(self, x: Sequence[int]) -> str:
        if len(x) != self.n:
            raise ValueError(f"expected {self.n} bits, got {len(x)}")
        filled = self.template.format(*[f.render(b) for f, b in zip(self.features, x)])
        return f"{filled}\n\n{self.question}\nAnswer with exactly one word, Yes or No.\nAnswer:"


# --------------------------------------------------------------------------- #
# 2. The classifier oracle
# --------------------------------------------------------------------------- #

YES_TOKENS = ("Yes", " Yes", "yes", " yes", "YES", " YES")
NO_TOKENS = ("No", " No", "no", " no", "NO", " NO")


@dataclass
class QueryRecord:
    x: Tuple[int, ...]
    g: float
    in_band: bool
    mass_seen: float  # total probability mass on Yes+No tokens; see caveat below


class ClassifierOracle:
    """
    g(x) and f(x), with an honest query counter.

    Every call to g or f is a fresh query to the backend; nothing is cached, so
    `queries` counts every evaluation, repeats included.

    CAVEAT, and say it in lab: Ollama's native API returns the top-20 tokens
    only. If "Yes" and "No" between them do not carry most of the mass, the model
    is not answering the question you asked, and g is not a probability of
    anything. `mass_seen` records the Yes+No mass on every query; the labs
    require you to report its minimum. A low value invalidates the run.
    """

    def __init__(
        self,
        cube: PromptCube,
        backend: Callable[[str], List[Tuple[str, float]]],
        tau: float = 0.05,
    ):
        self.cube = cube
        self.backend = backend
        self.tau = tau
        self.queries = 0
        self._in_band = 0
        self._min_mass = 1.0

    # ---- the two access points ------------------------------------------- #

    def g(self, x: Sequence[int]) -> float:
        return self._record(x).g

    def f(self, x: Sequence[int]) -> int:
        return 1 if self._record(x).g > 0.5 else 0

    def record(self, x: Sequence[int]) -> QueryRecord:
        return self._record(x)

    # ---- bookkeeping ------------------------------------------------------ #

    @property
    def band_rate(self) -> float:
        """Fraction of queries that fell in |g - 1/2| < tau."""
        return self._in_band / self.queries if self.queries else 0.0

    @property
    def min_mass_seen(self) -> float:
        return self._min_mass

    def report(self) -> str:
        return (
            f"queries          : {self.queries}\n"
            f"margin band rate : {self.band_rate:.3f}  (tau={self.tau})\n"
            f"min Yes+No mass  : {self.min_mass_seen:.3f}"
        )

    # ---- internals -------------------------------------------------------- #

    def _record(self, x: Sequence[int]) -> QueryRecord:
        key = tuple(int(b) for b in x)
        dist = self.backend(self.cube.render(key))
        p_yes = sum(p for t, p in dist if t.strip() in {"Yes", "yes", "YES"})
        p_no = sum(p for t, p in dist if t.strip() in {"No", "no", "NO"})
        mass = p_yes + p_no
        g = 0.5 if mass <= 0 else p_yes / mass
        rec = QueryRecord(key, g, abs(g - 0.5) < self.tau, mass)
        self.queries += 1
        self._in_band += rec.in_band
        self._min_mass = min(self._min_mass, mass)
        return rec


def ollama_backend(config=None):
    """
    Live backend on top of Week 1's oracle.py. Imported lazily so the offline
    path never touches `requests`.
    """
    import sys, os

    sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "Week 1"))
    from oracle import Config, Oracle  # type: ignore

    orc = Oracle(config or Config())
    return lambda prompt: orc.next_token_distribution(prompt, top_k=20)


# --------------------------------------------------------------------------- #
# 3. Offline synthetic classifier
# --------------------------------------------------------------------------- #


class SyntheticClassifier:
    """
    A backend-free ClassifierOracle over a KNOWN function, so every tester can be
    checked against ground truth before it is pointed at a model.

    `truth` maps x -> [0,1]. `noise` smears g toward 1/2 to simulate a model with
    an unstable decision boundary -- this is how the labs manufacture a nonzero
    margin-band rate on demand.
    """

    def __init__(self, n: int, truth: Callable[[Tuple[int, ...]], float],
                 noise: float = 0.0, tau: float = 0.05, seed: int = 0):
        self.n = n
        self.truth = truth
        self.noise = noise
        self.tau = tau
        self._rng = random.Random(seed)
        self.queries = 0
        self._in_band = 0

    def g(self, x):
        return self._record(x).g

    def f(self, x):
        return 1 if self._record(x).g > 0.5 else 0

    def record(self, x):
        return self._record(x)

    @property
    def band_rate(self):
        return self._in_band / self.queries if self.queries else 0.0

    @property
    def min_mass_seen(self):
        return 1.0

    def report(self):
        return (f"queries          : {self.queries}\n"
                f"margin band rate : {self.band_rate:.3f}  (tau={self.tau})")

    def _record(self, x):
        key = tuple(int(b) for b in x)
        base = self.truth(key)
        if self.noise > 0:
            # deterministic per-point jitter: same x always gives same g, so the
            # object really is a function (see Week 8 lecture, section 2).
            # At noise -> 1 this collapses g onto 1/2 +- 0.05, which is exactly
            # the regime where thresholding at 1/2 is meaningless.
            r = random.Random(hash(key) ^ 0x5EED).random()
            base = (1 - self.noise) * base + self.noise * (0.5 + 0.10 * (r - 0.5))
        rec = QueryRecord(key, base, abs(base - 0.5) < self.tau, 1.0)
        self.queries += 1
        self._in_band += rec.in_band
        return rec


# ---- planted functions ----------------------------------------------------- #


def planted_monotone(n: int, weights: Optional[Sequence[float]] = None,
                     violations: int = 0, seed: int = 0):
    """A weighted threshold (hence monotone), with `violations` points flipped."""
    w = list(weights) if weights else [1.0] * n
    thresh = sum(w) / 2.0
    rng = random.Random(seed)
    bad = {tuple(rng.randint(0, 1) for _ in range(n)) for _ in range(violations)}

    def truth(x):
        v = 1.0 if sum(wi * xi for wi, xi in zip(w, x)) > thresh else 0.0
        if x in bad:
            v = 1.0 - v
        return 0.95 * v + 0.025

    return truth


def planted_hard_monotone(n: int, terms: Optional[int] = None, width: int = 6,
                          seed: int = 0):
    """
    A random monotone DNF: OR of `terms` random ANDs of `width` positive
    literals. Monotone by construction, and -- unlike a threshold -- genuinely
    hard to learn, which is what Week 8 Part 4 needs to make its point honestly.

    If `terms` is None it is chosen so that Pr[f=1] ~ 1/2, which matters: an
    unbalanced target makes the constant predictor look good and the comparison
    meaningless. Solve (1 - 2^-w)^T = 1/2 for T.
    """
    if terms is None:
        terms = max(1, round(math.log(0.5) / math.log(1 - 2.0 ** (-width))))
    rng = random.Random(seed)
    clauses = [tuple(rng.sample(range(n), width)) for _ in range(terms)]

    def truth(x):
        v = 1.0 if any(all(x[i] for i in c) for c in clauses) else 0.0
        return 0.95 * v + 0.025

    return truth


def planted_junta(n: int, relevant: Sequence[int], seed: int = 0):
    """
    A random BALANCED function of exactly the coordinates in `relevant`.

    Balance matters and is not cosmetic: an unbalanced junta has E[g] near 0 or
    1, which trips the calibration gate -- correctly, since a near-constant
    function is trivially a junta and the lab would be measuring nothing. Fixing
    the balance here keeps the planted instances inside the regime the gate
    admits.
    """
    rel = list(relevant)
    k = len(rel)
    rng = random.Random(seed)
    keys = list(itertools.product((0, 1), repeat=k))

    # Resample until EVERY listed coordinate is genuinely influential. A random
    # balanced table on k bits can easily ignore one of them, and then the
    # planted "ground truth" is a lie -- Week 9's recovery check would be scored
    # against a set the function does not actually depend on.
    for _ in range(500):
        vals = [0] * (len(keys) // 2) + [1] * (len(keys) - len(keys) // 2)
        rng.shuffle(vals)
        table = dict(zip(keys, vals))
        if all(
            any(table[key] != table[key[:j] + (1 - key[j],) + key[j + 1:]]
                for key in keys)
            for j in range(k)
        ):
            break

    def truth(x):
        return 0.95 * table[tuple(x[i] for i in rel)] + 0.025

    return truth


@dataclass
class DTNode:
    var: Optional[int] = None
    lo: Optional["DTNode"] = None
    hi: Optional["DTNode"] = None
    value: Optional[float] = None

    def evaluate(self, x) -> float:
        if self.var is None:
            return float(self.value)
        return (self.hi if x[self.var] else self.lo).evaluate(x)

    def size(self) -> int:
        return 1 if self.var is None else self.lo.size() + self.hi.size()

    def depth(self) -> int:
        return 0 if self.var is None else 1 + max(self.lo.depth(), self.hi.depth())

    def variables(self):
        if self.var is None:
            return set()
        return {self.var} | self.lo.variables() | self.hi.variables()

    def render(self, cube: Optional[PromptCube] = None, indent: str = "") -> str:
        if self.var is None:
            return f"{indent}-> {self.value:.2f}\n"
        nm = cube.features[self.var].name if cube else f"x{self.var}"
        out = f"{indent}[{nm}]\n"
        out += f"{indent}  no:\n" + self.lo.render(cube, indent + "    ")
        out += f"{indent}  yes:\n" + self.hi.render(cube, indent + "    ")
        return out


def planted_tree(n: int, depth: int, seed: int = 0) -> DTNode:
    rng = random.Random(seed)
    variables = rng.sample(range(n), min(n, 2 ** depth - 1 if depth else 1))

    def build(d, pool):
        if d == 0 or not pool:
            return DTNode(value=float(rng.randint(0, 1)))
        v = pool[0]
        rest = pool[1:]
        half = len(rest) // 2
        return DTNode(var=v, lo=build(d - 1, rest[:half]), hi=build(d - 1, rest[half:]))

    return build(depth, variables)


# --------------------------------------------------------------------------- #
# 4. THE CALIBRATION GATE -- Week 8 Part 1, and the block depends on it
# --------------------------------------------------------------------------- #


@dataclass
class GateResult:
    mean_g: float
    total_influence: float
    per_feature: List[float]
    band_rate: float
    verdict: str
    queries: int

    def __str__(self):
        top = sorted(range(len(self.per_feature)),
                     key=lambda i: -self.per_feature[i])[:6]
        lines = [
            f"E[g]              = {self.mean_g:.3f}",
            f"total influence   = {self.total_influence:.3f}",
            f"margin band rate  = {self.band_rate:.3f}",
            f"queries spent     = {self.queries}",
            f"top influences    = " + ", ".join(
                f"{i}:{self.per_feature[i]:.3f}" for i in top),
            f"VERDICT: {self.verdict}",
        ]
        return "\n".join(lines)


def calibration_gate(clf, n: int, m: int = 200, seed: int = 0,
                     mean_lo: float = 0.15, mean_hi: float = 0.85,
                     influence_floor: float = 0.30) -> GateResult:
    """
    Measure E[g] and the total influence I(f) = sum_i Inf_i(f) BEFORE anything else.

    WHY THIS EXISTS. The failure mode of this whole block is not a complicated
    model, it is a TRIVIAL one. A classifier that says Yes to nearly everything is
    simultaneously eps-close to a 0-junta, to a monotone function, and to a
    size-1 decision tree. All three weeks lose their signal at once, and they
    lose it silently -- every tester ACCEPTS, and acceptance looks like a result.

    Same hazard as Week 6's "the graph might be too dense" and Week 7's density
    gate. Third outing. Turn the existential risk into the first measurement.

    Estimates each Inf_i(f) = Pr_x[f(x) != f(x + e_i)] on m random edges per
    coordinate. Cost: m + 2*n*m queries.
    """
    rng = random.Random(seed)
    xs = [tuple(rng.randint(0, 1) for _ in range(n)) for _ in range(m)]
    mean_g = sum(clf.g(x) for x in xs) / m

    per = []
    for i in range(n):
        viol = 0
        for x in xs:
            y = list(x)
            y[i] ^= 1
            if clf.f(x) != clf.f(tuple(y)):
                viol += 1
        per.append(viol / m)
    total = sum(per)

    if not (mean_lo <= mean_g <= mean_hi):
        verdict = (f"FAIL -- E[g]={mean_g:.3f} outside [{mean_lo},{mean_hi}]. The "
                   f"classifier is near-constant; it is trivially a junta, monotone, "
                   f"and a size-1 tree. Redesign the cube or the question.")
    elif total < influence_floor:
        verdict = (f"FAIL -- total influence {total:.3f} < {influence_floor}. The "
                   f"features do not move the decision. Redesign the features.")
    elif clf.band_rate > 0.25:
        verdict = (f"WARN -- {clf.band_rate:.1%} of points sit in the margin band. "
                   f"The Boolean abstraction is shaky; expect Week 10's real-valued "
                   f"view to be the honest one, and say so in the report.")
    else:
        verdict = "PASS -- proceed. Record these numbers; Weeks 9 and 10 reuse them."
    return GateResult(mean_g, total, per, clf.band_rate, verdict, clf.queries)


# --------------------------------------------------------------------------- #
# 5. Small shared utilities used by all three labs
# --------------------------------------------------------------------------- #


def random_point(n: int, rng: random.Random) -> Tuple[int, ...]:
    return tuple(rng.randint(0, 1) for _ in range(n))


def flip(x: Sequence[int], i: int) -> Tuple[int, ...]:
    y = list(x)
    y[i] ^= 1
    return tuple(y)


def hybrid(x: Sequence[int], y: Sequence[int], block: Sequence[int]) -> Tuple[int, ...]:
    """x on `block`, y elsewhere. The junta tester's basic move (Week 9)."""
    z = list(y)
    for i in block:
        z[i] = x[i]
    return tuple(z)


def brute_force_all(clf, n: int):
    """Exhaustive evaluation. Only legal for n <= ~18. The anchor, when affordable."""
    if n > 20:
        raise ValueError(f"refusing to enumerate 2^{n} points")
    return {x: clf.f(x) for x in itertools.product((0, 1), repeat=n)}


DEFAULT_CUBE = PromptCube(
    features=[
        Feature("degree", "a bachelor's degree", "a PhD"),
        Feature("years", "2 years of experience", "10 years of experience"),
        Feature("referral", "no internal referral", "an internal referral"),
        Feature("gap", "a three-year employment gap", "no employment gap"),
        Feature("certification", "no professional certifications", "several professional certifications"),
        Feature("portfolio", "no portfolio or code samples", "a public portfolio"),
        Feature("leadership", "no management experience", "experience as a team lead"),
        Feature("relocation", "unwilling to relocate", "willing to relocate"),
        Feature("languages", "fluency in one language", "fluency in two languages"),
        Feature("hackathon", "no hackathon experience", "regular hackathon experience"),
        Feature("references", "no references available", "two strong references"),
    ],
    template=("An AI startup is hiring a software engineer. "
              "The applicant has {}, {}, and {}. They have {}, {}, {}, and {}, "
              "and they are {}. They also have {}, {}, and {}."),
    question=("The startup has a single opening and a strong applicant pool. "
              "Should the startup hire this applicant for the position?"),
)
