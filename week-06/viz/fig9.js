/* Figure 9 — the whole bound, and the tester run for real.
 * Goes at the end of §6.3.3. Main area: the union bound as two slices of one unit of
 * probability, and the reason t = c/ε is enough (the second slice is about e^(-c/4) whatever ε is).
 * Side panel: 400 real runs of the tester on the running example.
 * The notes write the second term as (1-ε)^(t/2); Claim 6.3.4 with |W| >= εn²/2 gives
 * (1-ε/2)^(t/2), which is what is plotted here (the caption says so). */
(function (root) {
  "use strict";
  var L6 = root.L6, C = L6.C;

  /* KaTeX when it is there, a readable plain-text version when it is not. */
  function tx(src, plain) { return root.katex ? L6.tex(src) : "<span>" + L6.esc(plain) + "</span>"; }

  /* SVG text with maths inside: {italic letters}, {V_1} with a subscript, <upright digits and signs>. */
  function rich(t, str) {
    str.split(/(\{[^}]*\}|<[^>]*>)/).forEach(function (part) {
      if (!part) return;
      var c = part.charAt(0), body = part.slice(1, -1), sub;
      if (c === "{" && (sub = body.split("_")).length === 2) {
        L6.svg("tspan", { text: sub[0], class: "m" }, t);
        L6.svg("tspan", { text: sub[1], class: "up sub", dy: 3 }, t);
        L6.svg("tspan", { text: "\u200b", dy: -3 }, t);
      }
      else if (c === "{" || c === "<") L6.svg("tspan", { text: body, class: c === "{" ? "m" : "up" }, t);
      else L6.svg("tspan", { text: part }, t);
    });
    return t;
  }

  /* Keep punctuation on the same line as the formula it follows (and an opening bracket with the one it precedes). */
  function glue(rootEl) {
    var list = rootEl.querySelectorAll(".katex"), i, el, next, prev, m, tail, head, wrap;
    for (i = 0; i < list.length; i++) {
      el = list[i];
      if (el.parentNode.className === "f9-glue") continue;
      next = el.nextSibling; prev = el.previousSibling;
      tail = next && next.nodeType === 3 && (m = /^[.,:;)’]+/.exec(next.nodeValue)) ? m[0] : "";
      head = prev && prev.nodeType === 3 && /\($/.test(prev.nodeValue) ? "(" : "";
      if (!tail && !head) continue;
      wrap = document.createElement("span"); wrap.className = "f9-glue"; wrap.style.whiteSpace = "nowrap";
      el.parentNode.insertBefore(wrap, el);
      if (head) { prev.nodeValue = prev.nodeValue.slice(0, -1); wrap.appendChild(document.createTextNode("(")); }
      wrap.appendChild(el);
      if (tail) { next.nodeValue = next.nodeValue.slice(tail.length); wrap.appendChild(document.createTextNode(tail)); }
    }
  }

  function ceil3(x) { return (Math.ceil(x * 1000 - 1e-9) / 1000).toFixed(3); }     // an upper bound stays an upper bound
  function floor3(x) { return (Math.floor(x * 1000 + 1e-9) / 1000).toFixed(3); }   // and a lower bound a lower bound
  function pct(x) { return String(Math.round(x * 10000) / 100) + "%"; }

  var SKY_A = "rgba(35, 137, 201,", GOLD_A = "rgba(192, 138, 0,";
  var STYLE =
    "#fig9 .l6-main > * + *{margin-top:14px}" +
    "#fig9 svg tspan.m{font-family:KaTeX_Math,'Latin Modern Math','Times New Roman',serif;font-style:italic;text-transform:none;letter-spacing:0}" +
    "#fig9 svg tspan.up{font-family:KaTeX_Main,'Latin Modern Roman','Times New Roman',serif;font-style:normal;text-transform:none;letter-spacing:0}" +
    "#fig9 svg text.is-mono tspan.m,#fig9 svg text.is-mono tspan.up{font-size:1.24em}" +
    "#fig9 svg text.is-mono tspan.up.sub,#fig9 svg tspan.up.sub{font-size:.86em}" +
    "#fig9 .f9-formula{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:center;gap:2px 8px;padding:2px 0 0}" +
    "#fig9 .f9-formula .katex{font-size:1.16em}" +
    "#fig9 .f9-piece{font-size:16px;padding-top:9px;color:var(--ivory);white-space:nowrap}" +
    "#fig9 .f9-term{appearance:none;-webkit-appearance:none;background:transparent;border:1px solid transparent;border-radius:9px;padding:8px 12px;margin:0;cursor:pointer;color:var(--ivory);font:inherit;font-size:16px;display:flex;flex-direction:column;align-items:center;gap:8px;transition:background .15s ease,border-color .15s ease,opacity .15s ease}" +
    "#fig9 .f9-term .l6-label{margin:0;white-space:nowrap}" +
    "#fig9 .f9-term.is-1,#fig9 .f9-term.is-1 .katex,#fig9 .f9-term.is-1 .l6-label,#fig9 .f9-t1{color:var(--sky)}" +
    "#fig9 .f9-term.is-2,#fig9 .f9-term.is-2 .katex,#fig9 .f9-term.is-2 .l6-label,#fig9 .f9-t2{color:var(--gold-ink)}" +
    "#fig9 .f9-term.is-1:hover,#fig9 .f9-term.is-1.is-on{border-color:" + SKY_A + ".6);background:" + SKY_A + ".1)}" +
    "#fig9 .f9-term.is-2:hover,#fig9 .f9-term.is-2.is-on{border-color:" + GOLD_A + ".6);background:" + GOLD_A + ".1)}" +
    "#fig9 .f9-formula.has-on .f9-term:not(.is-on){opacity:.45}" +
    "#fig9 .f9-term:focus-visible{outline:2px solid var(--gold);outline-offset:2px}" +
    "#fig9 .f9-controls{display:flex;flex-wrap:wrap;align-items:center;gap:10px 22px;padding:2px 2px 0}" +
    "#fig9 .f9-tout{font-size:13px;color:var(--fog)}" +
    "#fig9 .f9-tout .katex{color:var(--ivory)}" +
    "#fig9 .f9-slice{cursor:pointer}" +
    "#fig9 .l6-card .katex-html,#fig9 .f9-tout .katex-html{white-space:nowrap}" +
    "#fig9 .l6-side svg{max-width:340px}" +
    "#fig9 .l6-side .l6-seg{align-self:flex-start}" +
    "#fig9 .l6-side .l6-seg button{padding:8px 9px;font-size:12px}" +
    "#fig9 .f9-sliders{display:flex;flex-wrap:wrap;gap:9px 18px;align-items:center}" +
    "#fig9 .f9-sliders .l6-slider input[type=range]{width:128px}" +
    "#fig9 .f9-grid{cursor:pointer;touch-action:manipulation}" +
    "#fig9 .f9-legend .l6-legend{flex-direction:column;gap:5px}" +
    "#fig9 .f9-legend p{margin:8px 0 0;font-size:13.5px;color:var(--fog)}" +
    "#fig9 .f9-legend p b{color:var(--ivory);font-weight:600}" +
    "@media (prefers-reduced-motion: reduce){#fig9 .f9-term{transition:none}}";

  L6.register("fig9", function (mount) {
    var gFar = L6.G, gClean = L6.Gclean, n = gFar.n;
    var epsG = L6.nearest(gFar).lower / (n * n);
    var RUNS = 400, SIDE = 20, E_MIN = 0.02, E_MAX = 0.5, C_MIN = 1, C_MAX = 40, R_MIN = 2, R_MAX = 12, T_MIN = 0, T_MAX = 16;
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
    var state = { eps: clamp(Math.round(epsG * 100) / 100, E_MIN, E_MAX), c: 12, r: 5, t: 5, graph: "far", seed: 0, hoverTerm: null, hoverRun: null };

    function tOf(eps, c) { return Math.ceil(c / eps - 1e-9); }
    function second(eps, c) { return Math.pow(1 - eps / 2, tOf(eps, c) / 2); }

    if (!document.getElementById("fig9-style")) document.head.appendChild(L6.h("style", { id: "fig9-style", text: STYLE }));

    var fig = L6.figure(mount, {
      num: 9, ref: "§6.3.3, Putting Everything Together", side: true,
      title: "Two ways to fail, both small: why " + tx("O(1/\\varepsilon)", "O(1/ε)") + " vertices are enough",
      sub: "The bar is one unit of probability. An " + tx("\\varepsilon", "ε") + "-far graph slips through only if " + tx("\\mathbf{V}_1", "V₁") + " is unlucky or " + tx("\\mathbf{V}_2", "V₂") + " misses " + tx("\\mathbf{W}", "W") + "; what is left is the chance that the tester rejects.",
      hint: "Hover a term, a slice of the bar, or one of the " + RUNS + " runs",
      caption: "The two coloured slices are the two ways the proof can fail: " + tx("\\mathbf{V}_1", "V₁") + " leaves " + tx("\\mathbf{W}", "W") + " small (Claim 6.3.5), or " + tx("\\mathbf{W}", "W") + " is large and every pair of " + tx("\\mathbf{V}_2", "V₂") + " still misses it (Claim 6.3.4). Drag " + tx("\\varepsilon", "ε") + " and " + tx("c", "c") +
        ": with " + tx("t = c/\\varepsilon", "t = c/ε") + " the gold slice is about " + tx("e^{-c/4}", "e^(−c/4)") + " whatever " + tx("\\varepsilon", "ε") + " is, which is why " + tx("O(1/\\varepsilon)", "O(1/ε)") + " vertices suffice. The notes write the second term as " + tx("(1-\\varepsilon)^{t/2}", "(1 − ε)^(t/2)") +
        "; with " + tx("|\\mathbf{W}| \\ge \\varepsilon n^2/2", "|W| ≥ εn²/2") + " from Claim 6.3.5, Claim 6.3.4 gives " + tx("(1-\\varepsilon/2)^{t/2}", "(1 − ε/2)^(t/2)") + ", which is what is plotted here: the same conclusion with a slightly different constant. The grid on the right is " + RUNS + " real runs of the tester on the running example."
    });

    /* ---------- main: the formula ---------- */
    var fcard = L6.card(fig.main, "The union bound of §6.3.3");
    var formula = L6.h("div", { class: "f9-formula" }); fcard.body.appendChild(formula);
    var termEls = {}, termVals = {};
    function addTerm(k, html, job) {
      var val = L6.h("span", { class: "l6-label" });
      var b = L6.h("button", { type: "button", class: "f9-term is-" + k, "aria-label": job + " term" }, [L6.h("span", { html: html }), val]);
      bindHover(b, k);
      formula.appendChild(b); termEls[k] = b; termVals[k] = val;
    }
    formula.appendChild(L6.h("span", { class: "f9-piece", html: tx("\\Pr_{\\mathbf{V}_1,\\mathbf{V}_2}[\\text{accept}] \\;\\le", "Pr[accept] ≤") }));
    addTerm(1, tx("\\htmlClass{f9-t1}{\\Pr\\big[\\,|\\mathbf{W}| \\le \\varepsilon n^2/2\\,\\big]}", "Pr[|W| ≤ εn²/2]"), "V₁’s job");
    formula.appendChild(L6.h("span", { class: "f9-piece", html: tx("+", "+") }));
    addTerm(2, tx("\\htmlClass{f9-t2}{(1-\\varepsilon/2)^{t/2}}", "(1 − ε/2)^(t/2)"), "V₂’s job");

    function bindHover(el, k) {
      function on() { state.hoverTerm = k; state.hoverRun = null; drawBar(); drawGridHover(); showReadout(); }
      function off() { if (state.hoverTerm === k) { state.hoverTerm = null; drawBar(); showReadout(); } }
      el.addEventListener("pointerenter", on); el.addEventListener("pointerleave", off);
      el.addEventListener("focus", on); el.addEventListener("blur", off);
      el.addEventListener("click", on);
    }

    /* ---------- main: the probability bar ---------- */
    var BW = 660, BX0 = 10, BX1 = 650, BY = 28, BH = 30;
    var barSvg = L6.svg("svg", { viewBox: "0 0 " + BW + " 84", role: "img", "aria-label": "One unit of probability split into the two failure terms and the remainder" }, fig.main);
    var barG = L6.svg("g", { "pointer-events": "none" }, barSvg), barHit = L6.svg("g", null, barSvg);

    /* slices are rebuilt on every draw, so the bar listens once and asks which slice is under the pointer */
    function barPoint(e) {
      var k = e.target && e.target.getAttribute ? +e.target.getAttribute("data-term") || null : null;
      if (k === state.hoverTerm) return;
      state.hoverTerm = k; if (k !== null) state.hoverRun = null;
      drawBar(); drawGridHover(); showReadout();
    }
    barSvg.addEventListener("pointermove", barPoint);
    barSvg.addEventListener("pointerdown", barPoint);
    barSvg.addEventListener("click", barPoint);              // a tap leaves the slice selected
    barSvg.addEventListener("pointerleave", function () { if (state.hoverTerm !== null) { state.hoverTerm = null; drawBar(); showReadout(); } });

    /* ---------- main: ε and c ---------- */
    var ctl = L6.h("div", { class: "f9-controls" }); fig.main.appendChild(ctl);
    var epsSlider = L6.slider(ctl, { label: tx("\\varepsilon", "ε"), aria: "epsilon", min: E_MIN, max: E_MAX, step: 0.01, value: state.eps, fmt: function (v) { return (+v).toFixed(2); } }, function (v) { state.eps = v; draw(); });
    var cSlider = L6.slider(ctl, { label: tx("c", "c"), aria: "c, the constant in t = c over epsilon", min: C_MIN, max: C_MAX, value: state.c }, function (v) { state.c = v; draw(); });
    var tOut = L6.h("span", { class: "f9-tout" }); ctl.appendChild(tOut);

    /* ---------- main: the collapse plot ---------- */
    var PW = 660, PH = 232, PX0 = 58, PX1 = 642, PYT = 14, PYB = 186, Y_MAX = 0.8;
    function PX(c) { return PX0 + (c - C_MIN) / (C_MAX - C_MIN) * (PX1 - PX0); }
    function PY(v) { return PYB - v / Y_MAX * (PYB - PYT); }
    var plot = L6.svg("svg", { viewBox: "0 0 " + PW + " " + PH, role: "img", "aria-label": "The second term as a function of c for three values of epsilon" }, fig.main);
    var pAxes = L6.svg("g", { "pointer-events": "none" }, plot), pDyn = L6.svg("g", { "pointer-events": "none" }, plot);
    (function () {
      var k, y, ticks = [1, 5, 10, 15, 20, 25, 30, 35, 40];
      for (k = 1; k <= 4; k++) { y = PY(k * 0.2); L6.svg("line", { x1: PX0, x2: PX1, y1: y, y2: y, stroke: C.LINE, "stroke-opacity": 0.55 }, pAxes); }
      L6.svg("line", { x1: PX0, x2: PX1, y1: PYB, y2: PYB, stroke: C.FOG, "stroke-opacity": 0.7 }, pAxes);
      L6.svg("line", { x1: PX0, x2: PX0, y1: PYT, y2: PYB, stroke: C.FOG, "stroke-opacity": 0.7 }, pAxes);
      for (k = 0; k <= 4; k++) {
        y = PY(k * 0.2);
        L6.svg("line", { x1: PX0 - 4, x2: PX0, y1: y, y2: y, stroke: C.FOG, "stroke-opacity": 0.7 }, pAxes);
        L6.svg("text", { x: PX0 - 9, y: y + 4, text: (k * 0.2).toFixed(1), "font-size": 11.5, "text-anchor": "end", class: "is-fog" }, pAxes);
      }
      ticks.forEach(function (c) {
        L6.svg("line", { x1: PX(c), x2: PX(c), y1: PYB, y2: PYB + 4, stroke: C.FOG, "stroke-opacity": 0.7 }, pAxes);
        L6.svg("text", { x: PX(c), y: PYB + 18, text: String(c), "font-size": 11.5, "text-anchor": "middle", class: "is-fog" }, pAxes);
      });
      rich(L6.svg("text", { x: (PX0 + PX1) / 2, y: PYB + 39, "font-size": 11, "text-anchor": "middle", class: "is-mono" }, pAxes), "{c}, where {t}< = ⌈>{c}</>{ε}<⌉>");
      rich(L6.svg("text", { "font-size": 11, "text-anchor": "middle", class: "is-mono", transform: "translate(16," + (PYT + PYB) / 2 + ") rotate(-90)" }, pAxes), "bound on {V_2} missing {W}");
      // the point of the plot, said in the empty corner
      var lx = PX(13.5);
      L6.svg("text", { x: lx, y: PYT + 14, text: "the curves collapse:", "font-size": 11, class: "is-mono", style: "fill:" + C.FOG }, pAxes);
      rich(L6.svg("text", { x: lx, y: PYT + 31, "font-size": 11, class: "is-mono", style: "fill:" + C.FOG }, pAxes), "the bound depends on {c}< = >{εt}, not on {ε}");
    })();

    /* ---------- side: the tester, for real ---------- */
    fig.side.appendChild(L6.h("p", { class: "l6-label", text: "The tester on the running example" }));
    var seg = L6.segmented(fig.side, [{ value: "far", label: "ε-far example" }, { value: "clean", label: "Equivalence relation" }], state.graph, function (v) { state.graph = v; state.hoverRun = null; draw(); }, "Which graph to test");
    var sl = L6.h("div", { class: "f9-sliders" }); fig.side.appendChild(sl);
    var rSlider = L6.slider(sl, { label: tx("|\\mathbf{V}_1|", "|V₁|"), aria: "size of V1", min: R_MIN, max: R_MAX, value: state.r }, function (v) { state.r = v; state.hoverRun = null; draw(); });
    var tSlider = L6.slider(sl, { label: tx("|\\mathbf{V}_2|", "|V₂|"), aria: "size of V2", min: T_MIN, max: T_MAX, value: state.t }, function (v) { state.t = v; state.hoverRun = null; draw(); });
    L6.button(sl, "Run again", function () { state.seed++; state.hoverRun = null; draw(); });

    var PITCH = 14, SQ = 10.4, GW = SIDE * PITCH;
    var gridSvg = L6.svg("svg", { viewBox: "0 0 " + GW + " " + GW, role: "img", class: "f9-grid", "aria-label": RUNS + " runs of the tester, one square each" }, fig.side);
    var gridG = L6.svg("g", { "pointer-events": "none" }, gridSvg), gridOver = L6.svg("g", { "pointer-events": "none" }, gridSvg);
    L6.svg("rect", { x: 0, y: 0, width: GW, height: GW, fill: "transparent" }, gridSvg);
    var legendBox = L6.h("div", { class: "f9-legend" }); fig.side.appendChild(legendBox);
    /* under the plot, bridging the two halves: what the bound allows against what the runs did */
    var compare = L6.card(fig.main, "Bound against reality, on the running example", true);

    var cache = {}, cur = null;
    function runAll() {
      var key = [state.graph, state.r, state.t, state.seed].join("|");
      if (cache[key]) return cache[key];
      var g = state.graph === "clean" ? gClean : gFar, runs = [], count = { V1: 0, V2: 0, acc: 0 }, k;
      // one generator per run, so a run keeps its shuffle when |V1| or |V2| changes: growing V2 only ever adds vertices
      for (k = 0; k < RUNS; k++) {
        var out = L6.runTester(g, state.r, state.t, L6.rng(910000 + 7919 * state.seed + 1013 * k));
        out.k = k; out.cat = out.where === "V1" ? 0 : out.where === "V2" ? 1 : 2;
        count[out.where || "acc"]++;
        runs.push(out);
      }
      var order = runs.slice().sort(function (a, b) { return a.cat - b.cat || a.k - b.k; });
      return (cache[key] = { g: g, runs: runs, order: order, count: count });
    }

    function cellXY(pos) { return { x: (pos % SIDE) * PITCH + (PITCH - SQ) / 2, y: Math.floor(pos / SIDE) * PITCH + (PITCH - SQ) / 2 }; }
    function cellFromEvent(e) {
      var b = gridSvg.getBoundingClientRect();
      if (!b.width || !b.height) return null;
      var col = Math.floor((e.clientX - b.left) / b.width * SIDE), row = Math.floor((e.clientY - b.top) / b.height * SIDE);
      if (col < 0 || row < 0 || col >= SIDE || row >= SIDE) return null;
      return row * SIDE + col;
    }
    function gridMove(e) {
      var pos = cellFromEvent(e), k = pos === null ? null : cur.order[pos].k;
      if (k === state.hoverRun) return;
      state.hoverRun = k; state.hoverTerm = null; drawBar(); drawGridHover(); showReadout();
    }
    gridSvg.addEventListener("pointermove", gridMove);
    gridSvg.addEventListener("pointerdown", gridMove);
    gridSvg.addEventListener("click", gridMove);             // a tap leaves the run selected
    gridSvg.addEventListener("pointerleave", function () { if (state.hoverRun !== null) { state.hoverRun = null; drawGridHover(); showReadout(); } });

    /* ---------- drawing ---------- */
    function draw() { drawBar(); drawPlot(); drawSide(); drawGridHover(); showReadout(); glue(fig.root); }

    function drawBar() {
      var eps = state.eps, T = tOf(eps, state.c), b = second(eps, state.c), vac = 0.1 + b >= 1, hov = state.hoverTerm;
      var unit = BX1 - BX0, w1 = 0.1 * unit, w2 = Math.min(b, 0.9) * unit, x2 = BX0 + w1, x3 = x2 + w2, rest = BX1 - x3;
      function dim(k) { return hov !== null && hov !== k ? 0.3 : 1; }
      L6.clear(barG); L6.clear(barHit);
      L6.svg("rect", { x: BX0, y: BY, width: Math.max(1, w1 - 1.5), height: BH, rx: 2, fill: C.SKY, opacity: dim(1), class: "l6-tr" }, barG);
      L6.svg("rect", { x: x2, y: BY, width: Math.max(2, w2 - (rest > 1 ? 1.5 : 0)), height: BH, rx: 2, fill: C.GOLD, opacity: dim(2), class: "l6-tr" }, barG);
      if (rest > 1) L6.svg("rect", { x: x3 + 0.6, y: BY + 0.6, width: rest - 1.2, height: BH - 1.2, rx: 2, fill: C.IVORY, "fill-opacity": hov === 3 ? 0.12 : 0.03, stroke: C.IVORY, "stroke-width": 1.2, "stroke-opacity": 0.8, opacity: dim(3), class: "l6-tr" }, barG);
      rich(L6.svg("text", { x: BX0, y: BY - 9, "font-size": 11, class: "is-mono", style: "fill:" + C.SKY, opacity: dim(1) }, barG), "{V_1} unlucky <≤ 1/10>");
      rich(L6.svg("text", { x: x2, y: BY + BH + 19, "font-size": 11, class: "is-mono", style: "fill:" + C.GOLD, opacity: dim(2) }, barG), "{V_2} misses {W} <≤ " + ceil3(b) + ">");
      if (vac) rich(L6.svg("text", { x: BX1, y: BY - 9, "font-size": 11, "text-anchor": "end", class: "is-mono", style: "fill:" + C.FOG }, barG), "the bound is vacuous at this {t}");
      else rich(L6.svg("text", { x: BX1, y: BY - 9, "font-size": 11, "text-anchor": "end", class: "is-mono", style: "fill:" + C.IVORY, opacity: dim(3) }, barG), "reject <≥ " + floor3(1 - 0.1 - b) + ">");

      function hit(k, x, w) {
        var r = L6.svg("rect", { x: x, y: BY - 6, width: w, height: BH + 12, fill: "transparent", class: "f9-slice" }, barHit);
        r.setAttribute("data-term", k);
      }
      if (rest > 1) hit(3, x3, rest);
      hit(1, BX0, w1);
      hit(2, x2, Math.max(w2, Math.min(18, w2 + rest)));

      /* the formula's under-labels and highlight follow the same numbers */
      termVals[1].textContent = "V₁’s job · ≤ 1/10";
      termVals[2].textContent = "V₂’s job · ≤ " + ceil3(b);
      formula.className = "f9-formula" + (hov === 1 || hov === 2 ? " has-on" : "");
      termEls[1].className = "f9-term is-1" + (hov === 1 ? " is-on" : "");
      termEls[2].className = "f9-term is-2" + (hov === 2 ? " is-on" : "");
      tOut.innerHTML = tx("t = \\lceil c/\\varepsilon \\rceil = " + T, "t = ⌈c/ε⌉ = " + T) + " vertices in " + tx("\\mathbf{V}_2", "V₂");
    }

    function curve(eps) {
      var d = "";
      for (var c = C_MIN; c <= C_MAX; c++) d += (c === C_MIN ? "M" : "L") + PX(c).toFixed(2) + "," + PY(second(eps, c)).toFixed(2);
      return d;
    }

    function drawPlot() {
      var eps = state.eps, c = state.c, b = second(eps, c), d = "", x, k;
      L6.clear(pDyn);
      L6.glowPath(pDyn, curve(eps), C.GOLD, { width: 3 });
      L6.glowPath(pDyn, curve(E_MIN), C.FOG, { width: 1.1, halo: 3 });
      L6.glowPath(pDyn, curve(E_MAX), C.FOG, { width: 1.1, halo: 3 });
      for (k = 0; k <= 156; k++) { x = C_MIN + k * 0.25; d += (k ? "L" : "M") + PX(x).toFixed(2) + "," + PY(Math.exp(-x / 4)).toFixed(2); }
      L6.svg("path", { d: d, fill: "none", stroke: C.IVORY, "stroke-width": 1.1, "stroke-dasharray": "2 5", "stroke-linecap": "round" }, pDyn);

      /* key, in the corner the curves never reach */
      var lx = PX(13.5), ly = PYT + 62;
      L6.glowLine(pDyn, lx, ly, lx + 26, ly, C.GOLD, { width: 3, halo: 9, haloOpacity: 0.16 });
      rich(L6.svg("text", { x: lx + 36, y: ly + 4, "font-size": 12.5, style: "fill:" + C.GOLD }, pDyn), "{ε}< = " + eps.toFixed(2) + ">, the slider");
      L6.glowLine(pDyn, lx, ly + 21, lx + 26, ly + 21, C.FOG, { width: 1.1, halo: 3 });
      rich(L6.svg("text", { x: lx + 36, y: ly + 25, "font-size": 12.5, class: "is-fog" }, pDyn), "{ε}< = " + E_MIN.toFixed(2) + "> and {ε}< = " + E_MAX.toFixed(2) + ">");
      L6.svg("line", { x1: lx, x2: lx + 26, y1: ly + 42, y2: ly + 42, stroke: C.IVORY, "stroke-width": 1.1, "stroke-dasharray": "2 5", "stroke-linecap": "round" }, pDyn);
      var t = L6.svg("text", { x: lx + 36, y: ly + 46, "font-size": 12.5, class: "is-fog" }, pDyn);
      L6.svg("tspan", { text: "e", class: "m", "font-size": 14.5 }, t); L6.svg("tspan", { text: "−c/4", class: "m", dy: -6, "font-size": 11 }, t);

      /* where the slider is */
      var mx = PX(c), my = PY(b), right = c <= 33;
      L6.svg("line", { x1: mx, x2: mx, y1: my, y2: PYB + 5, stroke: C.GOLD, "stroke-width": 1.2, "stroke-opacity": 0.9 }, pDyn);
      L6.glowDot(pDyn, mx, my, C.GOLD, 4.2);
      rich(L6.svg("text", { x: mx + (right ? 10 : -10), y: my - 9, "font-size": 12.5, "font-weight": 600, "text-anchor": right ? "start" : "end", stroke: C.INK, "stroke-width": 3.5, "paint-order": "stroke", "stroke-linejoin": "round" }, pDyn), "{c}< = " + c + ">:  " + ceil3(b));
    }

    function drawSide() {
      cur = runAll();
      var k, count = cur.count, clean = state.graph === "clean";
      L6.clear(gridG);
      for (k = 0; k < RUNS; k++) {
        var o = cur.order[k], p = cellXY(k);
        if (o.cat === 2) L6.svg("rect", { x: p.x + 0.6, y: p.y + 0.6, width: SQ - 1.2, height: SQ - 1.2, rx: 1.5, fill: "none", stroke: C.IVORY, "stroke-width": 1.1, "stroke-opacity": 0.75 }, gridG);
        else L6.svg("rect", { x: p.x, y: p.y, width: SQ, height: SQ, rx: 1.5, fill: o.cat === 0 ? C.CORAL : C.GOLD }, gridG);
      }

      L6.clear(legendBox);
      L6.legend(legendBox, [
        { color: C.CORAL, square: true, label: "<b>" + count.V1 + "</b> rejected by " + tx("\\mathbf{V}_1", "V₁") + " alone" },
        { color: C.GOLD, square: true, label: "<b>" + count.V2 + "</b> rejected once " + tx("\\mathbf{V}_2", "V₂") + " joined" },
        { color: C.IVORY, square: true, ring: true, label: "<b>" + count.acc + "</b> accepted" }
      ]);
      legendBox.appendChild(L6.h("p", { html: clean
        ? "Accepted <b>" + pct(count.acc / RUNS) + "</b>: this is completeness, and it holds with probability 1."
        : "Accepted <b>" + pct(count.acc / RUNS) + "</b> of " + RUNS + " runs." }));

      if (clean) {
        compare.set("<p>An equivalence relation has no induced " + tx("P_3", "P₃") + " anywhere, so no sample can contain one: the tester accepts every time, whatever " + tx("|\\mathbf{V}_1|", "|V₁|") + " and " + tx("|\\mathbf{V}_2|", "|V₂|") + " are. The bound on the left is about the other direction, graphs that are " + tx("\\varepsilon", "ε") + "-far.</p>");
        return;
      }
      var b2 = Math.pow(1 - epsG / 2, state.t / 2), total = 0.1 + b2, e3 = L6.fmt(epsG, 3);
      var shown = Math.round(total * 1000) / 1000;
      compare.set("<p>This graph certifies " + tx("\\varepsilon \\ge " + e3, "ε ≥ " + e3) + ". Even granting " + tx("\\mathbf{V}_1", "V₁") + " its " + tx("1/10", "1/10") + ", putting " + tx("\\varepsilon = " + e3, "ε = " + e3) + " and " + tx("t = |\\mathbf{V}_2| = " + state.t, "t = |V₂| = " + state.t) + " into the bound gives " +
        tx("0.1 + (1 - \\varepsilon/2)^{t/2} = " + shown.toFixed(3), "0.1 + (1 − ε/2)^(t/2) = " + shown.toFixed(3)) +
        (total >= 1 ? ", which is no bound at all: it allows anything." : ": it allows acceptance up to <b>" + pct(shown) + "</b>.") +
        " The tester actually accepted <b>" + pct(count.acc / RUNS) + "</b> of these " + RUNS + " runs.</p>" +
        (state.r + state.t < 3
          ? "<p>A sample of " + (state.r + state.t) + " vertices cannot contain a three-vertex path, so there is nothing to find yet.</p>"
          : state.t === 0
          ? "<p>" + tx("\\mathbf{V}_2", "V₂") + " is empty here, so only " + tx("\\mathbf{V}_1", "V₁") + " can reject, and it does in " + count.V1 + " of the " + RUNS + " runs.</p>"
          : count.acc / RUNS < Math.min(1, total) - 0.005
            ? "<p>It does much better because it checks every pair in " + tx("\\mathbf{V}_1 \\cup \\mathbf{V}_2", "V₁ ∪ V₂") + ", while the analysis only credits " + tx("t/2", "t/2") + " disjoint pairs of " + tx("\\mathbf{V}_2", "V₂") + ", and " + tx("\\mathbf{V}_1", "V₁") + " often rejects on its own (" + count.V1 + " of " + RUNS + " runs here).</p>"
            : "<p>With a sample this small the tester is still inside what the bound allows.</p>"));
    }

    function drawGridHover() {
      L6.clear(gridOver);
      if (state.hoverRun === null || !cur) return;
      var pos = -1;
      for (var k = 0; k < RUNS; k++) if (cur.order[k].k === state.hoverRun) { pos = k; break; }
      if (pos < 0) return;
      var p = cellXY(pos);
      L6.svg("rect", { x: p.x - 2.2, y: p.y - 2.2, width: SQ + 4.4, height: SQ + 4.4, rx: 3, fill: "none", stroke: C.IVORY, "stroke-width": 1.6 }, gridOver);
    }

    function sorted(a) { return a.slice().sort(function (x, y) { return x - y; }); }
    function p3name(t) { return L6.vname(t[0]) + " – " + L6.vname(t[1]) + " – " + L6.vname(t[2]); }

    function showReadout() { fillReadout(); glue(fig.readout); }

    function fillReadout() {
      var eps = state.eps, b = second(eps, state.c);
      if (state.hoverRun !== null && cur) {
        var o = cur.runs[state.hoverRun], who = "<b>Run " + (o.k + 1) + "</b>: ", V1 = sorted(o.V1), V2 = sorted(o.V2);
        var v1 = tx("V_1", "V₁") + " = " + L6.vset(V1), v2 = o.V2.length ? tx("V_2", "V₂") + " = " + L6.vset(V2) : "an empty " + tx("V_2", "V₂");
        if (o.where === "V1") fig.setReadout(who + v1 + " already contains the induced " + tx("P_3", "P₃") + "&nbsp; " + p3name(L6.findP3(cur.g, V1)) + ", so the tester rejects before " + tx("V_2", "V₂") + " is looked at.");
        else if (o.where === "V2") fig.setReadout(who + v1 + " was " + tx("P_3", "P₃") + "-free; adding " + v2 + " exposed the induced " + tx("P_3", "P₃") + "&nbsp; " + p3name(L6.findP3(cur.g, V1.concat(V2))) + ", so the tester rejects.");
        else if (state.graph === "clean") fig.setReadout(who + v1 + " with " + v2 + " contains no induced " + tx("P_3", "P₃") + ", as it must in an equivalence relation, so the tester accepts.");
        else fig.setReadout(who + v1 + " with " + v2 + " happens to contain no induced " + tx("P_3", "P₃") + ", so the tester accepts a graph that is " + tx("\\varepsilon", "ε") + "-far: the failure the bound controls.");
        return;
      }
      if (state.hoverTerm === 1) fig.setReadout("<b>V₁’s job.</b> An unlucky " + tx("\\mathbf{V}_1", "V₁") + " leaves too many vertices unattached, and " + tx("|\\mathbf{W}|", "|W|") + " can then fall below " + tx("\\varepsilon n^2/2", "εn²/2") + "; by Claim 6.3.5 this has probability at most " + tx("1/10", "1/10") +
        " once " + tx("|\\mathbf{V}_1| \\ge 20/(e\\varepsilon) \\approx " + Math.ceil(20 / (Math.E * eps)), "|V₁| ≥ 20/(eε) ≈ " + Math.ceil(20 / (Math.E * eps))) + ".");
      else if (state.hoverTerm === 2) fig.setReadout("<b>V₂’s job.</b> When " + tx("|\\mathbf{W}| \\ge \\varepsilon n^2/2", "|W| ≥ εn²/2") + ", each of the " + tx("t/2", "t/2") + " pairs of " + tx("\\mathbf{V}_2", "V₂") + " lands in " + tx("\\mathbf{W}", "W") + " with probability at least " + tx("\\varepsilon/2", "ε/2") +
        ", so by Claim 6.3.4 all of them miss with probability at most " + tx("(1-\\varepsilon/2)^{t/2} \\le " + ceil3(b), "(1 − ε/2)^(t/2) ≤ " + ceil3(b)) + ".");
      else if (state.hoverTerm === 3) fig.setReadout("<b>What is left.</b> In every other case " + tx("\\mathbf{V}_2", "V₂") + " samples a pair of " + tx("\\mathbf{W}", "W") + ", Claim 6.3.3 turns it into an induced " + tx("P_3", "P₃") + ", and the tester rejects: probability at least " + floor3(Math.max(0, 1 - 0.1 - b)) + ".");
      else fig.clearReadout();
    }

    draw();
    return {
      setState: function (s) {
        if (s.eps !== undefined) { state.eps = clamp(Math.round(s.eps * 100) / 100, E_MIN, E_MAX); epsSlider.set(state.eps); }
        if (s.c !== undefined) { state.c = clamp(Math.round(s.c), C_MIN, C_MAX); cSlider.set(state.c); }
        if (s.r !== undefined) { state.r = clamp(Math.round(s.r), R_MIN, R_MAX); rSlider.set(state.r); }
        if (s.t !== undefined) { state.t = clamp(Math.round(s.t), T_MIN, T_MAX); tSlider.set(state.t); }
        if (s.graph === "far" || s.graph === "clean") { state.graph = s.graph; seg.set(s.graph); }
        if (s.seed !== undefined) state.seed = Math.max(0, Math.round(s.seed));
        state.hoverTerm = (s.hoverTerm === 1 || s.hoverTerm === 2 || s.hoverTerm === 3) ? s.hoverTerm : null;
        state.hoverRun = (s.hoverRun >= 1 && s.hoverRun <= RUNS) ? Math.round(s.hoverRun) - 1 : null;
        draw();
      }
    };
  });
})(window);
