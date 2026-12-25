// The hand, in its own frame (fingers toward -y, palm toward -z), the same joints the game drives. side=+1: thumb toward +x.
import * as L from "./lib.mjs";

import { about } from "./weights.mjs";

const {clamp: clamp, mix: mix, smooth: smooth, smin: smin, smax: smax} = L;

export const SPEC = [ {
  x: -.0174,
  len: [ .0256, .0164, .0118 ],
  splay: -.055
}, {
  x: -.0058,
  len: [ .0281, .0181, .0126 ],
  splay: -.012
}, {
  x: .0058,
  len: [ .0252, .0168, .0118 ],
  splay: .025
}, {
  x: .0168,
  len: [ .0197, .0126, .0101 ],
  splay: .075
} ], KY = -.061, THUMB = [ .0215, -.03, 5e-4 ], T2 = .024;

const mul = (A, B) => {
  const o = new Array(12);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = A[r * 4] * B[c] + A[r * 4 + 1] * B[4 + c] + A[r * 4 + 2] * B[8 + c] + (c === 3 ? A[r * 4 + 3] : 0);
  return o;
};

const T = (x, y, z) => [ 1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z ], R = (ax, a) => about([ 0, 0, 0 ], ax, a), X = [ 1, 0, 0 ], Y = [ 0, 1, 0 ], Z = [ 0, 0, 1 ], ap = (M, p) => [ M[0] * p[0] + M[1] * p[1] + M[2] * p[2] + M[3], M[4] * p[0] + M[5] * p[1] + M[6] * p[2] + M[7], M[8] * p[0] + M[9] * p[1] + M[10] * p[2] + M[11] ];

export function handSculpt() {
  // fingers nearly straight and well apart; three.js Euler XYZ = Rx*Ry*Rz
  const fan = [ .17, .05, -.065, -.2 ], mats = [ T(0, 0, 0) ];
  SPEC.forEach((f, i) => {
    let M = mul(T(-f.x, KY, .0015), R(Z, f.splay));
    M = mul(M, mul(R(X, .1), R(Z, fan[i])));
    mats.push(M);
    M = mul(mul(M, T(0, -f.len[0], 0)), R(X, .12));
    mats.push(M);
    M = mul(mul(M, T(0, -f.len[1], 0)), R(X, .06));
    mats.push(M);
  });
  let M = mul(T(...THUMB), mul(R(X, -.3), mul(R(Y, -.55), R(Z, .72))));
  M = mul(M, R(X, .16));
  mats.push(M);
  M = mul(mul(M, T(0, -T2, 0)), R(X, .1));
  mats.push(M);
  const org = mats.map(m => [ m[3], m[7], m[11] ]), end = (i, l) => ap(mats[i], [ 0, -l, 0 ]), C = [], cone = (a, b, ra, rb, k, g) => {
    const d = [ b[0] - a[0], b[1] - a[1], b[2] - a[2] ];
    C.push({
      a: a,
      d: d,
      L: 1 / Math.max(1e-9, d[0] ** 2 + d[1] ** 2 + d[2] ** 2),
      ra: ra,
      rb: rb,
      k: k,
      g: g
    });
  };
  const RR = [ [ .0077, .007, .0064, .0053 ], [ .0079, .0072, .0065, .0054 ], [ .0075, .0068, .0061, .0051 ], [ .0066, .0059, .0053, .0045 ] ];
  SPEC.forEach((f, i) => {
    const l = f.len, r = RR[i], b = 1 + i * 3, k = org[b];
    for (let s = 0; s < 3; s++) {
      const e = end(b + s, s === 2 ? l[2] - r[3] * .55 : l[s]);
      cone(org[b + s], e, r[s] * (s ? .985 : 1), r[s + 1], .0022, i);
    }
    // a joint is a little thicker than the bone either side of it
        for (let s = 1; s < 3; s++) {
      const o = org[b + s];
      C.push({
        a: [ o[0], o[1], o[2] + 4e-4 ],
        d: [ 0, 0, 0 ],
        L: 0,
        ra: r[s] * .985,
        rb: r[s] * .985,
        k: .001,
        g: i
      });
    }
    cone([ k[0] * .46, -.026, 8e-4 ], [ k[0], k[1] - .002, 8e-4 ], .0104, i === 3 ? .0084 : .0093, .009, -1);
    C.push({
      a: [ k[0], k[1] + .001, .0052 ],
      d: [ 0, 0, 0 ],
      L: 0,
      ra: .0052,
      rb: .0052,
      k: .006,
      g: -1
    });
  });
  cone(org[13], org[14], .0098, .0083, .004, 4);
  cone(org[14], end(14, .0172), .0083, .0064, .0022, 4);
  cone([ .006, -.025, -.003 ], org[13], .011, .0104, .01, 5);
  cone([ .014, -.03, -.004 ], [ .0125, -.044, -.002 ], .0092, .007, .01, -1);
  cone([ -.0095, -.028, -.004 ], [ -.0165, -.045, -.0035 ], .0096, .0086, .01, -1);
  cone([ -.001, .024, 2e-4 ], [ -.0036, -.022, 4e-4 ], .0118, .0128, .008, -1);
  cone([ .001, .024, 2e-4 ], [ .0036, -.022, 4e-4 ], .0118, .0128, .008, -1);
  const one = (c, x, y, z) => {
    const px = x - c.a[0], py = y - c.a[1], pz = z - c.a[2], t = c.L ? clamp((px * c.d[0] + py * c.d[1] + pz * c.d[2]) * c.L) : 0;
    return Math.hypot(px - c.d[0] * t, py - c.d[1] * t, pz - c.d[2] * t) - (c.ra + (c.rb - c.ra) * t);
  };
  // nails: a shallow curved plate let into the top of each fingertip
    const inv = (m, p) => {
    const x = p[0] - m[3], y = p[1] - m[7], z = p[2] - m[11];
    return [ m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z ];
  };
  const NAIL = [ ...SPEC.map((f, i) => ({
    m: mats[3 + i * 3],
    y: -(f.len[2] - .0058),
    r: RR[i][3] * 1.08,
    w: RR[i][3] * .8,
    h: .005
  })), {
    m: mats[14],
    y: -.0128,
    r: .0068,
    w: .0056,
    h: .0058
  } ];
  const nail = (x, y, z) => {
    let b = 9;
    for (const n of NAIL) {
      const q = inv(n.m, [ x, y, z ]);
      if (q[2] < 0) continue;
      const e = Math.pow(Math.pow(Math.abs(q[0]) / n.w, 2.6) + Math.pow(Math.abs(q[1] - n.y) / n.h, 2.6), 1 / 2.6) - 1;
      if (e * n.w < b) b = e * n.w;
    }
    return b;
  };
  const sdf = (x, y, z) => {
    let d = 1;
    for (const c of C) {
      const e = one(c, x, y, z), k = c.k;
      if (e - d > k) continue;
      const h = Math.max(0, k - Math.abs(e - d)) / k;
      d = Math.min(e, d) - h * h * k * .25;
    }
    const hol = Math.hypot((x - .001) / 1.5, (y + .034) / 1.7, z + .019);
    d = smax(d, .0092 - hol, .006);
    if (y < -.06 || x > .02) {
      const n = nail(x, y, z);
      if (n < .0012) d += 22e-5 * smooth(7e-4, -5e-4, n);
    }
    return d;
  };
  const ax = SPEC.map((f, i) => {
    const a = org[1 + i * 3], b = org[2 + i * 3], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    return [ (b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l ];
  }), tl = Math.hypot(...[ 0, 1, 2 ].map(k => org[14][k] - org[13][k])), tax = [ 0, 1, 2 ].map(k => (org[14][k] - org[13][k]) / tl);
  const weigh = (x, y, z) => {
    const W = new Float64Array(15), D = [ 9, 9, 9, 9, 9 ];
    for (const c of C) {
      if (c.g < 0 || c.g > 4) continue;
      D[c.g] = Math.min(D[c.g], one(c, x, y, z));
    }
    const m = Math.min(...D), tot = D.reduce((a, d) => a + Math.exp(-(d - m) / .0011), 0);
    let palm = 0;
    for (let f = 0; f < 5; f++) {
      const q = Math.exp(-(D[f] - m) / .0011) / tot;
      if (q < .02) continue;
      const A = f < 4 ? ax[f] : tax, al = j => (x - org[j][0]) * A[0] + (y - org[j][1]) * A[1] + (z - org[j][2]) * A[2];
      if (f < 4) {
        const b = 1 + f * 3, k0 = smooth(-.0075, .0085, al(b)), k1 = smooth(-.0052, .0052, al(b + 1)), k2 = smooth(-.0045, .0045, al(b + 2));
        palm += q * (1 - k0);
        W[b] += q * k0 * (1 - k1);
        W[b + 1] += q * k0 * k1 * (1 - k2);
        W[b + 2] += q * k0 * k1 * k2;
      } else {
        const k0 = smooth(-.019, .004, al(13)) * smooth(.01, .001, D[4] - 5e-4), k1 = smooth(-.0055, .0055, al(14));
        palm += q * (1 - k0);
        W[13] += q * k0 * (1 - k1);
        W[14] += q * k0 * k1;
      }
    }
    W[0] = palm;
    let s = 0;
    for (const v of W) s += v;
    for (let i = 0; i < 15; i++) W[i] /= s || 1;
    return W;
  };
  return {
    sdf: sdf,
    weigh: weigh,
    mats: mats,
    org: org,
    nail: nail,
    end: end
  };
}

export const HAND_SCALE = 1.4, HAND_YAW = 1.15;
