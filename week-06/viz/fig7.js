/* Figure 7 — P and W in the adjacency matrix (Claims 6.3.3 and 6.3.4).
 * Goes after the proof of Claim 6.3.4. Shares its sample V1 with Figure 6. */
(function (root) {
  "use strict";
  var L6 = root.L6, C = L6.C;

  function rgba(hex, a) {
    var v = parseInt(hex.slice(1), 16);
    return "rgba(" + (v >> 16) + "," + ((v >> 8) & 255) + "," + (v & 255) + "," + a + ")";
  }

  L6.register("fig7", function (mount) {
    var g = L6.G, n = g.n;
    var state = { V1: (L6.store.get("v1") || L6.defaultV1).slice(), hover: null, pairs: 4, drops: 0, dropped: null, draws: 0 };

    var fig = L6.figure(mount, {
      num: 7, ref: "Claims 6.3.3 and 6.3.4", side: true,
      title: "Where <i>A</i> and <i>A′</i> disagree, and which disagreements <i>V</i><sub>2</sub> can use",
      sub: "The adjacency matrix of the running example, rows and columns grouped by the types of Figure 6 (same sample " + L6.tex("V_1") + "). Coloured cells are the set " + L6.tex("P") + ".",
      hint: "Hover a cell to see the pair (i, j) and the induced P₃ it leads to",
      caption: "Gold cells are " + L6.tex("W") + ": pairs of " + L6.tex("P") + " with at least one end bad or attached. Hover one to see which of the three cases in the proof of Claim 6.3.3 applies and the induced " + L6.tex("P_3") + " it puts inside " + L6.tex("G[V_1 \\cup \\{i,j\\}]") +
        ". Grey cells are " + L6.tex("P \\setminus W") + ": by Claim 6.3.4 they are edges between two unattached vertices, so they all sit in the bottom-right block and number at most the total degree of the unattached vertices. Drop " + L6.tex("V_2") + " as pairs to play the second half of that claim: one pair landing on gold is enough to reject."
    });

    /* ---------- controls ---------- */
    var slider = L6.slider(fig.controls, { label: "pairs " + L6.tex("t/2"), aria: "number of pairs in V2", min: 1, max: 12, value: state.pairs }, function (v) { state.pairs = v; if (state.dropped) drop(); else draw(); });
    L6.button(fig.controls, "Drop V₂ as pairs", function () { state.drops++; drop(); });
    L6.button(fig.controls, "Resample V₁", function () {
      state.draws++;
      L6.store.set("v1", L6.sampleV1(g, state.V1.length, L6.rng(9100 + 17 * state.draws)));
    });
    L6.button(fig.controls, "Clear", function () { state.dropped = null; state.hover = null; draw(); }, true);

    /* ---------- stage: the matrix, on a canvas ---------- */
    var wrap = L6.h("div", { style: { position: "relative", "max-width": "600px", margin: "0 auto" } });
    var canvas = L6.h("canvas", { tabindex: "0", role: "img", "aria-label": "Adjacency matrix of the running example with the sets P and W coloured", style: { width: "100%", cursor: "crosshair", "touch-action": "manipulation" } });
    wrap.appendChild(canvas); fig.main.appendChild(wrap);
    var ctx = canvas.getContext("2d");

    /* ---------- side ---------- */
    var witnessCard = L6.card(fig.side, "The induced P₃ it leads to", true);
    witnessCard.body.style.cssText = "max-width:400px;margin:0 auto";
    var mini = L6.graphView(witnessCard.body, g, { w: 300, h: 208, pad: 14, nodeR: 2.5, hitR: 0.01, aria: "The running example, showing the induced P3 for the hovered pair" });
    var caseCard = L6.card(fig.side, "", false);
    var tiles = L6.stats(fig.side, [{ key: "P", label: "|P|" }, { key: "W", label: "|W|", color: C.GOLD_INK }, { key: "B", label: "|P ∖ W|", color: C.FOG }]);
    var check = L6.card(fig.side, "Claim 6.3.4, checked", true);
    var legendBox = L6.h("div"); fig.side.appendChild(legendBox);
    L6.legend(legendBox, [
      { color: C.GOLD, square: true, label: "in W: edge of G that A′ drops" },
      { color: C.GOLD, square: true, ring: true, label: "in W: A′ joins, G does not" },
      { color: C.FOG, square: true, label: "in P ∖ W" },
      { color: C.SKY, square: true, opacity: 0.45, label: "agree (edge inside a cluster)" }
    ]);

    var cls, d, order, pos, groups, geo = null;

    /* Row/column order: each clique with its attached vertices, then bad, then unattached. */
    function layout() {
      order = []; groups = [];
      cls.clusters.forEach(function (cl, k) {
        var start = order.length;
        cl.forEach(function (v) { order.push(v); });
        for (var i = 0; i < n; i++) if (cls.type[i] === "att" && cls.attach[i] === k) order.push(i);
        groups.push({ from: start, to: order.length, color: L6.clusterColor(k), label: "C", sub: String(k + 1), kind: "cluster" });
      });
      [["bad", C.CORAL, "bad"], ["free", C.FOG, "unattached"]].forEach(function (t) {
        var start = order.length;
        for (var i = 0; i < n; i++) if (cls.type[i] === t[0]) order.push(i);
        if (order.length > start) groups.push({ from: start, to: order.length, color: t[1], text: t[2], kind: t[0] });
      });
      pos = new Int16Array(n); order.forEach(function (v, k) { pos[v] = k; });
    }

    function measure() {
      var cssW = Math.max(280, Math.min(600, wrap.clientWidth || 600));
      var left = 20, top = 34, pitch = Math.floor((cssW - left - 4) / n);
      var size = pitch * n, dpr = root.devicePixelRatio || 1, cssH = top + size + 6;
      canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
      canvas.style.height = cssH + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      geo = { W: cssW, H: cssH, left: left + Math.floor((cssW - left - 4 - size) / 2), top: top, pitch: pitch, cell: pitch - 1, size: size };
    }

    function cellXY(r, c) { return { x: geo.left + c * geo.pitch, y: geo.top + r * geo.pitch }; }

    function drawMatrix() {
      measure();
      var G = geo, r, c;
      ctx.clearRect(0, 0, G.W, G.H);

      if (!cls.ok) {                       // no cliques, so no types: just show A with V1 first
        order = state.V1.concat(L6.range(n).filter(function (v) { return state.V1.indexOf(v) < 0; }));
        pos = new Int16Array(n); order.forEach(function (v, k) { pos[v] = k; }); groups = [];
      }

      for (r = 0; r < n; r++) for (c = 0; c < n; c++) {
        var i = order[r], j = order[c], p = cellXY(r, c), a = L6.has(g, i, j);
        if (i === j) { ctx.fillStyle = "rgba(95, 90, 80,0.16)"; ctx.fillRect(p.x, p.y, G.cell, G.cell); continue; }
        if (!cls.ok) { ctx.fillStyle = a ? "rgba(31, 28, 23,0.55)" : "rgba(31, 28, 23,0.035)"; ctx.fillRect(p.x, p.y, G.cell, G.cell); continue; }
        if (d.P[i * n + j]) {
          if (!d.W[i * n + j]) { ctx.fillStyle = rgba(C.FOG, 0.8); ctx.fillRect(p.x, p.y, G.cell, G.cell); }
          else if (a) { ctx.fillStyle = C.GOLD; ctx.fillRect(p.x, p.y, G.cell, G.cell); }
          else { ctx.strokeStyle = C.GOLD; ctx.lineWidth = 1.4; ctx.strokeRect(p.x + 1.2, p.y + 1.2, G.cell - 2.4, G.cell - 2.4); }
        } else if (a) { ctx.fillStyle = rgba(L6.clusterColor(d.cid[i]), 0.34); ctx.fillRect(p.x, p.y, G.cell, G.cell); }
        else { ctx.fillStyle = "rgba(31, 28, 23,0.03)"; ctx.fillRect(p.x, p.y, G.cell, G.cell); }
      }

      /* group bands (top and left), names, and separators */
      ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      groups.forEach(function (grp) {
        var x0 = G.left + grp.from * G.pitch, w = (grp.to - grp.from) * G.pitch - 1;
        ctx.fillStyle = grp.color;
        ctx.fillRect(x0, G.top - 9, w, 3);
        ctx.fillRect(G.left - 9, G.top + grp.from * G.pitch, 3, w);
        var cx = x0 + w / 2;
        if (grp.kind === "cluster") {
          ctx.font = "italic 15px KaTeX_Math, 'Times New Roman', serif";
          var bw = ctx.measureText(grp.label).width;
          ctx.fillText(grp.label, cx - 3, G.top - 15);
          ctx.font = "10.5px KaTeX_Main, serif"; ctx.fillText(grp.sub, cx - 3 + bw / 2 + 4, G.top - 12);
        } else if (w > 34) {
          ctx.font = "500 10px 'IBM Plex Mono', ui-monospace, monospace";
          ctx.fillText((w > 78 ? grp.text : grp.text.slice(0, 3)).toUpperCase(), cx, G.top - 15);
        }
        if (grp.from > 0) {
          ctx.strokeStyle = "rgba(95, 90, 80,0.22)"; ctx.lineWidth = 1;
          var s = G.left + grp.from * G.pitch - 0.5, t = G.top + grp.from * G.pitch - 0.5;
          ctx.beginPath(); ctx.moveTo(s, G.top); ctx.lineTo(s, G.top + G.size); ctx.moveTo(G.left, t); ctx.lineTo(G.left + G.size, t); ctx.stroke();
        }
      });

      /* ivory ticks mark the rows and columns that are V1 itself */
      ctx.fillStyle = C.IVORY;
      state.V1.forEach(function (v) {
        var k = pos[v] * G.pitch + G.cell / 2;
        ctx.beginPath(); ctx.arc(G.left + k, G.top - 3.4, 1.6, 0, 6.3); ctx.fill();
        ctx.beginPath(); ctx.arc(G.left - 3.4, G.top + k, 1.6, 0, 6.3); ctx.fill();
      });

      /* the block where both ends are unattached: the only place P \ W can live */
      var free = groups.filter(function (x) { return x.kind === "free"; })[0];
      if (free) {
        var fx = G.left + free.from * G.pitch - 2, fw = (free.to - free.from) * G.pitch + 3;
        ctx.save(); ctx.strokeStyle = rgba(C.FOG, 0.9); ctx.lineWidth = 1.2; ctx.setLineDash([4, 4]);
        ctx.strokeRect(fx, G.top + free.from * G.pitch - 2, fw, fw); ctx.restore();
      }

      /* V2 dropped as pairs */
      if (state.dropped) state.dropped.pairs.forEach(function (pr) {
        [[pr.i, pr.j], [pr.j, pr.i]].forEach(function (ij, k) {
          var p = cellXY(pos[ij[0]], pos[ij[1]]), cx = p.x + G.cell / 2, cy = p.y + G.cell / 2;
          ctx.strokeStyle = pr.hit ? C.EMBER : C.IVORY; ctx.globalAlpha = k === 0 ? 1 : 0.5; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(cx, cy, G.pitch * 0.95, 0, 6.3); ctx.stroke();
          if (pr.hit) { ctx.globalAlpha = k === 0 ? 0.25 : 0.12; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(cx, cy, G.pitch * 0.95, 0, 6.3); ctx.stroke(); }
          ctx.globalAlpha = 1;
        });
      });

      /* hovered cell: crosshair to the bands, outline on the cell and its mirror */
      if (state.hover) {
        var hr = pos[state.hover[0]], hc = pos[state.hover[1]], hp = cellXY(hr, hc), mp = cellXY(hc, hr);
        ctx.fillStyle = "rgba(31, 28, 23,0.07)";
        ctx.fillRect(G.left, hp.y, G.size, G.cell); ctx.fillRect(hp.x, G.top, G.cell, G.size);
        ctx.strokeStyle = C.IVORY; ctx.lineWidth = 1.8; ctx.strokeRect(hp.x - 1.5, hp.y - 1.5, G.cell + 3, G.cell + 3);
        ctx.strokeStyle = "rgba(31, 28, 23,0.45)"; ctx.lineWidth = 1.2; ctx.strokeRect(mp.x - 1.5, mp.y - 1.5, G.cell + 3, G.cell + 3);
        ctx.fillStyle = C.IVORY; ctx.font = "600 11px Poppins, system-ui, sans-serif"; ctx.textBaseline = "middle";
        ctx.textAlign = "right"; ctx.fillText(L6.vname(state.hover[0]), G.left - 12, hp.y + G.cell / 2 + 0.5);
      }
    }

    /* ---------- the witness panel ---------- */
    function drawMini(w, i, j) {
      mini.clearOver();
      mini.plainEdges(0.1);
      mini.setNodes(function (v) {
        if (!cls.ok) return state.V1.indexOf(v) >= 0 ? { color: C.IVORY, r: 3 } : { color: C.MUTED, r: 2, flat: true, core: false, dim: true };
        if (cls.type[v] === "v1") return { color: L6.clusterColor(cls.attach[v]), r: 3.3, ring: null };
        return { color: C.MUTED, r: 2, flat: true, core: false, dim: true };
      });
      if (!cls.ok) { mini.p3(cls.p3, C.EMBER); return; }
      if (i === undefined) return;
      if (w) mini.p3(w.p3, C.EMBER, false);
      [i, j].forEach(function (v, k) { mini.mark(v, w && w.p3.indexOf(v) >= 0 ? C.EMBER : C.GOLD, k === 0 ? "i" : "j", { math: true, size: 15, r: 4.2 }); });
      // cases 2 and 3 use one vertex k of a clique, as in the proof; a bad vertex's P3 is labelled by vertex number
      if (w) w.p3.forEach(function (v) { if (v !== i && v !== j) mini.mark(v, C.EMBER, w.kase === 1 ? L6.vname(v) : "k", { math: w.kase !== 1, size: w.kase === 1 ? 11 : 15, r: 4.2 }); });
      else if (L6.has(g, i, j)) mini.line(i, j, C.FOG, { width: 1.6 });
    }

    function describe(i, j) {
      var a = L6.has(g, i, j), pair = "<b>Pair (" + L6.vname(i) + ", " + L6.vname(j) + ")</b>";
      var path = function (t) { return L6.vname(t[0]) + " – " + L6.vname(t[1]) + " – " + L6.vname(t[2]); };
      var cl = function (v) { return L6.tex("C_{" + (cls.attach[v] + 1) + "}"); };
      if (i === j) { caseCard.set("<p>The diagonal never counts: " + L6.tex("i \\equiv i") + " for every answer.</p>"); return "The diagonal never counts."; }
      if (!d.P[i * n + j]) {
        caseCard.set("<p><b>They agree.</b> " + (a ? "Adjacent in " + L6.tex("G") + ", and together in " + L6.tex("A'") + "." : "Not adjacent in " + L6.tex("G") + ", and apart in " + L6.tex("A'") + ".") + "</p>");
        return pair + ": " + L6.tex("A_{ij} = A'_{ij} = " + (a ? 1 : 0)) + ". The judge and the candidate clustering agree, so this pair is not in " + L6.tex("P") + ".";
      }
      if (!d.W[i * n + j]) {
        caseCard.set("<p><b style=\"color:" + C.FOG + "\">In P, not in W.</b> Both ends are unattached, so nothing in " + L6.tex("V_1") + " touches either. " + L6.tex("V_1 \\cup \\{i, j\\}") + " shows only an edge.</p>");
        return pair + " is in " + L6.tex("P") + " but not in " + L6.tex("W") + ": an edge of " + L6.tex("G") + " between two unattached vertices, which " + L6.tex("A'") + " keeps apart. No induced " + L6.tex("P_3") + " appears.";
      }
      var w = L6.witness(g, cls, i, j), head = "<b style=\"color:" + C.GOLD_INK + "\">In W · case " + w.kase + ".</b> ";
      if (w.kase === 1) {
        caseCard.set("<p>" + head + "One end is bad, so " + L6.tex("G[V_1 \\cup \\{" + L6.vname(w.bad) + "\\}]") + " already contains an induced " + L6.tex("P_3") + ".</p>");
        return pair + " is in " + L6.tex("W") + ": " + L6.vname(w.bad) + " is bad, so with " + L6.tex("V_1") + " alone it closes the induced " + L6.tex("P_3") + "&nbsp; " + path(w.p3) + ".";
      }
      if (w.kase === 2) {
        caseCard.set("<p>" + head + "Both attached to " + cl(i) + ", so " + L6.tex("A'_{ij} = 1") + ", but " + L6.tex("A_{ij} = 0") + ". Any " + L6.tex("k \\in C_\\ell") + " is adjacent to both.</p>");
        return pair + " is in " + L6.tex("W") + ": both are attached to " + cl(i) + " yet are not adjacent, so through " + L6.tex("k = " + L6.vname(w.p3[1])) + " the path " + path(w.p3) + " is an induced " + L6.tex("P_3") + ".";
      }
      var at = w.p3[1], other = w.p3[0];
      caseCard.set("<p>" + head + L6.vname(at) + " is attached to " + cl(at) + " and " + L6.vname(other) + " is not, so " + L6.tex("A'_{ij} = 0") + ", but " + L6.tex("A_{ij} = 1") + ". Take any " + L6.tex("k \\in C_\\ell") + ".</p>");
      return pair + " is in " + L6.tex("W") + ": they are adjacent, " + L6.vname(at) + " is attached to " + cl(at) + " and " + L6.vname(other) + " is not, so with " + L6.tex("k = " + L6.vname(w.p3[2])) + " the path " + path(w.p3) + " is an induced " + L6.tex("P_3") + ".";
    }

    function idleCard() {
      if (state.dropped) return;
      caseCard.set("<p>Hover a gold cell. The proof of Claim 6.3.3 has three cases; each one hands you an induced " + L6.tex("P_3") + " using only " + L6.tex("i") + ", " + L6.tex("j") + " and vertices of " + L6.tex("V_1") + ".</p>");
    }

    function draw() {
      cls = L6.classify(g, state.V1);
      if (!cls.ok) {
        d = null; drawMatrix(); drawMini();
        tiles.set("P", "–"); tiles.set("W", "–"); tiles.set("B", "–");
        check.set("<p>No sets to compare.</p>");
        caseCard.set("<p><b style=\"color:" + C.CORAL + "\">Reject.</b> This " + L6.tex("V_1") + " already contains an induced " + L6.tex("P_3") + ", so there is no candidate clustering " + L6.tex("A'") + " and no " + L6.tex("P") + " or " + L6.tex("W") + ".</p>");
        fig.setReadout("This " + L6.tex("V_1") + " = " + L6.vset(state.V1) + " already contains an induced " + L6.tex("P_3") + "; the matrix shows plain " + L6.tex("A") + " with " + L6.tex("V_1") + " first. Resample to continue.");
        return;
      }
      d = L6.diff(g, cls); layout(); drawMatrix();
      tiles.set("P", d.nP); tiles.set("W", d.nW); tiles.set("B", d.nBlind);
      var near = L6.nearest(g);
      check.set("<p>" + L6.tex("|P \\setminus W| = " + d.nBlind) + ", at most the total degree of the unattached vertices, " + L6.tex(String(d.bound)) + ".</p>" +
        "<p>" + L6.tex("|W|/n^2 = " + L6.fmt(d.nW / (n * n), 3)) + ", and " + L6.tex("|P| = " + d.nP + " \\ge " + near.lower) + ", the distance lower bound.</p>");

      if (state.hover) { var w = L6.witness(g, cls, state.hover[0], state.hover[1]); drawMini(w, state.hover[0], state.hover[1]); fig.setReadout(describe(state.hover[0], state.hover[1])); }
      else if (state.dropped) showDrop();
      else { drawMini(); idleCard(); fig.clearReadout(); }
    }

    /* ---------- V2 as t/2 uniformly random pairs ---------- */
    function drop() {
      if (!cls.ok) return;
      var rand = L6.rng(5200 + 13 * state.drops + state.pairs), pairs = [];
      for (var k = 0; k < state.pairs; k++) {
        var i = Math.floor(rand() * n), j = Math.floor(rand() * n);
        pairs.push({ i: i, j: j, hit: i !== j && d.W[i * n + j] === 1 });
      }
      state.dropped = { pairs: pairs }; state.hover = null; draw();
    }
    function showDrop() {
      var hits = state.dropped.pairs.filter(function (p) { return p.hit; }), m = state.dropped.pairs.length;
      var miss = Math.pow(1 - d.nW / (n * n), m);
      if (hits.length) {
        var h = hits[0], w = L6.witness(g, cls, h.i, h.j);
        drawMini(w, h.i, h.j); describe(h.i, h.j);
        fig.setReadout("Of " + m + " random pairs, <b>(" + L6.vname(h.i) + ", " + L6.vname(h.j) + ")</b> landed in " + L6.tex("W") + ": " + L6.tex("G[V_1 \\cup V_2]") + " contains an induced " + L6.tex("P_3") + ", reject. All " + m + " miss with probability " + L6.tex("(1 - |W|/n^2)^{" + m + "} = " + L6.fmt(miss, 2)) + ".");
      } else {
        drawMini();
        caseCard.set("<p><b>No pair in W this time.</b> Each pair misses with probability " + L6.tex("1 - |W|/n^2 = " + L6.fmt(1 - d.nW / (n * n), 3)) + ".</p>");
        fig.setReadout("None of the " + m + " random pairs landed in " + L6.tex("W") + " this time. That happens with probability " + L6.tex("(1 - |W|/n^2)^{" + m + "} = " + L6.fmt(miss, 2)) + "; drop again, or add pairs.");
      }
    }

    /* ---------- pointer ---------- */
    function cellAt(e) {
      var rect = canvas.getBoundingClientRect(), s = geo.W / rect.width;
      var c = Math.floor(((e.clientX - rect.left) * s - geo.left) / geo.pitch), r = Math.floor(((e.clientY - rect.top) * s - geo.top) / geo.pitch);
      return r >= 0 && c >= 0 && r < n && c < n ? [order[r], order[c]] : null;
    }
    function onMove(e) {
      if (!cls.ok) return;
      var h = cellAt(e);
      if ((h && state.hover && h[0] === state.hover[0] && h[1] === state.hover[1]) || (!h && !state.hover)) return;
      state.hover = h; draw();
    }
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerdown", onMove);
    canvas.addEventListener("pointerleave", function () { if (state.hover) { state.hover = null; draw(); } });
    canvas.addEventListener("keydown", function (e) {           // arrow keys walk the cells
      var step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
      if (!step || !cls.ok) return;
      e.preventDefault();
      var r = state.hover ? pos[state.hover[0]] : 0, c = state.hover ? pos[state.hover[1]] : 0;
      r = Math.max(0, Math.min(n - 1, r + step[0])); c = Math.max(0, Math.min(n - 1, c + step[1]));
      state.hover = [order[r], order[c]]; draw();
    });
    canvas.addEventListener("blur", function () { if (state.hover) { state.hover = null; draw(); } });

    L6.store.on("v1", function (V1) { state.V1 = V1.slice(); state.hover = null; state.dropped = null; draw(); });
    if (root.ResizeObserver) new ResizeObserver(function () { if (cls) drawMatrix(); }).observe(wrap);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (cls) drawMatrix(); });

    draw();
    return {
      setState: function (s) {
        if (s.V1) { state.V1 = s.V1.slice(); state.hover = null; state.dropped = null; }
        if (s.pairs) { state.pairs = s.pairs; slider.set(s.pairs); }
        draw();
        if (s.drop) { state.drops = s.drop; drop(); }
        if (s.hover && cls.ok) { state.hover = [s.hover[0] - 1, s.hover[1] - 1]; draw(); }
        if (s.find && cls.ok) {                       // first cell of a given kind: "case1" | "case2" | "case3" | "blind"
          for (var i = 0; i < n && !state.hover; i++) for (var j = 0; j < n && !state.hover; j++) {
            if (!d.P[i * n + j]) continue;
            var w = L6.witness(g, cls, i, j);
            if ((s.find === "blind" && !w) || (w && s.find === "case" + w.kase && cls.type[i] !== "v1" && cls.type[j] !== "v1")) state.hover = [i, j];
          }
          draw();
        }
      }
    };
  });
})(window);
