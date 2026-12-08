/* Figure 1 — a judge's pairwise verdicts are a graph, and equally an adjacency matrix.
 * Goes after the paragraph that follows Claim 6.1.2. Uses a small purpose-built example
 * (eight answers to one question), not the running graph: the point is to see one verdict
 * break transitivity, and the clusters and their entropy vanish with it. */
(function (root) {
  "use strict";
  var L6 = root.L6, C = L6.C;

  var QUESTION = "What is the capital of Australia?";
  var ANSWERS = ["Canberra", "It’s Canberra.", "Canberra, ACT", "The capital is Canberra", "Sydney", "Sydney, NSW", "Melbourne", "Australian Capital Territory"];
  var CLIQUES = [[0, 1, 2, 3], [4, 5], [6], [7]];   // what a consistent judge says
  var EXTRA = [2, 7];                               // the one verdict that breaks it: 3 ≡ 8
  var N = ANSWERS.length;

  /* graph view geometry (viewBox units) */
  var GW = 392, GH = 336, CX = 192, CY = 168, RX = 80, RY = 100, NR = 11;
  /* where each answer's text sits, relative to its vertex: always outside the ring */
  var LABEL = [
    { anchor: "start", dx: -9, dy: -21 },
    { anchor: "start", dx: 19, dy: 1 },
    { anchor: "start", dx: 19, dy: 8 },
    { anchor: "start", dx: -9, dy: 31 },
    { anchor: "end", dx: 9, dy: 31 },
    { anchor: "end", dx: -19, dy: 8 },
    { anchor: "end", dx: -19, dy: 1 },
    { anchor: "end", dx: 9, dy: -36, lines: ["“Australian Capital", "Territory”"] }
  ];
  /* matrix view geometry */
  var S = 33, X0 = 22, Y0 = 24, MW = X0 + N * S + 2, MH = Y0 + N * S + 4;
  var DIAG = "#e9e4d8", ZERO = "rgba(251, 249, 244, 0.6)";

  function q(i) { return "“" + ANSWERS[i] + "”"; }
  /* maths with a readable plain-text stand-in for when KaTeX has not loaded */
  function tx(src, plain) { return root.katex ? L6.tex(src) : "<span>" + plain + "</span>"; }
  var SUB = "₀₁₂₃₄₅₆₇₈₉";
  function P3() { return tx("P_3", "P₃"); }
  function path3(t) { return '<span class="f1-p3">' + L6.vname(t[0]) + " – " + L6.vname(t[1]) + " – " + L6.vname(t[2]) + "</span>"; }
  function listOf(arr) {
    var names = arr.map(L6.vname);
    return names.length < 2 ? names.join("") : names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
  }
  function presetGraph(name) {
    var g = L6.emptyGraph(N);
    CLIQUES.forEach(function (cl) { for (var a = 0; a < cl.length; a++) for (var b = a + 1; b < cl.length; b++) L6.setEdge(g, cl[a], cl[b], 1); });
    if (name === "bad") L6.setEdge(g, EXTRA[0], EXTRA[1], 1);
    return g;
  }
  function sameGraph(a, b) { for (var k = 0; k < a.adj.length; k++) if (a.adj[k] !== b.adj[k]) return false; return true; }

  /* SVG text whose colour survives the stage stylesheet (author CSS beats a fill attribute). */
  function txt(parent, x, y, s, o) {
    o = o || {};
    var t = L6.svg("text", {
      x: x, y: y, text: s, "text-anchor": o.anchor || "middle", "font-size": o.size || 12, "font-weight": o.weight || null,
      "pointer-events": "none", style: "fill:" + (o.fill || C.FOG) + ";font-variant-numeric:tabular-nums"
    }, parent);
    if (o.halo) { t.setAttribute("stroke", C.INK); t.setAttribute("stroke-width", 3.2); t.setAttribute("stroke-linejoin", "round"); t.setAttribute("paint-order", "stroke"); }
    return t;
  }

  function injectStyle() {
    if (document.getElementById("fig1-style")) return;
    var css =
      "#fig1 .f1-views{display:flex;flex-wrap:wrap;justify-content:center;align-items:flex-start;gap:16px 12px}" +
      "#fig1 .f1-view{min-width:0}" +
      "#fig1 .f1-view.is-graph{flex:1 1 340px;max-width:430px}" +
      "#fig1 .f1-view.is-matrix{flex:0 1 " + MW + "px}" +
      "#fig1 .f1-view>.l6-label{margin:2px 0 8px}" +
      "#fig1 .f1-view>.l6-label .katex{font-size:1.2em;color:var(--fog);letter-spacing:0}" +
      "#fig1 .f1-verdict{font:600 15.5px/1.3 var(--sans);color:var(--ivory);margin:0 0 6px}" +
      "#fig1 .f1-verdict.is-bad{color:var(--coral)}" +
      "#fig1 .f1-chips{display:flex;flex-wrap:wrap;gap:5px 14px;margin:0 0 9px}" +
      "#fig1 .f1-chip{display:inline-flex;align-items:center;gap:7px;font-size:13.5px;color:var(--ivory);font-variant-numeric:tabular-nums;white-space:nowrap}" +
      "#fig1 .f1-chip i{width:9px;height:9px;border-radius:50%;flex:none}" +
      "#fig1 .f1-legend{margin:16px 0 2px}" +
      "#fig1 .f1-legend .l6-sw.is-ring{border-width:1.5px}" +
      "#fig1 .f1-p3{white-space:nowrap;font-variant-numeric:tabular-nums}" +
      "#fig1 .l6-card .f1-p3{color:var(--ivory)}" +
      "#fig1 svg .f1-hit:focus{outline:none}" +
      "#fig1 svg .f1-hit:focus-visible{outline:2px solid var(--gold);outline-offset:1px}";
    var el = L6.h("style", { id: "fig1-style" });
    el.textContent = css;
    document.head.appendChild(el);
  }

  L6.register("fig1", function (mount) {
    var PRESETS = { ok: presetGraph("ok"), bad: presetGraph("bad") };
    var g = presetGraph("bad");
    var state = { hover: null };      // null | {kind: "node", i} | {kind: "pair", i, j} | {kind: "diag", i}
    var an;                           // what the current verdicts amount to; see analyse()

    var fig = L6.figure(mount, {
      num: 1, ref: "§6.1, Claim 6.1.2", side: true,
      title: "A judge’s verdicts are a graph, and a matrix",
      sub: "Eight sampled answers to “" + QUESTION + "” An LLM judge is asked of every pair: are these two the same answer?",
      hint: "Hover a vertex, an edge or a cell · click a cell to flip that verdict",
      caption: "The same pairwise verdicts, drawn twice: as a graph on the eight answers, with an edge wherever the judge says “same”, and as its adjacency matrix " + L6.tex("A") +
        " (Definition 6.1.1). The inconsistent judge differs from the consistent one in a single verdict, and that is enough to break transitivity: each coral path with its dashed missing edge is an induced " + P3() +
        ", the certificate of Claim 6.1.2 that this is not an equivalence relation. Click cells (or edges) to repair or break the relation, and watch the clusters, and with them the entropy of the group sizes, appear and disappear."
    });
    injectStyle();

    /* controls */
    var seg = L6.segmented(fig.controls, [
      { value: "ok", label: "Consistent judge" }, { value: "bad", label: "Inconsistent judge" }
    ], "bad", function (v) { load(v); }, "Which judge");
    L6.button(fig.controls, "Reset", function () { load("bad"); }, true);

    /* stage: two linked views */
    var views = L6.h("div", { class: "f1-views" });
    var gBox = L6.h("div", { class: "f1-view is-graph" }, [L6.h("p", { class: "l6-label", text: "The judge’s verdicts as a graph" })]);
    var mBox = L6.h("div", { class: "f1-view is-matrix" }, [L6.h("p", { class: "l6-label", html: "…as a matrix " + L6.tex("A") })]);
    views.appendChild(gBox); views.appendChild(mBox); fig.main.appendChild(views);

    var gs = L6.svg("svg", { viewBox: "0 0 " + GW + " " + GH, role: "group", "aria-label": "Graph: one vertex per answer, an edge where the judge says the two answers are the same" }, gBox);
    var gl = {};
    ["hull", "edges", "nodes", "labels", "edgehit", "nodehit"].forEach(function (k) { gl[k] = L6.svg("g", null, gs); });
    var ms = L6.svg("svg", { viewBox: "0 0 " + MW + " " + MH, role: "group", "aria-label": "Adjacency matrix of the verdicts; arrow keys move, Enter flips a verdict" }, mBox);
    var ml = {};
    ["band", "cells", "over", "idx", "hit"].forEach(function (k) { ml[k] = L6.svg("g", null, ms); });

    var pts = L6.range(N).map(function (i) {
      var th = (-67.5 + 45 * i) * Math.PI / 180;
      return { x: CX + RX * Math.cos(th), y: CY + RY * Math.sin(th) };
    });

    /* side */
    var status = L6.card(fig.side, "Equivalence relation?", false);
    var tiles = L6.stats(fig.side, [{ key: "p3", label: "induced P₃" }, { key: "k", label: "clusters" }, { key: "H", label: "entropy" }]);
    var detail = L6.card(fig.side, "Semantic entropy", true);
    var legendBox = L6.h("div", { class: "f1-legend" }); fig.main.appendChild(legendBox);

    /* ---------- the model of this figure ---------- */

    function analyse() {
      var p3s = L6.inducedP3s(g);
      var a = { p3s: p3s, ok: p3s.length === 0, edge: new Uint8Array(N * N), miss: new Uint8Array(N * N), clusters: [], cid: new Int16Array(N).fill(-1), H: NaN };
      function mark(arr, i, j) { arr[i * N + j] = 1; arr[j * N + i] = 1; }
      p3s.forEach(function (t) { mark(a.edge, t[0], t[1]); mark(a.edge, t[1], t[2]); mark(a.miss, t[0], t[2]); });
      if (a.ok) {
        a.clusters = L6.components(g, L6.range(N)).sort(function (x, y) { return y.length - x.length || x[0] - y[0]; });
        a.H = 0;
        a.clusters.forEach(function (cl, k) {
          cl.forEach(function (v) { a.cid[v] = k; });
          var p = cl.length / N;
          a.H -= p * Math.log(p) / Math.LN2;
        });
      }
      return a;
    }
    /* the induced P3 copies that use the pair {i, j}, as an edge or as the missing pair */
    function p3sOf(i, j) {
      return an.p3s.filter(function (t) {
        return (t.indexOf(i) >= 0 && t.indexOf(j) >= 0);
      });
    }

    function load(name) {
      g = presetGraph(name); state.hover = null;
      recompute();
    }
    function flip(i, j) {
      if (i === j || i < 0 || j < 0 || i >= N || j >= N) return;
      L6.setEdge(g, i, j, L6.has(g, i, j) ? 0 : 1);
    }
    function setHover(h) { state.hover = h; paint(); }

    /* ---------- persistent hit targets ---------- */

    function leave(e) { if (e && e.pointerType === "touch") return; setHover(null); }   // a tap keeps its highlight until the next tap

    pts.forEach(function (p, i) {
      var hit = L6.svg("circle", { cx: p.x, cy: p.y, r: NR + 5, fill: "transparent", class: "is-hit f1-hit", tabindex: 0, role: "img", "aria-label": "Answer " + L6.vname(i) + ": " + ANSWERS[i] }, gl.nodehit);
      hit.addEventListener("pointerenter", function () { setHover({ kind: "node", i: i }); });
      hit.addEventListener("pointerleave", leave);
      hit.addEventListener("focus", function () { setHover({ kind: "node", i: i }); });
      hit.addEventListener("blur", function () { setHover(null); });
      hit.addEventListener("click", function () { setHover({ kind: "node", i: i }); });
    });

    var cellHit = [], roving = { r: 0, c: 1 };
    function cellHover(r, c) { return r === c ? { kind: "diag", i: r } : { kind: "pair", i: r, j: c }; }
    function moveFocus(r, c) {
      r = Math.max(0, Math.min(N - 1, r)); c = Math.max(0, Math.min(N - 1, c));
      cellHit[roving.r][roving.c].setAttribute("tabindex", -1);
      roving = { r: r, c: c };
      cellHit[r][c].setAttribute("tabindex", 0);
      cellHit[r][c].focus();
    }
    L6.range(N).forEach(function (r) {
      cellHit.push(L6.range(N).map(function (c) {
        var hit = L6.svg("rect", { x: X0 + c * S, y: Y0 + r * S, width: S, height: S, fill: "transparent", class: (r === c ? "" : "is-hit ") + "f1-hit", tabindex: (r === roving.r && c === roving.c) ? 0 : -1, role: "button" }, ml.hit);
        hit.addEventListener("pointerenter", function () { setHover(cellHover(r, c)); });
        hit.addEventListener("pointerleave", leave);
        hit.addEventListener("focus", function () { setHover(cellHover(r, c)); });
        hit.addEventListener("blur", function () { setHover(null); });
        hit.addEventListener("click", function () {
          if (r === c) return;
          flip(r, c); state.hover = cellHover(r, c); recompute();
        });
        hit.addEventListener("keydown", function (e) {
          var k = e.key;
          if (k === "Enter" || k === " ") { e.preventDefault(); if (r !== c) { flip(r, c); state.hover = cellHover(r, c); recompute(); } }
          else if (k === "ArrowRight") { e.preventDefault(); moveFocus(r, c + 1); }
          else if (k === "ArrowLeft") { e.preventDefault(); moveFocus(r, c - 1); }
          else if (k === "ArrowDown") { e.preventDefault(); moveFocus(r + 1, c); }
          else if (k === "ArrowUp") { e.preventDefault(); moveFocus(r - 1, c); }
        });
        return hit;
      }));
    });

    /* a tap on empty stage clears a highlight left by an earlier tap */
    fig.stage.addEventListener("pointerdown", function (e) {
      if (e.pointerType !== "touch" || !state.hover) return;
      var t = e.target;
      if (t && t.classList && t.classList.contains("f1-hit")) return;
      setHover(null);
    });

    function buildEdgeHits() {
      L6.clear(gl.edgehit);
      for (var i = 0; i < N; i++) for (var j = i + 1; j < N; j++) {
        if (!L6.has(g, i, j)) continue;
        (function (i, j) {
          var hit = L6.svg("line", { x1: pts[i].x, y1: pts[i].y, x2: pts[j].x, y2: pts[j].y, stroke: "transparent", "stroke-width": 13, "stroke-linecap": "round", class: "is-hit f1-hit" }, gl.edgehit);
          hit.addEventListener("pointerenter", function () { setHover({ kind: "pair", i: i, j: j }); });
          hit.addEventListener("pointerleave", leave);
          hit.addEventListener("click", function () { L6.setEdge(g, i, j, 0); state.hover = null; recompute(); });
        })(i, j);
      }
    }

    /* ---------- everything that changes only when a verdict changes ---------- */

    function recompute() {
      an = analyse();
      var which = sameGraph(g, PRESETS.ok) ? "ok" : sameGraph(g, PRESETS.bad) ? "bad" : null;
      seg.set(which);
      buildEdgeHits();
      for (var r = 0; r < N; r++) for (var c = 0; c < N; c++)
        cellHit[r][c].setAttribute("aria-label", r === c ? "Diagonal, answer " + L6.vname(r) + ": never counted"
          : "Answers " + L6.vname(r) + " and " + L6.vname(c) + ": judged " + (L6.has(g, r, c) ? "the same" : "different") + ". Press Enter to flip.");

      var m = an.p3s.length;
      if (an.ok) {
        var sizes = an.clusters.map(function (cl) { return cl.length; }), one = sizes.length === 1;
        status.set('<p class="f1-verdict">Equivalence relation</p>' +
          "<p>No induced " + P3() + " anywhere: the graph is " + (one ? "a single clique, and that clique is the only cluster.</p>"
            : "a union of <b>" + an.clusters.length + "</b> vertex-disjoint cliques, and each clique is a cluster.</p>"));
        detail.set('<div class="f1-chips">' + an.clusters.map(function (cl, k) {
          return '<span class="f1-chip"><i style="background:' + L6.clusterColor(k) + '"></i>' + L6.vset(cl) + "</span>";
        }).join("") + "</div>" +
          "<p>" + (one ? "One group of size <b>" : "Group sizes <b>") + sizes.join(", ") + "</b> out of " + tx("n = " + N, "n = " + N) + " answers.</p>" +
          "<p>" + (one ? "Share " : "Shares ") + tx("p_k", "pₖ") + " = " + sizes.map(function (s) { return s + "/" + N; }).join(", ") + ", so</p>" +
          "<p>" + tx("H = -\\textstyle\\sum_k p_k \\log_2 p_k = " + L6.fmt(an.H, 2), "H = −Σ pₖ log₂ pₖ = " + L6.fmt(an.H, 2)) + " bits.</p>");
        tiles.set("p3", "0"); tiles.set("k", String(an.clusters.length)); tiles.set("H", L6.fmt(an.H, 2) + "<small>bits</small>");
      } else {
        status.set('<p class="f1-verdict is-bad">Not an equivalence relation</p>' +
          "<p>The graph contains <b>" + m + "</b> induced " + P3() + (m === 1 ? " copy: " : " copies" + (m > 3 ? ". The first three: " : ": ")) +
          an.p3s.slice(0, 3).map(path3).join(", ") + ".</p>");
        detail.set("<p><b>Undefined.</b> The judge is not transitive, so there is no consistent way to sort the answers into groups: no group sizes, and no entropy " + tx("H = -\\textstyle\\sum_k p_k \\log_2 p_k", "H = −Σ pₖ log₂ pₖ") + " of them.</p>");
        tiles.set("p3", '<span style="color:' + C.CORAL + '">' + m + "</span>"); tiles.set("k", "–"); tiles.set("H", "–");
      }

      L6.clear(legendBox);
      var same = an.ok ? { color: L6.clusterColor(0), square: true, label: "same: an edge, a 1, in its cluster’s colour" } : { color: C.IVORY, square: true, label: "same: an edge, a 1" };
      var rest = [{ color: C.MUTED, square: true, ring: true, label: "different: no edge, a 0" }, { color: "#d6d0c2", square: true, label: "diagonal, never counted" }];
      var ul = L6.legend(legendBox, an.ok ? [same].concat(rest) : [same,
        { color: C.CORAL, square: true, ring: true, label: "same, and part of an induced P₃" },
        { color: C.CORAL, square: true, ring: true, label: "the verdict that P₃ is missing" }
      ].concat(rest));
      if (!an.ok) ul.children[2].firstChild.style.borderStyle = "dashed";
      paint();
    }

    /* ---------- everything that also changes on hover ---------- */

    function line(i, j, color, o) { return L6.glowLine(gl.edges, pts[i].x, pts[i].y, pts[j].x, pts[j].y, color, o); }

    function paint() {
      var hv = state.hover, i, j, k;
      var hnode = hv && hv.kind === "node" ? hv.i : null;
      var hpair = hv && hv.kind === "pair" ? hv : null;
      var hp3 = hpair ? (p3sOf(hpair.i, hpair.j)[0] || null) : null;
      var lit = null;                                         // null: nothing is dimmed
      if (hnode !== null) { lit = {}; lit[hnode] = true; L6.neighbors(g, hnode).forEach(function (v) { lit[v] = true; }); }
      if (hpair) { lit = {}; lit[hpair.i] = lit[hpair.j] = true; if (hp3) hp3.forEach(function (v) { lit[v] = true; }); }
      function isPair(a, b) { return hpair && ((a === hpair.i && b === hpair.j) || (a === hpair.j && b === hpair.i)); }
      function inP3(a, b) { return hp3 && hp3.indexOf(a) >= 0 && hp3.indexOf(b) >= 0; }

      /* --- graph --- */
      L6.clear(gl.hull); L6.clear(gl.edges); L6.clear(gl.nodes); L6.clear(gl.labels);
      if (an.ok) an.clusters.forEach(function (cl, c) {
        if (cl.length >= 2) L6.blob(gl.hull, cl.map(function (v) { return pts[v]; }), L6.clusterColor(c), { pad: 21, opacity: lit ? 0.08 : 0.14 });
      });

      for (i = 0; i < N; i++) for (j = i + 1; j < N; j++) {
        k = i * N + j;
        var on = L6.has(g, i, j), missing = !on && an.miss[k] === 1;
        var role = !lit ? "base" : (hnode !== null ? (i === hnode || j === hnode) : (isPair(i, j) || inP3(i, j))) ? "lit" : "dim";
        if (!on && !missing) {
          if (isPair(i, j)) line(i, j, C.FOG, { width: 1.4, dash: "2 6", opacity: 0.8 });   // an absent pair, shown only while it is pointed at
          continue;
        }
        var col = on ? (an.ok ? L6.clusterColor(an.cid[i]) : an.edge[k] ? C.CORAL : C.IVORY) : C.CORAL;
        if (role === "lit" && hp3 && inP3(i, j)) col = C.EMBER;
        if (role === "dim") line(i, j, col, { width: 1.2, opacity: 0.13, haloOpacity: 0, dash: on ? null : "5 6" });
        else if (!on) line(i, j, col, { width: role === "lit" ? 1.9 : 1.5, dash: "5 6", opacity: role === "lit" ? 1 : 0.85 });
        else if (role === "lit") line(i, j, col, { width: 2.8, haloOpacity: 0.26 });
        else if (!an.ok && !an.edge[k]) line(i, j, col, { width: 1.5, opacity: 0.62, haloOpacity: 0.06 });
        else line(i, j, col, { width: 2.1, opacity: 0.96, haloOpacity: 0.18 });
      }

      for (i = 0; i < N; i++) {
        var p = pts[i], dim = lit && !lit[i], nc = an.ok ? L6.clusterColor(an.cid[i]) : C.IVORY;
        var subject = hv && (hv.i === i || (hpair && hpair.j === i));
        var inHot = hp3 && hp3.indexOf(i) >= 0;
        var grp = L6.svg("g", { opacity: dim ? 0.3 : 1, "pointer-events": "none" }, gl.nodes);
        var halo = inHot ? C.EMBER : nc;
        L6.svg("circle", { cx: p.x, cy: p.y, r: NR + 9, fill: halo, "fill-opacity": inHot ? 0.12 : 0.06 }, grp);
        L6.svg("circle", { cx: p.x, cy: p.y, r: NR + 4.5, fill: halo, "fill-opacity": inHot ? 0.26 : 0.15 }, grp);
        L6.svg("circle", { cx: p.x, cy: p.y, r: NR, fill: nc, stroke: C.INK, "stroke-width": 1.5 }, grp);
        if (subject || inHot) L6.svg("circle", { cx: p.x, cy: p.y, r: NR + 4, fill: "none", stroke: inHot ? C.EMBER : C.IVORY, "stroke-width": 1.6 }, grp);
        txt(grp, p.x, p.y + 4.4, L6.vname(i), { size: 12.5, weight: 600, fill: C.INK });

        var L = LABEL[i], lines = L.lines || [q(i)];
        var lg = L6.svg("g", { opacity: dim ? 0.38 : 1, "pointer-events": "none" }, gl.labels);
        for (k = 0; k < lines.length; k++)
          txt(lg, p.x + L.dx, p.y + L.dy + k * 15, lines[k], { anchor: L.anchor, size: 12, fill: lit && lit[i] ? C.IVORY : C.FOG, halo: true });
      }

      /* --- matrix --- */
      L6.clear(ml.band); L6.clear(ml.cells); L6.clear(ml.over); L6.clear(ml.idx);
      if (hnode !== null) {
        L6.svg("rect", { x: X0 - 1, y: Y0 + hnode * S, width: N * S + 2, height: S, rx: 5, fill: C.IVORY, "fill-opacity": 0.09 }, ml.band);
        L6.svg("rect", { x: X0 + hnode * S, y: Y0 - 1, width: S, height: N * S + 2, rx: 5, fill: C.IVORY, "fill-opacity": 0.09 }, ml.band);
      }
      for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
        var x = X0 + c * S, y = Y0 + r * S, kk = r * N + c;
        var focus = !lit || (hnode !== null ? (r === hnode || c === hnode) : (r !== c && (isPair(r, c) || inP3(r, c))));
        var cg = L6.svg("g", { opacity: focus ? 1 : 0.28, "pointer-events": "none" }, ml.cells);
        if (r === c) { L6.svg("rect", { x: x + 1.5, y: y + 1.5, width: S - 3, height: S - 3, rx: 3.5, fill: DIAG }, cg); continue; }
        if (L6.has(g, r, c)) {
          var hot = !an.ok && an.edge[kk] === 1;
          L6.svg("rect", { x: x + 1.5, y: y + 1.5, width: S - 3, height: S - 3, rx: 3.5, fill: an.ok ? L6.clusterColor(an.cid[r]) : C.IVORY, "fill-opacity": 0.95 }, cg);
          if (hot) L6.svg("rect", { x: x + 2.9, y: y + 2.9, width: S - 5.8, height: S - 5.8, rx: 2.6, fill: "none", stroke: C.CORAL, "stroke-width": 2.8 }, cg);
          txt(cg, x + S / 2, y + S / 2 + 4.3, "1", { size: 12, weight: 600, fill: C.INK });
        } else {
          var gap = an.miss[kk] === 1;
          L6.svg("rect", { x: x + 2, y: y + 2, width: S - 4, height: S - 4, rx: 3.2, fill: ZERO, stroke: gap ? C.CORAL : C.LINE_HI, "stroke-width": gap ? 1.7 : 1, "stroke-dasharray": gap ? "4 3" : null }, cg);
          txt(cg, x + S / 2, y + S / 2 + 4.3, "0", { size: 12, fill: gap ? C.CORAL : C.MUTED });
        }
      }
      if (hv && hv.kind !== "node") {
        var marks = hpair ? [[hpair.i, hpair.j], [hpair.j, hpair.i]] : [[hv.i, hv.i]];
        marks.forEach(function (rc) {
          var x = X0 + rc[1] * S, y = Y0 + rc[0] * S;
          L6.svg("rect", { x: x - 1.5, y: y - 1.5, width: S + 3, height: S + 3, rx: 5.5, fill: "none", stroke: C.IVORY, "stroke-width": 5, "stroke-opacity": 0.16, "pointer-events": "none" }, ml.over);
          L6.svg("rect", { x: x - 0.5, y: y - 0.5, width: S + 1, height: S + 1, rx: 5, fill: "none", stroke: C.IVORY, "stroke-width": 1.7, "pointer-events": "none" }, ml.over);
        });
      }
      for (i = 0; i < N; i++) {
        var hi = hv && (hv.i === i || hv.j === i);
        var io = { size: 12, fill: hi ? C.IVORY : hv ? C.MUTED : C.FOG, weight: hi ? 600 : null };
        txt(ml.idx, X0 + i * S + S / 2, Y0 - 9, L6.vname(i), io);
        txt(ml.idx, X0 - 12, Y0 + i * S + S / 2 + 4.3, L6.vname(i), io);
      }

      /* --- readout --- */
      if (!hv) fig.clearReadout();
      else if (hv.kind === "node") fig.setReadout(nodeLine(hv.i));
      else if (hv.kind === "diag") fig.setReadout("<b>Answer " + L6.vname(hv.i) + "</b> is trivially the same as itself: the diagonal holds no verdict and is never counted.");
      else fig.setReadout(pairLine(hv.i, hv.j));
    }

    function nodeLine(i) {
      var nb = L6.neighbors(g, i), s = "<b>Answer " + L6.vname(i) + "</b>, " + q(i) + ": ";
      if (!nb.length) return s + "the judge calls it different from every other answer" + (an.ok ? ", so it is a cluster of its own." : ".");
      s += "the judge calls it the same as " + listOf(nb);
      if (an.ok) return s + ", and together they form the cluster " + L6.vset(an.clusters[an.cid[i]]) + ".";
      var centre = an.p3s.filter(function (t) { return t[1] === i; })[0];
      if (centre) return s + ", but calls " + L6.vname(centre[0]) + " and " + L6.vname(centre[2]) + " different, so " + path3(centre) + " is an induced " + P3() + ".";
      var end = an.p3s.filter(function (t) { return t[0] === i || t[2] === i; })[0];
      if (end) return s + ", and it is one end of the induced " + P3() + "&nbsp; " + path3(end) + ".";
      return s + ".";
    }

    function pairLine(i, j) {
      var on = L6.has(g, i, j), rel = p3sOf(i, j);
      var s = "judge(" + q(i) + ", " + q(j) + ") = " + (on ? "same" : "different") + ", so " +
        tx("A_{" + L6.vname(i) + L6.vname(j) + "} = A_{" + L6.vname(j) + L6.vname(i) + "} = " + (on ? 1 : 0),
          "A" + SUB[i + 1] + SUB[j + 1] + " = A" + SUB[j + 1] + SUB[i + 1] + " = " + (on ? 1 : 0)) + ".";
      if (rel.length) s += " This pair is " + (on ? "an edge" : "the missing edge") + " of the induced " + P3() + "&nbsp; " + path3(rel[0]) + (rel.length > 1 ? " (and of " + (rel.length - 1) + " more)" : "") + ".";
      else if (an.ok && on) s += " Both answers sit in the cluster " + L6.vset(an.clusters[an.cid[i]]) + ".";
      return s;
    }

    recompute();
    return {
      setState: function (s) {
        s = s || {};
        if (s.preset === "ok" || s.preset === "bad") g = presetGraph(s.preset);
        if (s.flips) s.flips.forEach(function (pr) { flip(pr[0] - 1, pr[1] - 1); });
        state.hover = null;
        if (s.hoverNode) state.hover = { kind: "node", i: s.hoverNode - 1 };
        if (s.hoverCell) state.hover = cellHover(s.hoverCell[0] - 1, s.hoverCell[1] - 1);
        recompute();
      }
    };
  });
})(window);
