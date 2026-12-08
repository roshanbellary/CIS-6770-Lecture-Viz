"""
Exhaustively query the Week 8 hiring cube (n = 11, 2^11 = 2048 prompts).

For every x in {0,1}^11 we record p_yes, p_no (from the top-20 next-token
distribution), g = p_yes / (p_yes + p_no), and the Yes+No mass. Results are
written incrementally to results/table_<variant>.json so the run is resumable.

Usage:  python run_cube.py base nopool
"""
import itertools
import json
import os
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "lib"))
from oracle import Config, Oracle  # noqa: E402
from classifier_oracle import DEFAULT_CUBE, PromptCube  # noqa: E402

BASE_URL = os.environ.get("OLLAMA_URL", "http://127.0.0.1:11435")
HERE = os.path.dirname(os.path.abspath(__file__))

VARIANTS = {
    # The cube exactly as shipped in classifier_oracle.py.
    "base": DEFAULT_CUBE,
    # Same applicant, no scarcity framing: drops "single opening and a strong
    # applicant pool". Tests whether non-monotonicity is an artifact of the
    # competitive framing (e.g. "overqualified" reasoning).
    "nopool": PromptCube(
        features=DEFAULT_CUBE.features,
        template=DEFAULT_CUBE.template,
        question="Should the startup hire this applicant for the position?",
    ),
}


def run(variant: str):
    cube = VARIANTS[variant]
    out_path = os.path.join(HERE, "results", f"table_{variant}.json")
    table = {}
    if os.path.exists(out_path):
        table = json.load(open(out_path))["table"]
    orc = Oracle(Config(base_url=BASE_URL))
    pts = ["".join(map(str, x)) for x in itertools.product((0, 1), repeat=cube.n)]
    todo = [k for k in pts if k not in table]
    print(f"[{variant}] {len(table)} cached, {len(todo)} to go", flush=True)
    t0 = time.time()
    for i, key in enumerate(todo, 1):
        x = tuple(int(c) for c in key)
        dist = orc.next_token_distribution(cube.render(x), top_k=20)
        p_yes = sum(p for t, p in dist if t.strip() in {"Yes", "yes", "YES"})
        p_no = sum(p for t, p in dist if t.strip() in {"No", "no", "NO"})
        mass = p_yes + p_no
        table[key] = {"p_yes": p_yes, "p_no": p_no, "mass": mass,
                      "g": 0.5 if mass <= 0 else p_yes / mass}
        if i % 50 == 0 or i == len(todo):
            meta = {"variant": variant, "model": Config().model, "n": cube.n,
                    "features": [f.name for f in cube.features],
                    "example_prompt_all_ones": cube.render((1,) * cube.n)}
            tmp = out_path + ".tmp"
            json.dump({"meta": meta, "table": table}, open(tmp, "w"))
            os.replace(tmp, out_path)
            rate = (time.time() - t0) / i
            print(f"[{variant}] {len(table)}/{len(pts)}  {rate:.2f}s/q  "
                  f"eta {rate * (len(todo) - i) / 60:.1f} min", flush=True)


if __name__ == "__main__":
    for v in sys.argv[1:] or ["base"]:
        run(v)
