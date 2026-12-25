// Dressed for the water: bare legs and feet, shorts, trousers rolled to the calf.
import * as L from "./lib.mjs";

import { anatomy } from "./people.mjs";

import { rims, foldIn, compact, openAt } from "./cloth.mjs";

import { NB, BONES, weights } from "./weights.mjs";

import { FIT, trousers, cyaw, syaw } from "./wear.mjs";

import { SLOT, BUDGET, cache, thin, band, rimFrames, resample, mirror, buildPerson, normalsFrom } from "./person.mjs";

const {clamp: clamp, mix: mix, smooth: smooth, smin: smin, smax: smax, ell: ell, cone: cone, noise: noise} = L, I = Object.fromEntries(BONES.map((b, i) => [ b, i ]));

// ---- the foot, in its own frame: heel at -z, inner side toward -x, the ground at y=0 ----
const HEAD = [ [ -.0285, .0165, .118, .0148 ], [ -.0095, .0155, .124, .0116 ], [ .0072, .0145, .119, .011 ], [ .0218, .0135, .1105, .0104 ], [ .034, .0128, .098, .0106 ] ];

const TOE = [ [ [ -.029, .016, .142 ], [ -.028, .0122, .164 ], .0118, .0118 ], [ [ -.009, .0165, .144 ], [ -.0088, .0092, .164 ], .008, .0082 ], [ [ .0078, .0156, .1385 ], [ .0082, .0088, .157 ], .0076, .0078 ], [ [ .0228, .0142, .129 ], [ .0234, .0083, .146 ], .0072, .0074 ], [ [ .0356, .0126, .115 ], [ .036, .008, .1305 ], .007, .0072 ] ];

const NAIL = [ [ -.028, .168, .0074 ], [ -.0088, .1668, .0044 ], [ .0082, .1596, .0041 ], [ .0234, .1484, .0038 ], [ .036, .1328, .0034 ] ];

export function foot(x, y, z) {
  let d = ell(x + 5e-4, y - .033, z + .0345, .029, .034, .032);
  d = smin(d, cone(x, y, z, [ 0, .069, -.013 ], [ -.003, .047, .048 ], .03, .0265), .022);
  let ball = 9;
  HEAD.forEach(([hx, hy, hz, r], i) => {
    ball = smin(ball, cone(x, y, z, [ hx * .55, .044 - .0052 * i, .03 ], [ hx, hy, hz ], .017 - 8e-4 * i, r), .008);
  });
  d = smin(d, ball, .016);
  // the outer border carries weight from heel to little toe
    d = smin(d, cone(x, y, z, [ .01, .02, -.03 ], [ .029, .015, .085 ], .02, .013), .014);
  let toes = 9;
  TOE.forEach(([k, t, ra, rb], i) => {
    const h = HEAD[i];
    let q = cone(x, y, z, [ h[0], h[1], h[2] ], k, h[3] * .86, ra);
    q = smin(q, cone(x, y, z, k, t, ra * 1.02, rb), .003);
    toes = smin(toes, q, 8e-4);
  });
  d = smin(d, toes, .005);
  // the hollow under the instep, the two ankle bones, the flat of the sole
    d = smax(d, -ell(x + .048, y + .006, z - .034, .034, .024, .048), .016);
  d = smin(d, ell(x + .028, y - .077, z + .002, .008, .0115, .0105), .012);
  d = smin(d, ell(x - .029, y - .066, z + .011, .008, .012, .01), .012);
  return smax(d, -y, .0045);
}

export function bareLeg(A) {
  const {K: K} = A, thin = y => .003 * Math.exp(-(((y - .115) / .035) ** 2)) + .0026 * Math.exp(-(((y - .345) / .07) ** 2));
  return (X, y, z) => {
    const x = Math.abs(X), ax = x - K.hx, fx = ax * cyaw - z * syaw, fz = ax * syaw + z * cyaw, yy = clamp(y, .05, .88), px = ax - A.cX(yy), pz = z - A.cZ(yy);
    let d = 9;
    if (y > .012) {
      d = A.leg(x, y, z, -thin(yy) - .0035 * smooth(.075, .05, y) - .007 * smooth(.6, .655, y));
      // calf: two bellies, the inner one lower; the kneecap and the bump under it; the cord behind the ankle
            d = smin(d, ell(px + .014, y - .335, pz + .033, .029, .08, .029), .03);
      d = smin(d, ell(px - .015, y - .352, pz + .031, .027, .072, .027), .03);
      d = smin(d, ell(px, y - .493, pz - A.lZ(.49) + .011, .025, .03, .017), .016);
      d = smin(d, ell(px, y - .43, pz - A.lZ(.43) + .01, .013, .02, .011), .018);
      if (y < .26) d = smin(d, cone(px, y, pz, [ 0, .052, -.0405 ], [ 0, .185, -.04 ], .007, .0125), .013);
    }
    if (y < .16) {
      const f = foot(fx, y, fz);
      d = d > 8 ? f : smin(d, f, .02);
    }
    return smax(d, y - .735, .004);
  };
}

export function bare(type) {
  const A = anatomy(type), {K: K} = A, f = bareLeg(A), R = (X, y, z) => X > 0 ? f(X, y, z) : 9, b = [ K.hx - .115, -.006, -.115, K.hx + .115, .745, .205 ];
  const fine = L.surfaceNets(f, b, .0027);
  L.settle(fine, f, 2, 3e-4);
  const s = L.simplify(fine, 2700, {
    size: .45,
    dens: (x, y, z) => {
      const fz = (x - K.hx) * syaw + z * cyaw;
      return y < .05 && fz > .112 ? 7 : y < .1 ? 1.8 : y > .6 ? .35 : y > .44 && y < .54 && z > 0 ? 1 : .6;
    }
  });
  L.settle(s, f, 2, 3e-4);
  L.flips(s);
  const n = s.pos.length / 3, nor = L.fieldNormals(s, f, .0011), W = new Float64Array(n * NB), nail = new Float32Array(n * 2), kn = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = s.pos[i * 3], y = s.pos[i * 3 + 1], z = s.pos[i * 3 + 2], ax = x - K.hx, fx = ax * cyaw - z * syaw, fz = ax * syaw + z * cyaw, an = Math.max(smooth(.112, .058, y), smooth(.03, .055, fz) * smooth(.16, .12, y)), k = smooth(.532, .414, y);
    W[i * NB + I.R_ankle] = an;
    W[i * NB + I.R_knee] = (1 - an) * k;
    W[i * NB + I.R_hip] = (1 - an) * (1 - k);
    // toes: where the nail is, and the redder skin
        let q = 0, bd = 9;
    TOE.forEach((t, j) => {
      const d = Math.abs(fx - NAIL[j][0]) / (j ? .0078 : .0125);
      if (d < bd) {
        bd = d;
        q = j;
      }
    });
    const c = TOE[q], cy = mix(c[0][1], c[1][1], clamp((fz - c[0][2]) / (c[1][2] - c[0][2]))) - .001, near = y < .04 && fz > .112;
    nail[i * 2] = near ? clamp(Math.atan2(fx - NAIL[q][0], y - cy) / (q ? 1 : .95), -1.98, 1.98) : 1.98;
    nail[i * 2 + 1] = near ? clamp((fz - NAIL[q][1]) / NAIL[q][2], -1.98, 1.98) : -1.98;
    const pink = Math.max(smooth(1.5, .4, Math.hypot(fx - c[1][0], y - c[1][1], fz - c[1][2]) / .0105), .8 * smooth(1.5, .4, Math.hypot(fx - c[0][0], y - c[0][1] - .005, fz - c[0][2]) / .0085));
    kn[i] = mix(1, .88 * (1 - pink * .9), smooth(.1, .116, fz) * smooth(.055, .04, y));
  }
  const m = {
    name: "bare",
    slot: SLOT.SKIN,
    kind: "bare",
    pos: s.pos,
    tri: s.tri,
    nor: nor,
    W: W,
    nail: nail,
    kn: kn
  }, o = mirror(m);
  const W2 = new Float64Array(n * NB);
  for (let i = 0; i < n; i++) for (const j of [ "hip", "knee", "ankle" ]) W2[i * NB + I["L_" + j]] = W[i * NB + I["R_" + j]];
  return [ m, {
    ...m,
    ...o,
    name: "bareL",
    W: W2,
    nail: Float32Array.from(nail, (v, i) => i % 2 ? v : -v),
    kn: kn
  } ];
}

// ---- shorts: their own drape, wider at the hem. Rolled trousers: the long ones, cut at the calf, with a turned-up band ----
export function shortsSheet(type) {
  const A = anatomy(type), F = FIT[type];
  return cache("shorts" + type, () => trousers(A, {
    ...F,
    hemY: .585,
    hemFront: .588,
    ease: F.ease.map(([y, e]) => [ y, e + .0125 * smooth(.78, .585, y) ])
  }, {
    steps: 110
  }));
}

export const ROLL = .405;

export function legwear(type, style, lod) {
  const A = anatomy(type), F = FIT[type], B = BUDGET[lod], P = style === "shorts" ? shortsSheet(type) : cache("p" + type, () => trousers(A, F)), hide = F.tee.hem + .05;
  let sheet = compact({
    pos: P.m.pos,
    tri: P.m.tri.filter((_, i) => {
      const t = i - i % 3;
      return [ 0, 1, 2 ].some(k => P.m.pos[P.m.tri[t + k] * 3 + 1] < hide);
    })
  });
  if (style === "rolled") sheet = openAt(sheet, (x, y, z) => ROLL - y, null);
  const s = thin(sheet, style === "shorts" ? B.pants * .52 | 0 : B.pants * .62 | 0, () => 1);
  let m = {
    pos: s.pos,
    tri: s.tri,
    nor: s.nor
  };
  const outer = m.pos.length / 3, edges = [], out = [];
  for (const l of rims(m)) {
    let y = 0;
    for (const v of l) y += m.pos[v * 3 + 1];
    y /= l.length;
    if (y > .75) continue;
    edges.push(l.map(v => [ m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2] ]));
    if (style === "rolled") {
      const fr = resample(rimFrames(m, m.nor, l, 10), lod === "hi" ? 44 : 20), pr = lod === "hi" ? [ [ -.012, -.0022 ], [ 0, -.0016 ], [ .0036, 6e-4 ], [ .004, .005 ], [ .0012, .0086 ], [ -.012, .01 ], [ -.026, .0098 ], [ -.037, .0088 ], [ -.041, .0062 ], [ -.0405, .0022 ], [ -.034, 4e-4 ] ] : [ [ -.008, -.003 ], [ .008, -.001 ], [ .0072, .0062 ], [ -.016, .0092 ], [ -.038, .0072 ], [ -.038, 8e-4 ] ];
      const b = band(fr, pr);
      // rolled by hand: no two turns lie quite the same
            for (let i = 0; i < b.pos.length; i += 3) {
        const a = noise(b.pos[i] * 26 + 3, b.pos[i + 1] * 34, b.pos[i + 2] * 26) * .45, e = noise(b.pos[i] * 60, b.pos[i + 1] * 22 + 9, b.pos[i + 2] * 60) * .45;
        b.pos[i] += b.nor[i] * (a * .0042 + e * .0016);
        b.pos[i + 2] += b.nor[i + 2] * (a * .0042 + e * .0016);
        b.pos[i + 1] += a * .005;
      }
      // and it lies on the cloth, wherever that goes
            const look = L.closest(sheet, .014), N = L.meshNormals(sheet.pos, sheet.tri), T = sheet.tri, S = sheet.pos, k = pr.length;
      for (let i = 0; i < b.pos.length / 3; i++) {
        const want = pr[i % k][1];
        if (pr[i % k][0] > -.004 || want < .001) continue;
        const p = [ 0, 1, 2 ].map(j => b.pos[i * 3 + j]), q = look(...p, 4);
        if (!q) continue;
        const v = [ 1, 2, 3 ].map((g, j) => T[q[0] + j] * 3), at = [ 0, 1, 2 ].map(j => S[v[0] + j] * q[1] + S[v[1] + j] * q[2] + S[v[2] + j] * q[3]), n = [ 0, 1, 2 ].map(j => N[v[0] + j] * q[1] + N[v[1] + j] * q[2] + N[v[2] + j] * q[3]), l = Math.hypot(...n) || 1, d = n.reduce((s, c, j) => s + c / l * (p[j] - at[j]), 0);
        if (d < want * .8) for (let j = 0; j < 3; j++) b.pos[i * 3 + j] += n[j] / l * (want * .8 - d);
      }
      out.push({
        name: "roll",
        slot: SLOT.PANTS,
        kind: "pants",
        pos: b.pos,
        tri: b.tri,
        nor: L.meshNormals(b.pos, b.tri)
      });
    } else {
      const f = foldIn(m, m.nor, l, .0026, .03);
      m = {
        pos: f.pos,
        nor: f.nor,
        tri: f.tri
      };
    }
  }
  return {
    A: A,
    F: F,
    P: P,
    hem: style === "shorts" ? .583 : ROLL - .04,
    out: [ {
      name: "trousers",
      slot: SLOT.PANTS,
      kind: "pants",
      ...m,
      edges: edges,
      outer: outer
    }, ...out ]
  };
}
