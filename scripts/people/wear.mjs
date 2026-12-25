import * as L from "./lib.mjs";

import { anatomy, track, gridded, slab } from "./people.mjs";

import { openAt, rims, foldIn, compact } from "./cloth.mjs";

import { weights, pose, skinTo } from "./weights.mjs";

const {clamp: clamp, mix: mix, smooth: smooth, smin: smin, smax: smax, ell: ell, cone: cone, noise: noise} = L;

export const FIT = {
  woman: {
    waistTop: .985,
    hemY: .086,
    hemFront: .1,
    deep: .006,
    back: .004,
    // trousers: how far the cloth stands off the body, by height (side/front, back)
    ease: [ [ .05, .0165 ], [ .09, .015 ], [ .16, .0105 ], [ .24, .0068 ], [ .34, .0045 ], [ .42, .005 ], [ .4724, .0065 ], [ .54, .0055 ], [ .64, .0045 ], [ .74, .004 ], [ .84, .0038 ], [ 1, .0035 ] ],
    tee: {
      hem: .893,
      w: [ [ .86, .186 ], [ .9, .1815 ], [ .95, .169 ], [ 1, .154 ], [ 1.05, .143 ], [ 1.1, .1395 ], [ 1.15, .14 ], [ 1.2, .142 ], [ 1.25, .143 ], [ 1.32, .137 ], [ 1.38, .09 ] ],
      f: [ [ .86, .112 ], [ .9, .1115 ], [ .95, .111 ], [ 1, .111 ], [ 1.05, .112 ], [ 1.1, .115 ], [ 1.15, .12 ], [ 1.2, .1265 ], [ 1.235, .1265 ], [ 1.28, .106 ], [ 1.32, .077 ], [ 1.38, .04 ] ],
      b: [ [ .86, -.118 ], [ .9, -.1145 ], [ .95, -.104 ], [ 1, -.093 ], [ 1.05, -.088 ], [ 1.1, -.087 ], [ 1.15, -.089 ], [ 1.2, -.093 ], [ 1.25, -.097 ], [ 1.32, -.097 ], [ 1.38, -.075 ] ],
      wide: 1.026,
      long: 1.02,
      bend: .09,
      soft: 3,
      sleeve: .182,
      sr: [ .0555, .06 ],
      neck: [ 0, 1.442, -.006, .083, .085, .088 ]
    }
  },
  man: {
    waistTop: .985,
    hemY: .06,
    hemFront: .091,
    deep: .01,
    back: .01,
    ease: [ [ .05, .021 ], [ .09, .0195 ], [ .16, .0165 ], [ .24, .0115 ], [ .34, .0085 ], [ .42, .009 ], [ .4724, .01 ], [ .54, .009 ], [ .64, .0075 ], [ .74, .006 ], [ .84, .0045 ], [ 1, .0035 ] ],
    tee: {
      hem: .868,
      w: [ [ .84, .182 ], [ .9, .181 ], [ .95, .179 ], [ 1, .1755 ], [ 1.05, .172 ], [ 1.1, .17 ], [ 1.15, .1695 ], [ 1.2, .17 ], [ 1.25, .17 ], [ 1.32, .16 ], [ 1.38, .11 ] ],
      f: [ [ .84, .119 ], [ .9, .119 ], [ .95, .119 ], [ 1, .119 ], [ 1.05, .119 ], [ 1.1, .1195 ], [ 1.15, .1205 ], [ 1.2, .12 ], [ 1.25, .116 ], [ 1.3, .103 ], [ 1.34, .08 ], [ 1.38, .05 ] ],
      b: [ [ .84, -.117 ], [ .9, -.1165 ], [ .95, -.112 ], [ 1, -.108 ], [ 1.05, -.1055 ], [ 1.1, -.1045 ], [ 1.15, -.105 ], [ 1.2, -.107 ], [ 1.25, -.109 ], [ 1.32, -.108 ], [ 1.38, -.085 ] ],
      soft: 2,
      sleeve: .215,
      sr: [ .069, .074 ],
      neck: [ 0, 1.452, -.006, .09, .092, .092 ]
    }
  }
};

FIT.boy = {
  waistTop: .985,
  hemY: .066,
  hemFront: .093,
  deep: .009,
  back: .009,
  ease: FIT.man.ease.map(([y, e]) => [ y, e * .85 ]),
  tee: {
    hem: .872,
    w: [ [ .84, .182 ], [ .9, .18 ], [ .95, .177 ], [ 1, .174 ], [ 1.05, .171 ], [ 1.1, .169 ], [ 1.15, .167 ], [ 1.2, .165 ], [ 1.25, .162 ], [ 1.32, .15 ], [ 1.38, .1 ] ],
    f: [ [ .84, .119 ], [ .9, .119 ], [ .95, .119 ], [ 1, .1195 ], [ 1.05, .1195 ], [ 1.1, .1185 ], [ 1.15, .116 ], [ 1.2, .112 ], [ 1.25, .105 ], [ 1.3, .092 ], [ 1.34, .071 ], [ 1.38, .045 ] ],
    b: [ [ .84, -.112 ], [ .9, -.111 ], [ .95, -.107 ], [ 1, -.104 ], [ 1.05, -.102 ], [ 1.1, -.101 ], [ 1.15, -.101 ], [ 1.2, -.102 ], [ 1.25, -.1025 ], [ 1.32, -.099 ], [ 1.38, -.078 ] ],
    soft: 2,
    sleeve: .205,
    sr: [ .062, .067 ],
    neck: [ 0, 1.446, -.006, .082, .086, .086 ]
  }
};

FIT.girl = {
  ...FIT.boy,
  tee: {
    ...FIT.boy.tee,
    w: FIT.boy.tee.w.map(([y, v]) => [ y, v + .007 * smooth(1, .9, y) ]),
    f: FIT.boy.tee.f.map(([y, v]) => [ y, v - .002 ])
  }
};

// a low trainer for the +X foot: the sock rises out of it, so nothing is ever open. x0: where the ankle stands
export const YAW = .09, cyaw = Math.cos(YAW), syaw = Math.sin(YAW);

export const collarY = z => z > -.004 ? mix(.079, .104, smooth(-.004, .03, z)) : mix(.079, .092, smooth(-.02, -.052, z));

const cone2 = (x, z, a, b, ra, rb) => {
  const ux = b[0] - a[0], uz = b[1] - a[1], h = clamp(((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz));
  return Math.hypot(x - a[0] - ux * h, z - a[1] - uz * h) - (ra + (rb - ra) * h);
};

const TOP = track([ [ -.095, .084 ], [ -.075, .09 ], [ -.05, .09 ], [ -.025, .088 ], [ 0, .096 ], [ .02, .098 ], [ .04, .088 ], [ .06, .0755 ], [ .08, .0645 ], [ .1, .0565 ], [ .12, .052 ], [ .14, .0485 ], [ .16, .044 ], [ .185, .036 ] ], .006);

// the footprint of the +X foot (its inner side is toward -x)
export const print2 = (x, z) => {
  let f = smin(cone2(x, z, [ 0, -.0505 ], [ .0025, .08 ], .0355, .0455), cone2(x, z, [ .0015, .086 ], [ -.0045, .1385 ], .047, .0425), .012);
  f = smax(f, -(Math.hypot((x + .069) / .03, (z - .016) / .058) - 1) * .03, .022);
  return f;
};

export function shoeParts(X, y, Z, x0) {
  const ax = X - x0, x = ax * cyaw - Z * syaw, z = ax * syaw + Z * cyaw;
  const lift = .011 * Math.pow(clamp((z - .1) / .085), 1.7), Y = y - lift, e = print2(x, z);
  const top = mix(.0315, .024, smooth(-.05, .09, z)), flare = .0015 * smooth(0, .022, .022 - Y);
  const sole = smax(e - .0022 - flare, smax(Y - top, -Y, .003), .0065);
  // the upper: walls that rise off the footprint and round over into the top of the foot
    const T = TOP(z) * (1 - .3 * smooth(.1, .045, z) * smooth(-.035, 0, z) * Math.min(1, ((x - .001) / .036) ** 2)), w = mix(.026, .034, smooth(.02, .12, z)), q = Math.max(0, 1 + (e + .0025) / w), pw = 2.35;
  let u = (Math.pow(Math.pow(q, pw) + Math.pow(Math.max(0, Y) / T, pw), 1 / pw) - 1) * w * 1.02;
  // the stiffened quarter and lace panel stand a millimetre proud of the toe
    const seam = z - (.066 - .03 * Math.abs(x) / .045);
  u -= .0013 * smooth(.0016, -.0016, seam) * smooth(.008, .0105, Math.abs(x - .001) + (Y < .05 ? 1 : 0));
  const an = Math.hypot(x / .0385, (z + .009) / .045);
  let col = (an - 1) * .04;
  col = smax(col, Y - collarY(z), .008);
  u = smin(u, col, .012);
  u = smax(u, -(Y - .012), .003);
  const sock = smax((Math.hypot(x / .0305, (z + .01) / .0365) - 1) * .032, y - .135, .006);
  return {
    x: x,
    Y: Y,
    z: z,
    sole: sole,
    upper: u,
    sock: sock,
    e: e,
    top: top
  };
}

export const shoe = (x, y, z, x0) => {
  const p = shoeParts(x, y, z, x0);
  return Math.min(p.sole, p.upper, p.sock);
};

const symm = f => (X, y, z) => f(Math.abs(X), y, z);

export function trousers(A, F, {h: h = .0135, steps: steps = 170, seed: seed = 1} = {}) {
  const ease = track(F.ease), {K: K} = A;
  const form = symm((x, y, z) => {
    const g = ease(y);
    let d = A.trunk(x, y, z) - g;
    const yy = clamp(y, .05, .88), low = smooth(.34, .08, y), rx = A.lX(yy) + g, rz = A.lZ(yy) + g + F.deep * low, px = x - K.hx - A.cX(yy), pz = z - A.cZ(yy) + F.back * low, o = Math.max(.02 - y, y - .88, 0), q = Math.hypot(px / rx, pz / rz, o / Math.min(rx, rz)), l = Math.hypot(px, pz, o) * (1 - 1 / Math.max(q, 1e-6));
    d = smin(d, l, .006 + .04 * smooth(.12, .03, x) * smooth(.6, .74, y));
    return d;
  });
  const body = gridded(symm((x, y, z) => {
    let d = smin(A.trunk(x, y, z), A.leg(x, y, z), .006 + .034 * smooth(.12, .03, x));
    const yy = y;
    if (yy < .16) d = Math.min(d, shoe(x, y, z, K.hx));
    return d;
  }), [ -.23, -.01, -.16, .23, 1.05, .2 ], .005);
  let m = L.surfaceNets(form, [ -.24, -.01, -.17, .24, 1.06, .17 ], h);
  L.settle(m, form);
  L.relax(m, form, 6);
  L.flips(m);
  m = openAt(m, (x, y, z) => y - F.waistTop, form);
  const hemAt = z => mix(F.hemY, F.hemFront, smooth(-.03, .045, z));
  m = openAt(m, (x, y, z) => hemAt(z) - y, form);
  const P0 = Float64Array.from(m.pos);
  // a touch of extra length below the thigh gathers over the shoe and behind the knee; a little width everywhere lets it fold
    const long = y => 1 + .007 * smooth(.42, .2, y) * smooth(.1, .15, y) + .004 * smooth(.7, .45, y) * smooth(.1, .15, y), wide = y => 1 + .02 * smooth(.09, .14, y);
  const nb0 = L.neighbours(P0.length / 3, m.tri), W0 = weights(A, "pants", P0, nb0, 6);
  const X = [ 1, 0, 0 ], Z = [ 0, 0, 1 ], pat = skinTo(P0, W0, pose(A, {
    R_hip: [ [ X, -.5 ], [ Z, .1 ] ],
    L_hip: [ [ X, -.44 ], [ Z, -.1 ] ],
    R_knee: [ [ X, .62 ] ],
    L_knee: [ [ X, .56 ] ]
  }));
  L.drape(m, {
    rest: (a, b, d) => {
      const y = (P0[a * 3 + 1] + P0[b * 3 + 1]) / 2, dy = Math.abs(P0[a * 3 + 1] - P0[b * 3 + 1]) / (d || 1), q = Math.hypot(pat[a * 3] - pat[b * 3], pat[a * 3 + 1] - pat[b * 3 + 1], pat[a * 3 + 2] - pat[b * 3 + 2]);
      return mix(d, clamp(q, d * .985, d * 1.12), .13) * mix(wide(y), long(y), dy * dy);
    },
    pin: i => Math.max(smooth(.9, .96, P0[i * 3 + 1]), smooth(.175, .128, P0[i * 3 + 1])),
    body: body,
    gap: .0022,
    steps: steps,
    iters: 14,
    bend: .06,
    compress: .55,
    fric: .6,
    g: 3
  });
  m = refine(m, body, .0022, F.waistTop - .03);
  return {
    m: m,
    form: form,
    body: body
  };
}

// a stitched hem is stiff: it keeps a clean round edge whatever the cloth above it does
function calmHem(m, where, times, body, gap) {
  const g = [ 0, 0, 0, 0 ];
  for (const l of rims(m)) {
    let y = 0;
    for (const v of l) y += m.pos[v * 3 + 1];
    y /= l.length;
    if (!where(y)) continue;
    const nb = L.neighbours(m.pos.length / 3, m.tri), D = new Float32Array(m.pos.length / 3).fill(9);
    l.forEach(v => D[v] = 0);
    for (let r = 0; r < 14; r++) for (let i = 0; i < D.length; i++) for (const j of nb[i]) D[i] = Math.min(D[i], D[j] + 1);
    const isRim = new Map;
    l.forEach((v, i) => isRim.set(v, [ l[(i + 1) % l.length], l[(i + l.length - 1) % l.length] ]));
    const P = m.pos;
    for (let s = 0; s < times; s++) {
      const Q = Float64Array.from(P);
      for (let i = 0; i < D.length; i++) {
        if (D[i] > 8) continue;
        const w = .5 * (1 - D[i] / 9), L2 = isRim.get(i) || nb[i];
        for (let k = 0; k < 3; k++) {
          let v = 0;
          for (const j of L2) v += Q[j * 3 + k];
          P[i * 3 + k] = Q[i * 3 + k] * (1 - w) + v / L2.length * w;
        }
        const d = body(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]) - gap;
        if (d < 0) {
          L.grad(body, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 8e-4, g);
          const q = -d / Math.max(.5, g[3]);
          for (let k = 0; k < 3; k++) P[i * 3 + k] += g[k] * q;
        }
      }
    }
  }
}

// the coarse drape decides the folds; this smooths it out and settles it back on the body
export function refine(m, body, gap, pinY = 9, times = 1) {
  const g = [ 0, 0, 0, 0 ];
  for (let r = 0; r < times; r++) {
    m = L.subdivide(m);
    for (let s = 0; s < 2; s++) for (let i = 0; i < m.pos.length; i += 3) {
      if (m.pos[i + 1] > pinY) continue;
      const d = body(m.pos[i], m.pos[i + 1], m.pos[i + 2]) - gap;
      if (d < 0) {
        L.grad(body, m.pos[i], m.pos[i + 1], m.pos[i + 2], 8e-4, g);
        const k = -d / Math.max(.5, g[3]);
        m.pos[i] += g[0] * k;
        m.pos[i + 1] += g[1] * k;
        m.pos[i + 2] += g[2] * k;
      }
    }
  }
  const nb = L.neighbours(m.pos.length / 3, m.tri), rim = new Uint8Array(m.pos.length / 3);
  rims(m).flat().forEach(v => rim[v] = 1);
  L.laplace(m.pos, nb, 2, .4, i => rim[i] ? 0 : 1);
  L.flips(m, 2);
  return m;
}

export function tee(A, F, {h: h = .0135, steps: steps = 190, over: over = null, under: under = null} = {}) {
  const t = F.tee, {K: K} = A, w = track(t.w), f = track(t.f), b = track(t.b), ys = [];
  // Under the arm a T-shirt is cut close to the ribs, and up high: a sleeve has
  // an underside, and it leaves the body well above its own hem.
  const ribs = track(A.D.trunk.map(r => [ r[0], r[1] ])), pit = y => smooth(1.13, 1.2, y) * smooth(1.34, 1.3, y);
  for (let y = .86; y <= 1.385; y += .02) ys.push([ y, mix(w(y), Math.min(w(y), ribs(y) + .0045), pit(y)), f(y), b(y), 2.45 ]);
  const trunk = slab(ys), sl = s => mix(t.sr[0], t.sr[1], smooth(.02, t.sleeve, s));
  const sleeve = (x, y, z) => {
    const [s, u, v] = A.armAt(x, y, z), r0 = sl(s), near = Math.min(r0, A.aX(clamp(s, 0, .5)) + .008) / .93, r = u < 0 ? mix(near, r0, smooth(.09, t.sleeve, s)) : r0, o = Math.max(-s, s - (t.sleeve + .01), 0), q = Math.hypot(u / (r * .93), (v + .003) / (r * 1.05), o / r);
    return Math.hypot(u, v + .003, o) * (1 - 1 / Math.max(q, 1e-6));
  };
  const form = symm((x, y, z) => {
    let d = trunk(x, y, z);
    const up = smin(smin(A.neck(x, y, z) - .004, A.girdle(x, y, z) - .0055, .05), A.trunk(x, y, z) - .0055, .03);
    const [s, u] = A.armAt(x, y, z), under = smooth(.012, -.018, u) * smooth(.015, .06, s);
    d = smin(d, up, mix(.03, .006, under));
    if (x > .05) d = smin(d, sleeve(x, y, z), mix(.03, .007, under));
    return d;
  });
  const lay = under ? L.sheetField(under, [ -.24, .8, -.17, .24, 1.03, .17 ], .006, over) : over;
  const body = gridded((x, y, z) => {
    let d = A.skin(x, y, z, .008);
    if (y < 1.02 && lay) d = Math.min(d, lay(x, y, z) - .003);
    return d;
  }, [ -.32, .8, -.17, .32, 1.5, .18 ], .005);
  let m = L.surfaceNets(form, [ -.36, .82, -.18, .36, 1.48, .19 ], h);
  L.settle(m, form);
  L.relax(m, form, 6);
  L.flips(m);
  m = openAt(m, (x, y, z) => t.hem + .006 * Math.cos(clamp(Math.abs(x) / .18) * 3.14) - y, form);
  m = openAt(m, symm((x, y, z) => Math.min(A.armAt(x, y, z)[0] - t.sleeve, trunk(x, y, z) - sleeve(x, y, z) - .004)), form, 6, (x, y, z) => y > 1.02);
  const nk = t.neck;
  m = openAt(m, (x, y, z) => -ell(x, y - nk[1], z - nk[2], nk[3], nk[4], nk[5]) * (y > 1.28 ? 1 : -1) - (y > 1.28 ? 0 : 1), form);
  const P0 = Float64Array.from(m.pos), nb0 = L.neighbours(P0.length / 3, m.tri), W0 = weights(A, "top", P0, nb0, 5), Z = [ 0, 0, 1 ], Y = [ 0, 1, 0 ], pat = skinTo(P0, W0, pose(A, {
    R_shoulder: [ [ Z, .62 ], [ Y, -.12 ] ],
    L_shoulder: [ [ Z, -.58 ], [ Y, .1 ] ]
  }));
  L.drape(m, {
    rest: (a, b2, d) => {
      const y = (P0[a * 3 + 1] + P0[b2 * 3 + 1]) / 2, dy = Math.abs(P0[a * 3 + 1] - P0[b2 * 3 + 1]) / (d || 1), q = Math.hypot(pat[a * 3] - pat[b2 * 3], pat[a * 3 + 1] - pat[b2 * 3 + 1], pat[a * 3 + 2] - pat[b2 * 3 + 2]);
      return mix(d, clamp(q, d * .97, d * 1.3), .6) * mix(t.wide || 1.034, t.long || 1.026, dy * dy);
    },
    pin: i => smooth(.03, .004, ell(P0[i * 3], P0[i * 3 + 1] - nk[1], P0[i * 3 + 2] - nk[2], nk[3], nk[4], nk[5])),
    body: body,
    gap: .0025,
    steps: steps,
    iters: 14,
    bend: t.bend || .035,
    compress: .5,
    fric: .4,
    g: 8
  });
  m = refine(m, body, .0025);
  if (t.soft) {
    const nb = L.neighbours(m.pos.length / 3, m.tri), rim = new Uint8Array(m.pos.length / 3);
    rims(m).flat().forEach(v => rim[v] = 1);
    L.laplace(m.pos, nb, t.soft, .5, i => rim[i] ? 0 : 1);
  }
  calmHem(m, y => y < 1.3, 10, body, .0032);
  if (under) clear(m, under, .0045, y => y < 1);
  return {
    m: m,
    form: form,
    body: body
  };
}

// lift a sheet clear of the one it lies on
export function clear(m, under, gap, where, nb = L.neighbours(m.pos.length / 3, m.tri)) {
  const look = L.closest(under, .014), N = L.meshNormals(under.pos, under.tri), P = m.pos, n = P.length / 3;
  for (let r = 0; r < 4; r++) {
    const push = new Float64Array(n * 3), amt = new Float64Array(n);
    let c = 0;
    for (let i = 0; i < n; i++) {
      if (!where(P[i * 3 + 1])) continue;
      const q = look(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 3);
      if (!q) continue;
      const [t, a, b, d] = q, A = under.tri[t] * 3, B = under.tri[t + 1] * 3, C = under.tri[t + 2] * 3, p = [ 0, 1, 2 ].map(k => under.pos[A + k] * a + under.pos[B + k] * b + under.pos[C + k] * d), v = [ 0, 1, 2 ].map(k => N[A + k] * a + N[B + k] * b + N[C + k] * d), h = (P[i * 3] - p[0]) * v[0] + (P[i * 3 + 1] - p[1]) * v[1] + (P[i * 3 + 2] - p[2]) * v[2];
      if (h < gap) {
        amt[i] = gap - h;
        c++;
        for (let k = 0; k < 3; k++) push[i * 3 + k] = v[k] * (gap - h);
      }
    }
    // neighbours come along, so the lift reads as cloth and not as a dent
        for (let s = 0; s < 3; s++) {
      const Q = Float64Array.from(push);
      for (let i = 0; i < n; i++) {
        const L2 = nb[i];
        let x = 0, y = 0, z = 0;
        for (const j of L2) {
          x += push[j * 3];
          y += push[j * 3 + 1];
          z += push[j * 3 + 2];
        }
        const k = L2.length || 1;
        const l0 = Math.hypot(push[i * 3], push[i * 3 + 1], push[i * 3 + 2]), l1 = Math.hypot(x, y, z) / k * .8;
        if (l1 > l0) {
          Q[i * 3] = x / k * .8;
          Q[i * 3 + 1] = y / k * .8;
          Q[i * 3 + 2] = z / k * .8;
        }
      }
      push.set(Q);
    }
    for (let i = 0; i < P.length; i++) P[i] += push[i];
    if (!c) break;
  }
}
