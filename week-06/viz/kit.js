/* Lecture 6 — the drawing kit.
 *
 * Note the palette names: C.IVORY is the foreground ink and C.INK is the paper ground.
 *
 * A small port of Math-To-Manim's scene helpers (palette, glow, glow_dot, formula
 * card, one caption line) to SVG, plus the figure frame and controls that give
 * each figure its Goodfire-style chrome. Figures are plain functions registered
 * with L6.register(id, mount) and mounted into <div data-fig="id"> placeholders.
 */
(function (root) {
  "use strict";
  var L6 = root.L6 || (root.L6 = {});
  var SVGNS = "http://www.w3.org/2000/svg";

  /* ---------- palette: every colour is a cast member with one job ---------- */
  var C = L6.C = {
    INK: "#fbf9f4", IVORY: "#1f1c17", FOG: "#5f5a50", MUTED: "#8a8478", LINE: "#e4dfd3", LINE_HI: "#cfc9bb",
    CORAL: "#c0392f", EMBER: "#b3282d",          // violation: induced P3, bad vertex, reject
    SKY: "#2389c9", OLIVE: "#2f9e5b", LAV: "#7d3fc0", TEAL: "#d6589f",   // clusters, in this order
    GOLD: "#c08a00", GOLD_INK: "#8a6200"                               // P, W and V2: the checker and what it hunts
  };
  C.cluster = [C.SKY, C.OLIVE, C.LAV, C.TEAL, "#5b6b7a", "#8a5a3c"];
  L6.clusterColor = function (k) { return k < 0 ? C.FOG : C.cluster[k % C.cluster.length]; };

  /* ---------- DOM helpers ---------- */

  L6.svg = function (tag, attrs, parent) {
    var el = document.createElementNS(SVGNS, tag);
    if (attrs) for (var k in attrs) {
      if (attrs[k] === null || attrs[k] === undefined) continue;
      if (k === "text") el.textContent = attrs[k]; else el.setAttribute(k, attrs[k]);
    }
    if (parent) parent.appendChild(el);
    return el;
  };

  L6.h = function (tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "html") el.innerHTML = v;
      else if (k === "text") el.textContent = v;
      else if (k === "style" && typeof v === "object") for (var s in v) el.style.setProperty(s, v[s]);
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    (children || []).forEach(function (c) { if (c) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return el;
  };

  L6.clear = function (el) { while (el.firstChild) el.removeChild(el.firstChild); return el; };

  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  L6.esc = esc;

  /* KaTeX, with addressable parts (\htmlClass / \htmlData) allowed; plain text if KaTeX is missing. */
  L6.tex = function (src, display) {
    if (root.katex) {
      try { return root.katex.renderToString(src, { displayMode: !!display, throwOnError: false, trust: true, strict: "ignore" }); }
      catch (e) { /* fall through */ }
    }
    return "<span>" + esc(src.replace(/\\htmlClass\{[^}]*\}|\\[a-zA-Z]+|[{}]/g, " ").replace(/\s+/g, " ")) + "</span>";
  };

  /* Vertices are shown 1-based, like [n] in the notes. */
  L6.vname = function (i) { return String(i + 1); };
  L6.vset = function (arr) { return "{" + arr.map(L6.vname).join(", ") + "}"; };

  L6.fmt = function (x, digits) {
    if (!isFinite(x)) return "–";
    return (+x).toFixed(digits === undefined ? 2 : digits);
  };

  /* ---------- figure frame ---------- */

  L6.figure = function (mount, o) {
    var h = L6.h;
    var controls = h("div", { class: "l6-controls" });
    var main = h("div", { class: "l6-main" });
    var side = o.side ? h("aside", { class: "l6-side" }) : null;
    var readout = h("div", { class: "l6-readout", "aria-live": "polite" });
    var stage = h("div", { class: "l6-stage" }, [
      h("header", { class: "l6-head" }, [
        h("div", { class: "l6-headtext" }, [
          h("p", { class: "l6-kicker", text: "Figure " + o.num + (o.ref ? " / " + o.ref : "") }),
          h("p", { class: "l6-title", html: o.title }),
          o.sub ? h("p", { class: "l6-sub", html: o.sub }) : null
        ]),
        controls
      ]),
      h("div", { class: "l6-body" + (side ? " has-side" : "") }, [main, side]),
      readout
    ]);
    var fig = h("figure", { class: "l6-fig", id: mount.getAttribute("data-fig"), "aria-label": "Figure " + o.num + ": " + String(o.title).replace(/<[^>]+>/g, "") }, [
      stage,
      h("figcaption", { class: "l6-caption", html: "<b>Figure " + o.num + ".</b>" + o.caption })
    ]);
    mount.replaceWith(fig);
    var hint = o.hint || "Hover the figure";
    var api = {
      root: fig, stage: stage, controls: controls, main: main, side: side, readout: readout,
      setReadout: function (html) { readout.innerHTML = "<span>" + html + "</span>"; },   // one flex child, so spaces around maths survive
      clearReadout: function () { readout.innerHTML = '<span class="l6-hint">' + esc(hint) + "</span>"; },
      setHint: function (t) { hint = t; api.clearReadout(); }
    };
    api.clearReadout();
    return api;
  };

  /* ---------- controls ---------- */

  L6.segmented = function (parent, options, value, onChange, label) {
    var wrap = L6.h("div", { class: "l6-seg", role: "group", "aria-label": label || "View" });
    var buttons = options.map(function (opt) {
      var b = L6.h("button", { type: "button", "aria-pressed": String(opt.value === value) }, [
        opt.swatch ? L6.h("i", { class: "l6-sw", style: { background: opt.swatch } }) : null,
        opt.label
      ]);
      b.addEventListener("click", function () { api.set(opt.value); onChange(opt.value); });
      wrap.appendChild(b);
      return b;
    });
    var api = {
      el: wrap, value: value,
      set: function (v) { api.value = v; buttons.forEach(function (b, k) { b.setAttribute("aria-pressed", String(options[k].value === v)); }); }
    };
    parent.appendChild(wrap);
    return api;
  };

  L6.button = function (parent, label, onClick, quiet) {
    var b = L6.h("button", { type: "button", class: "l6-btn" + (quiet ? " is-quiet" : ""), html: label });
    b.addEventListener("click", onClick);
    parent.appendChild(b);
    return b;
  };

  L6.slider = function (parent, o, onInput) {
    var fmt = o.fmt || function (v) { return String(v); };
    var out = L6.h("output", { text: fmt(o.value) });
    var input = L6.h("input", { type: "range", min: o.min, max: o.max, step: o.step || 1, value: o.value, "aria-label": o.aria || String(o.label).replace(/<[^>]+>/g, "") });
    var wrap = L6.h("label", { class: "l6-slider" }, [L6.h("span", { html: o.label }), input, out]);
    input.addEventListener("input", function () { out.textContent = fmt(+input.value); onInput(+input.value); });
    parent.appendChild(wrap);
    return { el: wrap, input: input, set: function (v) { input.value = v; out.textContent = fmt(+v); } };
  };

  L6.legend = function (parent, items) {
    var ul = L6.h("ul", { class: "l6-legend" });
    items.forEach(function (it) {
      ul.appendChild(L6.h("li", null, [
        L6.h("i", { class: "l6-sw" + (it.square ? " is-sq" : "") + (it.ring ? " is-ring" : ""), style: { background: it.color, color: it.color, opacity: it.opacity === undefined ? "1" : String(it.opacity) } }),
        L6.h("span", { html: it.label })
      ]));
    });
    parent.appendChild(ul);
    return ul;
  };

  L6.stats = function (parent, items) {
    var wrap = L6.h("div", { class: "l6-stats" }), nums = {};
    items.forEach(function (it) {
      var num = L6.h("span", { class: "l6-num" });
      if (it.color) num.style.color = it.color;
      wrap.appendChild(L6.h("div", { class: "l6-stat" }, [L6.h("p", { class: "l6-label", html: it.label }), num]));
      nums[it.key] = num;
    });
    parent.appendChild(wrap);
    return { el: wrap, set: function (key, html) { if (nums[key]) nums[key].innerHTML = html; } };
  };

  L6.card = function (parent, label, plain) {
    var body = L6.h("div");
    var card = L6.h("div", { class: "l6-card" + (plain ? " is-plain" : "") }, [label ? L6.h("p", { class: "l6-label", html: label }) : null, body]);
    parent.appendChild(card);
    return { el: card, body: body, set: function (html) { body.innerHTML = html; } };
  };

  /* ---------- glow marks (Math-To-Manim's glow / glow_dot) ---------- */

  /* A crisp stroke over a wide faint one. */
  L6.glowLine = function (parent, x1, y1, x2, y2, color, o) {
    o = o || {};
    var g = L6.svg("g", { "pointer-events": "none" }, parent);
    var w = o.width || 2.4;
    if (!o.dash) L6.svg("line", { x1: x1, y1: y1, x2: x2, y2: y2, stroke: color, "stroke-width": o.halo || w * 3.6, "stroke-opacity": o.haloOpacity === undefined ? 0.2 : o.haloOpacity, "stroke-linecap": "round" }, g);
    L6.svg("line", { x1: x1, y1: y1, x2: x2, y2: y2, stroke: color, "stroke-width": w, "stroke-opacity": o.opacity === undefined ? 1 : o.opacity, "stroke-linecap": "round", "stroke-dasharray": o.dash || null }, g);
    return g;
  };

  L6.glowPath = function (parent, d, color, o) {
    o = o || {};
    var g = L6.svg("g", { "pointer-events": "none" }, parent), w = o.width || 2.6;
    L6.svg("path", { d: d, fill: "none", stroke: color, "stroke-width": o.halo || w * 4, "stroke-opacity": 0.16, "stroke-linecap": "round", "stroke-linejoin": "round" }, g);
    L6.svg("path", { d: d, fill: "none", stroke: color, "stroke-width": w, "stroke-linecap": "round", "stroke-linejoin": "round", "stroke-dasharray": o.dash || null }, g);
    return g;
  };

  /* An ivory core inside stacked, fading halos of the given colour. */
  L6.glowDot = function (parent, x, y, color, r, o) {
    o = o || {};
    var g = L6.svg("g", { "pointer-events": "none" }, parent);
    if (!o.flat) for (var k = 3; k >= 1; k--) L6.svg("circle", { cx: x, cy: y, r: r * (1 + 0.62 * k), fill: color, "fill-opacity": 0.2 / (k + 0.6) }, g);   // quiet halos, so they read as an aura on paper
    L6.svg("circle", { cx: x, cy: y, r: r, fill: color }, g);
    if (o.core !== false) L6.svg("circle", { cx: x, cy: y, r: r * 0.46, fill: "#ffffff", "fill-opacity": 0.92 }, g);   // a paper-white core
    return g;
  };

  /* A maths label in SVG: an italic letter with an optional upright subscript. */
  L6.mlabel = function (parent, x, y, base, sub, o) {
    o = o || {};
    var t = L6.svg("text", { x: x, y: y, class: "is-math", "font-size": o.size || 17, fill: o.color || C.IVORY, "text-anchor": o.anchor || "middle", "pointer-events": "none" }, parent);
    L6.svg("tspan", { text: base }, t);
    if (sub !== undefined && sub !== null && sub !== "")
      L6.svg("tspan", { text: sub, dy: (o.size || 17) * 0.28, "font-size": (o.size || 17) * 0.68, "font-style": o.subItalic ? "italic" : "normal", "font-family": o.subItalic ? null : "KaTeX_Main, serif" }, t);
    return t;
  };

  /* Convex hull → a rounded, padded blob path (used for cluster hulls). */
  function convexHull(pts) {
    if (pts.length < 3) return pts.slice();
    var p = pts.slice().sort(function (a, b) { return a.x - b.x || a.y - b.y; });
    function cross(o, a, b) { return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x); }
    var lower = [], upper = [], i;
    for (i = 0; i < p.length; i++) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p[i]) <= 0) lower.pop(); lower.push(p[i]); }
    for (i = p.length - 1; i >= 0; i--) { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p[i]) <= 0) upper.pop(); upper.push(p[i]); }
    lower.pop(); upper.pop();
    return lower.concat(upper);
  }
  L6.hullPath = function (pts) {
    var hull = convexHull(pts);
    if (hull.length === 1) return "M" + hull[0].x + "," + hull[0].y + "l0.01,0";
    return "M" + hull.map(function (p) { return p.x.toFixed(1) + "," + p.y.toFixed(1); }).join("L") + "Z";
  };
  /* Draws the blob: fill and a fat round stroke of the same colour inside one translucent group. */
  L6.blob = function (parent, pts, color, o) {
    o = o || {};
    var g = L6.svg("g", { opacity: o.opacity === undefined ? 0.13 : o.opacity, "pointer-events": "none" }, parent);
    L6.svg("path", { d: L6.hullPath(pts), fill: color, stroke: color, "stroke-width": (o.pad || 18) * 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, g);
    return g;
  };
  L6.blobOutline = function (parent, pts, color, o) {
    // A thin outline at the padded radius: draw a fat stroke, then knock out its inside with the stage colour.
    o = o || {};
    var pad = o.pad || 18, d = L6.hullPath(pts), g = L6.svg("g", { "pointer-events": "none" }, parent);
    L6.svg("path", { d: d, fill: "none", stroke: color, "stroke-opacity": o.opacity === undefined ? 0.55 : o.opacity, "stroke-width": pad * 2 + 2.4, "stroke-linejoin": "round", "stroke-linecap": "round", "stroke-dasharray": o.dash || null }, g);
    return g;
  };

  /* ---------- the running graph, drawn the same way everywhere ----------
   * Vertices keep their positions across figures, so the reader recognises the object. */
  L6.graphView = function (parent, g, o) {
    o = o || {};
    var W = o.w || 640, H = o.h || 440, pad = o.pad === undefined ? 26 : o.pad;
    var svg = L6.svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": o.aria || "Graph" }, parent);
    var layers = {};
    ["hull", "edges", "over", "nodes", "names", "marks", "hit"].forEach(function (k) { layers[k] = L6.svg("g", { class: "l6-layer-" + k }, svg); });
    var pts = g.pos.map(function (p) { return { x: pad + p.x * (W - 2 * pad), y: pad + p.y * (H - 2 * pad) }; });
    var hoverFns = [], clickFns = [], nodeR = o.nodeR || 4.6;

    // generous invisible hit targets, on top of everything
    pts.forEach(function (p, i) {
      var hit = L6.svg("circle", { cx: p.x, cy: p.y, r: o.hitR || 11, fill: "transparent", class: "is-hit", tabindex: o.focusable ? 0 : null, "aria-label": o.focusable ? "vertex " + L6.vname(i) : null }, layers.hit);
      hit.addEventListener("pointerenter", function () { hoverFns.forEach(function (f) { f(i); }); });
      hit.addEventListener("pointerleave", function () { hoverFns.forEach(function (f) { f(null); }); });
      hit.addEventListener("focus", function () { hoverFns.forEach(function (f) { f(i); }); });
      hit.addEventListener("blur", function () { hoverFns.forEach(function (f) { f(null); }); });
      hit.addEventListener("click", function () { clickFns.forEach(function (f) { f(i); }); });
      hit.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); clickFns.forEach(function (f) { f(i); }); } });
    });

    var view = {
      svg: svg, layers: layers, W: W, H: H, g: g,
      pt: function (i) { return pts[i]; },
      onHover: function (f) { hoverFns.push(f); }, onClick: function (f) { clickFns.push(f); },

      /* style(i, j) → null (don't draw) or {color, width, opacity, dash}. Called for every pair i < j. */
      setEdges: function (style) {
        L6.clear(layers.edges);
        for (var i = 0; i < g.n; i++) for (var j = i + 1; j < g.n; j++) {
          var s = style(i, j);
          if (!s) continue;
          L6.svg("line", { x1: pts[i].x, y1: pts[i].y, x2: pts[j].x, y2: pts[j].y, stroke: s.color || C.FOG, "stroke-width": s.width || 1, "stroke-opacity": s.opacity === undefined ? 0.22 : s.opacity, "stroke-dasharray": s.dash || null, "stroke-linecap": "round" }, layers.edges);
        }
      },
      plainEdges: function (opacity) { view.setEdges(function (i, j) { return L6.has(g, i, j) ? { opacity: (opacity === undefined ? 0.2 : opacity) * 1.5 } : null; }); },   // grey lines need more weight on paper

      /* style(i) → {color, r, ring, dim, square}. */
      setNodes: function (style) {
        L6.clear(layers.nodes);
        for (var i = 0; i < g.n; i++) {
          var s = style(i) || {}, p = pts[i], r = s.r || nodeR, col = s.color || C.FOG;
          var grp = L6.svg("g", { opacity: s.dim ? 0.3 : 1, class: "l6-tr" }, layers.nodes);
          if (s.ring) L6.svg("circle", { cx: p.x, cy: p.y, r: r + 5.2, fill: "none", stroke: s.ring, "stroke-width": 1.6, "stroke-opacity": 0.95 }, grp);
          L6.glowDot(grp, p.x, p.y, col, r, { flat: s.flat, core: s.core });
        }
      },

      clearOver: function () { L6.clear(layers.over); L6.clear(layers.marks); },
      line: function (a, b, color, opts) { return L6.glowLine(layers.over, pts[a].x, pts[a].y, pts[b].x, pts[b].y, color, opts); },
      mark: function (i, color, text, opts) {
        opts = opts || {};
        var p = pts[i], r = opts.r || nodeR + 2.2, grp = L6.svg("g", { "pointer-events": "none" }, layers.marks);
        L6.glowDot(grp, p.x, p.y, color, r);
        if (text !== undefined && text !== null) {
          // put the label on the side facing away from the stage centre
          var dx = p.x - W / 2, dy = p.y - H / 2, len = Math.sqrt(dx * dx + dy * dy) || 1, off = r + 13;
          var lx = p.x + (opts.dx !== undefined ? opts.dx : dx / len * off), ly = p.y + (opts.dy !== undefined ? opts.dy : dy / len * off) + 5;
          L6.svg("text", { x: lx, y: ly, text: text, class: opts.math ? "is-math" : null, "font-size": opts.size || 13, "font-weight": opts.math ? null : 600, fill: opts.textColor || C.IVORY, "text-anchor": "middle", stroke: C.INK, "stroke-width": 3.5, "paint-order": "stroke", "stroke-linejoin": "round" }, grp);
        }
        return grp;
      },
      /* An induced P3 [a, c, b]: two glowing edges and the missing one dashed. */
      p3: function (t, color, labels) {
        color = color || C.EMBER;
        view.line(t[0], t[1], color, { width: 2.6 });
        view.line(t[1], t[2], color, { width: 2.6 });
        view.line(t[0], t[2], color, { width: 1.6, dash: "5 6", opacity: 0.85 });
        if (labels !== false) for (var k = 0; k < 3; k++) view.mark(t[k], color, labels ? labels[k] : L6.vname(t[k]), { math: !!labels });
      },
      clearHulls: function () { L6.clear(layers.hull); L6.clear(layers.names); },
      hull: function (verts, color, opts) { return L6.blob(layers.hull, verts.map(function (v) { return pts[v]; }), color, opts); }
    };
    return view;
  };

  /* ---------- a tiny shared store, so linked figures stay in step ---------- */
  L6.store = (function () {
    var data = {}, subs = {};
    return {
      get: function (k) { return data[k]; },
      set: function (k, v) { data[k] = v; (subs[k] || []).forEach(function (f) { f(v); }); },
      on: function (k, f) { (subs[k] = subs[k] || []).push(f); }
    };
  })();

  /* ---------- registry ---------- */
  var registry = {};
  L6.figs = {};
  L6.register = function (id, mount) { registry[id] = mount; };
  L6.mount = function (el) {
    var id = el.getAttribute("data-fig");
    if (!registry[id]) return null;
    try { L6.figs[id] = registry[id](el) || {}; }
    catch (err) {
      if (root.console) console.error("Figure " + id + " failed to mount", err);
      el.className = "l6-fig";
      el.innerHTML = '<div class="l6-stage"><p class="l6-fallback">This figure could not be drawn (' + esc(err.message) + ").</p></div>";
    }
    return L6.figs[id];
  };
  L6.mountAll = function (scope) {
    Array.prototype.slice.call((scope || document).querySelectorAll("div[data-fig]")).forEach(L6.mount);
  };
})(typeof window !== "undefined" ? window : globalThis);
