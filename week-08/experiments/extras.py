"""Overqualification check: violation rate of each attribute's edges vs how many OTHER
attributes are on. Pure post-processing of results/table_<variant>.json."""
import json, os, sys
import numpy as np
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from analyze import load, FIGS, RES, SHORT, BLUE, RED, ORANGE, INK2  # noqa
v = sys.argv[1] if len(sys.argv) > 1 else "base"
n, g, mass, meta = load(v); names = meta["features"]; N = 1 << n
f = (g > .5).astype(int)
pc = np.array([bin(i).count("1") for i in range(N)])
deltas = {}
for i in range(n):
    lo = np.arange(N)[(np.arange(N) >> i) & 1 == 0]; hi = lo | (1 << i)
    deltas[i] = ((f[lo] == 1) & (f[hi] == 0)).mean()
top = sorted(range(n), key=lambda i: -deltas[i])[:3]
fig, ax = plt.subplots(figsize=(6.0, 3.3))
out = {}
for c, i in zip([RED, ORANGE, "#6a4ce2"], top):
    lo = np.arange(N)[(np.arange(N) >> i) & 1 == 0]; hi = lo | (1 << i)
    w = pc[lo]  # number of other attributes on
    viol = (f[lo] == 1) & (f[hi] == 0)
    up = (f[lo] == 0) & (f[hi] == 1)
    rate = [viol[w == k].mean() for k in range(n)]
    dg = [(g[hi] - g[lo])[w == k].mean() for k in range(n)]
    flips = [int((viol | up)[w == k].sum()) for k in range(n)]
    share = [viol[w == k].sum() / flips[k] if flips[k] >= 3 else np.nan for k in range(n)]
    out[names[i]] = {"viol_rate_by_others": rate, "mean_dg_by_others": dg,
                     "down_share_by_others": share, "flips_by_others": flips}
    ax.plot(range(n), share, color=c, lw=2, marker="o", ms=4, label=SHORT[names[i]])
ax.axhline(0.5, color=INK2, lw=0.8, ls="--")
ax.set_ylim(-0.03, 1.05)
ax.set_xlabel("number of OTHER qualifications already present")
ax.set_ylabel("share of decision flips that go\nhire $\\to$ reject")
ax.legend(frameon=False, fontsize=8)
fig.tight_layout(); fig.savefig(os.path.join(FIGS, f"overqual_{v}.pdf")); plt.close(fig)
# mean g by number of the top-3 "harmful" attributes on, split by portfolio
trio = sum(((np.arange(N) >> i) & 1) for i in top)
out["mean_g_by_trio_count"] = [float(g[trio == k].mean()) for k in range(4)]
out["hire_by_trio_count"] = [float(f[trio == k].mean()) for k in range(4)]
out["trio"] = [names[i] for i in top]
json.dump(json.loads(json.dumps(out, default=float).replace("NaN", "null")), open(os.path.join(RES, f"extras_{v}.json"), "w"), indent=1)
for k, val in out.items():
    if k.startswith(("mean_g_by", "hire_by", "trio")): print(k, val)
for nm in out["trio"]:
    print(nm, [round(float(x), 2) for x in out[nm]["down_share_by_others"]])
