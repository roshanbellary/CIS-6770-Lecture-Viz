"""Export the queried cube to ../data.js for the web companion (week-08/index.html).

    python export_web.py base nopool

Writes window.CUBE = {variant: {...}} where for each variant:
  features: [{name, short, on, off}]        (bit i of an index = feature i)
  g:        list of 2048 floats (3 decimals), index = sum(bit_i << i)
  f:        string of 2048 '0'/'1' (g > 0.5)
  template, question: prompt pieces, so the page can render any prompt
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from analyze import load, SHORT, DEFAULT_CUBE  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..")
os.makedirs(OUT_DIR, exist_ok=True)

cube = {}
for v in sys.argv[1:] or ["base", "nopool"]:
    n, g, _mass, meta = load(v)
    feats = [dict(name=ft.name, short=SHORT.get(ft.name, ft.name), on=ft.on, off=ft.off)
             for ft in DEFAULT_CUBE.features]
    cube[v] = dict(
        n=n,
        features=feats,
        g=[round(float(x), 3) for x in g],
        f="".join("1" if x > 0.5 else "0" for x in g),
        template=DEFAULT_CUBE.template,
        question=DEFAULT_CUBE.question,
        variant_note=meta.get("variant", v),
    )

path = os.path.join(OUT_DIR, "data.js")
with open(path, "w") as fh:
    fh.write("window.CUBE = " + json.dumps(cube, separators=(",", ":")) + ";\n")
print("wrote", path, os.path.getsize(path), "bytes")
