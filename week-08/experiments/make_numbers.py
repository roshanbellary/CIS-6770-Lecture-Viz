"""Turn results/summary_<variant>.json into ../slides/numbers.tex.

In the slides, \\R{base}{eps} expands to the formatted number.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "slides", "numbers.tex")

FMT = {
    "mean_g": "{:.3f}", "hire_rate": "{:.3f}", "band_rate": "{:.3f}", "min_mass": "{:.3f}",
    "median_mass": "{:.3f}", "total_influence": "{:.2f}", "violated_edges": "{:d}",
    "total_edges": "{:d}", "p_edge": "{:.4f}", "sum_delta": "{:.3f}", "eps": "{:.4f}",
    "points_to_relabel": "{:d}", "violated_comparable_pairs": "{:d}",
    "comparable_pairs": "{:d}", "sorting_points_changed": "{:d}",
    "sorting_label_writes": "{:d}", "sorting_points_net": "{:d}",
    "talagrand_E_sqrt_Iminus": "{:.3f}", "p_detect_edge": "{:.4f}",
    "p_detect_pair": "{:.4f}", "queries_for_2_3_edge": "{}", "queries_for_2_3_pair": "{}",
    "queries_theory_bound_2_3": "{}", "queries": "{:d}",
}

lines = [r"\newcommand{\R}[2]{\csname R-#1-#2\endcsname}"]
for v in sys.argv[1:] or ["base", "nopool"]:
    p = os.path.join(HERE, "results", f"summary_{v}.json")
    if not os.path.exists(p):
        continue
    s = json.load(open(p))
    vals = {k: FMT[k].format(s[k]) for k in FMT if k in s}
    n = s["n"]
    vals["epsovern"] = "{:.4f}".format(s["eps"] / n)
    vals["slack"] = "{:.1f}".format(s["sum_delta"] / s["eps"]) if s["eps"] > 0 else "--"
    vals["epspct"] = "{:.1f}".format(100 * s["eps"])
    vals["hirepct"] = "{:.0f}".format(100 * s["hire_rate"])
    vals["sortratio"] = ("{:.1f}".format(s["sorting_points_net"] / s["points_to_relabel"])
                         if s["points_to_relabel"] else "--")
    vp = os.path.join(HERE, "results", f"viz_{v}.json")   # from viz_extra.py
    if os.path.exists(vp):
        for k, val in json.load(open(vp))["macros"].items():
            vals[k] = val
    for k, st in s["per_feature"].items():
        vals[f"viol-{k}"] = "{:.3f}".format(st["delta"])
        vals[f"up-{k}"] = "{:.3f}".format(st["up"])
        vals[f"dg-{k}"] = "{:+.3f}".format(st["mean_dg"])
    for k, val in vals.items():
        lines.append(rf"\expandafter\def\csname R-{v}-{k}\endcsname{{{val}}}")
open(OUT, "w").write("\n".join(lines) + "\n")
print("wrote", OUT, len(lines), "macros")
