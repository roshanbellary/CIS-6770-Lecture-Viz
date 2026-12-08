/* Week 5 · Rankings in LLM-as-a-judge: the interactive figures.
 *
 * One engine draws the judge's tournament on 30 cities, and each figure uses it for one idea of the notes:
 *   tour    §5.1             the tournament, revealed one query at a time, and its cycles
 *   close   §5.2             ε-close: the best ranking we found, and the answers it gets wrong
 *   tester  §5.2, L. 5.2.2   the triangle tester, and what each clean triangle rules out
 *   qs      Proof of 5.2.3   the careful-pivot quicksort, run inside the graph
 *   pivot   Claim 5.2.4      which cities are valid pivots (degrees, and Markov on cycles)
 *   charge  Claim 5.2.5      every pair the quicksort gets wrong is a cycle through its pivot
 * Figures mount into <figure class="w5-fig" data-fig="..."><div class="w5-mount"></div>…</figure>.
 * Keys go to the figure under the pointer, else the one most in view.
 */
(function () {
"use strict";

/* ====================================================================== */
/* Data                                                                    */
/* ====================================================================== */
const DATA = window.JUDGE_DATA || null;
const FALLBACK = ["Shanghai","Dhaka","Istanbul","Mumbai","Lagos","Tokyo","Moscow","São Paulo","Cairo","Seoul",
  "Mexico City","New York","London","Hong Kong","Rio","Singapore","Bangkok","Nairobi","Sydney","Melbourne",
  "Dubai","Los Angeles","Berlin","Cape Town","Madrid","Buenos Aires","Toronto","Rome","Paris","Vienna"];
const CITIES = DATA ? DATA.cities : FALLBACK;
const N = CITIES.length;
const NP = N * (N - 1) / 2;
const IDS = [...Array(N).keys()];
const choose3 = n => n * (n - 1) * (n - 2) / 6;
const GAMMA = 6;                                                     // the γ > 5 of the Markov step
const TEST = { eps: 0.1, delta: 0.1 };
TEST.budget = Math.ceil(Math.log(1 / TEST.delta) / TEST.eps ** 2);   // t = ln(1/δ)/ε² = 231

const SVGNS = "http://www.w3.org/2000/svg";
function el(tag, attrs, parent, text) {
  const e = document.createElementNS(SVGNS, tag);
  if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}
function hel(tag, cls, inner) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (inner != null) e.innerHTML = inner;
  return e;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const pct = (x, d) => (100 * x).toFixed(d == null ? (x > 0 && x < 0.1 ? 1 : 0) : d) + "%";
const inv = order => { const p = new Array(order.length); order.forEach((v, k) => p[v] = k); return p; };
const newMat = v => Array.from({ length: N }, () => new Array(N).fill(v));
const pkey = (i, j) => i < j ? i * N + j : j * N + i;               // id of the unordered pair {i, j}
const f2 = p => p[0].toFixed(1) + "," + p[1].toFixed(1);
const plural = (n, w, ws) => `${n} ${n === 1 ? w : ws || w + "s"}`;
const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");

// fixed uniforms per pair, so raising the noise only ADDS flips
const U = (() => {
  const r = mulberry32(20261130), u = newMat(0);
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) u[i][j] = u[j][i] = r();
  return u;
})();

/* ====================================================================== */
/* Judges: the real one (gemma3:4b, both orders) or a noisy ranking         */
/* ====================================================================== */
const isCycB = (B, a, b, c) => B[a][b] === B[b][c] && B[b][c] === B[c][a];
const orientB = (B, a, b, c) => B[a][b] ? [a, b, c] : [a, c, b];

function backArcs(B, order) {
  let c = 0;
  for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) if (B[order[b]][order[a]]) c++;
  return c;
}
// the best ranking we can find: sort by wins, then move single cities to their best slot until nothing improves
function bestOrder(B, MARG) {
  const wins = IDS.map(i => B[i].filter(Boolean).length);
  const msum = IDS.map(i => MARG ? MARG[i].reduce((s, x) => s + x, 0) : 0);
  let o = IDS.slice().sort((a, b) => (wins[b] - wins[a]) || (msum[b] - msum[a]) || (a - b));
  for (let guard = 0, improved = true; improved && guard < 200; guard++) {
    improved = false;
    for (let k = 0; k < N; k++) {
      const x = o[k];
      const L = o.slice(0, k).concat(o.slice(k + 1));
      let cost = 0;
      for (const y of L) if (B[y][x]) cost++;
      let best = cost, bestP = 0;
      for (let p = 0; p < L.length; p++) {
        const y = L[p];
        cost += (B[x][y] ? 1 : 0) - (B[y][x] ? 1 : 0);
        if (cost < best) { best = cost; bestP = p + 1; }
      }
      let cur = 0;
      for (let p = 0; p < L.length; p++) { const y = L[p]; if (p < k ? B[x][y] : B[y][x]) cur++; }
      if (best < cur) { L.splice(bestP, 0, x); o = L; improved = true; }
    }
  }
  return o;
}
function countCyclic(B) {
  let trans = 0;
  for (let i = 0; i < N; i++) { const o = B[i].filter(Boolean).length; trans += o * (o - 1) / 2; }
  return choose3(N) - trans;
}
function allCycles(B) {
  const cs = [];
  for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) for (let c = b + 1; c < N; c++) if (isCycB(B, a, b, c)) cs.push(orientB(B, a, b, c));
  return cs;
}

let REAL_RANK = null;
const JUDGES = new Map();
function getJudge(kind, p) {
  if (kind === "real" && !DATA) kind = "sim";
  const key = kind === "real" ? "real" : "sim:" + p.toFixed(2);
  let J = JUDGES.get(key);
  if (J) return J;
  const B = newMat(false);
  let MARG = null;
  if (kind === "real") {
    MARG = newMat(0);
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const s = DATA.score[i][j], b = s > 0 || (s === 0 && i < j);
      B[i][j] = b; B[j][i] = !b; MARG[i][j] = s; MARG[j][i] = -s;
    }
  } else {                                   // the real judge's best ranking, each answer flipped with probability p
    const pos = inv(REAL_RANK || IDS);
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const b = (pos[i] < pos[j]) !== (U[i][j] < p);
      B[i][j] = b; B[j][i] = !b;
    }
  }
  const RANK = bestOrder(B, MARG);
  J = { key, kind, p, B, MARG, RANK, back: backArcs(B, RANK), cyc: countCyclic(B), layout: null, run: null };
  J.rho = J.cyc / choose3(N);
  JUDGES.set(key, J);
  return J;
}
if (DATA) REAL_RANK = getJudge("real", 0).RANK;
const layoutOf = J => J.layout || (J.layout = computeLayout(allCycles(J.B)));
const runOf = J => J.run || (J.run = runQuicksort(J.B));

/* ====================================================================== */
/* Scattered layout: each cycle's three cities close together, different    */
/* cycles apart, so the shaded triangles don't cross. Computed once per     */
/* judge from its full tournament, so nothing moves while you ask.         */
/* ====================================================================== */
const SB = { x0: 110, x1: 1290, y0: 100, y1: 740 };                 // where cities may sit (viewBox units)
const G1 = { x0: 120, x1: 1330, base: 630, hmax: 520, nr: 9 };      // the lined-up view
const FS = 18;                                                        // city names, viewBox units
const LH = FS * 0.62;                                                 // half the height of a name
const hyp = (x, y) => Math.sqrt(x * x + y * y);                       // Math.hypot is slow in V8
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
  const t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2, 0, 1);
  return hyp(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
const cross3 = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
function inTri(p, a, b, c) {
  const d1 = cross3(a, b, p), d2 = cross3(b, c, p), d3 = cross3(c, a, p);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}
const segCross = (a, b, c, d) => cross3(a, b, c) * cross3(a, b, d) < 0 && cross3(c, d, a) * cross3(c, d, b) < 0;
const lblW = i => CITIES[i].length * FS * 0.59 + 4;

function computeLayout(cycsAll) {
  const cycs = cycsAll.length > 40 ? [] : cycsAll;          // hundreds of cycles can't be pulled apart: just spread the cities
  const sp = new Set();
  for (const t of cycs) for (let k = 0; k < 3; k++) sp.add(pkey(t[k], t[(k + 1) % 3]));
  const springs = [...sp].map(key => [Math.floor(key / N), key % N]);
  const runs = [];
  for (let s = 0; s < (!cycs.length ? 1 : cycs.length <= 20 ? 8 : 3); s++) {
    const P = forceRun(s, springs, cycs);
    runs.push({ P, sc: layoutScore(P, springs, cycs), s });
  }
  runs.sort((a, b) => a.sc - b.sc);
  for (const run of runs.slice(0, cycs.length <= 20 ? 1 : 0)) run.sc = refine(run.P, springs, cycs, run.s);   // polish the best
  runs.sort((a, b) => a.sc - b.sc);
  return { P: runs[0].P, cycs };
}
// hill-climb on the score: nudge one city at a time, keep the move if nothing gets worse
function refine(P, springs, cycs, seed) {
  const r = mulberry32(31 + seed), onC = [...new Set(cycs.flat())];
  let cur = layoutScore(P, springs, cycs);
  const IT = 1000;
  for (let it = 0; it < IT; it++) {
    const v = onC.length && r() < 0.75 ? onC[Math.floor(r() * onC.length)] : Math.floor(r() * N);
    const step = 90 * (1 - it / IT) + 8, old = P[v];
    P[v] = [clamp(old[0] + (r() * 2 - 1) * step, SB.x0, SB.x1), clamp(old[1] + (r() * 2 - 1) * step, SB.y0, SB.y1)];
    const sc = layoutScore(P, springs, cycs);
    if (sc <= cur) cur = sc; else P[v] = old;
  }
  return cur;
}
function rectSeg(b, p, q) {
  if (Math.max(p[0], q[0]) < b[0] || Math.min(p[0], q[0]) > b[2] || Math.max(p[1], q[1]) < b[1] || Math.min(p[1], q[1]) > b[3]) return false;
  const inR = z => z[0] > b[0] && z[0] < b[2] && z[1] > b[1] && z[1] < b[3];
  if (inR(p) || inR(q)) return true;
  const c = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];
  for (let k = 0; k < 4; k++) if (segCross(p, q, c[k], c[(k + 1) % 4])) return true;
  return false;
}
function forceRun(seed, springs, cycs) {
  const r = mulberry32(7000 + 97 * seed);
  const W = SB.x1 - SB.x0, H = SB.y1 - SB.y0, k = Math.sqrt(W * H / N), R = 1.1 * k;
  const P = IDS.map(() => [SB.x0 + r() * W, SB.y0 + r() * H]);
  const IT = 300, DX = new Float64Array(N), DY = new Float64Array(N), CX = new Float64Array(cycs.length), CY = new Float64Array(cycs.length);
  const apart = [];                                                      // pairs of cycles with no city in common
  for (let a = 0; a < cycs.length; a++) for (let b = a + 1; b < cycs.length; b++) if (!cycs[b].some(v => cycs[a].includes(v))) apart.push([a, b]);
  const gx = (SB.x0 + SB.x1) / 2, gy = (SB.y0 + SB.y1) / 2;
  for (let it = 0; it < IT; it++) {
    const temp = 70 * (1 - it / IT) + 1;
    DX.fill(0); DY.fill(0);
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {        // short-range repulsion + room for names
      let dx = P[i][0] - P[j][0], dy = P[i][1] - P[j][1], d = hyp(dx, dy);
      if (d < 0.01) { dx = r() - 0.5; dy = r() - 0.5; d = hyp(dx, dy); }
      let f = 0;
      if (d < R) f += k * k / (d * d) * (1 - d / R);
      const e = (dx / 160) * (dx / 160) + (dy / 66) * (dy / 66);
      if (e < 1) f += 60 * (1 - e) / d;
      if (f) { DX[i] += dx * f; DY[i] += dy * f; DX[j] -= dx * f; DY[j] -= dy * f; }
    }
    for (const [i, j] of springs) {                                      // pull each cycle's cities together
      const dx = P[i][0] - P[j][0], dy = P[i][1] - P[j][1], d = hyp(dx, dy) || 1, f = 1.2 * (d - 195) / d;
      DX[i] -= dx * f; DY[i] -= dy * f; DX[j] += dx * f; DY[j] += dy * f;
    }
    for (let ci = 0; ci < cycs.length; ci++) {
      const t = cycs[ci], A = P[t[0]], Bp = P[t[1]], C = P[t[2]];
      const cx = CX[ci] = (A[0] + Bp[0] + C[0]) / 3, cy = CY[ci] = (A[1] + Bp[1] + C[1]) / 3;
      for (let v = 0; v < N; v++) {                                      // keep other cities out of each triangle
        if (v === t[0] || v === t[1] || v === t[2]) continue;
        const p = P[v], m = 48;
        if (p[0] < Math.min(A[0], Bp[0], C[0]) - m || p[0] > Math.max(A[0], Bp[0], C[0]) + m ||
            p[1] < Math.min(A[1], Bp[1], C[1]) - m || p[1] > Math.max(A[1], Bp[1], C[1]) + m) continue;
        const ins = inTri(p, A, Bp, C), de = Math.min(segDist(p, A, Bp), segDist(p, Bp, C), segDist(p, C, A));
        if (!ins && de >= m) continue;
        const dx = p[0] - cx, dy = p[1] - cy, d = hyp(dx, dy) || 1, push = 3 * (ins ? de + m : m - de), ux = dx / d * push, uy = dy / d * push;
        DX[v] += ux; DY[v] += uy;
        for (const u of t) { DX[u] -= ux / 3; DY[u] -= uy / 3; }
      }
    }
    for (const [a, b] of apart) {                                        // cycles with no city in common: keep apart
      const rad = (t, cx, cy) => Math.max(hyp(P[t[0]][0] - cx, P[t[0]][1] - cy), hyp(P[t[1]][0] - cx, P[t[1]][1] - cy), hyp(P[t[2]][0] - cx, P[t[2]][1] - cy));
      const need = rad(cycs[a], CX[a], CY[a]) + rad(cycs[b], CX[b], CY[b]) + 50;
      const dx = CX[a] - CX[b], dy = CY[a] - CY[b], d = hyp(dx, dy) || 1;
      if (d >= need) continue;
      const push = 2 * (need - d), ux = dx / d * push, uy = dy / d * push;
      for (const u of cycs[a]) { DX[u] += ux; DY[u] += uy; }
      for (const u of cycs[b]) { DX[u] -= ux; DY[u] -= uy; }
    }
    for (let i = 0; i < N; i++) {
      DX[i] += (gx - P[i][0]) * 0.035; DY[i] += (gy - P[i][1]) * 0.05;    // gentle pull off the walls
      const L = hyp(DX[i], DY[i]);
      if (L > 0) { const m = Math.min(L, temp); P[i][0] += DX[i] / L * m; P[i][1] += DY[i] / L * m; }
      P[i][0] = clamp(P[i][0], SB.x0, SB.x1); P[i][1] = clamp(P[i][1], SB.y0, SB.y1);
    }
  }
  return P;
}
// where each city's name goes: away from the cycles it is on, else below; flipped to stay inside the figure
function labelSpots(P, cycs) {
  return IDS.map(i => {
    const mine = cycs.filter(t => t.includes(i));
    let dx = 0, dy = 1;
    if (mine.length) {
      const c = [0, 1].map(k => mine.reduce((s, t) => s + (P[t[0]][k] + P[t[1]][k] + P[t[2]][k]) / 3, 0) / mine.length);
      dx = P[i][0] - c[0]; dy = P[i][1] - c[1]; const d = hyp(dx, dy) || 1; dx /= d; dy /= d;
    }
    const [x, y] = P[i], w = lblW(i);
    let anchor = Math.abs(dx) > 0.55 ? (dx > 0 ? "start" : "end") : "middle";
    if (anchor === "end" && x - 15 - w < 4) anchor = "start";
    if (anchor === "start" && x + 15 + w > 1396) anchor = "end";
    if (anchor === "middle") {
      const ly = y + (dy < 0 ? -(LH + 15) : LH + 15);
      return { x, y: ly, anchor, box: [x - w / 2, ly - LH, x + w / 2, ly + LH] };
    }
    const lx = x + (anchor === "start" ? 15 : -15), ly = y + dy * 6;
    return { x: lx, y: ly, anchor, box: anchor === "start" ? [lx, ly - LH, lx + w, ly + LH] : [lx - w, ly - LH, lx, ly + LH] };
  });
}
function layoutScore(P, springs, cycs) {
  let s = 0;
  for (let a = 0; a < springs.length; a++) for (let b = a + 1; b < springs.length; b++) {   // crossing cycle arrows
    const [i, j] = springs[a], [u, v] = springs[b];
    if (i === u || i === v || j === u || j === v) continue;
    if (segCross(P[i], P[j], P[u], P[v])) s += 10;
  }
  for (const t of cycs) for (let v = 0; v < N; v++) {                    // a city sitting on someone else's cycle
    if (t.includes(v)) continue;
    const [A, Bp, C] = t.map(x => P[x]);
    if (inTri(P[v], A, Bp, C)) s += 12;
    else if (Math.min(segDist(P[v], A, Bp), segDist(P[v], Bp, C), segDist(P[v], C, A)) < 30) s += 5;
  }
  for (const [i, j] of springs) s += Math.max(0, hyp(P[i][0] - P[j][0], P[i][1] - P[j][1]) - 235) / 15;   // compact cycles
  for (const t of cycs) {                                                // no slivers: a cycle should look like a triangle
    const [A, Bp, C] = t.map(x => P[x]);
    const per = hyp(A[0] - Bp[0], A[1] - Bp[1]) + hyp(Bp[0] - C[0], Bp[1] - C[1]) + hyp(C[0] - A[0], C[1] - A[1]);
    const ratio = Math.abs(cross3(A, Bp, C)) / 2 / (per * per || 1);   // 0.048 for an equilateral triangle
    if (ratio < 0.025) s += (0.025 - ratio) * 600;
  }
  const L = labelSpots(P, cycs);
  for (let i = 0; i < N; i++) {
    const b = L[i].box;
    for (let j = 0; j < N; j++) {
      if (i === j) continue;
      const c = L[j].box, x = P[j][0], y = P[j][1];
      if (i < j && b[0] < c[2] && c[0] < b[2] && b[1] < c[3] && c[1] < b[3]) s += 6;   // names overlapping
      if (b[0] < x + 10 && x - 10 < b[2] && b[1] < y + 10 && y - 10 < b[3]) s += 6;     // a name over a city
    }
    for (const [u, v] of springs) if (rectSeg(b, P[u], P[v])) s += 4;   // a name over a cycle's arrow
  }
  for (let i = 0; i < N; i++) {
    for (let j = i + 1; j < N; j++) if (hyp(P[i][0] - P[j][0], P[i][1] - P[j][1]) < 80) s += 3;
    if (Math.min(P[i][0] - SB.x0, SB.x1 - P[i][0], P[i][1] - SB.y0, SB.y1 - P[i][1]) < 15) s += 1;   // hugging the edge
  }
  return s;
}

/* ====================================================================== */
/* Careful-pivot quicksort (proof of Lemma 5.2.3)                          */
/* ====================================================================== */
// For a group W: degrees inside W, cycles through each city, and the pivots that meet both conditions of the Divide step.
function pivotInfo(B, W) {
  const m = W.length, idx = new Map(W.map((v, k) => [v, k]));
  const cyc = new Array(m).fill(0);
  let cW = 0;
  for (let a = 0; a < m; a++) for (let b = a + 1; b < m; b++) for (let c = b + 1; c < m; c++)
    if (isCycB(B, W[a], W[b], W[c])) { cW++; cyc[a]++; cyc[b]++; cyc[c]++; }
  const out = W.map(v => W.filter(u => u !== v && B[v][u]).length);   // cities of W that v beats
  const inn = W.map((v, k) => m - 1 - out[k]);                         // cities of W that beat v
  const avg = 3 * cW / m, cap = GAMMA * avg;                           // E[C(v,W)] = 3C(W)/|W|; cap 3γC(W)/|W|
  const elig = [];
  for (let k = 0; k < m; k++) if (out[k] >= m / 6 && inn[k] >= m / 6 && cyc[k] <= cap) elig.push(k);
  const bal = k => Math.min(out[k], inn[k]);
  const pick = list => list.slice().sort((a, b) => (bal(b) - bal(a)) || (cyc[a] - cyc[b]) || (W[a] - W[b]))[0];
  const fallback = elig.length === 0;
  const best = fallback ? pick([...Array(m).keys()]) : pick(elig);
  return { W, idx, cyc, out, inn, avg, cap, cW, elig: elig.map(k => W[k]), best: W[best], fallback };
}
function runQuicksort(B) {
  let order = IDS.slice(), segs = [{ start: 0, end: N }];
  const levels = [], split = newMat(-1), splitW = newMat(0);
  for (let guard = 0; guard < 60; guard++) {
    const lvl = { order: order.slice(), segs: segs.map(s => ({ ...s })) };
    levels.push(lvl);
    if (!lvl.segs.some(s => s.end - s.start > 1)) break;
    const nOrder = [], nSegs = [];
    for (const s of lvl.segs) {
      const W = order.slice(s.start, s.end);
      if (W.length <= 1) { nSegs.push({ start: nOrder.length, end: nOrder.length + W.length, from: s.from, side: s.side, placed: s.placed }); nOrder.push(...W); continue; }
      const info = pivotInfo(B, W), v = info.best, k = info.idx.get(v);
      s.pivot = v; s.info = info; s.pOut = info.out[k]; s.pIn = info.inn[k]; s.pCyc = info.cyc[k];
      const Lw = W.filter(x => x !== v && B[x][v]), Rw = W.filter(x => x !== v && B[v][x]);
      for (const x of Lw) for (const y of Rw) { split[x][y] = split[y][x] = v; splitW[x][y] = splitW[y][x] = W.length; }
      if (Lw.length) { nSegs.push({ start: nOrder.length, end: nOrder.length + Lw.length, from: v, side: "L" }); nOrder.push(...Lw); }
      nSegs.push({ start: nOrder.length, end: nOrder.length + 1, placed: true }); nOrder.push(v);
      if (Rw.length) { nSegs.push({ start: nOrder.length, end: nOrder.length + Rw.length, from: v, side: "R" }); nOrder.push(...Rw); }
    }
    order = nOrder; segs = nSegs;
  }
  let sumC = 0;                                                        // Σ_u |C(v_u, W_u)|
  for (const lvl of levels) for (const s of lvl.segs) if (s.pivot != null) sumC += s.pCyc;
  const wrong = [];                                                    // P(π): pairs in the wrong order, left to right
  for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) if (B[order[b]][order[a]]) wrong.push({ top: order[a], bot: order[b] });
  return { levels, split, splitW, final: order, sumC, wrong };
}

/* ====================================================================== */
/* Shared tooltip and keyboard routing                                     */
/* ====================================================================== */
let tip = null;
function showTip(e, html) {
  if (!tip) { tip = hel("div", "w5-tip"); tip.setAttribute("role", "tooltip"); document.body.appendChild(tip); }
  tip.innerHTML = html; tip.style.opacity = 1;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.min(e.clientX + 14, innerWidth - w - 8) + "px";
  tip.style.top = Math.min(e.clientY + 14, innerHeight - h - 8) + "px";
}
const hideTip = () => { if (tip) tip.style.opacity = 0; };

// Keys go to the figure under the pointer, else to the one last clicked while at least half of it is in view,
// so Space and the arrows still scroll the notes when you are just reading.
const FIGS = [];
let ptr = null, lastFig = null;
addEventListener("pointermove", e => { ptr = [e.clientX, e.clientY]; }, { passive: true });
addEventListener("pointerdown", e => { lastFig = FIGS.find(g => g.stage.contains(e.target)) || null; }, { passive: true });
function activeFig() {
  if (ptr) {
    const at = document.elementFromPoint(ptr[0], ptr[1]), f = at && FIGS.find(g => g.stage.contains(at));
    if (f) return f;
  }
  if (lastFig) {
    const r = lastFig.stage.getBoundingClientRect(), v = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
    if (v > Math.min(r.height, innerHeight) / 2) return lastFig;
  }
  return null;
}
document.addEventListener("keydown", e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.closest && e.target.closest("input, select, textarea")) return;
  const f = activeFig();
  if (f && f.key(e)) { e.preventDefault(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }
});

/* ====================================================================== */
/* Figure chrome: title, controls, stage, readout                          */
/* ====================================================================== */
function chrome(fig, cfg) {
  const mount = fig.querySelector(".w5-mount") || fig;
  const stage = hel("div", "w5-stage");
  const head = hel("div", "w5-head",
    `<div class="w5-headtext"><p class="w5-kicker">${cfg.kicker}</p><p class="w5-title">${cfg.title}</p>${cfg.sub ? `<p class="w5-sub">${cfg.sub}</p>` : ""}</div>`);
  const ctr = hel("div", "w5-controls");
  const jd = hel("div", "w5-judge",
    `<span class="w5-lab">Judge</span><div class="w5-seg" role="group" aria-label="Judge">` +
    `<button type="button" data-j="real" title="gemma3:4b asked “Which city would you prefer to live in?” for every pair, in both orders">gemma3:4b</button>` +
    `<button type="button" data-j="sim" title="the real judge’s best ranking, with each answer flipped at random">Noisy ranking</button></div>` +
    `<label class="w5-noise">flips <input type="range" min="0" max="0.3" step="0.01" value="0.1" aria-label="Probability of flipping each answer"> <span class="w5-nv">10%</span></label>`);
  ctr.appendChild(jd);
  const act = hel("div", "w5-actions"), btn = {};
  for (const a of cfg.actions || []) {
    const b = hel("button", "w5-btn" + (a.primary ? " is-primary" : ""), a.label + (a.kbd ? ` <kbd>${a.kbd}</kbd>` : ""));
    b.type = "button"; if (a.title) b.title = a.title;
    act.appendChild(b); btn[a.id] = b;
  }
  if (cfg.extra) act.appendChild(cfg.extra);
  if (act.childNodes.length) ctr.appendChild(act);
  head.appendChild(ctr);
  stage.appendChild(head);
  const body = hel("div", "w5-body");
  const svg = el("svg", { class: "w5-svg anim", role: "img", "aria-label": cfg.aria || cfg.title });
  body.appendChild(svg);
  stage.appendChild(body);
  let chart = null;
  if (cfg.chart) {
    const cw = hel("div", "w5-chartwrap");
    chart = el("svg", { class: "w5-chart", viewBox: "0 0 1000 214", role: "img", "aria-label": "How common cycles can still be after t triangles with no cycle" });
    cw.appendChild(chart); stage.appendChild(cw);
  }
  const ro = hel("div", "w5-readout"), msg = hel("div", "w5-msg"), stats = hel("div", "w5-stats");
  ro.append(msg, stats); stage.appendChild(ro);
  mount.appendChild(stage);
  return { stage, svg, chart, msg, stats, btn, jbtn: [...jd.querySelectorAll("[data-j]")], noise: jd.querySelector("input"), nv: jd.querySelector(".w5-nv"), noiseBox: jd.querySelector(".w5-noise") };
}
// the judge control: calls onChange after the noise slider settles (a judge with few cycles takes ~0.2 s to lay out)
function wireJudge(ui, S, onChange) {
  let t = null;
  ui.jbtn.forEach(b => {
    if (b.dataset.j === "real" && !DATA) { b.disabled = true; b.title = "run collect_verdicts.py to create data.js"; }
    b.addEventListener("click", () => { if (S.judge !== b.dataset.j) { S.judge = b.dataset.j; onChange(); } });
  });
  ui.noise.addEventListener("input", () => {
    S.noise = +ui.noise.value; ui.nv.textContent = pct(S.noise, 0);
    clearTimeout(t); t = setTimeout(onChange, 120);
  });
  return () => {
    ui.jbtn.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.j === S.judge)));
    ui.noiseBox.style.display = S.judge === "sim" ? "" : "none";
  };
}
const stat = (k, v, of) => `<span class="w5-stat"><span class="k">${k}</span> <b>${v}</b>${of ? `<span class="of">${of}</span>` : ""}</span>`;
const red = s => `<span class="w5-red">${s}</span>`;
const cycPill = s => `<span class="w5-cyc">${s}</span>`;

/* ====================================================================== */
/* The graph figures                                                       */
/* ====================================================================== */
const VIEW = { scatter: "0 56 1400 732", line: "0 64 1400 694", qs: "0 56 1400 766" };
const ACTIONS = {
  tour: [{ id: "ask", label: "Ask a pair", kbd: "Space", primary: true },
         { id: "all", label: `Ask all ${NP}`, kbd: "A" },
         { id: "cyc", label: "Next cycle", kbd: "C", title: "Shift+C: previous · Esc: show all" },
         { id: "reset", label: "Reset", kbd: "R" }],
  close: [],
  tester: [{ id: "tri", label: "Sample a triangle", kbd: "T", primary: true },
           { id: "tri25", label: "+25", kbd: "⇧T" },
           { id: "run", label: `Run to t = ${TEST.budget}`, kbd: "A" },
           { id: "reset", label: "Reset", kbd: "R" }],
  qs: [{ id: "back", label: "Back", kbd: "←" },
       { id: "step", label: "Step", kbd: "→", primary: true },
       { id: "play", label: "Play", kbd: "P" },
       { id: "reset", label: "Reset", kbd: "R" }],
  charge: [{ id: "prev", label: "Previous", kbd: "←" },
           { id: "next", label: "Next wrong pair", kbd: "→", primary: true }],
};

function GraphFig(fig, cfg) {
  const kind = cfg.kind;
  const S = { judge: DATA ? "real" : "sim", noise: 0.1 };
  let J = null, B = null;
  const isCyc = (a, b, c) => isCycB(B, a, b, c);
  const orient = (a, b, c) => orientB(B, a, b, c);
  const cycText = cyc => cyc.map(v => CITIES[v]).concat(CITIES[cyc[0]]).join(" > ");
  const S1 = { layout: kind === "close" ? "line" : kind === "qs" || kind === "charge" ? "qs" : "scatter",
               seed: 1, queue: [], qi: 0, asked: new Set(), tris: [], cycE: new Set(), cycN: new Array(N).fill(0), samples: [],
               log: [], last: null, lastCyc: null, recent: null, lastTri: null, running: null, mode: null,
               edges: {}, nodes: [], hover: -1, spot: -1, cycEls: [] };
  const S3 = { run: null, step: 0, playing: null, sel: null, cloud: null, wi: 0 };
  const ui = chrome(fig, { ...cfg, actions: ACTIONS[kind], chart: kind === "tester" });
  const svg = ui.svg;
  svg.setAttribute("viewBox", VIEW[S1.layout]);
  const syncJudge = wireJudge(ui, S, () => rebuild());

  function instant(fn) {
    svg.classList.remove("anim"); fn();
    requestAnimationFrame(() => requestAnimationFrame(() => svg.classList.add("anim")));
  }

  /* ---------------- geometry ---------------- */
  function pos(i, lay) {
    if (lay === "scatter") return S1.sPos[i];
    if (lay === "qs") return [S1.qX[i], S1.qY[i]];
    return [G1.x0 + (G1.x1 - G1.x0) * S1.rPos[i] / (N - 1), G1.base];
  }
  // arrow w -> l: straight in the scattered view, an arc above the line once the cities are lined up
  function ctrl(a, b, lay) {
    const P = pos(a, lay), Q = pos(b, lay);
    if (lay === "scatter" || (lay === "qs" && !S1.qLine)) return [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2];
    const span = lay === "qs" ? Math.abs(S1.qIdx[a] - S1.qIdx[b]) : Math.abs(S1.rPos[a] - S1.rPos[b]);
    return [(P[0] + Q[0]) / 2, G1.base - 2 * (24 + G1.hmax * Math.sqrt(span / (N - 1)))];
  }
  // the closed shape a -> b -> c -> a traced along the cycle's own arrows (also the dot's route)
  function cycPath(t, lay) {
    const P = t.map(v => pos(v, lay));
    let d = `M${f2(P[0])}`;
    for (let k = 0; k < 3; k++) d += ` Q${f2(ctrl(t[k], t[(k + 1) % 3], lay))} ${f2(P[(k + 1) % 3])}`;
    return d + " Z";
  }
  function geo(w, l, lay) {
    const P = pos(w, lay), Q = pos(l, lay), C = ctrl(w, l, lay);
    const M = [(P[0] + 2 * C[0] + Q[0]) / 4, (P[1] + 2 * C[1] + Q[1]) / 4];   // curve midpoint
    const dx = Q[0] - P[0], dy = Q[1] - P[1], L = hyp(dx, dy) || 1, ux = dx / L, uy = dy / L, hs = 15, hw = 7;
    const tp = [M[0] + ux * hs / 2, M[1] + uy * hs / 2];
    const b1 = [M[0] - ux * hs / 2 - uy * hw, M[1] - uy * hs / 2 + ux * hw];
    const b2 = [M[0] - ux * hs / 2 + uy * hw, M[1] - uy * hs / 2 - ux * hw];
    return { arc: `M${f2(P)} Q${f2(C)} ${f2(Q)}`, head: `M${f2(tp)} L${f2(b1)} L${f2(b2)} Z` };
  }

  /* ---------------- build the drawing (once per judge) ---------------- */
  function build() {
    svg.innerHTML = "";
    S1.rPos = inv(J.RANK);
    const lay = layoutOf(J);
    S1.sPos = lay.P.map(p => p.slice()); S1.grouped = lay.cycs.length > 0;
    S1.triEl = el("path", { class: "t1", style: "display:none" }, svg);
    S1.gC = el("g", null, svg); S1.cycEls = [];
    S1.gQ = el("g", null, svg);
    S1.gDiv = el("g", { style: "display:none" }, svg);
    S1.divs = IDS.map(() => el("line", { class: "qdiv off", x1: 0, x2: 0, y1: SB.y0 - 22, y2: SB.y1 + 40 }, S1.gDiv));
    const gE = el("g", null, svg);
    S1.edges = {};
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const w = B[i][j] ? i : j, l = w === i ? j : i;
      const g = el("g", { class: "e1" }, gE);
      g.__w = w; g.__l = l;
      g.__arc = el("path", { class: "arc" }, g);
      g.__head = el("path", { class: "head" }, g);
      g.__hit = el("path", { class: "hit" }, g);
      S1.edges[pkey(i, j)] = g;
    }
    S1.dot = el("g", { class: "dot1", style: "display:none" }, svg);
    S1.dotAnim = el("animateMotion", { dur: "2.6s", repeatCount: "indefinite", path: "M0,0" }, el("circle", { r: 9 }, S1.dot));
    const gN = el("g", null, svg);
    S1.nodes = IDS.map(i => { const g = el("g", { class: "n1" }, gN); el("circle", { r: G1.nr }, g); g.__i = i; return g; });
    S1.gLC = el("g", { class: "lblset lc" }, svg);
    const spots = labelSpots(S1.sPos, lay.cycs);
    S1.lblC = IDS.map(i => {
      const L = spots[i];
      const t = el("text", { class: "l1", x: L.x.toFixed(1), y: L.y.toFixed(1), "text-anchor": L.anchor, "dominant-baseline": "central" }, S1.gLC, CITIES[i]);
      t.__i = i; return t;
    });
    S1.gLL = el("g", { class: "lblset ll" }, svg);
    S1.lblL = IDS.map(i => {
      const [x, y] = pos(i, "line");
      const t = el("text", { class: "l1", transform: `translate(${x + 5},${y + 16}) rotate(-45)`, "text-anchor": "end", "dominant-baseline": "central" }, S1.gLL, CITIES[i]);
      t.__i = i; return t;
    });
    S1.gLQ = el("g", { class: "lblset lq" }, svg);
    S1.lblQ = IDS.map(i => { const t = el("text", { class: "l1", "text-anchor": "end", "dominant-baseline": "central" }, S1.gLQ, CITIES[i]); t.__i = i; return t; });
    S1.qX = new Array(N).fill(700); S1.qY = new Array(N).fill(G1.base); S1.qIdx = IDS.slice(); S1.qLine = false;
  }

  /* ---------------- pointer: hover cities and arrows, click cycles and red arcs ---------------- */
  svg.addEventListener("click", e => {
    if (S1.layout === "qs") {
      const g = e.target.closest(".e1.on.back");
      if (kind === "charge") {
        if (!g) return;
        const k = S3.run.wrong.findIndex(p => p.top === g.__l && p.bot === g.__w);
        if (k >= 0) { S3.wi = k; render(); }
        return;
      }
      S3.sel = g ? { top: g.__l, bot: g.__w } : null;           // the loser sits left of the winner
      stopPlay(); render(); return;
    }
    const c = e.target.closest(".c1");
    if (c) S1.spot = S1.spot === c.__k ? -1 : c.__k;
    else if (!e.target.closest(".e1, .n1, .l1")) S1.spot = -1;
    else return;
    stopAsk(); render();
  });
  svg.addEventListener("mousemove", e => {
    const t = e.target.closest(".n1, .l1"), i = t && t.__i != null ? t.__i : -1;
    if (i !== S1.hover) { S1.hover = i; render(); }
    if (i >= 0) return showTip(e, nodeTip(i));
    const c = e.target.closest(".c1");
    if (c) return showTip(e, `<span class="w5-red">cycle ${c.__k + 1} of ${S1.tris.length}</span><br><b>${cycText(S1.tris[c.__k])}</b><br><span class="muted">click to show it alone</span>`);
    const g = e.target.closest(".e1.on");
    if (g) return showTip(e, edgeTip(g.__w, g.__l));
    hideTip();
  });
  svg.addEventListener("mouseleave", () => { if (S1.hover >= 0) { S1.hover = -1; render(); } hideTip(); });
  function nodeTip(i) {
    const wins = IDS.filter(j => j !== i && B[i][j]).length;
    if (S1.layout === "line") return `<b>${CITIES[i]}</b><br>${ord(S1.rPos[i] + 1)} in the ranking π<br>beats ${wins} of the other ${N - 1}`;
    if (S1.layout === "qs") return `<b>${CITIES[i]}</b><br>beats ${wins} of the other ${N - 1} cities`;
    let out = 0, inn = 0;
    for (let j = 0; j < N; j++) if (j !== i && S1.asked.has(pkey(i, j))) B[i][j] ? out++ : inn++;
    return `<b>${CITIES[i]}</b><br>asked so far: beats ${out}, loses to ${inn}` +
      (S1.cycN[i] ? `<br><span class="w5-red">on ${plural(S1.cycN[i], "cycle")} found</span>` : "");
  }
  function edgeTip(w, l) {
    let h = `<b>${CITIES[w]}</b> beats <b>${CITIES[l]}</b>`;
    if (J.MARG) h += `<br><span class="muted">log-odds margin ${Math.abs(J.MARG[w][l]).toFixed(1)}</span>`;
    if (S1.layout === "line" && S1.rPos[w] > S1.rPos[l]) h += `<br><span class="w5-red">but π ranks ${CITIES[l]} higher: flip this answer</span>`;
    if (S1.layout === "qs" && S1.qIdx[w] > S1.qIdx[l]) h += `<br><span class="w5-red">wrong order: ${CITIES[l]} is placed first · click to see why</span>`;
    const ts = S1.tris.filter(t => t.includes(w) && t.includes(l));
    if (ts.length) h += `<br>on cycle${ts.length > 1 ? "s" : ""}: ` + ts.slice(0, 3).map(t => `<b>${cycText(t)}</b>`).join("<br>");
    return h;
  }

  /* ---------------- asking the judge ---------------- */
  function resetSampling(newSeed, replay) {
    if (newSeed) S1.seed++;
    stopAsk();
    const r = mulberry32(500 + S1.seed), q = [];
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) q.push([i, j]);
    for (let k = q.length - 1; k > 0; k--) { const m = Math.floor(r() * (k + 1)); [q[k], q[m]] = [q[m], q[k]]; }
    Object.assign(S1, { queue: q, trng: mulberry32(4000 + S1.seed), mode: null });
    wipeQueries();
    for (const a of replay || []) a === "t" ? sampleTriangle(false) : askPair(false);   // judge changed: repeat the same actions
    S1.last = S1.lastCyc = S1.recent = S1.lastTri = null; S1.spot = -1;
  }
  function wipeQueries() {
    stopAsk();
    Object.assign(S1, { qi: 0, asked: new Set(), tris: [], cycE: new Set(), cycN: new Array(N).fill(0), samples: [],
                        log: [], last: null, lastCyc: null, recent: null, lastTri: null, spot: -1 });
  }
  function useMode(m) { if (S1.mode !== m) { if (S1.mode) wipeQueries(); S1.mode = m; } }
  function addCycle(t) {
    S1.tris.push(t); S1.lastCyc = S1.recent = t;
    for (const [x, y] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) S1.cycE.add(pkey(x, y));
    for (const v of t) S1.cycN[v]++;
  }
  // one query: reveal the arrow between i and j (and, when sampling pairs, any cycle it completes)
  function revealPair(i, j, detect) {
    if (S1.asked.has(pkey(i, j))) return;
    S1.asked.add(pkey(i, j));
    if (detect === false) return;
    for (let k = 0; k < N; k++) {
      if (k === i || k === j || !S1.asked.has(pkey(i, k)) || !S1.asked.has(pkey(j, k))) continue;
      if (isCyc(i, j, k)) addCycle(orient(i, j, k));
    }
  }
  function askPair(draw) {
    useMode("pair");
    while (S1.qi < NP && S1.asked.has(pkey(...S1.queue[S1.qi]))) S1.qi++;
    if (S1.qi >= NP) return false;
    const [i, j] = S1.queue[S1.qi++];
    S1.lastCyc = S1.lastTri = null; S1.spot = -1;
    revealPair(i, j, kind !== "close");
    S1.last = [i, j]; S1.log.push("p");
    if (draw !== false) render();
    return true;
  }
  // the tester's move: three random cities, ask all three pairs, reject if they form a cycle
  function sampleTriangle(draw) {
    useMode("tri");
    const r = S1.trng, a = Math.floor(r() * N);
    let b, c;
    do b = Math.floor(r() * N); while (b === a);
    do c = Math.floor(r() * N); while (c === a || c === b);
    S1.lastCyc = S1.last = null; S1.spot = -1;
    revealPair(a, b, false); revealPair(b, c, false); revealPair(a, c, false);   // the tester only checks the triangle it sampled
    const cyc = isCyc(a, b, c), same = t => t.includes(a) && t.includes(b) && t.includes(c);
    const wins = x => [a, b, c].filter(y => y !== x && B[x][y]).length;
    let t = cyc ? orient(a, b, c) : [a, b, c].sort((x, y) => wins(y) - wins(x));
    if (cyc) { const old = S1.tris.find(same); if (old) t = old; else addCycle(t); S1.recent = t; }
    S1.samples.push({ a, b, c, cyc }); S1.lastTri = { t, cyc }; S1.log.push("t");
    if (draw !== false) render();
    return true;
  }
  function stopAsk() { if (S1.running) { clearInterval(S1.running); S1.running = null; } }
  // sample k triangles, stopping at the first cycle (the tester rejects right away)
  function sampleMany(k, ms) {
    stopAsk();
    if (k <= 0) return;
    let n = 0;
    S1.running = setInterval(() => { sampleTriangle(); if (++n >= k || S1.lastTri.cyc) { stopAsk(); render(); } }, ms || 110);
  }
  function askAll() {
    stopAsk(); useMode("pair");
    while (askPair(false));
    S1.last = S1.lastCyc = S1.recent = S1.lastTri = null;
  }
  // the cycles one at a time: none -> 1 -> 2 -> ... -> n -> none
  function stepCycle(d) {
    const n = S1.tris.length; if (!n) return;
    stopAsk();
    let s = S1.spot + d;
    if (s >= n) s = -1; else if (s < -1) s = n - 1;
    S1.spot = s; render();
  }

  /* ---------------- quicksort steps ---------------- */
  const maxStep = () => 2 * (S3.run.levels.length - 1) + 1;   // a pick and a split per round, then one step lines them up
  function stepQS() {
    if (S3.step < maxStep()) { S3.step++; render(); return true; }
    stopPlay(); return false;
  }
  function stepBack() { stopPlay(); if (S3.step > 0) { S3.step--; render(); } }
  function resetQS() { stopPlay(); S3.step = 0; S3.sel = null; render(); }
  function stopPlay() {
    if (S3.playing) { clearInterval(S3.playing); S3.playing = null; }
    if (ui.btn.play) ui.btn.play.innerHTML = "Play <kbd>P</kbd>";
  }
  function togglePlay() {
    if (S3.playing) return stopPlay();
    if (S3.step >= maxStep()) { S3.step = 0; S3.sel = null; render(); }
    ui.btn.play.innerHTML = "Pause <kbd>P</kbd>";
    S3.playing = setInterval(() => { if (!stepQS()) stopPlay(); }, 1100);
  }
  function stepWrong(d) {
    const n = S3.run.wrong.length; if (!n) return;
    S3.wi = (S3.wi + d + n) % n; render();
  }

  /* ---------------- drawing ---------------- */
  function render() {
    if (S1.layout === "qs") renderQS(); else renderGraph();
  }

  function renderGraph() {
    const lay = S1.layout, line = lay === "line", nAsked = S1.asked.size;
    svg.classList.remove("qs"); S1.gQ.innerHTML = ""; S1.gDiv.style.display = "none";
    svg.classList.toggle("line", line);
    svg.classList.toggle("dense", nAsked > 70);
    svg.classList.toggle("focus", S1.tris.length > 0);
    svg.classList.toggle("manycyc", S1.tris.length > 24);
    svg.classList.toggle("hov", S1.hover >= 0);
    if (S1.spot >= S1.tris.length) S1.spot = -1;
    svg.classList.toggle("spot", S1.spot >= 0);
    const LT = S1.spot < 0 ? S1.lastTri : null;                 // the triangle the tester just sampled
    const spT = S1.spot >= 0 ? S1.tris[S1.spot] : LT ? (LT.cyc ? S1.recent : null) : S1.recent;   // the cycle drawn bold
    const triOk = LT && !LT.cyc ? LT.t : null;                  // ...or, if it was no cycle, that triangle in blue
    const spV = new Set(spT || []), spE = new Set(spT ? [0, 1, 2].map(k => pkey(spT[k], spT[(k + 1) % 3])) : []);
    const triV = new Set(triOk || []), triE = new Set(triOk ? [0, 1, 2].map(k => pkey(triOk[k], triOk[(k + 1) % 3])) : []);
    const lastK = S1.last ? pkey(S1.last[0], S1.last[1]) : -1;
    const backV = new Set();
    for (const key in S1.edges) {
      const g = S1.edges[key], k = +key, w = g.__w, l = g.__l, gm = geo(w, l, lay);
      g.__arc.style.d = `path("${gm.arc}")`; g.__hit.style.d = g.__arc.style.d; g.__head.style.d = `path("${gm.head}")`;
      let cls = "e1";
      if (S1.asked.has(k)) cls += " on";
      if (S1.cycE.has(k)) cls += " cyc";
      if (spE.has(k)) cls += " sp";
      if (triE.has(k)) cls += " tri";
      if (line && S1.rPos[w] > S1.rPos[l]) { cls += " back"; backV.add(w); backV.add(l); }
      if (k === lastK) cls += " fresh";
      if (S1.hover >= 0) cls += w === S1.hover ? " out" : l === S1.hover ? " in" : "";
      g.setAttribute("class", cls);
    }
    // shaded cycles: one element per cycle found, created as they appear
    while (S1.cycEls.length < S1.tris.length) { const p = el("path", { class: "c1" }, S1.gC); p.__k = S1.cycEls.length; S1.cycEls.push(p); }
    while (S1.cycEls.length > S1.tris.length) S1.cycEls.pop().remove();
    S1.cycEls.forEach((p, k) => {
      p.style.d = `path("${cycPath(S1.tris[k], lay)}")`;
      p.setAttribute("class", "c1" + (S1.tris[k] === spT ? " sp" : ""));
    });
    S1.triEl.style.display = triOk ? "" : "none";
    if (triOk) S1.triEl.style.d = `path("${cycPath(triOk, lay)}")`;
    S1.dot.style.display = spT && S1.hover < 0 ? "" : "none";
    if (spT) S1.dotAnim.setAttribute("path", cycPath(spT, lay));
    const fresh = new Set(S1.last || []);
    const ncls = i => spV.has(i) ? " sp" : triV.has(i) ? " tri" : fresh.has(i) ? " fresh" : S1.cycN[i] || backV.has(i) ? " cyc" : "";
    S1.nodes.forEach((g, i) => {
      const [x, y] = pos(i, lay);
      g.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      g.setAttribute("class", "n1" + ncls(i));
    });
    for (const set of [S1.lblC, S1.lblL]) set.forEach((t, i) => t.setAttribute("class", "l1" + ncls(i)));
    S1.lblC.forEach(t => { t.style.transform = ""; });
    readGraph(spT, triOk);
  }

  function readGraph(spT, triOk) {
    const nAsked = S1.asked.size, cyc = S1.tris.length;
    let msg = "", st = "";
    if (kind === "tour") {
      if (S1.spot >= 0) msg = `Cycle ${S1.spot + 1} of ${cyc}: ${cycPill(cycText(spT))} Follow the arrows and you are back where you started.`;
      else if (S1.last) {
        const [i, j] = S1.last, w = B[i][j] ? i : j;
        msg = `Asked <b>${CITIES[i]}</b> vs <b>${CITIES[j]}</b>: <b>${CITIES[w]}</b> wins.`;
        if (S1.lastCyc) msg += ` That completes a cycle: ${cycPill(cycText(S1.lastCyc))}`;
      } else if (nAsked === NP) msg = cyc ? `All ${NP} answers, and ${plural(cyc, "cycle")} ${cyc > 24 ? "(red arrows)" : "(shaded)"}: no ranking agrees with all three answers of any of them. Press C to see them one at a time.`
                                          : `All ${NP} answers, and no cycle: this judge's answers are a ranking.`;
      else msg = `<span class="w5-hint">The answers are hidden until we ask. Press Space (or “Ask a pair”) to query the judge on a random pair.</span>`;
      st = stat("Queries", nAsked, ` / ${NP}`) + stat("Cycles found", cyc ? red(cyc) : 0);
      ui.btn.cyc.disabled = !cyc;
      ui.btn.cyc.innerHTML = (S1.spot >= 0 ? `Cycle ${S1.spot + 1} / ${cyc}` : "Next cycle") + " <kbd>C</kbd>";
      ui.btn.cyc.classList.toggle("is-on", S1.spot >= 0);
    } else if (kind === "close") {
      msg = J.back ? `Lined up by π, best on the left. The judge disagrees with π on ${red(J.back)} of ${NP} pairs (red): flip those answers and the tournament encodes π. So it is ε-close to a ranking with ε = ${pct(J.back / NP, 1)}.`
                   : `Lined up by π, best on the left. Every answer agrees with π: this tournament encodes a ranking.`;
      st = stat("Cycles in G", J.cyc ? red(J.cyc) : 0) + stat("Answers to flip", J.back ? red(J.back) : 0, ` / ${NP}`) + stat("ε", pct(J.back / NP, 1));
    } else if (kind === "tester") {
      const t = S1.samples.length, hits = S1.samples.filter(s => s.cyc).length, first = S1.samples.findIndex(s => s.cyc);
      if (S1.spot >= 0) msg = `Cycle ${S1.spot + 1} of ${cyc}: ${cycPill(cycText(spT))}`;
      else if (S1.lastTri && S1.lastTri.cyc) msg = `Triangle ${t} is a cycle: ${cycPill(cycText(S1.lastTri.t))} <b>Reject.</b> No ranking agrees with all three answers.`;
      else if (S1.lastTri) msg = `Triangle ${t}: <b>${triOk.map(v => CITIES[v]).join(" > ")}</b>, no cycle.` +
        (first >= 0 ? ` (The tester already rejected at triangle ${first + 1}.)`
         : t >= TEST.budget ? ` <b>Accept:</b> no cycle in ${t} triangles, so at most ε² = ${pct(TEST.eps ** 2, 0)} of triangles are cycles (Lemma 5.2.2).`
         : ` If cycles were common we would have hit one by now.`);
      else msg = `<span class="w5-hint">Press T to sample a triangle: three random cities, three queries, reject if they form a cycle.</span>`;
      const verdict = first >= 0 ? red("reject") : t >= TEST.budget ? `<span class="w5-ok">accept</span>` : t ? "no cycle yet" : "–";
      st = stat("t", t, ` (${3 * t} queries)`) + stat("Cycles hit", hits ? red(hits) : 0) + stat("Tester", verdict);
      renderChart();
    }
    ui.msg.innerHTML = msg; ui.stats.innerHTML = st;
  }

  // x of every city at every quicksort level: each group gets a lane as wide as it has cities (in sorted order),
  // and inside its lane a group keeps the left-right shape of the scattered graph
  function cloudLayout() {
    return S3.run.levels.map(lvl => {
      const segX = [];
      let x = 0;
      lvl.segs.forEach((sg, k) => {
        const big = sg.end - sg.start > 1, prevBig = k > 0 && lvl.segs[k - 1].end - lvl.segs[k - 1].start > 1;
        if (k > 0 && (big || prevBig)) x += 0.9;                  // a little room around groups still to be split
        segX.push([x, x + sg.end - sg.start - 1]);
        x += sg.end - sg.start;
      });
      const unit = (SB.x1 - SB.x0) / Math.max(1, x - 1), X = v => SB.x0 + v * unit, xs = new Array(N), iv = [];
      lvl.segs.forEach((sg, k) => {
        const mem = lvl.order.slice(sg.start, sg.end), xa = X(segX[k][0]), xb = X(segX[k][1]);
        iv.push([xa - unit * 0.45, xb + unit * 0.45]);
        if (mem.length === N) { mem.forEach(i => { xs[i] = S1.sPos[i][0]; }); return; }   // nothing split yet: the scattered graph
        const sx = mem.map(i => S1.sPos[i][0]), lo = Math.min(...sx), hi = Math.max(...sx);
        mem.forEach(i => { xs[i] = mem.length === 1 ? (xa + xb) / 2 : xa + (xb - xa) * (S1.sPos[i][0] - lo) / ((hi - lo) || 1); });
      });
      return { xs, iv };
    });
  }

  function renderQS() {
    const lay = "qs", run = S3.run, L = run.levels, R = L.length - 1, lineUp = S3.step >= maxStep();
    const c = Math.min(Math.floor(S3.step / 2), R), showPiv = !lineUp && S3.step % 2 === 1, lvl = L[c];
    const segOf = new Array(N), idx = new Array(N), slot = new Array(N);
    lvl.order.forEach((v, q) => { idx[v] = q; });
    let x = 0;
    lvl.segs.forEach((sg, k) => {
      const big = sg.end - sg.start > 1, prevBig = k > 0 && lvl.segs[k - 1].end - lvl.segs[k - 1].start > 1;
      if (k > 0 && (big || prevBig)) x += 0.9;
      for (let q = sg.start; q < sg.end; q++) { segOf[lvl.order[q]] = k; slot[lvl.order[q]] = x; x += 1; }
    });
    // the selected wrong pair (still a wrong pair at this step?) and the pivot that split it
    let sel = null;
    if (kind === "charge") { const p = run.wrong[S3.wi]; if (p) sel = { top: p.top, bot: p.bot }; }
    else sel = S3.sel;
    if (sel && !(segOf[sel.top] !== segOf[sel.bot] && idx[sel.top] < idx[sel.bot] && B[sel.bot][sel.top])) sel = S3.sel = null;
    if (sel) { sel.v = run.split[sel.top][sel.bot]; sel.m = run.splitW[sel.top][sel.bot]; }
    S1.qIdx = idx; S1.qLine = lineUp;
    if (lineUp) {                                                 // the last step: line them up, the order is the ranking
      const unit = (G1.x1 - G1.x0) / Math.max(1, x - 1);
      S1.qX = slot.map(v => G1.x0 + v * unit); S1.qY = new Array(N).fill(G1.base);
    } else {
      if (!S3.cloud || S3.cloud.run !== run || S3.cloud.pos !== S1.sPos) S3.cloud = { run, pos: S1.sPos, lev: cloudLayout() };
      S1.qX = S3.cloud.lev[c].xs.slice(); S1.qY = IDS.map(i => S1.sPos[i][1]);
      // picking a pivot moves it to where it will split its group; on the split it holds still and the others move
      if (showPiv && c < R) for (const sg of lvl.segs) if (sg.pivot != null) S1.qX[sg.pivot] = S3.cloud.lev[c + 1].xs[sg.pivot];
    }
    const sortedAll = !lineUp && c === R;
    const pl = showPiv ? lvl : c > 0 && !lineUp && !sortedAll ? L[c - 1] : null;
    const piv = new Set();
    if (pl) for (const sg of pl.segs) if (sg.pivot != null) piv.add(sg.pivot);
    const selT = sel ? [sel.top, sel.v, sel.bot] : null;           // top > v > bot > top
    const selV = new Set(selT || []), selE = new Set(selT ? [0, 1, 2].map(k => pkey(selT[k], selT[(k + 1) % 3])) : []);
    svg.classList.add("qs", "dense"); svg.classList.toggle("line", lineUp); svg.classList.remove("focus", "manycyc");
    svg.classList.toggle("spot", !!sel); svg.classList.toggle("hov", S1.hover >= 0);
    let back = 0;
    const redV = new Set();
    for (const key in S1.edges) {
      const g = S1.edges[key], k = +key, w = g.__w, l = g.__l, gm = geo(w, l, lay);
      g.__arc.style.d = `path("${gm.arc}")`; g.__hit.style.d = g.__arc.style.d; g.__head.style.d = `path("${gm.head}")`;
      let cls = "e1";
      if (segOf[w] !== segOf[l]) { cls += " on"; if (idx[w] > idx[l]) { cls += " back"; back++; redV.add(w); redV.add(l); } }
      if (selE.has(k)) cls += " cyc sp";
      if (S1.hover >= 0) cls += w === S1.hover ? " out" : l === S1.hover ? " in" : "";
      g.setAttribute("class", cls);
    }
    // groups still to split are grey lanes, labelled by the pivot that made them; every pivot leaves its line
    const used = new Set();
    for (let k = 0; k < c; k++) for (const sg of L[k].segs) if (sg.pivot != null) used.add(sg.pivot);
    S1.gQ.innerHTML = "";
    S1.gDiv.style.display = "";
    const yTop = SB.y0 - 22, yBot = SB.y1 + 40;
    S1.divs.forEach((ln, i) => {
      ln.style.transform = `translate(${S1.qX[i].toFixed(1)}px, 0px)`;
      ln.setAttribute("class", "qdiv" + (lineUp ? " off" : showPiv && piv.has(i) ? " now" : used.has(i) ? "" : " off"));
    });
    if (!lineUp) {
      lvl.segs.forEach((sg, k) => {
        if (sg.end - sg.start < 2) return;
        const [xa, xb] = S3.cloud.lev[c].iv[k], wd = xb - xa;
        el("rect", { class: "qlane", x: xa, y: yTop, width: Math.max(wd, 1), height: yBot - yTop, rx: Math.min(18, wd / 2) }, S1.gQ);
        if (sg.from != null && !showPiv) {
          const tag = (sg.side === "L" ? "beat " : "lost to ") + CITIES[sg.from];
          if (wd > tag.length * 9.6 + 12) el("text", { class: "qtag", x: (xa + xb) / 2, y: yBot + 20, "text-anchor": "middle" }, S1.gQ, tag);
        }
        if (showPiv && sg.pivot != null) {                        // which side is which, next to the pivot's line
          const v = sg.pivot, px = S1.qX[v], nm = CITIES[v];
          const left = px - xa, right = xb - px;
          const lt = left > nm.length * 10 + 80 ? `← beat ${nm}` : left > 70 ? "← beat" : "";
          const rt = right > nm.length * 10 + 100 ? `lost to ${nm} →` : right > 86 ? "lost to →" : "";
          if (lt) el("text", { class: "qtag piv", x: px - 9, y: yBot + 20, "text-anchor": "end" }, S1.gQ, lt);
          if (rt) el("text", { class: "qtag piv", x: px + 9, y: yBot + 20 }, S1.gQ, rt);
        }
      });
    }
    const ncls = i => sel && i === sel.v ? " piv" : selV.has(i) ? " sp" : piv.has(i) ? " piv" : "";   // the pivot that split the pair stays orange
    S1.nodes.forEach((g, i) => {
      g.style.transform = `translate(${S1.qX[i].toFixed(1)}px, ${S1.qY[i].toFixed(1)}px)`;
      g.setAttribute("class", "n1" + ncls(i));
    });
    const named = i => S3.step <= 1 || piv.has(i) || used.has(i) || redV.has(i) || selV.has(i) || i === S1.hover;
    S1.lblC.forEach((t, i) => {                                   // scattered names travel with their cities (only the ones that matter)
      t.style.transform = `translate(${(S1.qX[i] - S1.sPos[i][0]).toFixed(1)}px, ${(S1.qY[i] - S1.sPos[i][1]).toFixed(1)}px)`;
      t.setAttribute("class", "l1" + ncls(i) + (named(i) ? "" : " qhide"));
    });
    S1.lblL.forEach((t, i) => t.setAttribute("class", "l1" + ncls(i)));
    S1.lblQ.forEach((t, i) => {
      t.style.transform = `translate(${(S1.qX[i] + 5).toFixed(1)}px, ${G1.base + 16}px) rotate(-45deg)`;
      t.setAttribute("class", "l1" + ncls(i));
    });
    S1.dot.style.display = sel && S1.hover < 0 ? "" : "none";
    if (sel) S1.dotAnim.setAttribute("path", cycPath(selT, lay));
    readQS({ sel, back, c, R, showPiv, lineUp, sortedAll, pl, piv });
  }

  function readQS(q) {
    const { sel, back, c, R, showPiv, lineUp, sortedAll, pl } = q;
    let msg, st;
    const why = s => {
      const a = CITIES[s.top], b = CITIES[s.bot], v = CITIES[s.v];
      return `π puts <b>${a}</b> ahead of <b>${b}</b>, but the judge says ${b} wins. They were split in a group of ${s.m} by pivot <b>${v}</b>: ${a} beats ${v} and ${v} beats ${b}, so the three form a cycle through the pivot: ${cycPill(`${a} > ${v} > ${b} > ${a}`)}`;
    };
    if (kind === "charge") {
      const n = S3.run.wrong.length;
      msg = sel ? `Wrong pair ${S3.wi + 1} of ${n}: ` + why(sel)
                : `π gets every pair right: this judge's answers are a ranking, and there is nothing to charge.`;
      st = stat("|P(π)|", n ? red(n) : 0) + stat("Σ<sub>u</sub> |C(v<sub>u</sub>, W<sub>u</sub>)|", S3.run.sumC) + stat("Cycles in G", J.cyc);
      ui.btn.prev.disabled = ui.btn.next.disabled = n < 2;
    } else {
      if (sel) msg = "Wrong pair: " + why(sel);
      else if (S3.step === 0) msg = `All ${N} cities start as one group W (the grey lane). Press → to pick a pivot.`;
      else if (showPiv) {
        const big = pl.segs.filter(s => s.pivot != null).sort((a, b) => (b.end - b.start) - (a.end - a.start))[0];
        const m = big.end - big.start, info = big.info, more = pl.segs.filter(s => s.pivot != null).length - 1;
        msg = `Round ${c + 1} of ${R}: every group picks a pivot${more ? ` (${plural(more + 1, "group")})` : ""}. In the largest group (${m} cities) it is <b>${CITIES[big.pivot]}</b>: ` +
          `${big.pIn} beat it and it beats ${big.pOut}, both at least |W|/6 = ${(m / 6).toFixed(1)}; it lies on ${big.pCyc} of the group's ${plural(info.cW, "cycle")} (the cap 3γ·C(W)/|W| is ${info.cap.toFixed(1)}).`;
      } else if (sortedAll) msg = `Every city has its own place. Press → to line them up: that order is π.`;
      else if (!lineUp) msg = `Round ${c} of ${R}: cities that beat the pivot move left of its line, the rest move right. Two cities on opposite sides of a pivot are now in their final order.`;
      else msg = back ? `Lined up: this is π, best on the left. ${plural(back, "red arc")} ${back === 1 ? "is a pair" : "are pairs"} it gets wrong; click one to see the cycle behind it.`
                      : `Lined up: this is π, best on the left, and it agrees with every answer.`;
      st = stat("Round", lineUp || sortedAll ? `${R}` : S3.step === 0 ? "0" : `${c + (showPiv ? 1 : 0)}`, ` / ${R}`) + stat("Pairs in the wrong order", back ? red(back) : 0);
    }
    ui.msg.innerHTML = msg; ui.stats.innerHTML = st;
  }

  /* ---------------- the tester's chart (Lemma 5.2.2, live) ----------------
     If a fraction ρ of all triangles were cycles, t samples would all miss with probability (1−ρ)^t ≤ e^(−ρt).
     So passing (with probability ≥ δ) means ρ ≤ ln(1/δ)/t, which reaches ε² at t = ln(1/δ)/ε². */
  function renderChart() {
    const c = ui.chart; c.innerHTML = "";
    const W = 1000, H = 214, ml = 62, mr = 18, mt = 30, mb = 38;
    const t = S1.samples.length, first = S1.samples.findIndex(s => s.cyc);
    const T = Math.max(TEST.budget + 40, t), Lg = Math.log(1 / TEST.delta);
    const bound = k => Math.min(1, Lg / k);
    const x = k => ml + (W - ml - mr) * k / T;
    const y = r => mt + (H - mt - mb) * (0 - Math.log10(Math.max(r, 1e-3))) / 3;   // log scale, 100% .. 0.1%
    for (const [r, lab] of [[1, "100%"], [0.1, "10%"], [0.01, "1%"], [0.001, "0.1%"]]) {
      el("line", { class: "tc-grid", x1: ml, x2: W - mr, y1: y(r), y2: y(r) }, c);
      el("text", { x: ml - 8, y: y(r) + 4.5, "text-anchor": "end" }, c, lab);
    }
    el("text", { class: "tc-strong", x: ml, y: 14 }, c, "ρ: the share of all triangles that are cycles, as far as the tester can tell (log scale)");
    let curve = "";
    for (let k = 1; k <= T; k += (k < 20 ? 1 : 3)) curve += `${curve ? "L" : "M"}${x(k).toFixed(1)},${y(bound(k)).toFixed(1)}`;
    curve += `L${x(T).toFixed(1)},${y(bound(T)).toFixed(1)}`;
    el("path", { class: "tc-ruled", d: `M${x(0)},${y(1)} L${x(1)},${y(1)} ${curve.replace(/^M/, "L")} L${x(T)},${y(1)} Z` }, c);
    el("path", { class: "tc-curve", d: curve }, c);
    el("text", { class: "tc-halo", x: x(T * 0.32), y: y(0.3) }, c, "ruled out: such a judge would have been caught (chance > 90%)");
    el("text", { class: "tc-dim tc-halo", x: x(T * 0.2), y: y(bound(T * 0.2)) + 24 }, c, "ln(1/δ) / t");
    el("line", { class: "tc-target", x1: ml, x2: W - mr, y1: y(TEST.eps ** 2), y2: y(TEST.eps ** 2) }, c);
    el("text", { class: "tc-strong", x: ml + 6, y: y(TEST.eps ** 2) + 17 }, c, `target ε² = ${pct(TEST.eps ** 2, 0)}`);
    el("line", { class: "tc-budget", x1: x(TEST.budget), x2: x(TEST.budget), y1: y(1), y2: y(0.001) }, c);
    if (J.rho > 0) {                                              // this judge's real rate (the tester never sees it)
      const r = Math.max(J.rho, 0.001);
      el("line", { class: "tc-truth", x1: ml, x2: W - mr, y1: y(r), y2: y(r) }, c);
      el("text", { class: "tc-red", x: W - mr, y: y(r) + (J.rho > TEST.eps ** 2 ? -7 : 17), "text-anchor": "end" }, c, `this judge: ρ = ${pct(J.rho, 2)} (hidden from the tester)`);
    }
    const tEnd = first >= 0 ? first + 1 : t;
    if (tEnd >= 1) {
      let dn = "";
      for (let k = 1; k <= tEnd; k += (k < 20 ? 1 : 2)) dn += `${dn ? "L" : "M"}${x(k).toFixed(1)},${y(bound(k)).toFixed(1)}`;
      dn += `L${x(tEnd).toFixed(1)},${y(bound(tEnd)).toFixed(1)}`;
      el("path", { class: "tc-done", d: dn }, c);
      if (first < 0) el("circle", { class: "tc-now", cx: x(t), cy: y(bound(t)), r: 6 }, c);
    }
    S1.samples.forEach((s, k) => {                                // every cycle sampled: a red x on the axis
      if (!s.cyc) return;
      const cx = x(k + 1), cy = y(0.001);
      el("path", { class: "tc-hit", d: `M${cx - 5},${cy - 5} L${cx + 5},${cy + 5} M${cx - 5},${cy + 5} L${cx + 5},${cy - 5}` }, c);
    });
    for (const k of [0, 50, 100, 150, 200]) if (Math.abs(k - TEST.budget) > 22) el("text", { x: x(k), y: H - mb + 18, "text-anchor": "middle" }, c, String(k));
    el("text", { class: "tc-strong", x: x(TEST.budget), y: H - mb + 18, "text-anchor": "middle" }, c, String(TEST.budget));
    el("text", { x: (ml + W - mr) / 2, y: H - 3, "text-anchor": "middle" }, c, "t, triangles sampled with no cycle");
  }

  /* ---------------- judge changes, and first draw ---------------- */
  function rebuild() {
    stopAsk(); stopPlay();
    J = getJudge(S.judge, S.noise); B = J.B;
    const replay = S1.log ? S1.log.slice() : [];
    build();
    S3.run = runOf(J); S3.cloud = null; S3.sel = null;
    instant(() => {
      if (kind === "tour" || kind === "tester") resetSampling(false, replay);
      if (kind === "close") { resetSampling(false); askAll(); }
      if (kind === "qs") S3.step = 0;
      if (kind === "charge") { S3.step = maxStep(); S3.wi = 0; }
      render();
    });
    syncJudge();
  }

  /* ---------------- buttons and keys ---------------- */
  const on = (id, f) => { if (ui.btn[id]) ui.btn[id].addEventListener("click", f); };
  on("ask", () => { stopAsk(); askPair(); });
  on("all", () => { askAll(); render(); });
  on("cyc", e => stepCycle(e.shiftKey ? -1 : 1));
  on("reset", () => { if (kind === "qs") resetQS(); else { resetSampling(true); render(); } });
  on("tri", () => { stopAsk(); sampleTriangle(); });
  on("tri25", () => sampleMany(25));
  on("run", () => sampleMany(TEST.budget - S1.samples.length, 24));
  on("back", stepBack);
  on("step", () => { stopPlay(); stepQS(); });
  on("play", togglePlay);
  on("prev", () => stepWrong(-1));
  on("next", () => stepWrong(1));

  function key(e) {
    const k = e.key, lo = k.length === 1 ? k.toLowerCase() : k;
    if (kind === "tour") {
      if (k === " " || k === "Enter") { stopAsk(); askPair(); return true; }
      if (lo === "a") { askAll(); render(); return true; }
      if (lo === "c") { stepCycle(e.shiftKey ? -1 : 1); return true; }
      if (k === "Escape" && S1.spot >= 0) { S1.spot = -1; render(); return true; }
      if (lo === "r") { resetSampling(true); render(); return true; }
    } else if (kind === "tester") {
      if (lo === "t" || k === " ") { if (e.shiftKey) sampleMany(25); else { stopAsk(); sampleTriangle(); } return true; }
      if (lo === "a") { sampleMany(TEST.budget - S1.samples.length, 24); return true; }
      if (lo === "c") { stepCycle(e.shiftKey ? -1 : 1); return true; }
      if (k === "Escape" && S1.spot >= 0) { S1.spot = -1; render(); return true; }
      if (lo === "r") { resetSampling(true); render(); return true; }
    } else if (kind === "qs") {
      if (k === "ArrowRight" || k === " ") { stopPlay(); stepQS(); return true; }
      if (k === "ArrowLeft") { stepBack(); return true; }
      if (lo === "p") { togglePlay(); return true; }
      if (lo === "r") { resetQS(); return true; }
      if (k === "Escape" && S3.sel) { S3.sel = null; render(); return true; }
    } else if (kind === "charge") {
      if (k === "ArrowRight" || k === " ") { stepWrong(1); return true; }
      if (k === "ArrowLeft") { stepWrong(-1); return true; }
    }
    return false;
  }

  rebuild();

  // deep links for testing and presenting:  ?ask=40|all  ?tri=60  ?spot=2  ?qs=5  ?sel  ?wrong=2  ?judge=sim&noise=0.1
  function fromQuery(qp) {
    if (qp.has("judge") || qp.has("noise")) {
      if (qp.has("noise")) { S.noise = +qp.get("noise"); ui.noise.value = S.noise; ui.nv.textContent = pct(S.noise, 0); }
      S.judge = qp.get("judge") === "real" && DATA ? "real" : qp.has("judge") || qp.has("noise") ? "sim" : S.judge;
      rebuild();
    }
    instant(() => {
      if (kind === "tour" && qp.has("ask")) { if (qp.get("ask") === "all") askAll(); else for (let n = +qp.get("ask"); n > 0; n--) askPair(false); }
      if (kind === "tester" && qp.has("tri")) for (let n = +qp.get("tri"); n > 0; n--) { sampleTriangle(false); if (S1.lastTri.cyc && !qp.has("go")) break; }
      if ((kind === "tour" || kind === "tester") && qp.has("spot")) S1.spot = +qp.get("spot") - 1;
      if (kind === "qs" && qp.has("qs")) S3.step = Math.min(+qp.get("qs"), maxStep());
      if (kind === "qs" && qp.has("sel")) { const p = S3.run.wrong[0]; if (p) S3.sel = { top: p.top, bot: p.bot }; }
      if (kind === "charge" && qp.has("wrong")) S3.wi = Math.max(0, Math.min(+qp.get("wrong") - 1, S3.run.wrong.length - 1));
      render();
    });
  }
  const qp = new URLSearchParams(location.search);
  if ([...qp.keys()].length) fromQuery(qp);
  return { stage: ui.stage, key };
}

/* ====================================================================== */
/* Figure 5.5: which cities are valid pivots (Claim 5.2.4 and Markov)      */
/* ====================================================================== */
function PivotFig(fig, cfg) {
  const S = { judge: DATA ? "real" : "sim", noise: 0.1, g: 0 };
  const sel = hel("select", "w5-select");
  sel.setAttribute("aria-label", "The group W");
  const wrap = hel("label", "w5-sellab", `<span class="w5-lab">Group W</span>`);
  wrap.appendChild(sel);
  const ui = chrome(fig, { ...cfg, actions: [], extra: wrap });
  const svg = ui.svg;
  svg.setAttribute("viewBox", "0 0 1000 430");
  svg.classList.remove("anim");
  const syncJudge = wireJudge(ui, S, () => { S.g = 0; rebuild(); });
  let J = null, groups = [], hover = -1;

  function listGroups() {
    const out = [];
    runOf(J).levels.forEach((lvl, d) => lvl.segs.forEach(sg => {
      const m = sg.end - sg.start;
      if (sg.pivot == null || m < 6) return;
      const what = d === 0 ? `all ${m} cities` : sg.side === "L" ? `the ${m} cities that beat ${CITIES[sg.from]}` : `the ${m} cities ${CITIES[sg.from]} beats`;
      out.push({ d, sg, m, label: d === 0 ? what : `round ${d + 1}: ${what}` });
    }));
    return out;
  }
  function rebuild() {
    J = getJudge(S.judge, S.noise);
    groups = listGroups();
    sel.innerHTML = groups.map((g, k) => `<option value="${k}">${g.label}</option>`).join("");
    S.g = Math.min(S.g, groups.length - 1); sel.value = String(S.g);
    syncJudge(); render();
  }
  sel.addEventListener("change", () => { S.g = +sel.value; render(); });

  function render() {
    svg.innerHTML = "";
    const G = groups[S.g], info = G.sg.info, m = G.m, Wv = info.W;
    const W = 1000, H = 430, ml = 70, mr = 24, mt = 30, mb = 56;
    const inMin = Math.ceil(m / 6), inMax = m - 1 - Math.ceil(m / 6), cap = info.cap;
    const ymax = Math.max(4, Math.ceil(Math.max(...info.cyc, cap) * 1.18));
    const x = v => ml + (W - ml - mr) * (v + 0.5) / m;
    const y = v => H - mb - (H - mt - mb) * v / ymax;
    const valid = k => info.inn[k] >= inMin && info.inn[k] <= inMax && info.cyc[k] <= cap;
    // the regions the proof rules out
    if (inMin > 0) el("rect", { class: "pv-band", x: x(-0.5), y: y(ymax), width: x(inMin - 0.5) - x(-0.5), height: y(0) - y(ymax) }, svg);
    if (inMax < m - 1) el("rect", { class: "pv-band", x: x(inMax + 0.5), y: y(ymax), width: x(m - 0.5) - x(inMax + 0.5), height: y(0) - y(ymax) }, svg);
    if (cap < ymax) el("rect", { class: "pv-band top", x: x(-0.5), y: y(ymax), width: x(m - 0.5) - x(-0.5), height: y(Math.max(cap, 0)) - y(ymax) }, svg);
    for (let v = 0; v <= ymax; v += Math.max(1, Math.round(ymax / 6))) {
      el("line", { class: "pv-grid", x1: x(-0.5), x2: x(m - 0.5), y1: y(v), y2: y(v) }, svg);
      el("text", { class: "pv-tick", x: x(-0.5) - 8, y: y(v) + 4.5, "text-anchor": "end" }, svg, String(v));
    }
    for (let v = 0; v < m; v += m > 16 ? 5 : 2) el("text", { class: "pv-tick", x: x(v), y: y(0) + 20, "text-anchor": "middle" }, svg, String(v));
    el("line", { class: "pv-axis", x1: x(-0.5), x2: x(m - 0.5), y1: y(0), y2: y(0) }, svg);
    el("text", { class: "pv-title", x: (x(-0.5) + x(m - 0.5)) / 2, y: H - 10, "text-anchor": "middle" }, svg, "deg_in(v): how many cities of W beat v");
    el("text", { class: "pv-title", x: 16, y: (y(0) + y(ymax)) / 2, "text-anchor": "middle", transform: `rotate(-90 16 ${(y(0) + y(ymax)) / 2})` }, svg, "C(v, W): cycles in W through v");
    // the cap, the average, and what each band means
    el("line", { class: "pv-cap", x1: x(-0.5), x2: x(m - 0.5), y1: y(cap), y2: y(cap) }, svg);
    el("text", { class: "pv-lab strong", x: x(m - 0.5) - 6, y: y(cap) - 7, "text-anchor": "end" }, svg, `cap 3γ·C(W)/|W| = ${cap.toFixed(1)}  (γ = ${GAMMA})`);
    if (info.avg > 0) {
      el("line", { class: "pv-avg", x1: x(-0.5), x2: x(m - 0.5), y1: y(info.avg), y2: y(info.avg) }, svg);
      el("text", { class: "pv-lab", x: x(m - 0.5) - 6, y: y(info.avg) + (cap - info.avg > ymax * 0.12 ? -7 : 17), "text-anchor": "end" }, svg, `average 3·C(W)/|W| = ${info.avg.toFixed(2)}`);
    }
    if (inMin > 0) el("text", { class: "pv-lab", x: x(-0.5) + 6, y: y(ymax) + 18 }, svg, "A: deg_in < |W|/6");
    if (inMax < m - 1) el("text", { class: "pv-lab", x: x(m - 0.5) - 6, y: y(ymax) + 18, "text-anchor": "end" }, svg, "B: deg_out < |W|/6");
    // the cities; several on the same spot sit side by side
    const seen = new Map();
    Wv.forEach((v, k) => {
      const key = info.inn[k] + ":" + info.cyc[k], n = seen.get(key) || 0; seen.set(key, n + 1);
      const px = x(info.inn[k]) + (n ? (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 17 : 0), py = y(info.cyc[k]);
      const isP = v === G.sg.pivot, ok = valid(k);
      const g = el("g", { class: "pv-dot" + (isP ? " piv" : ok ? " ok" : "") + (v === hover ? " hov" : ""), transform: `translate(${px.toFixed(1)},${py.toFixed(1)})`, tabindex: "-1" }, svg);
      el("circle", { r: isP ? 9 : 6.5 }, g);
      el("circle", { class: "hit", r: 13 }, g);
      g.__k = k;
      if (isP || v === hover) el("text", { class: "pv-name" + (isP ? " piv" : ""), x: 0, y: -15, "text-anchor": "middle" }, g, CITIES[v]);
    });
    // readout
    const mid = Wv.filter((v, k) => info.inn[k] >= inMin && info.inn[k] <= inMax).length;
    const over = info.cyc.filter(c => c > cap).length, nOk = Wv.filter((v, k) => valid(k)).length;
    const pk = info.idx.get(G.sg.pivot);
    ui.msg.innerHTML = `Claim 5.2.4: ${plural(mid, "city", "cities")} of W have both degrees at least |W|/6 (it promises at least |W|/5 = ${(m / 5).toFixed(1)}). ` +
      `Markov: ${over ? red(over) : "none"} lie on more than the cap (at most |W|/γ = ${(m / GAMMA).toFixed(1)} can). ` +
      (info.fallback ? `No city passes both tests in so small a group, so the quicksort takes the most balanced one, <b>${CITIES[G.sg.pivot]}</b>.`
                     : `The quicksort takes the most balanced valid pivot, <b class="w5-piv">${CITIES[G.sg.pivot]}</b>: ${info.inn[pk]} beat it, it beats ${info.out[pk]}.`);
    ui.stats.innerHTML = stat("|W|", m) + stat("C(W)", info.cW ? red(info.cW) : 0) + stat("Valid pivots", nOk, ` / ${m}`);
  }
  svg.addEventListener("mousemove", e => {
    const g = e.target.closest(".pv-dot");
    const G = groups[S.g], info = G.sg.info;
    const v = g ? info.W[g.__k] : -1;
    if (v !== hover) { hover = v; render(); }
    if (v < 0) return hideTip();
    const k = info.idx.get(v), m = G.m, inMin = Math.ceil(m / 6), inMax = m - 1 - Math.ceil(m / 6);
    const why = info.inn[k] < inMin ? "too few cities of W beat it" : info.inn[k] > inMax ? "it beats too few cities of W" : info.cyc[k] > info.cap ? "on too many cycles" : "";
    showTip(e, `<b>${CITIES[v]}</b><br>${info.inn[k]} of the other ${m - 1} in W beat it; it beats ${info.out[k]}<br>on ${plural(info.cyc[k], "cycle")} inside W<br>` +
      (why ? `<span class="muted">not a valid pivot: ${why}</span>` : `<span class="w5-ok">valid pivot</span>`));
  });
  svg.addEventListener("mouseleave", () => { if (hover >= 0) { hover = -1; render(); } hideTip(); });
  function key(e) {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      S.g = (S.g + (e.key === "ArrowRight" ? 1 : -1) + groups.length) % groups.length;
      sel.value = String(S.g); render(); return true;
    }
    return false;
  }
  rebuild();
  return { stage: ui.stage, key };
}

/* ====================================================================== */
/* Mounting                                                                */
/* ====================================================================== */
const TITLES = {
  tour:   { kicker: "Figure 5.1 · §5.1, Definition 5.1.1", title: "The judge’s answers form a tournament",
            sub: "Thirty cities. Each query asks the judge about one pair and reveals one arrow, from winner to loser. A cycle means no ranking can fit." },
  close:  { kicker: "Figure 5.2 · §5.2, ε-close", title: "Close to a ranking: flip a few answers",
            sub: "The cities in the order of the best ranking π we found. Blue arcs agree with π; red arcs are the answers that would have to be flipped." },
  tester: { kicker: "Figure 5.3 · §5.2, the tester and Lemma 5.2.2", title: "Sample triangles, reject on a cycle",
            sub: "Each step queries the three pairs among three random cities. Every triangle that is not a cycle lowers how common cycles can be." },
  qs:     { kicker: "Figure 5.4 · Proof of Lemma 5.2.3", title: "Careful-pivot quicksort, inside the graph",
            sub: "Each group picks a pivot; the cities that beat it move left of its line, the rest move right. Red marks a pair the final order gets wrong." },
  pivot:  { kicker: "Figure 5.5 · Claim 5.2.4 and Markov’s inequality", title: "A good pivot always exists",
            sub: "Each dot is a city of the group W. A valid pivot has at least |W|/6 cities on each side and lies on few of W’s cycles." },
  charge: { kicker: "Figure 5.6 · Claim 5.2.5", title: "Every wrong pair is paid for by a cycle",
            sub: "The order π that the quicksort of Figure 5.4 produced. Each wrong pair, with the pivot that split it, is a cycle through that pivot." },
};
function mountAll() {
  document.querySelectorAll("figure.w5-fig[data-fig]").forEach(fig => {
    if (fig.__w5) return;
    const kind = fig.dataset.fig, t = TITLES[kind];
    if (!t) return;
    try {
      fig.__w5 = kind === "pivot" ? PivotFig(fig, { kind, ...t }) : GraphFig(fig, { kind, ...t });
      FIGS.push(fig.__w5);
    } catch (err) {
      console.error("Week 5 figure", kind, err);
    }
  });
}
window.W5 = { mountAll };
})();
