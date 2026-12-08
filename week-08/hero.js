/* "The Snowline" — hero artwork for the Lecture 8 monotonicity explainer.
 *
 * Two flat, frontal woodblock-style views of the same mountain:
 *   Winter            — snow above one clean, ragged-but-unbroken snowline (a monotone function).
 *   A Strange Spring  — the same total snow area, rearranged: a high sunlit shoulder is bare
 *                       rock, and a tongue of snow lingers low in a shaded gully.
 *
 * API:  window.mountHero(el, { panel: 'both'|'winter'|'spring', labels: false|true,
 *                              motion: true, controls: true, fonts: true })
 *       returns { el, svg, areas, pause(), play(), destroy() }
 * URL:  ?still=1 forces motion:false and hides the pause control (for screenshots).
 *
 * Snow areas are computed with the shoelace formula on the sampled snow polygons; the
 * spring snowline is shifted (bisection) until its area matches winter's.
 */
(function () {
  'use strict';

  var W = 800, H = 1000;                       // one print, panel units
  var NS = 'http://www.w3.org/2000/svg';

  var C = {
    paper: '#ecdcb8',
    paperDeep: '#e2cc9f',
    indigo: '#22405f',
    indigoPale: '#8d9fb2',
    snow: '#f5f0e5',
    snowShade: '#c3cbd1',
    sumi: '#1f1c19',
    sage: '#7c8a5c',
    sageDeep: '#3d4a3c',
    front: '#2f3b36',
    lake: '#93a5b4',
    forest: '#5d6b45',
    ochre: '#bb8f50',
    vermilion: '#c25a3c',
    graphite: '#4c4943'
  };

  /* ---------------- deterministic helpers ---------------- */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // 1-D value noise, piecewise linear between seeded knots (gives angular, cut-wood edges)
  function noise1(seed, step) {
    var r = rng(seed), knots = [];
    for (var i = 0; i < 400; i++) knots.push(r() * 2 - 1);
    return function (x) {
      var u = (x + 200) / step, i = Math.floor(u), f = u - i;
      i = ((i % 399) + 399) % 399;
      return knots[i] * (1 - f) + knots[i + 1] * f;
    };
  }

  /* ---------------- hand-authored silhouette (cubic beziers) ---------------- */
  // Asymmetric peak leaning left, steep shaded west face, long sunlit shoulder to the east.
  var RIDGE = [
    [-20, 650],
    [40, 636, 105, 610, 150, 572],
    [180, 548, 205, 520, 228, 482],
    [252, 440, 285, 352, 314, 284],
    [328, 252, 340, 226, 351, 210],
    [355, 205, 360, 204, 364, 208],      // the summit nick
    [380, 224, 392, 246, 404, 262],
    [424, 290, 448, 322, 474, 344],
    [498, 362, 522, 368, 550, 372],      // shoulder, nearly flat
    [574, 376, 592, 384, 606, 398],
    [632, 426, 664, 486, 700, 534],
    [736, 582, 776, 608, 820, 622]
  ];

  function sampleBeziers(segs, n) {
    var pts = [[segs[0][0], segs[0][1]]], p0 = segs[0];
    for (var s = 1; s < segs.length; s++) {
      var c = segs[s], x0 = pts[pts.length - 1][0], y0 = pts[pts.length - 1][1];
      for (var k = 1; k <= n; k++) {
        var t = k / n, u = 1 - t;
        pts.push([
          u * u * u * x0 + 3 * u * u * t * c[0] + 3 * u * t * t * c[2] + t * t * t * c[4],
          u * u * u * y0 + 3 * u * u * t * c[1] + 3 * u * t * t * c[3] + t * t * t * c[5]
        ]);
      }
    }
    return pts;
  }
  function bezPath(segs) {
    var d = 'M' + segs[0][0] + ' ' + segs[0][1];
    for (var s = 1; s < segs.length; s++) d += 'C' + segs[s].join(' ');
    return d;
  }
  // y(x) lookup on an x-monotone polyline
  function yOf(pts) {
    return function (x) {
      if (x <= pts[0][0]) return pts[0][1];
      for (var i = 1; i < pts.length; i++) {
        if (pts[i][0] >= x) {
          var a = pts[i - 1], b = pts[i], f = (x - a[0]) / ((b[0] - a[0]) || 1);
          return a[1] + f * (b[1] - a[1]);
        }
      }
      return pts[pts.length - 1][1];
    };
  }
  var ridgePts = sampleBeziers(RIDGE, 40);
  var ridgeY = yOf(ridgePts);

  /* ---------------- snowlines ---------------- */
  // Gullies (x, half-width, depth): where melt-water channels carry snow down as drips.
  var GULLIES = [
    { x: 200, w: 8, d: 26 },
    { x: 262, w: 6, d: 22 },
    { x: 291, w: 16, d: 84 },    // the shaded west gully (spring tongue lives here)
    { x: 352, w: 6, d: 20 },
    { x: 390, w: 14, d: 66 },
    { x: 426, w: 7, d: 30 },
    { x: 490, w: 5, d: 18 },
    { x: 522, w: 13, d: 58 },
    { x: 556, w: 5, d: 16 },
    { x: 604, w: 6, d: 24 },
    { x: 640, w: 11, d: 40 }
  ];
  function dripProfile(x, g) {
    var u = Math.abs(x - g.x) / g.w;
    if (u >= 1) return 0;
    return g.d * Math.pow(1 - u, 1.6);
  }
  function makeSnowline(opts) {
    var nA = noise1(opts.seed, 7), nB = noise1(opts.seed + 11, 23), nC = noise1(opts.seed + 29, 3);
    return function (x) {
      // base altitude: a touch higher on the sunlit east side
      var y = opts.base + (x - 400) * opts.tilt;
      y += 9 * nB(x) + 5 * nA(x) + 2.2 * nC(x);
      for (var i = 0; i < GULLIES.length; i++) if (i !== opts.skip) y += dripProfile(x, GULLIES[i]);
      if (opts.extra) y += opts.extra(x);
      return y + (opts.shift || 0);
    };
  }

  // Spring: snow tongue down the west gully, bare notch on the sunlit shoulder.
  function springTongue(x) {
    // old snow lingering down the shaded west gully: a broad ragged tongue with a blunt foot
    var c = 290, w = 30, u = Math.abs(x - c) / w;
    if (u >= 1) return 0;
    var n = noise1(77, 3)(x), n2 = noise1(78, 8)(x);
    var env = 1 - Math.pow(u, 2.6);
    return Math.max(0, (170 + 12 * n2) * env + 8 * n);
  }
  var bareNoise = noise1(431, 6), bareNoise2 = noise1(97, 19);
  function bareDepth(x) {          // how far below the ridge the bare rock reaches
    var a = 448, b = 640;
    if (x <= a || x >= b) return 0;
    var u = (x - a) / (b - a);
    var env = Math.pow(Math.sin(Math.PI * u), 0.55);
    return Math.max(0, env * (62 + 10 * bareNoise2(x)) + 5 * bareNoise(x));
  }

  /* ---------------- snow polygons + shoelace ---------------- */
  function shoelace(poly) {
    var s = 0;
    for (var i = 0, n = poly.length; i < n; i++) {
      var a = poly[i], b = poly[(i + 1) % n];
      s += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(s) / 2;
  }
  function snowPolys(snowY, topY) {
    var dx = 1.5, polys = [], run = null;
    for (var x = -20; x <= 820; x += dx) {
      var t = topY(x), s = snowY(x);
      if (s > t + 0.01) {
        if (!run) run = [];
        run.push([x, t, s]);
      } else if (run) { polys.push(run); run = null; }
    }
    if (run) polys.push(run);
    return polys.filter(function (r) { return r.length > 2; }).map(function (r) {
      var top = r.map(function (p) { return [p[0], p[1]]; });
      var bot = r.map(function (p) { return [p[0], p[2]]; }).reverse();
      return top.concat(bot);
    });
  }
  function areaOf(polys) { return polys.reduce(function (s, p) { return s + shoelace(p); }, 0); }

  var GEO = null;
  function geometry() {
    if (GEO) return GEO;
    var winterLine = makeSnowline({ seed: 5, base: 492, tilt: -0.07 });
    var winter = snowPolys(winterLine, ridgeY);
    var aW = areaOf(winter);

    var springTop = function (x) { return ridgeY(x) + bareDepth(x); };
    function springLine(shift) {
      return makeSnowline({ seed: 19, base: 492, tilt: -0.07, extra: springTongue, shift: shift, skip: 2 });
    }
    var lo = -80, hi = 80, shift = 0, spring, aS;
    for (var it = 0; it < 50; it++) {           // bisection: more shift => more snow
      shift = (lo + hi) / 2;
      spring = snowPolys(springLine(shift), springTop);
      aS = areaOf(spring);
      if (aS > aW) hi = shift; else lo = shift;
    }
    // bare rock patch polygon (ridge to ridge+depth over the shoulder)
    var bare = [], bareBot = [];
    for (var x = 448; x <= 640; x += 1.5) {
      bare.push([x, ridgeY(x) - 2]);
      bareBot.push([x, ridgeY(x) + bareDepth(x)]);
    }
    bare = bare.concat(bareBot.reverse());
    GEO = {
      winter: winter, spring: spring, bare: bare,
      areas: { winter: aW, spring: aS, springShift: shift, ratio: aS / aW, bareRock: shoelace(bare) }
    };
    return GEO;
  }

  /* ---------------- svg helpers ---------------- */
  function el(name, attrs, parent) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function polyD(p) {
    var d = 'M' + p[0][0].toFixed(1) + ' ' + p[0][1].toFixed(1);
    for (var i = 1; i < p.length; i++) d += 'L' + p[i][0].toFixed(1) + ' ' + p[i][1].toFixed(1);
    return d + 'Z';
  }
  // smooth path through points (Catmull-Rom -> cubic)
  function smoothD(pts, closed) {
    var d = 'M' + pts[0][0] + ' ' + pts[0][1], n = pts.length;
    for (var i = 0; i < n - (closed ? 0 : 1); i++) {
      var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      if (!closed) { if (i === 0) p0 = p1; if (i === n - 2) p3 = p2; }
      d += 'C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ' ' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) +
        ' ' + (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ' ' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) +
        ' ' + p2[0] + ' ' + p2[1];
    }
    return closed ? d + 'Z' : d;
  }

  /* ---------------- defs: woodblock texture filters ---------------- */
  function buildDefs(svg, id) {
    var defs = el('defs', {}, svg);
    defs.innerHTML =
      // edge wobble for colour blocks
      '<filter id="' + id + 'wob" x="-30" y="-30" width="860" height="1060" filterUnits="userSpaceOnUse">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="3" result="n"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" xChannelSelector="R" yChannelSelector="G"/></filter>' +
      // keyline: wobble + slight ink starvation
      '<filter id="' + id + 'ink" x="-30" y="-30" width="860" height="1060" filterUnits="userSpaceOnUse">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="8" result="n"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="n" scale="2.2" xChannelSelector="R" yChannelSelector="G" result="d"/>' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="2" result="g"/>' +
      '<feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 2.1" result="ga"/>' +
      '<feComposite in="d" in2="ga" operator="in"/></filter>' +
      // wood grain: turbulence stretched along x
      '<filter id="' + id + 'grain" x="0" y="0" width="800" height="1000" filterUnits="userSpaceOnUse">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.0025 0.065" numOctaves="3" seed="12" result="n"/>' +
      '<feColorMatrix in="n" type="matrix" values="0 0 0 0 0.16  0 0 0 0 0.11  0 0 0 0 0.06  0 0 0 -3.2 1.75"/></filter>' +
      // paper fibre
      '<filter id="' + id + 'fibre" x="0" y="0" width="800" height="1000" filterUnits="userSpaceOnUse">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.55 0.9" numOctaves="2" seed="21" result="n"/>' +
      '<feColorMatrix in="n" type="matrix" values="0 0 0 0 0.35  0 0 0 0 0.28  0 0 0 0 0.18  0 0 0 -4 2.3"/></filter>' +
      // bokashi mask: gradient broken up by low-frequency turbulence
      '<filter id="' + id + 'boka" x="0" y="0" width="800" height="1000" filterUnits="userSpaceOnUse">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.006 0.011" numOctaves="2" seed="4" result="n"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="n" scale="22" xChannelSelector="R" yChannelSelector="G"/></filter>' +
      // pencil: grainy graphite
      '<filter id="' + id + 'pencil" x="-50" y="-50" width="900" height="1100" filterUnits="userSpaceOnUse">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="5" result="w"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="w" scale="1.6" xChannelSelector="R" yChannelSelector="G" result="d"/>' +
      '<feTurbulence type="fractalNoise" baseFrequency="1.3" numOctaves="1" seed="9" result="g"/>' +
      '<feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.6 1.55" result="ga"/>' +
      '<feComposite in="d" in2="ga" operator="in"/></filter>' +
      // gradients
      '<linearGradient id="' + id + 'sky" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + C.indigo + '" stop-opacity="0.95"/>' +
      '<stop offset="0.16" stop-color="' + C.indigo + '" stop-opacity="0.72"/>' +
      '<stop offset="0.34" stop-color="' + C.indigo + '" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="' + id + 'skyb" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + C.indigo + '" stop-opacity="0.5"/>' +
      '<stop offset="0.42" stop-color="' + C.indigo + '" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="' + id + 'body" gradientUnits="userSpaceOnUse" x1="0" y1="330" x2="0" y2="760">' +
      '<stop offset="0" stop-color="#5b6b7a"/><stop offset="0.45" stop-color="#6f7c66"/>' +
      '<stop offset="1" stop-color="' + C.sage + '"/></linearGradient>' +
      '<linearGradient id="' + id + 'shd" gradientUnits="userSpaceOnUse" x1="0" y1="380" x2="0" y2="780">' +
      '<stop offset="0" stop-color="#435568"/><stop offset="0.5" stop-color="#4f5f5c"/><stop offset="1" stop-color="#66744f"/></linearGradient>' +
      '<linearGradient id="' + id + 'lit" gradientUnits="userSpaceOnUse" x1="0" y1="380" x2="0" y2="780">' +
      '<stop offset="0" stop-color="#a6966e"/><stop offset="0.5" stop-color="#939364"/><stop offset="1" stop-color="#7d8a5c"/></linearGradient>' +
      '<linearGradient id="' + id + 'mist" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + C.paper + '" stop-opacity="0.92"/>' +
      '<stop offset="0.45" stop-color="' + C.paper + '" stop-opacity="1"/>' +
      '<stop offset="1" stop-color="' + C.paper + '" stop-opacity="1"/></linearGradient>' +
      '<linearGradient id="' + id + 'dist" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + C.indigoPale + '"/><stop offset="1" stop-color="' + C.indigoPale + '" stop-opacity="0.15"/></linearGradient>' +
      '<clipPath id="' + id + 'frame"><rect x="0" y="0" width="800" height="1000"/></clipPath>' +
      '<clipPath id="' + id + 'mtn"><path d="' + bezPath(RIDGE) + 'L820 1000L-20 1000Z"/></clipPath>';
    return defs;
  }

  /* ---------------- scenery pieces ---------------- */
  // Spur (ridge) and gully lines, top -> bottom. Faces between them alternate lit (east-facing)
  // and shaded (west-facing); the sun is in the east (right).
  var LINES = {
    L:  [[-20, 600], [-20, 820]],
    SW: [[300, 306], [268, 420], [230, 520], [184, 640], [124, 820]],
    gW: [[328, 262], [308, 380], [290, 480], [272, 580], [252, 700], [232, 820]],
    S0: [[358, 200], [350, 300], [338, 400], [324, 500], [306, 620], [290, 820]],
    g0: [[398, 240], [394, 340], [391, 440], [388, 560], [384, 820]],
    S1: [[452, 318], [455, 400], [459, 500], [466, 620], [476, 820]],
    g1: [[506, 356], [513, 440], [523, 520], [538, 640], [556, 820]],
    S2: [[552, 366], [566, 440], [582, 520], [604, 640], [630, 820]],
    g2: [[606, 392], [622, 460], [640, 520], [668, 640], [700, 820]],
    S3: [[660, 470], [684, 540], [714, 640], [770, 820]],
    R:  [[820, 560], [820, 820]]
  };
  var FACES = [   // [left line, right line, lit?]
    ['L', 'SW', 0], ['SW', 'gW', 1], ['gW', 'S0', 0], ['S0', 'g0', 1], ['g0', 'S1', 0],
    ['S1', 'g1', 1], ['g1', 'S2', 0], ['S2', 'g2', 1], ['g2', 'S3', 0], ['S3', 'R', 1]
  ];
  function facePoly(a, b) {
    var A = LINES[a].slice(), B = LINES[b].slice().reverse();
    // lift the top ends well above the ridge so the mountain clip makes the edge
    A.unshift([A[0][0], A[0][1] - 260]);
    B.push([B[B.length - 1][0], B[B.length - 1][1] - 260]);
    return A.concat(B);
  }
  // sharp-ish polyline with a whisper of smoothing (cut wood, not vector curves)
  function lineD(pts) {
    var d = 'M' + pts[0][0] + ' ' + pts[0][1];
    for (var i = 1; i < pts.length; i++) d += 'L' + pts[i][0] + ' ' + pts[i][1];
    return d;
  }

  function treeline() {
    var r = rng(41), d = 'M-20 1000 L-20 ' + (ridgeY(-20) + 24), x = -20;
    while (x < 820) {
      var base = Math.max(ridgeY(x) + 26, 652 + 14 * Math.sin(x / 70) + 8 * Math.sin(x / 23 + 1));
      var h = 6 + r() * 9, w = 5 + r() * 5;
      d += 'L' + (x + w * 0.5).toFixed(1) + ' ' + (base - h).toFixed(1) + 'L' + (x + w).toFixed(1) + ' ' + base.toFixed(1);
      x += w;
    }
    return d + 'L820 1000Z';
  }
  function cedar(x, y, h, w) {
    // tall cryptomeria: serrated spire
    var d = 'M' + x + ' ' + (y - h), n = 7;
    for (var i = 1; i <= n; i++) {
      var yy = y - h + h * i / n * 0.92, ww = w * (0.25 + 0.75 * i / n);
      d += 'L' + (x + ww * 0.5).toFixed(1) + ' ' + yy.toFixed(1) + 'L' + (x + ww * 0.22).toFixed(1) + ' ' + (yy - h / n * 0.25).toFixed(1);
    }
    d += 'L' + (x + w * 0.5) + ' ' + y + 'L' + (x - w * 0.5) + ' ' + y;
    for (var j = n; j >= 1; j--) {
      var y2 = y - h + h * j / n * 0.92, w2 = w * (0.25 + 0.75 * j / n);
      d += 'L' + (x - w2 * 0.22).toFixed(1) + ' ' + (y2 - h / n * 0.25).toFixed(1) + 'L' + (x - w2 * 0.5).toFixed(1) + ' ' + y2.toFixed(1);
    }
    return d + 'Z';
  }
  function grove(seed, x0, x1, baseY, hMin, hMax) {
    var r = rng(seed), d = '', x = x0;
    while (x < x1) {
      var h = hMin + r() * (hMax - hMin);
      d += cedar(x, baseY(x) + 4, h, h * (0.26 + r() * 0.06));
      x += 9 + r() * 12;
    }
    return d;
  }

  var MID_HILL = 'M-20 818 C120 812 260 822 400 816 C540 810 680 820 820 814';  // far shore
  var FRONT_HILL = 'M-20 928 C80 908 170 904 250 916 C330 928 400 936 480 928 C580 918 660 902 730 906 C770 908 800 914 820 912';

  function buildPanel(svg, root, id, kind, geo, labels) {
    var g = el('g', { 'clip-path': 'url(#' + id + 'frame)' }, svg);

    // --- paper + sky
    el('rect', { x: 0, y: 0, width: W, height: H, fill: C.paper }, g);
    var skyG = el('g', { filter: 'url(#' + id + 'boka)' }, g);
    el('rect', { x: -60, y: -60, width: W + 120, height: H * 0.62, fill: 'url(#' + id + 'sky)' }, skyG);
    var breath = el('rect', { x: -60, y: -60, width: W + 120, height: H * 0.62, fill: 'url(#' + id + 'skyb)', opacity: 0.35, 'class': 'hero-breath' }, skyG);

    var colour = el('g', { filter: 'url(#' + id + 'wob)' }, g);
    // sun (the single vermilion accent)
    el('circle', { cx: 712, cy: 262, r: 27, fill: C.vermilion }, colour);

    // --- distant range (pale indigo, bokashi downward)
    el('path', {
      d: 'M-20 604 L18 584 L52 560 L84 566 L118 546 L150 556 L176 576 L210 600 L210 760 L-20 760 Z' +
        'M560 760 L600 600 L640 566 L676 538 L702 548 L734 526 L770 540 L800 534 L820 546 L820 760 Z',
      fill: 'url(#' + id + 'dist)'
    }, colour);

    // --- mountain body: faceted, lit vs shaded faces
    var ridgeD = bezPath(RIDGE);
    var body = el('g', { 'clip-path': 'url(#' + id + 'mtn)' }, colour);
    FACES.forEach(function (f) {
      el('path', { d: polyD(facePoly(f[0], f[1])), fill: 'url(#' + id + (f[2] ? 'lit' : 'shd') + ')', stroke: 'url(#' + id + (f[2] ? 'lit' : 'shd') + ')', 'stroke-width': 0.8 }, body);
    });

    // forested lower slopes: a serrated tree-line cut across the ribs
    el('path', { d: treeline(), fill: C.forest }, body);

    // bare rock (spring): warm exposed stone on the sunlit shoulder
    if (kind === 'spring') el('path', { d: polyD(geo.bare), fill: C.ochre }, colour);

    // --- snow, with blue-grey shade on the west-facing faces
    var polys = kind === 'winter' ? geo.winter : geo.spring;
    var snowD = polys.map(polyD).join('');
    var cp = el('clipPath', { id: id + kind + 'snowclip' }, root.querySelector('defs'));
    el('path', { d: snowD }, cp);
    el('path', { d: snowD, fill: C.snow }, colour);
    var shadeG = el('g', { 'clip-path': 'url(#' + id + kind + 'snowclip)' }, colour);
    FACES.forEach(function (f) { if (!f[2]) el('path', { d: polyD(facePoly(f[0], f[1])), fill: C.snowShade }, shadeG); });

    // --- mist band (flat, hard top edge like a cut block, bokashi below)
    el('path', {
      d: 'M-20 742 C90 734 200 746 330 738 C470 730 620 744 820 734 L820 840 L-20 840 Z',
      fill: 'url(#' + id + 'mist)'
    }, colour);

    // --- far shore with cedar groves, then a still lake
    var midY = function () { return 818; };
    el('path', { d: MID_HILL + 'L820 846 L-20 846 Z', fill: C.sageDeep }, colour);
    el('path', { d: grove(7, 578, 810, midY, 30, 64) + grove(9, -10, 122, midY, 26, 52) + grove(13, 300, 360, midY, 16, 26), fill: C.sageDeep }, colour);
    el('path', { d: 'M-20 842 L820 838 L820 1000 L-20 1000 Z', fill: C.lake }, colour);
    var waves = el('g', { stroke: C.snow, 'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: 0.8 }, colour);
    [[60, 862, 120], [300, 870, 160], [560, 858, 90], [150, 888, 70], [470, 894, 130], [680, 882, 80], [250, 908, 110]]
      .forEach(function (w) { el('path', { d: 'M' + w[0] + ' ' + w[1] + 'h' + w[2] }, waves); });
    el('path', { d: FRONT_HILL + 'L820 1000 L-20 1000 Z', fill: C.front }, colour);


    // --- keylines (misregistered from the colour blocks)
    var key = el('g', { transform: 'translate(1.6,-1.1)', filter: 'url(#' + id + 'ink)', fill: 'none', stroke: C.sumi, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
    el('path', { d: ridgeD, 'stroke-width': 2.6 }, key);
    // short ridge strokes near the crest only, like a carver's economy
    [['S0', 3], ['S1', 2], ['S2', 2], ['SW', 2], ['S3', 2]].forEach(function (s) {
      var pts = LINES[s[0]].slice(0, s[1] + 1); pts[0] = [pts[0][0] + (pts[1][0] - pts[0][0]) * 0.15, pts[0][1] + (pts[1][1] - pts[0][1]) * 0.15];
      el('path', { d: lineD(pts), 'stroke-width': 1.2 }, key);
    });
    el('path', { d: 'M-20 843 L820 839', 'stroke-width': 1.3 }, key);
    el('path', { d: FRONT_HILL, 'stroke-width': 1.8 }, key);
    // repoussoir: a few tall cedars at the edges, cut in the dark block
    el('path', { d: cedar(22, 940, 250, 62) + cedar(66, 948, 196, 52) + cedar(104, 944, 150, 40) + cedar(-6, 944, 210, 56) +
      cedar(752, 930, 132, 36) + cedar(786, 934, 172, 46), fill: C.front, stroke: 'none' }, key);
    if (kind === 'spring') {
      [[[466, 346], [472, 366], [468, 380]], [[512, 366], [518, 388], [514, 404]], [[560, 372], [564, 396], [560, 412]], [[600, 390], [598, 410]]]
        .forEach(function (s) { el('path', { d: lineD(s), 'stroke-width': 1.1 }, key); });
    }

    // --- wood grain + paper fibre over everything
    el('rect', { x: 0, y: 0, width: W, height: H, filter: 'url(#' + id + 'grain)', opacity: 0.055, style: 'mix-blend-mode:multiply' }, g);
    el('rect', { x: 0, y: 0, width: W, height: H, filter: 'url(#' + id + 'fibre)', opacity: 0.10, style: 'mix-blend-mode:multiply' }, g);

    // --- border
    el('rect', { x: 1.5, y: 1.5, width: W - 3, height: H - 3, fill: 'none', stroke: C.sumi, 'stroke-width': 3, filter: 'url(#' + id + 'ink)' }, g);

    if (labels && kind === 'spring') buildLabels(g, id);
    return { g: g, breath: breath };
  }

  function buildLabels(g, id) {
    var L = el('g', { 'class': 'hero-labels', filter: 'url(#' + id + 'pencil)', fill: C.graphite, stroke: C.graphite }, g);
    var font = "'Caveat', 'Bradley Hand', 'Segoe Print', 'Noteworthy', cursive";
    function text(x, y, s, size, rot) {
      var t = el('text', { x: x, y: y, 'font-family': font, 'font-size': size || 30, stroke: 'none', transform: rot ? 'rotate(' + rot + ' ' + x + ' ' + y + ')' : null }, L);
      t.textContent = s; return t;
    }
    function lead(d, w) { el('path', { d: d, fill: 'none', 'stroke-width': w || 1.4, 'stroke-linecap': 'round' }, L); }
    // bare shoulder
    text(424, 128, 'no portfolio · PhD · 10 yrs ·', 30, -2);
    text(432, 162, 'referral · certs · team lead', 30, -2);
    text(462, 200, '→ rejected  (g = 0.02)', 31, -2);
    lead('M556 210 C553 260 548 310 545 352', 1.5);
    lead('M538 341 L545 354 L552 341', 1.3);
    // snow tongue (label sits in the mist band)
    text(164, 788, 'relocate · references  → hired  (g = 0.85)', 29, -1);
    lead('M318 762 C306 744 294 726 291 704', 1.5);
    lead('M284 713 L291 702 L297 714', 1.3);
  }
  function epsNote(svg, x, y, size) {
    var t = el('text', { x: x, y: y, 'text-anchor': 'middle', fill: C.graphite, 'font-size': size,
      'font-family': "'Caveat', 'Bradley Hand', 'Segoe Print', 'Noteworthy', cursive" }, svg);
    t.textContent = 'about one patch in eighteen would need re-snowing  (ε ≈ 0.055)';
  }

  /* ---------------- snowfall canvas ---------------- */
  function Snow(canvas, n, seed) {
    var r = rng(seed), flakes = [];
    for (var i = 0; i < n; i++) {
      flakes.push({
        x: r(), y: r(), size: 0.6 + Math.pow(r(), 2.2) * 2.0,
        vy: 0.010 + r() * 0.022,         // fraction of height per second
        sway: 4 + r() * 14, freq: 0.15 + r() * 0.35, phase: r() * 6.283,
        drift: (r() - 0.5) * 0.006, alpha: 0.55 + r() * 0.4
      });
    }
    this.canvas = canvas; this.flakes = flakes;
  }
  Snow.prototype.draw = function (t) {
    var c = this.canvas, ctx = c.getContext('2d'), w = c.width, h = c.height, dpr = c._dpr || 1;
    ctx.clearRect(0, 0, w, h);
    for (var i = 0; i < this.flakes.length; i++) {
      var f = this.flakes[i];
      var y = ((f.y + f.vy * t) % 1) * (h + 20) - 10;
      var x = (((f.x + f.drift * t) % 1 + 1) % 1) * w + Math.sin(f.phase + f.freq * t) * f.sway * dpr;
      ctx.globalAlpha = f.alpha;
      ctx.fillStyle = '#f6f1e6';
      ctx.beginPath();
      ctx.arc(x, y, f.size * dpr, 0, 6.283);
      ctx.fill();
    }
  };

  /* ---------------- mount ---------------- */
  var counter = 0;
  function ensureFonts() {
    if (document.getElementById('hero-fonts')) return;
    var l = document.createElement('link');
    l.id = 'hero-fonts'; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Caveat:wght@400;500&family=EB+Garamond:ital@0;1&display=swap';
    document.head.appendChild(l);
  }

  function mountHero(host, opts) {
    opts = opts || {};
    var panel = opts.panel || 'both';
    var labels = !!opts.labels;
    var still = /[?&]still=1/.test(location.search);
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var motion = opts.motion !== false && !still && !reduce;
    var controls = opts.controls !== false && !still;
    if (opts.fonts !== false) ensureFonts();

    var id = 'snl' + (++counter) + '-';
    var geo = geometry();
    host.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'snowline-hero';
    wrap.style.cssText = 'position:relative;width:100%;line-height:0;';
    host.appendChild(wrap);

    var vbW, vbH, places;
    var capY;
    if (panel === 'both') {
      vbW = 1920; vbH = 1080;
      var s = 0.9, pw = W * s, gap = 110, x0 = (vbW - 2 * pw - gap) / 2;
      places = [{ kind: 'winter', x: x0, y: 40, s: s, cap: 'Winter' },
                { kind: 'spring', x: x0 + pw + gap, y: 40, s: s, cap: 'A Strange Spring' }];
      capY = 40 + H * s + 56;
    } else {
      vbW = W + 80; vbH = H + (labels && panel === 'spring' ? 200 : 150);
      places = [{ kind: panel, x: 40, y: 40, s: 1, cap: panel === 'winter' ? 'Winter' : 'A Strange Spring' }];
      capY = 40 + H + 70;
    }
    var svg = el('svg', { viewBox: '0 0 ' + vbW + ' ' + vbH, width: '100%', role: 'img', 'aria-label': panel === 'both' ?
      'Two woodblock prints of the same mountain. Winter: snow above one clean snowline. A Strange Spring: the same amount of snow, but a high sunlit shoulder is bare while a tongue of snow lingers low in a gully.' :
      (panel === 'winter' ? 'Woodblock print of a mountain in winter with a single clean snowline.' : 'Woodblock print of the same mountain in a strange spring: bare high shoulder, low tongue of snow.') });
    svg.style.display = 'block';
    wrap.appendChild(svg);
    el('rect', { x: 0, y: 0, width: vbW, height: vbH, fill: '#efe6d2' }, svg);
    buildDefs(svg, id);

    var breaths = [];
    places.forEach(function (p) {
      var holder = el('g', { transform: 'translate(' + p.x + ',' + p.y + ') scale(' + p.s + ')' }, svg);
      var res = buildPanel(holder, svg, id, p.kind, geo, labels);
      breaths.push(res.breath);
      var t = el('text', {
        x: p.x + W * p.s / 2, y: capY, 'text-anchor': 'middle',
        'font-family': "'EB Garamond', Garamond, Georgia, serif", 'font-style': 'italic',
        'font-size': panel === 'both' ? 34 : 40, fill: '#3a352e', 'letter-spacing': '0.5'
      }, svg);
      t.textContent = p.cap;
      if (labels && p.kind === 'spring') epsNote(svg, p.x + W * p.s / 2, capY + (panel === 'both' ? 40 : 46), panel === 'both' ? 28 : 32);
    });

    // snowfall canvas
    var canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
    wrap.appendChild(canvas);
    var snow = new Snow(canvas, panel === 'both' ? 240 : 170, 1234);
    function size() {
      var r = wrap.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(r.width * dpr));
      canvas.height = Math.max(1, Math.round(r.height * dpr));
      canvas._dpr = dpr * (r.width / 1200);
      snow.draw(motionT);
    }
    var motionT = 37, last = null, raf = null, playing = motion;
    function frame(ts) {
      if (last != null) motionT += Math.min(0.1, (ts - last) / 1000);
      last = ts;
      snow.draw(motionT);
      var b = 0.5 - 0.5 * Math.cos(motionT * 2 * Math.PI / 20);   // ~20 s breath
      breaths.forEach(function (r) { r.setAttribute('opacity', (0.12 + 0.55 * b).toFixed(3)); });
      raf = requestAnimationFrame(frame);
    }
    function play() { if (raf == null) { playing = true; last = null; raf = requestAnimationFrame(frame); } if (btn) btn.setAttribute('aria-pressed', 'false'); }
    function pause() { playing = false; if (raf != null) cancelAnimationFrame(raf); raf = null; if (btn) btn.setAttribute('aria-pressed', 'true'); }
    var ro = window.ResizeObserver ? new ResizeObserver(size) : null;
    if (ro) ro.observe(wrap); else window.addEventListener('resize', size);
    size();

    var btn = null;
    if (controls && motion) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('aria-label', 'Pause or resume the falling snow');
      btn.setAttribute('aria-pressed', 'false');
      btn.style.cssText = 'position:absolute;right:6px;bottom:6px;width:22px;height:22px;padding:0;border:0;border-radius:50%;' +
        'background:transparent;color:#3a352e;opacity:0.18;cursor:pointer;line-height:0;transition:opacity .3s';
      btn.innerHTML = '<svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><rect x="5" y="4" width="3" height="12" fill="currentColor"/><rect x="12" y="4" width="3" height="12" fill="currentColor"/></svg>';
      btn.onmouseenter = btn.onfocus = function () { btn.style.opacity = '0.7'; };
      btn.onmouseleave = btn.onblur = function () { btn.style.opacity = '0.18'; };
      btn.onclick = function () { if (playing) pause(); else play(); };
      wrap.appendChild(btn);
    }
    if (motion) play();

    host.dataset.snowWinter = geo.areas.winter.toFixed(0);
    host.dataset.snowSpring = geo.areas.spring.toFixed(0);
    return {
      el: wrap, svg: svg, areas: geo.areas, play: play, pause: pause,
      destroy: function () { pause(); if (ro) ro.disconnect(); host.innerHTML = ''; }
    };
  }

  mountHero.geometry = geometry;
  window.mountHero = mountHero;
})();
