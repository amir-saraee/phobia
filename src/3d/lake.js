// The Still Lake: one mountain lake, five hours. Grey shingle, a rotting jetty
// with a ladder and a lantern post at its end, reeds, dark firs, mist on the
// far side, and black water. Water level is y = 0; the lake lies toward -z.
//
// The water is drawn in three honest pieces, all cheap enough for a phone:
//   1. everything that stands in it fogs ITSELF by the length of water between
//      it and the eye (wetPatch), so the shallows show their stones, a leg
//      fades as it goes down, and by a metre and a half there is nothing;
//   2. what stands above it is drawn a second time upside down, laid exactly
//      on the surface and weighted by the angle you see it at (the mirror);
//   3. the surface itself only adds the reflected sky, hills and lamps, worked
//      out in the shader. No render-to-texture anywhere.

import * as THREE from "three";
import { sceneQuality, texAniso } from "./renderer.js";

const sat = (v) => Math.max(0, Math.min(1, v));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const k = sat((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const seeded = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function hash2(x, y) { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y, wrap = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const w = wrap ? (a) => ((a % wrap) + wrap) % wrap : (a) => a;
  const a = hash2(w(xi), w(yi)), b = hash2(w(xi + 1), w(yi)), c = hash2(w(xi), w(yi + 1)), d = hash2(w(xi + 1), w(yi + 1));
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// ---------- the ground ----------
const JETTY = { x: 2.1, half: 0.66, deck: 0.52, z0: 2.9, end: -8.6 };
const LADDER = { x: 1.36, z0: -7.98, z1: -7.52 };
const POST = { x: 2.60, z: -8.36, hookX: 2.27, hookY: 2.12 };
// How far the shore bends: straight in front of you, closing round at the sides.
const shoreZ = (x) => { const a = Math.max(0, Math.abs(x) - 14); return -0.02 * a * a - 0.22 * Math.sin(x * 0.55 + 1.3) - 0.10 * Math.sin(x * 1.37 + 0.4); };
const depthAt = (d) => 0.16 * d + 0.012 * d * d;                  // d metres out from the waterline
const outAt = (depth) => (-0.16 + Math.sqrt(0.0256 + 0.048 * depth)) / 0.024;
function bed(x, z) {
  const a = Math.max(0, Math.abs(x) - 14), d = (shoreZ(x) - z) / Math.sqrt(1 + 0.0016 * a * a);
  const y = d > 0 ? -depthAt(d) : -0.135 * d + 0.0045 * d * d;
  return y + 0.014 * Math.sin(x * 2.3 + z * 1.7) * Math.sin(z * 2.9 - x * 0.7);
}
const BED_GLSL = `
float bedY(vec2 p) {
  float a = max(0., abs(p.x) - 14.);
  float d = (-.02*a*a - .22*sin(p.x*.55+1.3) - .10*sin(p.x*1.37+.4) - p.y) / sqrt(1. + .0016*a*a);
  return (d > 0. ? -(.16*d + .012*d*d) : -.135*d) + .014*sin(p.x*2.3+p.y*1.7)*sin(p.y*2.9-p.x*.7);
}`;

// ---------- the hours ----------
// sky: top / horizon; cl: how dark the bellies and how bright the thin places;
// glow: the last light (direction az/el, colour, strength); land: the firs and
// slopes; deep: what the water gives back from below; mist: colour, amount.
const HOURS = [
  { // overcast, late afternoon
    top: 0x5f6a72, hz: 0x9ba19f, cl: [0.42, 0.30], glow: [0xe8dfc8, 0.10, -20, 16], land: 0x2a322c, haze: 0.52, mist: [0x79827f, 0.46],
    deep: 0x0b1110, tree: 0x2b332c, hemi: [0xb9c4c8, 0x3b3a34, 2.5], key: [0xe6e6dc, 1.7, -34, 50], fog: 0.0062, exp: 1.12, stone: 1.0, reedTone: 0.78 },
  { // dusk: one pale slit left under the cloud
    top: 0x39424c, hz: 0x858682, cl: [0.55, 0.30], glow: [0xe0c49a, 0.42, -16, 3], land: 0x181e1d, haze: 0.46, mist: [0x5c5e5c, 0.48],
    deep: 0x060a0a, tree: 0x1a211e, hemi: [0x98a6b0, 0x2a2926, 2.1], key: [0xe2c8a2, 1.5, -24, 17], fog: 0.0072, exp: 1.0, stone: 0.92, reedTone: 0.85 },
  { // blue dusk
    top: 0x25303f, hz: 0x5d6c7c, cl: [0.55, 0.32], glow: [0x9aa9b8, 0.26, -14, 2], land: 0x10161b, haze: 0.44, mist: [0x3d4a57, 0.52],
    deep: 0x040708, tree: 0x111820, hemi: [0x7f96b2, 0x1f2224, 2.2], key: [0xa9bcd2, 1.0, -26, 34], fog: 0.0082, exp: 1.55, stone: 0.86, reedTone: 0.72 },
  { // last light
    top: 0x131b26, hz: 0x3d4b59, cl: [0.60, 0.34], glow: [0x7e8b96, 0.24, -10, 1], land: 0x0a0f13, haze: 0.40, mist: [0x283440, 0.50],
    deep: 0x030506, tree: 0x0a1016, hemi: [0x5e7590, 0x14171a, 2.3], key: [0x8fa6c0, 0.9, -24, 36], fog: 0.0088, exp: 2.3, stone: 0.80, reedTone: 0.62 },
  { // night, a low moon behind cloud
    top: 0x18212e, hz: 0x33404f, cl: [0.66, 0.60], glow: [0xb4c0cc, 0.62, 17, 11], land: 0x090d12, haze: 0.40, mist: [0x26313d, 0.52],
    deep: 0x030506, tree: 0x070b10, hemi: [0x5a7190, 0x10141a, 1.9], key: [0x9fb2c8, 1.0, 17, 20], fog: 0.0085, exp: 1.6, stone: 0.7, reedTone: 0.4 },
];
const dirOf = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };

// ---------- painted once per tier ----------
const pad = (w, h = w) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c.getContext("2d", { willReadFrequently: true }); };
function mottle(g, S, n, alpha, op, rnd, lo = 0, hi = 255, rgb = [1, 1, 1]) {
  const q = pad(n), im = q.createImageData(n, n), d = im.data;
  for (let i = 0; i < n * n; i++) { const v = lo + rnd() * (hi - lo); d[i * 4] = v * rgb[0]; d[i * 4 + 1] = v * rgb[1]; d[i * 4 + 2] = v * rgb[2]; d[i * 4 + 3] = 255; }
  q.putImageData(im, 0, 0);
  g.save(); g.globalCompositeOperation = op; g.globalAlpha = alpha; g.imageSmoothingEnabled = true; g.scale(S / n, S / n); g.fillStyle = g.createPattern(q.canvas, "repeat"); g.fillRect(0, 0, n, n); g.restore();
}
function reliefMap(h, S, k) {
  const src = h.getImageData(0, 0, S, S).data, out = pad(S), im = out.createImageData(S, S), d = im.data, m = S - 1;
  for (let y = 0; y < S; y++) {
    const r = y * S, up = ((y - 1) & m) * S, dn = ((y + 1) & m) * S;
    for (let x = 0; x < S; x++) {
      const nx = (src[(r + ((x - 1) & m)) * 4] - src[(r + ((x + 1) & m)) * 4]) * k, ny = (src[(dn + x) * 4] - src[(up + x) * 4]) * k;
      const l = 127.5 / Math.sqrt(nx * nx + ny * ny + 1), i = (r + x) * 4;
      d[i] = nx * l + 127.5; d[i + 1] = ny * l + 127.5; d[i + 2] = l + 127.5; d[i + 3] = 255;
    }
  }
  out.putImageData(im, 0, 0);
  return out.canvas;
}
const _baked = new Map();
function onceEach(name, bake) {
  const key = sceneQuality() + "|" + name;
  if (!_baked.has(key)) _baked.set(key, bake(sceneQuality() === "low"));
  const src = _baked.get(key), out = {};
  for (const k in src) {
    const s = src[k], t = s.data ? new THREE.DataTexture(s.data, s.w, s.h, THREE.RGBAFormat) : new THREE.CanvasTexture(s.canvas || s);
    if (k === "map") t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = texAniso();
    if (s.data) { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; }
    t.needsUpdate = true; out[k] = t;
  }
  return out;
}

// Beach shingle, 1.6 m to the sheet: grit, then small stones, then the flat
// grey ones that ride on top. Every stone sits in its own shadow.
const shingleMaps = () => onceEach("shingle", (low) => {
  const S = low ? 512 : 1024, rnd = seeded(77), a = pad(S), h = pad(S), px = S / 1.6;
  a.fillStyle = "#3a3834"; a.fillRect(0, 0, S, S); h.fillStyle = "#2c2c2c"; h.fillRect(0, 0, S, S);
  mottle(a, S, S / 4, 0.45, "overlay", rnd, 40, 215); mottle(h, S, S / 3, 0.30, "source-over", rnd, 10, 120);
  const dome = h.createRadialGradient(-0.12, -0.12, 0, 0, 0, 1);
  dome.addColorStop(0, "rgba(255,255,255,1)"); dome.addColorStop(0.55, "rgba(222,222,222,1)"); dome.addColorStop(0.86, "rgba(150,150,150,1)"); dome.addColorStop(1, "rgba(70,70,70,1)");
  const shade = a.createRadialGradient(-0.25, -0.3, 0, 0, 0, 1);
  shade.addColorStop(0, "rgba(255,255,250,.20)"); shade.addColorStop(0.5, "rgba(120,120,120,0)"); shade.addColorStop(0.82, "rgba(10,10,12,.22)"); shade.addColorStop(1, "rgba(6,6,8,.55)");
  const TONES = [[104, 106, 104], [86, 90, 92], [122, 120, 112], [70, 73, 76], [112, 101, 90], [92, 86, 78], [138, 137, 130], [60, 60, 60], [98, 104, 98]];
  const lay = (n, lo, hi, flat) => {
    for (let i = 0; i < n; i++) {
      const rx = (lo + (hi - lo) * Math.pow(rnd(), 1.7)) * px, ry = rx * (flat + rnd() * (0.96 - flat)), rot = rnd() * 6.283, cx = rnd() * S, cy = rnd() * S, T = TONES[Math.floor(rnd() * TONES.length)], v = 0.80 + rnd() * 0.38, vein = rnd() < 0.09, vq = rnd() * 0.8 - 0.4;
      for (const ox of [0, cx < rx * 1.3 ? S : cx > S - rx * 1.3 ? -S : null]) for (const oy of [0, cy < rx * 1.3 ? S : cy > S - rx * 1.3 ? -S : null]) {
        if (ox === null || oy === null) continue;
        for (const g of [a, h]) { g.save(); g.translate(cx + ox, cy + oy); g.rotate(rot); g.scale(rx, ry); }
        a.fillStyle = "rgba(9,9,10,.5)"; a.beginPath(); a.arc(0.10, 0.14, 1.13, 0, 6.283); a.fill();
        a.fillStyle = `rgb(${T[0] * v},${T[1] * v},${T[2] * v})`; a.beginPath(); a.arc(0, 0, 1, 0, 6.283); a.fill();
        if (vein) { a.strokeStyle = "rgba(196,194,184,.55)"; a.lineWidth = 0.07; a.beginPath(); a.moveTo(-0.9, vq); a.quadraticCurveTo(0, vq + 0.3, 0.9, vq - 0.1); a.stroke(); }
        a.fillStyle = shade; a.beginPath(); a.arc(0, 0, 1, 0, 6.283); a.fill();
        h.fillStyle = dome; h.beginPath(); h.arc(0, 0, 1, 0, 6.283); h.fill();
        a.restore(); h.restore();
      }
    }
  };
  lay(low ? 2600 : 4200, 0.006, 0.014, 0.6); lay(1300, 0.011, 0.026, 0.55); lay(340, 0.022, 0.046, 0.55); lay(46, 0.042, 0.072, 0.6);
  mottle(a, S, S / 2, 0.20, "overlay", rnd, 60, 200); mottle(a, S, 7, 0.16, "multiply", rnd, 120, 255);
  return { map: a, normalMap: reliefMap(h, S, low ? 0.030 : 0.020) };
});
// Timber that has stood out for forty winters: silver, split along the grain,
// green where it stays damp. 0.5 m across, 2 m along the grain (v).
const timberMaps = () => onceEach("timber", (low) => {
  const S = low ? 512 : 1024, u = S / 1024, rnd = seeded(19), a = pad(S), h = pad(S);
  a.fillStyle = "#87827a"; a.fillRect(0, 0, S, S); h.fillStyle = "#b4b4b4"; h.fillRect(0, 0, S, S);
  mottle(a, S, 9, 0.30, "overlay", rnd, 50, 205); mottle(a, S, 30, 0.14, "overlay", rnd, 40, 215);
  for (let k = 0; k < (low ? 420 : 760); k++) {
    const x0 = rnd() * S, dark = rnd() < 0.58, al = 0.08 + rnd() * 0.26, lw = (0.5 + rnd() * 2.2) * u, ph = rnd() * 6.28, am = (1 + rnd() * 5) * u, y0 = rnd() * S, len = (0.25 + rnd()) * S;
    for (const ox of [0, x0 > S - 12 * u ? -S : x0 < 12 * u ? S : null]) for (const oy of [0, -S]) {
      if (ox === null) continue;
      const line = (g) => { g.beginPath(); for (let q = 0; q <= 14; q++) g.lineTo(x0 + ox + Math.sin(q / 14 * 6.2832 * Math.round(len / S * 2) + ph) * am, y0 + oy + q / 14 * len); g.stroke(); };
      a.strokeStyle = dark ? `rgba(34,31,28,${al})` : `rgba(206,202,192,${al * 0.75})`; a.lineWidth = lw; line(a);
      if (dark) { h.strokeStyle = `rgba(40,40,40,${al * 1.5})`; h.lineWidth = lw; line(h); }
    }
  }
  for (let k = 0; k < 34; k++) {                                  // checks: the long splits
    const x = rnd() * S, y = rnd() * S, L = (0.05 + rnd() * 0.22) * S, w = (1.2 + rnd() * 3.4) * u, dx = (rnd() - 0.5) * 8 * u;
    for (const oy of [0, -S]) for (const [g, c] of [[a, "rgba(14,12,11,.85)"], [h, "rgba(0,0,0,.95)"]]) { g.fillStyle = c; g.beginPath(); g.moveTo(x, y + oy); g.quadraticCurveTo(x + w + dx, y + oy + L / 2, x, y + oy + L); g.quadraticCurveTo(x - w + dx, y + oy + L / 2, x, y + oy); g.fill(); }
  }
  for (let k = 0; k < 9; k++) {
    const x = rnd() * S, y = rnd() * S, q = (5 + rnd() * 9) * u, r = a.createRadialGradient(x, y, 0, x, y, q * 1.8);
    r.addColorStop(0, "rgba(24,19,15,.9)"); r.addColorStop(0.5, "rgba(58,50,42,.65)"); r.addColorStop(1, "rgba(70,62,54,0)"); a.fillStyle = r; a.beginPath(); a.ellipse(x, y, q, q * 1.9, 0, 0, 6.283); a.fill();
  }
  mottle(a, S, 5, 0.22, "multiply", rnd, 90, 255, [0.86, 1, 0.80]); mottle(a, S, S / 2, 0.16, "overlay", rnd, 50, 205); mottle(h, S, S / 2, 0.10, "overlay", rnd, 40, 215);
  return { map: a, normalMap: reliefMap(h, S, low ? 0.018 : 0.012) };
});
// Rust, rope, cork, lichen: a neutral grime that takes its colour from the thing.
const grimeMaps = () => onceEach("grime", () => {
  const S = 256, rnd = seeded(8), a = pad(S), h = pad(S);
  a.fillStyle = "#b4b0aa"; a.fillRect(0, 0, S, S); h.fillStyle = "#808080"; h.fillRect(0, 0, S, S);
  mottle(a, S, 6, 0.42, "multiply", rnd, 90, 255, [1, 0.92, 0.84]); mottle(a, S, 22, 0.42, "overlay", rnd, 20, 235, [1, 0.9, 0.8]); mottle(a, S, 100, 0.34, "overlay", rnd, 10, 245);
  mottle(h, S, 40, 0.5, "overlay", rnd, 30, 225); mottle(h, S, 110, 0.6, "overlay", rnd, 0, 255);
  return { map: a, normalMap: reliefMap(h, S, 0.016) };
});
// Boat paint, twice over the years: slate over cream over grey wood.
const paintMaps = () => onceEach("paint", (low) => {
  const S = 512, rnd = seeded(31), a = pad(S), h = pad(S);
  a.fillStyle = "#4b5a5b"; a.fillRect(0, 0, S, S); h.fillStyle = "#a0a0a0"; h.fillRect(0, 0, S, S);
  mottle(a, S, 8, 0.30, "overlay", rnd, 50, 205); mottle(a, S, 60, 0.18, "overlay", rnd, 30, 225);
  for (let i = 0; i < (low ? 110 : 220); i++) {
    const x = rnd() * S, y = rnd() * S, n = 5 + Math.floor(rnd() * 5), q = 2 + Math.pow(rnd(), 3) * 26, cream = rnd() < 0.35;
    const blob = (g, k) => { g.beginPath(); for (let j = 0; j < n; j++) { const t = j / n * 6.283, r = q * k * (0.6 + 0.6 * hash2(i * 13, j)); g.lineTo(x + Math.cos(t) * r * 1.9, y + Math.sin(t) * r * 0.8); } g.closePath(); g.fill(); };
    a.fillStyle = "rgba(20,24,24,.6)"; blob(a, 1.16); a.fillStyle = cream ? "#a49d88" : "#6f685e"; blob(a, 1); h.fillStyle = cream ? "#7c7c7c" : "#5a5a5a"; blob(h, 1);
  }
  mottle(a, S, 5, 0.34, "multiply", rnd, 110, 255, [0.92, 1, 0.92]); mottle(h, S, 150, 0.25, "overlay", rnd, 40, 215);
  return { map: a, normalMap: reliefMap(h, S, 0.014) };
});
// One fir, side on: drooping branches hung with needles, daylight between them.
const firMap = () => onceEach("fir", (low) => {
  const W = low ? 128 : 256, H = W * 2, rnd = seeded(5), g = pad(W, H), u = W / 256;
  g.lineCap = "round"; g.strokeStyle = "#1c1916"; g.lineWidth = 5 * u; g.beginPath(); g.moveTo(W / 2, H * 0.02); g.lineTo(W / 2, H); g.stroke();
  const tiers = 46;
  for (let i = 0; i < tiers; i++) {
    const t = (i + rnd() * 0.7) / tiers, y = H * (0.015 + 0.955 * t);
    for (const s of [-1, 1]) {
      if (rnd() < 0.10 && t > 0.15) continue;
      const L = W * (0.03 + 0.43 * Math.pow(t, 0.82)) * (0.62 + rnd() * 0.42), droop = L * (0.20 + rnd() * 0.30), v = 0.55 + rnd() * 0.75;
      const at = (q) => [W / 2 + s * L * q, y - L * 0.10 * Math.sin(q * 3.1) + droop * q * q];
      const n = Math.max(4, Math.round(L / (2.6 * u)));
      for (let k = 1; k <= n; k++) {
        const q = k / n, [x, yy] = at(q), hang = (3 + 15 * Math.sin(Math.min(1, q * 1.15) * 2.6)) * u * (0.6 + 0.7 * rnd()) * (0.5 + 0.7 * t);
        const c = v * (0.8 + rnd() * 0.5); g.strokeStyle = `rgb(${44 * c},${58 * c},${48 * c})`; g.lineWidth = (1.6 + rnd() * 1.8) * u;
        g.beginPath(); g.moveTo(x, yy - 1.5 * u); g.lineTo(x + s * hang * 0.35, yy + hang); g.stroke();
        if (rnd() < 0.5) { g.beginPath(); g.moveTo(x, yy); g.lineTo(x + s * hang * 0.7, yy - hang * 0.12); g.stroke(); }
      }
    }
  }
  // Bleed the needles' colour under the cut-out so mips don't ring it pale.
  const im = g.getImageData(0, 0, W, H), d = im.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 10) { d[i] = 26; d[i + 1] = 34; d[i + 2] = 28; d[i + 3] = 0; }
  const flip = new Uint8Array(d.length); for (let y = 0; y < H; y++) flip.set(d.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  return { map: { data: flip, w: W, h: H } };
});
// The far country, as masks: R how much air is in front of it, G its light and
// shade, A land or sky. Coloured in the shader, so one sheet serves every hour,
// the sky and its reflection. Azimuth across, 0 at -z; 0.6 rad up.
const PAN_EL = 0.6;
const countryMap = (mid) => onceEach("pan" + (mid ? 1 : 0), (low) => {
  const W = low ? 1024 : 2048, H = W / 4, g = pad(W, H), rnd = seeded(12);
  const Y = (e) => H * (1 - e / PAN_EL), wrapN = (x, n, s) => vnoise(ang[Math.max(0, Math.min(W, Math.round(x)))] * n + 0.001, s, n);
  const ridge = (f, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 2) g.lineTo(x, Y(f(x % W))); g.lineTo(W, H); g.closePath(); g.fill(); };
  const ang = new Float32Array(W + 1); for (let i = 0; i <= W; i++) { const u = Math.abs(i / W * 2 - 1); ang[i] = 0.5 + 0.5 * Math.sign(i / W - 0.5) * (1.9 - Math.sqrt(3.61 - 3.6 * u)) / 1.8; }   // the sheet gives its middle more room
  const front = (x) => 0.5 + 0.5 * Math.cos((ang[Math.max(0, Math.min(W, Math.round(x)))] - 0.5) * 6.2832);
  const m1 = (x) => 0.105 + 0.12 * wrapN(x, 7, 1) + 0.075 * wrapN(x, 23, 2) + 0.034 * (1 - Math.abs(2 * wrapN(x, 58, 3) - 1)) + 0.012 * wrapN(x, 170, 4) + 0.045 * front(x);
  // The far mountain: ribs and gullies running down from the crest, firs as
  // high as firs will grow, old snow lying where the sun never gets.
  {
    const w = W >> 1, h = H >> 1, im = g.createImageData(w, h), D = im.data, crest = new Float32Array(w); for (let x = 0; x < w; x++) crest[x] = m1(x * 2);
    for (let y = h >> 1; y < h; y++) for (let x = 0; x < w; x++) {
      const e = PAN_EL * (1 - y / h), dn = crest[x] - e, i = (y * w + x) * 4; if (dn < -0.004) continue;
      const X = ang[x * 2] * 1.7, warp = 1.5 * vnoise(X * 26, dn * 26, 1000), rib = (o) => 1 - Math.abs(2 * (0.68 * vnoise(X * 58 + warp + o + dn * 4, dn * 8 + 3, 1000) + 0.32 * vnoise(X * 150 + o * 2.4 - dn * 14, dn * 20 + 8, 1000)) - 1), a = rib(0), b = rib(0.16), fine = vnoise(X * 260, dn * 90 + 9, 260), line = 0.030 + 0.070 * vnoise(X * 33, 4, 1000) - 0.045 * a;
      const wood = smooth(-0.008, 0.012, dn - line - 0.02 * (fine - 0.5)); let G = 0.40 + 0.50 * (a - b) + 0.16 * (fine - 0.5); G += 0.26 * (1 - wood) * smooth(0.46, 0.30, a) * smooth(0.3, 0.6, fine);
      G = mix(G, 0.17 + 0.13 * (a - b) + 0.07 * vnoise(X * 420, dn * 150, 420), wood);   // (the air irons their relief nearly flat)
      D[i] = 226; D[i + 1] = 255 * sat(G); D[i + 3] = 255 * sat((dn + 0.002) * 300);
    }
    const t = pad(w, h); t.putImageData(im, 0, 0); g.drawImage(t.canvas, 0, 0, W, H);
  }
  const spikes = (f, h, step, col) => {
    ridge(f, col); g.fillStyle = col; g.beginPath();
    for (let x = -4; x < W + 4; x += step * (0.5 + rnd())) { const k = h * (0.45 + rnd() * 0.75) * H / PAN_EL, y = Y(f(((x % W) + W) % W)) + 2, w = k * 0.20; g.moveTo(x - w, y); g.lineTo(x - w * 0.35, y - k * 0.45); g.lineTo(x, y - k); g.lineTo(x + w * 0.35, y - k * 0.45); g.lineTo(x + w, y); }
    g.fill();
  };
  const s = W / 2048;
  const hill = (f, h, step, R, G) => { for (let k = 0; k < 7; k++) spikes((x) => f(x) * (1 - k * 0.12) - 0.006 * k * wrapN(x, 24, 20 + k), h * (1 + k * 0.10), step * (1 + k * 0.1), `rgb(${R - k * 5},${Math.round(G * (k % 2 ? 0.74 : 1.12))},0)`); };
  hill((x) => 0.085 + 0.075 * wrapN(x, 9, 5) + 0.02 * wrapN(x, 31, 6), 0.013, 3.2 * s, 158, 84);
  hill((x) => 0.050 + 0.050 * wrapN(x, 11, 8), 0.021, 4 * s, 108, 78);
  // The trees that stand on the water's edge, all the way round.
  const edge = (x) => mid ? 0.075 + 0.09 * (1 - front(x)) : front(x) > 0.42 ? 0.055 + 0.055 * (1 - front(x)) : 0.09 + 0.55 * (0.42 - front(x));
  spikes((x) => edge(x) * (0.75 + 0.4 * wrapN(x, 40, 9)), 0.040, 6 * s, "rgb(44,92,0)"); spikes((x) => edge(x) * 0.55, 0.035, 5 * s, "rgb(20,78,0)");
  return { pan: g };
});
// Two noises that wrap (cloud, and what drifts across it), and a sheet of
// crossing ripples stored as slopes, so distance irons them flat by itself.
const airMaps = () => onceEach("air", (low) => {
  const S = 256, d = new Uint8Array(S * S * 4), w = new Uint8Array(S * S * 4), rnd = seeded(3), waves = [];
  for (let i = 0; i < 15; i++) { const k = 3 + rnd() * 13, a = rnd() * 6.283, x = Math.round(Math.cos(a) * k), y = Math.round(Math.sin(a) * k); waves.push([x * 6.2832 / S, y * 6.2832 / S, rnd() * 6.283, 1 / Math.pow(Math.hypot(x, y) + 1, 0.55)]); }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, f = (n, s) => vnoise(x / S * n, y / S * n + s * n * 7, n);
    d[i] = 255 * (0.50 * f(4, 0) + 0.27 * f(9, 1) + 0.15 * f(19, 2) + 0.08 * f(41, 3)); d[i + 1] = 255 * (0.46 * f(6, 4) + 0.30 * f(14, 5) + 0.24 * f(37, 6)); d[i + 3] = 255;
    let sx = 0, sy = 0; for (const [kx, ky, p, A] of waves) { const c = Math.cos(kx * x + ky * y + p) * A, l = Math.hypot(kx, ky); sx += c * kx / l; sy += c * ky / l; }
    w[i] = 127.5 + Math.max(-1, Math.min(1, sx * 0.42)) * 127; w[i + 1] = 127.5 + Math.max(-1, Math.min(1, sy * 0.42)) * 127; w[i + 3] = 255;
  }
  return { noise: { data: d, w: S, h: S }, wave: { data: w, w: S, h: S } };
});

// ---------- shader words ----------
const WATER_WORDS = `
uniform float uLT, uUnder, uWL; uniform vec3 uAbs, uDeep;`;
// c as seen through whatever water lies between it and the eye. The way down
// to it costs light as well as the way back.
const FOG_WORDS = `${WATER_WORDS}
uniform vec4 uLampP[2]; uniform vec3 uLampC;
// What the water itself looks like that way, with your face in it.
vec3 murk(vec3 d) {
  vec3 c = uDeep * (1. + 2.6 * max(d.y, 0.));
  for (int i = 0; i < 2; i++) { if (uLampP[i].w <= 0.) continue; vec3 l = uLampP[i].xyz - cameraPosition; float r = length(l), g = max(dot(d, l / r), 0.); c += uLampC * uLampP[i].w * (pow(g, 3.) * .0030 + pow(g, 14.) * .008) / (.35 + r * r * .5); }
  return c;
}
vec3 throughWater(vec3 c, vec3 p) {
  float L = length(p - cameraPosition), dep = max(0., uWL - p.y), path = 0.;
  if (uUnder > .5) path = p.y < uWL ? L : L * (uWL - cameraPosition.y) / max(p.y - cameraPosition.y, 1e-3);
  else if (p.y < uWL) path = L * dep / max(cameraPosition.y - p.y, 1e-3);
  if (path <= 0.) return c;
  vec3 T = exp(-uAbs * (path + dep * .55));
  return c * T + (uUnder > .5 ? murk((p - cameraPosition) / L) : uDeep) * (1. - exp(-uAbs * path));
}`;
// Seen from above, anything under the surface looks a quarter shallower than
// it is, and sways with the surface. That is the kink in your own leg.
const BEND_WORDS = `{
  vec4 lw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    lw = instanceMatrix * lw;
  #endif
  lw = modelMatrix * lw; vLk = lw.xyz;
  if (uUnder < .5 && lw.y < uWL) {
    float dd = uWL - lw.y; lw.y = uWL - dd * .80;
    float w = min(dd, .6); lw.x += w * .045 * sin(lw.z * 5.1 + uLT * 1.3 + dd * 3.); lw.z += w * .035 * sin(lw.x * 4.3 - uLT * 1.1 + dd * 2.);
    mvPosition = viewMatrix * lw; gl_Position = projectionMatrix * mvPosition;
  }
}`;
const SKY_WORDS = `
uniform sampler2D uPan, uNoise; uniform vec3 uTop, uHz, uGlowC, uGlowD, uLand, uMist; uniform vec4 uSky; uniform float uDark;
// uSky: cloud dark, cloud bright, haze on the land, mist
vec3 lakeSky(vec3 d, float blur) {
  float e = max(d.y, 0.), g = max(dot(d, uGlowD), 0.);
  vec3 c = mix(uHz, uTop, pow(min(1., e * 1.3), .55));
  vec2 q = d.xz / (e + .20);
  float n = texture2D(uNoise, q * .052 + uLT * vec2(.0011, .0005)).r * .62 + texture2D(uNoise, q * .133 - uLT * vec2(.0013, .0002)).g * .38;
  float thin = smoothstep(.34, .70, n);
  c *= mix(1. - uSky.x, 1. + uSky.y, thin);
  c += uGlowC * (pow(g, 7.) * .30 + pow(g, 60.) * .55 + pow(g, 900.) * 1.6 * (1. - blur)) * (.35 + .90 * thin);
  float az = atan(d.x, -d.z) * .31830989; az = .5 + .5 * az * (1.9 - .9 * abs(az));
  vec4 L = texture2D(uPan, vec2(az, min(e / ${PAN_EL.toFixed(2)}, .995)));
  float cap = L.r * L.r * L.r * L.r * smoothstep(.13, .27, e + .20 * (texture2D(uNoise, vec2(az * 2.6 + uLT * .0009, e * 1.1 + .6)).r - .5));
  float drift = texture2D(uNoise, vec2(az * 5. + uLT * .0016, e * 2.2 + .3)).r;
  vec3 land = mix(uLand * (.30 + 1.5 * L.g), uHz * .92, L.r * uSky.z) * mix(1., .30 + 1.35 * L.g, L.r);
  land = mix(land, uMist, min(1., uSky.w * exp(-e * (11. + 16. * (1. - drift))) * 1.25));
  c = mix(c, land, L.a * (1. - .94 * cap));                      // the cloud sits down on the mountain
  return mix(c, uMist, min(1., (.72 + uSky.w) * exp(-e * 38.))) * uDark;
}`;
const SWELL_WORDS = `
uniform vec4 uSwell; uniform vec2 uSwellD;   // amplitude, crest position along uSwellD, idle amplitude, -
float swellAt(vec2 p, out vec2 slope) {
  float s = dot(p, uSwellD), q = s - uSwell.y, e = uSwell.x * exp(-q * q * .055), k = .92;
  float a = p.x * .31 + p.y * .52 - uLT * .62, b = p.x * -.47 + p.y * .29 - uLT * .81;
  slope = uSwellD * (-e * k * sin(q * k) - e * .11 * q * cos(q * k)) + uSwell.z * (vec2(.31, .52) * cos(a) + .7 * vec2(-.47, .29) * cos(b));
  return e * cos(q * k) + uSwell.z * (sin(a) + .7 * sin(b));
}`;

// ---------- water, wherever it is ----------
// What the lake and the swimming pool (pool.js) share: how the surface moves,
// and how everything in it is seen through it. U: the uniforms, see buildLake.
const rippleWords = (RINGS) => `uniform sampler2D uWave; uniform vec4 uRing[${RINGS}], uYou;
vec2 ripple(vec2 p, float ruf) {
  vec2 w1 = texture2D(uWave, p * .115 + uLT * vec2(.0052, .0083)).rg - .5, w2 = texture2D(uWave, vec2(p.y, -p.x) * .41 + uLT * vec2(-.013, .009)).rg - .5;
  vec2 s = w1 * (.020 + .040 * ruf) + w2 * (.012 + .052 * ruf);
  for (int i = 0; i < ${RINGS}; i++) {
    vec4 r = uRing[i]; if (r.w <= 0.) continue; vec2 d = p - r.xy; float l = length(d) + 1e-4, q = l - r.z * .46;
    s += d / l * r.w * sin(q * 34.) * exp(-(q + .22) * (q + .22) * 9.) * exp(-r.z * .42) * smoothstep(.02, .16, l) / (1. + l * .55);
  }
  { vec2 d = p - uYou.xy; float l = length(d) + 1e-4; s += d / l * uYou.z * sin(l * 38. - uLT * 7.5) * exp(-l * 2.6) * smoothstep(.05, .2, l); }
  return s;
}`;
// The bottom, seen through a surface that is never quite flat.
const WOBBLE = `float wdp = max(0., uWL - vLk.y); vec2 rip = vec2(0.);
if (wdp > 0. && uUnder < .5) rip = ripple(vLk.xz + (cameraPosition.xz - vLk.xz) * (wdp / max(cameraPosition.y - vLk.y, .02)), .7) * smoothstep(0., .05, wdp);
vec4 sampledDiffuseColor = texture2D(map, vMapUv + rip * (.10 + min(wdp, .8) * .5)); diffuseColor *= sampledDiffuseColor; diffuseColor.rgb *= 1. + clamp((rip.x + rip.y) * 5., -.45, .9);`;
// Teaches a material about the water between it and the eye.
const wetter = (U) => (m, opt = {}) => {
  if (m._lake || m.isShaderMaterial) return m; m._lake = true;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey, k = (opt.key || "") + (opt.sway ? "s" : "");
  m.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r);
    for (const n of ["uLT", "uUnder", "uWL", "uAbs", "uDeep", "uLampP", "uLampC", "uWave", "uRing", "uYou"]) sh.uniforms[n] = U[n];
    if (opt.uniforms) Object.assign(sh.uniforms, opt.uniforms);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>\nvarying vec3 vLk;${WATER_WORDS}\n${opt.vhead || ""}`).replace("#include <project_vertex>", `${opt.sway || ""}\n#include <project_vertex>\n${BEND_WORDS}`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vLk;${FOG_WORDS}\n${opt.fhead || ""}`).replace("#include <opaque_fragment>", `${opt.end || ""}\noutgoingLight = clamp(throughWater(outgoingLight, vLk), 0., 20.);\n#include <opaque_fragment>`);
    if (opt.up) sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
    if (opt.wobble) sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", WOBBLE);
    if (opt.color) sh.fragmentShader = sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n${opt.color}`);
    if (opt.rough) sh.fragmentShader = sh.fragmentShader.replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n${opt.rough}`);
  };
  m.customProgramCacheKey = function () { return (key ? key.call(this) : "") + "|lake" + k; };
  m.needsUpdate = true; return m;
};
// Everything the traveler is made of has to know about water too. Runs from
// the result's `interact` getter: after the engine has made the body, the
// hands and the lantern, and before it compiles a single shader.
const soak = (root, wet) => root.traverse((m) => { for (const k of [].concat(m.material || [])) if (k._privRig && !k.isShaderMaterial && !k.isMeshBasicMaterial) wet(k, { key: "you" }); });
// Rings, a lap at the edge, one long swell now and then. `rock`: how far the
// whole surface breathes when nothing is happening.
function waterLife(U, surf, rock) {
  let clock = 0, lap = 0, lapV = 0, lapAt = 0; const swell = { amp: 0, s: -999, on: false }, dirS = U.uSwellD.value; let nextRing = 0; const RINGS = U.uRing.value.length;
  const heightAt = (x, z) => { const q0 = x * dirS.x + z * dirS.y - U.uSwell.value.y, e = U.uSwell.value.x * Math.exp(-q0 * q0 * 0.055), t = U.uLT.value; return e * Math.cos(q0 * 0.92) + U.uSwell.value.z * (Math.sin(x * 0.31 + z * 0.52 - t * 0.62) + 0.7 * Math.sin(x * -0.47 + z * 0.29 - t * 0.81)) + surf.position.y; };
  return {
    heightAt,
    ring(x, z, amp = 1) { const r = U.uRing.value[nextRing]; nextRing = (nextRing + 1) % RINGS; r.set(x, z, 0, 0.30 * amp); },
    // One long swell, coming at you from the far side.
    swell(amp, x, z, lead = 13) { if (swell.on) return false; swell.on = true; swell.amp = amp; swell.s = x * dirS.x + z * dirS.y - lead; swell.at = x * dirS.x + z * dirS.y; return true; },
    get swelling() { return swell.on; }, swellGap() { return swell.on ? swell.at - swell.s : 99; },
    idle(a) { U.uSwell.value.z = a; },
    // A lap: the edge of the water climbs a hand's width, then goes back.
    lap(a) { lapAt = a; },
    you(x, z, stir, tall) { U.uYou.value.set(x, z, stir, 0); U.uYouT.value.set(tall, 0); },
    step(d) {
      clock += d; U.uLT.value = clock;
      for (const r of U.uRing.value) if (r.w > 0) { r.z += d; if (r.z > 9) r.w = 0; }
      lapV += ((lapAt - lap) * 1.6 - lapV * 1.9) * d; lap += lapV * d; if (lap > lapAt * 0.86) lapAt = 0;
      surf.position.y = lap + rock * Math.sin(clock * 0.55);
      if (swell.on) { swell.s += d * 1.9; const e = smooth(-13, -6, swell.s - swell.at) * (1 - smooth(4, 10, swell.s - swell.at)); U.uSwell.value.x = swell.amp * e; U.uSwell.value.y = swell.s; if (swell.s - swell.at > 10) { swell.on = false; U.uSwell.value.x = 0; U.uSwell.value.y = -999; } }
    },
  };
}

// ---------- geometry, by hand ----------
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3();
class Soup {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  get count() { return this.p.length / 3; }
  v(x, y, z, nx, ny, nz, u, w, r, g, b) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, w); this.c.push(r, g, b); return this.p.length / 3 - 1; }
  // A stock shape, set in place and painted.
  put(geo, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sc = 1, paint = null) {
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), typeof sc === "number" ? _s.setScalar(sc) : _s.set(...sc));
    const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, at = this.count, nm = new THREE.Matrix3().getNormalMatrix(_m); _c.set(hex); const base = _c.clone();
    for (let i = 0; i < P.count; i++) {
      _p.fromBufferAttribute(P, i); _c.copy(base); if (paint) paint(_p, _c);
      _n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); _p.applyMatrix4(_m);
      const k = 0.80 + 0.36 * vnoise(_p.x * 7 + 3, _p.z * 7 + _p.y * 9);
      this.v(_p.x, _p.y, _p.z, _n.x, _n.y, _n.z, U ? U.getX(i) : 0, U ? U.getY(i) : 0, _c.r * k, _c.g * k, _c.b * k);
    }
    const ix = geo.index; if (ix) for (let i = 0; i < ix.count; i++) this.i.push(at + ix.getX(i)); else for (let i = 0; i < P.count; i++) this.i.push(at + i);
    geo.dispose(); return this;
  }
  // Sawn timber from a to b: worn edges, a little wander, its own bit of grain.
  beam(a, b, w, h, o = {}) {
    const R = o.R || Math.random, seg = o.seg || 1, rough = o.rough ?? 0.004, d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); d.divideScalar(L);
    const ref = Math.abs(d.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), sx = new THREE.Vector3().crossVectors(ref, d).normalize(), sy = new THREE.Vector3().crossVectors(d, sx);
    if (o.roll) { const c = Math.cos(o.roll), s = Math.sin(o.roll), t = sx.clone(); sx.multiplyScalar(c).addScaledVector(sy, s); sy.multiplyScalar(c).addScaledVector(t, -s); }
    const c = Math.min(w, h) * (o.chamfer ?? 0.16), W = w / 2, H = h / 2, sec = [[-W + c, -H], [W - c, -H], [W, -H + c], [W, H - c], [W - c, H], [-W + c, H], [-W, H - c], [-W, -H + c]];
    _c.set(o.tint ?? 0xffffff); const col = _c.clone(), u0 = R(), v0 = R() * 3, tone = 1 + (R() - 0.5) * (o.vary ?? 0.24); let per = 0; const U = sec.map(([x, y], i) => { const [q, r] = sec[(i + 7) % 8]; if (i) per += Math.hypot(x - q, y - r); return per; });
    const st = this.count, rows = [];
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, ox = i && i < seg ? (R() - 0.5) * rough * 2 : 0, oy = (i && i < seg ? (R() - 0.5) * rough * 2 : 0) - (o.sag || 0) * 4 * t * (1 - t), pts = [];
      for (let j = 0; j <= 8; j++) {
        const [x, y] = sec[j % 8], X = x + ox, Y = y + oy, px = a[0] + d.x * L * t + sx.x * X + sy.x * Y, py = a[1] + d.y * L * t + sx.y * X + sy.y * Y, pz = a[2] + d.z * L * t + sx.z * X + sy.z * Y;
        const nx = Math.abs(x) >= W - 1e-5 ? Math.sign(x) : x / W * 0.25, ny = Math.abs(y) >= H - 1e-5 ? Math.sign(y) : y / H * 0.25, nl = Math.hypot(nx, ny);
        const k = tone * (0.80 + 0.34 * vnoise(px * 3.1 + v0, pz * 3.1 + py * 4));
        this.v(px, py, pz, (sx.x * nx + sy.x * ny) / nl, (sx.y * nx + sy.y * ny) / nl, (sx.z * nx + sy.z * ny) / nl, u0 + (j === 8 ? per + 2 * c : U[j]) / 0.5, v0 + L * t / 2, col.r * k, col.g * k, col.b * k); pts.push([px, py, pz]);
      }
      rows.push(pts);
    }
    for (let i = 0; i < seg; i++) for (let j = 0; j < 8; j++) { const p = st + i * 9 + j, q = p + 9; this.i.push(p, p + 1, q, p + 1, q + 1, q); }
    for (const [r, s] of [[rows[0], -1], [rows[seg], 1]]) { const e0 = this.count, k = tone * 0.62; for (let j = 0; j < 8; j++) this.v(...r[j], d.x * s, d.y * s, d.z * s, u0 + sec[j][0], v0 + sec[j][1] * 0.3, col.r * k, col.g * k, col.b * k); for (let j = 1; j < 7; j++) s > 0 ? this.i.push(e0, e0 + j, e0 + j + 1) : this.i.push(e0, e0 + j + 1, e0 + j); }
    return this;
  }
  // A round thing along a line of points: rope, pipe, branch, hull rail.
  tube(pts, rad, sides, o = {}) {
    const n = pts.length, P = pts.map((p) => new THREE.Vector3(...p)), st = this.count, t = new THREE.Vector3(), nr = new THREE.Vector3(), bn = new THREE.Vector3(), prev = new THREE.Vector3(); _c.set(o.tint ?? 0xffffff); const col = _c.clone(), v0 = o.v0 ?? Math.random() * 3; let along = 0;
    for (let i = 0; i < n; i++) {
      t.subVectors(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)]).normalize(); if (i) along += P[i].distanceTo(P[i - 1]);
      if (!i) { nr.set(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0); } nr.addScaledVector(t, -nr.dot(t)).normalize(); bn.crossVectors(t, nr); prev.copy(t);
      const r = typeof rad === "function" ? rad(i / (n - 1)) : rad;
      for (let j = 0; j <= sides; j++) {
        const a = j / sides * 6.2832, c = Math.cos(a), s = Math.sin(a), k = 1 + (o.lump || 0) * (vnoise((j % sides) * 1.7 + v0 * 9, along * 6) - 0.5) * 2, nx = nr.x * c + bn.x * s, ny = nr.y * c + bn.y * s, nz = nr.z * c + bn.z * s, x = P[i].x + nx * r * k, y = P[i].y + ny * r * k, z = P[i].z + nz * r * k;
        const tone = 0.76 + 0.44 * vnoise(x * 5 + v0, z * 5 + y * 5); _c.copy(col).multiplyScalar(tone); if (o.paint) o.paint(x, y, z, _c, ny);
        this.v(x, y, z, nx, ny, nz, j / sides * Math.max(1, Math.round(r * 12.5)) , v0 + along / (o.vlen || 2), _c.r, _c.g, _c.b);
      }
    }
    const w = sides + 1; for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const p = st + i * w + j, q = p + w; this.i.push(p, q, p + 1, p + 1, q, q + 1); }
    if (o.cap !== false) for (const [i, s] of [[0, -1], [n - 1, 1]]) { t.subVectors(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)]).normalize().multiplyScalar(s); const e0 = this.count; for (let j = 0; j < sides; j++) { const k = (st + i * w + j) * 3; this.v(this.p[k], this.p[k + 1], this.p[k + 2], t.x, t.y, t.z, 0.1 + 0.05 * Math.cos(j), 0.1 + 0.05 * Math.sin(j), this.c[k] * 0.7, this.c[k + 1] * 0.7, this.c[k + 2] * 0.7); } for (let j = 1; j < sides - 1; j++) s > 0 ? this.i.push(e0, e0 + j + 1, e0 + j) : this.i.push(e0, e0 + j, e0 + j + 1); }
    return this;
  }
  build(xf) {
    const g = new THREE.BufferGeometry(), P = this.p, N = this.n, I = this.i;
    for (let i = 0; i < I.length; i += 3) {                          // every face looks the way its normals do
      const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      if ((uy * vz - uz * vy) * (N[a] + N[b] + N[c]) + (uz * vx - ux * vz) * (N[a + 1] + N[b + 1] + N[c + 1]) + (ux * vy - uy * vx) * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
    }
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    if (xf) g.applyMatrix4(xf); return g;
  }
}
const bow = (a, b, sag, n, side = 0) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, k = 4 * t * (1 - t); o.push([mix(a[0], b[0], t) + side * k, mix(a[1], b[1], t) - sag * k, mix(a[2], b[2], t)]); } return o; };

const OLD = 0xb9b4aa, OLD_DARK = 0x7d776d, OLD_GREEN = 0x8a9078, IRON = 0x6a4a38, IRON_DARK = 0x3b322c, ROPE = 0x8d8268;

// Planks on bearers on posts. Nobody has looked after it for a while: two
// boards have gone, some have lifted, the posts lean where the ice has pushed.
function buildJetty(wood, grime, low) {
  const R = seeded(23), J = JETTY, Y = J.deck, slime = (x, y, z, c) => { const k = 1 - smooth(0.02, 0.22 + 0.08 * vnoise(x * 9, z * 9), y); c.multiplyScalar(1 - 0.55 * k); c.g *= 1 + 0.10 * k; };
  for (const s of [-1, 1]) wood.beam([J.x + s * 0.46, Y - 0.105, 2.75], [J.x + s * 0.46, Y - 0.105, J.end + 0.03], 0.085, 0.14, { R, seg: 9, rough: 0.010, tint: OLD_DARK });
  for (const z of [1.15, -1.1, -3.4, -5.7, -8.2]) {
    wood.beam([J.x - 0.72, Y - 0.24, z], [J.x + 0.72, Y - 0.235, z + 0.02], 0.11, 0.13, { R, seg: 3, tint: OLD_DARK });
    for (const s of [-1, 1]) {
      const last = z < -8, x = J.x + s * 0.75, top = last ? Y + (s < 0 ? 0.30 : -0.05) : Y + [-0.06, 0.16, -0.05, 0.22][Math.floor(R() * 4)], lx = (R() - 0.5) * 0.16, lz = (R() - 0.5) * 0.12, b = bed(x, z);
      wood.tube([[x + lx, b - 0.3, z + lz], [x + lx * 0.7, b * 0.6, z + lz * 0.7], [x + lx * 0.4, Math.min(-0.05, b * 0.3), z + lz * 0.4], [x + lx * 0.3, 0.02, z + lz * 0.3], [x + lx * 0.15, 0.20, z + lz * 0.15], [x, top - 0.02, z], [x, top, z]], (t) => t > 0.99 ? 0.066 : 0.082 - 0.006 * t, low ? 8 : 12, { tint: OLD, lump: 0.10, paint: slime });
    }
  }
  for (const [z0, z1, s] of [[-1.1, -3.4, 1], [-5.7, -3.4, -1], [-5.7, -8.2, 1]]) wood.beam([J.x + s * 0.80, Y - 0.20, z0], [J.x + s * 0.80, -0.35, z1], 0.035, 0.095, { R, seg: 3, tint: OLD_DARK, rough: 0.008 });
  // The boards.
  let i = 0;
  for (let z = J.z0 - 0.1; z > J.end + 0.05; z -= 0.166 + R() * 0.006, i++) {
    const w = 0.146 + R() * 0.010, out = () => J.half + (R() - 0.5) * 0.07, tint = [OLD, 0xa8a297, 0xc4c0b4, OLD_GREEN, 0x9a9388][Math.floor(R() * 5)], lift = R() < 0.12 ? 0.012 + R() * 0.012 : 0;
    if (i === 26 || i === 47) continue;                           // gone: black water where they were
    const x0 = J.x - out(), x1 = i === 33 ? J.x + 0.22 : J.x + out(), yaw = (R() - 0.5) * 0.030;
    wood.beam([x0, Y - 0.018 + (R() - 0.5) * 0.006 + lift, z + yaw], [x1, Y - 0.018 + (R() - 0.5) * 0.006, z - yaw], w, 0.036, { R, seg: low ? 2 : 4, rough: 0.0035, tint, vary: 0.42, chamfer: 0.14, roll: (R() - 0.5) * 0.03 });
    if (i % (low ? 2 : 1) === 0) for (const s of [-1, 1]) for (const q of [-0.035, 0.035]) grime.put(new THREE.CylinderGeometry(0.0055, 0.0055, 0.003, 5), 0x2a211b, J.x + s * 0.46 + (R() - 0.5) * 0.02, Y + 0.0015, z + q);
  }
  // The board that let go at one end, hanging into the water.
  wood.beam([J.x + 0.60, Y - 0.10, -3.05], [J.x + 0.98, -0.34, -2.75], 0.145, 0.034, { R, seg: 3, tint: OLD_GREEN, rough: 0.005 });
  // The end: a fender board, and a post that carries the lantern.
  wood.beam([J.x - 0.70, Y - 0.10, J.end - 0.005], [J.x + 0.70, Y - 0.10, J.end - 0.005], 0.04, 0.17, { R, seg: 4, tint: OLD_DARK, rough: 0.005 });
  wood.beam([POST.x + 0.02, -0.3, POST.z], [POST.x, POST.hookY + 0.24, POST.z], 0.098, 0.098, { R, seg: 6, rough: 0.006, tint: 0x9c958a });
  wood.beam([POST.x + 0.03, POST.hookY + 0.12, POST.z], [POST.hookX - 0.05, POST.hookY + 0.12, POST.z], 0.06, 0.06, { R, seg: 2, tint: 0x8f887c });
  wood.beam([POST.x - 0.03, POST.hookY - 0.16, POST.z], [POST.hookX + 0.10, POST.hookY + 0.09, POST.z], 0.04, 0.045, { R, tint: OLD_DARK });
  grime.tube([[POST.hookX, POST.hookY + 0.10, POST.z], [POST.hookX, POST.hookY + 0.03, POST.z], [POST.hookX - 0.022, POST.hookY + 0.004, POST.z], [POST.hookX, POST.hookY - 0.012, POST.z], [POST.hookX + 0.020, POST.hookY + 0.004, POST.z]], 0.0055, 5, { tint: IRON_DARK });
  // A cork ring on the post, its paint nearly gone. It is there to be used.
  { const T = new THREE.TorusGeometry(0.265, 0.052, low ? 7 : 10, low ? 24 : 36); T.scale(1, 1, 0.72); grime.put(T, 0xb6ae9c, POST.x - 0.075, JETTY.deck + 0.86, POST.z + 0.01, 0, Math.PI / 2 + 0.04, 0.12, 1, (p, c) => { const a = Math.atan2(p.y, p.x) + 0.785, k = Math.abs(((a / 1.5708) % 1 + 1) % 1 - 0.5); if (k < 0.15) c.set(0x8a3a28); }); }
  grime.tube(bow([POST.x - 0.05, JETTY.deck + 1.21, POST.z], [POST.x - 0.075, JETTY.deck + 1.12, POST.z + 0.02], 0, 2), 0.010, 5, { tint: IRON_DARK });
  // Rope: a coil going green, one end over the side to a mooring nobody uses.
  { const c = []; for (let k = 0; k <= (low ? 44 : 84); k++) { const a = k / (low ? 12 : 22) * 6.2832, r = 0.17 - 0.012 * Math.sin(k * 0.7) - k * 0.0004; c.push([J.x + 0.40 + Math.cos(a) * r, Y + 0.012 + a / 6.2832 * 0.019, -6.55 + Math.sin(a) * r * 0.92]); } c.push([J.x + 0.60, Y + 0.03, -6.75], [J.x + 0.72, Y - 0.03, -6.9], [J.x + 0.78, 0.15, -6.95], [J.x + 0.86, -0.4, -7.0]); grime.tube(c, 0.0125, low ? 5 : 7, { tint: ROPE, vlen: 0.2 }); }
}

// Steel pipe, rusted through its paint, hooked over the side and going down
// further than you can see.
function buildLadder(grime, low) {
  const Y = JETTY.deck, X = LADDER.x, paint = (x, y, z, c) => { const k = 1 - smooth(0.0, 0.16, y); c.multiplyScalar(1 - 0.5 * k); c.g *= 1 + 0.25 * k; if (vnoise(x * 20 + z * 9, y * 14) > 0.62 && y > 0.05) c.setRGB(0.36, 0.38, 0.38); };
  for (const z of [LADDER.z0, LADDER.z1]) {
    const c = [[X, -2.05, z], [X, -1.3, z], [X, -0.6, z], [X, -0.1, z], [X, 0.3, z], [X, 0.75, z], [X, 1.10, z]];
    for (let k = 1; k <= 7; k++) { const a = k / 7 * Math.PI; c.push([X + 0.13 - 0.13 * Math.cos(a), 1.10 + 0.13 * Math.sin(a), z]); }
    c.push([X + 0.26, 0.85, z], [X + 0.26, Y - 0.01, z]);
    grime.tube(c, 0.0190, low ? 7 : 10, { tint: IRON, paint, vlen: 0.6 });
    grime.put(new THREE.CylinderGeometry(0.052, 0.055, 0.010, 10), IRON, X + 0.26, Y + 0.005, z);
  }
  for (let y = 0.30; y > -2.0; y -= 0.27) grime.tube([[X, y, LADDER.z0], [X, y - 0.004, (LADDER.z0 + LADDER.z1) / 2], [X, y, LADDER.z1]], 0.0145, low ? 6 : 8, { tint: IRON, paint, vlen: 0.6, cap: false });
}

// A rowing boat, 3.7 m, clinker built: six strakes a side, each lapping the
// one under it. Local: bow at +z, water at y = 0.
const BOAT = { L: 3.7,
  half: (t) => t < 0.45 ? mix(0.44, 0.62, Math.sin(t / 0.45 * Math.PI / 2)) : 0.62 * Math.pow(Math.max(0, Math.cos((t - 0.45) / 0.55 * Math.PI / 2)), 0.62) + 0.014,
  sheer: (t) => 0.34 + 0.55 * (t - 0.4) * (t - 0.4) * (t > 0.4 ? 1.25 : 0.6),
  keel: (t) => -0.15 + (t > 0.72 ? Math.pow((t - 0.72) / 0.28, 2) * 0.42 : 0) + (t < 0.15 ? Math.pow((0.15 - t) / 0.15, 2) * 0.05 : 0) };
// The grab line along the side: made fast at five eyes, sagging between them.
BOAT.line = (t) => { const u = (t - 0.18) / 0.155, sag = Math.abs(Math.sin(u * Math.PI)); return BOAT.at(t, 0.945 - 0.085 * sag, 0.016 + 0.012 * sag); };
BOAT.at = (t, v, off = 0) => {
  const h = BOAT.half(t), s = BOAT.sheer(t), k = BOAT.keel(t), f = (w) => [h * Math.pow(Math.sin(w * Math.PI / 2), 0.62), k + (s - k) * Math.pow(w, 1.75)];
  const [x, y] = f(v), [xa, ya] = f(Math.max(0.02, v - 0.03)), [xb, yb] = f(Math.min(1, v + 0.03)), l = Math.hypot(xb - xa, yb - ya) || 1;
  return [x + (yb - ya) / l * off, y - (xb - xa) / l * off, (t - 0.5) * BOAT.L, (yb - ya) / l, -(xb - xa) / l];
};
function buildBoat(paint, wood, grime, low) {
  const N = low ? 14 : 24, K = 6, R = seeded(61), T = []; for (let i = 0; i <= N; i++) T.push(1 - Math.pow(1 - i / N, 1.25));
  const cP = new THREE.Color(1, 1, 1), line = (y) => 1 - 0.55 * (1 - smooth(-0.02, 0.07, y));
  for (const s of [-1, 1]) {
    for (let k = 0; k < K; k++) {
      const v0 = k / K, v1 = Math.min(1, (k + 1) / K + 0.03), st = paint.count, tone = 0.9 + 0.2 * hash2(k, s + 5);
      for (let i = 0; i <= N; i++) for (const [v, off] of [[v0, k ? 0.002 : 0], [v0, k ? 0.013 : 0], [v1, 0.002]]) {
        const [x, y, z, nx, ny] = BOAT.at(T[i], v, off), lip = v === v0 && off < 0.01 && k, g = tone * line(y) * (lip ? 0.35 : 1);
        paint.v(s * x, y, z, s * (lip ? nx * 0.3 : nx), lip ? -1 : ny, lip ? 0 : (T[i] > 0.6 ? 0.5 * (T[i] - 0.6) : 0), T[i] * 3.1, v * 0.9 + k * 0.13, cP.r * g, cP.g * g, cP.b * g);
      }
      for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) { const p = st + i * 3 + j, q = p + 3; s < 0 ? paint.i.push(p, q, p + 1, p + 1, q, q + 1) : paint.i.push(p, p + 1, q, p + 1, q + 1, q); }
    }
    const st = wood.count, M = 6; _c.set(0x8f8674);               // the inside
    for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const [x, y, z, nx, ny] = BOAT.at(T[i], j / M, -0.018), g = mix(0.34, 0.95, smooth(-0.1, 0.35, y)); wood.v(s * Math.max(0, x), y, z, -s * nx, -ny, 0, j / M * 1.4, T[i] * 1.8, _c.r * g, _c.g * g, _c.b * g); }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const p = st + i * (M + 1) + j, q = p + M + 1; s < 0 ? wood.i.push(p, p + 1, q, p + 1, q + 1, q) : wood.i.push(p, q, p + 1, p + 1, q, q + 1); }
    const rail = []; for (let i = 0; i <= N; i++) { const [x, y, z] = BOAT.at(T[i], 1, 0.004); rail.push([s * x, y, z]); }
    wood.tube(rail, 0.026, low ? 6 : 8, { tint: 0xa79a80 });
    for (let t = 0.13; t < 0.9; t += 0.105) { const c = []; for (let j = 1; j <= 5; j++) { const [x, y, z] = BOAT.at(t, j / 5, -0.026); c.push([s * x, y, z]); } wood.tube(c, 0.0115, 4, { tint: 0x857b68, cap: false }); }
    const rope = []; for (let i = 0; i <= 40; i++) { const [x, y, z] = BOAT.line(0.18 + 0.62 * i / 40); rope.push([s * x, y, z]); }
    wood.tube(rope, 0.0105, low ? 5 : 7, { tint: 0xb9ab8a });
    for (let k = 0; k <= 4; k++) { const [x, y, z] = BOAT.line(0.18 + 0.155 * k); grime.tube([[s * (x - 0.03), y + 0.012, z], [s * (x + 0.008), y + 0.010, z], [s * (x + 0.010), y - 0.014, z]], 0.008, 5, { tint: IRON_DARK }); }
    grime.tube([[s * (BOAT.half(0.44) + 0.004), 0.36, -0.22], [s * (BOAT.half(0.44) + 0.004), 0.43, -0.22]], 0.012, 6, { tint: IRON_DARK });
    grime.tube([0, 1, 2, 3, 4, 5].map((k) => { const a = Math.PI * (1 + k / 5); return [s * BOAT.half(0.44) + Math.cos(a) * 0.036, 0.466 + Math.sin(a) * 0.036, -0.22]; }), 0.008, 5, { tint: IRON_DARK });
  }
  { // transom
    const st = paint.count, P = []; for (let j = 0; j <= 8; j++) P.push(BOAT.at(0, j / 8, 0.004)); const z = -BOAT.L / 2;
    for (const [dz, nz] of [[-0.004, -1], [0.026, 1]]) for (const [x, y] of P) for (const s of [-1, 1]) paint.v(s * x, y, z + dz, 0, 0, nz, 0.4 + s * x, y * 1.2, 0.8 * line(y), 0.8 * line(y), 0.8 * line(y));
    for (let q = 0; q < 2; q++) for (let j = 0; j < 8; j++) { const p = st + q * 18 + j * 2; q ? paint.i.push(p, p + 1, p + 2, p + 1, p + 3, p + 2) : paint.i.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
    wood.beam([-0.45, BOAT.sheer(0), z + 0.01], [0.45, BOAT.sheer(0), z + 0.01], 0.05, 0.035, { R, tint: 0xa79a80 });
  }
  for (const [t, w] of [[0.16, 0.30], [0.46, 0.22], [0.73, 0.22]]) { const h = BOAT.half(t) - 0.035, z = (t - 0.5) * BOAT.L; wood.beam([-h, 0.215, z], [h, 0.215, z], w, 0.028, { R, seg: 3, rough: 0.002, tint: 0x9d927e }); }
  for (let k = -2; k <= 2; k++) { const e = Math.abs(k) * 0.055; wood.beam([k * 0.155, 0.040, (0.10 + e * 0.5 - 0.5) * BOAT.L], [k * 0.155, 0.040, (0.86 - e * 1.6 - 0.5) * BOAT.L], 0.142, 0.018, { R, seg: 4, rough: 0.003, tint: 0x857c6c }); }
  for (const [x, y, z, a] of [[0.30, 0.252, -0.05, 0.05], [0.37, 0.252, 0.10, 0.015]]) {     // the oars, shipped
    const d = [Math.sin(a), 0.004, Math.cos(a)], P = (k) => [x + d[0] * k, y + d[1] * k, z + d[2] * k];
    wood.tube([P(-1.0), P(-0.86), P(-0.84), P(0.6), P(0.78)], (t) => t < 0.3 ? 0.017 : 0.021 - 0.005 * t, 7, { tint: 0xb0a48c }); wood.beam(P(0.74), P(1.26), 0.115, 0.013, { R, seg: 2, tint: 0xa89c86, chamfer: 0.4 });
  }
}

// A drowned fir, standing on the bottom off the end of the jetty: bone-pale,
// and it comes up nearly far enough to touch.
function buildDrowned(wood, x, z, top, R, low) {
  const b = bed(x, z), pale = (X, y, Z, c) => { c.lerp(_n2.setRGB(0.42, 0.46, 0.40), 0.35); };
  const lean = [0.55, -0.32]; const P = (t) => [x + lean[0] * t + Math.sin(t * 5) * 0.05, mix(b - 0.2, top, t), z + lean[1] * t]; const trunk = []; for (let i = 0; i <= 9; i++) trunk.push(P(i / 9));
  wood.tube(trunk, (t) => 0.095 - 0.072 * t, low ? 7 : 10, { tint: 0xc8c4b4, lump: 0.16, paint: pale });
  for (let i = 0; i < (low ? 15 : 24); i++) {
    const t = 0.30 + 0.66 * (i / 24 * (low ? 24 / 15 : 1)), a = i * 2.4, L = (1.15 - t * 0.85) * (0.7 + R() * 0.6), p = P(t), c = []; for (let k = 0; k <= 4; k++) { const q = k / 4; c.push([p[0] + Math.cos(a + q * 0.3) * L * q, p[1] + L * (0.10 * q + 0.42 * q * q), p[2] + Math.sin(a + q * 0.3) * L * q]); }
    wood.tube(c, (q) => 0.020 * (1.1 - q) * (1.2 - t * 0.6) + 0.003, 5, { tint: 0xcfccbe, lump: 0.2, paint: pale });
  }
}
const _n2 = new THREE.Color();
function buildDriftwood(wood, R, low) {
  const bleached = [0xc9c4b8, 0xb5afa2, 0xd2cec2];
  const log = (x, z, a, L, r, k) => {
    const pts = []; for (let i = 0; i <= 7; i++) { const q = i / 7 - 0.5, X = x + Math.cos(a) * L * q + Math.sin(q * 6 + k) * 0.05 * L, Z = z + Math.sin(a) * L * q + Math.cos(q * 5 + k) * 0.03 * L; pts.push([X, bed(X, Z) + r * (0.62 + 0.25 * Math.sin(q * 3 + k)), Z]); }
    wood.tube(pts, (t) => r * (1.1 - 0.55 * t) * (0.9 + 0.2 * Math.sin(t * 9 + k)), low ? 8 : 12, { tint: bleached[k % 3], lump: 0.20 });
    for (let j = 0; j < 4; j++) { const p = pts[2 + j], b = a + (j % 2 ? 1 : -1) * (0.7 + R() * 0.6), l = L * (0.10 + R() * 0.16), c = []; for (let i = 0; i <= 3; i++) { const q = i / 3; c.push([p[0] + Math.cos(b) * l * q, p[1] + l * (0.5 * q - 0.35 * q * q), p[2] + Math.sin(b) * l * q]); } wood.tube(c, (t) => r * 0.30 * (1 - 0.75 * t), 6, { tint: bleached[(k + j) % 3], lump: 0.2 }); }
  };
  log(-3.7, 1.15, 0.24, 2.9, 0.115, 1); log(-6.6, 0.55, -0.35, 2.2, 0.085, 2); log(5.0, 2.9, 0.5, 1.9, 0.075, 3); log(-2.5, 2.1, -0.5, 0.9, 0.030, 4); log(-0.2, 1.55, 0.15, 0.7, 0.020, 5); log(-9.8, 0.2, 0.1, 3.4, 0.15, 6);
}
// Bare, dead, leaning out over the water where the bank has gone from under it.
function buildSnag(wood, x, z, H, lean, R, low) {
  const y0 = bed(x, z), P = (t) => [x + lean[0] * t * t * H, y0 - 0.3 + H * t, z + lean[1] * t * t * H], T = []; for (let i = 0; i <= 10; i++) T.push(P(i / 10));
  wood.tube(T, (t) => 0.17 - 0.15 * t, low ? 7 : 10, { tint: 0x6f6a62, lump: 0.14 });
  for (let i = 0; i < (low ? 22 : 40); i++) {
    const t = 0.22 + 0.76 * i / (low ? 22 : 40), a = i * 2.399 + R(), L = (1.5 - 1.25 * t) * (0.5 + R() * 0.8), p = P(t), c = []; for (let k = 0; k <= 4; k++) { const q = k / 4; c.push([p[0] + Math.cos(a) * L * q, p[1] + L * (0.18 * q - 0.42 * q * q) + (R() - 0.5) * 0.05 * q, p[2] + Math.sin(a) * L * q]); }
    wood.tube(c, (q) => 0.026 * (1.05 - q) * (1.25 - t) + 0.003, 5, { tint: 0x5f5a54 });
  }
}

// ---------- the whole place ----------
// o: { rung, focus: [x, z] where the player is, boat: [x, z, ry] | null }
function buildLake(scene, o) {
  const q = sceneQuality(), low = q === "low", rung = o.rung, H = HOURS[rung], mid = rung === 4, group = new THREE.Group(), own = [], R = seeded(90 + rung);
  group.userData.noCollide = true; scene.add(group);
  const col = (h, k = 1) => new THREE.Color(h).multiplyScalar(k), v3 = (c) => new THREE.Vector3(c.r, c.g, c.b);
  const air = airMaps(), pan = countryMap(mid).pan; pan.wrapT = THREE.ClampToEdgeWrapping; pan.generateMipmaps = false; pan.minFilter = THREE.LinearFilter; own.push(air.noise, air.wave, pan);
  const mist = col(H.mist[0]), RINGS = low ? 5 : 8;
  const U = {
    uLT: { value: 0 }, uUnder: { value: 0 }, uWL: { value: 0 }, uAbs: { value: new THREE.Vector3(1.62, 1.50, 2.05) }, uDeep: { value: v3(col(H.deep, low ? 1 : 1.7)) },
    uPan: { value: pan }, uNoise: { value: air.noise }, uWave: { value: air.wave }, uTop: { value: v3(col(H.top)) }, uHz: { value: v3(col(H.hz)) }, uGlowC: { value: v3(col(H.glow[0], H.glow[1])) }, uGlowD: { value: dirOf(H.glow[2], H.glow[3]) },
    uLand: { value: v3(col(H.land)) }, uMist: { value: v3(mist) }, uSky: { value: new THREE.Vector4(H.cl[0], H.cl[1], H.haze, H.mist[1]) }, uDark: { value: 1 }, uF0: { value: low ? 0.038 : 0.075 }, uFogD: { value: H.fog },
    uSwell: { value: new THREE.Vector4(0, -999, 0, 0) }, uSwellD: { value: new THREE.Vector2(0.18, 0.984) },
    uRing: { value: Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, 0, 0)) }, uYou: { value: new THREE.Vector4(0, 0, 0, 0) }, uYouT: { value: new THREE.Vector2(0, 0) },
    uLampP: { value: [new THREE.Vector4(0, -99, 0, 0), new THREE.Vector4(0, -99, 0, 0)] }, uLampC: { value: new THREE.Vector3(1.0, 0.56, 0.20) },
  };
  scene.background = col(H.deep); scene.fog = new THREE.FogExp2(mist.getHex(), H.fog);

  const wet = wetter(U);
  const add = (g, m, name, cast = false, recv = true) => { const x = g.isObject3D ? g : new THREE.Mesh(g, m); x.name = "lake-" + name; x.userData.noCollide = x.userData.noPick = true; x.castShadow = cast; x.receiveShadow = recv; group.add(x); return x; };
  // Wet things catch the sky: no environment map, just the one cloud that matters.
  const SHEEN = `{ vec3 wV = normalize(vViewPosition), wM = normalize(mix(normal, normalize(vNormal), .72)); float wF = .02 + .34 * pow(clamp(1. - dot(wV, wM), 0., 1.), 4.); vec3 wN = inverseTransformDirection(wM, viewMatrix); outgoingLight += wetK * smoothstep(-.004, .012, vLk.y - uWL) * wF * uSheen * (.35 + .65 * max(wN.y, 0.)); }`;
  const sheen = { uSheen: { value: new THREE.Vector3().copy(U.uHz.value).multiplyScalar(0.8).addScaledVector(U.uTop.value, 0.4) } };
  const WET = `float wetK = (1. - smoothstep(.02, .10 + .05 * sin(vLk.x * 3.1 + vLk.z * 5.), vLk.y)); diffuseColor.rgb *= 1. - .52 * wetK;`;

  const RIPPLE = rippleWords(RINGS);

  // ---- light ----
  const hemi = new THREE.HemisphereLight(H.hemi[0], H.hemi[1], H.hemi[2]); group.add(hemi);
  const key = new THREE.DirectionalLight(H.key[0], H.key[1]), kd = dirOf(H.key[2], H.key[3]); key.position.copy(kd).multiplyScalar(14); group.add(key, key.target);
  if (rung < 3) { key.castShadow = true; key.shadow.mapSize.set(low ? 512 : 1024, low ? 512 : 1024); Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 2, far: 30 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03; }

  // ---- sky ----
  const sky = add(new THREE.SphereGeometry(20, 32, 20), new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: "varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }",
    fragmentShader: `varying vec3 vD; ${FOG_WORDS} ${SKY_WORDS}
void main() { vec3 d = normalize(vD); gl_FragColor = vec4(uUnder > .5 ? murk(d) : d.y < -.025 ? uDeep : lakeSky(d, 0.), 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }), "sky", false, false); sky.frustumCulled = false; sky.renderOrder = 9;

  // ---- the ground, above water and below ----
  {
    const n = low ? 72 : 128, nz = low ? 78 : 132, cx = mid ? 0 : o.focus[0], pos = [], uv = [], c = [], idx = [], g = new THREE.BufferGeometry(), K = new THREE.Color(), SILT = new THREE.Color(0x6d6b50), SOIL = new THREE.Color(0x2c2a20), DRY = new THREE.Color(0xffffff);
    const sx = (u) => cx + Math.sinh(u * 4.0) / Math.sinh(4.0) * 46, sz = (v) => v < 0.62 ? mix(-15.5, 4.2, v / 0.62) : 4.2 + Math.pow((v - 0.62) / 0.38, 2.0) * 34;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= n; i++) {
      const x = sx(i / n * 2 - 1), z = sz(j / nz), y = bed(x, z), far = smooth(5.5, 10, z + 1.5 * vnoise(x * 0.4, z * 0.4)), rise = far * (0.5 + 0.9 * vnoise(x * 0.3 + 5, z * 0.3)) * 0.8;
      pos.push(x, y + rise, z); uv.push(x / 1.6 + 0.06 * Math.sin(z * 0.8), z / 1.6);
      if (y > -0.4) pos[pos.length - 2] -= 4 * smooth(-9.5, -13, z);                       // the side shores run out into the mist
      const m = 0.74 + 0.5 * vnoise(x * 0.7 + 9, z * 0.7), wrack = Math.exp(-Math.pow((z - shoreZ(x) - 1.65 - 0.35 * Math.sin(x * 1.1)) / 0.22, 2)) * (0.4 + 0.6 * vnoise(x * 3, z * 3));
      K.copy(DRY).multiplyScalar(m * H.stone); K.lerp(SILT, 0.75 * smooth(0.10, 0.75, -y)); K.lerp(SOIL, Math.max(far * 0.92, wrack * 0.85)); c.push(K.r, K.g, K.b);
    }
    const w = n + 1; for (let j = 0; j < nz; j++) for (let i = 0; i < n; i++) { const p = j * w + i, r = p + w; idx.push(p, r, p + 1, p + 1, r, r + 1); }
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals();
    const T = shingleMaps(); own.push(T.map, T.normalMap);
    add(g, wet(new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.normalMap, normalScale: new THREE.Vector2(1, 1), vertexColors: true, roughness: 0.95 }), { key: "bed", uniforms: sheen, wobble: true, fhead: "uniform vec3 uSheen;" + RIPPLE, color: WET, end: SHEEN }), "bed");
  }
  // Loose stones, half sunk, thickest along the waterline you walk through.
  const grimeT = grimeMaps(); own.push(grimeT.map, grimeT.normalMap);
  {
    const g = new THREE.IcosahedronGeometry(1, low ? 1 : 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { _p.fromBufferAttribute(p, i); const k = 1 + 0.42 * (vnoise(_p.x * 1.3 + 4, _p.z * 1.3 + _p.y * 1.9) - 0.5); p.setXYZ(i, _p.x * k, _p.y * k, _p.z * k); g.attributes.uv.setXY(i, _p.x * 0.42 + _p.y * 0.13, _p.z * 0.42 - _p.y * 0.21); }
    const N = mid ? 0 : low ? 170 : 460, im = new THREE.InstancedMesh(smoothed(g), wet(new THREE.MeshStandardMaterial({ map: grimeT.map, normalMap: grimeT.normalMap, normalScale: new THREE.Vector2(0.45, 0.45), roughness: 0.9 }), { key: "bed", uniforms: sheen, wobble: true, fhead: "uniform vec3 uSheen;" + RIPPLE, color: WET, end: SHEEN }), Math.max(1, N)), T = [0x767a7a, 0x8d8b83, 0x5c6164, 0x9a978e, 0x6e665c, 0x4b4e50], c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const near = i % 3, x = (near ? mix(-5, 5, R()) + (o.focus[0] > 1.5 ? 1.5 : -0.6) : mix(-14, 14, R())), z = shoreZ(x) + (near === 1 ? mix(-1.9, 1.2, R()) : near === 2 ? mix(-5, 3.6, R()) : mix(-3, 5, R())), s = 0.030 + Math.pow(R(), 3.4) * (near === 0 ? 0.26 : 0.13);
      const inWay = Math.abs(x - o.focus[0]) < 0.75 && s > 0.055 || (x > JETTY.x - 0.9 && x < JETTY.x + 0.9 && z > 1.5);
      _m.compose(_p.set(x, bed(x, z) + s * 0.10, z), _q.setFromEuler(_e.set((R() - 0.5) * 0.6, R() * 6.28, (R() - 0.5) * 0.6)), _s.set(s * (1 + R() * 0.5), s * (0.42 + R() * 0.24), s).multiplyScalar(inWay ? 0.001 : 1)); im.setMatrixAt(i, _m);
      im.setColorAt(i, c.set(T[Math.floor(R() * T.length)]).multiplyScalar((0.8 + R() * 0.5) * H.stone * 1.5));
    }
    im.frustumCulled = false; if (N) add(im, null, "stones", !low, true); else { im.geometry.dispose(); im.material.dispose(); }
  }

  // ---- what people built, and what the lake has kept ----
  const wood = new Soup(), grime = new Soup(), paint = new Soup(), J = seeded(7);
  buildJetty(wood, grime, low); buildLadder(grime, low); buildDrowned(wood, 1.25, -10.6, -0.62, J, low);
  if (!mid) { buildDriftwood(wood, J, low); buildSnag(wood, -6.6, -0.75, 6.4, [0.34, -0.20], J, low); buildSnag(wood, 7.8, 0.6, 4.6, [-0.12, -0.26], J, low); }
  const boatW = new Soup(), boatG = new Soup(); buildBoat(paint, boatW, boatG, low);
  const timber = timberMaps(), painted = paintMaps(); own.push(timber.map, timber.normalMap, painted.map, painted.normalMap);
  const M = {
    wood: wet(new THREE.MeshStandardMaterial({ map: timber.map, normalMap: timber.normalMap, normalScale: new THREE.Vector2(1.1, 1.1), vertexColors: true, roughness: 0.93, color: new THREE.Color(H.stone, H.stone, H.stone) }), { key: "wood", uniforms: sheen, fhead: "uniform vec3 uSheen;", color: WET, end: SHEEN }),
    grime: wet(new THREE.MeshStandardMaterial({ map: grimeT.map, normalMap: grimeT.normalMap, vertexColors: true, roughness: 0.82, color: new THREE.Color(H.stone, H.stone, H.stone) }), { key: "grime", uniforms: sheen, fhead: "uniform vec3 uSheen;", color: WET, end: SHEEN }),
    paint: wet(new THREE.MeshStandardMaterial({ map: painted.map, normalMap: painted.normalMap, vertexColors: true, roughness: 0.70, color: new THREE.Color(H.stone, H.stone, H.stone) }), { key: "paint", uniforms: sheen, fhead: "uniform vec3 uSheen;", color: WET, end: SHEEN }),
  };
  // The mirror: the same shapes upside down, laid on the surface itself, and
  // seen as strongly as that angle of water would show them.
  const mirrors = [], mirrorMat = (sway = "") => new THREE.ShaderMaterial({ transparent: true, depthWrite: true, fog: false, side: THREE.DoubleSide,
    uniforms: Object.assign({ uAmb: { value: new THREE.Vector3(1, 1, 1) } }, U),
    vertexShader: `uniform float uLT, uWL; varying float vH; varying vec3 vC, vM; ${"attribute vec3 color;"}
void main() {
  vec3 transformed = position; ${sway}
  vec4 w = vec4(transformed, 1.);
  #ifdef USE_INSTANCING
    w = instanceMatrix * w;
  #endif
  w = modelMatrix * w; float h = w.y - uWL; vH = h; vC = color;
  vec3 m = vec3(w.x, uWL - h, w.z); float a = min(.05, .003 + h * .016);
  m.x += a * (sin(h * 7. + uLT * 1.3 + m.z * 2.) + .6 * sin(h * 17. - uLT * 1.9 + m.x * 3.)); m.y += a * .8 * sin(m.x * 5. + uLT * 1.1);
  vM = m; vec4 c = projectionMatrix * viewMatrix * vec4(m, 1.);
  float k = (cameraPosition.y - uWL) / max(cameraPosition.y - m.y, 1e-4); vec3 s = cameraPosition + (m - cameraPosition) * k; vec4 sc = projectionMatrix * viewMatrix * vec4(s, 1.);
  float zp = sc.z / sc.w, zm = c.z / c.w; c.z = (zp - 3e-5 + (zm - zp) * 2e-4) * c.w; gl_Position = c;
}`,
    fragmentShader: `uniform vec3 uAmb, uMist; uniform float uUnder, uFogD, uDark; varying float vH; varying vec3 vC, vM;
void main() {
  if (vH < 0. || uUnder > .5) discard; vec3 d = vM - cameraPosition; float L = length(d), c = abs(d.y) / L, F = .02 + .98 * pow(1. - c, 5.); float f = 1. - exp(-uFogD * uFogD * L * L);
  gl_FragColor = vec4(mix(vC * uAmb, uMist, f) * uDark, F);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const amb = new THREE.Vector3(...["r", "g", "b"].map((k) => (hemi.color[k] * 0.5 + hemi.groundColor[k] * 0.5) * H.hemi[2] * 0.115 * H.stone));
  const reflect = (src, m) => { const x = src.isInstancedMesh ? new THREE.InstancedMesh(src.geometry, m, src.count) : new THREE.Mesh(src.geometry, m); if (src.isInstancedMesh) x.instanceMatrix = src.instanceMatrix; m.uniforms.uAmb.value.copy(amb); x.renderOrder = 1; x.frustumCulled = false; x.userData.noCollide = x.userData.noPick = x.userData.ssaoSkip = true; x.name = "lake-mirror"; mirrors.push(x); return x; };
  const jWood = add(wood.build(), M.wood, "wood", true), jIron = add(grime.build(), M.grime, "iron", !low), mm = mirrorMat();
  group.add(reflect(jWood, mm), reflect(jIron, mm));

  const boat = new THREE.Group(); boat.name = "lake-boat"; boat.userData.noCollide = true; group.add(boat);
  for (const [s, m] of [[paint, M.paint], [boatW, M.wood], [boatG, M.grime]]) { const x = new THREE.Mesh(s.build(), m); x.castShadow = !low && rung < 3; x.receiveShadow = true; x.userData.noCollide = x.userData.noPick = true; boat.add(x); if (s !== boatG) boat.add(reflect(x, mm)); }
  if (o.boat) { boat.position.set(o.boat[0], 0, o.boat[1]); boat.rotation.y = o.boat[2]; }
  else { boat.position.set(6.35, 0.20, 0.35); boat.rotation.set(-0.115, 0.42, 0.10, "YXZ"); }             // drawn up on the stones

  // ---- reeds: last year's, standing dead ----
  const clump = (n, tall, spread, seed, plume) => {
    const S = new Soup(), Q = seeded(seed), stemC = new THREE.Color(0x8b8268), leafC = new THREE.Color(0x6e674e);
    const blade = (x, z, h, w, a, lean, c, seg) => { const st = S.count, dx = Math.cos(a), dz = Math.sin(a); for (let i = 0; i <= seg; i++) { const t = i / seg, r = lean * t * t, y = h * (t - 0.32 * lean / h * t * t * t), ww = w * (1 - 0.92 * Math.pow(t, 2.2)) / 2, k = 0.22 + 0.8 * t; for (const s of [-1, 1]) S.v(x + dx * r - dz * ww * s, y, z + dz * r + dx * ww * s, dx * 0.4 - dz * 0.2 * s, 0.75, dz * 0.4 + dx * 0.2 * s, s, t, c.r * k, c.g * k, c.b * k); } for (let i = 0; i < seg; i++) { const p = st + i * 2; S.i.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); } };
    for (let i = 0; i < n; i++) {
      const a = Q() * 6.283, r = Math.sqrt(Q()) * spread, x = Math.cos(a) * r, z = Math.sin(a) * r, h = tall * (0.62 + Q() * 0.5), ln = h * (0.04 + Q() * 0.16) * (Q() < 0.12 ? 3 : 1);
      blade(x, z, h, plume ? 0.015 : 0.009, a, ln, stemC, 3);
      if (plume) { blade(x, z, h * (0.5 + Q() * 0.3), 0.026, a + 1.5 + Q() * 3, h * 0.36, leafC, 3); if (Q() < 0.7) { const st = S.count, hx = x + Math.cos(a) * ln, hz = z + Math.sin(a) * ln, hy = h * (1 - 0.32 * ln / h); [[0, -0.05, 0], [0.020, 0.05, 0], [-0.020, 0.05, 0], [Math.cos(a) * 0.05, 0.19, Math.sin(a) * 0.05]].forEach(([X, Y, Z]) => S.v(hx + X, hy + Y, hz + Z, 0, 0.8, 0.6, 0, 0, 0.23, 0.18, 0.13)); S.i.push(st, st + 1, st + 2, st + 1, st + 3, st + 2); } }
    }
    return S.build();
  };
  const SWAY = "{ float wd = distance(cameraPosition, instanceMatrix[3].xyz); vec2 bd = vec2(.4 * normal.x + .2 * uv.x * normal.z, .4 * normal.z - .2 * uv.x * normal.x) * 4.365; transformed.xz += vec2(-bd.y, bd.x) * uv.x * max(0., wd * .0010 - .004) * (1. - uv.y * .6); float sw = transformed.y * transformed.y * .014; float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 1.1; transformed.x += sw * sin(uLT * 1.05 + ph); transformed.z += sw * .7 * sin(uLT * .83 + ph * 1.6); }";
  const reedM = () => wet(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, color: new THREE.Color(1, 1, 1).multiplyScalar(H.reedTone) }), { key: "reed", sway: SWAY, up: true });
  const scatter = (geo, m, name, spots, sc) => { const im = new THREE.InstancedMesh(geo, m, spots.length); spots.forEach(([x, z, k], i) => { _m.compose(_p.set(x, bed(x, z) - 0.02, z), _q.setFromEuler(_e.set(0, R() * 6.28, 0)), _s.setScalar((k || 1) * mix(sc[0], sc[1], R()))); im.setMatrixAt(i, _m); }); im.frustumCulled = false; add(im, null, name, false, false); return im; };
  if (!mid) {
    const spots = [], n = low ? 46 : 76; for (let i = 0; i < n; i++) { const g = i % 4, [cx, cz, rx, rz] = [[-6.4, -2.3, 2.6, 1.6], [-10, -1.6, 3.4, 1.7], [5.6, -3.0, 1.9, 1.5], [-4.0, -3.9, 1.0, 0.9]][g], a = R() * 6.28, r = Math.sqrt(R()); spots.push([cx + Math.cos(a) * r * rx, cz + Math.sin(a) * r * rz]); }
    const im = scatter(clump(low ? 10 : 13, 2.0, 0.26, 41, true), reedM(), "reeds", rung === 3 ? spots.slice(0, n >> 1) : spots, [0.8, 1.15]); if (rung !== 3) group.add(reflect(im, mirrorMat(SWAY)));
    const tuft = []; for (let i = 0; i < (low ? 60 : 130); i++) { const x = mix(-13, 13, R()), z = shoreZ(x) + 4.6 + R() * R() * 7; if (Math.abs(x - o.focus[0]) < 0.8 && z < 5.5) continue; tuft.push([x, z]); }
    scatter(clump(low ? 14 : 22, 0.46, 0.16, 77, false), reedM(), "tufts", tuft, [0.6, 1.4]);
  }
  let strand = null;
  // ---- weed: it grows up out of the dark towards the light, and leans ----
  {
    const S = new Soup(), n = 9, c0 = new THREE.Color(0x262b1c), c1 = new THREE.Color(0x565a38);
    for (const [ox, oz, a, h] of [[0, 0, 0, 1], [0.07, 0.03, 1.1, 0.82], [-0.05, 0.06, 2.3, 0.92], [0.02, -0.07, 0.6, 0.70]]) { const st = S.count, dx = Math.cos(a), dz = Math.sin(a); for (let i = 0; i <= n; i++) { const t = i / n, w = 0.011 * (0.5 + 1.1 * Math.sin(Math.min(1, t * 1.1 + 0.1) * 2.9)), k = t; for (const s of [-1, 1]) S.v(ox + dx * w * s, t * h, oz + dz * w * s, -dz, 0.5, dx, s, t, mix(c0.r, c1.r, k), mix(c0.g, c1.g, k), mix(c0.b, c1.b, k)); } for (let i = 0; i < n; i++) { const p = st + i * 2; S.i.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); } }
    const spots = [];
    const patch = (cx, cz, rx, rz, k, t0, t1) => { for (let i = 0; i < k; i++) { const a = R() * 6.28, r = Math.sqrt(R()), x = cx + Math.cos(a) * r * rx, z = cz + Math.sin(a) * r * rz, d = -bed(x, z); if (d > 0.45) spots.push([x, z, Math.max(0.2, Math.min(d - t0, d * mix(0.55, t1, R())))]); } };
    const f = low ? 0.55 : 1;
    if (mid) { /* nothing grows out here: only the dark */ } else if (rung === 3) { patch(0.4, -8.4, 2.4, 1.8, 90 * f, 0.62, 0.86); patch(-2, -10, 3, 2, 60 * f, 0.7, 0.9); }
    else { patch(-1.9, -4.6, 1.1, 1.4, 60 * f, 0.10, 0.92); patch(0.35, -4.8, 0.7, 1.3, 36 * f, 0.12, 0.9); patch(1.6, -9.8, 1.8, 1.1, 60 * f, 0.55, 0.85); patch(3.9, -5.6, 1.0, 2.6, 50 * f, 0.2, 0.9); }
    if (spots.length) {
      const m = wet(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: "weed", up: true, sway: "{ float ph = instanceMatrix[3].x * 2.1 + instanceMatrix[3].z * 1.3, k = transformed.y * transformed.y; transformed.x += k * (.16 * sin(uLT * .55 + ph + transformed.y * 2.6) + .06 * sin(uLT * 1.3 + ph * 2.)) / .9; transformed.z += k * .13 * sin(uLT * .43 + ph * 1.7 + transformed.y * 2.); }" });
      const im = new THREE.InstancedMesh(S.build(), m, spots.length); spots.forEach(([x, z, h], i) => { _m.compose(_p.set(x, bed(x, z) - 0.02, z), _q.setFromEuler(_e.set(0, R() * 6.28, 0)), _s.set(1.5, h, 1.5)); im.setMatrixAt(i, _m); }); im.frustumCulled = false; add(im, null, "weed", false, false);
      if (rung === 2) { const one = new THREE.InstancedMesh(im.geometry, m, 3); one.frustumCulled = false; one.visible = false; add(one, null, "strand", false, false); strand = one; }
    }
  }

  const dry = [];                                                  // nothing of the far shore can be seen from under water
  // ---- firs: the near ones you could walk to, and the far shore ----
  {
    const T = firMap(); own.push(T.map); T.map.wrapS = T.map.wrapT = THREE.ClampToEdgeWrapping;
    const cross = (k) => { const S = new Soup(); for (let j = 0; j < k; j++) { const a = j / k * Math.PI, c = Math.cos(a) * 0.5, s = Math.sin(a) * 0.5, st = S.count; [[-1, 0], [1, 0], [-1, 1], [1, 1]].forEach(([x, y]) => S.v(x * c, y, x * s, -s, 0, c, (x + 1) / 2, y, 1, 1, 1)); S.i.push(st, st + 1, st + 2, st + 1, st + 3, st + 2); } return S.build(); };
    const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, uniforms: Object.assign({ tM: { value: T.map }, uTree: { value: v3(col(H.tree)) }, uCut: { value: 0.32 } }, U),
      vertexShader: "varying vec2 vU; varying float vT; varying vec3 vP; attribute vec2 aT; void main() { vU = uv; if (aT.y < 0.) vU.x = 1. - vU.x; vT = aT.x; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `uniform sampler2D tM; uniform vec3 uTree, uMist, uHz; uniform vec4 uSky; uniform float uCut, uFogD, uDark; varying vec2 vU; varying float vT; varying vec3 vP;
void main() { vec4 t = texture2D(tM, vU); if (t.a < uCut) discard; float L = length(vP - cameraPosition), f = 1. - exp(-uFogD * uFogD * L * L);
  float lum = dot(t.rgb, vec3(.33)) * 24.; vec3 c = uTree * vT * lum * (.45 + .75 * vU.y); f = max(f, min(1., (.72 + uSky.w) * exp(-38. * max(0., vP.y - cameraPosition.y) / L)) * smoothstep(26., 80., L));
  gl_FragColor = vec4(mix(c, uMist, f) * uDark, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
    const plant = (geo, list, name) => { const im = new THREE.InstancedMesh(geo, mat, list.length), aT = new Float32Array(list.length * 2); list.forEach(([x, y, z, h, w], i) => { _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set((R() - 0.5) * 0.05, R() * 3.14, (R() - 0.5) * 0.05)), _s.set(w, h, w)); im.setMatrixAt(i, _m); aT[i * 2] = 0.72 + R() * 0.6; aT[i * 2 + 1] = R() - 0.5; }); im.geometry.setAttribute("aT", new THREE.InstancedBufferAttribute(aT, 2)); im.frustumCulled = false; add(im, null, name, false, false); dry.push(im); };
    const near = [], far = [];
    for (let i = 0; i < (low ? 60 : 110); i++) { const s = i % 2 ? 1 : -1, x = i % 5 === 0 ? mix(-9, 9, R()) : s * (9.5 + Math.pow(R(), 1.4) * 34), z = shoreZ(x) + (Math.abs(x) < 9.6 ? 10.5 + R() * 14 : 2.6 + Math.pow(R(), 1.5) * 20), h = 6.5 + R() * 9.5; near.push([x, bed(x, Math.min(z, 12)) - 0.3 + Math.max(0, z - 8) * 0.10, z, h, h * (0.40 + R() * 0.12)]); }
    for (let i = 0; i < (low ? 22 : 40); i++) { const s = i % 2 ? 1 : -1, x = s * (20 + R() * 27), z = shoreZ(x) + 0.7 + R() * 3.5, h = 7 + R() * 7; near.push([x, -0.2, z, h, h * 0.46]); }
    for (let i = 0; i < (low ? 260 : 520); i++) { const a = mix(-2.35, 2.35, (i + R()) / (low ? 260 : 520)), row = i % 3, X = Math.sin(a) * (90 + row * 7 + R() * 5), Z = -62 - Math.cos(a) * (68 + row * 7 + R() * 5); if (Z > -14 - row * 2) continue; const h = 7 + R() * 8 + row * 1.5; far.push([X, row * 2.2 - 0.2 - h * 0.12, Z, h, h * 0.46]); }
    plant(cross(3), near, "firs"); plant(cross(2), far, "far-firs");
  }

  // ---- mist lying on the water ----
  {
    const n = low ? 3 : 5, g = new THREE.PlaneGeometry(1, 1), im = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms: U,
      vertexShader: "varying vec2 vU; varying float vI; varying vec3 vP; void main() { vU = uv; vI = float(gl_InstanceID); vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `uniform sampler2D uNoise; uniform vec3 uMist; uniform vec4 uSky; uniform float uLT, uUnder, uDark; varying vec2 vU; varying float vI; varying vec3 vP;
void main() { if (uUnder > .5) discard; float a = texture2D(uNoise, vec2(vU.x * 1.4 + vI * .37 + uLT * (.0022 + .0007 * vI), vU.y * .34 + vI * .21)).r, b = texture2D(uNoise, vec2(vU.x * 3.1 - uLT * .003, vU.y * .8 + vI * .5)).g;
  float top = smoothstep(1., .10, vU.y + .5 * (.5 - a)), edge = smoothstep(0., .16, vU.x) * smoothstep(1., .84, vU.x);
  gl_FragColor = vec4(uMist * uDark, clamp(top * edge * smoothstep(.30, .66, a * .65 + b * .35) * uSky.w * .80, 0., 1.));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }), n);
    const cz = o.focus[1]; for (let i = 0; i < n; i++) { const d = 26 + i * (low ? 24 : 15); _m.compose(_p.set((i % 2 ? 1 : -1) * d * 0.18, 1.0 + i * 0.35, cz - d), _q.identity(), _s.set(d * 3.0, 2.2 + i * 0.9, 1)); im.setMatrixAt(i, _m); }
    im.frustumCulled = false; add(im, null, "mist", false, false); im.renderOrder = 4; dry.push(im);
  }

  // ---- the surface ----
  let surf;
  {
    const NR = low ? 50 : 72, NS = low ? 56 : 96, pos = [0, 0, 0], idx = [], cx = o.focus[0], cz = o.focus[1];
    for (let i = 0; i < NR; i++) { const r = 0.12 * Math.pow(220 / 0.12, i / (NR - 1)); for (let j = 0; j < NS; j++) { const a = (j + (i % 2) * 0.5) / NS * 6.2832; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); } }
    for (let j = 0; j < NS; j++) idx.push(0, 1 + (j + 1) % NS, 1 + j);
    for (let i = 0; i < NR - 1; i++) for (let j = 0; j < NS; j++) { const p = 1 + i * NS + j, p1 = 1 + i * NS + (j + 1) % NS, r = p + NS, r1 = p1 + NS; if (i % 2) idx.push(p, p1, r1, p, r1, r); else idx.push(p, p1, r, p1, r1, r); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, depthWrite: false, side: THREE.DoubleSide, fog: false,
      vertexShader: `uniform float uLT, uWL; varying vec3 vW; ${SWELL_WORDS}
void main() { vec4 w = modelMatrix * vec4(position, 1.); vec2 s; w.y += swellAt(w.xz, s); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 vW; uniform float uFogD, uF0; uniform vec2 uYouT;
${FOG_WORDS} ${RIPPLE}
${SKY_WORDS} ${SWELL_WORDS} ${BED_GLSL}
void main() {
  vec3 V = vW - cameraPosition; float L = length(V); V /= L; vec2 p = vW.xz, s;
  swellAt(p, s);
  // Ruffled here, glass there: the air is hardly moving.
  float calm = texture2D(uNoise, p * .021 + uLT * vec2(.0016, .0024)).r; float ruf = smoothstep(.38, .66, calm);
  s += ripple(p, ruf);
  vec3 col; float a;
  if (uUnder < .5) {
    vec3 N = normalize(vec3(-s.x, 1., -s.y)); float c = clamp(dot(-V, N), 0., 1.), F = uF0 + (1. - uF0) * pow(1. - c, 5.); vec3 R = reflect(V, N); R.y = abs(R.y) + .001;
    vec3 sk = lakeSky(R, .8);
    // Whoever is standing in it stands in its mirror too.
    if (uYouT.x > 0.) { vec2 rh = R.xz, dc = uYou.xy - p; float k = dot(dc, rh) / max(dot(rh, rh), 1e-5); if (k > 0.) { float off = length(rh * k - dc), h = R.y * k; sk *= 1. - .82 * smoothstep(.26, .13, off) * smoothstep(uYouT.x, uYouT.x - .25, h); } }
    if (uLampP[1].w > 0.) { vec3 d = uLampP[1].xyz - vW; float l = length(d), g = max(dot(R, d / l), 0.); sk += uLampC * uLampP[1].w * (pow(g, 900.) * 5. + pow(g, 90.) * .35 + pow(g, 14.) * .05); }   // (Mira's lamp is down behind the planks)
    float fog = 1. - exp(-uFogD * uFogD * L * L); sk = mix(sk, uMist * uDark, fog * .85);
    float dep = p.y < -14.8 || abs(p.x) > 45. ? 9. : vW.y - bedY(p), deep = smoothstep(2.4, 3.4, dep); F *= smoothstep(0., .018, dep); if (dep <= 0.) discard;
    a = mix(F, 1., deep); col = sk * F + uDeep * (1. - F) * deep;
  } else {
    // From below: a round window of sky straight up, and past its edge the
    // surface is only a mirror of the dark.
    vec3 N = normalize(vec3(s.x * 1.5, -1., s.y * 1.5)); float ci = clamp(dot(-V, N), 0., 1.), k = 1. - 1.7689 * (1. - ci * ci); col = murk(V) * 1.5;
    if (k > 0.) { vec3 T = 1.33 * V + (1.33 * ci - sqrt(k)) * N; float F = pow(1. - sqrt(k), 5.); col = mix(lakeSky(normalize(T), 1.) * 1.1, col, .06 + .94 * F);
      for (int i = 0; i < 2; i++) { if (uLampP[i].w <= 0.) continue; vec3 d = normalize(uLampP[i].xyz - vW); float g = max(dot(T, d), 0.); col += uLampC * uLampP[i].w * (pow(g, 160.) * 1.6 + pow(g, 12.) * .16); } }
    for (int i = 0; i < 2; i++) { if (uLampP[i].w <= 0.) continue; float r = length(p - uLampP[i].xz); col += uLampC * uLampP[i].w * .045 * exp(-r * r * .9); }
    vec3 T3 = exp(-uAbs * .55 * L); col = col * T3 + murk(V) * (1. - T3); a = 1.;
  }
  gl_FragColor = vec4(col, a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
    surf = add(g, mat, "water", false, false); surf.position.set(cx, 0, cz); surf.frustumCulled = false; surf.renderOrder = 2; surf.userData.ssaoSkip = true;
  }

  // ---- alive ----
  const life = waterLife(U, surf, rung < 3 ? 0.006 : 0), { heightAt } = life;
  return {
    group, U, H, M, boat, surf, key, hemi, wet, heightAt,
    ring: life.ring, swell: life.swell, get swelling() { return life.swelling; }, swellGap: life.swellGap, idle: life.idle, lap: life.lap, you: life.you,
    // One loose tuft that drifts across your leg.
    strand(x, z, depth, k) {
      if (!strand) return; if (x == null) { strand.visible = false; return; } strand.visible = true;
      for (let i = 0; i < 3; i++) { _m.compose(_p.set(x + 0.05 * (i - 1), mix(-depth, -depth * 0.86, k), z + 0.04 * i), _q.setFromEuler(_e.set(0.25 * k, i * 2.1, 0.30 * k)), _s.set(1.9, depth * (0.80 - 0.10 * i), 1.9)); strand.setMatrixAt(i, _m); } strand.instanceMatrix.needsUpdate = true;
    },
    lamp(i, x, y, z, k) { U.uLampP.value[i].set(x, y, z, k); },
    soak(root) { soak(root, wet); },
    update(d, cam, wl = 0) {
      life.step(d);
      const at = heightAt(cam.x, cam.z), under = cam.y < at; U.uUnder.value = under ? 1 : 0; U.uWL.value = rung < 3 ? surf.position.y : wl;
      for (const m of mirrors) m.visible = !under; for (const m of dry) m.visible = !under; surf.material.depthWrite = under;
      return under;
    },
    dispose() { own.forEach((t) => t.dispose()); key.shadow?.map?.dispose?.(); },
  };
}
// Soft normals on a faceted stone.
function smoothed(g) {
  const p = g.attributes.position, sum = new Map(), k = (i) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; g.computeVertexNormals(); const n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const e = sum.get(k(i)) || [0, 0, 0]; e[0] += n.getX(i); e[1] += n.getY(i); e[2] += n.getZ(i); sum.set(k(i), e); }
  for (let i = 0; i < p.count; i++) { const e = sum.get(k(i)), l = Math.hypot(...e); n.setXYZ(i, e[0] / l, e[1] / l, e[2] / l); }
  return g;
}

// Everything painted here, a sheet at a time, for whoever wants it done before
// the first visit rather than all at once inside it (main.js).
const warmLake = (rung) => [airMaps, () => countryMap(rung === 4), shingleMaps, timberMaps, paintMaps, grimeMaps, firMap];

export { buildLake, warmLake, WATER_WORDS, FOG_WORDS, SWELL_WORDS, WOBBLE, rippleWords, wetter, soak, waterLife, airMaps, sat, mix, smooth, seeded, bed, shoreZ, outAt, JETTY, LADDER, POST, BOAT, Soup, IRON, IRON_DARK };
