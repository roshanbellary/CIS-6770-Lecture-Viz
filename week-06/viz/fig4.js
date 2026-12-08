/* Figure 4 — the proof map: V1 proposes a clustering, V2 checks it.
 * Goes just before §6.3.1. Eight steps in two rows; hover for the step's role,
 * click to jump to it in the notes; the final bound's two terms light up the steps they pay for. */
(function (root) {
  "use strict";
  var L6 = root.L6, C = L6.C;

  var CSS = [
    "#fig4 .p4-lane{display:flex;align-items:center;gap:12px;margin:6px 0 12px}",
    "#fig4 .p4-lane .l6-label{white-space:nowrap}",
    "#fig4 .p4-lane i{flex:1;height:1px;background:var(--line)}",
    "#fig4 .p4-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:30px}",
    "#fig4 .p4-step{position:relative;display:flex;flex-direction:column;gap:8px;text-align:left;appearance:none;font:inherit;color:inherit;cursor:pointer;",
    "  border:1px solid var(--line);border-radius:11px;background:rgba(251, 249, 244,.6);padding:12px 13px 12px;min-height:170px;transition:border-color .16s,background .16s,opacity .16s}",
    "#fig4 .p4-step:hover,#fig4 .p4-step.is-on{border-color:var(--tone);background:rgba(31, 28, 23,.035)}",
    "#fig4 .p4-step.is-dim{opacity:.32}",
    "#fig4 .p4-step:not(:last-child)::after{content:'';position:absolute;right:-24px;top:50%;width:17px;height:9px;margin-top:-5px;",
    "  background:linear-gradient(var(--fog),var(--fog)) left center/13px 1.2px no-repeat;",
    "  -webkit-mask:none}",
    "#fig4 .p4-step:not(:last-child)::before{content:'';position:absolute;right:-24px;top:50%;width:6px;height:6px;margin-top:-3.6px;border-top:1.2px solid var(--fog);border-right:1.2px solid var(--fog);transform:rotate(45deg)}",
    "#fig4 .p4-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 8px;min-height:20px}",
    "#fig4 .p4-num{font:500 10.5px/1 var(--mono);letter-spacing:.1em;color:var(--tone);white-space:nowrap}",
    "#fig4 .p4-tag{font:400 9.5px/1 var(--mono);letter-spacing:.09em;text-transform:uppercase;color:var(--muted);border:1px solid var(--line-hi);border-radius:20px;padding:4px 7px;white-space:nowrap}",
    "#fig4 .p4-tag.is-rand{color:var(--tone);border-color:var(--tone)}",
    "#fig4 .p4-step svg{width:100%;height:auto;margin:0}",
    "#fig4 .p4-name{font:600 13.5px/1.3 var(--sans);color:var(--ivory)}",
    "#fig4 .p4-name .katex{font-size:1.04em}",
    "#fig4 .p4-claim{margin-top:auto;font:400 10px/1.2 var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}",
    "#fig4 .p4-exit{display:inline-flex;align-items:center;gap:6px;font:500 10px/1 var(--mono);letter-spacing:.09em;text-transform:uppercase;color:var(--coral)}",
    "#fig4 .p4-exit::before{content:'';width:12px;height:1.2px;background:var(--coral)}",
    "#fig4 .p4-bridge{display:flex;align-items:center;gap:12px;margin:16px 0 4px;color:var(--gold-ink);font:italic 14.5px/1.3 var(--serif)}",
    "#fig4 .p4-bridge i{flex:1;height:1px;background:linear-gradient(90deg,rgba(192, 138, 0,.5),rgba(192, 138, 0,0))}",
    "#fig4 .p4-bridge i:first-child{flex:0 0 22px;background:rgba(192, 138, 0,.5)}",
    "#fig4 .p4-bound{margin-top:18px;display:flex;flex-wrap:wrap;align-items:center;gap:10px 26px}",
    "#fig4 .p4-bound .katex{font-size:1.16em;color:var(--ivory)}",
    "#fig4 .p4-bound .l6-label{flex:0 0 auto}",
    "#fig4 .p4-term{cursor:pointer;border-radius:5px;padding:5px 3px;transition:background .16s}",
    "#fig4 .p4-term.t1{color:var(--sky)} #fig4 .p4-term.t2{color:var(--gold-ink)}",
    "#fig4 .p4-term:hover,#fig4 .p4-term.is-on{background:rgba(31, 28, 23,.08)}",
    "@media (max-width:900px){#fig4 .p4-row{grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}#fig4 .p4-step::after,#fig4 .p4-step::before{display:none}#fig4 .p4-step{min-height:150px}}",
    "@media (prefers-reduced-motion:reduce){#fig4 .p4-step,#fig4 .p4-term{transition:none}}"
  ].join("\n");

  /* ---------- small icons, drawn with the same marks as the big figures ---------- */
  function icon(kind) {
    var svg = L6.svg("svg", { viewBox: "0 0 150 62", "aria-hidden": "true" });
    var dot = function (x, y, col, r, ring) {
      if (ring) L6.svg("circle", { cx: x, cy: y, r: (r || 3) + 3.2, fill: "none", stroke: C.IVORY, "stroke-width": 1.1 }, svg);
      L6.glowDot(svg, x, y, col, r || 3, { core: false });
    };
    var edge = function (a, b, col, o) { L6.svg("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: col || C.FOG, "stroke-width": (o && o.w) || 1, "stroke-opacity": (o && o.op) || 0.55, "stroke-dasharray": (o && o.dash) || null, "stroke-linecap": "round" }, svg); };
    var A = [[22, 20], [40, 12], [44, 32], [24, 40]], B = [[76, 16], [94, 22], [82, 36]], D = [[58, 48], [74, 54]];
    var scatter = [[112, 14], [128, 26], [118, 42], [136, 48], [104, 34], [140, 12], [60, 26], [12, 54], [98, 50]];
    function cliques(faint) {
      [[A, C.SKY], [B, C.OLIVE], [D, C.LAV]].forEach(function (cl) {
        for (var i = 0; i < cl[0].length; i++) for (var j = i + 1; j < cl[0].length; j++) edge(cl[0][i], cl[0][j], cl[1], { op: faint ? 0.3 : 0.6 });
      });
    }
    function matrix(cellFn, x0, y0, m, s) {
      for (var r = 0; r < m; r++) for (var c = 0; c < m; c++) {
        var st = cellFn(r, c) || { fill: "rgba(31, 28, 23,0.05)" };
        L6.svg("rect", { x: x0 + c * s, y: y0 + r * s, width: s - 1, height: s - 1, fill: st.fill || "none", stroke: st.stroke || null, "stroke-width": st.stroke ? 1 : null, rx: 0.6 }, svg);
      }
    }
    var blockOf = function (i) { return i < 4 ? 0 : i < 7 ? 1 : i < 9 ? 2 : 3 + i; };
    var gold = { "0,5": 1, "5,0": 1, "2,9": 1, "9,2": 1, "4,10": 1, "10,4": 1, "6,11": 1, "11,6": 1, "1,3": 2, "3,1": 2, "8,10": 1, "10,8": 1, "9,11": 3, "11,9": 3, "10,11": 3, "11,10": 3, "9,10": 3, "10,9": 3 };
    function mat(mode) {
      matrix(function (r, c) {
        var k = gold[r + "," + c];
        if (mode !== "A2" && k === 1) return { fill: C.GOLD };
        if (mode !== "A2" && k === 2) return { stroke: C.GOLD };
        if (mode !== "A2" && k === 3) return { fill: mode === "P" ? C.GOLD : C.FOG };
        if (r === c) return { fill: "rgba(95, 90, 80,0.2)" };
        if (blockOf(r) === blockOf(c)) return { fill: C.cluster[blockOf(r)], };
        return null;
      }, 48, 4, 12, 4.6);
    }

    if (kind === "sample") {
      A.concat(B, D, scatter).forEach(function (p) { dot(p[0], p[1], C.MUTED, 2.2); });
      [A[0], A[2], B[1], D[0], scatter[2]].forEach(function (p) { dot(p[0], p[1], C.IVORY, 2.8, true); });
    } else if (kind === "cliques") {
      cliques();
      A.forEach(function (p) { dot(p[0], p[1], C.SKY, 3.1); }); B.forEach(function (p) { dot(p[0], p[1], C.OLIVE, 3.1); }); D.forEach(function (p) { dot(p[0], p[1], C.LAV, 3.1); });
    } else if (kind === "types") {
      cliques(true);
      A.forEach(function (p) { dot(p[0], p[1], C.SKY, 2.6); }); B.forEach(function (p) { dot(p[0], p[1], C.OLIVE, 2.6); }); D.forEach(function (p) { dot(p[0], p[1], C.LAV, 2.6); });
      var att = [112, 16], bad = [60, 26], free = [128, 46];
      B.forEach(function (p) { edge(att, p, C.OLIVE, { op: 0.7 }); }); dot(att[0], att[1], C.OLIVE, 3.6);
      edge(bad, A[2], C.CORAL, { op: 0.9, w: 1.3 }); edge(bad, B[0], C.CORAL, { op: 0.9, w: 1.3 }); edge(A[2], B[0], C.CORAL, { dash: "2.5 3", op: 0.8 }); dot(bad[0], bad[1], C.CORAL, 3.6);
      dot(free[0], free[1], C.MUTED, 3.4);
    } else if (kind === "A2") mat("A2");
    else if (kind === "P") mat("P");
    else if (kind === "W") { mat("W"); L6.svg("rect", { x: 48 + 9 * 4.6 - 1.5, y: 4 + 9 * 4.6 - 1.5, width: 3 * 4.6 + 2, height: 3 * 4.6 + 2, fill: "none", stroke: C.FOG, "stroke-width": 0.9, "stroke-dasharray": "2.4 2.4" }, svg); }
    else if (kind === "hit") {
      mat("W");
      [[0, 5], [8, 3], [10, 4], [6, 1]].forEach(function (rc, k) {
        L6.svg("circle", { cx: 48 + rc[1] * 4.6 + 1.8, cy: 4 + rc[0] * 4.6 + 1.8, r: 5.2, fill: "none", stroke: gold[rc[0] + "," + rc[1]] === 1 ? C.EMBER : C.IVORY, "stroke-width": 1.4, "stroke-opacity": gold[rc[0] + "," + rc[1]] === 1 ? 1 : 0.7 }, svg);
      });
    } else if (kind === "p3") {
      var a = [40, 44], c = [75, 16], b = [110, 44];
      L6.glowLine(svg, a[0], a[1], c[0], c[1], C.EMBER, { width: 2.2 }); L6.glowLine(svg, c[0], c[1], b[0], b[1], C.EMBER, { width: 2.2 });
      L6.glowLine(svg, a[0], a[1], b[0], b[1], C.EMBER, { width: 1.3, dash: "4 5", opacity: 0.85 });
      [a, c, b].forEach(function (p) { L6.glowDot(svg, p[0], p[1], C.EMBER, 4.2); });
    }
    return svg;
  }

  L6.register("fig4", function (mount) {
    if (!document.getElementById("l6-fig4-css")) document.head.appendChild(L6.h("style", { id: "l6-fig4-css", text: CSS }));
    var T = L6.tex;

    var steps = [
      { n: 1, lane: 1, icon: "sample", name: "Sample " + T("\\mathbf{V}_1") + " and query every pair", claim: "§6.3", to: "list-v1", exit: "P₃ inside → reject",
        say: "<b>Step 1.</b> " + T("\\mathbf{V}_1") + " is the first half of the sample. If it already contains an induced " + T("P_3") + " the tester rejects and there is nothing left to prove." },
      { n: 2, lane: 1, icon: "cliques", name: "No " + T("P_3") + ": it splits into cliques " + T("C_1,\\dots,C_r"), claim: "§6.3", to: "list-v1",
        say: "<b>Step 2.</b> A " + T("P_3") + "-free " + T("G[V_1]") + " is a disjoint union of cliques. From here until step 6 the sample " + T("V_1") + " is treated as fixed, which is why the notes unbold it." },
      { n: 3, lane: 1, icon: "types", name: "Every other vertex gets one of three types", claim: "Claim 6.3.2", to: "claim-6-3-2",
        say: "<b>Step 3.</b> One more vertex sees nothing of " + T("V_1") + ", sees exactly one whole clique, or closes an induced " + T("P_3") + " with it: unattached, attached, or bad (Figures 5 and 6)." },
      { n: 4, lane: 1, icon: "A2", name: "The types define a candidate clustering " + T("A'"), claim: "§6.3.1", to: "p-631-3",
        say: "<b>Step 4.</b> Attached vertices join their clique and everyone else stands alone. " + T("A'") + " is induced-" + T("P_3") + "-free and is determined by " + T("V_1") + " alone." },
      { n: 5, lane: 2, icon: "P", name: T("A") + " and " + T("A'") + " differ on " + T("|P| \\ge \\varepsilon n^2") + " pairs", claim: "the hypothesis", to: "p-631-3",
        say: "<b>Step 5.</b> The hypothesis enters here: " + T("G") + " is " + T("\\varepsilon") + "-far from <em>every</em> induced-" + T("P_3") + "-free matrix, and " + T("A'") + " is one of them." },
      { n: 6, lane: 2, icon: "W", rand: "random V₁", name: "The usable part " + T("W \\subset P") + " is large: " + T("|\\mathbf{W}| \\ge \\varepsilon n^2/2"), claim: "Claims 6.3.4, 6.3.5", to: "claim-6-3-5",
        say: "<b>Step 6.</b> " + T("P \\setminus W") + " is only edges between unattached vertices. Because " + T("\\mathbf{V}_1") + " is random, with probability 0.9 those are few, so half of " + T("P") + " survives in " + T("W") + " (Figures 7 and 8)." },
      { n: 7, lane: 2, icon: "hit", rand: "random V₂", name: "One of " + T("\\mathbf{V}_2") + "’s " + T("t/2") + " pairs lands in " + T("W"), claim: "Claim 6.3.4", to: "claim-6-3-4",
        say: "<b>Step 7.</b> Read " + T("\\mathbf{V}_2") + " as " + T("t/2") + " independent random pairs. Each lands in " + T("W") + " with probability " + T("|W|/n^2") + ", so all of them miss with probability at most " + T("(1-|W|/n^2)^{t/2}") + "." },
      { n: 8, lane: 2, icon: "p3", name: "That pair closes an induced " + T("P_3") + " in " + T("G[V_1 \\cup \\mathbf{V}_2]"), claim: "Claim 6.3.3", to: "claim-6-3-3", exit: "reject",
        say: "<b>Step 8.</b> Three cases, one conclusion: a pair of " + T("W") + " together with vertices of " + T("V_1") + " always contains an induced " + T("P_3") + ". The tester has queried all of it, so it rejects." }
    ];

    var fig = L6.figure(mount, {
      num: 4, ref: "§6.3, the plan of the proof",
      title: "The proof on one page: <i>V</i><sub>1</sub> proposes a clustering, <i>V</i><sub>2</sub> checks it",
      sub: "Soundness in the contrapositive: if " + T("G") + " is " + T("\\varepsilon") + "-far, the sample contains an induced " + T("P_3") + " with constant probability. Each box is one step of the argument.",
      hint: "Hover a step for its role · click to jump to it in the notes · hover a term of the bound",
      caption: "Read the top row, then the bottom row. The top row uses no hypothesis on " + T("G") + ": any " + T("P_3") + "-free sample proposes a clustering. The bottom row is where " + T("\\varepsilon") + "-far is spent, and where the randomness of each half of the sample is used exactly once: that of " + T("\\mathbf{V}_1") +
        " in step 6, that of " + T("\\mathbf{V}_2") + " in step 7. Those are the two terms of the final bound. Next week’s bipartiteness tester follows the same two rows, with a bipartition in place of the clustering."
    });

    var cards = {};
    function lane(label, tone) { return L6.h("div", { class: "p4-lane" }, [L6.h("p", { class: "l6-label", style: { color: tone }, html: label }), L6.h("i")]); }
    function row(which, tone) {
      var r = L6.h("div", { class: "p4-row" });
      steps.filter(function (s) { return s.lane === which; }).forEach(function (s) {
        var b = L6.h("button", { type: "button", class: "p4-step", style: { "--tone": tone }, "aria-label": "Step " + s.n }, [
          L6.h("div", { class: "p4-top" }, [L6.h("span", { class: "p4-num", text: "STEP " + s.n }), s.rand ? L6.h("span", { class: "p4-tag is-rand", text: s.rand }) : null]),
          icon(s.icon),
          L6.h("div", { class: "p4-name", html: s.name }),
          L6.h("div", { class: "p4-claim" }, [s.claim, s.exit ? L6.h("span", { class: "p4-exit", style: { "margin-left": "10px" }, text: s.exit }) : null])
        ]);
        function on() { highlight([s.n]); fig.setReadout(s.say); }
        b.addEventListener("pointerenter", on); b.addEventListener("focus", on);
        b.addEventListener("pointerleave", off); b.addEventListener("blur", off);
        b.addEventListener("click", function () {
          var target = document.getElementById(s.to);
          if (target) target.scrollIntoView({ behavior: root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
        });
        cards[s.n] = b; r.appendChild(b);
      });
      return r;
    }

    fig.main.appendChild(lane("V₁ proposes", C.SKY));
    fig.main.appendChild(row(1, C.SKY));
    fig.main.appendChild(L6.h("div", { class: "p4-bridge" }, [L6.h("i"), L6.h("span", { html: "now suppose " + T("G") + " is " + T("\\varepsilon") + "-far from induced " + T("P_3") + "-free" }), L6.h("i")]));
    fig.main.appendChild(lane("V₂ checks", C.GOLD));
    fig.main.appendChild(row(2, C.GOLD));

    /* the final bound, as the notes write it, with its two terms addressable */
    var bound = L6.h("div", { class: "p4-bound" }, [
      L6.h("p", { class: "l6-label", text: "What it adds up to (§6.3.3)" }),
      L6.h("div", { html: T("\\mathop{\\mathbf{Pr}}\\limits_{\\mathbf{V}_1,\\mathbf{V}_2}[\\text{accept}] \\;\\le\\; \\htmlClass{p4-term t1}{\\mathop{\\mathbf{Pr}}\\limits_{\\mathbf{V}_1}\\big[\\,|\\mathbf{W}| \\le \\varepsilon n^2/2\\,\\big]} \\;+\\; \\htmlClass{p4-term t2}{(1-\\varepsilon)^{t/2}}") })
    ]);
    fig.main.appendChild(bound);
    var terms = {
      1: { steps: [1, 2, 3, 4, 6], say: "<b>First term.</b> " + T("\\mathbf{V}_1") + " was unlucky and left too many high-degree vertices unattached, so " + T("W") + " is small. Claim 6.3.5 bounds this by 1/10 once " + T("|\\mathbf{V}_1| = \\Omega(1/\\varepsilon)") + "." },
      2: { steps: [7, 8], say: "<b>Second term.</b> " + T("W") + " is large, yet all " + T("t/2") + " pairs of " + T("\\mathbf{V}_2") + " missed it. Claim 6.3.4 bounds this; it is a small constant once " + T("t = \\Omega(1/\\varepsilon)") + "." }
    };
    [1, 2].forEach(function (k) {
      var el = bound.querySelector(".t" + k);
      if (!el) return;
      el.setAttribute("tabindex", "0");
      function on() { el.classList.add("is-on"); highlight(terms[k].steps); fig.setReadout(terms[k].say); }
      function out() { el.classList.remove("is-on"); off(); }
      el.addEventListener("pointerenter", on); el.addEventListener("focus", on);
      el.addEventListener("pointerleave", out); el.addEventListener("blur", out);
    });

    function highlight(list) {
      steps.forEach(function (s) {
        cards[s.n].classList.toggle("is-on", list.indexOf(s.n) >= 0);
        cards[s.n].classList.toggle("is-dim", list.length > 1 && list.indexOf(s.n) < 0);
      });
    }
    function off() { highlight([]); steps.forEach(function (s) { cards[s.n].classList.remove("is-dim"); }); fig.clearReadout(); }

    return {
      setState: function (s) {
        if (s.step) { highlight([s.step]); fig.setReadout(steps[s.step - 1].say); }
        if (s.term) { var el = bound.querySelector(".t" + s.term); if (el) el.classList.add("is-on"); highlight(terms[s.term].steps); fig.setReadout(terms[s.term].say); }
      }
    };
  });
})(window);
