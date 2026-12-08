/* Lecture 8 companion: animated figures (theory on the 3-cube; lab figures from window.CUBE).
   Registers Space-key actions in window.L8.actions[sectionId]. No dependencies. */
(function () {
  'use strict';
  var L8 = window.L8 = window.L8 || {};
  L8.actions = L8.actions || {};
  var REDUCED = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var STILL = new URLSearchParams(location.search).get('still');
  var C = { ink: '#222', muted: '#8b857a', rule: '#ddd6c8', paper: '#faf8f3', pale: '#ece5d4', paleStroke: '#b9ae97',
            indigo: '#2b3a67', indigoSoft: '#8a93b3', verm: '#c8502a', edge: '#cdc5b3' };
  var SANS = '"Inter Tight", Arial, sans-serif';

  // ---------- utilities ----------
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function tween(dur, fn, done) {
    if (REDUCED || dur <= 0) { fn(1); if (done) done(); return function () {}; }
    var s = performance.now(), stop = false;
    function fr(n) { if (stop) return; var t = Math.min(1, (n - s) / dur); fn(t); if (t < 1) requestAnimationFrame(fr); else if (done) done(); }
    requestAnimationFrame(fr);
    return function () { stop = true; };
  }
  function later(ms, fn) { return setTimeout(fn, REDUCED ? 0 : ms); }
  function onView(el, fn) {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { fn(); return; }
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.disconnect(); fn(); } }); }, { threshold: 0.3 });
    io.observe(el);
  }
  function S(tag, attrs, parent) {
    var e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (var k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function txt(parent, x, y, s, attrs) {
    var a = { x: x, y: y, 'font-family': SANS, 'font-size': 12, fill: C.muted };
    for (var k in attrs || {}) a[k] = attrs[k];
    var t = S('text', a, parent); t.textContent = s; return t;
  }
  function popc(x) { var c = 0; while (x) { x &= x - 1; c++; } return c; }
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function $(id) { return document.getElementById(id); }
  function segButtons(id, cb) {
    var bs = document.querySelectorAll('#' + id + ' button');
    bs.forEach(function (b) { b.addEventListener('click', function () { cb(+b.dataset.s); }); });
    return function (s) { bs.forEach(function (b) { b.classList.toggle('on', +b.dataset.s === s); }); };
  }
  function hex2rgb(h) { if (h.charAt(0) !== '#') { var m = h.match(/\d+/g); return m.slice(0, 3).map(Number); } h = h.slice(1); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mix(a, b, t) { var A = hex2rgb(a), B = hex2rgb(b); return 'rgb(' + A.map(function (v, i) { return Math.round(v + (B[i] - v) * t); }).join(',') + ')'; }
  var tokSeq = 0;
  // animate SVG attributes (colours or numbers) without relying on CSS transitions
  function animAttrs(list, dur) {
    var id = ++tokSeq;
    var items = list.map(function (q) {
      var v = q.el._v = q.el._v || {}, k = q.el._k = q.el._k || {};
      var from = v[q.attr] == null ? q.to : v[q.attr]; v[q.attr] = q.to; k[q.attr] = id;
      return { el: q.el, attr: q.attr, from: from, to: q.to };
    });
    tween(dur == null ? 900 : dur, function (t) {
      var e = ease(t);
      items.forEach(function (q) {
        if (q.el._k[q.attr] !== id) return;
        q.el.setAttribute(q.attr, typeof q.to === 'number' ? q.from + (q.to - q.from) * e : mix(q.from, q.to, e));
      });
    });
  }
  L8.tween = tween; L8.ease = ease; L8.onView = onView; L8.REDUCED = REDUCED;

  // =================== the 3-cube ===================
  // index bits: bit0 = x1, bit1 = x2, bit2 = x3. Layout as in the slides' \cubethree macro.
  var CPOS = { 0: [0, 0], 1: [-1, 0.8], 2: [0, 0.8], 4: [1, 0.8], 3: [-1, 1.6], 5: [0, 1.6], 6: [1, 1.6], 7: [0, 2.4] };
  function fromArgs(a) { var ord = [0, 1, 2, 4, 3, 5, 6, 7], f = []; ord.forEach(function (ix, k) { f[ix] = a[k]; }); return f; }
  var CUBEF = [
    { name: 'monotone (majority)', f: fromArgs([0, 0, 0, 0, 1, 1, 1, 1]) },
    { name: 'one violated edge', f: fromArgs([0, 1, 1, 0, 1, 1, 0, 1]) },
    { name: 'anti-dictator 1 − x₁', f: fromArgs([1, 0, 1, 1, 0, 0, 1, 0]) }
  ];
  var CEDGES = []; for (var x = 0; x < 8; x++) for (var i = 0; i < 3; i++) if (!(x >> i & 1)) CEDGES.push({ a: x, b: x | 1 << i, i: i });
  // all monotone functions on the 3-cube, for exact epsilon
  var MONO3 = [];
  for (var m = 0; m < 256; m++) { var ok = true; CEDGES.forEach(function (e) { if ((m >> e.a & 1) > (m >> e.b & 1)) ok = false; }); if (ok) MONO3.push(m); }
  function eps3(f) { var fm = 0; for (var k = 0; k < 8; k++) fm |= f[k] << k; var best = 8; MONO3.forEach(function (h) { best = Math.min(best, popc(h ^ fm)); }); return best; }
  function viol3(f) { return CEDGES.filter(function (e) { return f[e.a] === 1 && f[e.b] === 0; }); }
  function bits(x) { return '' + (x & 1) + (x >> 1 & 1) + (x >> 2 & 1); }

  function makeCube(host, opt) {
    opt = opt || {};
    var svg = S('svg', { viewBox: '0 0 380 300', role: 'img', 'aria-label': 'Hasse diagram of the 3-cube' }, host);
    var P = function (x) { return [190 + CPOS[x][0] * 118, 262 - CPOS[x][1] * 96]; };
    var gE = S('g', {}, svg), gN = S('g', {}, svg), gT = S('g', {}, svg);
    var edges = CEDGES.map(function (e) {
      var a = P(e.a), b = P(e.b);
      var el = S('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: C.edge, 'stroke-width': 1.6, 'stroke-linecap': 'round' }, gE);
      return { a: e.a, b: e.b, i: e.i, el: el };
    });
    var nodes = [];
    for (var x = 0; x < 8; x++) {
      var p = P(x);
      nodes[x] = S('circle', { cx: p[0], cy: p[1], r: 14, fill: C.pale, stroke: C.paleStroke, 'stroke-width': 1.2 }, gN);
      if (opt.labels !== false) txt(gT, p[0] + (CPOS[x][0] > 0 ? 20 : CPOS[x][0] < 0 ? -20 : 19), p[1] + (CPOS[x][0] < 0 ? 4 : 4), bits(x), { 'font-family': 'IBM Plex Mono, monospace', 'font-size': 10.5, 'text-anchor': CPOS[x][0] < 0 ? 'end' : 'start' });
    }
    txt(gT, 6, 292, 'none', { 'font-size': 11 }); txt(gT, 6, 30, 'all three', { 'font-size': 11 });
    return { svg: svg, P: P, edges: edges, nodes: nodes, gE: gE, gN: gN, gT: gT };
  }
  function paintCube(cb, f, showViol, dur) {
    var L = [];
    for (var x = 0; x < 8; x++) {
      L.push({ el: cb.nodes[x], attr: 'fill', to: f[x] ? C.indigo : C.pale });
      L.push({ el: cb.nodes[x], attr: 'stroke', to: f[x] ? C.indigo : C.paleStroke });
    }
    cb.edges.forEach(function (e) {
      var v = showViol && f[e.a] === 1 && f[e.b] === 0;
      L.push({ el: e.el, attr: 'stroke', to: v ? C.verm : C.edge }); L.push({ el: e.el, attr: 'stroke-width', to: v ? 3.4 : 1.6 });
    });
    animAttrs(L, dur);
  }

  // ---------- (a) Hasse: monotone -> not ----------
  function initHasse() {
    var host = $('hasseFig'); if (!host) return;
    var cb = makeCube(host), state = 0, timers = [];
    var mark = segButtons('hasseSeg', function (s) { stopAuto(); set(s); });
    function set(s) {
      state = s; mark(s);
      var F = CUBEF[s], v = viol3(F.f).length, e = eps3(F.f);
      paintCube(cb, F.f, true);
      $('hasseStat').innerHTML = '<span class="big' + (v ? ' v' : '') + '">' + v + ' / 12</span>edges violated<br><br>' +
        '<div class="row"><span>distance ε(f)</span><b>' + e + '/8 = ' + (e / 8).toFixed(3) + '</b></div>' +
        '<div class="row"><span>Pr[random edge violated]</span><b>' + (v / 12).toFixed(3) + '</b></div>' +
        '<div class="row"><span>ε / n</span><b>' + (e / 24).toFixed(3) + '</b></div>';
    }
    function stopAuto() { timers.forEach(clearTimeout); timers = []; }
    function play() { stopAuto(); set(0); timers.push(later(2200, function () { set(1); })); timers.push(later(4600, function () { set(2); })); }
    set(0);
    $('hasseReplay').onclick = play;
    onView(host, play);
    L8.actions.hasseSec = function () { stopAuto(); set((state + 1) % 3); };
  }

  // ---------- (b) edge tester on the 3-cube ----------
  function initCubeTester() {
    var host = $('ctFig'); if (!host) return;
    var cb = makeCube(host), which = 1, n = 0, caught = 0, timer = 0, last = null, r = mulberry32(31);
    var mark = segButtons('ctSeg', function (s) { which = s; reset(); run(); });
    function f() { return CUBEF[which].f; }
    function stat() {
      var v = viol3(f()).length;
      $('ctStat').innerHTML = '<span class="big">' + n + '</span>edges sampled (' + 2 * n + ' queries)<br>' +
        '<span class="big v">' + caught + '</span>violations caught<br>' +
        '<div class="row"><span>empirical rate</span><b>' + (n ? (caught / n).toFixed(3) : '—') + '</b></div>' +
        '<div class="row"><span>true rate</span><b>' + v + '/12 = ' + (v / 12).toFixed(3) + '</b></div>';
    }
    function reset() {
      clearInterval(timer); timer = 0; n = 0; caught = 0; last = null; mark(which);
      cb.edges.forEach(function (e) { e._hit = false; }); paintCube(cb, f(), false, 300); stat();
    }
    function step() {
      var e = cb.edges[Math.floor(r() * 12)], ff = f(), bad = ff[e.a] === 1 && ff[e.b] === 0;
      n++; if (bad) caught++;
      var L = [];
      if (last && !last._hit) { L.push({ el: last.el, attr: 'stroke', to: C.edge }, { el: last.el, attr: 'stroke-width', to: 1.6 }); }
      else if (last) { L.push({ el: last.el, attr: 'stroke-width', to: 3 }); }
      L.push({ el: e.el, attr: 'stroke', to: bad ? C.verm : C.indigoSoft }, { el: e.el, attr: 'stroke-width', to: 6 });
      animAttrs(L, 350);
      if (bad) e._hit = true;
      last = e; stat();
      if (n >= 30) { clearInterval(timer); timer = 0; }
    }
    function run() { clearInterval(timer); if (n >= 30) reset(); timer = setInterval(step, REDUCED ? 60 : 700); }
    reset();
    $('ctReplay').onclick = function () { reset(); run(); };
    onView(host, run);
    L8.actions.cubeTestSec = function () { if (timer) { clearInterval(timer); timer = 0; } else run(); };
  }

  // ---------- (c) sorting operator on the 3-cube ----------
  function initSortOp() {
    var host = $('soFig'); if (!host) return;
    var F0 = fromArgs([1, 0, 1, 1, 0, 1, 0, 1]);
    var cb = makeCube(host), f, next, writes, tokens, busy = false, hist;
    cb.nodes.forEach(function (nd) { nd.setAttribute('fill', 'none'); nd.setAttribute('stroke', '#d6cebd'); nd.setAttribute('stroke-dasharray', '2 3'); });
    var gTok = S('g', {}, cb.svg);
    function reset() {
      f = F0.slice(); next = 0; writes = 0; busy = false; hist = [perDir()];
      while (gTok.firstChild) gTok.removeChild(gTok.firstChild);
      tokens = [];
      for (var x = 0; x < 8; x++) {
        var p = cb.P(x);
        tokens[x] = S('circle', { cx: p[0], cy: p[1], r: 12.5, fill: f[x] ? C.indigo : C.pale, stroke: f[x] ? C.indigo : C.paleStroke, 'stroke-width': 1.2 }, gTok);
      }
      paintEdges(-1); render();
    }
    function perDir() { var d = [0, 0, 0]; viol3(f).forEach(function (e) { d[e.i]++; }); return d; }
    function paintEdges(dir) {
      var L = [];
      cb.edges.forEach(function (e) {
        var v = f[e.a] === 1 && f[e.b] === 0;
        L.push({ el: e.el, attr: 'stroke', to: v ? C.verm : (e.i === dir ? C.indigoSoft : C.edge) });
        L.push({ el: e.el, attr: 'stroke-width', to: v ? 3.4 : (e.i === dir ? 3 : 1.6) });
      });
      animAttrs(L, 600);
    }
    function render() {
      var d = perDir(), tot = d[0] + d[1] + d[2];
      var h = '<span class="big' + (tot ? ' v' : '') + '">' + tot + '</span>violated edges' + (tot ? '' : ': monotone') + '<br><br>';
      for (var i = 0; i < 3; i++) h += '<div class="row"><span>direction ' + (i + 1) + (i < next ? ' (sorted)' : '') + '</span><b>' + hist.map(function (q) { return q[i]; }).join(' → ') + '</b></div>';
      h += '<div class="row"><span>label writes</span><b>' + writes + '</b></div>';
      $('soStat').innerHTML = h;
      var b = $('soNext'); b.disabled = next >= 3; b.textContent = next < 3 ? 'Apply S' + '₁₂₃'[next] : 'Done';
    }
    function apply() {
      if (busy || next >= 3) return;
      busy = true; var i = next, b = 1 << i, swaps = [];
      paintEdges(i);
      for (var x = 0; x < 8; x++) if (!(x & b) && f[x] === 1 && f[x | b] === 0) swaps.push([x, x | b]);
      later(swaps.length ? 500 : 200, function () {
        var paths = swaps.map(function (s) {
          var a = cb.P(s[0]), c = cb.P(s[1]), dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
          return { ta: tokens[s[0]], tb: tokens[s[1]], a: a, c: c, nx: nx, ny: ny };
        });
        tween(swaps.length ? 1500 : 1, function (t) {
          var e = ease(t), bow = Math.sin(Math.PI * e) * 11;
          paths.forEach(function (q) {
            q.ta.setAttribute('cx', q.a[0] + (q.c[0] - q.a[0]) * e + q.nx * bow); q.ta.setAttribute('cy', q.a[1] + (q.c[1] - q.a[1]) * e + q.ny * bow);
            q.tb.setAttribute('cx', q.c[0] + (q.a[0] - q.c[0]) * e - q.nx * bow); q.tb.setAttribute('cy', q.c[1] + (q.a[1] - q.c[1]) * e - q.ny * bow);
          });
        }, function () {
          swaps.forEach(function (s) { var t = tokens[s[0]]; tokens[s[0]] = tokens[s[1]]; tokens[s[1]] = t; f[s[0]] = 0; f[s[1]] = 1; writes += 2; });
          next++; hist.push(perDir()); paintEdges(i); render(); busy = false;
        });
      });
    }
    reset();
    $('soNext').onclick = apply; $('soReset').onclick = reset;
    onView(host, function () { later(700, apply); });
    L8.actions.sortOpSec = function () { if (next >= 3) reset(); else apply(); };
  }

  // ---------- (d) key lemma: all 16 squares ----------
  function initLemma() {
    var host = $('lemmaFig'); if (!host) return;
    var cells = [];
    // corners: 0 = bottom-left (f00), 1 = bottom-right (f10), 2 = top-left (f01), 3 = top-right (f11)
    var POS = [[28, 96], [92, 96], [28, 32], [92, 32]];
    for (var s = 0; s < 16; s++) {
      var svg = S('svg', { viewBox: '0 0 120 150', role: 'img' }, host);
      var v = [s & 1, s >> 1 & 1, s >> 2 & 1, s >> 3 & 1];
      var rows = [S('line', { x1: 28, y1: 96, x2: 92, y2: 96, stroke: C.edge, 'stroke-width': 1.4 }, svg), S('line', { x1: 28, y1: 32, x2: 92, y2: 32, stroke: C.edge, 'stroke-width': 1.4 }, svg)];
      var cols = [S('line', { x1: 28, y1: 96, x2: 28, y2: 32, 'stroke-linecap': 'round' }, svg), S('line', { x1: 92, y1: 96, x2: 92, y2: 32, 'stroke-linecap': 'round' }, svg)];
      var toks = POS.map(function (p, k) { return S('circle', { cx: p[0], cy: p[1], r: 9.5, fill: v[k] ? C.indigo : C.pale, stroke: v[k] ? C.indigo : C.paleStroke, 'stroke-width': 1.1 }, svg); });
      var lab = txt(svg, 60, 136, '', { 'text-anchor': 'middle', 'font-size': 15, fill: C.ink });
      cells.push({ v: v, cols: cols, toks: toks, lab: lab, rows: rows });
    }
    function colViol(v) { return [v[0] === 1 && v[2] === 0, v[1] === 1 && v[3] === 0]; }
    function sorted(v) { return [Math.min(v[0], v[1]), Math.max(v[0], v[1]), Math.min(v[2], v[3]), Math.max(v[2], v[3])]; }
    function paint(c, v, before) {
      var cv = colViol(v), n = cv[0] + cv[1];
      var L = []; c.cols.forEach(function (l, k) { L.push({ el: l, attr: 'stroke', to: cv[k] ? C.verm : C.edge }, { el: l, attr: 'stroke-width', to: cv[k] ? 3.2 : 1.4 }); }); animAttrs(L, 700);
      if (before == null) c.lab.textContent = n; else { c.lab.textContent = before + ' → ' + n; c.lab.setAttribute('fill', n < before ? C.indigo : C.ink); }
      return n;
    }
    var timers = [];
    function play() {
      timers.forEach(clearTimeout); timers = [];
      var before = cells.map(function (c) {
        c.toks.forEach(function (t, k) { t.setAttribute('cx', POS[k][0]); t.setAttribute('cy', POS[k][1]); t.setAttribute('fill', c.v[k] ? C.indigo : C.pale); t.setAttribute('stroke', c.v[k] ? C.indigo : C.paleStroke); });
        c.lab.setAttribute('fill', C.ink);
        return paint(c, c.v, null);
      });
      timers.push(later(1400, function () {
        var moves = [];
        cells.forEach(function (c) {
          [[0, 1], [2, 3]].forEach(function (pr) { if (c.v[pr[0]] === 1 && c.v[pr[1]] === 0) moves.push({ a: c.toks[pr[0]], b: c.toks[pr[1]], xa: POS[pr[0]][0], xb: POS[pr[1]][0], y: POS[pr[0]][1] }); });
        });
        tween(1500, function (t) {
          var e = ease(t), bow = Math.sin(Math.PI * e) * 7;
          moves.forEach(function (m) { m.a.setAttribute('cx', m.xa + (m.xb - m.xa) * e); m.a.setAttribute('cy', m.y - bow); m.b.setAttribute('cx', m.xb + (m.xa - m.xb) * e); m.b.setAttribute('cy', m.y + bow); });
        }, function () {
          cells.forEach(function (c, k) {
            var sv = sorted(c.v);
            c.toks.forEach(function (t, j) { t.setAttribute('cx', POS[j][0]); t.setAttribute('cy', POS[j][1]); t.setAttribute('fill', sv[j] ? C.indigo : C.pale); t.setAttribute('stroke', sv[j] ? C.indigo : C.paleStroke); });
            paint(c, sv, before[k]);
          });
        });
      }));
    }
    cells.forEach(function (c) { paint(c, c.v, null); });
    $('lemmaReplay').onclick = play;
    onView(host, play);
    L8.actions.lemmaSec = play;
  }

  // =================== lab figures ===================
  var D = window.CUBE && window.CUBE.base, DN = window.CUBE && window.CUBE.nopool;
  function fOf(V) { var f = new Uint8Array(1 << V.n); for (var x = 0; x < f.length; x++) f[x] = V.f.charCodeAt(x) === 49 ? 1 : 0; return f; }
  function dirCounts(V, f) {
    var n = V.n, M = 1 << n, down = [], up = [];
    for (var i = 0; i < n; i++) { var a = 0, b = 0; for (var x = 0; x < M; x++) if (!(x >> i & 1)) { var lo = f[x], hi = f[x | 1 << i]; if (lo > hi) a++; else if (lo < hi) b++; } down.push(a); up.push(b); }
    return { down: down, up: up };
  }
  function epsPts(V, f) {
    var M = 1 << V.n, adj = [], U = [];
    for (var x = 0; x < M; x++) if (f[x]) { var c = ~x & (M - 1), a = []; for (var s = c; s; s = (s - 1) & c) if (!f[x | s]) a.push(x | s); if (a.length) { U.push(x); adj[x] = a; } }
    var mt = new Int32Array(M).fill(-1), seen = new Int32Array(M), st = 0;
    function tr(x) { var a = adj[x]; for (var k = 0; k < a.length; k++) { var y = a[k]; if (seen[y] === st) continue; seen[y] = st; if (mt[y] < 0 || tr(mt[y])) { mt[y] = x; return true; } } return false; }
    var m = 0; U.forEach(function (u) { st++; if (tr(u)) m++; }); return m;
  }
  function chainFrac(V, f, K, seed) {
    var r = mulberry32(seed), bad = 0, n = V.n, perm = [];
    for (var k = 0; k < K; k++) {
      for (var j = 0; j < n; j++) perm[j] = j;
      for (j = n - 1; j > 0; j--) { var t = Math.floor(r() * (j + 1)), q = perm[j]; perm[j] = perm[t]; perm[t] = q; }
      var y = 0; for (j = 0; j < n; j++) { var p = f[y]; y |= 1 << perm[j]; if (p === 1 && f[y] === 0) { bad++; break; } }
    }
    return bad / K;
  }

  // ---------- (e) levels ----------
  function initLevels() {
    var cv = $('levelsCanvas'); if (!cv || !D) return;
    var n = D.n, M = 1 << n, g = D.g, f = fOf(D), r = mulberry32(11), jit = [], lv = [];
    for (var x = 0; x < M; x++) { lv[x] = popc(x); jit[x] = (r() - 0.5) * 0.62 + (r() - 0.5) * 0.12; }
    var means = [], cnt = []; for (var k = 0; k <= n; k++) { means[k] = 0; cnt[k] = 0; }
    for (x = 0; x < M; x++) { means[lv[x]] += g[x]; cnt[lv[x]]++; }
    for (k = 0; k <= n; k++) means[k] /= cnt[k];
    var W, H, ctx, prog = 1, lineP = 1, stop = null;
    function size() {
      var w = cv.parentElement.getBoundingClientRect().width, dpr = Math.max(1, window.devicePixelRatio || 1);
      W = Math.max(320, w); H = Math.round(Math.min(460, Math.max(300, W * 0.42)));
      cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + 'px';
      ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    var PL = 46, PR = 16, PT = 14, PB = 46;
    function X(k) { return PL + (k + 0.5) / (n + 1) * (W - PL - PR); }
    function Y(v) { return PT + (1 - v) * (H - PT - PB); }
    function draw() {
      ctx.clearRect(0, 0, W, H);
      ctx.font = '12px ' + SANS; ctx.fillStyle = C.muted; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      [0, 0.5, 1].forEach(function (v) { ctx.fillText(v.toFixed(1), PL - 10, Y(v)); });
      ctx.strokeStyle = C.rule; ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(PL, Y(0.5)); ctx.lineTo(W - PR, Y(0.5)); ctx.stroke(); ctx.setLineDash([]);
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      for (var k = 0; k <= n; k++) { ctx.fillStyle = C.muted; ctx.fillText(String(k), X(k), H - PB + 20); ctx.font = '10.5px ' + SANS; ctx.fillStyle = '#b0a896'; ctx.fillText(cnt[k], X(k), H - PB + 34); ctx.font = '12px ' + SANS; }
      ctx.textAlign = 'left'; ctx.fillStyle = C.muted; ctx.fillText('qualifications held  (count below)', PL, H - 2);
      ctx.save(); ctx.translate(12, Y(0.5)); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.fillText('P(Yes)', 0, 0); ctx.restore();
      var cw = (W - PL - PR) / (n + 1);
      for (var x = 0; x < M; x++) {
        var k2 = lv[x], d = k2 / n * 0.45, p = Math.max(0, Math.min(1, (prog - d) / 0.55));
        if (p <= 0) continue;
        var e = ease(p), yy = Y(0) + (Y(g[x]) - Y(0)) * e, xx = X(k2) + jit[x] * cw;
        ctx.globalAlpha = 0.25 + 0.55 * p;
        ctx.beginPath(); ctx.arc(xx, yy, 2.3, 0, 6.283);
        if (f[x]) { ctx.fillStyle = C.indigo; ctx.fill(); } else { ctx.strokeStyle = '#a89e88'; ctx.lineWidth = 0.9; ctx.stroke(); }
      }
      ctx.globalAlpha = 1;
      if (lineP > 0) {
        var upto = lineP * n;
        ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath();
        for (k = 0; k <= n; k++) {
          if (k > upto + 1e-9) { var fr = upto - (k - 1); ctx.lineTo(X(k - 1) + (X(k) - X(k - 1)) * fr, Y(means[k - 1]) + (Y(means[k]) - Y(means[k - 1])) * fr); break; }
          if (k === 0) ctx.moveTo(X(0), Y(means[0])); else ctx.lineTo(X(k), Y(means[k]));
        }
        ctx.stroke();
        for (k = 0; k <= Math.floor(upto); k++) { ctx.beginPath(); ctx.arc(X(k), Y(means[k]), 3.6, 0, 6.283); ctx.fillStyle = C.paper; ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 1.6; ctx.stroke(); }
        if (lineP >= 1) { ctx.fillStyle = C.ink; ctx.font = '12.5px ' + SANS; ctx.textAlign = 'left'; ctx.fillText('mean P(Yes) per level', X(n - 3) - 30, Y(means[n - 3]) + 24); }
      }
    }
    function play() {
      if (stop) stop();
      prog = 0; lineP = 0;
      stop = tween(2600, function (t) { prog = t; draw(); }, function () { stop = tween(1600, function (t) { lineP = ease(t); draw(); }); });
    }
    size(); prog = 0; lineP = 0; draw();
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { size(); draw(); }, 150); });
    $('levelsReplay').onclick = play;
    onView(cv, play);
    L8.actions.levelsSec = play;
  }

  // ---------- (f) influence: down vs up per direction ----------
  function initInfluence() {
    var host = $('inflFig'); if (!host || !D) return;
    var f = fOf(D), dc = dirCounts(D, f), n = D.n;
    var order = []; for (var i = 0; i < n; i++) order.push(i);
    order.sort(function (a, b) { return dc.up[b] - dc.up[a]; });
    var W = 900, RH = 30, H = n * RH + 40, x0 = 250, maxV = Math.max.apply(null, dc.up.concat(dc.down)), sc = (W - x0 - 60) / maxV;
    var svg = S('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Edges flipped per qualification' }, host);
    txt(svg, x0 - 8, 14, '← Yes → No', { 'text-anchor': 'end', fill: C.verm });
    txt(svg, x0 + 8, 14, 'No → Yes →', { fill: C.indigo });
    S('line', { x1: x0, x2: x0, y1: 22, y2: H - 6, stroke: C.ink, 'stroke-width': 1 }, svg);
    var bars = [];
    order.forEach(function (i, r) {
      var y = 30 + r * RH;
      txt(svg, 120, y + 15, D.features[i].short, { 'text-anchor': 'end', fill: C.ink, 'font-size': 13.5 });
      var bu = S('rect', { x: x0 + 1, y: y + 5, height: 15, width: 0, fill: C.indigo, opacity: 0.82 }, svg);
      var bd = S('rect', { x: x0 - 1, y: y + 5, height: 15, width: 0, fill: C.verm }, svg);
      var tu = txt(svg, x0 + 8, y + 17, '', { fill: C.indigo, 'font-size': 12 });
      var td = txt(svg, x0 - 8, y + 17, '', { fill: C.verm, 'font-size': 12, 'text-anchor': 'end', 'font-weight': 600 });
      bars.push({ i: i, bu: bu, bd: bd, tu: tu, td: td, d: r * 0.04 });
    });
    var stop = null;
    function draw(t) {
      bars.forEach(function (b) {
        var p = ease(Math.max(0, Math.min(1, (t - b.d) / 0.6)));
        var wu = dc.up[b.i] * sc * p, wd = dc.down[b.i] * sc * p;
        b.bu.setAttribute('width', wu); b.bd.setAttribute('width', wd); b.bd.setAttribute('x', x0 - wd);
        b.tu.setAttribute('x', x0 + wu + 6); b.tu.textContent = p > 0.95 ? dc.up[b.i] : '';
        b.td.setAttribute('x', x0 - wd - 6); b.td.textContent = p > 0.95 && dc.down[b.i] ? dc.down[b.i] : '';
      });
    }
    function play() { if (stop) stop(); stop = tween(2600, draw); }
    draw(0);
    $('inflReplay').onclick = play; onView(host, play); L8.actions.influenceSec = play;
  }

  // ---------- (g) portfolio decides ----------
  function initPortfolio() {
    var host = $('portFig'); if (!host || !D) return;
    var n = D.n, M = 1 << n, g = D.g;
    function idx(name) { return D.features.findIndex(function (q) { return q.name === name; }); }
    var P = idx('portfolio');
    function curve(X, cond) { // mean delta g by popcount(x), x lacks X; cond(x) filters
      var s = [], c = []; for (var k = 0; k <= n; k++) { s[k] = 0; c[k] = 0; }
      for (var x = 0; x < M; x++) { if (x >> X & 1) continue; if (cond && !cond(x)) continue; var k2 = popc(x); s[k2] += g[x | 1 << X] - g[x]; c[k2]++; }
      var out = []; for (k = 0; k <= n; k++) if (c[k] >= 5) out.push([k, s[k] / c[k], c[k]]); return out;
    }
    var panels = [
      { title: '+ certifications', lines: [{ d: curve(idx('certification'), function (x) { return x >> P & 1; }), col: C.indigo }, { d: curve(idx('certification'), function (x) { return !(x >> P & 1); }), col: C.verm }] },
      { title: '+ team lead', lines: [{ d: curve(idx('leadership'), function (x) { return x >> P & 1; }), col: C.indigo }, { d: curve(idx('leadership'), function (x) { return !(x >> P & 1); }), col: C.verm }] },
      { title: '+ portfolio itself', lines: [{ d: curve(P, null), col: C.ink }] }
    ];
    var lo = 0, hi = 0; panels.forEach(function (p) { p.lines.forEach(function (l) { l.d.forEach(function (q) { lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1]); }); }); });
    lo = Math.floor(lo * 10) / 10; hi = Math.ceil(hi * 10) / 10;
    var W = 320, H = 250, pl = 38, pr = 8, pt = 26, pb = 34;
    var X = function (k) { return pl + k / (n - 1) * (W - pl - pr); }, Y = function (v) { return pt + (hi - v) / (hi - lo) * (H - pt - pb); };
    var paths = [];
    panels.forEach(function (p) {
      var svg = S('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': p.title }, host);
      txt(svg, pl, 14, p.title, { fill: C.ink, 'font-size': 14, 'font-weight': 600 });
      for (var v = lo; v <= hi + 1e-9; v += 0.1) {
        var vv = Math.round(v * 10) / 10;
        S('line', { x1: pl, x2: W - pr, y1: Y(vv), y2: Y(vv), stroke: vv === 0 ? '#9b9483' : '#ece6d9', 'stroke-width': vv === 0 ? 1 : 0.8 }, svg);
        if (Math.round(vv * 10) % 2 === 0) txt(svg, pl - 6, Y(vv) + 4, (vv > 0 ? '+' : '') + vv.toFixed(1), { 'text-anchor': 'end', 'font-size': 10.5 });
      }
      [0, 2, 4, 6, 8, 10].forEach(function (k) { txt(svg, X(k), H - pb + 16, k, { 'text-anchor': 'middle', 'font-size': 10.5 }); });
      txt(svg, (pl + W) / 2, H - 4, 'qualifications already held', { 'text-anchor': 'middle', 'font-size': 10.5 });
      p.lines.forEach(function (l) {
        var dstr = l.d.map(function (q, j) { return (j ? 'L' : 'M') + X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1); }).join('');
        var path = S('path', { d: dstr, fill: 'none', stroke: l.col, 'stroke-width': 2.2, 'stroke-linejoin': 'round' }, svg);
        var dots = l.d.map(function (q) { return S('circle', { cx: X(q[0]), cy: Y(q[1]), r: 2.8, fill: l.col, opacity: 0 }, svg); });
        paths.push({ path: path, dots: dots });
      });
    });
    var stop = null;
    function draw(t) {
      paths.forEach(function (q) {
        var L = q.path.getTotalLength ? q.path.getTotalLength() : 600;
        q.path.setAttribute('stroke-dasharray', L); q.path.setAttribute('stroke-dashoffset', L * (1 - ease(t)));
        q.dots.forEach(function (d, j) { d.setAttribute('opacity', t >= (j + 1) / q.dots.length ? 1 : 0); });
      });
    }
    function play() { if (stop) stop(); stop = tween(2600, draw); }
    draw(0);
    $('portReplay').onclick = play; onView(host, play); L8.actions.portfolioSec = play;
  }

  // ---------- (h) detection probability curves ----------
  function initCurves() {
    var host = $('curveFig'); if (!host || !D) return;
    var n = D.n, f = fOf(D), dc = dirCounts(D, f), viol = dc.down.reduce(function (a, b) { return a + b; }, 0);
    var pE = viol / (n * (1 << n) / 2), eps = epsPts(D, f) / (1 << n), pG = eps / n;
    var q23e = Math.ceil(2 * Math.LN10 / -Math.log(1 - pE)), q23g = Math.ceil(2 * Math.LN10 / pG), PC = 0.9;
    function setK(k, v) { document.querySelectorAll('[data-k="' + k + '"]').forEach(function (e) { e.textContent = v; }); }
    setK('q90edge', q23e); setK('q90bound', q23g); setK('slackRatio', (pE / pG).toFixed(1));
    var W = 900, H = 340, pl = 50, pr = 20, pt = 16, pb = 40, QM = 1000;
    var X = function (q) { return pl + q / QM * (W - pl - pr); }, Y = function (p) { return pt + (1 - p) * (H - pt - pb); };
    var svg = S('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Detection probability vs queries' }, host);
    var clipId = 'cclip' + Math.floor(Math.random() * 1e6);
    var clip = S('rect', { x: 0, y: 0, width: 0, height: H }, S('clipPath', { id: clipId }, S('defs', {}, svg)));
    [0, 0.5, PC, 1].forEach(function (p) {
      S('line', { x1: pl, x2: W - pr, y1: Y(p), y2: Y(p), stroke: p === PC ? '#b9b19f' : '#ece6d9', 'stroke-dasharray': p === PC ? '3 4' : null }, svg);
      txt(svg, pl - 8, Y(p) + 4, String(p), { 'text-anchor': 'end' });
    });
    for (var q = 0; q <= QM; q += 200) txt(svg, X(q), H - pb + 18, q, { 'text-anchor': 'middle' });
    txt(svg, (pl + W) / 2, H - 4, 'queries to the model', { 'text-anchor': 'middle' });
    var g = S('g', { 'clip-path': 'url(#' + clipId + ')' }, svg);
    function pathOf(fn) { var s = ''; for (var q = 0; q <= QM; q += 2) s += (q ? 'L' : 'M') + X(q).toFixed(1) + ',' + Y(fn(q)).toFixed(1); return s; }
    S('path', { d: pathOf(function (q) { return 1 - Math.exp(-(q / 2) * pG); }), fill: 'none', stroke: C.ink, 'stroke-width': 1.6, 'stroke-dasharray': '6 5' }, g);
    S('path', { d: pathOf(function (q) { return 1 - Math.pow(1 - pE, q / 2); }), fill: 'none', stroke: C.indigo, 'stroke-width': 2.6 }, g);
    [[q23e, C.indigo, 'edge tester on gemma: ' + q23e + ' queries'], [q23g, C.ink, 'optimal guarantee (ε/n): ' + q23g]].forEach(function (m, k) {
      S('line', { x1: X(m[0]), x2: X(m[0]), y1: Y(PC), y2: Y(0), stroke: m[1], 'stroke-width': 1, 'stroke-dasharray': '2 3', opacity: 0.6 }, g);
      S('circle', { cx: X(m[0]), cy: Y(PC), r: 4, fill: C.paper, stroke: m[1], 'stroke-width': 1.6 }, g);
      txt(g, X(m[0]) + (k ? -8 : 8), Y(PC) + (k ? 22 : 24), m[2], { fill: m[1], 'font-size': 12.5, 'text-anchor': k ? 'end' : 'start' });
    });
    var stop = null;
    function play() { if (stop) stop(); stop = tween(2400, function (t) { clip.setAttribute('width', ease(t) * W); }); }
    $('curveReplay').onclick = play; onView(host, play); L8.actions.curvesSec = play;
  }

  // ---------- (i) base vs nopool ----------
  function initVariant() {
    var host = $('varFig'); if (!host || !D || !DN) return;
    var fb = fOf(D), fn = fOf(DN), cb = dirCounts(D, fb), cn = dirCounts(DN, fn), n = D.n, M = 1 << n, E = n * M / 2;
    var hb = fb.reduce(function (a, b) { return a + b; }, 0), hn = fn.reduce(function (a, b) { return a + b; }, 0);
    var vb = cb.down.reduce(function (a, b) { return a + b; }, 0), vn = cn.down.reduce(function (a, b) { return a + b; }, 0);
    var eb = epsPts(D, fb), en = epsPts(DN, fn);
    var chb = chainFrac(D, fb, 50000, 5), chn = chainFrac(DN, fn, 50000, 5);
    var rows = [['hired', hb + ' (' + (hb / M * 100).toFixed(1) + '%)', hn + ' (' + (hn / M * 100).toFixed(1) + '%)'],
      ['violated edges', vb + ' of ' + E, vn + ' of ' + E],
      ['distance ε (applicants to relabel)', (eb / M).toFixed(4) + ' (' + eb + ')', (en / M).toFixed(4) + ' (' + en + ')'],
      ['chains that go back down', (chb * 100).toFixed(1) + '%', (chn * 100).toFixed(1) + '%']];
    $('varTable').innerHTML = '<table class="vt"><tr><th></th><th>strong pool (base)</th><th>no pool phrase</th></tr>' +
      rows.map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td><td>' + r[2] + '</td></tr>'; }).join('') + '</table>';
    window.L8.variantStats = { base: { hired: hb, viol: vb, eps: eb, chain: chb }, nopool: { hired: hn, viol: vn, eps: en, chain: chn, perDir: cn.down } };
    var dirs = []; for (var i = 0; i < n; i++) if (cb.down[i] || cn.down[i]) dirs.push(i);
    dirs.sort(function (a, b) { return cb.down[b] - cb.down[a]; });
    var W = 900, RH = 44, H = dirs.length * RH + 10, x0 = 140, mx = Math.max.apply(null, cb.down.concat(cn.down)), sc = (W - x0 - 70) / mx;
    var svg = S('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Violated edges per direction, base vs no-pool' }, host);
    var bars = [];
    dirs.forEach(function (i, r) {
      var y = 6 + r * RH;
      txt(svg, x0 - 14, y + 22, D.features[i].short, { 'text-anchor': 'end', fill: C.ink, 'font-size': 13.5 });
      var b1 = S('rect', { x: x0, y: y + 4, height: 14, width: 0, fill: C.verm }, svg);
      var b2 = S('rect', { x: x0 + 0.6, y: y + 21, height: 13, width: 0, fill: 'none', stroke: C.verm, 'stroke-width': 1.2 }, svg);
      var t1 = txt(svg, x0, y + 16, '', { fill: C.verm, 'font-size': 12, 'font-weight': 600 }), t2 = txt(svg, x0, y + 32, '', { fill: C.verm, 'font-size': 12 });
      bars.push({ i: i, b1: b1, b2: b2, t1: t1, t2: t2, d: r * 0.05 });
    });
    S('line', { x1: x0, x2: x0, y1: 0, y2: H, stroke: C.ink }, svg);
    var stop = null;
    function draw(t) {
      bars.forEach(function (b) {
        var p = ease(Math.max(0, Math.min(1, (t - b.d) / 0.65))), w1 = cb.down[b.i] * sc * p, w2 = cn.down[b.i] * sc * p;
        b.b1.setAttribute('width', w1); b.b2.setAttribute('width', Math.max(0, w2 - 1.2));
        b.t1.setAttribute('x', x0 + w1 + 6); b.t2.setAttribute('x', x0 + w2 + 6);
        b.t1.textContent = p > 0.95 ? cb.down[b.i] : ''; b.t2.textContent = p > 0.95 ? cn.down[b.i] : '';
      });
    }
    function play() { if (stop) stop(); stop = tween(2400, draw); }
    draw(0);
    $('varReplay').onclick = play; onView(host, play); L8.actions.variantSec = play;
  }

  function boot() {
    if (STILL) return;
    [initHasse, initCubeTester, initSortOp, initLemma, initLevels, initInfluence, initPortfolio, initCurves, initVariant].forEach(function (fn) {
      try { fn(); } catch (e) { console.error('[figs] ' + fn.name + ' failed', e); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
