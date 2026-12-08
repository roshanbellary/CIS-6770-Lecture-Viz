/* Lecture 6 — the model.
 *
 * Pure functions over small graphs: the running example and the objects the
 * proof in §6.3 builds from a sample V1 (clusters, vertex types, the candidate
 * clustering A', the disagreement sets P and W, and witness P3 copies).
 * Runs in the browser (window.L6) and in Node (module.exports) for the tests.
 *
 * Conventions, matching the notes:
 *   - graphs are simple and undirected; adj is a symmetric n*n 0/1 array with a zero diagonal
 *   - pairs are ORDERED: |P|, |W| and distances count both (i,j) and (j,i); the diagonal never counts
 *   - an induced P3 is written [a, c, b]: edges a–c and c–b present, a–b absent (c is the centre)
 */
(function (root) {
  "use strict";
  var L6 = root.L6 || (root.L6 = {});

  /* ---------- randomness (seeded, so every default view is reproducible) ---------- */

  L6.rng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  function shuffled(arr, rand) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }
  L6.shuffled = shuffled;

  function range(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }
  L6.range = range;

  /* ---------- graphs ---------- */

  function emptyGraph(n) {
    return { n: n, adj: new Uint8Array(n * n), group: new Int8Array(n), pos: [] };
  }
  function setEdge(g, i, j, v) {
    if (i === j) return;
    g.adj[i * g.n + j] = v; g.adj[j * g.n + i] = v;
  }
  L6.emptyGraph = emptyGraph;
  L6.setEdge = setEdge;

  L6.has = function (g, i, j) { return i !== j && g.adj[i * g.n + j] === 1; };
  var has = L6.has;

  L6.deg = function (g, i) {
    var d = 0, row = i * g.n;
    for (var j = 0; j < g.n; j++) d += g.adj[row + j];
    return d;
  };

  L6.neighbors = function (g, i, verts) {
    var out = [];
    if (verts) { for (var k = 0; k < verts.length; k++) if (has(g, i, verts[k])) out.push(verts[k]); }
    else { for (var j = 0; j < g.n; j++) if (has(g, i, j)) out.push(j); }
    return out;
  };

  /* First induced P3 inside verts, or null. */
  L6.findP3 = function (g, verts) {
    for (var ci = 0; ci < verts.length; ci++) {
      var c = verts[ci], nb = [];
      for (var k = 0; k < verts.length; k++) if (has(g, c, verts[k])) nb.push(verts[k]);
      for (var x = 0; x < nb.length; x++)
        for (var y = x + 1; y < nb.length; y++)
          if (!has(g, nb[x], nb[y])) return [nb[x], c, nb[y]];
    }
    return null;
  };

  /* Every induced P3 inside verts (default: the whole graph). */
  L6.inducedP3s = function (g, verts) {
    verts = verts || range(g.n);
    var out = [];
    for (var ci = 0; ci < verts.length; ci++) {
      var c = verts[ci], nb = [];
      for (var k = 0; k < verts.length; k++) if (has(g, c, verts[k])) nb.push(verts[k]);
      for (var x = 0; x < nb.length; x++)
        for (var y = x + 1; y < nb.length; y++)
          if (!has(g, nb[x], nb[y])) out.push([nb[x], c, nb[y]]);
    }
    return out;
  };

  /* Connected components of G[verts]. */
  L6.components = function (g, verts) {
    var seen = {}, out = [];
    for (var s = 0; s < verts.length; s++) {
      if (seen[verts[s]]) continue;
      var comp = [], stack = [verts[s]]; seen[verts[s]] = true;
      while (stack.length) {
        var u = stack.pop(); comp.push(u);
        for (var k = 0; k < verts.length; k++) {
          var w = verts[k];
          if (!seen[w] && has(g, u, w)) { seen[w] = true; stack.push(w); }
        }
      }
      comp.sort(function (a, b) { return a - b; });
      out.push(comp);
    }
    return out;
  };

  /* ---------- §6.2: the Pivot algorithm ----------
   * order is the pivot priority: at each step the first still-unclustered vertex in
   * order is the pivot, and its cluster is itself plus its unclustered neighbours. */
  L6.pivot = function (g, order) {
    var left = new Uint8Array(g.n), steps = [], i;
    for (i = 0; i < g.n; i++) left[i] = 1;
    for (var o = 0; o < order.length; o++) {
      var v = order[o];
      if (!left[v]) continue;
      var cluster = [v];
      for (i = 0; i < g.n; i++) if (left[i] && has(g, v, i)) cluster.push(i);
      for (i = 0; i < cluster.length; i++) left[cluster[i]] = 0;
      steps.push({ pivot: v, cluster: cluster });
    }
    return { steps: steps };
  };

  /* ---------- §6.3.1: what a P3-free V1 imposes on everyone else ---------- */

  L6.classify = function (g, V1) {
    var n = g.n, i, k;
    var res = {
      V1: V1.slice(), ok: true, p3: null, clusters: [],
      type: new Array(n), attach: new Int16Array(n).fill(-1), witness: new Array(n).fill(null)
    };
    res.p3 = L6.findP3(g, V1);
    if (res.p3) { res.ok = false; for (i = 0; i < n; i++) res.type[i] = V1.indexOf(i) >= 0 ? "v1" : "none"; return res; }

    var clusters = L6.components(g, V1);
    clusters.sort(function (a, b) { return b.length - a.length || a[0] - b[0]; });
    res.clusters = clusters;
    var cl = new Int16Array(n).fill(-1);
    for (k = 0; k < clusters.length; k++) for (i = 0; i < clusters[k].length; i++) cl[clusters[k][i]] = k;

    for (i = 0; i < n; i++) {
      if (cl[i] >= 0) { res.type[i] = "v1"; res.attach[i] = cl[i]; continue; }
      var nb = L6.neighbors(g, i, V1);
      if (nb.length === 0) { res.type[i] = "free"; continue; }
      // Two neighbours in different clusters: the P3 j – i – k of the notes' proof.
      var w = null;
      for (var x = 1; x < nb.length && !w; x++) if (cl[nb[x]] !== cl[nb[0]]) w = [nb[0], i, nb[x]];
      // Otherwise all neighbours sit in one cluster; missing part of it gives i – j – k.
      if (!w) {
        var C = clusters[cl[nb[0]]];
        if (nb.length < C.length) {
          for (k = 0; k < C.length; k++) if (!has(g, i, C[k])) { w = [i, nb[0], C[k]]; break; }
        }
      }
      if (w) { res.type[i] = "bad"; res.witness[i] = w; }
      else { res.type[i] = "att"; res.attach[i] = cl[nb[0]]; }
    }
    return res;
  };

  /* The candidate clustering A': each C_l plus the vertices attached to it; everyone else alone. */
  L6.candidate = function (g, cls) {
    var n = g.n, cid = new Int16Array(n), next = cls.clusters.length;
    for (var i = 0; i < n; i++) cid[i] = cls.attach[i] >= 0 ? cls.attach[i] : next++;
    return { cid: cid, k: next };
  };

  /* P = {(i,j): A_ij != A'_ij},  W = pairs of P not both of type (iii). */
  L6.diff = function (g, cls) {
    var n = g.n, cand = L6.candidate(g, cls);
    var P = new Uint8Array(n * n), W = new Uint8Array(n * n), nP = 0, nW = 0, bound = 0;
    for (var i = 0; i < n; i++) {
      if (cls.type[i] === "free") bound += L6.deg(g, i);
      for (var j = 0; j < n; j++) {
        if (i === j) continue;
        var a = g.adj[i * n + j] === 1, ap = cand.cid[i] === cand.cid[j];
        if (a === ap) continue;
        P[i * n + j] = 1; nP++;
        if (!(cls.type[i] === "free" && cls.type[j] === "free")) { W[i * n + j] = 1; nW++; }
      }
    }
    return { P: P, W: W, nP: nP, nW: nW, nBlind: nP - nW, bound: bound, cid: cand.cid };
  };

  /* Claim 6.3.3: for (i,j) in W, an induced P3 inside V1 ∪ {i,j}, and which of the proof's cases gives it. */
  L6.witness = function (g, cls, i, j) {
    if (i === j || !cls.ok) return null;
    var ti = cls.type[i], tj = cls.type[j];
    if (ti === "bad") return { kase: 1, p3: cls.witness[i], bad: i };
    if (tj === "bad") return { kase: 1, p3: cls.witness[j], bad: j };
    var a = has(g, i, j), li = cls.attach[i], lj = cls.attach[j];
    if (li >= 0 && li === lj) {
      if (a) return null;                                   // they agree: not in P
      return { kase: 2, p3: [i, cls.clusters[li][0], j], cluster: li };
    }
    if (!a) return null;                                    // A = A' = 0
    if (li < 0 && lj < 0) return null;                      // both unattached: in P but not in W
    if (li < 0) { var t = i; i = j; j = t; li = lj; }      // make i the attached one
    var C = cls.clusters[li];
    for (var k = 0; k < C.length; k++) if (C[k] !== i && !has(g, j, C[k])) return { kase: 3, p3: [j, i, C[k]], cluster: li };
    return null;
  };

  /* ---------- distance to the nearest equivalence relation (Definition 6.3.1) ----------
   * Exact distance is NP-hard (cluster editing), so we return honest bounds:
   *   upper: the best clustering a seeded local search finds
   *   lower: a packing of induced P3 copies that share no pair — each needs its own edit
   * Both in ORDERED pairs. */
  function clusteringCost(g, cid) {
    var n = g.n, c = 0;
    for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) {
      if (i === j) continue;
      if ((g.adj[i * n + j] === 1) !== (cid[i] === cid[j])) c++;
    }
    return c;
  }
  L6.clusteringCost = clusteringCost;

  function localSearch(g, start, rand) {
    var n = g.n, cid = Int16Array.from(start), improved = true, guard = 0;
    while (improved && guard++ < 200) {
      improved = false;
      var order = shuffled(range(n), rand);
      for (var o = 0; o < n; o++) {
        var v = order[o], gain = {}, own = 0, j;
        // cost of v sitting in cluster c = (#non-neighbours in c) + (#neighbours outside c)
        var degv = L6.deg(g, v), size = {}, nbIn = {};
        for (j = 0; j < n; j++) {
          if (j === v) continue;
          size[cid[j]] = (size[cid[j]] || 0) + 1;
          if (has(g, v, j)) nbIn[cid[j]] = (nbIn[cid[j]] || 0) + 1;
        }
        var best = -1, bestCost = degv;                       // singleton: lose every edge
        for (var c in size) {
          var cost = (size[c] - (nbIn[c] || 0)) + (degv - (nbIn[c] || 0));
          if (cost < bestCost || (cost === bestCost && +c === cid[v])) { bestCost = cost; best = +c; }
        }
        var cur = cid[v], curCost = ((size[cur] || 0) - (nbIn[cur] || 0)) + (degv - (nbIn[cur] || 0));
        if (bestCost < curCost) {
          if (best === -1) { var fresh = 0; while (size[fresh] !== undefined || fresh === cur) fresh++; cid[v] = fresh; }
          else cid[v] = best;
          improved = true;
        }
      }
    }
    return cid;
  }

  function p3Packing(g, rand) {
    var n = g.n, all = L6.inducedP3s(g), best = 0;
    for (var tries = 0; tries < 24; tries++) {
      var used = new Uint8Array(n * n), count = 0, order = shuffled(all, rand);
      for (var k = 0; k < order.length; k++) {
        var a = order[k][0], c = order[k][1], b = order[k][2];
        if (used[a * n + c] || used[c * n + b] || used[a * n + b]) continue;
        used[a * n + c] = used[c * n + a] = used[c * n + b] = used[b * n + c] = used[a * n + b] = used[b * n + a] = 1;
        count++;
      }
      if (count > best) best = count;
    }
    return best;
  }

  L6.nearest = function (g) {
    if (g._nearest) return g._nearest;
    var rand = L6.rng(20261130), n = g.n, best = null, bestCost = Infinity;
    var starts = [Int16Array.from(g.group), Int16Array.from(range(n))];
    for (var s = 0; s < 14; s++) {
      var start = s < starts.length ? starts[s] : Int16Array.from(range(n).map(function () { return Math.floor(rand() * 6); }));
      var cid = localSearch(g, start, rand), cost = clusteringCost(g, cid);
      if (cost < bestCost) { bestCost = cost; best = cid; }
    }
    // relabel clusters 0..k-1 by size (largest first)
    var members = {};
    for (var i = 0; i < n; i++) (members[best[i]] = members[best[i]] || []).push(i);
    var groups = Object.keys(members).map(function (k) { return members[k]; })
      .sort(function (a, b) { return b.length - a.length || a[0] - b[0]; });
    var out = new Int16Array(n);
    groups.forEach(function (grp, k) { grp.forEach(function (v) { out[v] = k; }); });
    g._nearest = { cid: out, k: groups.length, groups: groups, upper: bestCost, lower: 2 * p3Packing(g, rand) };
    return g._nearest;
  };

  /* ---------- sampling and the tester ---------- */

  L6.sampleV1 = function (g, r, rand) {
    return shuffled(range(g.n), rand).slice(0, Math.min(r, g.n)).sort(function (a, b) { return a - b; });
  };

  /* The tester of §6.3 with the sample split as in the proof: |V1| = r, |V2| = t, disjoint. */
  L6.runTester = function (g, r, t, rand) {
    var s = shuffled(range(g.n), rand), V1 = s.slice(0, r), V = s.slice(0, Math.min(g.n, r + t));
    if (L6.findP3(g, V1)) return { accept: false, where: "V1", V1: V1, V2: V.slice(r) };
    if (L6.findP3(g, V)) return { accept: false, where: "V2", V1: V1, V2: V.slice(r) };
    return { accept: true, where: null, V1: V1, V2: V.slice(r) };
  };

  /* ---------- the running example ----------
   * 42 answers. Three groups the judge mostly treats as equivalent (with a few verdicts
   * missing), four "bridge" answers it ties to two groups at once, and eleven stragglers
   * whose verdicts among themselves are not transitive at all. */
  function buildExample() {
    var rand = L6.rng(677), n = 42, g = emptyGraph(n), clean = emptyGraph(n);
    var groups = [
      { size: 12, cx: 0.215, cy: 0.35, R: 0.150 },   // A
      { size: 9,  cx: 0.640, cy: 0.245, R: 0.125 },  // B
      { size: 6,  cx: 0.360, cy: 0.800, R: 0.095 },  // C
      { size: 4 },                                    // bridges (placed by hand)
      { size: 11, cx: 0.800, cy: 0.715, R: 0.170 }   // stragglers
    ];
    var members = [], v = 0, gi, i, j;
    for (gi = 0; gi < groups.length; gi++) {
      members.push([]);
      for (i = 0; i < groups[gi].size; i++) { g.group[v] = gi; clean.group[v] = gi; members[gi].push(v); v++; }
    }
    // positions: sunflower discs per group; bridges between the groups they tie together
    var golden = Math.PI * (3 - Math.sqrt(5));
    for (gi = 0; gi < groups.length; gi++) {
      var G = groups[gi];
      if (gi === 3) continue;
      for (i = 0; i < G.size; i++) {
        var rr = G.R * Math.sqrt((i + 0.6) / G.size), th = i * golden + gi * 1.3;
        g.pos[members[gi][i]] = { x: G.cx + rr * Math.cos(th) * 0.8, y: G.cy + rr * Math.sin(th) * 1.12 };
      }
    }
    var bridgePos = [{ x: 0.425, y: 0.20 }, { x: 0.445, y: 0.375 }, { x: 0.255, y: 0.615 }, { x: 0.545, y: 0.545 }];
    members[3].forEach(function (b, k) { g.pos[b] = bridgePos[k]; });
    clean.pos = g.pos;

    // planted cliques
    for (gi = 0; gi < 3; gi++)
      for (i = 0; i < members[gi].length; i++)
        for (j = i + 1; j < members[gi].length; j++) { setEdge(g, members[gi][i], members[gi][j], 1); setEdge(clean, members[gi][i], members[gi][j], 1); }

    function pick(arr) { return arr[Math.floor(rand() * arr.length)]; }
    function dropWithin(gi, count) {
      var guard = 0;
      while (count > 0 && guard++ < 500) {
        var a = pick(members[gi]), b = pick(members[gi]);
        if (a !== b && has(g, a, b)) { setEdge(g, a, b, 0); count--; }
      }
    }
    function addAcross(ga, gb, count) {
      var guard = 0;
      while (count > 0 && guard++ < 500) {
        var a = pick(members[ga]), b = pick(members[gb]);
        if (!has(g, a, b)) { setEdge(g, a, b, 1); count--; }
      }
    }
    dropWithin(0, 7); dropWithin(1, 4); dropWithin(2, 1);
    addAcross(0, 1, 5); addAcross(1, 2, 2); addAcross(0, 2, 2);

    // bridges: tied to (most of) two groups at once
    var ties = [[0, 1], [0, 1], [0, 2], [1, 2]];
    members[3].forEach(function (b, k) {
      ties[k].forEach(function (gi, which) {
        var p = which === 0 ? 0.85 : 0.7;
        members[gi].forEach(function (u) { if (rand() < p) setEdge(g, b, u, 1); });
      });
    });
    setEdge(g, members[3][0], members[3][1], 1);

    // stragglers: a non-transitive tangle, plus a few stray ties into the groups
    for (i = 0; i < members[4].length; i++)
      for (j = i + 1; j < members[4].length; j++)
        if (rand() < 0.42) setEdge(g, members[4][i], members[4][j], 1);
    addAcross(4, 1, 4); addAcross(4, 2, 3); addAcross(4, 0, 2);

    g.members = members; clean.members = members;
    g.name = "running example"; clean.name = "equivalence relation";
    // a fixed "arbitrary" order of the vertices, for showing the matrix without its structure
    g.arbitrary = shuffled(range(n), L6.rng(4242)); clean.arbitrary = g.arbitrary;
    return { g: g, clean: clean };
  }

  var ex = buildExample();
  L6.G = ex.g;
  L6.Gclean = ex.clean;

  /* A fixed, well-behaved default V1 for Figures 6 and 7: P3-free, three real clusters,
   * and every kind of vertex present. Found by a seeded search so it never changes. */
  L6.defaultV1 = (function () {
    var rand = L6.rng(31), g = L6.G, best = null, bestScore = -1;
    for (var tries = 0; tries < 4000; tries++) {
      var V1 = L6.sampleV1(g, 7, rand), cls = L6.classify(g, V1);
      if (!cls.ok) continue;
      var big = cls.clusters.filter(function (c) { return c.length >= 2; }).length;
      var counts = { bad: 0, att: 0, free: 0 };
      cls.type.forEach(function (t) { if (counts[t] !== undefined) counts[t]++; });
      var d = L6.diff(g, cls);
      if (big < 3 || cls.clusters.length > 4 || counts.bad < 4 || counts.free < 5 || d.nBlind < 6) continue;
      var score = Math.min(counts.bad, 8) + Math.min(counts.free, 8) + Math.min(counts.att, 14) + Math.min(d.nBlind, 14) / 2 - (cls.clusters.length - 3) * 2;
      if (score > bestScore) { bestScore = score; best = V1; }
    }
    return best || L6.sampleV1(g, 7, L6.rng(1));
  })();

  if (typeof module !== "undefined" && module.exports) module.exports = L6;
})(typeof window !== "undefined" ? window : globalThis);
