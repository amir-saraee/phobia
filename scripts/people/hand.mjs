// The hand, in its own frame (fingers toward -y, palm toward -z), the same joints the game drives. side=+1: thumb toward +x.
import * as L from "./lib.mjs";

import { about } from "./weights.mjs";

const {clamp: clamp, mix: mix, smooth: smooth, smin: smin, smax: smax} = L;

// The hand's joints, in hand units: wrist to middle fingertip is .120, whatever
// size it is worn at. The game has the same table (FINGER_SPEC and THUMB_SPEC in
// src/3d/human-rig.js): change them together.
//   at     where the knuckle's joint is. It lies well inside the hand, about a
//          joint's length above the crease the finger is seen to start at: from
//          there to the tip is a good half of a hand, and the four joints lie
//          on an arc, not in a row
//   len    the three bones; splay  the fan of an open hand, away from the middle
export const SPEC = [ {
  at: [ .0176, -.0572, .0008 ],
  len: [ .0266, .0158, .0145 ],
  splay: .045
}, {
  at: [ .0060, -.0588, .0020 ],
  len: [ .0288, .0174, .0150 ],
  splay: .005
}, {
  at: [ -.0056, -.0560, .0012 ],
  len: [ .0268, .0164, .0148 ],
  splay: -.035
}, {
  at: [ -.0164, -.0512, -.0010 ],
  len: [ .0208, .0120, .0126 ],
  splay: -.085
} ];

// The thumb: where it leaves the wrist, its three bones, and how it lies (which
// way the first bone points, which way it bends).
export const THUMB = { at: [ .0122, -.0085, -.0055 ], len: [ .0280, .0205, .0172 ], dir: [ .55, -.79, -.27 ], pad: [ -.60, -.05, -.80 ] };

const mul = (A, B) => {
  const o = new Array(12);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = A[r * 4] * B[c] + A[r * 4 + 1] * B[4 + c] + A[r * 4 + 2] * B[8 + c] + (c === 3 ? A[r * 4 + 3] : 0);
  return o;
};

const T = (x, y, z) => [ 1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z ], R = (ax, a) => about([ 0, 0, 0 ], ax, a), X = [ 1, 0, 0 ], Y = [ 0, 1, 0 ], Z = [ 0, 0, 1 ], ap = (M, p) => [ M[0] * p[0] + M[1] * p[1] + M[2] * p[2] + M[3], M[4] * p[0] + M[5] * p[1] + M[6] * p[2] + M[7], M[8] * p[0] + M[9] * p[1] + M[10] * p[2] + M[11] ];

export function handSculpt() {
  // fingers nearly straight and well apart; three.js Euler XYZ = Rx*Ry*Rz
  const fan = [ .10, .035, -.045, -.10 ], mats = [ T(0, 0, 0) ];
  SPEC.forEach((f, i) => {
    let M = mul(T(...f.at), R(Z, f.splay));
    M = mul(M, mul(R(X, .1), R(Z, fan[i])));
    mats.push(M);
    M = mul(mul(M, T(0, -f.len[0], 0)), R(X, .12));
    mats.push(M);
    M = mul(mul(M, T(0, -f.len[1], 0)), R(X, .06));
    mats.push(M);
  });
  {
    const nrm = v => { const l = Math.hypot(...v); return v.map(q => q / l); }, d = nrm(THUMB.dir), dp = d[0] * THUMB.pad[0] + d[1] * THUMB.pad[1] + d[2] * THUMB.pad[2];
    const z = nrm(THUMB.pad.map((q, k) => -(q - dp * d[k]))), y = d.map(q => -q), x = [ y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0] ], a = THUMB.at;
    let M = [ x[0], y[0], z[0], a[0], x[1], y[1], z[1], a[1], x[2], y[2], z[2], a[2] ];
    mats.push(M);
    M = mul(mul(M, T(0, -THUMB.len[0], 0)), R(X, .16));
    mats.push(M);
    M = mul(mul(M, T(0, -THUMB.len[1], 0)), R(X, .12));
    mats.push(M);
  }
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
  // (half-widths at the knuckle, the two joints and the tip)
  const RR = [ [ .0077, .0066, .0060, .0050 ], [ .0079, .0068, .0061, .0051 ], [ .0075, .0064, .0058, .0048 ], [ .0066, .0056, .0050, .0042 ] ];
  SPEC.forEach((f, i) => {
    const l = f.len, r = RR[i], b = 1 + i * 3, k = org[b];
    for (let s = 0; s < 3; s++) {
      const e = end(b + s, s === 2 ? l[2] - r[3] * .55 : l[s]);
      cone(org[b + s], e, r[s], r[s + 1], .0026, i);
    }
    // a joint is a little thicker than the bone either side of it, the pads of
    // the two bones nearest the palm a little fuller
    for (let s = 1; s < 3; s++) {
      const o = org[b + s];
      C.push({ a: [ o[0], o[1], o[2] + 4e-4 ], d: [ 0, 0, 0 ], L: 0, ra: r[s] * .985, rb: r[s] * .985, k: .0022, g: i });
    }
    for (let s = 0; s < 3; s++) {
      const m = mats[b + s], p = q => ap(m, [ 0, -l[s] * q, -r[s + (s < 2 ? 1 : 0)] * .30 ]), a = p(s === 0 ? .42 : .30), e = p(s === 2 ? .62 : .70);
      cone(a, e, r[s + 1] * .82, r[s + 1] * .80, .0045, i);
    }
    // the bone in the palm, the web up to the crease, the knuckle on the back
    cone([ k[0] * .50, -.024, 6e-4 ], [ k[0], k[1], k[2] - 4e-4 ], .0104, i === 3 ? .0082 : .0092, .009, -1);
    const w = end(b, .0115);
    cone([ k[0], k[1], k[2] - .0012 ], [ w[0] * .97, w[1], w[2] - .0014 ], .0082 * (i === 3 ? .9 : 1), .0062 * (i === 3 ? .88 : 1), .0062, -1);
    C.push({ a: [ k[0], k[1] - .0005, k[2] + .0042 ], d: [ 0, 0, 0 ], L: 0, ra: .0050, rb: .0050, k: .006, g: -1 });
  });
  // the thumb: a thick base that belongs to its first bone, then two short bones
  cone(org[13], org[14], .0112, .0090, .009, 5);
  cone(ap(mats[13], [ .0010, -.0070, -.0030 ]), ap(mats[13], [ .0006, -.0230, -.0026 ]), .0098, .0078, .008, 5);
  cone(org[14], org[15], .0084, .0072, .004, 4);
  cone(org[15], end(15, THUMB.len[2] - .0052), .0073, .0057, .0022, 4);
  cone(ap(mats[15], [ 0, -.0040, -.0022 ]), ap(mats[15], [ 0, -.0110, -.0018 ]), .0062, .0056, .003, 4);
  C.push({ a: org[14], d: [ 0, 0, 0 ], L: 0, ra: .0088, rb: .0088, k: .002, g: 4 });
  // the skin between thumb and first finger; the pad under the little finger; the wrist
  cone([ .0130, -.0330, -.0010 ], [ .0205, -.0335, -.0085 ], .0066, .0056, .010, 6);
  cone([ -.0080, -.020, -.0042 ], [ -.0152, -.0425, -.0040 ], .0100, .0084, .010, -1);
  cone([ -.001, .024, 2e-4 ], [ -.0036, -.020, 2e-4 ], .0118, .0122, .008, -1);
  cone([ .001, .024, 2e-4 ], [ .0036, -.020, 2e-4 ], .0118, .0122, .008, -1);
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
    y: -(f.len[2] - .0060),
    r: RR[i][3] * 1.08,
    w: RR[i][3] * .8,
    h: .0050
  })), {
    m: mats[15],
    y: -(THUMB.len[2] - .0072),
    r: .0060,
    w: .0050,
    h: .0054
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
    const hol = Math.hypot((x + .0005) / 1.35, (y + .034) / 1.7, z + .0190);
    d = smax(d, .0088 - hol, .006);
    if (y < -.06 || x > .02) {
      const n = nail(x, y, z);
      if (n < .0012) d += 22e-5 * smooth(7e-4, -5e-4, n);
    }
    return d;
  };
  const ax = SPEC.map((f, i) => {
    const a = org[1 + i * 3], b = org[2 + i * 3], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    return [ (b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l ];
  }), along = (a, b) => { const v = [ 0, 1, 2 ].map(k => org[b][k] - org[a][k]), l = Math.hypot(...v); return v.map(q => q / l); }, tax = [ along(13, 14), along(14, 15) ];
  const weigh = (x, y, z) => {
    const W = new Float64Array(16), D = [ 9, 9, 9, 9, 9 ];
    let base = 9, web = 9;
    for (const c of C) {
      if (c.g < 0) continue;
      const e = one(c, x, y, z);
      if (c.g < 5) D[c.g] = Math.min(D[c.g], e); else if (c.g === 5) base = Math.min(base, e); else web = Math.min(web, e);
    }
    const al = (j, A) => (x - org[j][0]) * A[0] + (y - org[j][1]) * A[1] + (z - org[j][2]) * A[2];
    const m = Math.min(...D), tot = D.reduce((a, d) => a + Math.exp(-(d - m) / .0011), 0);
    let palm = 0;
    // the ball of the thumb goes with its bone: all of it at the far end, none at the wrist, and less the deeper into the palm
    const ball = smooth(.0010, .0165, al(13, tax[0])) * smooth(.0085, .0005, Math.min(base, web + .0035));
    for (let f = 0; f < 5; f++) {
      const q = Math.exp(-(D[f] - m) / .0011) / tot;
      if (q < .02) continue;
      if (f < 4) {
        const b = 1 + f * 3, A = ax[f], k0 = smooth(-.0080, .0090, al(b, A)) * smooth(.0062, .0010, D[f]), k1 = smooth(-.0052, .0052, al(b + 1, A)), k2 = smooth(-.0045, .0045, al(b + 2, A));
        palm += q * (1 - k0);
        W[b] += q * k0 * (1 - k1);
        W[b + 1] += q * k0 * k1 * (1 - k2);
        W[b + 2] += q * k0 * k1 * k2;
      } else {
        const k0 = smooth(-.0070, .0065, al(14, tax[1])) * smooth(.0075, .001, D[4] - 5e-4), k1 = smooth(-.0052, .0052, al(15, tax[1]));
        palm += q * (1 - k0);
        W[14] += q * k0 * (1 - k1);
        W[15] += q * k0 * k1;
      }
    }
    W[13] = palm * ball;
    W[0] = palm * (1 - ball);
    let s = 0;
    for (const v of W) s += v;
    for (let i = 0; i < 16; i++) W[i] /= s || 1;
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

export const HAND_SCALE = 1.5, HAND_YAW = 1.15;
