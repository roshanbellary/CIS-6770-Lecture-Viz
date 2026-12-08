/* Figure 2 — the Pivot algorithm, one step at a time.
 * Goes at the end of §6.2. The same picture of the running example as Figure 6; the reader
 * chooses the pivots (or lets a seeded order choose) on the clean graph or the noisy one. */
(function (root) {
  "use strict";
  var L6 = root.L6, C = L6.C;

  var WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  function word(k) { return k < WORDS.length ? WORDS[k] : String(k); }
  function pl(k, one, many) { return k === 1 ? one : many; }
  function nb(html) { return '<span style="white-space:nowrap">' + html + "</span>"; }   // keeps punctuation on the same line as its formula

  var CSS = [
    "#fig2 .l6-headtext { flex-basis: 100%; }",          // five controls: give them their own row, as in Figure 6
    "#fig2 .f2-list { max-height: 232px; overflow-y: auto; }",
    "#fig2 .f2-row { display: grid; grid-template-columns: 14px 1fr 1fr 1fr; align-items: center; gap: 0 8px; padding: 3px 0; font-size: 13px; color: var(--fog); font-variant-numeric: tabular-nums; }",
    "#fig2 .f2-row.is-head { font-family: var(--mono); font-size: 10.5px; letter-spacing: 0.11em; text-transform: uppercase; color: var(--muted); padding-top: 0; }",
    "#fig2 .f2-row.is-last { color: var(--ivory); }",
    "#fig2 .f2-row b { color: var(--ivory); font-weight: 600; }",
    "#fig2 .f2-sw { width: 9px; height: 9px; border-radius: 50%; display: inline-block; }",
    "#fig2 .f2-single { display: grid; grid-template-columns: 14px 1fr; gap: 0 8px; align-items: baseline; margin-top: 5px; padding-top: 7px; border-top: 1px solid var(--line); font-size: 12.5px; color: var(--muted); }",
    "#fig2 .f2-single:first-child { margin-top: 0; padding-top: 0; border-top: 0; }",
    "#fig2 .f2-single span { color: var(--fog); }"
  ].join("\n");

  L6.register("fig2", function (mount) {
    var graphs = { clean: L6.Gclean, noisy: L6.G }, n = L6.G.n;
    function orderFor(seed) { return L6.shuffled(L6.range(n), L6.rng(seed)); }

    /* The still picture: the first seed whose first two pivots land in the two largest cliques of the clean graph. */
    var DEFAULT_STEPS = 2;
    var defaultSeed = (function () {
      var sizes = L6.components(L6.Gclean, L6.range(n)).map(function (c) { return c.length; }).sort(function (a, b) { return b - a; });
      for (var s = 1; s <= 400; s++) {
        var st = L6.pivot(L6.Gclean, orderFor(s)).steps;
        if (st.length >= 2 && st[0].cluster.length === sizes[0] && st[1].cluster.length === sizes[1]) return s;
      }
      return 1;
    })();

    var state = { graph: "clean", seed: defaultSeed, order: orderFor(defaultSeed), chosen: [], hover: null, said: null };
    var run = null;

    var fig = L6.figure(mount, {
      num: 2, ref: "§6.2, the Pivot algorithm", side: true,
      title: "The Pivot algorithm peels off one cluster at a time",
      sub: "A pivot " + L6.tex("\\boldsymbol{v}") + " is drawn from the left-over vertices " + nb(L6.tex("\\mathbf{V}") + ";") + " it and its neighbours still in " + L6.tex("\\mathbf{V}") + " become a cluster and leave " + nb(L6.tex("\\mathbf{V}") + "."),
      hint: "Press Next pivot, or click any unclustered vertex to pivot on it",
      caption: "Each step is the two bullet points of the algorithm: a pivot " + L6.tex("\\boldsymbol{v}") + " is taken from the left-over set " + L6.tex("\\mathbf{V}") + " (the pale vertices), then " + nb(L6.tex("N_G(\\boldsymbol{v}) \\cap \\mathbf{V}") + ",") +
        " together with " + nb(L6.tex("\\boldsymbol{v}") + ",") + " is coloured as one cluster and removed from " + nb(L6.tex("\\mathbf{V}") + ".") + " On the equivalence relation every pivot order gives the same partition, because a pivot’s neighbours are exactly its clique. " +
        "On the noisy judge the result depends on the order: run to the end, then press <em>New order</em> and run again to watch the clustering, and the number of pairs on which it disagrees with " + nb(L6.tex("G") + ",") + " change."
    });
    fig.root.appendChild(L6.h("style", { text: CSS }));

    /* controls */
    var seg = L6.segmented(fig.controls, [
      { value: "clean", label: "Equivalence relation" }, { value: "noisy", label: "Noisy judge" }
    ], state.graph, function (v) { setGraph(v); draw(); }, "Which graph");
    var btnNext = L6.button(fig.controls, "Next pivot", function () { step(); draw(); });
    var btnEnd = L6.button(fig.controls, "Run to end", function () { runToEnd(); draw(); });
    L6.button(fig.controls, "New order", function () { newOrder(); draw(); });
    L6.button(fig.controls, "Reset", function () { reset(); draw(); }, true);

    /* stage: one view serves both graphs, because they share their vertex positions */
    var view = L6.graphView(fig.main, graphs.noisy, { w: 680, h: 470, aria: "The running example graph, with the clusters the Pivot algorithm has made so far", focusable: true });

    /* side */
    var tiles = L6.stats(fig.side, [{ key: "steps", label: "steps" }, { key: "big", label: "clusters" }, { key: "left", label: "left in V" }]);
    var list = L6.card(fig.side, "Clusters so far", true);
    var result = L6.card(fig.side, "V is empty", false);
    var legendBox = L6.h("div"); fig.side.appendChild(legendBox);

    function G() { return graphs[state.graph]; }

    /* Replays the chosen pivots on the current graph; a pivot that has already been clustered is dropped. */
    function compute() {
      var g = G(), isLeft = new Uint8Array(n), cid = new Int16Array(n), steps = [], kept = [], big = 0, left = n, i;
      for (i = 0; i < n; i++) { isLeft[i] = 1; cid[i] = -1; }
      state.chosen.forEach(function (v) {
        if (!isLeft[v]) return;
        var cluster = [v];
        for (var u = 0; u < n; u++) if (isLeft[u] && L6.has(g, v, u)) cluster.push(u);
        cluster.forEach(function (u) { isLeft[u] = 0; cid[u] = steps.length; });
        left -= cluster.length;
        steps.push({ pivot: v, cluster: cluster, color: cluster.length >= 2 ? big++ : -1, left: left });
        kept.push(v);
      });
      state.chosen = kept;
      run = { steps: steps, cid: cid, isLeft: isLeft, left: left, big: big, done: left === 0, cost: null, cut: 0, joined: 0 };
      if (run.done) {
        run.cost = L6.clusteringCost(g, cid);
        for (i = 0; i < n; i++) for (var j = 0; j < n; j++) {
          if (i === j) continue;
          var a = L6.has(g, i, j), same = cid[i] === cid[j];
          if (a && !same) run.cut++; else if (!a && same) run.joined++;
        }
      }
    }

    function nextAuto() {
      for (var o = 0; o < state.order.length; o++) if (run.isLeft[state.order[o]]) return state.order[o];
      return null;
    }
    function pivotOn(v) {
      if (v === null || !run.isLeft[v]) return false;
      state.chosen.push(v); compute();
      state.said = stepSentence(run.steps.length - 1);
      return true;
    }
    function step() { return pivotOn(nextAuto()); }
    function runToEnd() {
      while (step()) { /* until V is empty */ }
      var single = run.steps.length - run.big;
      state.said = "Ran until " + L6.tex("\\mathbf{V}") + " was empty: <b>" + run.steps.length + " " + pl(run.steps.length, "step", "steps") + "</b>, giving " + run.big + " " + pl(run.big, "cluster", "clusters") +
        " with at least two vertices and " + single + " " + pl(single, "singleton", "singletons") + ".";
    }
    function reset() { state.chosen = []; state.said = null; state.hover = null; compute(); }
    function newOrder() { state.seed++; state.order = orderFor(state.seed); reset(); }
    function setGraph(v) {
      state.graph = v; seg.set(v); state.hover = null; compute();
      state.said = run.steps.length ? stepSentence(run.steps.length - 1) : null;
    }

    function stepColor(k) { var s = run.steps[k]; return s.color >= 0 ? L6.clusterColor(s.color) : C.MUTED; }

    function stepSentence(k) {
      var s = run.steps[k], m = s.cluster.length - 1, d = L6.deg(G(), s.pivot);
      var out = "Step " + (k + 1) + ": pivot <b>" + L6.tex("\\boldsymbol{v}") + " = " + L6.vname(s.pivot) + "</b>. ";
      if (m > 0) out += "With its " + m + " unclustered " + pl(m, "neighbour", "neighbours") + " it makes a cluster of " + (m + 1);
      else if (d === 0) out += "It has no neighbours, so it is a cluster on its own";
      else out += (d === 1 ? "Its only neighbour is" : "All " + d + " of its neighbours are") + " already clustered, so it is a cluster on its own";
      if (s.left > 0) out += "; " + s.left + " " + pl(s.left, "vertex is", "vertices are") + " left.";
      else out += "; no vertices are left, so the algorithm stops.";
      return out;
    }

    /* ---------- drawing ---------- */

    function draw() {
      if (!run) compute();
      var g = G(), last = run.steps.length - 1, showDis = run.done && run.cost > 0;

      view.clearHulls();
      run.steps.forEach(function (s, k) { if (s.color >= 0) view.hull(s.cluster, stepColor(k), { pad: 14, opacity: 0.14 }); });

      view.setEdges(function (i, j) {
        var a = L6.has(g, i, j), ci = run.cid[i], cj = run.cid[j];
        if (ci >= 0 && ci === cj) {
          if (a) return { color: stepColor(ci), opacity: 0.34, width: 1.1 };
          return showDis ? { color: C.CORAL, opacity: 0.85, width: 1.15, dash: "2.5 4.5" } : null;
        }
        if (!a) return null;
        if (ci < 0 && cj < 0) return { opacity: 0.2 };
        return showDis ? { color: C.CORAL, opacity: 0.55, width: 1 } : { opacity: 0.07 };
      });

      view.setNodes(function (i) {
        var k = run.cid[i];
        if (k < 0) return { color: C.FOG, r: 4.4 };
        var s = run.steps[k], isPivot = s.pivot === i;
        if (s.color < 0) return { color: C.MUTED, r: 3.7, flat: true, core: false, ring: k === last ? C.IVORY : null };
        return { color: stepColor(k), r: isPivot ? 5.6 : 4.5, ring: isPivot && k === last ? C.IVORY : null };
      });

      drawSide(last, showDis);
      btnNext.disabled = run.done; btnEnd.disabled = run.done;
      drawOver();
    }

    /* A label next to vertex i, pushed away from the centre of the given vertices. */
    function labelAwayFrom(i, verts, color, text, math) {
      var p = view.pt(i), cx = 0, cy = 0;
      verts.forEach(function (v) { cx += view.pt(v).x; cy += view.pt(v).y; });
      var dx = p.x - cx / verts.length, dy = p.y - cy / verts.length, len = Math.sqrt(dx * dx + dy * dy);
      if (len < 5) { dx = 0; dy = -1; len = 1; }
      view.mark(i, color, text, { math: math, size: math ? 18 : 13, r: 6.4, dx: dx / len * 20, dy: dy / len * 20 });
    }

    function drawOver() {
      view.clearOver();
      if (state.hover !== null) { showVertex(state.hover); return; }
      var last = run.steps.length - 1;
      if (last >= 0) {
        var s = run.steps[last], col = stepColor(last);
        s.cluster.forEach(function (u) { if (u !== s.pivot) view.line(s.pivot, u, col, { width: 1.8 }); });
        labelAwayFrom(s.pivot, s.cluster.length > 1 ? s.cluster : L6.range(n), s.color >= 0 ? col : C.FOG, "v", true);
      }
      if (state.said) fig.setReadout(state.said); else fig.clearReadout();
    }

    function showVertex(i) {
      var g = G(), k = run.cid[i], name = "<b>Vertex " + L6.vname(i) + "</b>";
      if (k < 0) {
        var nb = L6.neighbors(g, i).filter(function (u) { return run.isLeft[u]; });
        nb.forEach(function (u) { view.line(i, u, C.IVORY, { width: 1.3, opacity: 0.9, haloOpacity: 0.12 }); });
        view.mark(i, C.IVORY, L6.vname(i));
        fig.setReadout(name + " is still unclustered: click to pivot on it. " + (nb.length
          ? "With its " + nb.length + " unclustered " + pl(nb.length, "neighbour", "neighbours") + " it would make a cluster of " + (nb.length + 1) + "."
          : "It has no unclustered neighbour, so it would be a cluster on its own."));
        return;
      }
      var s = run.steps[k], col = stepColor(k), size = s.cluster.length;
      s.cluster.forEach(function (u) { if (u !== s.pivot) view.line(s.pivot, u, col, { width: u === i ? 2.2 : 1.2, opacity: u === i ? 1 : 0.7, haloOpacity: u === i ? 0.2 : 0.08 }); });
      if (i !== s.pivot) labelAwayFrom(s.pivot, s.cluster, col, "v", true);
      view.mark(i, s.color >= 0 ? col : C.FOG, L6.vname(i));
      if (i !== s.pivot) fig.setReadout(name + " joined the cluster of pivot " + L6.vname(s.pivot) + " at step " + (k + 1) + ", because the two are adjacent in " + L6.tex("G") + "; that cluster has " + size + " vertices.");
      else if (size > 1) fig.setReadout(name + " was the pivot of step " + (k + 1) + ": with its " + (size - 1) + " then-unclustered " + pl(size - 1, "neighbour", "neighbours") + " it forms a cluster of " + size + ".");
      else {
        var d = L6.deg(g, i);
        fig.setReadout(name + " was the pivot of step " + (k + 1) + ". " + (d === 0 ? "It has no neighbours" : d === 1 ? "Its only neighbour was already clustered" : "All " + d + " of its neighbours were already clustered") + ", so it is a cluster on its own.");
      }
    }

    function drawSide(last, showDis) {
      var g = G(), single = run.steps.filter(function (s) { return s.color < 0; });
      tiles.set("steps", run.steps.length + "<small>taken</small>");
      tiles.set("big", run.big + "<small>size ≥ 2</small>");
      tiles.set("left", run.left + "<small>of " + n + "</small>");

      var rows = "";
      if (run.big > 0) {
        rows += '<div class="f2-row is-head"><span></span><span>step</span><span>pivot</span><span>size</span></div>';
        run.steps.forEach(function (s, k) {
          if (s.color < 0) return;
          rows += '<div class="f2-row' + (k === last ? " is-last" : "") + '"><i class="f2-sw" style="background:' + stepColor(k) + '"></i><span>' + (k + 1) + "</span><span>" + L6.vname(s.pivot) + "</span><span><b>" + s.cluster.length + "</b></span></div>";
        });
      }
      if (single.length) rows += '<div class="f2-single"><i class="f2-sw" style="background:' + C.MUTED + '"></i><span>' + single.length + " " + pl(single.length, "singleton", "singletons") + ": " +
        single.map(function (s) { return L6.vname(s.pivot); }).join(", ") + "</span></div>";
      if (!run.steps.length) rows = "<p>None yet: " + L6.tex("\\mathbf{V}") + " is all " + n + " vertices.</p>";
      list.set('<div class="f2-list">' + rows + "</div>");

      result.el.style.display = run.done ? "" : "none";
      if (run.done) {
        if (run.cost === 0) {
          result.set("<p><b>Recovered the " + word(run.big) + " " + pl(run.big, "clique", "cliques") + " exactly.</b> The clustering disagrees with " + L6.tex("G") + " on " + run.cost + " ordered pairs" +
            (single.length ? "; the other " + single.length + " " + pl(single.length, "vertex has", "vertices have") + " no edges and " + pl(single.length, "stays a singleton", "stay singletons") : "") + ".</p>");
        } else {
          var best = L6.nearest(g).upper;
          result.set("<p>This clustering disagrees with " + L6.tex("G") + " on <b style=\"color:" + C.CORAL + "\">" + run.cost + "</b> ordered pairs: " + run.cut + " where it cuts an edge, " + run.joined + " where it joins a non-edge.</p>" +
            "<p>The best clustering the model found disagrees on <b>" + best + "</b>.</p>");
        }
      }

      L6.clear(legendBox);
      var items = [{ color: C.IVORY, ring: true, label: "latest pivot " + L6.tex("\\boldsymbol{v}") }];
      if (!run.done) items.push({ color: C.FOG, label: "unclustered, still in " + L6.tex("\\mathbf{V}") });
      items.push({ color: C.MUTED, label: "singleton cluster" });
      if (showDis) items.push({ color: C.CORAL, square: true, label: "edge of " + L6.tex("G") + " that is cut" }, { color: C.CORAL, square: true, opacity: 0.55, label: "dashed: same cluster, not an edge" });
      L6.legend(legendBox, items);
    }

    view.onHover(function (i) { state.hover = i; drawOver(); });
    view.onClick(function (i) {
      if (!run.isLeft[i]) return;
      state.hover = null;                 // let the step speak; the next pointer move brings the hover back
      pivotOn(i); draw();
    });

    compute();
    for (var k0 = 0; k0 < DEFAULT_STEPS; k0++) step();
    state.said = null;                    // nothing has been said yet: the default view shows the hint
    draw();

    return {
      setState: function (s) {
        if (s.graph && graphs[s.graph]) setGraph(s.graph);
        if (s.seed !== undefined && s.seed !== null) { state.seed = s.seed; state.order = orderFor(s.seed); reset(); }
        if (s.pivots || s.steps !== undefined) {
          reset();
          (s.pivots || []).forEach(function (v) { pivotOn(v - 1); });
          for (var k = 0; k < (s.steps || 0); k++) step();
        }
        if (s.end) runToEnd();
        state.hover = s.hover !== undefined && s.hover !== null ? s.hover - 1 : null;
        draw();
      }
    };
  });
})(window);
