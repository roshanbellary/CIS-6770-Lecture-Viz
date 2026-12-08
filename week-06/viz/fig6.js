/* Figure 6 — the three types of vertices, and the candidate clustering A' they define.
 * Goes after the list of three types in §6.3.1. Shares its sample V1 with Figure 7. */
(function (root) {
  "use strict";
  var L6 = root.L6, C = L6.C;

  L6.register("fig6", function (mount) {
    var g = L6.G, n = g.n;
    var state = { mode: "G", V1: (L6.store.get("v1") || L6.defaultV1).slice(), r: 7, draws: 0, hover: null };

    var fig = L6.figure(mount, {
      num: 6, ref: "§6.3.1, the three types", side: true,
      title: "A P<sub>3</sub>-free sample sorts every other vertex into three types",
      sub: "The running example, 42 answers. Ringed vertices are the sample " + L6.tex("V_1") + "; every other vertex is coloured by what it sees of " + L6.tex("V_1") + ".",
      hint: "Hover a vertex to see its neighbours in V₁ and its type",
      caption: "The sample " + L6.tex("V_1") + " splits into cliques " + L6.tex("C_1,\\dots,C_r") + ". A vertex that sees exactly one whole clique is <em>attached</em> to it (type ii); one that sees nothing is <em>unattached</em> (type iii); anything else closes an induced " + L6.tex("P_3") +
        " with " + L6.tex("V_1") + " and is <em>bad</em> (type i). Switch to " + L6.tex("A'") + " to see the clustering this proposes, and to the differences to see where it disagrees with " + L6.tex("G") + ". Resampling can produce a " + L6.tex("V_1") + " that already contains an induced " + L6.tex("P_3") + "; the tester then rejects at once."
    });

    /* controls */
    var seg = L6.segmented(fig.controls, [
      { value: "G", label: "Graph G" }, { value: "A2", label: "Candidate A′" }, { value: "P", label: "Where they differ" }
    ], state.mode, function (v) { state.mode = v; draw(); }, "What to draw");
    var slider = L6.slider(fig.controls, { label: L6.tex("|V_1|"), aria: "size of V1", min: 3, max: 10, value: state.r }, function (v) { state.r = v; resample(); });
    L6.button(fig.controls, "Resample V₁", resample);
    L6.button(fig.controls, "Reset", function () { state.r = 7; slider.set(7); setV1(L6.defaultV1.slice()); }, true);

    /* stage */
    var view = L6.graphView(fig.main, g, { w: 680, h: 470, aria: "The running example graph with the sample V1 marked", focusable: true });

    /* side */
    var sample = L6.card(fig.side, "The sample V₁", true);
    var tiles = L6.stats(fig.side, [
      { key: "bad", label: "type i", color: C.CORAL }, { key: "att", label: "type ii" }, { key: "free", label: "type iii", color: C.FOG }
    ]);
    var note = L6.card(fig.side, "", false);
    var legendBox = L6.h("div"); fig.side.appendChild(legendBox);

    var cls, cand, d;

    function setV1(V1) { state.V1 = V1; L6.store.set("v1", V1.slice()); }
    function resample() { state.draws++; setV1(L6.sampleV1(g, state.r, L6.rng(7000 + 31 * state.draws + state.r))); }
    L6.store.on("v1", function (V1) { state.V1 = V1.slice(); state.hover = null; draw(); });

    function nodeColor(i) {
      var t = cls.type[i];
      if (t === "bad") return C.CORAL;
      if (t === "free") return C.MUTED;
      return L6.clusterColor(cls.attach[i]);
    }

    function draw() {
      cls = L6.classify(g, state.V1);
      view.clearOver(); view.clearHulls();

      if (!cls.ok) { drawReject(); return; }
      cand = L6.candidate(g, cls); d = L6.diff(g, cls);
      var mode = state.mode;

      /* edges */
      if (mode === "G") view.plainEdges(0.2);
      else if (mode === "A2") view.setEdges(function (i, j) {
        return cand.cid[i] === cand.cid[j] ? { color: L6.clusterColor(cand.cid[i]), opacity: 0.3, width: 1.1 } : null;
      });
      else view.setEdges(function (i, j) {
        var a = L6.has(g, i, j), ap = cand.cid[i] === cand.cid[j];
        if (a === ap) return a ? { opacity: 0.07 } : null;
        if (!d.W[i * n + j]) return { color: C.FOG, opacity: 0.75, width: 1.5 };          // both unattached
        return a ? { color: C.GOLD, opacity: 0.8, width: 1.35 } : { color: C.GOLD, opacity: 0.8, width: 1.2, dash: "2.5 4.5" };
      });

      /* cluster blobs: around V1's cliques, or around whole A' clusters */
      cls.clusters.forEach(function (cl, k) {
        var members = mode === "G" ? cl : L6.range(n).filter(function (v) { return cand.cid[v] === k; });
        view.hull(members, L6.clusterColor(k), { pad: mode === "G" ? 15 : 17, opacity: mode === "G" ? 0.16 : 0.13 });
      });

      /* vertices */
      view.setNodes(function (i) {
        var t = cls.type[i];
        if (t === "v1") return { color: L6.clusterColor(cls.attach[i]), r: 5.6, ring: C.IVORY };
        return { color: nodeColor(i), r: t === "free" ? 3.9 : 4.5, flat: t === "free", core: t !== "free" };
      });

      /* cluster names next to each V1 clique */
      cls.clusters.forEach(function (cl, k) {
        var cx = 0, top = Infinity;
        cl.forEach(function (v) { cx += view.pt(v).x; top = Math.min(top, view.pt(v).y); });
        L6.mlabel(view.layers.names, cx / cl.length, top - 24, "C", String(k + 1), { color: L6.clusterColor(k), size: 19 });
      });

      /* side */
      sample.set(cls.clusters.map(function (cl, k) {
        return '<p><i class="l6-sw" style="display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:8px;background:' + L6.clusterColor(k) + '"></i>' +
          L6.tex("C_{" + (k + 1) + "}") + " = " + L6.vset(cl) + "</p>";
      }).join(""));
      var count = { bad: 0, att: 0, free: 0 };
      cls.type.forEach(function (t) { if (count[t] !== undefined) count[t]++; });
      tiles.set("bad", count.bad + "<small>bad</small>"); tiles.set("att", count.att + "<small>attached</small>"); tiles.set("free", count.free + "<small>alone</small>");

      if (mode === "G") note.set("<p>Colour says what a vertex sees of " + L6.tex("V_1") + ". Only " + L6.tex("r+1 = " + (cls.clusters.length + 1)) + " neighbourhoods avoid an induced " + L6.tex("P_3") + ": nothing, or one whole clique.</p>");
      else if (mode === "A2") note.set("<p>" + L6.tex("A'") + ": every attached vertex joins its clique; bad and unattached vertices stand alone. It has <b>" + cand.k + "</b> clusters and no induced " + L6.tex("P_3") + ", by construction.</p>");
      else note.set("<p>" + L6.tex("|P| = " + d.nP) + " ordered pairs where " + L6.tex("A \\neq A'") + ", of " + L6.tex("n^2 = " + n * n) + ". <b>" + d.nW + "</b> are in " + L6.tex("W") + "; <b>" + d.nBlind + "</b> join two unattached vertices.</p>");

      L6.clear(legendBox);
      L6.legend(legendBox, mode === "P" ? [
        { color: C.GOLD, square: true, label: "edge of G that A′ drops" },
        { color: C.GOLD, square: true, opacity: 0.55, label: "dashed: A′ joins, G does not" },
        { color: C.FOG, square: true, label: "between two unattached" }
      ] : [
        { color: C.IVORY, ring: true, label: "in V₁" },
        { color: C.CORAL, label: "bad" },
        { color: C.SKY, label: "attached (cluster colour)" },
        { color: C.MUTED, label: "unattached" }
      ]);

      if (state.hover !== null) showVertex(state.hover); else fig.clearReadout();
    }

    function drawReject() {
      view.plainEdges(0.16);
      view.setNodes(function (i) { return state.V1.indexOf(i) >= 0 ? { color: C.IVORY, r: 5.2, ring: C.IVORY } : { color: C.MUTED, r: 3.8, flat: true, core: false, dim: true }; });
      view.p3(cls.p3, C.EMBER);
      sample.set("<p>" + L6.tex("V_1") + " = " + L6.vset(state.V1) + "</p>");
      tiles.set("bad", "–"); tiles.set("att", "–"); tiles.set("free", "–");
      note.set("<p><b style=\"color:" + C.CORAL + "\">Reject.</b> " + L6.tex("G[V_1]") + " already contains an induced " + L6.tex("P_3") + ", so there are no cliques " + L6.tex("C_\\ell") + " to sort the other vertices by.</p>");
      L6.clear(legendBox);
      var t = cls.p3;
      fig.setReadout("This " + L6.tex("V_1") + " already contains the induced " + L6.tex("P_3") + "&nbsp; " + L6.vname(t[0]) + " – " + L6.vname(t[1]) + " – " + L6.vname(t[2]) + ", so the tester rejects on the spot. The proof studies the other case: resample.");
    }

    function showVertex(i) {
      view.clearOver();
      var t = cls.type[i], name = "<b>Vertex " + L6.vname(i) + "</b>", nb = L6.neighbors(g, i, state.V1);
      if (t === "bad") {
        var w = cls.witness[i];
        nb.forEach(function (v) { view.line(i, v, C.CORAL, { width: 1.1, halo: 0.01, opacity: 0.45 }); });
        view.p3(w, C.EMBER);
        var a = w[0], c = w[1], b = w[2];
        if (c === i) fig.setReadout(name + " is bad: it is adjacent to " + L6.vname(a) + " ∈ " + L6.tex("C_{" + (cls.attach[a] + 1) + "}") + " and to " + L6.vname(b) + " ∈ " + L6.tex("C_{" + (cls.attach[b] + 1) + "}") + ", which are not adjacent, so " + L6.vname(a) + " – " + L6.vname(i) + " – " + L6.vname(b) + " is an induced " + L6.tex("P_3") + ".");
        else fig.setReadout(name + " is bad: it sees " + L6.vname(c) + " but not " + L6.vname(b) + ", both in " + L6.tex("C_{" + (cls.attach[c] + 1) + "}") + ", so " + L6.vname(i) + " – " + L6.vname(c) + " – " + L6.vname(b) + " is an induced " + L6.tex("P_3") + ".");
        return;
      }
      var col = t === "free" ? C.FOG : L6.clusterColor(cls.attach[i]);
      nb.forEach(function (v) { view.line(i, v, col, { width: 1.8 }); });
      view.mark(i, col, L6.vname(i));
      if (t === "v1") fig.setReadout(name + " is in the sample, in the clique " + L6.tex("C_{" + (cls.attach[i] + 1) + "}") + " = " + L6.vset(cls.clusters[cls.attach[i]]) + ".");
      else if (t === "att") fig.setReadout(name + ": its neighbours in " + L6.tex("V_1") + " are exactly " + L6.tex("C_{" + (cls.attach[i] + 1) + "}") + " = " + L6.vset(cls.clusters[cls.attach[i]]) + ". Type (ii): it joins that cluster in " + L6.tex("A'") + ".");
      else fig.setReadout(name + " has no neighbour in " + L6.tex("V_1") + ". Type (iii): a singleton in " + L6.tex("A'") + ", whatever its " + L6.deg(g, i) + " edges elsewhere say.");
    }

    view.onHover(function (i) {
      if (!cls.ok) return;
      state.hover = i;
      if (i === null) { view.clearOver(); draw(); } else showVertex(i);
    });

    draw();
    return {
      setState: function (s) {
        if (s.r) { state.r = s.r; slider.set(s.r); }
        if (s.mode) { state.mode = s.mode; seg.set(s.mode); }
        if (s.V1) setV1(s.V1);
        if (s.resample) { for (var k = 0; k < s.resample; k++) resample(); }
        draw();
        if (s.hover !== undefined && s.hover !== null && cls.ok) { state.hover = s.hover; showVertex(s.hover); }
      }
    };
  });
})(window);
