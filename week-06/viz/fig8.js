/* Figure 8 — why a random V1 makes W large.
 * Goes after the proof of Claim 6.3.5. The proof's three lines, drawn: each vertex can lose
 * deg(i) * (1 - deg(i)/n)^r in expectation, that is largest near degree n/(r+1), and it never
 * exceeds n/(er). The side panel adds the vertices up, applies Markov, and checks by simulation.
 * V1 is r independent uniform vertices (with replacement), as in the notes' calculation. */
(function (root) {
  "use strict";
  var L6 = root.L6, C = L6.C;

  /* KaTeX when it is there, a readable plain-text version when it is not. */
  function tx(src, plain) { return root.katex ? L6.tex(src) : "<span>" + L6.esc(plain) + "</span>"; }

  /* Keep punctuation on the same line as the formula it follows (and an opening bracket with the one it precedes). */
  function glue(rootEl) {
    var list = rootEl.querySelectorAll(".katex"), i, el, next, prev, m, tail, head, wrap;
    for (i = 0; i < list.length; i++) {
      el = list[i];
      if (el.parentNode.className === "f8-glue") continue;
      next = el.nextSibling; prev = el.previousSibling;
      tail = next && next.nodeType === 3 && (m = /^[.,:;)’]+/.exec(next.nodeValue)) ? m[0] : "";
      head = prev && prev.nodeType === 3 && /\($/.test(prev.nodeValue) ? "(" : "";
      if (!tail && !head) continue;
      wrap = document.createElement("span"); wrap.className = "f8-glue"; wrap.style.whiteSpace = "nowrap";
      el.parentNode.insertBefore(wrap, el);
      if (head) { prev.nodeValue = prev.nodeValue.slice(0, -1); wrap.appendChild(document.createTextNode("(")); }
      wrap.appendChild(el);
      if (tail) { next.nodeValue = next.nodeValue.slice(tail.length); wrap.appendChild(document.createTextNode(tail)); }
    }
  }

  function sig(x) {
    if (!isFinite(x)) return "–";
    if (x === 0) return "0";
    if (x < 0.1) return x.toFixed(3);
    if (x < 10) return x.toFixed(2);
    if (x < 100) return x.toFixed(1);
    return x.toFixed(0);
  }

  /* SVG text with maths inside: {italic letters}, <upright digits and signs>, everything else as the text element is. */
  function rich(t, str) {
    str.split(/(\{[^}]*\}|<[^>]*>)/).forEach(function (part) {
      if (!part) return;
      var c = part.charAt(0);
      if (c === "{" || c === "<") L6.svg("tspan", { text: part.slice(1, -1), class: c === "{" ? "m" : "up" }, t);
      else L6.svg("tspan", { text: part }, t);
    });
    return t;
  }

  var STYLE =
    "#fig8 svg tspan.m{font-family:KaTeX_Math,'Latin Modern Math','Times New Roman',serif;font-style:italic;text-transform:none;letter-spacing:0}" +
    "#fig8 svg tspan.up{font-family:KaTeX_Main,'Latin Modern Roman','Times New Roman',serif;font-style:normal;text-transform:none;letter-spacing:0}" +
    "#fig8 svg text.is-mono tspan.m,#fig8 svg text.is-mono tspan.up{font-size:1.24em}" +
    "#fig8 .f8-note{margin-top:14px}" +
    "#fig8 .l6-side svg{max-width:380px}" +
    "#fig8 .f8-legend{margin-top:10px}" +
    "#fig8 .f8-legend .katex{color:var(--ivory);font-size:1em}" +
    "#fig8 .f8-legend .l6-sw.is-dash{background:transparent!important;width:16px;height:0;border-radius:0;border-top:2px dashed currentColor}" +
    "#fig8 .f8-legend .l6-sw.is-bar{width:16px;height:3px;border-radius:2px}" +
    "#fig8 .f8-row{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:0}" +
    "#fig8 .f8-row + .f8-row{margin-top:9px}" +
    "#fig8 .f8-chain .l6-label{margin:0 0 5px}" +
    "#fig8 .f8-chain p.f8-eq{color:var(--ivory);margin:0 0 4px;display:flex;align-items:baseline}" +
    "#fig8 .f8-chain p.f8-eq + .l6-label{margin-top:12px}" +
    "#fig8 .f8-chain .f8-none{color:var(--muted);font-family:var(--mono);font-size:10.5px;letter-spacing:.09em;text-transform:uppercase;margin-left:8px;white-space:nowrap}" +
    "#fig8 .f8-col{cursor:pointer;outline:none}" +
    "#fig8 .f8-col:focus-visible{stroke:var(--gold);stroke-width:1.5}";

  L6.register("fig8", function (mount) {
    var g = L6.G, n = g.n;
    var deg = L6.range(n).map(function (v) { return L6.deg(g, v); });
    var sumDeg = deg.reduce(function (a, b) { return a + b; }, 0);
    var eps = L6.nearest(g).lower / (n * n), thr = eps * n * n / 2;
    var R_MIN = 1, R_MAX = 40, RUNS = 400, Y_MAX = 0.26;
    var state = { r: 4, seed: 0, hover: null };   // a small r by default, so the still picture shows the hump before the reader drags it flat

    /* vertices grouped by degree: they sit on the same point of the curve */
    var byDeg = {}, degs = [];
    deg.forEach(function (d, v) { if (!byDeg[d]) { byDeg[d] = []; degs.push(d); } byDeg[d].push(v); });
    degs.sort(function (a, b) { return a - b; });

    function lossAt(x, r) { return x * Math.pow(1 - x, r); }
    function expected(r) { var s = 0; deg.forEach(function (d) { s += d * Math.pow(1 - d / n, r); }); return s; }
    var scaleMax = Math.max(expected(R_MIN), thr, 1);
    var rStar = null, rWorst = Math.ceil(20 / (Math.E * eps));
    for (var q = 1; q <= 200 && rStar === null; q++) if (thr > 0 && expected(q) / thr <= 0.1) rStar = q;

    /* 400 samples, each a sequence of R_MAX uniform draws; S after the first r draws is table[r][k].
     * Nested, so dragging r only ever moves a sample's S down. */
    var simCache = {};
    function simulate(seed) {
      if (simCache[seed]) return simCache[seed];
      var rand = L6.rng(80000 + 7919 * seed), table = [], r, k;
      for (r = 0; r <= R_MAX; r++) table.push(new Float64Array(RUNS));
      for (k = 0; k < RUNS; k++) {
        var hit = new Uint8Array(n), S = sumDeg;
        table[0][k] = S;
        for (r = 1; r <= R_MAX; r++) {
          var v = Math.floor(rand() * n);
          for (var j = 0; j < n; j++) if (g.adj[v * n + j] && !hit[j]) { hit[j] = 1; S -= deg[j]; }
          table[r][k] = S;
        }
      }
      simCache[seed] = table;
      return table;
    }

    if (!document.getElementById("fig8-style")) document.head.appendChild(L6.h("style", { id: "fig8-style", text: STYLE }));

    var epsTxt = L6.fmt(eps, 3);
    var fig = L6.figure(mount, {
      num: 8, ref: "Claim 6.3.5", side: true,
      title: "Many edges and bad luck pull against each other",
      sub: "Each dot is one of the " + n + " vertices of the running example, placed at its degree. Its height is the degree it expects to lose when all " + tx("r", "r") + " draws of " + tx("\\mathbf{V}_1", "V₁") + " miss its neighbours. " + tx("\\varepsilon \\ge " + epsTxt, "ε ≥ " + epsTxt) + " for this graph.",
      hint: "Hover a dot to see what that vertex stands to lose · click to step through vertices of the same degree",
      caption: "A vertex adds to the sum in Claim 6.3.4 only when " + tx("\\mathbf{V}_1", "V₁") + " misses every one of its neighbours, and then it adds its whole degree. The two pull against each other: a vertex with few edges has little to lose, and one with many edges is almost surely hit, so the expected loss peaks near degree " + tx("n/(r+1)", "n/(r+1)") +
        " (the ringed point) and never rises above the gold line " + tx("1/(er)", "1/(er)") + ", which is the last step of the proof. Drag " + tx("r", "r") + " and watch the curve sink with all " + n + " vertices on it; the panel adds them up, applies Markov’s inequality, and checks the answer against " + RUNS + " random draws of " + tx("\\mathbf{V}_1", "V₁") + "."
    });

    /* ---------- controls ---------- */
    var slider = L6.slider(fig.controls, { label: tx("r = |\\mathbf{V}_1|", "r = |V₁|"), aria: "r, the size of V1", min: R_MIN, max: R_MAX, value: state.r }, function (v) { state.r = v; draw(); });
    L6.button(fig.controls, "Resample", function () { state.seed++; draw(); });

    /* ---------- main plot ---------- */
    var W = 660, H = 486, X0 = 66, X1 = 642, YT = 34, YB = 392;
    function X(x) { return X0 + x * (X1 - X0); }
    function Y(y) { return YB - y / Y_MAX * (YB - YT); }

    var svg = L6.svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Expected lost degree of a vertex as a function of its degree, with the running example's vertices marked" }, fig.main);
    var defs = L6.svg("defs", null, svg);
    L6.svg("rect", { x: X0, y: YT, width: X1 - X0, height: YB - YT }, L6.svg("clipPath", { id: "fig8-clip" }, defs));
    var axes = L6.svg("g", { "pointer-events": "none" }, svg), dyn = L6.svg("g", { "pointer-events": "none" }, svg);
    var over = L6.svg("g", { "pointer-events": "none" }, svg), hits = L6.svg("g", null, svg);

    (function drawAxes() {
      var k, t;
      for (k = 1; k <= 5; k++) L6.svg("line", { x1: X0, x2: X1, y1: Y(k * 0.05), y2: Y(k * 0.05), stroke: C.LINE, "stroke-width": 1, "stroke-opacity": 0.55 }, axes);
      L6.svg("line", { x1: X0, x2: X1, y1: YB, y2: YB, stroke: C.FOG, "stroke-width": 1, "stroke-opacity": 0.7 }, axes);
      L6.svg("line", { x1: X0, x2: X0, y1: YT, y2: YB, stroke: C.FOG, "stroke-width": 1, "stroke-opacity": 0.7 }, axes);
      for (k = 0; k <= 5; k++) {
        L6.svg("line", { x1: X0 - 4, x2: X0, y1: Y(k * 0.05), y2: Y(k * 0.05), stroke: C.FOG, "stroke-opacity": 0.7 }, axes);
        L6.svg("text", { x: X0 - 9, y: Y(k * 0.05) + 4, text: (k * 0.05).toFixed(2), "font-size": 11.5, "text-anchor": "end", class: "is-fog" }, axes);
      }
      for (k = 0; k <= 5; k++) {
        L6.svg("line", { x1: X(k * 0.2), x2: X(k * 0.2), y1: YB, y2: YB + 4, stroke: C.FOG, "stroke-opacity": 0.7 }, axes);
        L6.svg("text", { x: X(k * 0.2), y: YB + 18, text: (k * 0.2).toFixed(1), "font-size": 11.5, "text-anchor": "middle", class: "is-fog" }, axes);
      }
      rich(L6.svg("text", { x: (X0 + X1) / 2, y: YB + 40, "font-size": 11, "text-anchor": "middle", class: "is-mono" }, axes), "degree, as a fraction of {n}");
      rich(L6.svg("text", { x: 0, y: 0, "font-size": 11, "text-anchor": "middle", class: "is-mono", transform: "translate(17," + (YT + YB) / 2 + ") rotate(-90)" }, axes), "expected lost degree, as a fraction of {n}");
      // the two regimes, under the ends of the axis: never near the curve
      L6.svg("text", { x: X0, y: YB + 66, text: "← few edges:", "font-size": 11, class: "is-mono", style: "fill:" + C.FOG }, axes);
      L6.svg("text", { x: X0, y: YB + 82, text: "little to lose", "font-size": 11, class: "is-mono", style: "fill:" + C.FOG }, axes);
      L6.svg("text", { x: X1, y: YB + 66, text: "many edges: →", "font-size": 11, "text-anchor": "end", class: "is-mono", style: "fill:" + C.FOG }, axes);
      t = L6.svg("text", { x: X1, y: YB + 82, "font-size": 11, "text-anchor": "end", class: "is-mono", style: "fill:" + C.FOG }, axes);
      L6.svg("tspan", { text: "V", class: "m" }, t); L6.svg("tspan", { text: "1", class: "up", dy: 3, "font-size": 9.5 }, t); L6.svg("tspan", { text: " almost surely hits a neighbour", dy: -3 }, t);
    })();

    /* one generous, focusable column per distinct degree */
    var colW = (X1 - X0) / n;
    degs.forEach(function (d) {
      var col = L6.svg("rect", { x: X(d / n) - colW / 2, y: YT, width: colW, height: YB - YT + 6, fill: "transparent", class: "f8-col", tabindex: 0, role: "button",
        "aria-label": "degree " + d + ": " + byDeg[d].length + (byDeg[d].length === 1 ? " vertex" : " vertices") }, hits);
      function enter() { if (state.hover === null || deg[state.hover] !== d) { state.hover = byDeg[d][0]; drawHover(); } }
      function leave() { state.hover = null; drawHover(); }
      function next() {                       // click or Enter: step through the vertices that share this degree
        var grp = byDeg[d], at = grp.indexOf(state.hover);
        state.hover = grp[(at + 1) % grp.length]; drawHover();
      }
      col.addEventListener("pointerenter", enter); col.addEventListener("pointerleave", leave);
      col.addEventListener("focus", enter); col.addEventListener("blur", leave);
      col.addEventListener("click", next);
      col.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); next(); } });
    });

    var legendBox = L6.h("div", { class: "f8-legend" }); fig.main.appendChild(legendBox);
    (function () {
      var ul = L6.legend(legendBox, [
        { color: C.SKY, label: "exact: " + tx("(d/n)(1 - d/n)^{r}", "(d/n)(1 − d/n)^r") },
        { color: C.FOG, label: "upper bound " + tx("(d/n)\\,e^{-dr/n}", "(d/n)·e^(−dr/n)") },
        { color: C.GOLD, label: "its maximum, " + tx("1/(er)", "1/(er)") },
        { color: C.IVORY, label: "the " + n + " vertices" }
      ]);
      var sw = ul.querySelectorAll(".l6-sw");
      sw[0].className += " is-bar"; sw[1].className += " is-dash"; sw[2].className += " is-bar";
    })();

    /* the honest note: how loose the claim's constant is on this graph */
    var loose = L6.card(fig.main, "The claim’s constant is a worst case");
    loose.el.className += " f8-note";
    loose.set("<p>The notes’ bound " + tx("2/(e\\varepsilon r)", "2/(eεr)") + " assumes every vertex sits at the worst degree. It drops below " + tx("1/10", "1/10") + " only once " + tx("r \\ge 20/(e\\varepsilon) \\approx " + rWorst, "r ≥ 20/(eε) ≈ " + rWorst) +
      ", more vertices than this whole graph has (" + tx("n = " + n, "n = " + n) + "). " +
      (rStar !== null ? "For <b>this</b> graph, Markov with the exact expectation already gives " + tx("\\le 1/10", "≤ 1/10") + " at " + tx("r = " + rStar, "r = " + rStar) + "."
        : "For this graph, Markov with the exact expectation does not reach " + tx("1/10", "1/10") + " for any " + tx("r \\le 200", "r ≤ 200") + ".") + "</p>");

    /* ---------- side panel ---------- */
    var sumCard = L6.card(fig.side, "The sum over all vertices", true);
    var BW = 280;
    var barSvg = L6.svg("svg", { viewBox: "0 0 " + BW + " 84", role: "img", "aria-label": "Expected sum compared with the threshold" }, sumCard.body);
    var barE, barEVal;
    (function () {
      var xt = thr / scaleMax * BW;
      rich(L6.svg("text", { x: 0, y: 13, "font-size": 15 }, barSvg), "<E[>{S}<]>");
      barEVal = L6.svg("text", { x: BW, y: 13, "font-size": 13, "font-weight": 600, "text-anchor": "end" }, barSvg);
      L6.svg("rect", { x: 0, y: 21, width: BW, height: 14, rx: 3, fill: C.LINE, "fill-opacity": 0.6 }, barSvg);
      barE = L6.svg("rect", { x: 0, y: 21, width: 0, height: 14, rx: 3, fill: C.SKY }, barSvg);
      rich(L6.svg("text", { x: 0, y: 61, "font-size": 15, style: "fill:" + C.GOLD }, barSvg), "{εn}<²/2>");
      L6.svg("text", { x: BW, y: 61, text: sig(thr), "font-size": 13, "font-weight": 600, "text-anchor": "end", style: "fill:" + C.GOLD }, barSvg);
      L6.svg("rect", { x: 0, y: 69, width: BW, height: 6, rx: 3, fill: C.LINE, "fill-opacity": 0.6 }, barSvg);
      L6.svg("rect", { x: 0, y: 69, width: xt, height: 6, rx: 3, fill: C.GOLD }, barSvg);
      L6.svg("line", { x1: xt, x2: xt, y1: 17, y2: 78, stroke: C.GOLD, "stroke-width": 1.4, "stroke-dasharray": "3 3" }, barSvg);
    })();
    var sumNote = L6.h("p", { style: { "margin-top": "9px" } }); sumCard.body.appendChild(sumNote);

    var chain = L6.card(fig.side, "Markov’s inequality", false);
    chain.body.className = "f8-chain";

    var simCard = L6.card(fig.side, RUNS + " random " + "V₁", true);
    var HW = 280, HB = 100, HT = 24;
    var histSvg = L6.svg("svg", { viewBox: "0 0 " + HW + " 120", role: "img", "aria-label": "Histogram of S over " + RUNS + " random samples" }, simCard.body);
    var simNote = L6.h("p", { style: { "margin-top": "8px" } }); simCard.body.appendChild(simNote);

    /* ---------- drawing ---------- */
    function pathOf(f) {
      var d = "", N = 200;
      for (var k = 0; k <= N; k++) { var x = k / N; d += (k ? "L" : "M") + X(x).toFixed(2) + "," + Y(f(x)).toFixed(2); }
      return d;
    }

    function draw() {
      var r = state.r, k, t;
      L6.clear(dyn);

      /* the exponential upper bound, dashed; it may leave the top of the axis */
      L6.svg("path", { d: pathOf(function (x) { return x * Math.exp(-r * x); }), fill: "none", stroke: C.FOG, "stroke-width": 1.3, "stroke-dasharray": "5 5", "stroke-opacity": 0.8, "clip-path": "url(#fig8-clip)" }, dyn);

      /* the proof's last line: nothing exceeds 1/(er) */
      var cap = 1 / (Math.E * r), capIn = cap <= Y_MAX * 0.92, capY = Y(cap);
      var xp = 1 / (r + 1), yp = lossAt(xp, r), px = X(xp), py = Y(yp);
      if (capIn) {
        L6.glowLine(dyn, X0, capY, X1, capY, C.GOLD, { width: 1.5, halo: 6, haloOpacity: 0.12 });
        rich(L6.svg("text", { x: X1, y: capY - 8, "font-size": 14.5, "text-anchor": "end", style: "fill:" + C.GOLD }, dyn), "<1/(>{er}<) = " + sig(cap) + ">");
      } else {
        t = L6.svg("text", { x: X1, y: YT + 16, "font-size": 11, "text-anchor": "end", class: "is-mono", style: "fill:" + C.GOLD }, dyn);
        rich(t, "<1/(>{er}<) = " + sig(cap) + ">  ↑ off this axis");
      }

      /* the exact curve */
      L6.glowPath(dyn, pathOf(function (x) { return lossAt(x, r); }), C.SKY, { width: 2.4 });

      /* its peak, at d/n = 1/(r+1) */
      L6.svg("line", { x1: px, x2: px, y1: py, y2: YB, stroke: C.IVORY, "stroke-width": 1, "stroke-opacity": 0.35, "stroke-dasharray": "2 4" }, dyn);
      L6.svg("circle", { cx: px, cy: py, r: 6, fill: "none", stroke: C.IVORY, "stroke-width": 1.4 }, dyn);
      t = L6.svg("text", { "font-size": 11, class: "is-mono", style: "fill:" + C.FOG }, dyn);
      rich(t, "worst degree {d}< = >{n}</(>{r}<+1) ≈ " + sig(n / (r + 1)) + ">");
      if (capIn) { t.setAttribute("x", Math.max(X0 + 10, px - 12)); t.setAttribute("y", capY - 9); t.setAttribute("text-anchor", "start"); }
      else { t.setAttribute("x", px); t.setAttribute("y", YT - 12); t.setAttribute("text-anchor", "middle"); }

      /* the vertices: a soft halo each, so shared degrees glow brighter */
      for (k = 0; k < n; k++) L6.svg("circle", { cx: X(deg[k] / n), cy: Y(lossAt(deg[k] / n, r)), r: 6, fill: C.IVORY, "fill-opacity": 0.055 }, dyn);
      degs.forEach(function (d) { L6.svg("circle", { cx: X(d / n), cy: Y(lossAt(d / n, r)), r: 2.7, fill: C.IVORY }, dyn); });

      drawSide();
      drawHover();
      glue(fig.root);
    }

    function drawSide() {
      var r = state.r, E = expected(r), markov = thr > 0 ? E / thr : Infinity, worst = 2 / (Math.E * eps * r);

      /* 1. the sum */
      barE.setAttribute("width", Math.max(1.5, E / scaleMax * BW).toFixed(1));
      barEVal.textContent = sig(E);
      sumNote.innerHTML = tx("\\mathbf{E}[S]", "E[S]") + " is " + tx("n", "n") + " times the summed heights of the " + n + " dots: " +
        (markov >= 1 ? "<b>" + sig(markov) + "×</b> the threshold." : "<b>" + (markov < 0.01 ? "under 1" : Math.round(markov * 100)) + "%</b> of the threshold.");

      /* 2. the chain */
      var none = '<span class="f8-none">no information</span>';
      chain.set(
        '<p class="l6-label">exact expectation</p>' +
        '<p class="f8-eq">' + tx("\\Pr[S \\ge \\varepsilon n^2/2] \\le " + sig(E) + "/" + sig(thr) + (markov >= 1 ? "" : " = " + sig(markov)), "Pr[S ≥ εn²/2] ≤ " + sig(E) + "/" + sig(thr) + (markov >= 1 ? "" : " = " + sig(markov))) + "</p>" +
        (markov >= 1 ? '<p class="f8-eq">' + tx("\\ge 1", "≥ 1") + none + "</p>" : "") +
        '<p class="l6-label">the notes’ worst case</p>' +
        '<p class="f8-eq is-last">' + tx("\\Pr[S \\ge \\varepsilon n^2/2] \\le 2/(e\\varepsilon r) = " + sig(worst), "Pr[S ≥ εn²/2] ≤ 2/(eεr) = " + sig(worst)) + "</p>" +
        (worst >= 1 ? '<p class="f8-eq is-last">' + tx("\\ge 1", "≥ 1") + none + "</p>" : ""));

      /* 3. the simulation */
      var S = simulate(state.seed)[r], binW = Math.max(1, thr / 5), nb = Math.ceil(sumDeg / binW) + 1, counts = [], k, far = 0, top = 1;
      for (k = 0; k < nb; k++) counts.push(0);
      for (k = 0; k < RUNS; k++) { counts[Math.min(nb - 1, Math.floor(S[k] / binW + 1e-9))]++; if (S[k] >= thr - 1e-9) far++; }
      for (k = 0; k < nb; k++) top = Math.max(top, counts[k]);
      L6.clear(histSvg);
      var bw = HW / nb, xt = 5 * bw, t;
      L6.svg("line", { x1: 0, x2: HW, y1: HB, y2: HB, stroke: C.FOG, "stroke-opacity": 0.6 }, histSvg);
      for (k = 0; k < nb; k++) {
        if (!counts[k]) continue;
        var hgt = Math.max(1.5, counts[k] / top * (HB - HT));
        L6.svg("rect", { x: k * bw + 0.8, y: HB - hgt, width: bw - 1.6, height: hgt, rx: 1, fill: k >= 5 ? C.CORAL : C.IVORY, "fill-opacity": k >= 5 ? 0.95 : 0.85 }, histSvg);
      }
      L6.svg("line", { x1: xt, x2: xt, y1: 4, y2: HB + 4, stroke: C.GOLD, "stroke-width": 1.4, "stroke-dasharray": "3 3" }, histSvg);
      rich(L6.svg("text", { x: xt + 6, y: 13, "font-size": 14, style: "fill:" + C.GOLD }, histSvg), "{εn}<²/2 = " + sig(thr).replace(/\.0$/, "") + ">");
      L6.svg("text", { x: 0, y: HB + 16, text: "0", "font-size": 11.5, class: "is-fog" }, histSvg);
      L6.svg("text", { x: HW, y: HB + 16, text: String(sumDeg), "font-size": 11.5, "text-anchor": "end", class: "is-fog" }, histSvg);
      t = L6.svg("text", { x: HW / 2, y: HB + 16, "font-size": 11, "text-anchor": "middle", class: "is-mono" }, histSvg);
      rich(t, "{S}, the degree lost");
      simNote.innerHTML = "<b style=\"color:" + (far ? C.CORAL : C.IVORY) + "\">" + far + " of " + RUNS + "</b> (" + (far > 0 && far / RUNS < 0.005 ? "under 1" : Math.round(far / RUNS * 100)) + "%) have " + tx("S \\ge \\varepsilon n^2/2", "S ≥ εn²/2") + ". " +
        (far === RUNS ? "Claim 6.3.4 then promises nothing about " + tx("|W|", "|W|") + "." : "In " + (far ? "the rest" : "every one") + ", Claim 6.3.4 gives " + tx("|W| > \\varepsilon n^2/2", "|W| > εn²/2") + ".");
    }

    function drawHover() {
      L6.clear(over);
      var i = state.hover, r = state.r;
      if (i === null) { fig.clearReadout(); return; }
      var d = deg[i], x = d / n, cx = X(x), cy = Y(lossAt(x, r)), miss = Math.pow(1 - x, r), loss = d * miss, share = byDeg[d].length;
      L6.svg("line", { x1: cx, x2: cx, y1: cy, y2: YB, stroke: C.IVORY, "stroke-width": 1, "stroke-opacity": 0.75 }, over);
      L6.svg("line", { x1: X0, x2: cx, y1: cy, y2: cy, stroke: C.IVORY, "stroke-width": 1, "stroke-opacity": 0.4, "stroke-dasharray": "2 4" }, over);
      L6.glowDot(over, cx, cy, C.IVORY, 4.4, { core: false });
      var who = "<b>Vertex " + L6.vname(i) + "</b> has degree " + d + (share > 1 ? ", like " + (share - 1) + (share === 2 ? " other vertex" : " others") : "") + ". ";
      var prob = tx("(1 - " + d + "/" + n + ")^{" + r + "}", "(1 − " + d + "/" + n + ")^" + r);
      var draws = "A random " + tx("\\mathbf{V}_1", "V₁") + " of size " + tx("r = " + r, "r = " + r) + " misses all its neighbours with probability ";
      if (miss < 0.0005) fig.setReadout(who + draws + prob + " &lt; 0.001, so it loses almost nothing in expectation.");
      else fig.setReadout(who + draws + prob + " = " + miss.toFixed(3) + ", so it loses <span style=\"white-space:nowrap\">" + d + " × " + miss.toFixed(3) + " = " + sig(loss) + "</span> in expectation.");
      glue(fig.readout);
    }

    draw();
    return {
      setState: function (s) {
        if (s.r !== undefined) { state.r = Math.max(R_MIN, Math.min(R_MAX, Math.round(s.r))); slider.set(state.r); }
        if (s.seed !== undefined) state.seed = Math.max(0, Math.round(s.seed));
        if (s.hover !== undefined) state.hover = (s.hover === null || s.hover < 1 || s.hover > n) ? null : Math.round(s.hover) - 1;
        draw();
      }
    };
  });
})(window);
