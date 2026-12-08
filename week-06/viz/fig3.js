/* Figure 3 — "ε-far", drawn literally: an exploded stack of three n×n matrices.
 * Bottom: A (the judge). Middle: A′ (the nearest equivalence relation found). Top: where they differ.
 * Goes after Definition 6.3.1. The page's one canvas figure: a hand-rolled orthographic
 * projection (yaw about the vertical axis, then pitch), no WebGL, no libraries. */
(function (root) {
  "use strict";
  var L6 = root.L6, C = L6.C;

  var T = 8;                                   // the tester's sample size in this figure
  var YAW0 = -32, PITCH0 = 25;                 // the default view, in degrees
  var YAW_MAX = 70, PITCH_MIN = 14, PITCH_MAX = 40;
  var INSET = 0.1;                             // gap around a cell, as a fraction of the cell
  var NAMES = [
    { src: "A", plain: "<i>A</i>", cap: "what the judge says" },
    { src: "A'", plain: "<i>A</i>′", cap: "nearest equivalence relation found" },
    { src: "A \\neq A'", plain: "<i>A</i> ≠ <i>A</i>′", cap: "the pairs that count" }
  ];

  function rgba(hex, a) {
    var v = parseInt(hex.slice(1), 16);
    return "rgba(" + (v >> 16) + "," + ((v >> 8) & 255) + "," + (v & 255) + "," + a + ")";
  }
  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  /* maths that must survive without KaTeX (L6.tex's fallback drops the ≠) */
  function tx(src, plain) { return root.katex ? L6.tex(src) : (plain || L6.tex(src)); }

  var styled = false;
  function addStyle() {
    if (styled) return;
    styled = true;
    document.head.appendChild(L6.h("style", { text: [
      "#fig3 .f3-wrap { position: relative; }",
      "#fig3 .f3-wrap canvas { width: 100%; cursor: grab; touch-action: pan-y; border-radius: 8px; -webkit-user-select: none; user-select: none; }",
      "#fig3 .f3-wrap canvas.is-drag { cursor: grabbing; }",
      "#fig3 .f3-tag { position: absolute; left: 0; top: 0; pointer-events: none; will-change: transform; }",
      "#fig3 .f3-name { display: inline-block; height: 24px; line-height: 24px; font-size: 19px; color: var(--ivory); white-space: nowrap; }",
      "#fig3 .f3-name .katex { font-size: 1em; }",
      "#fig3 .f3-cap { margin-top: 3px; max-width: 148px; font: 400 11px/1.4 var(--mono); letter-spacing: 0.07em; text-transform: uppercase; color: var(--muted); }",
      "#fig3 .f3-wrap.is-compact .f3-cap { display: none; }",
      "#fig3 .f3-wrap.is-compact .f3-name { font-size: 16px; }",
      "#fig3 .l6-stat .l6-label { min-height: 15px; letter-spacing: 0.06em; white-space: nowrap; }",
      "#fig3 .l6-card .l6-label { font-size: 11px; color: var(--muted); }",
      "#fig3 .l6-legend { flex-direction: column; gap: 6px; }",
      "#fig3 .f3-nw { white-space: nowrap; }",
      "#fig3 .l6-stat .katex { text-transform: none; letter-spacing: 0; font-size: 13px; color: var(--fog); }",
      "#fig3 .f3-formula { margin: 2px 0 8px; color: var(--ivory); }",
      "#fig3 .f3-formula .katex-display { margin: 0; }",
      "#fig3 .f3-formula .katex { font-size: 1.02em; }"
    ].join("\n") }));
  }

  L6.register("fig3", function (mount) {
    addStyle();
    var g = L6.G, n = g.n, near = L6.nearest(g);
    var state = { yaw: YAW0, pitch: PITCH0, order: "clustered", hover: null, sample: 0 };

    /* ---------- the three matrices, per vertex pair ---------- */
    var clustered = [];
    near.groups.forEach(function (grp) { grp.forEach(function (v) { clustered.push(v); }); });
    var csize = near.groups.map(function (grp) { return grp.length; });
    function inA(i, j) { return L6.has(g, i, j); }
    function inA2(i, j) { return i !== j && near.cid[i] === near.cid[j]; }
    var nDiff = 0;
    (function () { for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) if (i !== j && inA(i, j) !== inA2(i, j)) nDiff++; })();
    /* the colour of entry (i, j) on layer k, or null if it is not lit there */
    function litColor(k, i, j) {
      if (i === j) return null;
      if (k === 0) return inA(i, j) ? C.IVORY : null;
      if (k === 1) return inA2(i, j) && csize[near.cid[i]] >= 2 ? L6.clusterColor(near.cid[i]) : null;
      return inA(i, j) !== inA2(i, j) ? C.GOLD : null;
    }

    /* ---------- frame ---------- */
    var fig = L6.figure(mount, {
      num: 3, ref: "Definition 6.3.1, ε-far", side: true,
      title: tx("\\varepsilon", "ε") + "-far, literally: count the entries where " + tx("A", "<i>A</i>") + " and its nearest equivalence relation differ",
      sub: "The running example, " + n + " answers, as three stacked " + n + " × " + n + " matrices: the judge’s verdicts, the nearest equivalence relation found, and the entries where the two disagree.",
      hint: "Drag to turn the stack · hover a cell to follow one pair through the three layers",
      caption: "The bottom layer is " + tx("A", "<i>A</i>") + ", what the judge says; the middle layer is " + tx("A'", "<i>A</i>′") + ", the nearest equivalence relation found, which is block-diagonal once the answers are ordered by cluster; the top layer lights the entries where the two differ. " +
        "That gold layer <em>is</em> the quantity in Definition 6.3.1: count its cells and divide by " + tx("n^2", "<i>n</i>²") + ". Drag to turn the stack and hover a cell to follow one pair through all three layers. " +
        "Switch to arbitrary order to see that nothing in " + tx("A", "<i>A</i>") + " as given shows the blocks, then sample " + tx("\\mathbf{V}", "V") + " to see how little of " + tx("A", "<i>A</i>") + " the tester reads."
    });

    /* controls */
    var seg = L6.segmented(fig.controls, [
      { value: "clustered", label: "Clustered order" }, { value: "arbitrary", label: "Arbitrary order" }
    ], state.order, function (v) { state.order = v; rebuild(); refresh(); }, "Order of rows and columns");
    L6.button(fig.controls, "Sample V (t = " + T + ")", function () { setSample(state.sample + 1); refresh(); });
    var clearBtn = L6.button(fig.controls, "Clear sample", function () { setSample(0); refresh(); }, true);

    /* stage: a canvas with three HTML name tags over its left gutter */
    var canvas = L6.h("canvas", { tabindex: "0", role: "img", "aria-label": "Three stacked " + n + " by " + n + " matrices: A, the nearest equivalence relation A prime, and the entries where they differ. Drag or use the arrow keys to turn the stack." });
    var wrap = L6.h("div", { class: "f3-wrap" }, [canvas]);
    var tags = NAMES.map(function (nm) {
      var name = L6.h("span", { class: "f3-name", html: tx(nm.src, nm.plain) });
      var el = L6.h("div", { class: "f3-tag", "aria-hidden": "true" }, [name, L6.h("div", { class: "f3-cap", text: nm.cap })]);
      wrap.appendChild(el);
      return { el: el, name: name, w: 40, h: 60 };
    });
    fig.main.appendChild(wrap);
    var ctx = canvas.getContext("2d");

    /* side */
    var tiles = L6.stats(fig.side, [
      { key: "all", label: tx("n^2", "n²") }, { key: "diff", label: tx("A \\neq A'", "A ≠ A′"), color: C.GOLD_INK }, { key: "low", label: "lower bound" }
    ]);
    tiles.set("all", String(n * n));
    tiles.set("diff", String(nDiff));
    tiles.set("low", String(near.lower));
    var card = L6.card(fig.side, "The distance in Definition 6.3.1");
    card.set(
      '<div class="f3-formula">' + (root.katex ? L6.tex("\\min_{A'}\\ \\sum_{i,j} \\mathbf{1}\\{A_{ij} \\neq A'_{ij}\\} \\;\\geq\\; \\varepsilon n^2", true) : "min over <i>A</i>′ of Σ<sub>i,j</sub> 1{<i>A</i><sub>ij</sub> ≠ <i>A</i>′<sub>ij</sub>} ≥ ε<i>n</i>²") + "</div>" +
      "<p>The minimum is over every induced <span class=\"f3-nw\">" + tx("P_3", "P₃") + "-free</span> matrix <span class=\"f3-nw\">" + tx("A'", "<i>A</i>′") + ".</span> Here it lies between <b>" + near.lower + "</b> and <b>" + near.upper + "</b>, so " + tx("\\varepsilon", "ε") + " is between <b>" + L6.fmt(near.lower / (n * n), 3) + "</b> and <b>" + L6.fmt(near.upper / (n * n), 3) + "</b> for this graph.</p>" +
      "<p>Finding the nearest equivalence relation exactly is NP-hard, so the middle layer is the best clustering a local search found: an upper bound. The lower bound comes from <b>" + (near.lower / 2) + "</b> induced " + tx("P_3", "P₃") + " copies that share no pair, each of which needs its own change.</p>");
    L6.legend(fig.side, [
      { color: C.IVORY, square: true, label: tx("A = 1", "A = 1") + ": the judge says same" },
      { color: C.SKY, square: true, label: tx("A' = 1", "A′ = 1") + ", coloured by cluster" },
      { color: C.GOLD, square: true, label: tx("A \\neq A'", "A ≠ A′") },
      { color: C.MUTED, square: true, label: "diagonal, never counted" },
      { color: C.GOLD, ring: true, square: true, label: "entry the tester reads" },
      { color: C.EMBER, ring: true, square: true, label: "induced " + tx("P_3", "P₃") + " in the sample" }
    ]);

    /* ---------- order → buckets of cells, one batch per colour and layer ---------- */
    var ord, pos = new Int16Array(n), buckets;
    function rebuild() {
      ord = state.order === "arbitrary" ? g.arbitrary : clustered;
      ord.forEach(function (v, r) { pos[v] = r; });
      buckets = [0, 1, 2].map(function () { return { unlit: [], diag: [], lit: {} }; });
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
        var i = ord[r], j = ord[c];
        for (var k = 0; k < 3; k++) {
          var b = buckets[k], col = litColor(k, i, j);
          if (i === j) b.diag.push(r, c);
          else if (col) (b.lit[col] = b.lit[col] || []).push(r, c);
          else b.unlit.push(r, c);
        }
      }
    }

    /* ---------- the tester's sample ---------- */
    var sample = null;
    function setSample(k) {
      state.sample = Math.max(0, k | 0);
      if (!state.sample) sample = null;
      else {
        var V = L6.sampleV1(g, T, L6.rng(1000 + state.sample));
        var inV = new Uint8Array(n);
        V.forEach(function (v) { inV[v] = 1; });
        sample = { V: V, inV: inV, p3: L6.findP3(g, V) };
      }
      clearBtn.disabled = !sample;
    }

    /* ---------- projection ----------
     * A layer is the unit square (u = column, v = row, both in [-1/2, 1/2]) at height k.
     * Yaw turns it about the vertical axis, pitch tilts the camera down onto it:
     *   x = cx + S (u cos θ − v sin θ),   y = cy_k + S (u sin θ + v cos θ) sin φ.
     * The side S is fixed by the width, so nothing zooms while dragging; the screen gap
     * between layers takes whatever height the tilted plates leave. */
    var W = 0, H = 0, dpr = 1, view = null;
    function computeView() {
      var th = state.yaw * Math.PI / 180, ph = state.pitch * Math.PI / 180;
      var cs = Math.cos(th), sn = Math.sin(th), sp = Math.sin(ph);
      var compact = W < 470, gutter = compact ? 66 : 162;
      var availW = Math.max(60, W - gutter - 14), S = availW / Math.SQRT2;
      var plateH = S * (Math.abs(cs) + Math.abs(sn)) * sp;
      var gap = Math.max(24, Math.min((H - 32 - plateH) / 2, S * 0.62));
      var top = (H - plateH - 2 * gap) / 2 + plateH / 2;
      view = {
        a: S * cs, b: S * sn * sp, c: -S * sn, d: S * cs * sp, det: S * S * sp,
        cx: gutter + availW / 2, cy: [top + 2 * gap, top + gap, top], S: S, compact: compact
      };
    }
    function P(k, u, v) { return { x: view.cx + view.a * u + view.c * v, y: view.cy[k] + view.b * u + view.d * v }; }
    function quad(k, u0, v0, u1, v1) { return [P(k, u0, v0), P(k, u1, v0), P(k, u1, v1), P(k, u0, v1)]; }
    function cellQuad(k, r, c, grow) {
      var e = (grow || 0) / n;
      return quad(k, c / n - 0.5 - e, r / n - 0.5 - e, (c + 1) / n - 0.5 + e, (r + 1) / n - 0.5 + e);
    }
    function cellCentre(k, r, c) { return P(k, (c + 0.5) / n - 0.5, (r + 0.5) / n - 0.5); }
    /* the cell under a pointer, top layer first, or null */
    function pick(px, py) {
      for (var k = 2; k >= 0; k--) {
        var X = px - view.cx, Y = py - view.cy[k];
        var u = (view.d * X - view.c * Y) / view.det, v = (-view.b * X + view.a * Y) / view.det;
        if (Math.abs(u) < 0.5 && Math.abs(v) < 0.5) {
          return { i: ord[clamp(Math.floor((v + 0.5) * n), 0, n - 1)], j: ord[clamp(Math.floor((u + 0.5) * n), 0, n - 1)] };
        }
      }
      return null;
    }

    /* ---------- drawing ---------- */
    function flat() { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    function onLayer(k) { ctx.setTransform(dpr * view.a, dpr * view.b, dpr * view.c, dpr * view.d, dpr * view.cx, dpr * view.cy[k]); }
    function glow(color, blur) { ctx.shadowColor = color; ctx.shadowBlur = blur * dpr; }
    function noGlow() { ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; }
    function tracePoly(pts) {
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
      ctx.closePath();
    }
    /* a batch of cells [r, c, r, c, …] as one path, in layer coordinates */
    function cells(list, inset) {
      var s = (1 - 2 * inset) / n, o = inset / n - 0.5;
      ctx.beginPath();
      for (var k = 0; k < list.length; k += 2) ctx.rect(list[k + 1] / n + o, list[k] / n + o, s, s);
    }
    function band(r, c) {
      ctx.beginPath();
      ctx.rect(-0.5, r / n - 0.5, 1, 1 / n);
      ctx.rect(c / n - 0.5, -0.5, 1 / n, 1);
      ctx.fill();
    }

    function drawLayer(k, hv) {
      var b = buckets[k], dim = sample ? (k === 0 ? 0.3 : 0.22) : 1, col, i;

      /* the plate */
      flat();
      ctx.beginPath(); tracePoly(quad(k, -0.512, -0.512, 0.512, 0.512));
      ctx.fillStyle = "rgba(255, 254, 251," + (sample && k > 0 ? 0.55 : 0.9) + ")"; ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = k === 2 ? rgba(C.GOLD, sample ? 0.3 : 0.6) : rgba(C.FOG, sample && k === 1 ? 0.22 : 0.42);
      ctx.stroke();

      /* cells */
      onLayer(k);
      cells(b.unlit, INSET); ctx.fillStyle = rgba(C.IVORY, 0.05); ctx.fill();
      if (k === 0 && sample) { ctx.fillStyle = rgba(C.GOLD, 0.1); for (i = 0; i < sample.V.length; i++) band(pos[sample.V[i]], pos[sample.V[i]]); }
      if (hv) { ctx.fillStyle = rgba(C.IVORY, 0.07); band(hv.r, hv.c); }
      ctx.globalAlpha = dim;
      cells(b.diag, INSET); ctx.fillStyle = rgba(C.MUTED, k === 2 ? 0.26 : 0.62); ctx.fill();
      for (col in b.lit) {
        cells(b.lit[col], k === 2 ? 0.03 : INSET);
        if (k === 0) glow(rgba(col, 0.32), 4); else if (k === 1) glow(rgba(col, 0.5), 5); else glow(rgba(col, 0.9), 8);
        ctx.fillStyle = rgba(col, k === 0 ? 0.9 : 1); ctx.fill();
        noGlow();
      }
      ctx.globalAlpha = 1;

      if (k === 0 && sample) drawSample();
      if (hv) drawHoverCell(k, hv, 1);
    }

    /* what the tester reads: the |V|×|V| entries of A where sampled rows meet sampled columns */
    function drawSample() {
      var V = sample.V, lit = [], dark = [], diag = [], x, y;
      for (x = 0; x < V.length; x++) for (y = 0; y < V.length; y++) {
        var list = V[x] === V[y] ? diag : inA(V[x], V[y]) ? lit : dark;
        list.push(pos[V[x]], pos[V[y]]);
      }
      onLayer(0);
      cells(dark, 0); ctx.fillStyle = "rgba(236, 231, 220,1)"; ctx.fill();
      cells(diag, INSET); ctx.fillStyle = rgba(C.MUTED, 0.85); ctx.fill();
      cells(lit, INSET); glow(rgba(C.IVORY, 0.35), 3); ctx.fillStyle = C.IVORY; ctx.fill(); noGlow();
      flat();
      ctx.beginPath();
      for (x = 0; x < V.length; x++) for (y = 0; y < V.length; y++) tracePoly(cellQuad(0, pos[V[x]], pos[V[y]], 0));
      glow(rgba(C.GOLD, 0.45), 3); ctx.strokeStyle = C.GOLD; ctx.lineWidth = 1.1; ctx.lineJoin = "round"; ctx.stroke(); noGlow();
      if (sample.p3) {
        var t = sample.p3, pairs = [[t[0], t[1]], [t[1], t[2]], [t[0], t[2]]];
        ctx.beginPath();
        pairs.forEach(function (p) { tracePoly(cellQuad(0, pos[p[0]], pos[p[1]], 0.12)); tracePoly(cellQuad(0, pos[p[1]], pos[p[0]], 0.12)); });
        glow(rgba(C.EMBER, 0.55), 3); ctx.strokeStyle = C.EMBER; ctx.lineWidth = 1.5; ctx.stroke(); noGlow();
      }
    }

    function drawHoverCell(k, hv, alpha) {
      var col = litColor(k, hv.i, hv.j), q = cellQuad(k, hv.r, hv.c, 0.34);
      flat();
      ctx.globalAlpha = alpha;
      if (col && alpha === 1) { ctx.beginPath(); tracePoly(cellQuad(k, hv.r, hv.c, -INSET)); ctx.fillStyle = col; ctx.fill(); }
      ctx.beginPath(); tracePoly(q);
      if (alpha === 1) glow(rgba(C.IVORY, 0.85), 6);
      ctx.strokeStyle = C.IVORY; ctx.lineWidth = 1.4; ctx.lineJoin = "round"; ctx.stroke(); noGlow();
      ctx.globalAlpha = 1;
    }
    /* the connector from layer k up to layer k + 1; drawn before layer k + 1 so that plate hides what passes behind it */
    function drawPillar(k0, k1, hv, ghost) {
      var p = cellCentre(k0, hv.r, hv.c), q = cellCentre(k1, hv.r, hv.c);
      flat();
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
      ctx.setLineDash(ghost ? [2, 4] : []);
      ctx.strokeStyle = rgba(C.IVORY, ghost ? 0.34 : 0.9); ctx.lineWidth = ghost ? 1 : 1.3; ctx.lineCap = "round";
      if (!ghost) glow(rgba(C.IVORY, 0.6), 4);
      ctx.stroke(); noGlow(); ctx.setLineDash([]);
    }

    /* name tags: each sits in the left gutter, level with its plate's leftmost corner, on a thin leader */
    function drawTags() {
      flat();
      for (var k = 0; k < 3; k++) {
        var q = quad(k, -0.512, -0.512, 0.512, 0.512), corner = q[0], t = tags[k];
        for (var m = 1; m < 4; m++) if (q[m].x < corner.x - 0.5 || (Math.abs(q[m].x - corner.x) <= 0.5 && q[m].y > corner.y)) corner = q[m];
        var yL = clamp(corner.y, 14, H - 6 - (t.h - 12));
        t.el.style.transform = "translate(2px," + (yL - 12).toFixed(1) + "px)";
        var x0 = 2 + t.w + 9, x1 = corner.x - 5;
        if (x1 - x0 < 4) continue;
        ctx.beginPath(); ctx.moveTo(x0, yL);
        if (Math.abs(yL - corner.y) > 0.5 && x1 - 14 > x0) ctx.lineTo(x1 - 14, yL);
        ctx.lineTo(x1, corner.y);
        ctx.strokeStyle = rgba(C.FOG, 0.5); ctx.lineWidth = 1; ctx.lineJoin = "round"; ctx.stroke();
        ctx.beginPath(); ctx.arc(x1, corner.y, 1.7, 0, 2 * Math.PI); ctx.fillStyle = rgba(C.FOG, 0.85); ctx.fill();
      }
    }

    var raf = 0;
    function render() {
      raf = 0;
      if (!W) return;
      computeView();
      flat(); ctx.clearRect(0, 0, W, H);
      var hv = state.hover ? { i: state.hover.i, j: state.hover.j, r: pos[state.hover.i], c: pos[state.hover.j] } : null;
      for (var k = 0; k < 3; k++) {
        drawLayer(k, hv);
        if (hv && k < 2) drawPillar(k, k + 1, hv, false);
      }
      if (hv) {                                  // hidden lines: what an upper plate covers, shown faint
        drawPillar(0, 2, hv, true);
        drawHoverCell(0, hv, 0.38); drawHoverCell(1, hv, 0.38);
      }
      drawTags();
    }
    function schedule() { if (!raf) raf = root.requestAnimationFrame(render); }

    function measureTags() {
      wrap.classList.toggle("is-compact", W < 470);
      tags.forEach(function (t) { t.w = t.name.offsetWidth || t.w; t.h = t.el.offsetHeight || t.h; });
    }
    function layout() {
      var w = wrap.clientWidth;
      if (!w) return false;
      var h = clamp(Math.round(w * 0.87), 330, 580), r = root.devicePixelRatio || 1;
      if (w === W && h === H && r === dpr) return false;
      W = w; H = h; dpr = r;
      canvas.style.height = H + "px";
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      measureTags();
      return true;
    }

    /* ---------- readout ---------- */
    function pairText(i, j) {
      var name = "<b>(" + L6.vname(i) + ", " + L6.vname(j) + ")</b>";
      if (i === j) return "Entry " + name + " is on the diagonal: an answer compared with itself, which never counts toward the distance.";
      var a = inA(i, j), ap = inA2(i, j), s;
      if (a !== ap) {
        s = "Pair " + name + ": the judge says " + (a ? "same" : "different") + " (" + tx("A = " + (a ? 1 : 0), "A = " + (a ? 1 : 0)) + "), the nearest clustering says " + (ap ? "same" : "different") +
          " (" + tx("A' = " + (ap ? 1 : 0), "A′ = " + (ap ? 1 : 0)) + "). One of the " + nDiff + " pairs that count toward the distance.";
      } else {
        s = "Pair " + name + ": the judge and the nearest clustering both say " + (a ? "same" : "different") + " (" + tx("A = A' = " + (a ? 1 : 0), "A = A′ = " + (a ? 1 : 0)) + "): they agree.";
      }
      if (sample) s += sample.inV[i] && sample.inV[j] ? " The tester reads this entry." : " The tester does not read it.";
      return s;
    }
    function sampleText() {
      var m = sample.V.length, t = sample.p3;
      return "The tester reads only these " + m * m + " entries of " + tx("A", "<i>A</i>") + " (" + m * (m - 1) + " off the diagonal) out of " + n * n + ", and never sees " + tx("A'", "<i>A</i>′") + ". " +
        (t ? "They contain an induced " + tx("P_3", "P₃") + " (" + L6.vname(t[0]) + " – " + L6.vname(t[1]) + " – " + L6.vname(t[2]) + "): <b style=\"color:" + C.CORAL + "\">reject</b>."
           : "No induced " + tx("P_3", "P₃") + " among them: <b>accept</b>.");
    }
    function updateReadout() {
      if (state.hover) fig.setReadout(pairText(state.hover.i, state.hover.j));
      else if (sample) fig.setReadout(sampleText());
      else fig.clearReadout();
    }
    function refresh() { updateReadout(); schedule(); }
    function setHover(h) {
      var cur = state.hover;
      if ((!h && !cur) || (h && cur && h.i === cur.i && h.j === cur.j)) return;
      state.hover = h; refresh();
    }

    /* ---------- pointer and keyboard ---------- */
    var drag = null;
    function local(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function turn(yaw, pitch) {
      state.yaw = clamp(yaw, -YAW_MAX, YAW_MAX); state.pitch = clamp(pitch, PITCH_MIN, PITCH_MAX);
      schedule();
    }
    canvas.addEventListener("pointerdown", function (e) {
      if (e.button) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: state.yaw, pitch: state.pitch, moved: false };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
      canvas.classList.add("is-drag");
    });
    canvas.addEventListener("pointermove", function (e) {
      if (drag && e.pointerId === drag.id) {
        var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
        if (drag.moved) turn(drag.yaw - dx * 0.4, drag.pitch + dy * 0.3);
        return;
      }
      if (e.pointerType === "mouse" && view) { var p = local(e); setHover(pick(p.x, p.y)); }
    });
    function endDrag(e, tap) {
      if (!drag || e.pointerId !== drag.id) return;
      var wasTap = tap && !drag.moved;
      drag = null;
      canvas.classList.remove("is-drag");
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* already released */ }
      if (wasTap && view) { var p = local(e); setHover(pick(p.x, p.y)); }   // a tap or click pins the cell under it
    }
    canvas.addEventListener("pointerup", function (e) { endDrag(e, true); });
    canvas.addEventListener("pointercancel", function (e) { endDrag(e, false); });
    canvas.addEventListener("pointerleave", function (e) { if (!drag && e.pointerType === "mouse") setHover(null); });
    canvas.addEventListener("dblclick", function () { turn(YAW0, PITCH0); });
    canvas.addEventListener("keydown", function (e) {
      var k = e.key;
      if (k === "ArrowLeft") turn(state.yaw + 4, state.pitch);
      else if (k === "ArrowRight") turn(state.yaw - 4, state.pitch);
      else if (k === "ArrowUp") turn(state.yaw, state.pitch - 3);
      else if (k === "ArrowDown") turn(state.yaw, state.pitch + 3);
      else if (k === "Home") turn(YAW0, PITCH0);
      else if (k === "Escape") setHover(null);
      else return;
      e.preventDefault();
    });

    /* ---------- go ---------- */
    rebuild(); setSample(0);
    layout(); render();
    if (root.ResizeObserver) new root.ResizeObserver(function () { if (layout()) render(); }).observe(wrap);
    else root.addEventListener("resize", function () { if (layout()) render(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measureTags(); render(); });

    return {
      setState: function (s) {
        if (typeof s.yaw === "number") state.yaw = clamp(s.yaw, -YAW_MAX, YAW_MAX);
        if (typeof s.pitch === "number") state.pitch = clamp(s.pitch, PITCH_MIN, PITCH_MAX);
        if (s.order === "clustered" || s.order === "arbitrary") { state.order = s.order; seg.set(s.order); rebuild(); }
        if (s.sample !== undefined) setSample(s.sample || 0);
        if (s.hover !== undefined) {
          var h = s.hover;
          state.hover = h && h.length === 2 && h[0] >= 1 && h[0] <= n && h[1] >= 1 && h[1] <= n ? { i: h[0] - 1, j: h[1] - 1 } : null;
        }
        updateReadout();
        layout(); render();
      }
    };
  });
})(window);
