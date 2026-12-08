/* Figure 5 — Claim 6.3.2, "One More Vertex".
 * Goes after the proof of Claim 6.3.2. A small purpose-built graph: V1 is three cliques, and the
 * reader chooses which of its vertices one extra vertex i is adjacent to. The model classifies i,
 * and every one of the 2^|V1| possible neighbourhoods is tested for an induced P3. */
(function (root) {
  "use strict";
  var L6 = root.L6, C = L6.C;

  var WORDS = ["zero", "one", "two", "three", "four", "five", "six"];
  function word(k) { return k < WORDS.length ? WORDS[k] : String(k); }
  function sup(k) { return String(k).split("").map(function (d) { return "⁰¹²³⁴⁵⁶⁷⁸⁹".charAt(+d); }).join(""); }
  function nb(html) { return '<span style="white-space:nowrap">' + html + "</span>"; }   // keeps punctuation on the same line as its formula

  var CSS = [
    "#fig5 .l6-headtext { flex-basis: 100%; }",
    "#fig5 .l6-label .katex { text-transform: none; letter-spacing: 0; font-size: 1.3em; color: var(--fog); }",
    "#fig5 .f5-row { display: grid; grid-template-columns: 30px 1fr auto; align-items: center; gap: 0 10px; padding: 3px 0; font-size: 13px; color: var(--fog); }",
    "#fig5 .f5-row b { color: var(--ivory); font-weight: 600; }",
    "#fig5 .f5-dots { display: inline-flex; gap: 6px; }",
    "#fig5 .f5-dots i { width: 10px; height: 10px; border-radius: 50%; border: 1.5px solid; opacity: 0.8; }",
    "#fig5 .f5-dots i.is-on { opacity: 1; box-shadow: 0 0 0 2px var(--ivory); }",
    "#fig5 .f5-grid { margin: 2px 0 10px; cursor: pointer; }",
    "#fig5 .f5-grid:focus { outline: none; }"
  ].join("\n");

  L6.register("fig5", function (mount) {
    /* ---------- the small graph: V1 = three cliques, plus one more vertex i ---------- */
    var W = 680, H = 430, PAD = 26;
    var SIZES = [4, 3, 2], CENTRES = [{ x: 132, y: 290 }, { x: 340, y: 296 }, { x: 548, y: 290 }], RADII = [50, 46, 36];
    var IPOS = { x: 340, y: 62 };
    /* Each clique is a regular polygon, turned so that no two of its vertices line up as seen from i
     * (the angle, in degrees, between i's line of sight and the polygon's first vertex). */
    var TURN = { 2: 90, 3: 180, 4: 18.435 };

    var nV = SIZES.reduce(function (a, b) { return a + b; }, 0), I = nV, V1 = L6.range(nV), ALL = L6.range(nV + 1);
    var g = L6.emptyGraph(nV + 1), px = [], cliques = [], cliqueMask = [];
    SIZES.forEach(function (s, k) {
      var c = CENTRES[k], sight = Math.atan2(c.y - IPOS.y, c.x - IPOS.x), pts = [], a, b;
      for (a = 0; a < s; a++) {
        var th = sight + (TURN[s] || 0) * Math.PI / 180 + a * 2 * Math.PI / s;
        pts.push({ x: c.x + RADII[k] * Math.cos(th), y: c.y + RADII[k] * Math.sin(th) });
      }
      function d2(p) { return (p.x - IPOS.x) * (p.x - IPOS.x) + (p.y - IPOS.y) * (p.y - IPOS.y); }
      pts.sort(function (p, q) { return d2(p) - d2(q); });           // nearest to i first
      var members = [], mask = 0;
      pts.forEach(function (p) { var v = px.length; px.push(p); g.group[v] = k; members.push(v); mask |= 1 << v; });
      for (a = 0; a < s; a++) for (b = a + 1; b < s; b++) L6.setEdge(g, members[a], members[b], 1);
      cliques.push(members); cliqueMask.push(mask);
    });
    px.push(IPOS); g.group[I] = -1;
    g.pos = px.map(function (p) { return { x: (p.x - PAD) / (W - 2 * PAD), y: (p.y - PAD) / (H - 2 * PAD) }; });

    /* A scratch copy on which i's edges are set; g itself keeps only the cliques. */
    var t = L6.emptyGraph(nV + 1);
    t.adj.set(g.adj);
    function setNeighbourhood(mask) { for (var v = 0; v < nV; v++) L6.setEdge(t, I, v, (mask >> v) & 1); }

    /* Distance from point p to the segment ab. */
    function segDist(p, a, b) {
      var dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy || 1;
      var s = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
      return Math.sqrt(Math.pow(p.x - a.x - s * dx, 2) + Math.pow(p.y - a.y - s * dy, 2));
    }

    /* The model's classify() decides the type and gives a witness. Among all witnesses of the same form
     * (j – i – k across two cliques, as in the notes, else i – j – k inside one clique) this picks the one
     * that draws most clearly: its three lines stay away from the other vertices, and the dashed one is short.
     * Expects i's edges to be set on the scratch graph already. */
    function pickWitness(mask, modelWitness) {
      var nbs = L6.neighbors(t, I, V1), cands = [];
      if (modelWitness[1] === I) {
        nbs.forEach(function (j) { nbs.forEach(function (k) { if (j < k && g.group[j] !== g.group[k]) cands.push([j, I, k]); }); });
      } else {
        nbs.forEach(function (j) { cliques[g.group[j]].forEach(function (k) { if (!((mask >> k) & 1)) cands.push([I, j, k]); }); });
      }
      var best = modelWitness, bestClear = -1, bestLen = Infinity;
      cands.forEach(function (w) {
        if (!(L6.has(t, w[0], w[1]) && L6.has(t, w[1], w[2]) && !L6.has(t, w[0], w[2]))) return;      // must be an induced P3
        var clear = Infinity;
        [[w[0], w[1]], [w[1], w[2]], [w[0], w[2]]].forEach(function (sg) {
          ALL.forEach(function (u) { if (u !== sg[0] && u !== sg[1]) clear = Math.min(clear, segDist(px[u], px[sg[0]], px[sg[1]])); });
        });
        clear = Math.min(clear, 30);
        var len = segDist(px[w[0]], px[w[2]], px[w[2]]);
        if (clear > bestClear + 0.5 || (Math.abs(clear - bestClear) <= 0.5 && len < bestLen)) { best = w; bestClear = clear; bestLen = len; }
      });
      return best;
    }

    function analyse(mask) {
      setNeighbourhood(mask);
      var cls = L6.classify(t, V1), type = cls.type[I];
      return {
        mask: mask, type: type, w: type === "bad" ? pickWitness(mask, cls.witness[I]) : null,
        clique: type === "att" ? g.group[cls.clusters[cls.attach[I]][0]] : -1,
        nbs: L6.neighbors(t, I, V1),
        per: cliques.map(function (cl) { return cl.filter(function (v) { return (mask >> v) & 1; }).length; })
      };
    }

    /* Every possible neighbourhood, tested: kind = -2 if V1 ∪ {i} gets an induced P3, -1 if i stays unattached, else its clique. */
    var TOTAL = 1 << nV, COLS = 32, ROWS = Math.ceil(TOTAL / COLS), kind = new Int8Array(TOTAL), nFree = 0;
    (function () {
      for (var m = 0; m < TOTAL; m++) {
        setNeighbourhood(m);
        if (L6.findP3(t, ALL)) { kind[m] = -2; continue; }
        nFree++;
        kind[m] = analyse(m).clique;
      }
    })();

    var PRESETS = { none: 0, one: cliqueMask[0], two: cliqueMask[0] | cliqueMask[1], part: (1 << cliques[0][0]) | (1 << cliques[0][2]) };
    function presetOf(mask) { for (var k in PRESETS) if (PRESETS[k] === mask) return k; return null; }

    var state = { mask: PRESETS.two, hoverV: null, hoverCell: null };

    var ti = L6.tex("i"), tV1 = L6.tex("V_1"), tP3 = L6.tex("P_3");
    function tC(k) { return L6.tex("C_{" + (k + 1) + "}"); }

    var fig = L6.figure(mount, {
      num: 5, ref: "Claim 6.3.2, One More Vertex", side: true,
      title: "One more vertex has only " + L6.tex("r+1") + " safe neighbourhoods",
      sub: tV1 + " is " + word(cliques.length) + " cliques " + L6.tex(cliques.map(function (c, k) { return "C_{" + (k + 1) + "}"; }).join(",\\,")) + " with no induced " + nb(tP3 + ".") + " Click its vertices to choose which ones the extra vertex " + ti + " is adjacent to.",
      hint: "Click a vertex of V₁ to add or remove its edge to i",
      caption: "A " + tV1 + " with no induced " + tP3 + " is a disjoint union of cliques " + nb(L6.tex("C_1,\\dots,C_r") + ",") + " and it stays that way after one more vertex " + ti + " only if " + ti + " sees nothing in " + tV1 + " or exactly one whole clique. " +
        "The notes’ proof treats neighbours in two different cliques, which gives the induced " + tP3 + " " + nb(L6.tex("j") + " – " + L6.tex("i") + " – " + L6.tex("k") + ";") + " the figure also shows the other way to fail, seeing only part of a clique, where the induced " + tP3 + " is centred on the neighbour instead: " +
        nb(L6.tex("i") + " – " + L6.tex("j") + " – " + L6.tex("k") + ".") + " The grid is the takeaway: of the " + TOTAL + " possible neighbourhoods of " + nb(ti + ",") + " only " + nFree + " avoid an induced " + nb(tP3 + ".")
    });
    fig.root.appendChild(L6.h("style", { text: CSS }));

    /* controls */
    var seg = L6.segmented(fig.controls, [
      { value: "none", label: "Unattached" }, { value: "one", label: "One whole clique" }, { value: "two", label: "Two cliques" }, { value: "part", label: "Part of a clique" }
    ], presetOf(state.mask), function (v) { state.mask = PRESETS[v]; state.hoverV = null; state.hoverCell = null; update(); }, "Neighbourhood of i");

    /* stage */
    var view = L6.graphView(fig.main, g, { w: W, h: H, pad: PAD, nodeR: 6.4, hitR: 18, focusable: true, aria: "Three cliques C1, C2, C3 and one more vertex i above them" });

    (function drawStatic() {
      var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      V1.forEach(function (v) { x0 = Math.min(x0, px[v].x); x1 = Math.max(x1, px[v].x); y0 = Math.min(y0, px[v].y); y1 = Math.max(y1, px[v].y); });
      // a thin guide around V1, with its name
      L6.svg("rect", { x: x0 - 46, y: y0 - 44, width: x1 - x0 + 92, height: y1 - y0 + 44 + 70, rx: 20, fill: "none", stroke: C.LINE_HI, "stroke-width": 1, "stroke-dasharray": "3 6" }, view.layers.hull);
      L6.mlabel(view.layers.names, x1 + 46 - 22, y0 - 44 + 27, "V", "1", { color: C.FOG, size: 18 });
      cliques.forEach(function (cl, k) {
        view.hull(cl, L6.clusterColor(k), { pad: 24, opacity: 0.15 });
        L6.mlabel(view.layers.names, CENTRES[k].x, y1 + 50, "C", String(k + 1), { color: L6.clusterColor(k), size: 20 });
      });
      view.setEdges(function (a, b) { return L6.has(g, a, b) ? { color: L6.clusterColor(g.group[a]), opacity: 0.5, width: 1.3 } : null; });
    })();

    /* side */
    var hood = L6.card(fig.side, L6.tex("N_G(i) \\cap V_1"), true);
    var verdict = L6.card(fig.side, "Verdict", false);
    var gridCard = L6.card(fig.side, "All 2" + sup(nV) + " = " + TOTAL + " neighbourhoods", true);

    /* the grid of all neighbourhoods: built once, only the rings move */
    var CELL = 10, gridSvg = L6.svg("svg", { viewBox: "-3 -3 " + (COLS * CELL + 6) + " " + (ROWS * CELL + 6), class: "f5-grid", tabindex: 0, role: "group",
      "aria-label": "All " + TOTAL + " possible neighbourhoods of i, one cell each; arrow keys move the selection" });
    (function () {
      for (var m = 0; m < TOTAL; m++) {
        var x = (m % COLS) * CELL, y = Math.floor(m / COLS) * CELL, free = kind[m] > -2, col = kind[m] === -2 ? C.CORAL : L6.clusterColor(kind[m]);
        if (free) L6.svg("rect", { x: x - 2.6, y: y - 2.6, width: CELL + 5.2, height: CELL + 5.2, rx: 3.8, fill: col, "fill-opacity": 0.32 }, gridSvg);
        L6.svg("rect", { x: x + 0.9, y: y + 0.9, width: CELL - 1.8, height: CELL - 1.8, rx: 1.6, fill: col, "fill-opacity": free ? 1 : 0.3 }, gridSvg);
      }
    })();
    var hoverRing = L6.svg("rect", { width: CELL + 2.4, height: CELL + 2.4, rx: 2.8, fill: "none", stroke: C.FOG, "stroke-width": 1.2, visibility: "hidden" }, gridSvg);
    var curRing = L6.svg("rect", { width: CELL + 2.4, height: CELL + 2.4, rx: 2.8, fill: "none", stroke: C.IVORY, "stroke-width": 1.7 }, gridSvg);
    var gridHit = L6.svg("rect", { x: 0, y: 0, width: COLS * CELL, height: ROWS * CELL, fill: "transparent" }, gridSvg);
    var gridNote = L6.h("p");
    gridCard.body.appendChild(gridSvg); gridCard.body.appendChild(gridNote);
    gridNote.innerHTML = "<b>" + nFree + "</b> of " + TOTAL + " avoid an induced " + tP3 + (nFree === cliques.length + 1 ? ": the empty one and one per clique, " + nb(L6.tex("r+1 = " + nFree) + ".") : ".") + " The ringed cell is the current one.";

    function placeRing(ring, m) {
      if (m === null) { ring.setAttribute("visibility", "hidden"); return; }
      ring.setAttribute("visibility", "visible");
      ring.setAttribute("x", (m % COLS) * CELL - 1.2); ring.setAttribute("y", Math.floor(m / COLS) * CELL - 1.2);
    }
    function cellAt(e) {
      var r = gridHit.getBoundingClientRect();
      var cx = Math.min(COLS - 1, Math.max(0, Math.floor((e.clientX - r.left) / r.width * COLS)));
      var cy = Math.min(ROWS - 1, Math.max(0, Math.floor((e.clientY - r.top) / r.height * ROWS)));
      return Math.min(TOTAL - 1, cy * COLS + cx);
    }
    gridHit.addEventListener("pointermove", function (e) { var m = cellAt(e); if (m !== state.hoverCell) { state.hoverCell = m; update(); } });
    gridHit.addEventListener("pointerleave", function () { state.hoverCell = null; update(); });
    gridHit.addEventListener("click", function (e) { state.mask = cellAt(e); state.hoverCell = null; update(); });
    gridSvg.addEventListener("keydown", function (e) {
      var step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLS, ArrowDown: COLS }[e.key];
      if (!step) return;
      e.preventDefault();
      var m = state.mask + step;
      if (m >= 0 && m < TOTAL) { state.mask = m; state.hoverCell = null; update(); }
    });

    /* ---------- words ---------- */

    function typeColor(a) { return a.type === "bad" ? C.CORAL : a.type === "att" ? L6.clusterColor(a.clique) : C.FOG; }
    function typeName(a) { return a.type === "bad" ? "type (i), bad" : a.type === "att" ? "type (ii), attached to " + tC(a.clique) : "type (iii), unattached"; }
    function touched(a) { return a.per.filter(function (c) { return c > 0; }).length; }
    function perClique(a) {
      var parts = a.per.map(function (c, k) { return c === 0 ? "none of " + tC(k) : c === cliques[k].length ? "all of " + tC(k) : c + " of " + cliques[k].length + " in " + tC(k); });
      return parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1];
    }

    function sentence(a) {
      var who = "<b>Vertex " + ti + "</b>";
      if (a.type === "free") return who + " has no neighbour in " + nb(tV1 + ":") + " type (iii), unattached. The notes write this as " + nb(L6.tex("N_G(i) \\cap V_1 = \\{i\\}") + ",") + " counting " + ti + " as its own neighbour.";
      if (a.type === "att") return who + " is adjacent to all of " + tC(a.clique) + " and to nothing else in " + nb(tV1 + ",") + " so " + L6.tex("C_{" + (a.clique + 1) + "} \\cup \\{i\\}") + " is a clique and no induced " + tP3 + " appears: type (ii), attached to " + nb(tC(a.clique) + ".");
      var w = a.w, tj = L6.tex("j"), tk = L6.tex("k");
      if (w[1] === I) return who + " is bad, type (i): it is adjacent to " + tj + " ∈ " + tC(g.group[w[0]]) + " and to " + tk + " ∈ " + nb(tC(g.group[w[2]]) + ",") + " which are not adjacent, so " + tj + " – " + ti + " – " + tk + " is an induced " + nb(tP3 + ".");
      return who + " is bad, type (i): it sees " + tj + " but not " + nb(tk + ",") + " both in " + nb(tC(g.group[w[1]]) + ",") + " so " + ti + " – " + tj + " – " + tk + " is an induced " + tP3 + " centred on " + nb(tj + ".");
    }

    function why(a) {
      if (a.type === "free") return "It sees nothing in " + nb(tV1 + ",") + " so no induced " + tP3 + " passes through it. In " + L6.tex("A'") + " it is a singleton.";
      if (a.type === "att") return "It sees all of " + tC(a.clique) + " and nothing else, so " + L6.tex("C_{" + (a.clique + 1) + "} \\cup \\{i\\}") + " is still a clique. In " + L6.tex("A'") + " it joins " + nb(tC(a.clique) + ".");
      if (a.w[1] === I) return "Its neighbours lie in " + word(touched(a)) + " different cliques, and vertices of different cliques are never adjacent.";
      return "It sees only part of " + nb(tC(g.group[a.w[1]]) + ":") + " a neighbour and a non-neighbour there are adjacent to each other.";
    }

    /* ---------- drawing ---------- */

    /* A letter next to vertex v, on the side facing away from the given other vertices. */
    function letter(v, color, text, away) {
      var p = px[v], sx = 0, sy = 0, r = v === I ? 8.6 : 7.6;
      away.forEach(function (u) { var dx = px[u].x - p.x, dy = px[u].y - p.y, len = Math.sqrt(dx * dx + dy * dy) || 1; sx -= dx / len; sy -= dy / len; });
      var len = Math.sqrt(sx * sx + sy * sy);
      if (len < 0.2) { sx = 0; sy = -1; len = 1; }
      view.mark(v, color, text, { math: true, size: 20, r: r, dx: sx / len * (r + 15), dy: sy / len * (r + 15) + 1 });
    }

    function render(a) {
      var col = typeColor(a), mask = a.mask;
      view.clearOver();
      view.setNodes(function (v) {
        if (v === I) return { color: C.IVORY, r: 8.6, ring: a.type === "att" ? col : null };
        return { color: L6.clusterColor(g.group[v]), r: 6.4, ring: (mask >> v) & 1 ? C.IVORY : null };
      });

      if (a.type === "bad") {
        var w = a.w;
        a.nbs.forEach(function (v) { if (w.indexOf(v) < 0 || (w[1] !== I && v !== w[1])) view.line(I, v, C.CORAL, { width: 1.2, halo: 0.01, opacity: 0.55 }); });
        view.line(w[0], w[1], C.EMBER, { width: 2.8 });
        view.line(w[1], w[2], C.EMBER, { width: 2.8 });
        view.line(w[0], w[2], C.EMBER, { width: 1.8, dash: "5 6", opacity: 0.9 });
        var names = w[1] === I ? ["j", "i", "k"] : ["i", "j", "k"];
        w.forEach(function (v, k) { letter(v, C.EMBER, names[k], w.filter(function (u) { return u !== v; })); });
      } else {
        a.nbs.forEach(function (v) { view.line(I, v, col, { width: 2.2 }); });
        view.mark(I, C.IVORY, "i", { math: true, size: 20, r: 8.6, dx: 0, dy: -23 });
      }

      /* side */
      hood.set(cliques.map(function (cl, k) {
        var c = L6.clusterColor(k), cnt = a.per[k];
        return '<div class="f5-row"><span>' + tC(k) + '</span><span class="f5-dots">' + cl.map(function (v) {
          var on = (mask >> v) & 1;
          return '<i' + (on ? ' class="is-on"' : "") + ' style="border-color:' + c + (on ? ";background:" + c : "") + '"></i>';
        }).join("") + "</span><span>" + (cnt === 0 ? "none" : cnt === cl.length ? "<b>all " + cnt + "</b>" : "<b>" + cnt + "</b> of " + cl.length) + "</span></div>";
      }).join(""));
      var name = typeName(a);
      verdict.set('<p><b style="color:' + col + '">' + name.charAt(0).toUpperCase() + name.slice(1) + ".</b> " + why(a) + "</p>");
    }

    function update() {
      var shown = state.hoverCell !== null ? state.hoverCell : state.mask, a = analyse(shown);
      render(a);
      placeRing(curRing, state.mask); placeRing(hoverRing, state.hoverCell !== null && state.hoverCell !== state.mask ? state.hoverCell : null);
      seg.set(presetOf(state.mask));

      if (state.hoverCell !== null) {
        fig.setReadout("<b>This cell</b> is the neighbourhood with " + perClique(a) + ": " + typeName(a) + ". " + (state.hoverCell === state.mask ? "It is the one selected now." : "Click to select it."));
      } else if (state.hoverV !== null) showVertex(state.hoverV, a);
      else fig.setReadout(sentence(a));
    }

    function showVertex(v, a) {
      if (v === I) {
        fig.setReadout("<b>Vertex " + ti + "</b> is the one extra vertex, now " + typeName(a) + ". Click a vertex of " + tV1 + " to add or remove its edge to " + nb(ti + "."));
        return;
      }
      var on = (state.mask >> v) & 1, next = analyse(state.mask ^ (1 << v)), p = px[v];
      view.line(I, v, C.IVORY, on ? { width: 2.4 } : { width: 1.6, dash: "3 6", opacity: 0.9 });
      L6.svg("circle", { cx: p.x, cy: p.y, r: 15.5, fill: "none", stroke: C.IVORY, "stroke-width": 1.2, "stroke-dasharray": "2 4", "pointer-events": "none" }, view.layers.marks);
      fig.setReadout("<b>This vertex of " + tC(g.group[v]) + "</b> is " + (on ? "" : "not ") + "adjacent to " + nb(ti + ".") + " Click to " + (on ? "remove" : "add") + " the edge: " + ti + " would " +
        (next.type === a.type && next.clique === a.clique ? "still be " : "become ") + typeName(next) + ".");
    }

    view.onHover(function (v) { state.hoverV = v; update(); });
    view.onClick(function (v) {
      if (v === I) return;
      state.mask ^= 1 << v;
      state.hoverV = null;               // let the verdict speak; the next pointer move brings the hover back
      update();
    });

    update();
    return {
      setState: function (s) {
        if (s.preset && PRESETS[s.preset] !== undefined) state.mask = PRESETS[s.preset];
        if (s.mask !== undefined && s.mask !== null) state.mask = Math.max(0, Math.min(TOTAL - 1, s.mask | 0));
        state.hoverCell = s.hoverCell !== undefined && s.hoverCell !== null ? Math.max(0, Math.min(TOTAL - 1, s.hoverCell | 0)) : null;
        state.hoverV = s.hover !== undefined && s.hover !== null ? s.hover - 1 : null;
        update();
      }
    };
  });
})(window);
