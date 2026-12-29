// Hair, lock by lock. Each style is a few hundred tapered strips laid on the
// skull the way that hair is combed, over a dark cap that closes the gaps
// between them; long hair falls on down the back and is moved by the neck and
// the chest as well as the head. An afro, a crop and a beard are too fine for
// strips: those are a few thin layers of the same skin, each with fewer hairs
// than the one below. A shape belongs to a build and a style and is shared;
// its colour is the material's.
//
// Everything here is in the head's own space (human-face.js). `skull` is the
// surface it grows from (human-head.js): theta round the head from the face,
// phi down from the crown.

import * as THREE from "three";
import { _sstep, _hsat, _NOISE_GLSL } from "./human-base.js";
import { shareGeometry } from "./renderer.js";

const { sin, cos, max, min, abs, hypot, acos, atan2, sqrt, PI, pow } = Math, TAU = PI * 2;
const mix = (a, b, t) => a + (b - a) * t;

// Where the hair begins, as the angle down from the crown, for |theta| round
// the head: a rounded line over the forehead, lower at the temples, a sideburn
// before the ear, clear over it, then down to the nape.
const REACH = [[0.00, 0.80], [0.45, 0.84], [0.85, 1.00], [1.12, 1.30], [1.33, 1.44], [1.52, 1.26], [1.72, 1.30], [2.05, 1.84], [2.55, 2.06], [PI, 2.10]];
function hairReach(th) {
  const a = abs(th) > PI ? TAU - abs(th) : abs(th);
  for (let i = 1; i < REACH.length; i++) if (a <= REACH[i][0]) { const f = (a - REACH[i - 1][0]) / (REACH[i][0] - REACH[i - 1][0]); return mix(REACH[i - 1][1], REACH[i][1], f * f * (3 - 2 * f)); }
  return REACH[REACH.length - 1][1];
}

// Where a hat ends, the same way round, and how far off the skull it stands
// for the hair pressed flat under it.
function hatRim(hat, th) { const a = abs(th) > PI ? TAU - abs(th) : abs(th), back = _sstep(1.5, 2.6, a); return hat === "beanie" ? 1.22 + 0.30 * back : 1.16 + 0.24 * back; }
const hatRoom = (style, hat) => (hat === "beanie" ? 0.0105 : 0.0100) + (style === "afro" ? 0.0070 : style === "curly" ? 0.0040 : style === "long" || style === "pony" || style === "bun" ? 0.0020 : style === "bald" || style === "buzz" ? -0.0040 : 0);

const rng = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dir = (th, ph) => [sin(ph) * sin(th), cos(ph), sin(ph) * cos(th)], lerp = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const angles = (d) => [atan2(d[0], d[2]), acos(max(-1, min(1, d[1])))];
// A smooth line through a few points, as `n` steps.
function smoothLine(P, n) {
  const m = P.length - 1, out = [];
  for (let s = 0; s <= n; s++) {
    const f = min(m - 1e-6, s / n * m), i = Math.floor(f), t = f - i, a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(m, i + 2)];
    out.push([0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
  }
  return out;
}

const OPEN = [[-1, -0.35], [-0.6, 0.72], [0, 1], [0.6, 0.72], [1, -0.35]], ROUND = [[-1, 0], [-0.55, 0.84], [0, 1], [0.55, 0.84], [1, 0], [0, -0.7]], LEAN = [[-1, 0], [0, 1], [1, 0], [0, -0.7]], TENT = [[-1, -0.35], [0, 1], [1, -0.35]], FLAT = [[-1, -0.35], [-0.45, 0.85], [0.45, 0.85], [1, -0.35]];
class Locks {
  constructor(skull, q) { this.skull = skull; this.q = q; this.pos = []; this.nor = []; this.uv = []; this.col = []; this.run = []; this.idx = []; }
  get count() { return this.pos.length / 3; }
  // A point off the skull in direction d. Under a hat the hair lies flat.
  on(d, lift = 0) { const u = unit(d), [th, ph] = angles(u), r = this.skull.radius(th, ph) + lift * this.q.press(th, ph); return [u[0] * r, u[1] * r, u[2] * r]; }
  // (its "colour": how light it is, how frayed, how near the lock's edge)
  put(p, n, u, v, c, t, along = 0, side = 0) { this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.uv.push(u, v); this.col.push(c, along, side); this.run.push(t[0], t[1], t[2]); }
  // One lock along `path`: full a third of the way down, narrowing to the tip,
  // domed across, darker at its edges and its root. `up`: which way is out, at
  // each point; `calm`: how far the light should see the head there and not the
  // lock. `fray`: where along it the ends of its hairs begin. `free` hair is seen
  // from behind as well.
  strip(path, up, { w, h, tone = 1, tip = 0.10, root = 0.62, free = false, soft = 0.75, dark = 0.60, edge = 0.52, calm = 0, fray = 0.70, across = free ? (this.q.low ? LEAN : ROUND) : OPEN }) {
    const n = path.length - 1, m = across.length, base = this.count, turns = w / 0.0095, u0 = (base * 0.37) % 1;
    let len = 0, S0 = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = path[i], T = unit(sub(path[min(n, i + 1)], path[max(0, i - 1)]));
      let S = cross(T, up[i]); if (hypot(S[0], S[1], S[2]) < 1e-5) S = S0 || [1, 0, 0]; S = unit(S); S0 = S; const N = cross(S, T), M = calm ? unit(lerp(N, up[i], calm)) : N, run = calm ? unit(add(T, up[i], -dot(T, up[i]) * calm)) : T, ends = _sstep(fray, 1, t);
      if (i) len += hypot(...sub(p, path[i - 1]));
      const k = t < 0.30 ? mix(root, 1, _sstep(0, 0.30, t)) : mix(1, tip, pow((t - 0.30) / 0.70, 1.7)), W = w * k, D = h * k * mix(0.25, 1, _sstep(0, 0.22, t));
      for (const [a, b] of across) {
        const nx = a * soft, ny = a === 0 && b < 0 ? -1 : max(b, 0.25);
        this.put([0, 1, 2].map((c) => p[c] + S[c] * a * W + N[c] * b * D), unit([0, 1, 2].map((c) => S[c] * nx + M[c] * ny)), u0 + (a * 0.5 + 0.5) * turns, len / 0.055,
          tone * mix(dark, 1.06, _sstep(0, 0.4, t)) * (b < 0 ? edge : mix(0.55 + 0.45 * edge, 1, b)), run, ends, abs(a));
      }
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < (free ? m : m - 1); k++) {
      const a = base + i * m + k, b = base + i * m + (k + 1) % m, c = a + m, d = b + m;
      this.idx.push(a, b, c, b, d, c);
    }
  }
  // The dark cap underneath: the skull, `thick(theta, phi)` further out, down to the hairline.
  cap(thick, tone = 0.42) {
    const nu = this.q.low ? 26 : 44, nv = this.q.low ? 10 : 18, base = this.count, row = nu + 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const th = i / nu * TAU - PI, end = hairReach(th) + 0.015, ph = end * j / nv + 1e-3, d = dir(th, ph), e = _sstep(0, 0.30, end - ph);
      this.put(this.on(d, -0.0012 + (thick(th, ph) + 0.0012) * e), d, i / nu * 22, ph * 3, tone * mix(0.8, 1, e), [cos(ph) * sin(th), -sin(ph), cos(ph) * cos(th)]);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * row + i, b = a + 1, c = a + row; this.idx.push(a, c, b, b, c, c + 1); }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.count;
    for (const [k, a, s] of [["position", this.pos, 3], ["normal", this.nor, 3], ["uv", this.uv, 2], ["color", this.col, 3], ["aRun", this.run, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    return g;
  }
}

// Points spread evenly over the part of the skull that hair grows on.
function roots(n, q, R) {
  const out = [], gold = PI * (3 - sqrt(5)), total = Math.round(n * 2.05);
  for (let i = 0; i < total; i++) {
    const y = 1 - (i + 0.5) / total * 1.55, th = ((i * gold) % TAU) - PI, ph = acos(max(-1, y)) + (R() - 0.5) * 0.05;
    if (ph < hairReach(th) - 0.015 && !(q.hat && ph < hatRim(q.hat, th) - 0.30)) out.push([th, ph]);
  }
  return out;
}

// ---- the styles ----
// Short: close at the sides and the nape, longer on top, parted on the figure's
// left and combed over and back, lifted off the forehead. Each lock passes over
// the roots of the next and ends underneath it, so what shows is their middles.
function short(L, q) {
  const R = rng(11), top = (p) => _sstep(0.034, 0.074, p[1]) * _sstep(-0.090, -0.030, p[2]);
  const vol = (p) => mix(mix(0.0060, 0.0036, _sstep(0, -0.05, p[1])), mix(0.0105, 0.0175, _sstep(0.00, 0.07, p[2])) * mix(1, 0.55, _sstep(0.024, 0.044, p[0])), top(p));
  // (thin along the parting, where every lock is still rising: a thick cap would bury their first two centimetres and show bare)
  L.cap((th, ph) => { const p = L.on(dir(th, ph)); return vol(p) * 0.88 * (1 - (q.hat ? 0 : 0.92 * top(p) * Math.exp(-(((p[0] - 0.036) / 0.026) ** 2)))); }, 0.58);
  const from = roots(q.low ? 170 : 470, q, R), N = q.low ? 14 : 34;
  for (const e of from) { e[0] += (R() - 0.5) * 0.10 / max(0.25, sin(e[1])); e[1] = min(e[1] + (R() - 0.5) * 0.07, hairReach(e[0]) - 0.02); }
  if (!q.hat) for (let i = 0; i < N; i++) { const th = mix(-1.02, 1.02, (i + 0.5) / N); from.push([th, hairReach(th) - 0.012 - 0.030 * R()]); }
  // both banks of the parting
  if (!q.hat) for (let i = 0; i < N; i++) from.push(angles(unit([(i % 2 ? 0.032 : 0.041) + 0.003 * R(), 0.088, mix(0.066, -0.055, i / N)])));
  for (const [th, ph] of from) {
    const p0 = L.on(dir(th, ph)), k = top(p0), n = q.low ? 4 : 6, len = mix(mix(0.036, 0.020, _sstep(0.02, -0.05, p0[1])) * (abs(th) < 1.45 && ph > 1.15 ? 0.7 : 1), 0.060, k) * mix(0.85, 1.15, R()) * (q.hat ? 0.8 : 1), H = vol(p0) * mix(0.90, 1.10, R());
    const j = (R() - 0.5) * 0.30, sx = p0[0] >= 0 ? 1 : -1, over = p0[0] < 0.036 ? [-0.80, 0.10, -0.62 + j] : [0.50, -0.30, -0.90 + j], want = lerp([sx * 0.06 + j * 0.3, -1, -0.50 * _sstep(-0.06, 0.02, p0[1]) + j], over, k), path = [], up = [];
    let d = unit(p0);
    for (let i = 0; i <= n; i++) {
      const t = i / n; path.push(L.on(d, H * _sstep(-0.10, 0.36, t) * (1 - 0.30 * _sstep(0.50, 1, t)) + 0.0006)); up.push(d);
      const g = sub(want, d.map((v) => v * dot(want, d))); d = unit(add(d, unit(g), len / n / 0.09));
    }
    L.strip(path, up, { w: mix(0.0040, 0.0054, k) * (q.low ? 1.7 : 1) * mix(0.8, 1.2, R()), h: mix(0.0012, 0.0019, k), tone: mix(0.88, 1.10, R()), tip: 0.40, root: 0.80, soft: 0.36, dark: 0.90, edge: 0.86, calm: 0.85, fray: 0.45, across: TENT });
  }
}

// Drawn back to a point behind the head.
function drawnBack(L, q, tie) {
  const R = rng(5), N = q.low ? 30 : 64, T = unit(tie), vol = (th, ph) => 0.0056 + 0.0050 * _sstep(1.1, 0.35, ph);
  L.cap((th, ph) => vol(th, ph) * 0.86, 0.80);
  for (let layer = 0; layer < 2; layer++) for (let i = 0; i < N; i++) {
    const th = (i + layer * 0.5) / N * TAU - PI + (R() - 0.5) * 0.04, reach = hairReach(th), A = dir(th, layer ? mix(reach, 0.25, 0.42) : reach - 0.02), n = q.low ? 6 : 10, path = [], up = [];
    if (acos(max(-1, min(1, dot(A, T)))) < 0.12) continue;
    const H = mix(0.85, 1.2, R());
    for (let k = 0; k <= n; k++) { const t = k / n, d = unit(lerp(A, T, t * 0.985)), a = angles(d); path.push(L.on(d, (vol(a[0], a[1]) * _sstep(-0.02, 0.30, t) + 0.0004 + layer * 0.0010) * H)); up.push(d); }
    L.strip(path, up, { w: (0.0072 + 0.0030 * sin(PI * min(1, abs(th) / 2.4))) * (q.low ? 1.7 : 1) * mix(0.85, 1.15, R()), h: 0.0015, tone: mix(0.86, 1.10, R()), tip: 0.45, root: 0.35, soft: 0.42, dark: 0.90, edge: 0.76, calm: 0.7, fray: 1, across: q.low ? TENT : FLAT });
  }
}
function tail(L, q) {
  const R = rng(9), N = q.low ? 9 : 18, n = q.low ? 7 : 12;
  for (let i = 0; i < N; i++) {
    const a = i / N * TAU, r = i % 3 === 0 ? 0.35 : 1, ox = cos(a) * r, oz = sin(a) * r, len = mix(0.185, 0.225, R()), path = [], up = [], tw = (R() - 0.5) * 0.7;
    for (let k = 0; k <= n; k++) {
      const t = k / n, fat = 0.0085 + 0.0125 * sin(PI * min(1, t * 1.35 + 0.10)) * (1 - 0.45 * t), out = -0.034 * sin(PI * min(1, t * 1.10)) * (1 - 0.25 * t) - 0.004, c = cos(a + tw * t), s = sin(a + tw * t);
      path.push([c * r * fat, 0.004 - len * t * (0.80 + 0.20 * t), out + s * r * fat]); up.push(unit([ox, 0.05, oz]));
    }
    L.strip(path, up, { w: q.low ? 0.0115 : 0.0082, h: 0.0040, tone: mix(0.84, 1.10, R()), tip: 0.34, root: 0.55, free: true, soft: 0.6, dark: 0.85, edge: 0.66, fray: 0.80 });
  }
}
// A rope of hair wound round itself, with a few ends tucked under.
function knot(L, q) {
  const R = rng(3), N = q.low ? 8 : 15, n = q.low ? 7 : 12;
  for (let i = 0; i < N; i++) {
    const ring = i / N, r0 = mix(0.031, 0.013, ring), h0 = mix(0.004, 0.025, pow(ring, 0.8)), a0 = i * 2.4 + R(), sweep = mix(2.4, 3.4, R()), path = [], up = [];
    for (let k = 0; k <= n; k++) { const t = k / n, a = a0 + sweep * t, r = r0 * (1 - 0.22 * t) + 0.0016 * sin(t * 9 + i), h = h0 + 0.004 * t; path.push([cos(a) * r, sin(a) * r, -h]); up.push(unit([cos(a) * 0.9, sin(a) * 0.9, -mix(0.35, 1.6, ring)])); }
    L.strip(path, up, { w: q.low ? 0.0120 : 0.0088, h: 0.0062, tone: mix(0.82, 1.10, R()), tip: 0.35, root: 0.40, soft: 0.62, dark: 0.80, edge: 0.60, fray: 1 });
  }
}
function curls(L, q) {
  const R = rng(21);
  L.cap((th, ph) => 0.0158 * (1 + 0.20 * sin(th * 7 + ph * 3) * sin(ph * 9)), 0.46);
  for (const [th, ph] of roots(q.low ? 140 : 250, q, R)) {
    const p0 = L.on(dir(th, ph)), d = unit(p0), k0 = q.press(th, ph), n = q.low ? 8 : 13, len = mix(0.044, 0.064, R()) * (ph > 1.2 ? 1.1 : 1) * (ph < 0.95 && p0[2] > 0.05 ? 0.72 : 1), turns = mix(1.2, 1.9, R()), a0 = R() * TAU, rad = mix(0.0050, 0.0075, R()) * mix(0.5, 1, k0), spin = R() < 0.5 ? 1 : -1;
    let fwd = [d[0] * 0.7 + (R() - 0.5) * 0.5, -0.55 - 0.35 * R(), d[2] * 0.7 - 0.25]; fwd = unit(sub(fwd, d.map((v) => v * dot(fwd, d) * 0.7))); const side = unit(cross(d, fwd)), path = [], up = [];
    for (let k = 0; k <= n; k++) {
      const t = k / n, a = a0 + spin * turns * TAU * t, b = add(p0, fwd, len * t), on = L.on(b, 0.0145 * _sstep(-0.1, 0.35, t) + rad * (1 + sin(a)) * 0.8);
      path.push(add(on, side, cos(a) * rad * _sstep(0, 0.2, t))); up.push(unit(add(d, side, cos(a) * 0.9)));
    }
    L.strip(path, up, { w: (q.low ? 0.0094 : 0.0066) * mix(0.75, 1.2, R()), h: 0.0036, tone: mix(0.78, 1.14, R()), tip: 0.36, root: 0.6, free: !q.low && ph > hairReach(th) - 0.30, soft: 0.6, dark: 0.72, edge: 0.62, fray: q.low ? 1 : 0.76, across: !q.low && ph > hairReach(th) - 0.30 ? LEAN : q.low ? TENT : FLAT });
  }
}

// Long, parted a little off the middle, back behind the ears and down over the
// shoulder blades. The first part of every lock lies on the skull; from behind
// the ear it hangs, pushed off whatever is underneath by `behind(x, y)`.
const FRONT = [[0.025, 0.79], [0.46, 0.81], [1.00, 1.11], [1.44, 1.265], [2.02, 1.50]], BACK = [[PI, 0.13], [PI, 0.50], [PI, 0.84], [PI, 1.14], [PI, 1.40]], PARTING = 0.10;
function long(L, q, behind) {
  const R = rng(17);
  L.cap((th, ph) => { const x = sin(ph) * sin(th) - PARTING * _sstep(-0.05, 0.75, sin(ph) * cos(th)); return 0.0044 * (1 - (abs(th) < 1.6 || ph < 0.3 ? Math.exp(-((x / 0.055) ** 2)) : 0)); });
  // the first hairs, from the edge of the forehead and the temples, back over the ear
  const N0 = q.low ? 18 : 44;
  for (const sg of [-1, 1]) for (let i = 0; i < N0; i++) {
    const u = (i + 0.5) / N0, th = mix(0.06, 1.36, u), A = dir(th, hairReach(th) - 0.010 - 0.012 * R()), B = dir(1.86, mix(1.00, 1.42, u)), n = q.low ? 5 : 10, path = [], up = [];
    if (hatRim(q.hat, th) > hairReach(th) && q.hat) continue;
    for (let k = 0; k <= n; k++) { const t = k / n, d = unit(lerp(A, B, t)); d[0] *= sg; path.push(L.on(d, 0.0004 + 0.0062 * _sstep(0, 0.45, t))); up.push(d); }
    L.strip(path, up, { w: q.low ? 0.0076 : 0.0040, h: 0.0011, tone: mix(0.86, 1.06, R()), tip: 0.5, root: 0.10, dark: 0.95, soft: 0.45, edge: 0.74, across: TENT });
  }
  const layers = q.low ? [[13, 0.0085, 0.0150, 0.2]] : [[14, 0.0066, 0.0125, 0], [16, 0.0104, 0.0110, 0.5], [12, 0.0128, 0.0046, 0.3]];
  // lie on the neck and the back, then ease the line so that it does not kink round them
  const drape = (fall, from, clear) => {
    for (let pass = 0; pass < 7; pass++) {
      for (const p of fall) { const z = behind(p[0], p[1]); if (z < Infinity) p[2] = min(p[2], z - clear); }
      if (pass < 6) for (let k = 0; k < fall.length - 1; k++) fall[k][2] = ((k ? fall[k - 1] : from)[2] + 2 * fall[k][2] + fall[k + 1][2]) / 4;
    }
  };
  for (const [N, lift, w, shift] of layers) for (const sg of [-1, 1]) for (let i = 0; i < N; i++) {
    const u = _hsat((i + shift * 0.9) / (N - 0.4) + (R() - 0.5) * 0.02), k0 = pow(u, 0.86), way = FRONT.map((f, k) => { const d = unit(lerp(dir(f[0], f[1]), dir(BACK[k][0], BACK[k][1]), k0)); return [d[0] * sg + (k ? 0 : PARTING * (1 - k0)), d[1], d[2]]; });
    const nS = q.low ? 7 : 12, nF = q.low ? 8 : 15, path = [], up = [], rnd = R(), J = (R() - 0.5) * 0.0024;
    smoothLine(way, nS).forEach((d, k) => { const t = k / nS, c = unit(d); path.push(L.on(c, (lift + 0.0045 * sin(PI * min(1, t * 1.2)) * (1 - 0.4 * (1 - k0)) + J * _sstep(0.05, 0.35, t)) * _sstep(-0.16, 0.20, t) + 0.0010)); up.push(c); });
    const p1 = path[nS], tan = unit(sub(p1, path[nS - 1])), end = -0.335 + 0.045 * pow(1 - k0, 1.5) + 0.030 * (rnd - 0.5) - 0.012 * (w < 0.006 ? 1 : 0), fall = [];
    for (let k = 1; k <= nF; k++) { const t = k / nF; fall.push([p1[0] * (1 + 0.10 * t) + tan[0] * 0.012 * min(1, t * 3) + 0.004 * sin(t * 5 + i * 1.7 + sg) * t, mix(p1[1], end, t), p1[2] + min(0, tan[2]) * 0.030 * min(1, t * 2) * (1 - 0.6 * t) - 0.006 * t]); }
    drape(fall, p1, lift * 0.62 + 0.0055 + 0.0015 * sin(i * 2.3));
    for (const p of fall) { path.push(p); up.push(unit([p[0] * 0.8, 0.10, -0.09])); }
    // where it leaves the skull it bends, it does not break
    for (let pass = 0; pass < 6; pass++) for (let k = nS - 4; k <= nS + 3; k++) { const a = path[k - 1], b = path[k + 1], p = path[k]; for (let c = 0; c < 3; c++) p[c] = (a[c] + 2 * p[c] + b[c]) / 4; const s = L.skull.sdf(p[0], p[1], p[2]); if (s < lift * 0.7) { const g = 1 + (lift * 0.7 - s) / hypot(p[0], p[1], p[2]); p[0] *= g; p[1] *= g; p[2] *= g; } }
    // (from the skull's own "out" to the back's, without a twist)
    for (let k = 1; k < 5; k++) up[nS + k] = unit(lerp(up[nS], up[nS + 5], k / 5));
    L.strip(path, up, { w: w * mix(0.85, 1.15, R()), h: w < 0.006 ? 0.0016 : 0.0028, tone: mix(0.84, 1.10, R()), tip: 0.45, root: 0.95, dark: 0.90, soft: 0.55, edge: 0.70, calm: 0.5, fray: 0.86, across: q.low ? TENT : FLAT });
  }
  // the dark sheet behind the locks, so that no light comes through
  const base = L.count, NU = q.low ? 12 : 20, NV = q.low ? 8 : 14;
  for (let i = 0; i <= NU; i++) {
    const top = L.on(dir(mix(2.02, TAU - 2.02, i / NU), 1.45), 0.004), cu = abs(2 * i / NU - 1), end = -0.262 + 0.045 * cu * cu, col = [];
    for (let k = 0; k <= NV; k++) { const t = k / NV; col.push([top[0] * (1 + 0.04 * t), mix(top[1], end, t), top[2] + 0.001 * t]); }
    drape(col.slice(1), col[0], 0.0045);
    for (let k = 0; k <= NV; k++) L.put(col[k], unit([col[k][0], 0, -0.08]), i / NU * 9, k / NV * 5, 0.40, [0, -1, 0]);
  }
  for (let i = 0; i < NU; i++) for (let k = 0; k < NV; k++) { const a = base + i * (NV + 1) + k, b = a + NV + 1; L.idx.push(a, a + 1, b, b, a + 1, b + 1, a, b, a + 1, b, b + 1, a + 1); }
}
// Which bone carries which part of what hangs from a head (long hair, a scarf):
// the head on the skull, the chest on the back.
function hangWeights(g, bones) {
  const P = g.attributes.position, n = P.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const fall = max(0, -0.006 - P.getY(i)), h = 1 - _sstep(0.0, 0.090, fall), c = _sstep(0.045, 0.165, fall), k = max(0, 1 - h - c), s = h + c + k;
    si.set([bones.head, bones.neck, bones.chest, 0], i * 4); sw.set([h / s, k / s, c / s, 0], i * 4);
  }
  g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
}

// Hair too fine for locks: the scalp, and how long it stands at each point.
function scalp(skull, q, length) {
  const nu = q.low ? 40 : 76, nv = q.low ? 16 : 30, row = nu + 1, pos = [], nor = [], len = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const th = i / nu * TAU - PI, end = hairReach(th), ph = end * j / nv + 1e-3, d = dir(th, ph), r = skull.radius(th, ph) + (q.low ? 0.0016 : 0.0005);   // (clear of the facets of the head itself)
    pos.push(d[0] * r, d[1] * r, d[2] * r); nor.push(...unit([d[0], d[1] * 0.9, d[2]])); len.push(length(th, ph, end - ph) * q.press(th, ph));
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * row + i, b = a + 1, c = a + row; idx.push(a, c, b, b, c, c + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("aLen", new THREE.Float32BufferAttribute(len, 1)); g.setIndex(idx);
  return g;
}

// ---- what a head asks for ----
// Returns whichever the style has: `cap`, which rides the head; `tail` or `knot`
// with its `band`, hung from the point `tie`; `fall`, skinned to the body (long
// hair); `fur`, a scalp to be drawn in layers.
const _made = new Map();
const TIE = { pony: [0, 0.030, -0.092], ponyHat: [0, -0.024, -0.093], bun: [0, 0.052, -0.088], bunHat: [0, -0.034, -0.088] };
function buildHair({ style, hat, scarf, skull, build, low, behind, bones, top }) {
  if (style === "bald") return {};
  if (scarf) { hat = null; if (style !== "buzz") style = "tucked"; }
  const key = [style, hat || "", build, low ? "lo" : "hi", style === "long" ? top : ""].join("|");
  if (_made.has(key)) return _made.get(key);
  const q = { low, hat, press: style === "tucked" ? () => 0.62 : hat ? (th, ph) => mix(0.34, 1, _sstep(hatRim(hat, th) - 0.03, hatRim(hat, th) + 0.28, ph)) : () => 1 }, L = new Locks(skull, q), out = {};
  if (style === "buzz") out.fur = { layers: low ? 1 : 3, deep: 0.0030, cell: 1500, from: 0.25, thin: 0.30, geo: scalp(skull, q, (th, ph, in_) => _sstep(-0.02, 0.16, in_)) };
  else if (style === "afro") {
    // rounder than the skull: longest over the back of the head, shorter to the ears, none at the hairline
    out.fur = { layers: low ? 3 : 6, deep: 0.046, cell: 330, from: 0.72, cloud: true, geo: scalp(skull, q, (th, ph, in_) => (0.86 + 0.14 * _sstep(1.2, 0.2, ph)) * pow(_hsat(in_ / 0.55), 0.55) * (1 - 0.20 * _sstep(1.2, 0.3, abs(th)) * _sstep(0.3, 0.8, ph)) * (1 + 0.05 * sin(th * 7.3 + ph * 2.1) * sin(ph * 5.1 - th * 1.3))) };
  } else if (style === "long") { long(L, q, behind); out.fall = L.geometry(); hangWeights(out.fall, bones); }
  else if (style === "curly") { curls(L, q); out.cap = L.geometry(); }
  else if (style === "tucked") { drawnBack(L, q, TIE.bunHat); out.cap = L.geometry(); }
  else if (style === "pony" || style === "bun") {
    const tie = TIE[style + (hat ? "Hat" : "")]; drawnBack(L, q, tie); out.cap = L.geometry();
    out.tie = L.on(tie, style === "pony" ? 0.010 : 0.004); const K = new Locks(skull, q); (style === "pony" ? tail : knot)(K, q); out[style === "pony" ? "tail" : "knot"] = K.geometry();
    if (style === "pony") out.band = new THREE.TorusGeometry(0.0105, 0.0038, 7, 16).rotateX(PI / 2 - 0.9).translate(0, 0, -0.003);
  } else { short(L, q); out.cap = L.geometry(); }
  for (const g of [out.cap, out.fall, out.tail, out.knot, out.band, out.fur && out.fur.geo]) shareGeometry(g);
  _made.set(key, out);
  return out;
}

// ---- how it catches the light ----
// The strands on every lock: soft streaks that run its length.
let _strands = null;
function strandTexture() {
  if (_strands || typeof document === "undefined") return _strands;
  const W = 128, H = 256, c = document.createElement("canvas"), g = (c.width = W, c.height = H, c.getContext("2d")), R = rng(4);
  g.fillStyle = "rgb(205,205,205)"; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 620; i++) {
    const x0 = R() * W, v = (118 + R() * 137) | 0, amp = R() * 2.2, ph = R() * TAU;
    g.strokeStyle = `rgba(${v},${v},${v},${(0.25 + R() * 0.5).toFixed(2)})`; g.lineWidth = 0.6 + R() * 1.5;
    for (const off of [-W, 0, W]) { g.beginPath(); for (let y = 0; y <= H; y += 16) { const x = x0 + off + sin(y / H * TAU + ph) * amp; if (y) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); }
  }
  _strands = new THREE.CanvasTexture(c); _strands.wrapS = _strands.wrapT = THREE.RepeatWrapping; _strands.anisotropy = 4;
  return _strands;
}
// The colour of a lock is less pure than the swatch it is picked from: in the sun
// a red that keeps no green in it turns to paint.
function hairTone(color) { const c = new THREE.Color(color); c.g = max(c.g, c.r * 0.27); c.b = max(c.b, c.r * 0.115, c.g * 0.36); return c; }
// A hair is a thin glossy cylinder: it shines in a band across the strands,
// once in the light's own colour and once, broader and lower, in its own.
function hairMaterial(color, low) {
  const c = hairTone(color), m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.66, metalness: 0, envMapIntensity: 0.40, vertexColors: true, map: strandTexture() });
  const own = { value: c.clone().lerp(new THREE.Color(1, 0.86, 0.70), 0.10).multiplyScalar(0.55) };
  m.onBeforeCompile = function (shader) {
    shader.uniforms.uHairOwn = own;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aRun;\nvarying vec3 vRun;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
vec3 hrV = aRun;
#ifdef USE_SKINNING
  hrV = (skinMatrix * vec4(hrV, 0.0)).xyz;
#endif
vRun = normalMatrix * hrV;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
varying vec3 vRun; uniform vec3 uHairOwn; vec3 hrT; float hrS;
float hrBand(vec3 T, vec3 H, float e) { float d = dot(T, H); return smoothstep(-1.0, 0.0, d) * pow(max(0.0, 1.0 - d * d), e * 0.5); }`)
      // a lock frays into single hairs at its tip and along its edges; seen from
      // so far off, or so nearly edge-on, that those hairs are finer than a pixel
      // (hrW), it is whole and ends in a point, or its outline turns to loose dots
      .replace("#include <map_fragment>", `#include <map_fragment>
hrS = (sampledDiffuseColor.g - 0.70) * 0.9;
vec2 hrUv = vMapUv * vec2(0.26, 0.10); float hrW = clamp(length(fwidth(hrUv) * vec2(128.0, 256.0)) * 0.45 - 0.55, 0.0, 1.0);
if (clamp((texture2D(map, hrUv).g - 0.52) / 0.42, 0.02, 1.0) < mix(max(vColor.g * 0.97, smoothstep(0.62, 1.0, vColor.b) * 0.60), vColor.b > 1.9 * (1.0 - vColor.g) ? 1.1 : 0.0, hrW)) discard;`)
      .replace("#include <color_fragment>", "diffuseColor.rgb *= vColor.r;")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nhrT = normalize(vRun);")
      .replace("#include <lights_physical_pars_fragment>", THREE.ShaderChunk.lights_physical_pars_fragment
        .replace("reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );", `
vec3 hrH = normalize(directLight.direction + geometryViewDir), hrL = directLight.color * clamp((dot(geometryNormal, directLight.direction) + 0.30) / 1.30, 0.0, 1.0);
reflectedLight.directSpecular += hrL * min(1.0, vColor.r * vColor.r) * (0.040 * hrBand(normalize(hrT + geometryNormal * (hrS - 0.10)), hrH, 110.0) + uHairOwn * 0.34 * hrBand(normalize(hrT + geometryNormal * (hrS + 0.14)), hrH, 20.0));`)
        .replace("reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );", "reflectedLight.directDiffuse += hrL * BRDF_Lambert( material.diffuseColor );"));
  };
  m.customProgramCacheKey = () => "hair5";
  return m;
}
// One layer of short hair: the skin pushed out along itself, with gaps in it
// that grow toward the tips. `mask`: how long it stands at each point, in GLSL.
// `cloud`: the gaps differ from layer to layer, so that it is wool and not
// bristles; `solid`: no gaps, the dark inside; `lie`: below 1, the hairs lie
// downwards.
function furMaterial(color, low, { at, deep, cell, mask, lie = 1, cloud = false, solid = false }) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0, envMapIntensity: 0.30 }), u = { uAt: { value: at }, uDeep: { value: deep } };
  m.onBeforeCompile = function (shader) {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nattribute ${/aHair/.test(mask) ? "vec4 aHair" : "float aLen"};\nuniform float uAt, uDeep;\nvarying vec3 vFurP;\nvarying float vFurK;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvFurK = ${mask}; vFurP = position${cloud ? " + normal * uDeep * uAt * vFurK" : ""};`)
      .replace("#include <project_vertex>", "transformed += normalize(objectNormal) * uDeep * uAt * vFurK;\n#include <project_vertex>");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float uAt;\nvarying vec3 vFurP;\nvarying float vFurK;\n${_NOISE_GLSL}`)
      .replace("#include <map_fragment>", `#include <map_fragment>
vec3 fuQ = vFurP * vec3(1.0, ${lie.toFixed(2)}, 1.0) * ${cell.toFixed(1)}; float fuW = clamp(length(fwidth(fuQ)) * 0.55 - 0.35, 0.0, 1.0);
float fuN = cfNoise(fuQ) * 0.62 + cfNoise(fuQ * 2.7 + 3.0) * 0.38;
${solid ? "" : "if (fuN < mix(0.16 + 0.46 * uAt, uAt > 0.85 ? 0.9 : 0.0, fuW) + 1.05 * (1.0 - smoothstep(0.05, 0.40, vFurK))) discard;"}
diffuseColor.rgb *= mix(0.40, 1.12, uAt) * (0.62 + 0.76 * fuN);`);
  };
  m.customProgramCacheKey = () => ["fur6", mask, cell, lie, cloud, solid].join("|");
  return m;
}

export { buildHair, hangWeights, hairReach, hatRim, hatRoom, hairTone, hairMaterial, furMaterial };
