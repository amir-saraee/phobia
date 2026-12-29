// The heads: node headmake.mjs <types> <lods> <outdir>. Each is sculpted with its lips parted, so the two are separate surfaces with a mouth behind them,
// then closed again; what the game needs to open it is only which side a point is on.
import fs from "node:fs";

import { OUT, pack } from "./pack.mjs";

import * as L from "./lib.mjs";

import { head, EYE, inBody } from "./head.mjs";

import { glb } from "./bake.mjs";

import { compact } from "./cloth.mjs";

import { mirror } from "./person.mjs";

import { NB, BONES } from "./weights.mjs";

import { LIDS, PART, lidUp, lidLow, lidFold } from "../../src/3d/human-face.js";

const {clamp: clamp, mix: mix, smooth: smooth, smin: smin, smax: smax, ell: ell, cone: cone} = L, {abs: abs, max: max, min: min, hypot: hypot, sin: sin, cos: cos, PI: PI, exp: exp, sqrt: sqrt} = Math, I = Object.fromEntries(BONES.map((b, i) => [ b, i ]));

export const BUDGET = {
  hi: {
    skin: 10600,
    ear: 900,
    teeth: [ 520, 340 ],
    tongue: 120,
    lash: [ 26, 14 ]
  },
  lo: {
    skin: 3900,
    ear: 250,
    teeth: [ 170, 110 ],
    tongue: 50,
    lash: [ 13, 0 ]
  }
};

const wx = u => u < 0 ? -wx(-u) : u < .052 ? u * .6 : .0312 + (u - .052), wz = u => u < .05 ? u : .05 + (u - .05) * .6, wy = u => u < -.128 ? -.0768 + (u + .128) : u < .045 ? u * .6 : .027 + (u - .045);

const cache = new Map;

// ---- lips apart ----
export function parted(H) {
  const {f: f, M: M} = H, {seam: seam, Y: Y, W: W} = M, DN = .0078, UP = .0014, lens = x => {
    const u = x / W;
    return u * u >= 1 ? 0 : Math.pow(1 - u * u, .8);
  };
  const near = z => smooth(.04, .06, z), shift = (x, y, z, low) => {
    const e = lens(x) * near(z);
    if (e <= 0) return 0;
    const v = y - seam(x);
    return low ? -DN * e * exp(-((v / .021) ** 2)) : UP * e * exp(-((v / .011) ** 2));
  };
  const back = (x, y, z, low) => {
    let q = y;
    for (let i = 0; i < 9; i++) q = y - shift(x, q, z, low);
    return q;
  };
 // parted -> closed
    const room = (x, y, z) => ell(x, y - Y + .0045, z - .069, .0215, .0125, .0205);
  const F = (x, y, z, oral = true) => {
    if (z < .03 || abs(x) > .034 || y > -.02 || y < -.12) return f(x, y, z);
    const e = lens(x) * near(z);
    let d;
    if (e <= 0) d = f(x, y, z); else {
      const s = seam(x), a = max(back(x, y, z, false), s - 0), b = min(back(x, y, z, true), s), yu = s + UP * e, yl = s - DN * e;
      const dU = smax(f(x, y >= yu ? back(x, y, z, false) : s + (y - yu), z), yu - y, .0014), dL = smax(f(x, y <= yl ? back(x, y, z, true) : s + (y - yl), z), y - yl, .0014);
      d = min(dU, dL);
      d = min(d, max(f(x, y > s ? back(x, y, z, false) : back(x, y, z, true), z), z - .056));
    }
    return smax(d, -room(x, y, z), .0022);
  };
  return {
    F: F,
    shift: shift,
    back: back,
    lens: lens,
    room: room,
    DN: DN,
    UP: UP
  };
}

export function build(type, lod) {
  const B = BUDGET[lod], key = type;
  if (!cache.has(key)) {
    const H = head(type), O = parted(H), {F: F} = O, cut = (x, y, z) => y > -.1 ? F(x, y, z) : smax(F(x, y, z), H.collar(x, y, z), .004), W = (u, v, w) => cut(wx(u), wy(v), wz(w)), fine = L.surfaceNets(W, [ -.136, -.276, -.122, .136, .146, .162 ], +(process.env.CELL || .00118));
    for (let i = 0; i < fine.pos.length; i += 3) {
      fine.pos[i] = wx(fine.pos[i]);
      fine.pos[i + 1] = wy(fine.pos[i + 1]);
      fine.pos[i + 2] = wz(fine.pos[i + 2]);
    }
    L.settle(fine, cut, 2, 25e-5);
    cache.set(key, {
      H: H,
      O: O,
      cut: cut,
      fine: fine,
      side: null
    });
  }
  const C = cache.get(key), {H: H, O: O, cut: cut, fine: fine} = C, {f: f, M: M, S: S, hs: hs} = H, {seam: seam, Y: Y} = M;
  // which part a point belongs to, and where it is with the mouth shut
    const partOf = (x, y, z) => {
    const ax = abs(x), e = O.lens(x) * smooth(.04, .06, z), mid = seam(x) + (O.UP - O.DN) * .5 * e;
    if (z > .045 && ax < M.W + .004 && y < -.03 && y > -.105 && O.room(x, y, z) < .0011 && f(x, O.back(x, y, z, y < mid), z) < -.0016) return y < mid ? PART.mouthLow : PART.mouth;
    if (ax < M.W && z > .04 && y < mid && y > -.1) return PART.lower;
    const ex = ax - EYE.x, ey = y - EYE.y, ez = z - EYE.z;
    if (ez > -.002 && ax > LIDS.in - .001 && ax < LIDS.out + .001 && y < lidUp(clamp(ax, LIDS.in, LIDS.out)) + 4e-4 && y > lidLow(clamp(ax, LIDS.in, LIDS.out)) - 4e-4 && ell(ex + 4e-4, ey, ez + .001, .0166, .0128, .0112) < 9e-4) return PART.white;
    return PART.skin;
  };
  const shut = (x, y, z, p) => O.back(x, y, z, p === PART.lower || p === PART.mouthLow);
  if (!C.nor) {
    const n = fine.pos.length / 3, q = Float64Array.from(fine.pos);
    for (let i = 0; i < n; i++) {
      const x = q[i * 3], y = q[i * 3 + 1], z = q[i * 3 + 2];
      q[i * 3 + 1] = shut(x, y, z, partOf(x, y, z));
    }
    const N = L.meshNormals(q, fine.tri), nb = L.neighbours(n, fine.tri), S2 = Float64Array.from(N);
    for (let i = 0; i < n; i++) {
      for (const j of nb[i]) for (let k = 0; k < 3; k++) S2[i * 3 + k] += N[j * 3 + k] * .6;
      const l = hypot(S2[i * 3], S2[i * 3 + 1], S2[i * 3 + 2]) || 1;
      for (let k = 0; k < 3; k++) S2[i * 3 + k] /= l;
    }
    C.nor = S2;
    C.look = L.closest(fine, .006);
  }
  // more points where a face is read: lids, lips, nose, ears; few under the hair
    const dens = (x, y, z) => {
    const ax = abs(x);
    let d = .42;
    if (z > .02 && y < .055) d = 1;
    if (y < -.095) d = .6;
    if (z > .05 && y < .03 && y > -.08 && ax < .055) d = 1.6;
    const e = hypot(ax - EYE.x, (y - EYE.y) * 1.15);
    if (z > .055 && e < .024) d = mix(4.6, 2, smooth(.014, .024, e));
    const m = hypot(x * .8, y - Y + .004);
    if (z > .055 && m < .026) d = max(d, mix(4.2, 1.8, smooth(.014, .026, m)));
    if (z > .07 && ax < .022 && y < -.018 && y > -.046) d = max(d, 2.8);
    if (z > .02 && O.room(x, y, z) < .0011 && y < -.04) d = .5;
    if (z > .05 && y > .012 && y < .03 && ax < .06) d = max(d, 1.7);
    if (d < .55) d = .55;
    return d;
  };
  const m = L.simplify(fine, B.skin, {
    size: .45,
    dens: (x, y, z) => dens(x, y, z) ** 2.7
  });
  L.settle(m, cut, 2, 25e-5);
  L.flips(m, 2);
  const n = m.pos.length / 3, part = new Uint8Array(n), nor = new Float64Array(n * 3), pos = Float64Array.from(m.pos), own = L.meshNormals(m.pos, m.tri);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], q = C.look(x, y, z, 4);
    part[i] = partOf(x, y, z);
    if (q) {
      const [t, a, b, c] = q, A = fine.tri[t] * 3, D = fine.tri[t + 1] * 3, E = fine.tri[t + 2] * 3;
      const v = [ 0, 1, 2 ].map(k => C.nor[A + k] * a + C.nor[D + k] * b + C.nor[E + k] * c), l = hypot(...v) || 1;
      for (let k = 0; k < 3; k++) nor[i * 3 + k] = v[k] / l;
    } else for (let k = 0; k < 3; k++) nor[i * 3 + k] = own[i * 3 + k];
    pos[i * 3 + 1] = shut(x, y, z, part[i]);
  }
  // how much of the open air each point sees, with the mouth shut and the eyes in
    const globe = (x, y, z) => hypot(abs(x) - EYE.x, y - EYE.y, z - EYE.z) - EYE.r, solid = (x, y, z) => {
    let d = H.both(x, y, z);
    if (z > .05 && abs(y - .005) < .03) d = min(d, globe(x, y, z) + 4e-4);
    return d;
  };
  const ao = L.occlusion(pos, nor, solid, {
    rays: lod === "hi" ? 56 : 40,
    reach: .034,
    bias: .0011
  });
  for (let i = 0; i < n; i++) {
    const p = part[i];
    if (p === PART.mouth || p === PART.mouthLow) ao[i] = 0; else if (p === PART.lower || p === PART.skin && abs(pos[i * 3]) < M.W && pos[i * 3 + 2] > .06) {
      const v = abs(pos[i * 3 + 1] - seam(pos[i * 3]));
      ao[i] *= mix(.3, 1, smooth(0, .0019, v));
    }
  }
  const parts = [ {
    name: "face",
    pos: pos,
    nor: nor,
    tri: Uint32Array.from(m.tri),
    ao: ao,
    part: part
  } ];
  // ---- ears ----  a piece of their own, sunk into the side of the head
    {
    const T = H.ear, fi = L.surfaceNets(T, [ .04, -.06, -.052, .1, .04, .026 ], 78e-5);
    L.settle(fi, T, 2, 2e-4);
    const keep = [];
    for (let t = 0; t < fi.tri.length; t += 3) {
      let deep = true;
      for (let k = 0; k < 3; k++) {
        const v = fi.tri[t + k] * 3;
        if (f(fi.pos[v], fi.pos[v + 1], fi.pos[v + 2]) > -.0022) deep = false;
      }
      if (!deep) keep.push(fi.tri[t], fi.tri[t + 1], fi.tri[t + 2]);
    }
    const s0 = compact({
      pos: fi.pos,
      tri: Uint32Array.from(keep)
    }), sm = L.simplify(s0, B.ear, {
      size: .12,
      dens: (x, y, z) => H.earAt(x, y, z)[2] > .001 ? 2.2 : .5
    });
    L.settle(sm, T, 1, 2e-4);
    L.flips(sm);
    const k = sm.pos.length / 3, N = L.fieldNormals(sm, T, 4e-4), a = L.occlusion(sm.pos, N, H.both, {
      rays: 56,
      reach: .024,
      bias: 9e-4
    });
    // where it meets the head the two share a normal, so the join does not show
        for (let i = 0; i < k; i++) {
      const x = sm.pos[i * 3], y = sm.pos[i * 3 + 1], z = sm.pos[i * 3 + 2], d = f(x, y, z), w = smooth(.0022, -4e-4, d);
      if (w <= 0) continue;
      const g = [ 0, 0, 0, 0 ];
      L.grad(f, x, y, z, 4e-4, g);
      const v = [ 0, 1, 2 ].map(j => mix(N[i * 3 + j], g[j], w)), l = hypot(...v) || 1;
      for (let j = 0; j < 3; j++) N[i * 3 + j] = v[j] / l;
    }
    for (const sd of [ 1, -1 ]) {
      const m2 = sd > 0 ? {
        pos: sm.pos,
        nor: N,
        tri: sm.tri
      } : mirror({
        pos: sm.pos,
        nor: N,
        tri: sm.tri
      });
      parts.push({
        name: "ear",
        pos: m2.pos,
        nor: m2.nor,
        tri: m2.tri,
        ao: a,
        part: new Uint8Array(k).fill(PART.ear)
      });
    }
  }
  // ---- lashes ----
    {
    const P = [], N = [], T = [], Q = [], A = [];
    const Rl = EYE.r + EYE.lid + 1e-4, lash = (sd, x0, up, len, w, curl, out) => {
      const y0 = up ? lidUp(x0) + 1e-4 : lidLow(x0) - 1e-4, ex = x0 - EYE.x, ey = y0 - EYE.y, ez = sqrt(max(0, Rl * Rl - ex * ex - ey * ey)), r = [ ex / Rl, ey / Rl, ez / Rl ], o = [ sd * (EYE.x + ex), EYE.y + ey, EYE.z + ez - 3e-4 ];
      // it leaves the rim forwards, then curls away from the eye
            const dir = t => {
        const a = up ? mix(-.1, curl, t) : mix(-.3, -curl, t);
        let v = [ r[0] * .55 + out * .9, sin(a) + ey / Rl * .25, cos(a) * (.95 - abs(out) * .35) ];
        const l = hypot(...v);
        return [ sd * v[0] / l, v[1] / l, v[2] / l ];
      };
      const K = lod === "hi" ? 3 : 2, pts = [ o ];
      for (let k = 1; k <= K; k++) {
        const d = dir((k - .5) / K), p = pts[k - 1];
        pts.push([ p[0] + d[0] * len / K, p[1] + d[1] * len / K, p[2] + d[2] * len / K ]);
      }
      const b = P.length / 3;
      for (let k = 0; k < K; k++) for (const s of [ -1, 1 ]) {
        P.push(pts[k][0] + s * w * (1 - k / K * .55), pts[k][1], pts[k][2]);
        N.push(0, .35, .94);
        Q.push(up ? PART.lash : PART.lashLow);
        A.push(1);
      }
      P.push(...pts[K]);
      N.push(0, .35, .94);
      Q.push(up ? PART.lash : PART.lashLow);
      A.push(1);
      const tri = [];
      for (let k = 0; k < K - 1; k++) tri.push(b + k * 2, b + k * 2 + 1, b + k * 2 + 2, b + k * 2 + 1, b + k * 2 + 3, b + k * 2 + 2);
      tri.push(b + (K - 1) * 2, b + (K - 1) * 2 + 1, b + K * 2);
      for (let i = 0; i < tri.length; i += 3) T.push(tri[i], tri[i + 1], tri[i + 2], tri[i], tri[i + 2], tri[i + 1]);
    };
    const J = L.rng(7);
    for (const sd of [ -1, 1 ]) {
      for (let i = 0; i < B.lash[0]; i++) {
        const t = (i + .5 + (J() - .5) * .5) / B.lash[0], x = mix(LIDS.in + .0035, LIDS.out - 3e-4, t);
        lash(sd, x, true, (mix(.0042, .008, smooth(0, .75, t)) * (1 - .18 * smooth(.88, 1, t)) + (J() - .5) * .0014) * (.72 + .28 * S.lash), lod === "hi" ? 26e-5 : 62e-5, mix(.75, 1.05, t) * S.lash, mix(-.3, .95, t * t * .6 + t * .4) + (J() - .5) * .16);
      }
      for (let i = 0; i < B.lash[1]; i++) {
        const t = (i + .5 + (J() - .5) * .5) / B.lash[1], x = mix(LIDS.in + .008, LIDS.out - .001, t);
        lash(sd, x, false, .0026 + .001 * t + (J() - .5) * 8e-4, 16e-5, .75, mix(-.2, .9, t) + (J() - .5) * .2);
      }
    }
    parts.push({
      name: "lashes",
      pos: Float64Array.from(P),
      nor: Float64Array.from(N),
      tri: Uint32Array.from(T),
      ao: Float32Array.from(A),
      part: Uint8Array.from(Q)
    });
  }
  // ---- teeth and tongue ----
    for (const lowr of [ false, true ]) {
    const cx = 0, cz = .065, rx = lowr ? .0178 : .02, rz = lowr ? .0182 : .0208, WD = lowr ? [ .0026, .0029, .0034, .0036, .0036 ] : [ .0043, .0033, .0039, .0036, .0036 ], gum = lowr ? Y - .01 : Y + .0082, tip = lowr ? Y + 4e-4 : Y - .0034, C2 = [];
    let s = 0;
    for (const w of WD) {
      C2.push([ s + w, w ]);
      s += 2 * w;
    }
    const L0 = s, arc = t => {
      const a = t / ((rx + rz) / 2);
      return [ cx + rx * sin(a), cz + rz * cos(a), a ];
    };
    const T = (x, y, z) => {
      let d = 9;
      for (const sg of [ -1, 1 ]) for (let i = 0; i < C2.length; i++) {
        const [c, w] = C2[i], [px, pz, a] = arc(c * sg), dx = x - px, dz = z - pz, u = dx * cos(a) - dz * sin(a), v = dx * sin(a) + dz * cos(a), short = i === 1 && !lowr ? 7e-4 : i > 2 ? 4e-4 : 0, y0 = lowr ? gum : tip + short, y1 = lowr ? tip - short : gum, hy = (y1 - y0) / 2, cy = (y0 + y1) / 2;
        const q = [ abs(u) - (w - 9e-4), abs(y - cy) - (hy - .0012), abs(v) - 6e-4 ];
        const b = hypot(max(q[0], 0), max(q[1], 0), max(q[2], 0)) + min(max(...q), 0) - .0011;
        d = smin(d, b, 7e-4);
      }
      const g = (() => {
        const a = Math.atan2((x - cx) / rx, (z - cz) / rz), k = hypot((x - cx) / rx, (z - cz) / rz) * min(rx, rz) - min(rx, rz);
        return abs(a) > 1.75 ? .01 : hypot(k, y - (lowr ? gum - .0012 : gum + .0012)) - .003;
      })();
      return smin(d, g, .0012);
    };
    const fineT = L.surfaceNets(T, [ -.027, min(gum, tip) - .006, cz - .012, .027, max(gum, tip) + .006, cz + .026 ], 7e-4);
    L.settle(fineT, T, 2, 2e-4);
    const sm = L.simplify(fineT, B.teeth[lowr ? 1 : 0], {
      size: .3,
      dens: (x, y, z) => z > cz + .006 ? 1.6 : .5
    });
    L.settle(sm, T, 1, 2e-4);
    const k = sm.pos.length / 3, N = L.fieldNormals(sm, T, 4e-4), A = new Float32Array(k);
    for (let i = 0; i < k; i++) {
      const y = sm.pos[i * 3 + 1], g = smooth(lowr ? gum + .0026 : gum - .0026, lowr ? gum + 8e-4 : gum - 8e-4, y);
      A[i] = 1 - g;
    }
 // for teeth this number says tooth or gum
        parts.push({
      name: lowr ? "teethL" : "teethU",
      pos: sm.pos,
      nor: N,
      tri: sm.tri,
      ao: A,
      part: new Uint8Array(k).fill(lowr ? PART.toothLow : PART.tooth)
    });
  }
  {
    const T = (x, y, z) => smin(ell(x, y - Y + .0092, z - .063, .0135, .005, .019), ell(x, y - Y + .0089, z - .05, .015, .007, .012), .006) + .0007 * exp(-((x / .0028) ** 2)) * smooth(-.012, -.006, y - Y), fi = L.surfaceNets(T, [ -.018, Y - .02, .03, .018, Y + .004, .086 ], .0013);
    L.settle(fi, T);
    const sm = L.simplify(fi, B.tongue, {
      size: .4
    }), k = sm.pos.length / 3;
    parts.push({
      name: "tongue",
      pos: sm.pos,
      nor: L.fieldNormals(sm, T, .001),
      tri: sm.tri,
      ao: new Float32Array(k).fill(1),
      part: new Uint8Array(k).fill(PART.tongue)
    });
  }
  // ---- onto the skeleton ----  the neck is part of the face and bends between chest and skull
    const h = H.A.K.h;
  for (const p of parts) {
    const k = p.pos.length / 3, W = new Float64Array(k * NB), q = new Float64Array(k * 3);
    for (let i = 0; i < k; i++) {
      const v = inBody(hs, [ p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2] ]);
      q.set(v, i * 3);
      const wide = smooth(.056, .082, Math.hypot(v[0], v[2] + .012)) * smooth(1.476, 1.452, v[1]), nk = smooth(1.372, 1.44, v[1]) * (1 - wide), hd = p.name === "face" ? smooth(1.418, 1.462, v[1] + .62 * v[2]) : 1;
      W[i * NB + I.head] = nk * hd;
      W[i * NB + I.neck] = nk * (1 - hd);
      W[i * NB + I.chest] = 1 - nk;
      if (p.name !== "face") {
        W[i * NB + I.head] = 1;
        W[i * NB + I.neck] = 0;
        W[i * NB + I.chest] = 0;
      }
    }
    p.body = q;
    p.W = W;
  }
  return {
    H: H,
    O: O,
    parts: parts,
    h: h
  };
}

export function save(type, lod, dir) {
  const {H: H, parts: parts, h: h} = build(type, lod), out = parts.map(p => {
    const k = p.pos.length / 3, nail = new Float32Array(k * 2);
    for (let i = 0; i < k; i++) {
      nail[i * 2] = (p.part[i] * 20 / 255 - .5) * 4;
      nail[i * 2 + 1] = 0;
    }
    return {
      name: p.name,
      mesh: "head",
      slot: 0,
      pos: p.body,
      nor: p.nor,
      tri: p.tri,
      ao: p.ao,
      W: p.W,
      nail: nail,
      uv: null
    };
  });
  const f = `${dir}/${type}-head-${lod}.glb`;
  pack(glb(H.A, out, h), f);
  return parts.map(p => p.name + " " + p.tri.length / 3).join(", ") + " · " + (fs.statSync(f).size / 1024).toFixed(0) + " KB";
}

if (process.argv[1].endsWith("headmake.mjs")) {
  const [types, lods, dir] = [ (process.argv[2] || "woman").split(","), (process.argv[3] || "hi").split(","), process.argv[4] || OUT ];
  fs.mkdirSync(dir, {
    recursive: true
  });
  for (const t of types) for (const l of lods) {
    const t0 = Date.now();
    console.log(t, l, save(t, l, dir), Date.now() - t0, "ms");
  }
}
