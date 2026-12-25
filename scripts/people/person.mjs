// One person, put together: every piece with its colour slot, its normals, its soft shading, its seams and the bones that move it.
import * as L from "./lib.mjs";

import { anatomy, track, gridded } from "./people.mjs";

import { rims, foldIn, compact } from "./cloth.mjs";

import { weights, weigh, skinTo, toRest, BONES } from "./weights.mjs";

import { FIT, trousers, tee, shoeParts, shoe, print2, collarY, cyaw, syaw } from "./wear.mjs";

import { handSculpt, HAND_SCALE, HAND_YAW } from "./hand.mjs";

import { blouson, ribs, hoodForm, LOOSE, CUFF, RIB, raise, POUCH, WELT } from "./blouson.mjs";

const {clamp: clamp, mix: mix, smooth: smooth, smin: smin, smax: smax, ell: ell, cone: cone, noise: noise} = L;

export const SLOT = {
  SKIN: 0,
  SHIRT: 1,
  PANTS: 2,
  SHOE: 3,
  DARK: 4,
  SOLE: 5
};

export const BUDGET = {
  hi: {
    top: 7200,
    pants: 6400,
    upper: 1700,
    sole: 420,
    arm: 1e3,
    lace: 1,
    band: 1
  },
  lo: {
    top: 2300,
    pants: 2100,
    upper: 560,
    sole: 170,
    arm: 320,
    lace: 0,
    band: 0
  }
};

export const join = (...M) => {
  let n = 0;
  const pos = [], nor = [], tri = [];
  for (const m of M) {
    pos.push(...m.pos);
    nor.push(...m.nor);
    for (const t of m.tri) tri.push(t + n);
    n += m.pos.length / 3;
  }
  return {
    pos: Float64Array.from(pos),
    nor: Float64Array.from(nor),
    tri: Uint32Array.from(tri)
  };
};

export const mirror = m => {
  const p = Float64Array.from(m.pos), n = Float64Array.from(m.nor), t = Uint32Array.from(m.tri);
  for (let i = 0; i < p.length; i += 3) {
    p[i] *= -1;
    n[i] *= -1;
  }
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i];
    t[i] = t[i + 1];
    t[i + 1] = a;
  }
  return {
    pos: p,
    nor: n,
    tri: t
  };
};

// the fine sheet's own normals, read at the coarse sheet's corners
export function normalsFrom(m, fine) {
  const N = L.meshNormals(fine.pos, fine.tri), nb = L.neighbours(fine.pos.length / 3, fine.tri);
  const S = Float64Array.from(N);
  for (let i = 0; i < nb.length; i++) {
    for (const j of nb[i]) for (let k = 0; k < 3; k++) S[i * 3 + k] += N[j * 3 + k] * .5;
    const l = Math.hypot(S[i * 3], S[i * 3 + 1], S[i * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) S[i * 3 + k] /= l;
  }
  const look = L.closest(fine, .014), own = L.meshNormals(m.pos, m.tri), O = new Float64Array(m.pos.length);
  for (let i = 0; i < m.pos.length; i += 3) {
    const q = look(m.pos[i], m.pos[i + 1], m.pos[i + 2], 4);
    if (!q) {
      O[i] = own[i];
      O[i + 1] = own[i + 1];
      O[i + 2] = own[i + 2];
      continue;
    }
    const [t, a, b, c] = q, A = fine.tri[t] * 3, B = fine.tri[t + 1] * 3, C = fine.tri[t + 2] * 3, v = [ 0, 1, 2 ].map(k => S[A + k] * a + S[B + k] * b + S[C + k] * c), l = Math.hypot(...v) || 1;
    for (let k = 0; k < 3; k++) O[i + k] = v[k] / l;
  }
  return O;
}

// thin a sheet, keeping its rims
export function thin(fine, n, dens, lock = null) {
  const s = L.simplify(fine, n, {
    size: .6,
    dens: dens,
    lock: lock
  });
  L.flips(s, 2);
  return {
    pos: s.pos,
    tri: s.tri,
    nor: normalsFrom(s, fine)
  };
}

// a strip swept round a closed loop of frames: prof [[across, out, normal tilt]] -> the ribbed collar
export function band(points, prof, every = 1) {
  const k = points.length, pos = [], nor = [], tri = [], uv = [];
  const m = prof.length;
  let len = [ 0 ];
  for (let i = 1; i <= k; i++) len.push(len[i - 1] + Math.hypot(...[ 0, 1, 2 ].map(j => points[i % k].p[j] - points[i - 1].p[j])));
  for (let i = 0; i < k; i++) {
    const {p: p, c: c, n: n} = points[i];
    for (const [a, o] of prof) pos.push(...[ 0, 1, 2 ].map(j => p[j] + c[j] * a + n[j] * o));
  }
  for (let i = 0; i < k; i++) for (let j = 0; j < m - 1; j++) {
    const a = i * m + j, b = (i + 1) % k * m + j;
    tri.push(a, b, a + 1, b, b + 1, a + 1);
  }
  let N = L.meshNormals(pos, tri), s = 0;
  const mid = prof.reduce((q, p, i) => p[1] > prof[q][1] ? i : q, 0);
  for (let i = 0; i < k; i++) for (let j = 0; j < 3; j++) s += N[(i * m + mid) * 3 + j] * points[i].n[j];
  if (s < 0) {
    for (let i = 0; i < tri.length; i += 3) {
      const t = tri[i];
      tri[i] = tri[i + 1];
      tri[i + 1] = t;
    }
    N = L.meshNormals(pos, tri);
  }
  return {
    pos: Float64Array.from(pos),
    nor: N,
    tri: Uint32Array.from(tri),
    per: m,
    ring: k,
    len: len
  };
}

// a tube along a path, flattened: a lace
function tube(path, rx, ry, up, sides = 6) {
  const pos = [], tri = [], n = path.length;
  for (let i = 0; i < n; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)];
    let t = [ 0, 1, 2 ].map(k => b[k] - a[k]), l = Math.hypot(...t);
    t = t.map(q => q / l);
    const u = up(path[i]);
    let s = [ t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0] ];
    l = Math.hypot(...s) || 1;
    s = s.map(q => q / l);
    const w = [ s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0] ], e = i === 0 || i === n - 1 ? .35 : 1;
    for (let j = 0; j < sides; j++) {
      const q = j / sides * 6.28318 + .52, c = Math.cos(q) * rx * e, d = Math.sin(q) * ry * e;
      pos.push(...[ 0, 1, 2 ].map(k => path[i][k] + s[k] * c + w[k] * d));
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) {
    const a = i * sides + j, b = i * sides + (j + 1) % sides;
    tri.push(a, a + sides, b, b, a + sides, b + sides);
  }
  for (const [r, f] of [ [ 0, 1 ], [ n - 1, 0 ] ]) for (let j = 1; j < sides - 1; j++) f ? tri.push(r * sides, r * sides + j, r * sides + j + 1) : tri.push(r * sides, r * sides + j + 1, r * sides + j);
  {
    let v = 0;
    for (let i = 0; i < tri.length; i += 3) {
      const a = tri[i] * 3, b = tri[i + 1] * 3, c = tri[i + 2] * 3;
      v += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) + pos[a + 1] * (pos[b + 2] * pos[c] - pos[b] * pos[c + 2]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
    }
    if (v < 0) for (let i = 0; i < tri.length; i += 3) {
      const t = tri[i];
      tri[i] = tri[i + 1];
      tri[i + 1] = t;
    }
  }
  return {
    pos: Float64Array.from(pos),
    tri: Uint32Array.from(tri),
    nor: L.meshNormals(pos, tri)
  };
}

// ---- the pieces ----
export function rimFrames(m, nor, loop, smoothing = 6) {
  const k = loop.length;
  let P = loop.map(v => [ m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2] ]), N = loop.map(v => [ nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2] ]);
  for (let s = 0; s < smoothing; s++) {
    P = P.map((p, i) => p.map((q, j) => q * .5 + (P[(i + 1) % k][j] + P[(i + k - 1) % k][j]) * .25));
    N = N.map((p, i) => p.map((q, j) => q * .5 + (N[(i + 1) % k][j] + N[(i + k - 1) % k][j]) * .25));
  }
  return P.map((p, i) => {
    const a = P[(i + k - 1) % k], b = P[(i + 1) % k], t = [ 0, 1, 2 ].map(j => b[j] - a[j]), n0 = N[i], l0 = Math.hypot(...n0), n = n0.map(q => q / l0);
    let c = [ n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0] ];
    const l = Math.hypot(...c) || 1;
    return {
      p: p,
      n: n,
      c: c.map(q => -q / l)
    };
  });
}

// even the points out along a loop
export function resample(F, n) {
  const k = F.length, S = [ 0 ];
  for (let i = 1; i <= k; i++) S.push(S[i - 1] + Math.hypot(...[ 0, 1, 2 ].map(j => F[i % k].p[j] - F[i - 1].p[j])));
  const T = S[k], o = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n * T;
    while (S[j + 1] < t) j++;
    const u = (t - S[j]) / (S[j + 1] - S[j]), a = F[j], b = F[(j + 1) % k], mixv = (x, y) => x.map((q, r) => q + (y[r] - q) * u), nn = v => {
      const l = Math.hypot(...v) || 1;
      return v.map(q => q / l);
    };
    o.push({
      p: mixv(a.p, b.p),
      n: nn(mixv(a.n, b.n)),
      c: nn(mixv(a.c, b.c))
    });
  }
  return o;
}

export function buildPerson(type, {lod: lod = "hi", log: log = () => {}, top: top = "tee"} = {}) {
  const A = anatomy(type), F = FIT[type], {K: K} = A, B = BUDGET[lod], out = [];
  const add = (name, slot, kind, m, extra = {}) => {
    out.push({
      name: name,
      slot: slot,
      kind: kind,
      ...m,
      ...extra
    });
    return m;
  };
  const P = cache("p" + type, () => trousers(A, F)), loose = top !== "tee", T = cache((loose ? "b" : "t") + type, () => loose ? blouson(A, type, {
    over: P.form,
    under: P.m
  }) : tee(A, F, {
    over: P.form,
    under: P.m
  })), SL = loose ? CUFF : F.tee.sleeve;
  log("cloth");
  // trousers: what the shirt covers is not there
    {
    const hide = F.tee.hem + .05;
    const cut = compact({
      pos: P.m.pos,
      tri: P.m.tri.filter((_, i) => {
        const t = i - i % 3;
        return [ 0, 1, 2 ].some(k => P.m.pos[P.m.tri[t + k] * 3 + 1] < hide);
      })
    });
    const s = thin(cut, B.pants, (x, y, z) => y < .16 ? 1.6 : 1);
    let m = {
      pos: s.pos,
      tri: s.tri,
      nor: s.nor
    };
    const outer = m.pos.length / 3, edges = [];
    for (const l of rims(m)) {
      let y = 0;
      for (const v of l) y += m.pos[v * 3 + 1];
      if (y / l.length < .2) {
        edges.push(l.map(v => [ m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2] ]));
        const f = foldIn(m, m.nor, l, .0026, .022);
        m = {
          pos: f.pos,
          nor: f.nor,
          tri: f.tri
        };
      }
    }
    add("trousers", SLOT.PANTS, "pants", m, {
      edges: edges,
      outer: outer
    });
  }
  const marchZ = (f, x, y) => {
    let z = .24;
    for (let i = 0; i < 90; i++) {
      const d = f(x, y, z);
      if (d < 2e-4) break;
      z -= Math.max(3e-4, d * .8);
    }
    return z;
  }, front = () => {
    const g = cache("front" + type, () => L.sheetField(T.m, [ -.07, .88, .02, .07, 1.42, .2 ], .004, T.form));
    return (x, y) => marchZ(g, x, y);
  };
  let fs0 = null;
  {
    // the neckline of the fine shirt decides the way the neckband leaves it; the thinned shirt keeps some of its points
    const upper = m => rims(m).map(l => ({
      l: l,
      y: l.reduce((q, v) => q + m.pos[v * 3 + 1], 0) / l.length
    })).reduce((a, b) => b.y > a.y ? b : a).l, FN = L.meshNormals(T.m.pos, T.m.tri), fl = upper(T.m), fr = rimFrames(T.m, FN, fl, 5), every = lod === "hi" ? 1.45 : 2.6, lk = new Set;
    for (let i = 0; i < fl.length; i += every) lk.add(fl[Math.floor(i)]);
    let m = thin(T.m, B.top, null, v => lk.has(v));
    const nl = upper(m);
    const skin = (x, y, z) => {
      const X = Math.abs(x);
      return smin(smin(A.neck(X, y, z), A.trunk(X, y, z), .03), A.girdle(X, y, z), .035) - 8e-4;
    }, g = [ 0, 0, 0, 0 ], unit = v => {
      const l = Math.hypot(...v) || 1;
      return v.map(q => q / l);
    }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], W = top === "jacket" ? .04 : .0175;
    let fs = nl.map(v => {
      const p = [ m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2] ];
      let f = null, bd = 9;
      for (const q of fr) {
        const d = Math.hypot(q.p[0] - p[0], q.p[1] - p[1], q.p[2] - p[2]);
        if (d < bd) {
          bd = d;
          f = q;
        }
      }
      // its upper edge lies close to the neck behind and at the sides, a finger's width off it in front
            let c = unit(f.c.map((q, j) => q * .9 + (j === 1 ? .22 : 0)));
      const want = mix(.0032, .0085, smooth(.01, .06, p[2]));
      for (let k = 0; k < 8; k++) {
        const t = p.map((q, j) => q + c[j] * W);
        L.grad(skin, t[0], t[1], t[2], 8e-4, g);
        const e = (skin(...t) - want) / Math.max(.5, g[3]);
        c = unit(t.map((q, j) => q - g[j] * e * .8 - p[j]));
      }
      return {
        p: p,
        c: c,
        n0: f.n
      };
    });
    const k = fs.length;
    for (let s = 0; s < 2; s++) fs = fs.map((f, i) => ({
      ...f,
      c: unit(f.c.map((q, j) => q * .5 + (fs[(i + 1) % k].c[j] + fs[(i + k - 1) % k].c[j]) * .25))
    }));
    fs = fs.map(f => {
      const d = dot(f.n0, f.c);
      return {
        p: f.p,
        c: f.c,
        n: unit(f.n0.map((q, j) => q - f.c[j] * d))
      };
    });
    fs0 = x => fs.reduce((a, b) => b.p[2] > 0 && Math.abs(b.p[0] - x) < Math.abs(a.p[0] - x) ? b : a, {
      p: [ 9, 0, 0 ]
    });
    const outer = m.pos.length / 3, edges = [];
    for (const l of rims(m)) {
      let y = 0;
      for (const v of l) y += m.pos[v * 3 + 1];
      if (y / l.length > 1.3) continue;
      edges.push(l.map(v => [ m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2] ]));
      const f = loose ? foldIn(m, m.nor, l, .005, .01, [ [ .45, -.25 ], [ 1.3, .2 ] ]) : foldIn(m, m.nor, l, .0022, .02);
      m = {
        pos: f.pos,
        nor: f.nor,
        tri: f.tri
      };
    }
    if (loose) {
      const hood = top === "hoodie";
      raise(m, (x, y, z) => z < .02 ? 0 : hood ? .0032 * smooth(0, -.01, POUCH(x, y)) : .0018 * smooth(0, -.006, WELT(Math.abs(x), y)) + .0014 * smooth(.013, .009, Math.abs(x)));
    }
    add("shirt", SLOT.SHIRT, "top", m, {
      edges: edges,
      outer: outer
    });
    const prof = lod === "hi" ? [ [ -.0042, -.0014 ], [ -.0036, 9e-4 ], [ -.0012, .0021 ], [ W * .4, .0025 ], [ W * .8, .0022 ], [ W * .97, .0013 ], [ W, -2e-4 ], [ W * .9, -.0014 ], [ W * .3, -.0018 ], [ -.005, -.0026 ] ] : [ [ -.0045, -.001 ], [ -.001, .0021 ], [ W * .92, .002 ], [ W, -4e-4 ], [ -.002, -.0028 ] ];
    const b = band(fs, prof);
    if (top !== "hoodie") add("neckband", SLOT.DARK, "top", {
      pos: b.pos,
      nor: b.nor,
      tri: b.tri
    });
    if (loose) {
      const r = ribs(A, P.form, lod);
      add("hemrib", SLOT.DARK, "top", r.hem);
      add("cuffR", SLOT.DARK, "arm", r.cuff);
      add("cuffL", SLOT.DARK, "arm", mirror(r.cuff));
    }
    if (top === "hoodie") {
      const f = hoodForm(A, type), fine = L.surfaceNets(f, [ -.18, 1.22, -.19, .18, 1.52, .14 ], .0055);
      L.settle(fine, f);
      L.relax(fine, f, 2, .4);
      const s = L.simplify(fine, lod === "hi" ? 3e3 : 760, {
        size: .5
      });
      L.settle(s, f, 1);
      L.flips(s);
      add("hood", SLOT.SHIRT, "top", {
        pos: s.pos,
        tri: s.tri,
        nor: L.fieldNormals(s, f, .0024)
      });
      // two cords out of the hood, lying on the chest
            const ff = front(), bits = [];
      for (const g of [ 1, -1 ]) {
        const pts = [], n = lod === "hi" ? 12 : 6, len = g > 0 ? .128 : .112;
        for (let i = 0; i <= n; i++) {
          const t = i / n, x = g * (.03 + .012 * t + .004 * Math.sin(t * 3.6 + g)), y = 1.358 + (LOOSE[type].neck[1] - 1.454) - len * t;
          let z = ff(x, y) + .0032;
          if (t < .35) z = Math.max(z, mix(marchZ(f, x, y), z, smooth(.05, .35, t)));
          pts.push([ x, y, z ]);
        }
        bits.push(tube(pts, .0026, .0024, () => [ 0, .25, .97 ], lod === "hi" ? 6 : 4));
        if (lod === "hi") {
          const e = pts[n], d = pts[n - 1];
          bits.push(tube([ d, [ e[0], e[1] - .004, e[2] ], [ e[0], e[1] - .01, e[2] ] ], .0036, .0033, () => [ 0, .25, .97 ], 6));
        }
      }
      add("cords", SLOT.SOLE, "top", join(...bits));
    }
    if (top === "jacket") {
      const ff = front(), pts = [], n = lod === "hi" ? 40 : 14;
      for (let i = 0; i <= n; i++) {
        const y = mix(RIB.bottom + .002, LOOSE[type].neck[1] - LOOSE[type].neck[4] + .004, i / n);
        pts.push([ 0, y, y < RIB.top ? marchZ(P.form, 0, y) + .0084 : Math.max(ff(0, y) + .004, y < RIB.top + .02 ? marchZ(P.form, 0, y) + .0084 : 0) ]);
      }
      // on up the collar
            let c = fs0(0);
      for (let i = 1; i <= (lod === "hi" ? 5 : 2); i++) {
        const t = i / (lod === "hi" ? 5 : 2) * .038;
        pts.push([ 0, c.p[1] + c.c[1] * t + c.n[1] * .0036, c.p[2] + c.c[2] * t + c.n[2] * .0036 ]);
      }
      {
        const q = pts.map(p => p[2]);
        for (let i = 1; i < pts.length - 1; i++) if (pts[i][1] < RIB.top + .06) pts[i][2] = Math.max(q[i - 1], q[i], q[i + 1]);
      }
      for (let r = 0; r < 2; r++) for (let i = 1; i < pts.length - 1; i++) pts[i][2] = pts[i][2] * .5 + (pts[i - 1][2] + pts[i + 1][2]) * .25;
      const bits = [ tube(pts, .0036, .0013, () => [ 0, .05, 1 ], lod === "hi" ? 6 : 4) ];
      const e = pts[pts.length - 1], q = pts[pts.length - 3];
      bits.push(tube([ [ 0, e[1] - .004, e[2] + .0022 ], [ 0, mix(e[1], q[1], .6), mix(e[2], q[2], .6) + .003 ], [ 0, q[1] - .012, q[2] + .004 ] ], .004, .0014, () => [ 0, .05, 1 ], 4));
      add("zip", SLOT.SOLE, "top", join(...bits));
    }
    // what is behind an open neckline when there is no neck in it (first person): the dark inside of the shirt
        {
      const P = [], N = [], I = [], ao = [], q = fs.length;
      let c = [ 0, 0, 0 ];
      fs.forEach(f => f.p.forEach((v, j) => c[j] += v / q));
      for (const [t, dn, w] of [ [ 0, .007, .72 ], [ .5, .034, .3 ] ]) for (const f of fs) {
        P.push(mix(f.p[0] - f.n[0] * .008, c[0], t), mix(f.p[1] - f.n[1] * .008, c[1], t) - dn, mix(f.p[2] - f.n[2] * .008, c[2], t));
        N.push(0, 1, 0);
        ao.push(w);
      }
      P.push(c[0], c[1] - .052, c[2]);
      N.push(0, 1, 0);
      ao.push(.12);
      for (let i = 0; i < q; i++) {
        const j = (i + 1) % q;
        I.push(i, j, q + i, j, q + j, q + i, q + i, q + j, 2 * q);
      }
      const pos = Float64Array.from(P), tri = Uint32Array.from(I);
      const u = (pos[tri[2] * 3] - pos[tri[0] * 3]) * (pos[tri[1] * 3 + 2] - pos[tri[0] * 3 + 2]) - (pos[tri[1] * 3] - pos[tri[0] * 3]) * (pos[tri[2] * 3 + 2] - pos[tri[0] * 3 + 2]);
      if (u < 0) for (let i = 0; i < tri.length; i += 3) {
        const t = tri[i];
        tri[i] = tri[i + 1];
        tri[i + 1] = t;
      }
      add("inside", SLOT.SHIRT, "top", {
        pos: pos,
        nor: Float64Array.from(N),
        tri: tri,
        ao: Float32Array.from(ao)
      });
    }
  }
  log("garments");
  // arms: from inside the sleeve to inside the palm
    const hd = handSculpt(), hs = HAND_SCALE * (type === "man" ? 1 : type === "woman" ? .94 : .9);
  const cw = Math.cos(HAND_YAW), sw = Math.sin(HAND_YAW), handAt = (x, y, z) => {
    const [s, u, v] = A.armAt(x, y, z), d = -(s - A.Ltot) - .008 * -1 * 0, yy = (d + .008) / hs, X = (u * cw - v * sw) / hs, Zz = (u * sw + v * cw) / hs;
    return hd.sdf(-X, yy, Zz) * hs;      // (this side of the body wears the mirrored hand: its thumb is in front)
  };
  const armF = (x, y, z) => {
    const [s, u, v] = A.armAt(x, y, z);
    const psi = .42 * smooth(K.U, A.Ltot, s), cu = Math.cos(psi), su = Math.sin(psi), U = u * cu + v * su, V = -u * su + v * cu, tt = clamp(s, 0, A.Ltot), w = smooth(K.U + .07, A.Ltot - .02, s), rx = mix(A.aX(tt), .018 * hs / 1.4, w), rz = mix(A.aZ(tt), .0232 * hs / 1.4, w);
    // the forearm's muscle sits toward the outside, the point of the elbow behind
        const bel = .003 * Math.exp(-(((s - K.U - .055) / .045) ** 2)), px = U - bel, pz = V + .004 * (1 - w);
    let d = Math.hypot(px, pz) * (1 - 1 / Math.max(1e-6, Math.hypot(px / (rx + bel * .6), pz / rz)));
    d = smin(d, Math.hypot(u - .004, v + .0275 * A.aZ(K.U) / .0365, s - K.U - .004) - .0135, .02);
    d += .009 * smooth(A.Ltot + .001, A.Ltot + .013, s);      // (its end is well inside the hand)
    if (s > A.Ltot - .05) d = smin(d, handAt(x, y, z) - 7e-4 + .0075 * smooth(A.Ltot - .003, A.Ltot + .013, s), .006);
    return smax(d, s - A.Ltot - .02, .006);
  };
  {
    const s0 = SL - .06, f = (x, y, z) => {
      const s = A.armAt(x, y, z)[0];
      return smax(armF(x, y, z) + .0045 * smooth(SL - .006, SL - .026, s), s0 - s, .004);
    }, a = [ K.S[0] + K.dir[0] * s0, K.S[1] + K.dir[1] * s0 ], b = K.W, box = [ Math.min(a[0], b[0]) - .07, b[1] - .05, -.07, b[0] + .06, a[1] + .07, .07 ];
    const fine = L.surfaceNets(f, box, .005);
    L.settle(fine, f);
    L.relax(fine, f, 3);
    const s = L.simplify(fine, B.arm, {
      size: .5,
      dens: (x, y, z) => A.armAt(x, y, z)[0] > A.Ltot - .035 ? 2.2 : 1
    });
    L.settle(s, f, 1);
    L.flips(s);
    const m = {
      pos: s.pos,
      tri: s.tri,
      nor: L.fieldNormals(s, f, .002)
    };
    {
      const N = L.fieldNormals(s, handAt, .0012);
      for (let i = 0; i < m.pos.length; i += 3) {
        const w = smooth(A.Ltot - .022, A.Ltot - .006, A.armAt(m.pos[i], m.pos[i + 1], m.pos[i + 2])[0]);
        if (!w) continue;
        const q = [ 0, 1, 2 ].map(k => mix(m.nor[i + k], N[i + k], w)), l = Math.hypot(...q) || 1;
        for (let k = 0; k < 3; k++) m.nor[i + k] = q[k] / l;
      }
    }
    add("armR", SLOT.SKIN, "arm", m);
    add("armL", SLOT.SKIN, "arm", mirror(m));
  }
  {
    const nk = loose ? LOOSE[type].neck : F.tee.neck, f = (X, y, z) => {
      const x = Math.abs(X);
      let d = smin(smin(A.neck(x, y, z), A.trunk(x, y, z), .03), A.girdle(x, y, z), .035);
      // the two cords that run from behind the ear to the breastbone, the notch between them, the collar bones
            const t = clamp((y - 1.385) / .095), cx = mix(.01, .043, t), cz = mix(.026, -.01, t);
      d = smin(d, Math.hypot(x - cx, z - cz - (A.D.neck[0] - .0475) * .8) - mix(.006, .009, t), .014);
      const kb = cone(x, y, z, [ .014, 1.376, .018 ], [ .105, 1.392, -.012 ], .007, .006);
      d = smin(d, kb, .012);
      return d + .0016 * smooth(1.4, 1.37, y);
    };
    const keep = (x, y, z) => smax(f(x, y, z), smax(ell(x, y - nk[1], z - nk[2], nk[3] + .013, nk[4] + .013, nk[5] + .013), y - 1.487, .004), .004);
    const fine = L.surfaceNets(keep, [ -.13, 1.3, -.13, .13, 1.5, .12 ], .005);
    L.settle(fine, keep);
    L.relax(fine, keep, 2, .4);
    const s = L.simplify(fine, lod === "hi" ? 1300 : 420, {
      size: .5
    });
    L.settle(s, keep, 1);
    L.flips(s);
    add("neck", SLOT.SKIN, "neck", {
      pos: s.pos,
      tri: s.tri,
      nor: L.fieldNormals(s, keep, .0022)
    });
  }
  // shoes
    {
    const f0 = p => Math.min(p.upper, p.sock), U = (x, y, z) => f0(shoeParts(x, y, z, K.hx)), O = (x, y, z) => shoeParts(x, y, z, K.hx).sole, b = [ K.hx - .09, -.01, -.11, K.hx + .09, .15, .21 ];
    {
      const fine = L.surfaceNets(U, b, .0028);
      L.settle(fine, U, 2, 3e-4);
      L.relax(fine, U, 2, .4);
      const s = L.simplify(fine, B.upper, {
        size: .4
      });
      L.settle(s, U, 1, 4e-4);
      L.flips(s);
      const m = {
        pos: s.pos,
        tri: s.tri,
        nor: L.fieldNormals(s, U, .0014)
      };
      add("upperR", SLOT.SHOE, "shoe", m);
      add("upperL", SLOT.SHOE, "shoe", mirror(m));
    }
    {
      const n = lod === "hi" ? 56 : 30, c = [ 0, .03 ], ray = [];
      for (let i = 0; i < 720; i++) {
        const a = i / 720 * 6.283185, dx = Math.sin(a), dz = Math.cos(a);
        let r = .13;
        for (let k = 0; k < 60; k++) {
          const d = print2(c[0] + dx * r, c[1] + dz * r);
          if (Math.abs(d) < 1e-5) break;
          r -= d * .8;
        }
        ray.push([ c[0] + dx * r, c[1] + dz * r ]);
      }
      const S = [ 0 ];
      for (let i = 1; i <= 720; i++) S.push(S[i - 1] + Math.hypot(ray[i % 720][0] - ray[i - 1][0], ray[i % 720][1] - ray[i - 1][1]));
      const R = [];
      let j = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n * S[720];
        while (S[j + 1] < t) j++;
        const u = (t - S[j]) / (S[j + 1] - S[j]), p = ray[j], q = ray[(j + 1) % 720];
        R.push([ mix(p[0], q[0], u), mix(p[1], q[1], u) ]);
      }
      const prof = lod === "hi" ? [ [ -.0045, 0 ], [ -8e-4, 4e-4 ], [ .0012, .003 ], [ .0024, .01 ], [ .003, .55 ], [ .0028, .86 ], [ .0014, .985 ], [ -.0012, 1 ], [ -.006, .96 ] ] : [ [ -.0035, 0 ], [ .0014, .003 ], [ .0028, .55 ], [ .0018, .96 ], [ -.005, 1 ] ];
      const pos = [], tri = [], m = prof.length;
      for (let i = 0; i < n; i++) {
        const a = R[(i + n - 1) % n], q = R[(i + 1) % n];
        let nx = -(q[1] - a[1]), nz = q[0] - a[0];
        const l = Math.hypot(nx, nz);
        nx /= -l;
        nz /= -l;
        if (nx * (R[i][0] - c[0]) + nz * (R[i][1] - c[1]) < 0) {
          nx = -nx;
          nz = -nz;
        }
        for (const [o, h] of prof) {
          const x = R[i][0] + nx * o, z = R[i][1] + nz * o, top = mix(.0315, .024, smooth(-.05, .09, z)), y = (h <= .03 && h !== 0 ? h : h * top) + .011 * Math.pow(clamp((z - .1) / .085), 1.7);
          pos.push(K.hx + x * cyaw + z * syaw, y, -x * syaw + z * cyaw);
        }
      }
      for (let i = 0; i < n; i++) for (let k = 0; k < m - 1; k++) {
        const a = i * m + k, b2 = (i + 1) % n * m + k;
        tri.push(a, b2, a + 1, b2, b2 + 1, a + 1);
      }
      const w = pos.length / 3;
      {
        let x = 0, y = 0, z = 0;
        for (let i = 0; i < n; i++) {
          x += pos[i * m * 3];
          y += pos[i * m * 3 + 1];
          z += pos[i * m * 3 + 2];
        }
        pos.push(x / n, .001, z / n);
      }
      for (let i = 0; i < n; i++) tri.push(w, (i + 1) % n * m, i * m);
      const s = {
        pos: Float64Array.from(pos),
        tri: Uint32Array.from(tri)
      };
      s.nor = L.meshNormals(s.pos, s.tri);
      // facing outward?
            let o = 0;
      for (let i = 0; i < n; i++) {
        const v = (i * m + Math.min(4, m - 3)) * 3;
        o += s.nor[v] * (pos[v] - K.hx) + s.nor[v + 2] * (pos[v + 2] - .03);
      }
      if (o < 0) {
        for (let i = 0; i < tri.length; i += 3) {
          const t = s.tri[i];
          s.tri[i] = s.tri[i + 1];
          s.tri[i + 1] = t;
        }
        s.nor = L.meshNormals(s.pos, s.tri);
      }
      add("soleR", SLOT.SOLE, "shoe", s);
      add("soleL", SLOT.SOLE, "shoe", mirror(s));
    }
    // laces lie on the tongue: four bars and a bow
        const surf = (x, z) => {
      let y = .14;
      for (let i = 0; i < 60; i++) {
        const wx = K.hx + x * cyaw + z * syaw, wz = -x * syaw + z * cyaw, d = shoeParts(wx, y, wz, K.hx).upper;
        if (d < 2e-4) break;
        y -= Math.max(4e-4, d * .7);
      }
      return y;
    };
    const W3 = (x, y, z) => [ K.hx + x * cyaw + z * syaw, y, -x * syaw + z * cyaw ], up = () => [ 0, .92, .39 ], bits = [];
    const rows = lod === "hi" ? [ .022, .036, .05, .064 ] : [ .026, .045, .063 ];
    for (const z of rows) for (const s of lod === "hi" ? [ 1, -1 ] : [ 1 ]) {
      const pts = [], n = lod === "hi" ? 7 : 4;
      for (let i = 0; i <= n; i++) {
        const t = i / n * 2 - 1, x = t * .0165 * s, zz = z + (lod === "hi" ? t * .0055 : 0);
        pts.push(W3(x, surf(x, zz) + .0014 + (s > 0 ? 8e-4 : 0), zz));
      }
      bits.push(tube(pts, .003, .0011, up, lod === "hi" ? 6 : 4));
    }
    if (lod === "hi") {
      const y0 = surf(0, .016);
      for (const s of [ 1, -1 ]) {
        const loop = [];
        for (let i = 0; i <= 9; i++) {
          const t = i / 9 * Math.PI * 1.9 + .05, x = s * (.0145 - .0135 * Math.cos(t)), z = .016 + .0075 * Math.sin(t) * (1 + .3 * x / .02);
          loop.push(W3(x, Math.max(surf(x, z) + .0022, y0 + .003 - Math.abs(x) * .3), z));
        }
        bits.push(tube(loop, .0026, .0011, up, 5));
        const e = [];
        for (let i = 0; i <= 4; i++) {
          const t = i / 4, x = s * (.002 + .017 * t), z = .018 + .016 * t;
          e.push(W3(x, surf(x, z) + .002, z));
        }
        bits.push(tube(e, .0024, .001, up, 5));
      }
      bits.push(tube([ -.004, 0, .004 ].map(x => W3(x, y0 + .0036, .016)), .0042, .003, up, 6));
    }
    const lc = join(...bits);
    add("laceR", SLOT.SOLE, "shoe", lc);
    add("laceL", SLOT.SOLE, "shoe", mirror(lc));
  }
  log("skin and shoes");
  return {
    A: A,
    F: F,
    P: P,
    T: T,
    out: out,
    handAt: handAt,
    SL: SL,
    top: top
  };
}

const _C = new Map;

export const cache = (k, f) => {
  if (!_C.has(k)) _C.set(k, f());
  return _C.get(k);
};
