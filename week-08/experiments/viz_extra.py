"""Extra lab figures + numbers for the slides (pure post-processing of table_<variant>.json).

    python viz_extra.py base [nopool]

Writes
  ../slides/figs/sweep_<v>_<k>.pdf   the sorting proof run on the model, one frame per sweep
  ../slides/figs/portfolio_<v>.pdf   effect of certs / team lead split by portfolio
  results/viz_<v>.json               {"macros": {...}} picked up by make_numbers.py
"""
import json
import os
import sys

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from analyze import load, FIGS, RES, SHORT, BLUE, RED, GRAY, INK, INK2  # noqa: E402

PAPER = "#fbf8f2"


def edges(n, i):
    N = 1 << n
    lo = np.arange(N)[(np.arange(N) >> i) & 1 == 0]
    return lo, lo | (1 << i)


def violated_per_dir(n, f):
    return np.array([int(((f[lo] == 1) & (f[hi] == 0)).sum()) for lo, hi in (edges(n, i) for i in range(n))])


def sweep_frames(n, f, names, v):
    """Apply S_1..S_n; draw a frame for the start and after every sweep that changed something."""
    h = f.copy()
    states = [("gemma's answers", violated_per_dir(n, h), None, 0)]
    writes = 0
    for i in range(n):
        lo, hi = edges(n, i)
        bad = (h[lo] == 1) & (h[hi] == 0)
        if bad.any():
            h[lo[bad]], h[hi[bad]] = 0, 1
            writes += 2 * int(bad.sum())
            states.append((f"after sorting along {SHORT[names[i]]}", violated_per_dir(n, h), i, writes))
    net = int((h != f).sum())
    start = states[0][1]
    order = sorted(range(n), key=lambda i: (-start[i], i))
    vmax = start.max()
    for k, (title, cnt, just, w) in enumerate(states):
        fig, ax = plt.subplots(figsize=(6.2, 3.4))
        fig.patch.set_facecolor("white")
        for r, i in enumerate(order):
            y = n - 1 - r
            if start[i] == 0:
                ax.text(1.0, y, "never violated", va="center", fontsize=7, color=GRAY, style="italic")
                continue
            ax.barh(y, start[i], color="none", edgecolor=GRAY, lw=0.6, ls=(0, (2, 2)), height=0.62)
            col = BLUE if i == just else RED
            if cnt[i] > 0:
                ax.barh(y, cnt[i], color=col, height=0.62)
            label = f"{cnt[i]}" if cnt[i] != start[i] or k == 0 else f"{cnt[i]}"
            if cnt[i] != start[i] and cnt[i] > 0:
                label += f"  (was {start[i]})"
            ax.text(max(cnt[i], 0) + vmax * 0.015, y, label if cnt[i] > 0 else "0  sorted",
                    va="center", fontsize=8, color=BLUE if cnt[i] == 0 else INK)
        ax.set_yticks(range(n), [SHORT[names[i]] for i in order][::-1], fontsize=8)
        ax.set_xlim(0, vmax * 1.35)
        ax.set_ylim(-0.7, n - 0.4)
        ax.set_xlabel("violated edges in this direction (yes $\\to$ no when the qualification is added)",
                      fontsize=8)
        ax.grid(False)
        ax.spines["left"].set_visible(False)
        ax.tick_params(axis="y", length=0)
        ax.set_title(title + (f"   ·   {w} label writes so far" if k else f"   ·   {cnt.sum()} violated edges"),
                     fontsize=9, loc="left", color=INK)
        fig.tight_layout()
        fig.savefig(os.path.join(FIGS, f"sweep_{v}_{k}.pdf"))
        plt.close(fig)
    return len(states), writes, net


def portfolio_split(n, g, names, v):
    N = 1 << n
    P = names.index("portfolio")
    pc = np.array([bin(i).count("1") for i in range(N)])
    attrs = [names.index("certification"), names.index("leadership")]
    fig, axes = plt.subplots(1, 3, figsize=(7.6, 2.7), sharey=True)
    out = {}
    for ax, i in zip(axes, attrs + [P]):
        lo, hi = edges(n, i)
        dg = g[hi] - g[lo]
        k = pc[lo]
        if i == P:
            groups = [("all applicants", np.ones_like(lo, bool), INK)]
        else:
            has = ((lo >> P) & 1) == 1
            groups = [("with portfolio", has, BLUE), ("no portfolio", ~has, RED)]
        for lab, m, col in groups:
            xs = [kk for kk in range(n) if (m & (k == kk)).sum() >= 8]
            ys = [float(dg[m & (k == kk)].mean()) for kk in xs]
            ax.plot(xs, ys, color=col, lw=2, marker="o", ms=3.5, label=lab)
            out[f"{names[i]}|{lab}"] = dict(zip(xs, ys))
        ax.axhline(0, color=INK2, lw=0.8)
        ax.set_title(("adding " + SHORT[names[i]]), fontsize=9)
        ax.set_xlabel("other qualifications present", fontsize=8)
        ax.legend(frameon=False, fontsize=7, loc="lower left" if i != P else "upper right")
    axes[0].set_ylabel("mean change in $P(\\mathrm{Yes})$", fontsize=8)
    fig.tight_layout()
    fig.savefig(os.path.join(FIGS, f"portfolio_{v}.pdf"))
    plt.close(fig)
    return out


def main(v):
    n, g, _mass, meta = load(v)
    names = meta["features"]
    N = 1 << n
    f = (g > .5).astype(int)
    idx = {nm: i for i, nm in enumerate(names)}

    def pt(*nms):
        return sum(1 << idx[nm] for nm in nms)

    macros = {}
    nframes, writes, net = sweep_frames(n, f, names, v)
    macros["sweep_frames"] = str(nframes)
    macros["sweep_last"] = str(nframes - 1)

    # walk down from yes: {relocate, references} + one qualification per line
    path = ["degree", "years", "referral", "gap", "certification", "languages", "leadership"]
    x = pt("relocation", "references")
    macros["walk-0"] = f"{g[x]:.3f}"
    for s, nm in enumerate(path, 1):
        x |= 1 << idx[nm]
        macros[f"walk-{s}"] = f"{g[x]:.3f}"

    # minimal pair: {certs, portfolio, team lead} +/- referral
    a = pt("certification", "portfolio", "leadership")
    b = a | (1 << idx["referral"])
    macros["pair-off"] = f"{g[a]:.3f}"
    macros["pair-on"] = f"{g[b]:.3f}"

    # dip-dye: exact fraction of maximal chains with a 1->0 step (DP over the cube)
    # c[x] = number of chains from empty to x that stay clean (no 1->0 step so far)
    from math import factorial
    order = sorted(range(N), key=lambda z: bin(z).count("1"))
    clean = np.zeros(N, dtype=object)
    clean[0] = 1
    for z in order:
        if z == 0:
            continue
        tot = 0
        for i in range(n):
            if (z >> i) & 1:
                y = z ^ (1 << i)
                if not (f[y] == 1 and f[z] == 0):
                    tot += clean[y]
        clean[z] = tot
    frac_dirty = 1 - clean[N - 1] / factorial(n)
    macros["chain_dirty_pct"] = f"{100 * float(frac_dirty):.1f}"

    # rejected strong applicants all lack portfolio?
    pc = np.array([bin(i).count("1") for i in range(N)])
    strong_rej = np.where((pc >= 8) & (f == 0))[0]
    macros["strong_rej"] = str(len(strong_rej))
    macros["strong_rej_noport"] = str(int(sum(((z >> idx["portfolio"]) & 1) == 0 for z in strong_rej)))
    macros["edges_to_catch"] = f"{1 / (violated_per_dir(n, f).sum() / (n * N / 2)):.0f}"

    split = portfolio_split(n, g, names, v)
    json.dump({"macros": macros, "sort_writes": writes, "sort_net": net,
               "portfolio_split": {k: {str(a): b for a, b in d.items()} for k, d in split.items()}},
              open(os.path.join(RES, f"viz_{v}.json"), "w"), indent=1)
    print(v, macros, "writes", writes, "net", net)


if __name__ == "__main__":
    for v in sys.argv[1:] or ["base"]:
        main(v)
