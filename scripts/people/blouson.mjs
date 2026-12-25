// The two long-sleeved tops: a loose body and sleeves that puff a little over ribbed cuffs and a ribbed hem. On top of that, a hoodie
// has its hood, cords and pouch pocket, a jacket its collar, zip and slanted pockets.
import * as L from "./lib.mjs";

import { track, gridded, slab } from "./people.mjs";

import { openAt, rims } from "./cloth.mjs";

import { weights, pose, skinTo } from "./weights.mjs";

import { clear, refine } from "./wear.mjs";

import { outline } from "./seams.mjs";

const {clamp: clamp, mix: mix, smooth: smooth, smin: smin, smax: smax, ell: ell, cone: cone, noise: noise} = L;

export const CUFF = .5;

export const LOOSE = {
  woman: {
    w: [ [ .86, .176 ], [ .9, .18 ], [ .95, .18 ], [ 1, .174 ], [ 1.05, .167 ], [ 1.1, .162 ], [ 1.15, .159 ], [ 1.2, .157 ], [ 1.25, .154 ], [ 1.32, .143 ], [ 1.38, .095 ] ],
    f: [ [ .86, .115 ], [ .9, .12 ], [ .95, .1235 ], [ 1, .1235 ], [ 1.05, .123 ], [ 1.1, .124 ], [ 1.15, .1275 ], [ 1.2, .131 ], [ 1.235, .13 ], [ 1.28, .111 ], [ 1.32, .083 ], [ 1.38, .046 ] ],
    b: [ [ .86, -.122 ], [ .9, -.124 ], [ .95, -.12 ], [ 1, -.112 ], [ 1.05, -.105 ], [ 1.1, -.1015 ], [ 1.15, -.101 ], [ 1.2, -.103 ], [ 1.25, -.105 ], [ 1.32, -.103 ], [ 1.38, -.08 ] ],
    sr: [ [ 0, .06 ], [ .1, .059 ], [ .25, .053 ], [ .38, .048 ], [ .45, .0465 ], [ .478, .043 ], [ .5, .0315 ] ],
    neck: [ 0, 1.444, -.006, .086, .088, .09 ],
    soft: 3
  },
  man: {
    w: [ [ .84, .172 ], [ .88, .18 ], [ .95, .188 ], [ 1, .188 ], [ 1.05, .186 ], [ 1.1, .184 ], [ 1.15, .182 ], [ 1.2, .181 ], [ 1.25, .179 ], [ 1.32, .167 ], [ 1.38, .115 ] ],
    f: [ [ .84, .118 ], [ .9, .126 ], [ .95, .129 ], [ 1, .129 ], [ 1.05, .128 ], [ 1.1, .128 ], [ 1.15, .128 ], [ 1.2, .127 ], [ 1.25, .123 ], [ 1.3, .109 ], [ 1.34, .086 ], [ 1.38, .055 ] ],
    b: [ [ .84, -.116 ], [ .9, -.122 ], [ .95, -.122 ], [ 1, -.118 ], [ 1.05, -.115 ], [ 1.1, -.114 ], [ 1.15, -.114 ], [ 1.2, -.1155 ], [ 1.25, -.117 ], [ 1.32, -.115 ], [ 1.38, -.091 ] ],
    sr: [ [ 0, .0735 ], [ .1, .072 ], [ .25, .064 ], [ .38, .057 ], [ .45, .055 ], [ .478, .0505 ], [ .5, .0365 ] ],
    neck: [ 0, 1.454, -.006, .093, .094, .094 ],
    soft: 2
  }
};

LOOSE.boy = {
  w: LOOSE.man.w.map(([y, v]) => [ y, v - .004 * smooth(1, 1.25, y) ]),
  f: LOOSE.man.f.map(([y, v]) => [ y, v - .002 - .008 * smooth(1.1, 1.25, y) ]),
  b: LOOSE.man.b.map(([y, v]) => [ y, v + .003 + .004 * smooth(1.1, 1.25, y) ]),
  sr: LOOSE.man.sr.map(([s, r]) => [ s, r * .91 ]),
  neck: [ 0, 1.448, -.006, .085, .089, .088 ],
  soft: 2
};

LOOSE.girl = LOOSE.boy;

const symm = f => (X, y, z) => f(Math.abs(X), y, z);

export const RIB = {
  top: .918,
  bottom: .861
};

export function blouson(A, type, {h: h = .0135, steps: steps = 150, over: over, under: under} = {}) {
  const t = LOOSE[type], {K: K} = A, w = track(t.w), f = track(t.f), b = track(t.b), sr = track(t.sr), ys = [];
  for (let y = .86; y <= 1.385; y += .02) ys.push([ y, w(y), f(y), b(y), 2.45 ]);
  const trunk = slab(ys);
  const sleeve = (x, y, z) => {
    const [s, u, v] = A.armAt(x, y, z), r = sr(clamp(s, 0, .5)), o = Math.max(-s, s - (CUFF + .01), 0), q = Math.hypot(u / (r * .95), (v + .003) / (r * 1.05), o / r);
    return Math.hypot(u, v + .003, o) * (1 - 1 / Math.max(q, 1e-6));
  };
  const form = symm((x, y, z) => {
    let d = trunk(x, y, z);
    if (y < .96) d = mix(over(x, y, z) - .0085, d, smooth(RIB.top - .004, RIB.top + .034, y));
    const up = smin(smin(A.neck(x, y, z) - .004, A.girdle(x, y, z) - .0085, .05), A.trunk(x, y, z) - .0085, .03);
    d = smin(d, up, .03);
    if (x > .05) d = smin(d, sleeve(x, y, z), .034);
    return d;
  });
  const lay = L.sheetField(under, [ -.24, .8, -.17, .24, 1.03, .17 ], .006, over), body = gridded((x, y, z) => {
    let d = A.skin(x, y, z) - .002;
    if (y < 1.02) d = Math.min(d, lay(x, y, z) - .004);
    return d;
  }, [ -.46, .8, -.17, .46, 1.5, .18 ], .0055);
  let m = L.surfaceNets(form, [ -.47, .84, -.18, .47, 1.48, .19 ], h);
  L.settle(m, form);
  L.relax(m, form, 6);
  L.flips(m);
  m = openAt(m, (x, y, z) => RIB.top - y, form);
  m = openAt(m, symm((x, y, z) => x > .2 ? A.armAt(x, y, z)[0] - CUFF : -1), form, 6, (x, y, z) => y < 1);
  const nk = t.neck;
  m = openAt(m, (x, y, z) => -ell(x, y - nk[1], z - nk[2], nk[3], nk[4], nk[5]) * (y > 1.28 ? 1 : -1) - (y > 1.28 ? 0 : 1), form);
  const P0 = Float64Array.from(m.pos), nb0 = L.neighbours(P0.length / 3, m.tri), W0 = weights(A, "top", P0, nb0, 5), X = [ 1, 0, 0 ], Z = [ 0, 0, 1 ], Y = [ 0, 1, 0 ], pat = skinTo(P0, W0, pose(A, {
    R_shoulder: [ [ Z, .58 ], [ X, -.1 ] ],
    L_shoulder: [ [ Z, -.56 ], [ X, -.05 ] ],
    R_elbow: [ [ X, -.75 ] ],
    L_elbow: [ [ X, -.62 ] ]
  }));
  const sAt = i => A.armAt(Math.abs(P0[i * 3]), P0[i * 3 + 1], P0[i * 3 + 2])[0], on = i => smooth(.06, .13, sAt(i)) * (Math.abs(P0[i * 3]) > .12 ? 1 : 0);
  const down = new Float64Array(P0.length);
  for (let i = 0; i < P0.length / 3; i++) {
    const o = on(i), d = [ mix(0, K.dir[0] * Math.sign(P0[i * 3]), o), mix(-1, K.dir[1], o), -.12 * o ], l = Math.hypot(...d) / mix(1, .45, o);
    for (let k = 0; k < 3; k++) down[i * 3 + k] = d[k] / l;
  }
  L.drape(m, {
    down: down,
    rest: (a, b2, d) => {
      const y = (P0[a * 3 + 1] + P0[b2 * 3 + 1]) / 2, o = (on(a) + on(b2)) / 2, dx = Math.abs(Math.abs(P0[a * 3]) - Math.abs(P0[b2 * 3])), dy = Math.abs(P0[a * 3 + 1] - P0[b2 * 3 + 1]), al = mix(dy, Math.abs(dx * K.dir[0] + dy * -K.dir[1]), o) / (d || 1), q = Math.hypot(pat[a * 3] - pat[b2 * 3], pat[a * 3 + 1] - pat[b2 * 3 + 1], pat[a * 3 + 2] - pat[b2 * 3 + 2]);
      return mix(d, clamp(q, d * .97, d * 1.16), mix(.42, .3, o)) * mix(mix(1.02, 1.012, o), mix(1.004, 1.016, o), al * al);
    },
    pin: i => Math.max(smooth(.03, .004, ell(P0[i * 3], P0[i * 3 + 1] - nk[1], P0[i * 3 + 2] - nk[2], nk[3], nk[4], nk[5])), smooth(RIB.top + .05, RIB.top + .02, P0[i * 3 + 1]) * (Math.abs(P0[i * 3]) < .24 ? 1 : 0), smooth(CUFF - .075, CUFF - .04, sAt(i)) * (Math.abs(P0[i * 3]) > .2 ? 1 : 0)),
    body: body,
    gap: .003,
    steps: steps,
    iters: 14,
    bend: .07,
    compress: .55,
    fric: .45,
    g: 2.2
  });
  m = refine(m, body, .003);
  {
    const nb = L.neighbours(m.pos.length / 3, m.tri), rim = new Uint8Array(m.pos.length / 3);
    rims(m).flat().forEach(v => rim[v] = 1);
    L.laplace(m.pos, nb, t.soft, .5, i => rim[i] ? 0 : 1);
  }
  clear(m, under, .005, y => y < 1);
  return {
    m: m,
    form: form,
    body: body
  };
}

// rings of points, joined
export function rings(R, close = false) {
  const n = R[0].length, pos = [], tri = [];
  for (const r of R) for (const p of r) pos.push(...p);
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) {
    const a = j * n + i, b = j * n + (i + 1) % n;
    tri.push(a, a + n, b, b, a + n, b + n);
  }
  const m = {
    pos: Float64Array.from(pos),
    tri: Uint32Array.from(tri)
  };
  // facing outward
    const N = L.meshNormals(m.pos, m.tri), k = Math.floor(R.length * .4);
  let o = 0, c = [ 0, 0, 0 ];
  for (const p of R[k]) for (let j = 0; j < 3; j++) c[j] += p[j] / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) o += N[(k * n + i) * 3 + j] * (pos[(k * n + i) * 3 + j] - c[j]);
  if (o < 0) for (let i = 0; i < m.tri.length; i += 3) {
    const t = m.tri[i];
    m.tri[i] = m.tri[i + 1];
    m.tri[i + 1] = t;
  }
  m.nor = L.meshNormals(m.pos, m.tri);
  return m;
}

export function ribs(A, over, lod) {
  const n = lod === "hi" ? 56 : 28, na = lod === "hi" ? 22 : 12, rows = lod === "hi" ? [ [ RIB.top + .01, .004 ], [ RIB.top - .002, .0072 ], [ .9, .0076 ], [ .875, .007 ], [ RIB.bottom + .004, .0062 ], [ RIB.bottom, .0046 ], [ RIB.bottom + .002, .003 ], [ RIB.bottom + .02, .0026 ] ] : [ [ RIB.top + .01, .004 ], [ RIB.top - .002, .0074 ], [ .88, .0072 ], [ RIB.bottom, .005 ], [ RIB.bottom + .012, .0026 ] ];
  const hem = rings(rows.map(([y, o]) => Array.from({
    length: n
  }, (_, i) => {
    const a = i / n * Math.PI * 2, sx = Math.sin(a), cz = Math.cos(a);
    let r = .26;
    for (let k = 0; k < 60; k++) {
      const d = over(sx * r, y, -.004 + cz * r) - o;
      if (Math.abs(d) < 1e-5) break;
      r -= d * .85;
    }
    return [ sx * r, y, -.004 + cz * r ];
  })));
  const wr = A.D.arm, rw = wr[wr.length - 1][1] + .005, r0 = track(LOOSE[A.K.type].sr)(CUFF) - .0012, arm = (lod === "hi" ? [ [ CUFF - .01, r0 - .004 ], [ CUFF + 5e-4, r0 + 4e-4 ], [ CUFF + .012, mix(r0, rw, .45) ], [ CUFF + .034, rw + .0015 ], [ A.Ltot - .004, rw ], [ A.Ltot + 5e-4, rw - .0014 ], [ A.Ltot - .001, rw - .0034 ], [ A.Ltot - .016, rw - .0038 ] ] : [ [ CUFF - .01, r0 - .004 ], [ CUFF + .001, r0 + 4e-4 ], [ CUFF + .026, rw + .002 ], [ A.Ltot, rw - 4e-4 ], [ A.Ltot - .01, rw - .004 ] ]).map(([s, r]) => Array.from({
    length: na
  }, (_, i) => {
    const a = i / na * Math.PI * 2, q = smooth(CUFF, A.Ltot - .01, s), u = Math.cos(a) * r * mix(.95, 1, q), v = Math.sin(a) * r * mix(1.05, 1.17, q) - .003, {S: S, dir: dir} = A.K;
    return [ S[0] + dir[0] * s - dir[1] * u, S[1] + dir[1] * s + dir[0] * u, v ];
  }));
  return {
    hem: hem,
    cuff: rings(arm)
  };
}

// ---- the hood, thrown back ----
export function hoodForm(A, type) {
  const nk = LOOSE[type].neck, k = nk[3] / .093, dy = nk[1] - 1.454, base = (x, y, z) => {
    const X = Math.abs(x);
    return smin(smin(A.neck(X, y, z), A.girdle(X, y, z) - .0095, .04), A.trunk(X, y, z) - .0095, .03);
  };
  // its edge, from the breastbone up round the neck to the nape: where it runs, how thick and how tall it stands, and which way it leans
    const key = [ [ 0, 1.352, .09, .0115, .015 ], [ .03, 1.368, .085, .012, .02 ], [ .062, 1.396, .064, .0135, .026 ], [ .086, 1.42, .025, .015, .03 ], [ .094, 1.434, -.025, .0165, .033 ], [ .076, 1.44, -.075, .018, .034 ], [ .04, 1.438, -.104, .019, .033 ], [ 0, 1.436, -.113, .019, .032 ] ], n = key.length;
  const at = (j, c) => key[clamp(j, 0, n - 1)][c] * (j < 0 && c === 0 ? -1 : 1), E = [];
  for (let i = 0; i <= 42; i++) {
    const u = i / 42 * (n - 1), j = Math.min(n - 2, Math.floor(u)), t = u - j, q = c => {
      const p0 = j === 0 ? c === 0 ? -key[1][0] : key[1][c] : key[j - 1][c], p1 = key[j][c], p2 = key[j + 1][c], p3 = j + 2 > n - 1 ? c === 0 ? -key[n - 2][0] : key[n - 2][c] : key[j + 2][c];
      return .5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
    };
    E.push([ q(0) * k, q(1) + dy, q(2) * (.35 + .65 * k), q(3), q(4) ]);
  }
  const edge = (x, y, z) => {
    let bd = 9, best = 0, bt = 0;
    for (let i = 0; i < E.length - 1; i++) {
      const a = E[i], b = E[i + 1], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], px = x - a[0], py = (y - a[1]) * .55, pz = z - a[2], t = clamp((px * ux + py * uy * .55 + pz * uz) / (ux * ux + uy * uy * .3 + uz * uz)), d = (px - ux * t) ** 2 + (py - uy * .55 * t) ** 2 + (pz - uz * t) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
        bt = t;
      }
    }
    const a = E[best], b = E[best + 1], c = a.map((v, i) => mix(v, b[i], bt)), ux = b[0] - a[0], uz = b[2] - a[2], l = Math.hypot(ux, uz) || 1, tx = ux / l, tz = uz / l, ox = -tz, oz = tx, sg = ox * c[0] + oz * (c[2] + .012) >= 0 ? 1 : -1, qx = x - c[0], qy = y - c[1], qz = z - c[2], ac = (qx * ox + qz * oz) * sg, al = qx * tx + qz * tz;
    // it leans outward and its lip rolls over
        const lean = ac - .34 * Math.max(-c[4], Math.min(c[4], qy)) - .004, q = Math.hypot(lean / c[3], qy / c[4], al / .02);
    return (q - 1) * Math.min(c[3], c[4]);
  };
  return (X, y, z) => {
    const x = Math.abs(X), Y = y - dy;
    // the pouch: wide at the neck, a soft point between the shoulder blades, lying flat
        const w0 = clamp((Y - 1.236) / .15), wide = .126 * Math.pow(w0, .62) * k + .004, thick = (.047 * Math.pow(w0, .55) + .002) * mix(1, .72, smooth(1.4, 1.45, Y)), cz = -.1 - .004 * smooth(1.4, 1.3, Y), q = Math.hypot(x / wide, (z - cz) / thick), o = Math.max(1.238 - Y, Y - 1.425, 0);
    let bag = Math.hypot((q - 1) * thick, o);
    if (q < 1 && o === 0) bag = (q - 1) * thick; else if (q < 1) bag = o;
    bag -= .01;
    let d = smin(edge(x, y, z), bag, .034);
    d = smax(d, -ell(x, Y - 1.47, z + .082, .076 * k, .066, .026), .016);
    // two sagging folds across it
        const s1 = Y - (1.352 - .03 * (1 - Math.min(1, (x / .11) ** 2))), s2 = Y - (1.306 - .034 * (1 - Math.min(1, (x / .09) ** 2)));
    const back = smooth(-.088, -.122, z);
    d += back * (.0052 * Math.exp(-((s1 / .0085) ** 2)) - .003 * Math.exp(-(((s1 - .017) / .012) ** 2)) + .0042 * Math.exp(-((s2 / .008) ** 2)) - .0024 * Math.exp(-(((s2 - .015) / .011) ** 2)));
    d += .0011 * noise(X * 11 + 3, y * 13, z * 11);
    return smax(d, -(base(X, y, z) + .0035), .004);
  };
}

// ---- the pouch pocket / the jacket's pockets, as outlines on the front ----
export const POUCH = outline([ [ -.108, .934 ], [ .108, .934 ], [ .108, .978 ], [ .074, 1.072 ], [ -.074, 1.072 ], [ -.108, .978 ] ]);

export const WELT = (x, y) => {
  const c = Math.cos(.36), s = Math.sin(.36), u = x - .098, v = y - 1.045, a = u * c + v * s * 1, b = -u * s + v * c;
  return Math.max(Math.abs(a) - .0085, Math.abs(b) - .066);
};

// lift what is inside an outline off the cloth under it
export function raise(m, amt) {
  for (let i = 0; i < m.pos.length; i += 3) {
    const k = amt(m.pos[i], m.pos[i + 1], m.pos[i + 2]);
    if (k > 0) for (let j = 0; j < 3; j++) m.pos[i + j] += m.nor[i + j] * k;
  }
  return m;
}
