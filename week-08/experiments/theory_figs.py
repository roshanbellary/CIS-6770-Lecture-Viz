"""All 16 Boolean labelings of a square: before/after sorting the rows (S_i)."""
import itertools, os
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
BLUE, RED, INK2 = "#257de0", "#ec4647", "#666666"
out = os.path.join(os.path.dirname(__file__), "..", "slides", "figs", "squares.pdf")

def draw(ax, ox, f00, f10, f01, f11):
    P = {(0,0):(ox,0), (1,0):(ox+1,0), (0,1):(ox,1), (1,1):(ox+1,1)}
    v = {(0,0):f00, (1,0):f10, (0,1):f01, (1,1):f11}
    nviol = 0
    for a, b in [((0,0),(1,0)), ((0,1),(1,1))]:   # i-edges (rows)
        ax.plot(*zip(P[a], P[b]), color="#cfcfcf", lw=1.2, zorder=1)
    for a, b in [((0,0),(0,1)), ((1,0),(1,1))]:   # j-edges (columns)
        bad = v[a] == 1 and v[b] == 0
        nviol += bad
        ax.plot(*zip(P[a], P[b]), color=RED if bad else "#cfcfcf", lw=2.6 if bad else 1.2, zorder=1)
    for k, p in P.items():
        ax.scatter(*p, s=55, color=BLUE if v[k] else "white", edgecolor=BLUE if v[k] else INK2, lw=1, zorder=2)
    return nviol

fig, axes = plt.subplots(4, 4, figsize=(9, 4.6))
for ax, (f00, f10, f01, f11) in zip(axes.flat, itertools.product((0, 1), repeat=4)):
    ax.set_xlim(-0.4, 4.4); ax.set_ylim(-0.35, 1.35); ax.axis("off"); ax.set_aspect("equal")
    b = draw(ax, 0, f00, f10, f01, f11)
    a = draw(ax, 3, min(f00, f10), max(f00, f10), min(f01, f11), max(f01, f11))
    assert a <= b
    ax.annotate("", xy=(2.6, 0.5), xytext=(1.4, 0.5), arrowprops=dict(arrowstyle="->", color=INK2, lw=1))
    ax.text(2.0, 0.72, f"{b}→{a}", ha="center", fontsize=8, color=RED if b > a else INK2)
fig.tight_layout(pad=0.3)
fig.savefig(out)
print("ok", out)
