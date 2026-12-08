/* Companion page for Lecture 8 (monotonicity testing). Everything is computed from window.CUBE. */
(function () {
  'use strict';
  var params = new URLSearchParams(location.search);
  var STILL = params.get('still');            // 'threads' | 'tester' | null
  var VARIANT = params.get('variant') || 'base';
  var D = window.CUBE && (window.CUBE[VARIANT] || window.CUBE.base);
  if (!D) { document.body.insertAdjacentHTML('afterbegin', '<p style="padding:20px">data.js did not load.</p>'); return; }

  var N = D.n, M = 1 << N, FEAT = D.features;
  var g = Float64Array.from(D.g);
  var f0 = new Uint8Array(M);
  for (var x = 0; x < M; x++) f0[x] = D.f.charCodeAt(x) === 49 ? 1 : 0;
  var REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- helpers ----------
  function popc(x) { var c = 0; while (x) { x &= x - 1; c++; } return c; }
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function idxOf(shorts) { var v = 0; shorts.forEach(function (s) { var i = FEAT.findIndex(function (q) { return q.short === s || q.name === s; }); if (i < 0) throw new Error('feature ' + s); v |= 1 << i; }); return v; }
  function setK(k, txt) { document.querySelectorAll('[data-k="' + k + '"]').forEach(function (e) { e.textContent = txt; }); }
  function fmt(p) { return p.toFixed(3); }
  function fmtPct(p, d) { return (100 * p).toFixed(d == null ? 1 : d) + '%'; }
  function esc(s) { return s.replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }
  function setNames(x, max) {
    var a = []; for (var i = 0; i < N; i++) if (x >> i & 1) a.push(FEAT[i].short);
    if (!a.length) return '∅';
    if (max && a.length > max) return '{' + a.slice(0, max).join(', ') + ', +' + (a.length - max) + '}';
    return '{' + a.join(', ') + '}';
  }
  function promptOf(x) {
    var parts = FEAT.map(function (q, i) { return (x >> i & 1) ? q.on : q.off; });
    var k = 0; return D.template.replace(/\{\}/g, function () { return parts[k++]; });
  }

  // ---------- global stats ----------
  function violStats(f) {
    var per = new Array(N).fill(0), tot = 0;
    for (var i = 0; i < N; i++) { var b = 1 << i; for (var x = 0; x < M; x++) if (!(x & b) && f[x] === 1 && f[x | b] === 0) { per[i]++; tot++; } }
    return { per: per, tot: tot };
  }
  function sortDir(f, i) {
    var w = 0, b = 1 << i;
    for (var x = 0; x < M; x++) if (!(x & b) && f[x] === 1 && f[x | b] === 0) { f[x] = 0; f[x | b] = 1; w += 2; }
    return w;
  }
  // exact distance to monotone = maximum matching in the violation graph
  function epsMatching(f) {
    var adj = [], U = [];
    for (var x = 0; x < M; x++) if (f[x]) {
      var c = ~x & (M - 1), a = [];
      for (var s = c; s; s = (s - 1) & c) if (!f[x | s]) a.push(x | s);
      if (a.length) { U.push(x); adj[x] = a; }
    }
    var mt = new Int32Array(M).fill(-1), seen = new Int32Array(M), stamp = 0;
    function tr(x) { var a = adj[x]; for (var k = 0; k < a.length; k++) { var y = a[k]; if (seen[y] === stamp) continue; seen[y] = stamp; if (mt[y] < 0 || tr(mt[y])) { mt[y] = x; return true; } } return false; }
    var m = 0; for (var u = 0; u < U.length; u++) { stamp++; if (tr(U[u])) m++; }
    var pairs = []; for (var y = 0; y < M; y++) if (mt[y] >= 0) pairs.push([mt[y], y]);
    epsMatching.pairs = pairs;
    return m;
  }
  var hired = 0; for (x = 0; x < M; x++) hired += f0[x];
  var V0 = violStats(f0);
  var EDGES = N * M / 2;
  var fMono = f0.slice(), sortWritesTotal = 0;
  for (var i = 0; i < N; i++) sortWritesTotal += sortDir(fMono, i);
  var sortChanged = 0; for (x = 0; x < M; x++) sortChanged += f0[x] !== fMono[x];
  var epsPts = epsMatching(f0), eps = epsPts / M;
  var layerHist = new Array(N).fill(0);
  for (i = 0; i < N; i++) for (x = 0; x < M; x++) if (!(x >> i & 1) && f0[x] && !f0[x | 1 << i]) layerHist[popc(x)]++;
  var mid = layerHist[4] + layerHist[5] + layerHist[6];
  var PORT = FEAT.findIndex(function (q) { return q.name === 'portfolio'; });
  var hiRej = 0, hiRejNoPort = 0;
  for (x = 0; x < M; x++) if (popc(x) >= 8 && !f0[x]) { hiRej++; if (!(x >> PORT & 1)) hiRejNoPort++; }

  // chain fraction over a big sample (separate from the drawn sample)
  function chainFrac(f, K, seed) {
    var r = mulberry32(seed), bad = 0, perm = [];
    for (var k = 0; k < K; k++) {
      for (var j = 0; j < N; j++) perm[j] = j;
      for (j = N - 1; j > 0; j--) { var t = Math.floor(r() * (j + 1)), tmp = perm[j]; perm[j] = perm[t]; perm[t] = tmp; }
      var y = 0, seen1 = false, isBad = false;
      for (j = 0; j < N; j++) { var prev = f[y]; y |= 1 << perm[j]; if (prev === 1 && f[y] === 0) { isBad = true; break; } }
      if (isBad) bad++;
    }
    return bad / K;
  }
  var chainFracBig = chainFrac(f0, 200000, 99);

  var pEdge = V0.tot / EDGES;
  setK('M', String(M)); setK('hired', String(hired));
  setK('edgeFrac', '1 in ' + Math.round(1 / pEdge));
  setK('chainPct', fmtPct(chainFracBig, 1));
  setK('midShare', mid + ' of ' + V0.tot);
  setK('hiRej', String(hiRej));
  setK('hiRejNoPort', hiRejNoPort === hiRej ? 'all ' + hiRej : String(hiRejNoPort));
  setK('pEdge', V0.tot + '/' + EDGES + ' ≈ 1/' + (1 / pEdge).toFixed(1));
  setK('meanEdges', '≈' + Math.round(1 / pEdge));
  setK('eps', eps.toFixed(4));
  setK('bound', String(Math.ceil(Math.LN10 * N / eps)));
  setK('epsPts', String(epsPts));

  // ---------- the notes' proof (Lemma 8.4.1, Lemma 8.4.2, Theorem 14) on gemma ----------
  var MP = epsMatching.pairs, BK = {}, bkMax = null, gaps = {};
  MP.forEach(function (pr) {
    var i = popc(pr[0]), j = popc(pr[1]), k = i + ',' + j;
    BK[k] = (BK[k] || 0) + 1; gaps[j - i] = (gaps[j - i] || 0) + 1;
    if (!bkMax || BK[k] > BK[bkMax]) bkMax = k;
  });
  var nBuckets = Object.keys(BK).length, nLevelPairs = N * (N + 1) / 2;
  var gamma14 = 2 * eps / (N * N * (N + 1)), t14 = Math.ceil(Math.LN10 / gamma14);
  function comma(v) { return Math.round(v).toLocaleString('en-US'); }
  setK('mSize', String(MP.length));
  setK('mBound', (eps * M / 2).toFixed(1));
  setK('mPairFrac', MP.length + '/' + comma(Math.pow(3, N) - M) + ' ≈ ' + (100 * MP.length / (Math.pow(3, N) - M)).toFixed(3) + '%');
  setK('gap1', String(gaps[1] || 0)); setK('gap2', String(gaps[2] || 0));
  setK('l842', (eps * M / (N * (N + 1))).toFixed(2));
  setK('vf', String(V0.tot));
  setK('t14', comma(t14)); setK('q14', comma(2 * t14)); setK('qAll', comma(2 * EDGES));
  var bk = bkMax.split(',');
  setK('bucketCap', 'The ' + MP.length + ' pairs fall into ' + nBuckets + ' of the ' + nLevelPairs + ' possible buckets. The largest, levels ' + bk[0] + ' → ' + bk[1] +
    ', holds ' + BK[bkMax] + ' pairs, where the lemma only guarantees ' + (MP.length / nLevelPairs).toFixed(1) + '.');

  (function bucketFig() {
    var host = document.getElementById('bucketFig'); if (!host) return;
    var lo = N, hi = 0;
    Object.keys(BK).forEach(function (k) { var a = k.split(',').map(Number); lo = Math.min(lo, a[0]); hi = Math.max(hi, a[1]); });
    lo = Math.max(0, lo - 1); hi = Math.min(N, hi + 1);
    var L = hi - lo + 1, cs = 44, pl = 70, pt = 30, W = pl + L * cs + 20, H = pt + L * cs + 46, mx = BK[bkMax];
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Matched violating pairs bucketed by the levels of their endpoints" style="max-width:' + W + 'px;width:100%;display:block;margin:0 auto">';
    for (var r = 0; r < L; r++) for (var c = 0; c < L; c++) {
      var i = lo + r, j = lo + c, X = pl + c * cs, Y = pt + r * cs;
      if (j <= i) continue;
      var v = BK[i + ',' + j] || 0, k = i + ',' + j;
      svg += '<rect class="bk" data-d="' + (r + c) + '" x="' + (X + 2) + '" y="' + (Y + 2) + '" width="' + (cs - 4) + '" height="' + (cs - 4) + '" rx="4" fill="' + (v ? '#2b3a67' : '#efe9dc') + '" fill-opacity="' + (v ? (0.18 + 0.82 * v / mx).toFixed(2) : 1) + '"' + (k === bkMax ? ' stroke="#c8502a" stroke-width="2.5"' : '') + '/>';
      if (v) svg += '<text class="bk" data-d="' + (r + c) + '" x="' + (X + cs / 2) + '" y="' + (Y + cs / 2 + 5) + '" text-anchor="middle" font-family="Inter Tight,Arial" font-size="14" font-weight="600" fill="' + (v / mx > 0.45 ? '#fff' : '#2b3a67') + '">' + v + '</text>';
    }
    for (var q = 0; q < L; q++) {
      svg += '<text x="' + (pl - 10) + '" y="' + (pt + q * cs + cs / 2 + 4) + '" text-anchor="end" font-family="Inter Tight,Arial" font-size="12" fill="#6f6a60">L' + (lo + q) + '</text>';
      svg += '<text x="' + (pl + q * cs + cs / 2) + '" y="' + (pt - 10) + '" text-anchor="middle" font-family="Inter Tight,Arial" font-size="12" fill="#6f6a60">L' + (lo + q) + '</text>';
    }
    svg += '<text x="' + (pl + L * cs / 2) + '" y="' + (H - 12) + '" text-anchor="middle" font-family="Inter Tight,Arial" font-size="12.5" fill="#6f6a60">level j of the rejected (upper) point →</text>';
    svg += '<text x="16" y="' + (pt + L * cs / 2) + '" text-anchor="middle" font-family="Inter Tight,Arial" font-size="12.5" fill="#6f6a60" transform="rotate(-90 16 ' + (pt + L * cs / 2) + ')">level i of the hired (lower) point →</text>';
    host.innerHTML = svg + '</svg>';
    var els = host.querySelectorAll('.bk');
    function play() {
      els.forEach(function (e) { e.style.transition = 'none'; e.style.opacity = REDUCED ? 1 : 0; });
      if (REDUCED) return;
      void host.offsetWidth;
      els.forEach(function (e) { e.style.transition = 'opacity .45s ease ' + (Number(e.getAttribute('data-d')) * 70) + 'ms'; e.style.opacity = 1; });
    }
    var btn = document.getElementById('bucketReplay'); if (btn) btn.onclick = play;
    if ('IntersectionObserver' in window) {
      var done = false, io = new IntersectionObserver(function (en) { if (!done && en[0].isIntersecting) { done = true; play(); } }, { threshold: 0.3 });
      io.observe(host);
    }
    var L8 = window.L8 = window.L8 || {}; L8.actions = L8.actions || {}; L8.actions.routeSec = play;
  })();

  window.LECTURE8_STATS = {
    hired: hired, violatedEdges: V0.tot, perDirection: V0.per, edges: EDGES, eps: eps, epsPoints: epsPts,
    sortWrites: sortWritesTotal, sortChanged: sortChanged, chainFrac200k: chainFracBig, layerHist: layerHist,
    hiRej: hiRej, hiRejNoPort: hiRejNoPort
  };

  // ---------- hero ----------
  function mount(id, opts) {
    var el = document.getElementById(id); if (!el) return;
    if (typeof window.mountHero === 'function') {
      try { window.mountHero(el, opts); el.classList.add('hero--live'); return; } catch (e) { console.error('mountHero failed', e); }
    }
    el.classList.add('hero--empty');
  }

  // ================= THREADS =================
  var NCH = 1800;
  var thr = (function () {
    var r = mulberry32(20261201);
    var chains = [];
    for (var k = 0; k < NCH; k++) {
      var perm = []; for (var j = 0; j < N; j++) perm[j] = j;
      for (j = N - 1; j > 0; j--) { var t = Math.floor(r() * (j + 1)), tmp = perm[j]; perm[j] = perm[t]; perm[t] = tmp; }
      var pts = [0], y = 0; for (j = 0; j < N; j++) { y |= 1 << perm[j]; pts.push(y); }
      chains.push({ perm: perm, pts: pts, jit: r() - 0.5, amp: 0.25 + r() * 0.8, fr: 0.006 + r() * 0.012, ph: r() * 6.283, a: 0.45 + r() * 0.4, x0: 0, x1: 0 });
    }
    return { chains: chains, mode: 'gemma', t0: 0, anim: 0, hover: -1, order: [] };
  })();
  function chainInfo(c, f) {
    var first = -1, bad = [];
    for (var k = 0; k <= N; k++) { if (f[c.pts[k]] && first < 0) first = k; if (k > 0 && f[c.pts[k - 1]] === 1 && f[c.pts[k]] === 0) bad.push(k); }
    return { first: first < 0 ? N + 1 : first, bad: bad };
  }
  function layoutThreads(animate) {
    var f = thr.mode === 'gemma' ? f0 : fMono;
    var info = thr.chains.map(function (c, k) { var q = chainInfo(c, f); q.k = k; return q; });
    info.sort(function (a, b) { return (b.first - a.first) || (a.k - b.k); });
    var nBad = 0;
    info.forEach(function (q, rank) { var c = thr.chains[q.k]; c.info = q; c.from = animate ? c.x1 : rank; c.x1 = rank; if (q.bad.length) nBad++; });
    thr.order = info.map(function (q) { return q.k; });
    thr.nBad = nBad;
    var el = document.getElementById('thrPct');
    el.textContent = fmtPct(nBad / NCH, 1);
    el.classList.toggle('calm', nBad === 0);
    document.getElementById('thrPctLbl').textContent = thr.mode === 'gemma'
      ? 'of these threads go back down: hired, then a qualification later, rejected'
      : 'of threads go back down. Every thread dyes exactly once.';
  }
  var cv, ov, ctx, octx, W, H, DPR, PAD = { l: 54, r: 6, t: 14, b: 30 };
  function sizeThreads() {
    cv = document.getElementById('thrCanvas'); ov = document.getElementById('thrOver');
    var box = cv.parentElement.getBoundingClientRect();
    W = Math.max(320, Math.floor(box.width));
    H = STILL === 'threads' ? Math.round(W * 0.555) : Math.round(Math.min(560, Math.max(380, W * 0.6)));
    DPR = Math.max(1, window.devicePixelRatio || 1);
    [cv, ov].forEach(function (c) { c.width = W * DPR; c.height = H * DPR; c.style.width = W + 'px'; c.style.height = H + 'px'; });
    ctx = cv.getContext('2d'); octx = ov.getContext('2d');
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); octx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  function geom() {
    var iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b;
    return { iw: iw, ih: ih, sp: iw / NCH, band: ih / (N + 1) };
  }
  function strandX(c, rankPos, y, G) {
    return PAD.l + (rankPos + 0.5 + c.jit * 0.5) * G.sp + c.amp * Math.sin(y * c.fr + c.ph) + 0.5 * Math.sin(y * 0.031 + c.ph * 3);
  }
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function drawThreads(t) {
    var G = geom(), f = thr.mode === 'gemma' ? f0 : fMono;
    ctx.clearRect(0, 0, W, H);
    // axis
    ctx.font = '12px "Inter Tight", Arial, sans-serif'; ctx.fillStyle = '#8b857a'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (var k = 0; k <= N; k++) {
      var yc = H - PAD.b - (k + 0.5) * G.band;
      if (k === 0 || k === N || k % 2 === 1 && false) {}
      var lab = k === 0 ? 'none' : k === N ? 'all 11' : String(k);
      if (k === 0 || k === N || k % 2 === 0 || k === 5) ctx.fillText(lab, PAD.l - 12, yc);
    }
    ctx.save(); ctx.translate(13, PAD.t + G.ih / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center';
    ctx.fillText('qualifications held', 0, 0); ctx.restore();
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    var lw = Math.max(0.45, Math.min(0.9, G.sp * 0.62));
    ctx.lineWidth = lw; ctx.lineCap = 'butt';
    var pale = new Path2D(), paleHi = new Path2D(), dye = new Path2D(), dyeHi = new Path2D(), marks = new Path2D();
    var e = ease(t);
    var bottom = H - PAD.b;
    for (var n = 0; n < NCH; n++) {
      var c = thr.chains[n];
      var pos = c.from + (c.x1 - c.from) * e;
      for (k = 0; k <= N; k++) {
        var y0 = bottom - k * G.band, y1 = y0 - G.band;
        var P = f[c.pts[k]] ? (c.a > 0.7 ? dyeHi : dye) : (c.a > 0.68 ? paleHi : pale);
        var steps = 3;
        for (var s = 0; s <= steps; s++) {
          var yy = y0 + (y1 - y0) * s / steps, xx = strandX(c, pos, yy, G);
          if (s === 0) P.moveTo(xx, yy); else P.lineTo(xx, yy);
        }
        if (k > 0 && f[c.pts[k - 1]] === 1 && f[c.pts[k]] === 0) {
          var ym = y0, xm = strandX(c, pos, ym, G);
          marks.moveTo(xm, ym + G.band * 0.18); marks.lineTo(strandX(c, pos, ym - G.band * 0.55, G), ym - G.band * 0.55);
        }
      }
    }
    ctx.globalAlpha = 0.9; ctx.strokeStyle = '#e2d9c4'; ctx.stroke(pale);
    ctx.globalAlpha = 0.95; ctx.strokeStyle = '#cdbf9f'; ctx.stroke(paleHi);
    ctx.globalAlpha = 0.6; ctx.strokeStyle = '#3d4d7e'; ctx.stroke(dye);
    ctx.globalAlpha = 0.95; ctx.strokeStyle = '#1f2a4d'; ctx.stroke(dyeHi);
    ctx.globalAlpha = 0.95; ctx.strokeStyle = '#c8502a'; ctx.lineWidth = Math.max(1.1, lw * 1.6); ctx.stroke(marks);
    ctx.globalAlpha = 1;
  }
  function drawHover() {
    octx.clearRect(0, 0, W, H);
    if (thr.hover < 0) return;
    var G = geom(), f = thr.mode === 'gemma' ? f0 : fMono, c = thr.chains[thr.hover], bottom = H - PAD.b;
    var pos = c.x1;
    // halo
    octx.lineCap = 'round';
    for (var pass = 0; pass < 2; pass++) {
      for (var k = 0; k <= N; k++) {
        var y0 = bottom - k * G.band, y1 = y0 - G.band;
        octx.beginPath();
        for (var s = 0; s <= 6; s++) { var yy = y0 + (y1 - y0) * s / 6, xx = strandX(c, pos, yy, G); if (s) octx.lineTo(xx, yy); else octx.moveTo(xx, yy); }
        var bad = k > 0 && f[c.pts[k - 1]] === 1 && f[c.pts[k]] === 0;
        if (pass === 0) { octx.strokeStyle = 'rgba(250,248,243,0.95)'; octx.lineWidth = 7; }
        else { octx.strokeStyle = bad ? '#c8502a' : f[c.pts[k]] ? '#2b3a67' : '#c9bea5'; octx.lineWidth = 2.6; }
        octx.stroke();
      }
    }
    for (k = 1; k <= N; k++) {
      var yb = bottom - k * G.band; octx.fillStyle = '#faf8f3'; octx.strokeStyle = '#6f6a60'; octx.lineWidth = 1;
      octx.beginPath(); octx.arc(strandX(c, pos, yb, G), yb, 2.2, 0, 6.283); octx.fill(); octx.stroke();
    }
  }
  function showCard(n) {
    var card = document.getElementById('thrCard');
    if (n < 0) { card.innerHTML = '<h4>One thread</h4><div class="hint">Hover over or tap a thread to read its story, one qualification at a time.</div>'; return; }
    var c = thr.chains[n], f = thr.mode === 'gemma' ? f0 : fMono, mono = thr.mode !== 'gemma';
    var h = '<h4>' + (mono ? 'One thread, repaired' : 'One thread through gemma') + '</h4>';
    function lab(x) { return (f[x] ? 'hired' : 'rejected') + (mono ? '' : ' ' + g[x].toFixed(2)); }
    h += '<div class="row ' + (f[0] ? 'yes' : 'no') + '"><span>nothing</span><span class="s">' + lab(0) + '</span></div>';
    for (var k = 1; k <= N; k++) {
      var x = c.pts[k], p = c.pts[k - 1], bad = f[p] === 1 && f[x] === 0;
      h += '<div class="row ' + (bad ? 'bad' : f[x] ? 'yes' : 'no') + '"><span>+' + esc(FEAT[c.perm[k - 1]].short) + '</span><span class="s">' + (bad ? '↓ ' : '') + lab(x) + '</span></div>';
    }
    var bads = c.info.bad.length;
    h += '<div class="hint" style="margin-top:10px">' + (bads ? 'Goes back down ' + (bads > 1 ? bads + ' times' : 'once') + '. Each ↓ is a violated edge.' : 'Dyes once and stays dyed.') + '</div>';
    card.innerHTML = h;
  }
  function animateThreads() {
    var dur = REDUCED ? 1 : 1600, start = performance.now();
    function fr(now) {
      var t = Math.min(1, (now - start) / dur); drawThreads(t);
      if (t < 1) requestAnimationFrame(fr); else { thr.chains.forEach(function (c) { c.from = c.x1; }); drawHover(); }
    }
    requestAnimationFrame(fr);
  }
  function initThreads() {
    sizeThreads(); layoutThreads(false); drawThreads(1);
    setK('nChains', NCH.toLocaleString('en-US'));
    var fig = document.getElementById('thrFig');
    function pick(ev) {
      var r = cv.getBoundingClientRect(), G = geom();
      var px = ev.clientX - r.left, py = ev.clientY - r.top;
      if (px < PAD.l - 4 || px > W - PAD.r + 4 || py < PAD.t || py > H - PAD.b + 4) return;
      var rank = Math.max(0, Math.min(NCH - 1, Math.floor((px - PAD.l) / G.sp)));
      var n = thr.order[rank];
      if (n !== thr.hover) { thr.hover = n; drawHover(); showCard(n); }
    }
    fig.addEventListener('pointermove', pick);
    fig.addEventListener('pointerdown', pick);
    document.querySelectorAll('#thrCtl [data-mode]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (thr.mode === b.dataset.mode) return;
        thr.mode = b.dataset.mode;
        document.querySelectorAll('#thrCtl [data-mode]').forEach(function (q) { q.classList.toggle('on', q === b); });
        layoutThreads(true); animateThreads(); if (thr.hover >= 0) showCard(thr.hover);
      });
    });
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { sizeThreads(); drawThreads(1); drawHover(); }, 150); });
    // a pre-selected thread with a violation, so the card is never empty on first view
    if (!STILL) {
      var target = -1;
      for (var rk = Math.floor(NCH * 0.45); rk < NCH; rk++) { var cc = thr.chains[thr.order[rk]]; if (cc.info.bad.length === 1 && cc.info.first <= 4) { target = thr.order[rk]; break; } }
      if (target >= 0) { thr.hover = target; drawHover(); showCard(target); }
    }
  }

  // ================= ONE SENTENCE =================
  function initSentence() {
    var base = idxOf(['certs', 'portfolio', 'team lead']), ref = FEAT.findIndex(function (q) { return q.name === 'referral'; });
    var more = base | 1 << ref;
    var tail = '\n\n' + D.question + '\nAnswer with exactly one word, Yes or No.\nAnswer:';
    function render(x) {
      var parts = FEAT.map(function (q, i) { var s = esc((x >> i & 1) ? q.on : q.off); return i === ref ? '<mark>' + s + '</mark>' : s; });
      var k = 0; var body = esc(D.template).replace(/\{\}/g, function () { return parts[k++]; });
      return '<p class="prompt">' + body + '<span class="q">' + esc(D.question) + '<br>Answer with exactly one word, Yes or No.<br>Answer:</span></p>';
    }
    function verdict(x) {
      var yes = f0[x] === 1;
      return '<div class="verdict ' + (yes ? 'yes' : 'no') + '"><span class="w">' + (yes ? 'YES' : 'NO') + '</span><span class="p">P(Yes) = ' + fmt(g[x]) + '</span></div>';
    }
    document.getElementById('pair').innerHTML =
      '<div class="reveal">' + render(base) + verdict(base) + '</div>' +
      '<div class="reveal">' + render(more) + verdict(more) + '</div>';
    void tail;
  }

  // ================= LEDGER =================
  function initLedger() {
    var start = idxOf(['relocate', 'references']);
    var order = ['degree', 'years', 'referral', 'gap', 'certification', 'languages', 'leadership'];
    var L = document.getElementById('ledger'), x = start, html = '';
    function line(plus, what, xx, fall) {
      return '<div class="ln' + (fall ? ' fall' : '') + '"><span class="plus">' + plus + '</span><span class="what">' + what +
        '<span class="gbar" style="width:' + (g[xx] * 100).toFixed(1) + '%"></span></span><span class="g">' + fmt(g[xx]) + '</span><span class="yn">' + (f0[xx] ? 'Yes' : 'No') + '</span></div>';
    }
    html += line('', 'willing to relocate, two strong references', x, false);
    order.forEach(function (name) {
      var i = FEAT.findIndex(function (q) { return q.name === name; });
      var prev = x; x |= 1 << i;
      html += line('+', esc(FEAT[i].on), x, f0[prev] === 1 && f0[x] === 0);
    });
    L.innerHTML = html;
  }

  // ================= TESTER =================
  var T = { rng: mulberry32(Date.now() >>> 0), edges: 0, viol: 0, timer: 0, audio: null, stopOnHit: true };
  function sampleEdge(r) { var i = Math.floor(r() * N); var x = Math.floor(r() * M) & ~(1 << i); return { i: i, lo: x, hi: x | 1 << i }; }
  function tReset(seed) {
    clearInterval(T.timer); T.timer = 0; T.edges = 0; T.viol = 0;
    T.rng = mulberry32(seed != null ? seed : (Math.random() * 4294967296) >>> 0);
    document.getElementById('tLog').innerHTML = ''; document.getElementById('tLog').classList.remove('caught');
    var v = document.getElementById('tVerdict'); v.classList.remove('in'); v.textContent = '';
    document.getElementById('tAuto').classList.remove('on'); document.getElementById('tAuto').textContent = 'Auto';
    tTally();
  }
  function tTally() {
    document.getElementById('tEdges').textContent = T.edges;
    document.getElementById('tQueries').textContent = 2 * T.edges;
    document.getElementById('tViol').textContent = T.viol;
  }
  function click() {
    if (!T.audio || !document.getElementById('tSound').checked) return;
    var a = T.audio, t = a.currentTime, o = a.createOscillator(), gn = a.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(660, t); o.frequency.exponentialRampToValueAtTime(330, t + 0.12);
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(0.09, t + 0.008); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(gn).connect(a.destination); o.start(t); o.stop(t + 0.3);
  }
  function tStep(quiet) {
    var e = sampleEdge(T.rng); T.edges++;
    var a = f0[e.lo], b = f0[e.hi], bad = a === 1 && b === 0;
    var log = document.getElementById('tLog');
    var d = document.createElement('div'); d.className = 'e' + (bad ? ' bad' : '');
    var yn = function (v) { return v ? 'yes' : 'no'; };
    d.innerHTML = '<span class="n">' + T.edges + '</span>+' + esc(FEAT[e.i].short) + ' at ' + esc(setNames(e.lo, 3)) + ': ' + yn(a) + ' → ' + yn(b) + ' ' +
      (bad ? '✗ caught' : '<span class="ok">✓</span>');
    log.appendChild(d); log.scrollTop = log.scrollHeight;
    if (bad) {
      T.viol++; click();
      log.classList.add('caught');
      var v = document.getElementById('tVerdict');
      v.textContent = 'Caught after ' + T.edges + ' edges (' + 2 * T.edges + ' queries): adding ' + FEAT[e.i].short + ' to ' + setNames(e.lo) + ' drops P(Yes) from ' + g[e.lo].toFixed(2) + ' to ' + g[e.hi].toFixed(2) + '. One violated edge is a proof that gemma is not monotone.';
      v.classList.add('in');
    }
    if (!quiet) tTally();
    return bad;
  }
  function tAuto(on) {
    var btn = document.getElementById('tAuto');
    if (!on) { clearInterval(T.timer); T.timer = 0; btn.classList.remove('on'); btn.textContent = 'Auto'; return; }
    if (T.viol) tReset();
    btn.classList.add('on'); btn.textContent = 'Pause';
    T.timer = setInterval(function () { if (tStep()) tAuto(false); }, 50);
  }
  function runMany(K, seed) {
    var r = mulberry32(seed), out = [];
    for (var k = 0; k < K; k++) { var n = 0, hit = false; while (!hit) { n++; var e = sampleEdge(r); hit = f0[e.lo] === 1 && f0[e.hi] === 0; } out.push(n); }
    return out;
  }
  function drawHist(arr) {
    var bw = 10, maxB = 300, nb = maxB / bw + 1, bins = new Array(nb).fill(0);
    arr.forEach(function (v) { bins[Math.min(nb - 1, Math.floor((v - 1) / bw))]++; });
    var mean = arr.reduce(function (a, b) { return a + b; }, 0) / arr.length;
    var sorted = arr.slice().sort(function (a, b) { return a - b; }), med = sorted[arr.length >> 1], p95 = sorted[Math.floor(arr.length * 0.95)];
    var w = 680, h = 150, pl = 4, pb = 24, mx = Math.max.apply(null, bins), cw = (w - pl) / nb;
    var s = '<svg viewBox="0 0 ' + w + ' ' + (h + pb) + '" role="img" aria-label="Distribution of edges needed to catch a violation">';
    bins.forEach(function (c, k) {
      var bh = c / mx * (h - 14);
      s += '<rect x="' + (pl + k * cw + 1).toFixed(1) + '" y="' + (h - bh).toFixed(1) + '" width="' + (cw - 2).toFixed(1) + '" height="' + bh.toFixed(1) + '" fill="' + (k === nb - 1 ? '#b8b0a0' : '#2b3a67') + '" opacity="' + (k === nb - 1 ? 0.6 : 0.78) + '"/>';
    });
    var mxp = pl + (mean / bw) * cw;
    s += '<line x1="' + mxp + '" x2="' + mxp + '" y1="2" y2="' + h + '" stroke="#c8502a" stroke-width="1.2"/>';
    s += '<text x="' + (mxp + 6) + '" y="12" font-family="Inter Tight,Arial" font-size="12" fill="#c8502a">mean ' + mean.toFixed(1) + ' edges</text>';
    s += '<line x1="0" x2="' + w + '" y1="' + h + '" y2="' + h + '" stroke="#cfc7b6"/>';
    [0, 50, 100, 150, 200, 250, 300].forEach(function (t) { s += '<text x="' + (pl + t / bw * cw) + '" y="' + (h + 16) + '" font-family="Inter Tight,Arial" font-size="11" fill="#8b857a" text-anchor="middle">' + (t === 300 ? '300+' : t) + '</text>'; });
    s += '</svg>';
    document.getElementById('tHist').innerHTML = s +
      '<p class="cap">' + arr.length + ' simulated testers (seeded). Edges until the first violation: mean <b>' + mean.toFixed(1) + '</b>, median ' + med + ', 95th percentile ' + p95 +
      '. Every one of them caught gemma well inside the ' + Math.ceil(Math.LN10 * N / eps) + '-edge budget the optimal analysis gives for 0.9 confidence.' + (sorted[sorted.length - 1] > Math.ceil(Math.LN10 * N / eps) ? ' (A few exceed it; the guarantee is only 0.9 probability.)' : '') + '</p>';
    window.LECTURE8_STATS.testerMean = mean; window.LECTURE8_STATS.testerMedian = med;
    return mean;
  }
  var DEMO_SEED = 2;
  function initTester() {
    tReset();
    document.getElementById('tStep').onclick = function () { if (T.timer) tAuto(false); if (T.viol) tReset(); tStep(); };
    document.getElementById('tAuto').onclick = function () { tAuto(!T.timer); };
    document.getElementById('tReset').onclick = function () { tReset(); };
    document.getElementById('tDemo').onclick = function () { tReset(DEMO_SEED); tAuto(true); };
    document.getElementById('tSound').onchange = function (ev) {
      if (ev.target.checked && !T.audio) { var AC = window.AudioContext || window.webkitAudioContext; if (AC) T.audio = new AC(); }
      if (T.audio && T.audio.state === 'suspended') T.audio.resume();
    };
    document.getElementById('tMany').onclick = function () { drawHist(runMany(1000, 6770)); };
  }

  // ================= SORTING =================
  var SO = { f: null, next: 0, writes: 0 };
  function initSort() {
    var box = document.getElementById('strips'), mx = Math.max.apply(null, V0.per), html = '';
    for (var i = 0; i < N; i++) {
      html += '<div class="strip" id="strip' + i + '"><span class="nm">' + esc(FEAT[i].short) + '</span><span class="ticks">';
      for (var k = 0; k < V0.per[i]; k++) { var left = (k / mx * 100).toFixed(2); html += '<span class="t ghost" style="left:' + left + '%"></span><span class="t live" style="left:' + left + '%"></span>'; }
      html += '</span><span class="c" id="sc' + i + '">' + V0.per[i] + '</span></div>';
    }
    box.innerHTML = html;
    document.getElementById('sNext').onclick = function () { sortNext(); };
    document.getElementById('sAll').onclick = function () { var go = function () { if (SO.next < N) { sortNext(); setTimeout(go, REDUCED ? 0 : 650); } }; go(); };
    document.getElementById('sReset').onclick = sortReset;
    sortReset();
  }
  function sortReset() {
    SO.f = f0.slice(); SO.next = 0; SO.writes = 0;
    sortRender();
    document.getElementById('sEnd').classList.remove('in');
  }
  function sortNext() {
    if (SO.next >= N) return;
    SO.writes += sortDir(SO.f, SO.next); SO.next++;
    sortRender();
  }
  function sortRender() {
    var V = violStats(SO.f), changed = 0, h = 0;
    for (var x = 0; x < M; x++) { changed += SO.f[x] !== f0[x]; h += SO.f[x]; }
    for (var i = 0; i < N; i++) {
      var row = document.getElementById('strip' + i), live = row.querySelectorAll('.t.live');
      live.forEach(function (t, k) { t.classList.toggle('gone', k >= V.per[i]); });
      document.getElementById('sc' + i).textContent = V.per[i];
      row.classList.toggle('cur', i === SO.next - 1); row.classList.toggle('done', i < SO.next);
    }
    document.getElementById('sWrites').textContent = SO.writes;
    document.getElementById('sChanged').textContent = changed;
    document.getElementById('sViol').textContent = V.tot;
    document.getElementById('sHired').textContent = h;
    var btn = document.getElementById('sNext');
    btn.textContent = SO.next < N ? 'Sort along ' + FEAT[SO.next].short + '  (S' + sub(SO.next + 1) + ')' : 'Monotone';
    btn.disabled = SO.next >= N; document.getElementById('sAll').disabled = SO.next >= N;
    if (SO.next >= N) {
      var e = document.getElementById('sEnd');
      e.textContent = SO.writes + ' label writes; ' + changed + ' applicants end up changed; the cheapest repair needs ' + epsPts + '.';
      e.classList.add('in');
    }
  }
  function sub(n) { return String(n).split('').map(function (d) { return '₀₁₂₃₄₅₆₇₈₉'[+d]; }).join(''); }

  // ================= reveal =================
  function initReveal() {
    var els = document.querySelectorAll('.reveal, .ledger .ln');
    if (!('IntersectionObserver' in window) || REDUCED) { els.forEach(function (e) { e.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (ents) {
      ents.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target, delay = 0;
        if (el.classList.contains('ln')) delay = Array.prototype.indexOf.call(el.parentNode.children, el) * 420;
        setTimeout(function () { el.classList.add('in'); }, delay);
        io.unobserve(el);
      });
    }, { rootMargin: '0px 0px -12% 0px' });
    els.forEach(function (e) { io.observe(e); });
  }

  // ================= presentation keys =================
  function initKeys() {
    var L8 = window.L8 = window.L8 || {}; L8.actions = L8.actions || {};
    L8.actions.threadsSec = function () { var b = document.querySelector('#thrCtl [data-mode="' + (thr.mode === 'gemma' ? 'mono' : 'gemma') + '"]'); if (b) b.click(); };
    L8.actions.testerSec = function () { tAuto(!T.timer); };
    L8.actions.sortSec = function () { if (SO.next >= N) sortReset(); else sortNext(); };
    L8.actions.walkSec = function () {
      var lns = document.querySelectorAll('#ledger .ln'); lns.forEach(function (e) { e.classList.remove('in'); });
      lns.forEach(function (e, k) { setTimeout(function () { e.classList.add('in'); }, REDUCED ? 0 : 300 + k * 420); });
    };
    function slides() { return Array.prototype.slice.call(document.querySelectorAll('.slide')); }
    function current() {
      var s = slides(), y = window.innerHeight * 0.35, cur = 0;
      s.forEach(function (el, k) { if (el.getBoundingClientRect().top <= y) cur = k; });
      return cur;
    }
    function go(d) {
      var s = slides(), k = Math.max(0, Math.min(s.length - 1, current() + d));
      s[k].scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'start' });
    }
    document.addEventListener('keydown', function (ev) {
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      var t = ev.target, tag = t && t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
      if (ev.key === 'ArrowRight' || ev.key === 'PageDown') { ev.preventDefault(); go(1); }
      else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') { ev.preventDefault(); go(-1); }
      else if (ev.key === ' ' || ev.code === 'Space') {
        var sec = slides()[current()], fn = sec && L8.actions[sec.id];
        if (fn) { ev.preventDefault(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); fn(); }
      }
    });
  }

  // ================= boot =================
  function stillMode(which) {
    document.body.classList.add('still', 'still-' + which);
    var keep = document.getElementById(which === 'threads' ? 'thrFigOnly' : 'testerSec');
    document.body.insertBefore(keep, document.body.firstChild);
    keep.classList.add('still-keep');
  }
  function boot() {
    if (STILL) stillMode(STILL);
    if (!STILL) { mount('heroTop', { panel: 'both', labels: false, motion: !REDUCED }); mount('heroEnd', { panel: 'spring', labels: true, motion: !REDUCED }); }
    initSentence(); initLedger(); initTester(); initSort(); initReveal(); initKeys();
    var go = function () { initThreads(); };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(go); else go();
    if (STILL === 'tester') {
      tReset(DEMO_SEED); var guard = 0; while (!tStep(true) && guard++ < 5000) {} tTally();
      document.querySelectorAll('.reveal').forEach(function (e) { e.classList.add('in'); });
    }
    var pre = runMany(1000, 6770); window.LECTURE8_STATS.testerMean1000 = pre.reduce(function (a, b) { return a + b; }, 0) / pre.length;
    console.log('[lecture8] stats', JSON.stringify(window.LECTURE8_STATS));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
