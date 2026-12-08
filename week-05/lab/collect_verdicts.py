"""
collect_verdicts.py --- gather real gemma3:4b judge verdicts for the Week 5 viz.

Asks the lab-5 question ("Which city would you prefer to live in?") with the lab-5
prompt template, for EVERY ordered pair of the cities below (both presentation
orders), and writes the raw next-token log-odds to `data.js` so the dashboard can
open straight from disk (no fetch, no CORS).

Why both orders: gemma3:4b answers "A" for almost every prompt (position bias), so
the lab's "lower index first" tournament is mostly the index order.  To recover the
model's *preference* we compare the log-odds across the two orders:

    s(a, b) = logit P(first | a, b) - logit P(first | b, a)
    a beats b  <=>  s(a, b) > 0

which is antisymmetric by construction, so the result is a genuine tournament.

Run:  python collect_verdicts.py [workers]   (needs Ollama running with gemma3:4b)

Every answer is checkpointed to verdicts_cache.json, so an interrupted run resumes
where it stopped.  `workers` (default 1) is how many prompts are in flight at once;
more is a little faster but makes Ollama hold more context memory.
"""

from __future__ import annotations

import itertools
import json
import math
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "..", "lab5"))   # the course's lab5 folder, next to the repo

from oracle import Config, Oracle                      # noqa: E402
from lab5_walkthrough import PROMPT_TEMPLATE, QUESTION, MODEL  # noqa: E402

# (label sent to the model, short display name).  Ordered by the lab pool's
# order (descending population), so "lower index first" matches the lab.
CITIES = [
    ("Shanghai, China", "Shanghai"),
    ("Dhaka, Bangladesh", "Dhaka"),
    ("Istanbul, Turkey", "Istanbul"),
    ("Mumbai, India", "Mumbai"),
    ("Lagos, Nigeria", "Lagos"),
    ("Tokyo, Japan", "Tokyo"),
    ("Moscow, Russia", "Moscow"),
    ("São Paulo, Brazil", "São Paulo"),
    ("Cairo, Egypt", "Cairo"),
    ("Seoul, South Korea", "Seoul"),
    ("Mexico City, Mexico", "Mexico City"),
    ("New York City, United States", "New York"),
    ("London, United Kingdom", "London"),
    ("Hong Kong, China", "Hong Kong"),
    ("Rio de Janeiro, Brazil", "Rio"),
    ("Singapore, Singapore", "Singapore"),
    ("Bangkok, Thailand", "Bangkok"),
    ("Nairobi, Kenya", "Nairobi"),
    ("Sydney, Australia", "Sydney"),
    ("Melbourne, Australia", "Melbourne"),
    ("Dubai, United Arab Emirates", "Dubai"),
    ("Los Angeles, United States", "Los Angeles"),
    ("Berlin, Germany", "Berlin"),
    ("Cape Town, South Africa", "Cape Town"),
    ("Madrid city, Spain", "Madrid"),
    ("Buenos Aires, Argentina", "Buenos Aires"),
    ("Toronto, Canada", "Toronto"),
    ("Rome, Italy", "Rome"),
    ("Paris, France", "Paris"),
    ("Vienna, Austria", "Vienna"),
]

TINY = 1e-12


def ask(oracle: Oracle, first: str, second: str):
    prompt = PROMPT_TEMPLATE.format(question=QUESTION, first=first, second=second)
    dist = oracle.next_token_distribution(prompt)
    pa = sum(p for tok, p in dist if tok.strip().lower() == "a")
    pb = sum(p for tok, p in dist if tok.strip().lower() == "b")
    return pa, pb


def main() -> None:
    oracle = Oracle(Config(model=MODEL))
    labels = [c[0] for c in CITIES]
    n = len(labels)
    ordered = [(i, j) for i in range(n) for j in range(n) if i != j]
    print(f"{n} cities, {len(ordered)} ordered-pair queries")

    workers = int(sys.argv[1]) if len(sys.argv) > 1 else 1
    cache_path = os.path.join(HERE, "verdicts_cache.json")
    cache = {}
    if os.path.exists(cache_path):
        with open(cache_path, encoding="utf-8") as f:
            cache = json.load(f)
    key = lambda i, j: f"{labels[i]}||{labels[j]}"
    todo = [(i, j) for i, j in ordered if key(i, j) not in cache]
    print(f"{len(ordered) - len(todo)} already cached, {len(todo)} to ask "
          f"({workers} worker{'s' if workers > 1 else ''})", flush=True)

    def save():
        tmp = cache_path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(cache, f, ensure_ascii=False)
        os.replace(tmp, cache_path)

    start = time.time()

    def job(ij):
        i, j = ij
        return ij, ask(oracle, labels[i], labels[j])

    with ThreadPoolExecutor(max_workers=workers) as pool:
        for k, ((i, j), (pa, pb)) in enumerate(pool.map(job, todo), 1):
            cache[key(i, j)] = [pa, pb]
            if k % 10 == 0 or k == len(todo):
                save()
            if k % 25 == 0 or k == len(todo):
                el = time.time() - start
                print(f"  {k}/{len(todo)}  {el:.0f}s", flush=True)
    save()
    results = {(i, j): tuple(cache[key(i, j)]) for i, j in ordered}

    # logit P(first | i, j), restricted to the A/B mass.
    def lo(i, j):
        pa, pb = results[(i, j)]
        return math.log(max(pa, TINY)) - math.log(max(pb, TINY))

    raw_first = [[None] * n for _ in range(n)]   # lab convention: P(A) > P(B)
    score = [[0.0] * n for _ in range(n)]        # debiased log-odds, antisymmetric
    captured = []
    for i, j in itertools.permutations(range(n), 2):
        pa, pb = results[(i, j)]
        captured.append(pa + pb)
        raw_first[i][j] = pa > pb
        score[i][j] = round(lo(i, j) - lo(j, i), 4)

    first_wins = sum(raw_first[i][j] for i, j in itertools.permutations(range(n), 2))

    data = {
        "model": MODEL,
        "question": QUESTION,
        "prompt_template": PROMPT_TEMPLATE,
        "cities": [c[1] for c in CITIES],
        "labels": labels,
        "score": score,                 # score[i][j] > 0  <=>  i beats j
        "raw_first_wins": raw_first,    # did the FIRST-listed city win (i listed first)?
        "first_position_rate": first_wins / len(ordered),
        "min_captured": min(captured),
        "collected": time.strftime("%Y-%m-%d"),
    }
    with open(os.path.join(HERE, "verdicts.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    with open(os.path.join(HERE, "..", "data.js"), "w", encoding="utf-8") as f:   # week-05/data.js, read by the page
        f.write("// generated by collect_verdicts.py --- real gemma3:4b verdicts\n")
        f.write("window.JUDGE_DATA = ")
        json.dump(data, f, ensure_ascii=False)
        f.write(";\n")
    print(f"first-listed city won {data['first_position_rate']:.1%} of prompts")
    print(f"min captured A/B mass {data['min_captured']:.3f}")
    print("wrote verdicts.json and data.js")


if __name__ == "__main__":
    main()
