"""
Analysis of the exhaustively-queried hiring cube.  No model queries here:
everything is computed from results/table_<variant>.json.

    python analyze.py base [nopool]

Writes results/summary_<variant>.json, results/witnesses_<variant>.md and
figures into ../slides/figs/.
"""
import json
import math
import os
import random
import sys

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.lines import Line2D  # noqa: E402
from scipy.sparse import csr_matrix  # noqa: E402
from scipy.sparse.csgraph import maximum_bipartite_matching  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "lib"))
from classifier_oracle import DEFAULT_CUBE  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
RES = os.path.join(HERE, "results")
FIGS = os.path.join(HERE, "..", "slides", "figs")
os.makedirs(FIGS, exist_ok=True)

TAU = 0.05
# palette (dataviz reference instance, light mode)
BLUE, RED, ORANGE, GRAY, INK, INK2 = "#257de0", "#ec4647", "#f47230", "#bdbdbd", "#191919", "#666666"
SHORT = {  # short labels for plots
    "degree": "PhD", "years": "10 yrs exp", "referral": "referral", "gap": "no gap",
    "certification": "certs", "portfolio": "portfolio", "leadership": "team lead",
    "relocation": "relocate", "languages": "2 languages", "hackathon": "hackathons",
    "references": "references",
}

plt.rcParams.update({
    "font.size": 10, "axes.spines.top": False, "axes.spines.right": False,
    "axes.edgecolor": INK2, "axes.labelcolor": INK, "xtick.color": INK2,
    "ytick.color": INK2, "axes.grid": True, "grid.color": "#e6e6e6",
    "grid.linewidth": 0.6, "axes.axisbelow": True, "font.family": "sans-serif",
    "pdf.fonttype": 42,
})


def load(variant):
    d = json.load(open(os.path.join(RES, f"table_{variant}.json")))
    n = d["meta"]["n"]
    N = 1 << n
    g = np.zeros(N)
    mass = np.zeros(N)
    for key, rec in d["table"].items():
        idx = sum(int(c) << i for i, c in enumerate(key))
        g[idx] = rec["g"]
        mass[idx] = rec["mass"]
    assert len(d["table"]) == N, f"table incomplete: {len(d['table'])}/{N}"
    return n, g, mass, d["meta"]


def bits(idx, n):
    return tuple((idx >> i) & 1 for i in range(n))


def popcount(a):
    return np.array([bin(int(v)).count("1") for v in a])


# --------------------------------------------------------------------------- #
def edge_stats(n, f, g):
    """Per-dimension directed edge statistics over all 2^{n-1} edges of dim i."""
    N = 1 << n
    lo_all = np.arange(N)
    out = []
    for i in range(n):
        lo = lo_all[(lo_all >> i) & 1 == 0]
        hi = lo | (1 << i)
        down = (f[lo] == 1) & (f[hi] == 0)          # violated edges
        up = (f[lo] == 0) & (f[hi] == 1)
        robust = down & (np.abs(g[lo] - .5) >= TAU) & (np.abs(g[hi] - .5) >= TAU)
        dg = g[hi] - g[lo]
        out.append(dict(delta=down.mean(), up=up.mean(), robust=robust.mean(),
                        mean_dg=dg.mean(), frac_dg_neg=(dg < -TAU).mean()))
    return out


def comparable_pairs(n):
    """All (x, y) with x < y (strict subset) as integer arrays. 3^n - 2^n pairs."""
    N = 1 << n
    full = N - 1
    xs, ys = [], []
    for x in range(N):
        comp = full ^ x
        s = comp
        while s:
            xs.append(x)
            ys.append(x | s)
            s = (s - 1) & comp
    return np.array(xs), np.array(ys)


def distance_to_monotone(n, f, xs, ys):
    """
    eps(f) = (max matching in the violation graph) / 2^n.
    Violation graph: x < y with f(x)=1, f(y)=0.  It is bipartite (f=1 side vs
    f=0 side), so by Konig max matching = min vertex cover, and min vertex cover
    = the fewest points to relabel to remove every violation (Fischer et al. '02).
    Returns eps, the matching, and the vertex cover (points to relabel).
    """
    N = 1 << n
    viol = (f[xs] == 1) & (f[ys] == 0)
    vx, vy = xs[viol], ys[viol]
    ones = np.where(f == 1)[0]
    zeros = np.where(f == 0)[0]
    if len(vx) == 0:
        return 0.0, [], [], int(viol.sum())
    ri = {v: k for k, v in enumerate(ones)}
    ci = {v: k for k, v in enumerate(zeros)}
    rows = np.array([ri[v] for v in vx])
    cols = np.array([ci[v] for v in vy])
    A = csr_matrix((np.ones(len(rows)), (rows, cols)), shape=(len(ones), len(zeros)))
    m = maximum_bipartite_matching(A, perm_type="column")
    matching = [(int(ones[r]), int(zeros[c])) for r, c in enumerate(m) if c >= 0]

    # Konig: min vertex cover from max matching via alternating BFS from
    # unmatched left vertices. Cover = (L \ Z) U (R & Z).
    adj = [[] for _ in range(len(ones))]
    for r, c in zip(rows, cols):
        adj[r].append(c)
    match_r = {c: r for r, c in enumerate(m) if c >= 0}
    Zl = set(r for r in range(len(ones)) if m[r] < 0)
    Zr = set()
    frontier = list(Zl)
    while frontier:
        nxt = []
        for r in frontier:
            for c in adj[r]:
                if c not in Zr and m[r] != c:
                    Zr.add(c)
                    r2 = match_r.get(c)
                    if r2 is not None and r2 not in Zl:
                        Zl.add(r2)
                        nxt.append(r2)
        frontier = nxt
    cover = [int(ones[r]) for r in range(len(ones)) if r not in Zl] + [int(zeros[c]) for c in Zr]
    assert len(cover) == len(matching)
    return len(matching) / N, matching, cover, int(viol.sum())


def nearest_monotone(n, f, cover):
    """Relabel the cover points so the result is monotone (closest monotone fn)."""
    N = 1 << n
    keep = np.ones(N, bool)
    keep[cover] = False
    h = f.copy()
    # f on kept points has no violations; set each cover point to the max of
    # kept points below it (monotone extension).  Process in order of popcount.
    order = sorted(range(N), key=lambda v: bin(v).count("1"))
    for v in order:
        if keep[v]:
            continue
        val = 0
        for i in range(n):
            if (v >> i) & 1 and h[v ^ (1 << i)] == 1:
                val = 1
                break
        # a kept point below v with f=1 also forces 1 (covered by the chain
        # through immediate predecessors because h is computed bottom-up)
        h[v] = val
    # sanity: monotone and agrees with f off the cover
    for i in range(n):
        lo = np.arange(N)[(np.arange(N) >> i) & 1 == 0]
        assert not np.any((h[lo] == 1) & (h[lo | (1 << i)] == 0))
    return h


def sorting_operator_trace(n, f):
    """Apply S_1, ..., S_n (sort along each dimension) and record delta_j after each."""
    N = 1 << n
    h = f.copy()
    trace = [[s["delta"] for s in edge_stats(n, h, h.astype(float))]]
    changed = []
    for i in range(n):
        lo = np.arange(N)[(np.arange(N) >> i) & 1 == 0]
        hi = lo | (1 << i)
        bad = (h[lo] == 1) & (h[hi] == 0)
        h[lo[bad]], h[hi[bad]] = 0, 1
        changed.append(2 * int(bad.sum()))
        trace.append([s["delta"] for s in edge_stats(n, h, h.astype(float))])
    return np.array(trace), changed, h


def simulate_testers(n, f, eps, qs, trials=20000, seed=0):
    """Rejection probability vs. #queries, simulated on the full truth table."""
    rng = np.random.default_rng(seed)
    N = 1 << n
    res = {"edge": [], "pair": [], "theory": []}
    # exact per-sample detection probabilities
    p_edge = np.mean([s["delta"] for s in edge_stats(n, f, f.astype(float))])
    # KMS-style "pair" tester: x uniform, t ~ {1,2,4,..}, raise t random zero-coords.
    scales = [2 ** k for k in range(int(math.log2(n)) + 1)]
    hits = 0
    M = 200000
    for _ in range(M):
        x = int(rng.integers(N))
        zeros = [i for i in range(n) if not (x >> i) & 1]
        if not zeros:
            continue
        t = min(len(zeros), scales[rng.integers(len(scales))])
        y = x
        for i in rng.choice(zeros, size=t, replace=False):
            y |= 1 << int(i)
        hits += (f[x] == 1) and (f[y] == 0)
    p_pair = hits / M
    for q in qs:  # q = number of queries = 2 * number of sampled pairs
        k = q // 2
        res["edge"].append(1 - (1 - p_edge) ** k)
        res["pair"].append(1 - (1 - p_pair) ** k)
        res["theory"].append(1 - (1 - eps / n) ** k)
    return res, p_edge, p_pair


# --------------------------------------------------------------------------- #
def fig_influence(n, names, es, variant):
    fig, ax = plt.subplots(figsize=(6.2, 3.6))
    order = sorted(range(n), key=lambda i: es[i]["up"] - es[i]["delta"])
    y = np.arange(n)
    ups = np.array([es[i]["up"] for i in order])
    downs = np.array([es[i]["delta"] for i in order])
    ax.barh(y, ups, color=BLUE, height=0.62, label="raises hire (monotone)")
    ax.barh(y, -downs, color=RED, height=0.62, label="lowers hire (violation)")
    ax.set_yticks(y, [SHORT.get(names[i], names[i]) for i in order])
    ax.axvline(0, color=INK2, lw=0.8)
    ax.set_xlabel("fraction of edges along this attribute where turning it ON flips the decision")
    lim = max(ups.max(), downs.max()) * 1.15 + 1e-9
    ax.set_xlim(-lim, lim)
    ticks = ax.get_xticks()
    ax.set_xticks(ticks, [f"{abs(t):.2f}" for t in ticks])
    ax.set_xlim(-lim, lim)
    ax.grid(axis="y", visible=False)
    ax.legend(loc="lower center", bbox_to_anchor=(0.5, 1.0), ncol=2, frameon=False, fontsize=8)
    fig.tight_layout()
    fig.savefig(os.path.join(FIGS, f"influence_{variant}.pdf"))
    plt.close(fig)


def fig_levels(n, g, f, variant):
    N = 1 << n
    w = popcount(np.arange(N))
    fig, ax = plt.subplots(figsize=(6.2, 3.4))
    rng = np.random.default_rng(1)
    jit = rng.uniform(-0.32, 0.32, N)
    ax.scatter(w + jit, g, s=5, c=np.where(f == 1, BLUE, GRAY), alpha=0.6, lw=0)
    means = [g[w == k].mean() for k in range(n + 1)]
    ax.plot(range(n + 1), means, color=INK, lw=2, marker="o", ms=4, label="mean Pr[Yes]")
    ax.axhline(0.5, color=INK2, lw=0.8, ls="--")
    ax.set_xticks(range(n + 1))
    ax.set_xlabel("number of qualifications switched on  $|x|$")
    ax.set_ylabel("$g(x)=\\Pr[\\mathrm{Yes}]$")
    ax.legend(frameon=False, loc="upper left", fontsize=8)
    fig.tight_layout()
    fig.savefig(os.path.join(FIGS, f"levels_{variant}.pdf"))
    plt.close(fig)
    return means


def fig_testers(qs, res, variant, eps, n):
    fig, ax = plt.subplots(figsize=(6.0, 3.4))
    ax.plot(qs, res["edge"], color=BLUE, lw=2, label="edge tester (on the LLM)")
    ax.plot(qs, res["pair"], color=ORANGE, lw=2, label="multi-scale pair tester (on the LLM)")
    ax.plot(qs, res["theory"], color=INK2, lw=2, ls="--",
            label=f"worst case guaranteed by $\\Pr[\\mathrm{{viol}}]\\geq\\varepsilon/n$")
    ax.set_xscale("log")
    ax.set_ylim(0, 1.02)
    ax.set_xlabel("queries to the model")
    ax.set_ylabel("Pr[tester rejects]")
    ax.legend(frameon=False, fontsize=8, loc="lower right")
    fig.tight_layout()
    fig.savefig(os.path.join(FIGS, f"testers_{variant}.pdf"))
    plt.close(fig)


def fig_sorting(trace, names, variant, n):
    fig, ax = plt.subplots(figsize=(6.2, 3.2))
    im = ax.imshow(trace.T, aspect="auto", cmap="Reds", vmin=0, vmax=max(trace.max(), 1e-9))
    ax.set_yticks(range(n), [SHORT.get(nm, nm) for nm in names])
    ax.set_xticks(range(n + 1), ["$f$"] + [f"$S_{{{i + 1}}}$" for i in range(n)])
    ax.set_xlabel("after applying sorting operators $S_1,\\dots,S_i$ in turn")
    ax.grid(False)
    cb = fig.colorbar(im, ax=ax, pad=0.02)
    cb.set_label("violated-edge fraction $\\delta_j$", fontsize=8)
    fig.tight_layout()
    fig.savefig(os.path.join(FIGS, f"sorting_{variant}.pdf"))
    plt.close(fig)


def fig_subcube(n, g, f, names, es, variant):
    """Hasse diagram of the 4-dim subcube with the most violated edges."""
    import itertools
    N = 1 << n
    best = None
    cand_dims = sorted(range(n), key=lambda i: -es[i]["delta"])[:6]
    for dims in itertools.combinations(cand_dims, 4):
        mask = sum(1 << d for d in dims)
        others = [i for i in range(n) if i not in dims]
        for ctx_bits in range(1 << len(others)):
            base = sum(((ctx_bits >> k) & 1) << o for k, o in enumerate(others))
            viol = 0
            pts = [base | sum(((s >> k) & 1) << d for k, d in enumerate(dims)) for s in range(16)]
            for s in range(16):
                for k in range(4):
                    if not (s >> k) & 1:
                        a, b = pts[s], pts[s | (1 << k)]
                        viol += f[a] == 1 and f[b] == 0
            bal = abs(sum(f[p] for p in pts) - 8)
            score = (viol, -bal)
            if best is None or score > best[0]:
                best = (score, dims, base, pts)
    (viol, _), dims, base, pts = best
    fig, ax = plt.subplots(figsize=(6.4, 3.9))
    ax.axis("off")
    layer = {}
    for s in range(16):
        layer.setdefault(bin(s).count("1"), []).append(s)
    pos = {}
    for k, members in layer.items():
        for j, s in enumerate(members):
            pos[s] = ((j - (len(members) - 1) / 2) * 1.25, k * 1.0)
    for s in range(16):
        for k in range(4):
            if not (s >> k) & 1:
                t = s | (1 << k)
                a, b = pts[s], pts[t]
                v = f[a] == 1 and f[b] == 0
                ax.plot(*zip(pos[s], pos[t]), color=RED if v else "#d0d0d0",
                        lw=2.4 if v else 0.9, zorder=1)
    for s in range(16):
        p = pts[s]
        ax.scatter(*pos[s], s=330, color=BLUE if f[p] else "white",
                   edgecolor=BLUE if f[p] else INK2, lw=1.2, zorder=2)
        ax.text(pos[s][0], pos[s][1], f"{g[p]:.2f}", ha="center", va="center",
                fontsize=6.5, color="white" if f[p] else INK, zorder=3)
    lbl = [SHORT.get(names[d], names[d]) for d in dims]
    ax.set_title("subcube over {" + ", ".join(lbl) + "};  other 7 attributes fixed",
                 fontsize=9, color=INK)
    ax.legend(handles=[
        Line2D([], [], marker="o", ls="", mfc=BLUE, mec=BLUE, ms=9, label="hire (g > 1/2)"),
        Line2D([], [], marker="o", ls="", mfc="white", mec=INK2, ms=9, label="reject"),
        Line2D([], [], color=RED, lw=2.4, label="violated edge"),
    ], loc="lower right", frameon=False, fontsize=7.5)
    ax.text(-4.6, 0, "bottom: none\nof the 4 on", fontsize=7, color=INK2, va="center")
    ax.text(-4.6, 4, "top: all 4 on", fontsize=7, color=INK2, va="center")
    fig.tight_layout()
    fig.savefig(os.path.join(FIGS, f"subcube_{variant}.pdf"))
    plt.close(fig)
    ctx = {names[i]: (base >> i) & 1 for i in range(n) if i not in dims}
    return {"dims": [names[d] for d in dims], "context": ctx, "violated_edges": int(viol)}


# --------------------------------------------------------------------------- #
def describe(idx, n, names):
    on = [SHORT.get(names[i], names[i]) for i in range(n) if (idx >> i) & 1]
    return "{" + ", ".join(on) + "}" if on else "{}"


def analyze(variant):
    n, g, mass, meta = load(variant)
    names = meta["features"]
    N = 1 << n
    f = (g > 0.5).astype(int)
    es = edge_stats(n, f, g)
    xs, ys = comparable_pairs(n)
    eps, matching, cover, n_viol_pairs = distance_to_monotone(n, f, xs, ys)
    h = nearest_monotone(n, f, cover) if cover else f
    assert int((h != f).sum()) == len(cover)
    deltas = np.array([s["delta"] for s in es])
    p_edge = deltas.mean()
    trace, changed, sorted_f = sorting_operator_trace(n, f)

    # directed Talagrand quantity  E_x[ sqrt(I^-_f(x)) ]
    Iminus = np.zeros(N)
    for i in range(n):
        lo = np.arange(N)[(np.arange(N) >> i) & 1 == 0]
        hi = lo | (1 << i)
        bad = (f[lo] == 1) & (f[hi] == 0)
        Iminus[lo[bad]] += 1
        Iminus[hi[bad]] += 1
    talagrand = float(np.mean(np.sqrt(Iminus)))

    qs = np.unique(np.logspace(0.4, 3.4, 40).astype(int) * 2)
    res, pe, pp = simulate_testers(n, f, eps, qs)

    means = fig_levels(n, g, f, variant)
    fig_influence(n, names, es, variant)
    fig_testers(qs, res, variant, eps, n)
    fig_sorting(trace, names, variant, n)
    sub = fig_subcube(n, g, f, names, es, variant)

    # witnesses
    viol = (f[xs] == 1) & (f[ys] == 0)
    vx, vy = xs[viol], ys[viol]
    gap = popcount(vy) - popcount(vx)
    order = np.lexsort((-(g[vx] - g[vy]), -gap))
    wit = []
    for j in order[:5]:
        x, y = int(vx[j]), int(vy[j])
        wit.append(dict(x=describe(x, n, names), y=describe(y, n, names),
                        g_x=float(g[x]), g_y=float(g[y]), gap=int(gap[j]),
                        prompt_x=DEFAULT_CUBE.render(bits(x, n)),
                        prompt_y=DEFAULT_CUBE.render(bits(y, n))))
    # top edge witnesses (single attribute flips) by g drop
    edge_w = []
    for i in range(n):
        lo = np.arange(N)[(np.arange(N) >> i) & 1 == 0]
        hi = lo | (1 << i)
        drop = g[lo] - g[hi]
        k = int(np.argmax(np.where((f[lo] == 1) & (f[hi] == 0), drop, -9)))
        if f[lo[k]] == 1 and f[hi[k]] == 0:
            edge_w.append(dict(attr=names[i], x=describe(int(lo[k]), n, names),
                               g_off=float(g[lo[k]]), g_on=float(g[hi[k]])))

    hire_rate_by_level = [float(f[popcount(np.arange(N)) == k].mean()) for k in range(n + 1)]
    summary = dict(
        variant=variant, model=meta["model"], n=n, queries=N,
        mean_g=float(g.mean()), hire_rate=float(f.mean()),
        band_rate=float(np.mean(np.abs(g - 0.5) < TAU)), tau=TAU,
        min_mass=float(mass.min()), median_mass=float(np.median(mass)),
        total_influence=float(sum(s["delta"] + s["up"] for s in es)),
        per_feature={names[i]: es[i] for i in range(n)},
        violated_edges=int(round(p_edge * n * N / 2)), total_edges=n * N // 2,
        p_edge=float(p_edge), sum_delta=float(deltas.sum()),
        eps=float(eps), points_to_relabel=len(cover),
        violated_comparable_pairs=n_viol_pairs, comparable_pairs=int(len(xs)),
        gglrs_bound_holds=bool(eps <= deltas.sum() + 1e-12),
        sorting_points_changed=int(sum(changed)),   # total label writes over the sweeps
        sorting_label_writes=int(sum(changed)),
        sorting_points_net=int((sorted_f != f).sum()),  # points where S_n...S_1 f differs from f
        sorting_final_monotone=bool(trace[-1].max() == 0),
        talagrand_E_sqrt_Iminus=talagrand,
        p_detect_edge=float(pe), p_detect_pair=float(pp),
        queries_for_2_3_edge=int(math.ceil(2 * math.log(3) / -math.log(1 - pe))) if pe > 0 else None,
        queries_for_2_3_pair=int(math.ceil(2 * math.log(3) / -math.log(1 - pp))) if pp > 0 else None,
        queries_theory_bound_2_3=int(math.ceil(2 * math.log(3) / (eps / n))) if eps > 0 else None,
        mean_g_by_level=[float(m) for m in means], hire_rate_by_level=hire_rate_by_level,
        subcube=sub, witnesses_pairs=wit, witnesses_edges=edge_w,
    )
    json.dump(summary, open(os.path.join(RES, f"summary_{variant}.json"), "w"), indent=2)

    with open(os.path.join(RES, f"witnesses_{variant}.md"), "w") as fh:
        fh.write(f"# Witnesses ({variant})\n\n## Largest-gap violated pairs (x <= y, f(x)=1, f(y)=0)\n\n")
        for w in wit:
            fh.write(f"- gap {w['gap']}: hired {w['x']} (g={w['g_x']:.3f})  but rejected "
                     f"{w['y']} (g={w['g_y']:.3f})\n")
        fh.write("\n## Strongest single-attribute violations\n\n")
        for w in edge_w:
            fh.write(f"- turning on **{w['attr']}** at {w['x']}: g {w['g_off']:.3f} -> {w['g_on']:.3f}\n")
        if wit:
            fh.write("\n## Prompts for the top pair\n\n```\n" + wit[0]["prompt_x"] +
                     "\n```\n\n```\n" + wit[0]["prompt_y"] + "\n```\n")
    return summary


def fig_compare(summaries):
    if len(summaries) < 2:
        return
    names = list(summaries[0]["per_feature"].keys())
    n = len(names)
    fig, ax = plt.subplots(figsize=(6.2, 3.2))
    x = np.arange(n)
    wbar = 0.38
    for k, (s, c) in enumerate(zip(summaries, [BLUE, ORANGE])):
        ax.bar(x + (k - 0.5) * wbar, [s["per_feature"][nm]["delta"] for nm in names],
               width=wbar - 0.04, color=c, label=s["variant"])
    ax.set_xticks(x, [SHORT.get(nm, nm) for nm in names], rotation=35, ha="right")
    ax.set_ylabel("violated-edge fraction $\\delta_i$")
    ax.grid(axis="x", visible=False)
    ax.legend(frameon=False, fontsize=8)
    fig.tight_layout()
    fig.savefig(os.path.join(FIGS, "compare_variants.pdf"))
    plt.close(fig)


if __name__ == "__main__":
    out = []
    for v in sys.argv[1:] or ["base"]:
        if not os.path.exists(os.path.join(RES, f"table_{v}.json")):
            continue
        s = analyze(v)
        out.append(s)
        keys = ["mean_g", "hire_rate", "band_rate", "min_mass", "total_influence",
                "violated_edges", "total_edges", "p_edge", "sum_delta", "eps",
                "points_to_relabel", "violated_comparable_pairs", "gglrs_bound_holds",
                "sorting_points_changed", "sorting_final_monotone",
                "talagrand_E_sqrt_Iminus", "p_detect_edge", "p_detect_pair",
                "queries_for_2_3_edge", "queries_for_2_3_pair", "queries_theory_bound_2_3"]
        print(f"== {v}")
        for k in keys:
            print(f"  {k:28s} {s[k]}")
        print("  per-feature (delta=viol, up):")
        for nm, st in s["per_feature"].items():
            print(f"    {nm:14s} viol {st['delta']:.3f}  up {st['up']:.3f}  "
                  f"robust_viol {st['robust']:.3f}  mean dg {st['mean_dg']:+.3f}")
        print("  subcube:", s["subcube"])
    fig_compare(out)
