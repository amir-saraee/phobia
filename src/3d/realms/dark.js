// The House at Night — the dark (nyctophobia).

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { IS_COARSE_POINTER, sceneQuality, texAniso } from "../renderer.js";
import { sceneContext } from "../scene-context.js";
import { makeCreatureCoach } from "../coach.js";
import { active, steadyLight } from "../live.js";

// ---------- An old house, painted once ----------
// Every surface of the house is baked on canvas the first time it is needed
// (one set per graphics tier) and handed out as clones, so a second trial
// pays nothing. Nothing here is outlined: joints, seams and dents live in the
// normal map and in the occlusion baked into the vertices.
const seeded = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pad = (w, h = w) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c.getContext("2d", { willReadFrequently: true }); };
// The same drawing kept at half the detail: roughness, and relief that has no
// fine edges in it, look no different and take a quarter of the time.
const halfPad = (S) => { const g = pad(S / 2); g.scale(0.5, 0.5); return g; };
// Soft random blotches, n cells across, wrapping: stains when n is small,
// mottling in the middle, grain when it is large.
function mottle(g, S, n, alpha, op, rnd, lo = 0, hi = 255, rgb = [1, 1, 1]) {
  const q = pad(n), im = q.createImageData(n, n), d = im.data;
  for (let i = 0; i < n * n; i++) { const v = lo + rnd() * (hi - lo); d[i * 4] = v * rgb[0]; d[i * 4 + 1] = v * rgb[1]; d[i * 4 + 2] = v * rgb[2]; d[i * 4 + 3] = 255; }
  q.putImageData(im, 0, 0);
  g.save(); g.globalCompositeOperation = op; g.globalAlpha = alpha; g.imageSmoothingEnabled = true;
  g.scale(S / n, S / n); g.fillStyle = g.createPattern(q.canvas, "repeat"); g.fillRect(0, 0, n, n); g.restore();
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
const _house = new Map();
function onceEach(name, bake) {
  const key = sceneQuality() + "|" + name;
  if (!_house.has(key)) _house.set(key, bake(sceneQuality() === "low"));
  const src = _house.get(key), out = {};
  for (const k in src) {
    const t = new THREE.CanvasTexture(src[k].canvas || src[k]);
    if (k === "map") t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = texAniso();
    out[k] = t;
  }
  return out;
}
// Pine boards, 16 cm wide, 2.4 m to the sheet: stained dark once, walked pale
// down the middle since, shrunk apart so the gaps show black.
const boardMaps = () => onceEach("boards", (low) => {
  const S = low ? 512 : 1024, u = S / 1024, rnd = seeded(41), a = pad(S), h = pad(S), r = halfPad(S), N = 15, bw = S / N;
  a.fillStyle = "#5c4330"; a.fillRect(0, 0, S, S); h.fillStyle = "#b0b0b0"; h.fillRect(0, 0, S, S); r.fillStyle = "#c4c4c4"; r.fillRect(0, 0, S, S);
  for (let i = 0; i < N; i++) {
    const x0 = i * bw, joint = rnd() * S, two = rnd() < 0.75;
    for (let part = 0; part < (two ? 2 : 1); part++) {
      const y0 = part ? joint : two ? joint - S : 0, y1 = part ? joint + S : two ? joint : S;
      const v = 0.72 + rnd() * 0.5, w = rnd() * 0.12;
      a.save(); a.beginPath(); a.rect(x0, Math.max(0, y0), bw, Math.min(S, y1) - Math.max(0, y0)); a.clip();
      a.fillStyle = `rgb(${124 * v + 8 * w * 100 / 12},${94 * v + 6},${70 * v})`; a.fillRect(x0, 0, bw, S);
      const knots = []; for (let k = 0; k < 3; k++) if (rnd() < 0.55) knots.push([x0 + bw * (0.2 + 0.6 * rnd()), rnd() * S, (3 + rnd() * 6) * u]);
      const lines = low ? 26 : 44, q0 = Math.floor(Math.max(0, y0) / S * 16), q1 = Math.ceil(Math.min(S, y1) / S * 16);
      for (let k = 0; k < lines; k++) {
        const gx = x0 + (k + rnd()) / lines * bw, dark = rnd() < 0.62, al = 0.05 + rnd() * 0.20, lw = (0.5 + rnd() * 1.6) * u, ph = rnd() * 6, am = (0.6 + rnd() * 2.2) * u;
        const path = (g) => { g.beginPath(); for (let q = q0; q <= q1; q++) { const y = q / 16 * S; let x = gx + Math.sin(q * 0.785 + ph) * am; for (const [kx, ky, kr] of knots) { const dy = (y - ky) / (kr * 6), dx = x - kx; x += Math.sign(dx || 1) * kr * 1.5 * Math.exp(-dy * dy) * Math.exp(-Math.abs(dx) / (kr * 2.4)); } g.lineTo(x, y); } g.stroke(); };
        a.strokeStyle = dark ? `rgba(28,16,8,${al * 1.5})` : `rgba(176,140,102,${al * 0.7})`; a.lineWidth = lw; path(a);
        if (dark && k % 2 === 0) { h.strokeStyle = `rgba(90,90,90,${al * 1.4})`; h.lineWidth = lw; h.save(); h.beginPath(); h.rect(x0, 0, bw, S); h.clip(); path(h); h.restore(); }
      }
      for (const [kx, ky, kr] of knots) { const q = a.createRadialGradient(kx, ky, 0, kx, ky, kr * 1.5); q.addColorStop(0, "rgba(20,10,5,.85)"); q.addColorStop(0.55, "rgba(48,28,15,.7)"); q.addColorStop(1, "rgba(60,38,22,0)"); a.fillStyle = q; a.beginPath(); a.ellipse(kx, ky, kr * 1.1, kr * 1.6, 0, 0, 6.29); a.fill(); }
      a.restore();
    }
    // Worn along the crown, dusty and dull at the edges; cupped a little.
    let q = a.createLinearGradient(x0, 0, x0 + bw, 0); q.addColorStop(0, "rgba(10,7,5,.45)"); q.addColorStop(0.12, "rgba(10,7,5,.10)"); q.addColorStop(0.5, "rgba(190,160,128,.10)"); q.addColorStop(0.88, "rgba(10,7,5,.10)"); q.addColorStop(1, "rgba(10,7,5,.45)"); a.fillStyle = q; a.fillRect(x0, 0, bw, S);
    q = h.createLinearGradient(x0, 0, x0 + bw, 0); q.addColorStop(0, "rgba(120,120,120,.8)"); q.addColorStop(0.14, "rgba(190,190,190,.25)"); q.addColorStop(0.5, "rgba(170,170,170,.12)"); q.addColorStop(0.86, "rgba(190,190,190,.25)"); q.addColorStop(1, "rgba(120,120,120,.8)"); h.fillStyle = q; h.fillRect(x0, 0, bw, S);
    q = r.createLinearGradient(x0, 0, x0 + bw, 0); q.addColorStop(0, "rgba(240,240,240,.8)"); q.addColorStop(0.5, `rgba(${110 + rnd() * 50 | 0},120,120,.6)`); q.addColorStop(1, "rgba(240,240,240,.8)"); r.fillStyle = q; r.fillRect(x0, 0, bw, S);
    // The gap beside it opens and closes along its length.
    for (let k = 0; k < 24; k++) { const y = k / 24 * S, wd = (1.6 + 2.2 * Math.abs(Math.sin(k * 0.55 + i * 1.7)) + rnd() * 0.8) * u; for (const [g, c] of [[a, "rgba(5,3,2,.96)"], [h, "#101010"], [r, "#ffffff"]]) { g.fillStyle = c; g.fillRect(x0 - wd / 2, y, wd, S / 24 + 1); if (!i) g.fillRect(S - wd / 2, y, wd, S / 24 + 1); } }
    if (two) for (const [g, c, wd] of [[a, "rgba(5,3,2,.92)", 2.4], [h, "#181818", 3]]) { g.fillStyle = c; g.fillRect(x0, joint, bw, wd * u); }
    for (let k = 0; k < 4; k++) for (const s of [0.24, 0.76]) { const nx = x0 + bw * s + (rnd() - 0.5) * 4 * u, ny = (k + 0.5) / 4 * S + (rnd() - 0.5) * 8 * u; a.fillStyle = "rgba(24,16,11,.35)"; a.beginPath(); a.arc(nx, ny, 4.4 * u, 0, 6.29); a.fill(); a.fillStyle = "#17120f"; a.beginPath(); a.arc(nx, ny, 1.9 * u, 0, 6.29); a.fill(); h.fillStyle = "#505050"; h.beginPath(); h.arc(nx, ny, 2.2 * u, 0, 6.29); h.fill(); }
  }
  mottle(a, S, 5, 0.42, "soft-light", rnd, 20, 220); mottle(a, S, 23, 0.35, "soft-light", rnd, 30, 215); mottle(a, S, 170, 0.22, "soft-light", rnd); mottle(a, S, 7, 0.16, "lighten", rnd, 0, 150, [1, 0.95, 0.88]);
  for (let i = 0; i < 46; i++) { const x = rnd() * S, y = rnd() * S, an = rnd() * 3.14, l = (10 + rnd() * 70) * u; a.strokeStyle = `rgba(196,170,140,${0.05 + rnd() * 0.14})`; a.lineWidth = (0.5 + rnd()) * u; a.beginPath(); a.moveTo(x, y); a.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); a.stroke(); }
  mottle(r, S, 6, 0.55, "soft-light", rnd); mottle(r, S, 60, 0.35, "soft-light", rnd); mottle(h, S, 256, 0.10, "soft-light", rnd);
  return { map: a, normalMap: reliefMap(h, S, 0.018), roughnessMap: r };
});
// Wallpaper in 53 cm drops, 2.65 m to the sheet: a pattern gone faint, tide
// marks, dirt where hands and furniture have been, seams that stand off.
const paperMaps = () => onceEach("paper", (low) => {
  const S = low ? 512 : 1024, rnd = seeded(97), a = pad(S), h = low ? pad(S) : halfPad(S), r = halfPad(S), N = 5, w = S / N, u = S / 1024;
  a.fillStyle = "#b9b09a"; a.fillRect(0, 0, S, S); h.fillStyle = "#909090"; h.fillRect(0, 0, S, S); r.fillStyle = "#e6e6e6"; r.fillRect(0, 0, S, S);
  const motif = pad(Math.ceil(w)); {
    const g = motif, half = () => {
      g.beginPath(); g.moveTo(0, -78); g.bezierCurveTo(16, -58, 24, -34, 9, -14); g.bezierCurveTo(4, -8, 2, -4, 0, 0); g.fill();
      for (const [y, s] of [[-6, 1], [26, 0.8], [52, 0.55]]) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(22 * s, y - 34 * s, 58 * s, y - 40 * s, 62 * s, y - 12 * s); g.bezierCurveTo(60 * s, y + 4 * s, 44 * s, y + 2 * s, 42 * s, y - 8 * s); g.bezierCurveTo(30 * s, y - 14 * s, 12 * s, y + 6 * s, 0, y + 14 * s); g.fill(); }
      g.beginPath(); g.moveTo(0, 52); g.bezierCurveTo(18, 62, 16, 78, 0, 92); g.fill();
    };
    g.setTransform(w / 205, 0, 0, w / 205, w / 2, w * 0.42); g.fillStyle = "#7d7a60"; half(); g.scale(-1, 1); half();
  }
  const m2 = pad(S);
  for (let i = 0; i < N; i++) for (let j = -1; j <= N; j++) m2.drawImage(motif.canvas, i * w, j * w + (i % 2 ? w / 2 : 0));
  h.globalAlpha = 0.16; h.drawImage(m2.canvas, 0, 0); h.globalAlpha = 1;
  // Fifty summers: the print has gone in patches.
  { const q = pad(9), im = q.createImageData(9, 9); for (let i = 0; i < 81; i++) im.data[i * 4 + 3] = 40 + rnd() * 190; q.putImageData(im, 0, 0); m2.save(); m2.globalCompositeOperation = "destination-out"; m2.scale(S / 9, S / 9); m2.fillStyle = m2.createPattern(q.canvas, "repeat"); m2.fillRect(0, 0, 9, 9); m2.restore(); }
  a.globalAlpha = 0.95; a.drawImage(m2.canvas, 0, 0); a.globalAlpha = 1;
  for (let i = 0; i < N; i++) {
    a.fillStyle = rnd() < 0.5 ? `rgba(60,46,26,${rnd() * 0.12})` : `rgba(222,214,190,${rnd() * 0.10})`; a.fillRect(i * w, 0, w, S);
    // The seam: a soft shoulder, not a line.
    const x = i * w, q = h.createLinearGradient(x - 9 * u, 0, x + 5 * u, 0); q.addColorStop(0, "rgba(255,255,255,0)"); q.addColorStop(0.55, "rgba(255,255,255,.42)"); q.addColorStop(0.68, "rgba(0,0,0,.45)"); q.addColorStop(1, "rgba(0,0,0,0)"); h.fillStyle = q; h.fillRect(x - 9 * u, 0, 14 * u, S);
    for (let k = 0; k < 9; k++) { const y = rnd() * S; a.fillStyle = `rgba(36,26,16,${0.05 + rnd() * 0.16})`; a.fillRect(x - 1.5 * u, y, (1 + rnd() * 2) * u, (20 + rnd() * 120) * u); }
  }
  // Damp that dried and left its edge.
  for (let k = 0; k < 4; k++) {
    const x = rnd() * S, y = rnd() * S * 0.7, rad = (40 + rnd() * 90) * u, pts = []; for (let i = 0; i < 26; i++) pts.push(rad * (0.86 + 0.10 * Math.sin(i * 0.72 + k) + 0.07 * Math.sin(i * 1.45 + 2 * k) + 0.05 * rnd()));
    const blob = (g) => { g.beginPath(); for (let i = 0; i <= 26; i++) { const an = i / 26 * 6.283, q = (pts[i % 26] + pts[(i + 25) % 26]) / 2; g.lineTo(x + Math.cos(an) * q * 0.8, y + Math.sin(an) * q * 1.3); } g.closePath(); };
    blob(a); a.fillStyle = "rgba(92,66,34,.13)"; a.fill(); a.strokeStyle = "rgba(74,48,22,.16)"; a.lineWidth = 2.6 * u; a.stroke(); a.lineWidth = 7 * u; a.strokeStyle = "rgba(74,48,22,.06)"; a.stroke();
    blob(r); r.fillStyle = "rgba(150,150,150,.16)"; r.fill();
  }
  for (let k = 0; k < 26; k++) { const x = rnd() * S, y = rnd() * S * 0.5, l = (60 + rnd() * 260) * u, q = a.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, "rgba(58,42,24,0)"); q.addColorStop(0.3, `rgba(58,42,24,${0.04 + rnd() * 0.07})`); q.addColorStop(1, "rgba(58,42,24,0)"); a.fillStyle = q; a.fillRect(x, y, (2 + rnd() * 12) * u, l); }
  mottle(a, S, 4, 0.5, "soft-light", rnd, 40, 215); mottle(a, S, 13, 0.35, "soft-light", rnd, 40, 215); mottle(a, S, 47, 0.25, "soft-light", rnd); mottle(a, S, 256, 0.20, "soft-light", rnd);
  mottle(h, S, 11, 0.35, "soft-light", rnd); mottle(h, S, 40, 0.20, "soft-light", rnd); mottle(h, S, 256, 0.12, "soft-light", rnd); mottle(r, S, 9, 0.30, "multiply", rnd, 150, 255);
  return { map: a, normalMap: low ? reliefMap(h, S, 0.020) : reliefMap(h, S / 2, 0.015), roughnessMap: r };
});
// Furniture wood, grain down the sheet; the part's own colour multiplies it.
const woodMaps = () => onceEach("wood", (low) => {
  const S = low ? 256 : 512, u = S / 512, rnd = seeded(7), a = pad(S), h = pad(S), r = pad(S);
  a.fillStyle = "#c9c0b6"; a.fillRect(0, 0, S, S); h.fillStyle = "#a0a0a0"; h.fillRect(0, 0, S, S); r.fillStyle = "#a4a4a4"; r.fillRect(0, 0, S, S);
  for (let k = 0; k < 190; k++) { const x = rnd() * S, ph = rnd() * 6, am = (1 + rnd() * 5) * u, al = 0.05 + rnd() * 0.22; const d = rnd() < 0.65; for (const g of d ? [a, h] : [a]) { g.strokeStyle = d ? `rgba(38,22,12,${al})` : `rgba(255,244,226,${al * 0.7})`; g.lineWidth = (0.5 + rnd() * 1.8) * u; for (const o of x < 12 * u ? [0, S] : x > S - 12 * u ? [0, -S] : [0]) { g.beginPath(); for (let q = 0; q <= 12; q++) g.lineTo(x + o + Math.sin(q / 12 * 6.283 + ph) * am, q / 12 * S); g.stroke(); } } }
  mottle(a, S, 5, 0.5, "soft-light", rnd, 20, 220); mottle(a, S, 31, 0.3, "soft-light", rnd, 30, 220); mottle(a, S, 128, 0.2, "soft-light", rnd);
  for (let i = 0; i < 22; i++) { a.strokeStyle = `rgba(240,226,204,${0.08 + rnd() * 0.18})`; a.lineWidth = u; const x = rnd() * S, y = rnd() * S; a.beginPath(); a.moveTo(x, y); a.lineTo(x + (rnd() - 0.5) * 50 * u, y + (rnd() - 0.5) * 50 * u); a.stroke(); }
  mottle(r, S, 6, 0.8, "soft-light", rnd); mottle(r, S, 44, 0.4, "soft-light", rnd);
  return { map: a, normalMap: reliefMap(h, S, 0.012), roughnessMap: r };
});
// Old gloss paint: yellowed, grubby, chipped back to dark wood at the knocks.
const paintMaps = () => onceEach("paint", (low) => {
  const S = low ? 256 : 512, u = S / 512, rnd = seeded(23), a = pad(S), h = pad(S);
  a.fillStyle = "#cfc6b0"; a.fillRect(0, 0, S, S); h.fillStyle = "#a8a8a8"; h.fillRect(0, 0, S, S);
  mottle(a, S, 4, 0.55, "soft-light", rnd, 20, 215); mottle(a, S, 17, 0.4, "soft-light", rnd, 30, 215); mottle(a, S, 90, 0.25, "soft-light", rnd);
  for (let i = 0; i < 40; i++) { const x = rnd() * S, y = rnd() * S; a.strokeStyle = `rgba(50,40,30,${0.05 + rnd() * 0.2})`; a.lineWidth = (0.6 + rnd() * 2) * u; a.beginPath(); a.moveTo(x, y); a.lineTo(x + (rnd() - 0.5) * 90 * u, y + (rnd() - 0.5) * 24 * u); a.stroke(); }
  for (let i = 0; i < 22; i++) { const x = rnd() * S, y = rnd() * S, q = (1.0 + rnd() * rnd() * 8) * u; for (const [g, c] of [[a, i % 3 ? "#a39679" : "#75654e"], [h, "#7a7a7a"]]) { g.fillStyle = c; g.beginPath(); for (let k = 0; k < 8; k++) { const t = k * 0.785, s = q * (0.5 + ((i * 7 + k * 5) % 9) / 9); g.lineTo(x + Math.cos(t) * s * 1.6, y + Math.sin(t) * s); } g.fill(); } }
  mottle(h, S, 24, 0.22, "soft-light", rnd); mottle(h, S, 128, 0.14, "soft-light", rnd);
  return { map: a, normalMap: reliefMap(h, S, 0.014) };
});
// Cloth: a weave under creases, in a neutral the garment's colour multiplies.
const clothMaps = () => onceEach("cloth", (low) => {
  const S = low ? 256 : 512, u = S / 512, rnd = seeded(61), a = pad(S), h = pad(S);
  a.fillStyle = "#c4c0ba"; a.fillRect(0, 0, S, S); h.fillStyle = "#909090"; h.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 4) { h.fillStyle = `rgba(0,0,0,${0.10 + rnd() * 0.14})`; h.fillRect(0, y, S, 2); a.fillStyle = `rgba(0,0,0,${rnd() * 0.12})`; a.fillRect(0, y, S, 2); }
  for (let x = 0; x < S; x += 4) { h.fillStyle = `rgba(255,255,255,${0.06 + rnd() * 0.12})`; h.fillRect(x, 0, 2, S); a.fillStyle = `rgba(255,255,255,${rnd() * 0.08})`; a.fillRect(x, 0, 2, S); }
  for (let i = 0; i < 16; i++) { const x = rnd() * S, y = rnd() * S, an = rnd() * 6.28, l = (50 + rnd() * 160) * u, wd = (8 + rnd() * 20) * u; for (const o of [-1, 1]) { h.strokeStyle = o > 0 ? "rgba(255,255,255,.10)" : "rgba(0,0,0,.12)"; h.lineWidth = wd; h.lineCap = "round"; h.beginPath(); h.moveTo(x + o * wd * 0.4, y); h.quadraticCurveTo(x + Math.cos(an) * l * 0.5 + 20 * u, y + Math.sin(an) * l * 0.5, x + Math.cos(an) * l + o * wd * 0.4, y + Math.sin(an) * l); h.stroke(); } }
  mottle(a, S, 5, 0.5, "soft-light", rnd, 20, 225); mottle(a, S, 27, 0.3, "soft-light", rnd, 30, 225);
  return { map: a, normalMap: reliefMap(h, S, 0.016) };
});
// One sheet for the few things with a picture on them.
const ART = {   // u0, v0 (from the top), u1, v1
  rug: [0, 0, 0.75, 0.5], lake: [0, 0.5, 0.5, 0.875], clock: [0.75, 0, 1, 0.25], photo1: [0.5, 0.5, 0.65, 0.7], photo2: [0.65, 0.5, 0.8, 0.7], photo3: [0.8, 0.5, 0.95, 0.7],
  runner: [0, 0.885, 0.5, 0.995], page: [0.5, 0.72, 0.7, 0.98], bare: [0.76, 0.27, 0.99, 0.48],
};
const artMaps = () => onceEach("art", (low) => {
  const S = low ? 512 : 1024, rnd = seeded(5), g = pad(S);
  const cell = (k, paint) => { const [a, b, u, v] = ART[k]; g.save(); g.beginPath(); g.rect(a * S, b * S, (u - a) * S, (v - b) * S); g.clip(); g.translate(a * S, b * S); paint((u - a) * S, (v - b) * S); g.restore(); };
  const fill = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  g.fillStyle = "#6d6458"; g.fillRect(0, 0, S, S);
  cell("rug", (w, h) => {                 // a red Persian rug worn to its string
    fill("#4a1f1c", 0, 0, w, h); fill("#22242c", w * 0.03, h * 0.045, w * 0.94, h * 0.91); fill("#5a2620", w * 0.10, h * 0.15, w * 0.80, h * 0.70);
    for (let i = 0; i < 46; i++) for (const y of [0.095, 0.905]) { g.save(); g.translate(w * (0.05 + i / 46 * 0.91), h * y); g.rotate(0.785); fill(i % 2 ? "#8a6f4c" : "#6b2f28", -w * 0.007, -w * 0.007, w * 0.014, w * 0.014); g.restore(); }
    for (let i = 0; i < 28; i++) for (const x of [0.063, 0.937]) { g.save(); g.translate(w * x, h * (0.08 + i / 28 * 0.86)); g.rotate(0.785); fill(i % 2 ? "#8a6f4c" : "#6b2f28", -w * 0.007, -w * 0.007, w * 0.014, w * 0.014); g.restore(); }
    for (const [s, c] of [[1, "#24262f"], [0.78, "#7c5f3f"], [0.60, "#4e211d"], [0.36, "#24262f"], [0.18, "#8a6f4c"]]) { g.fillStyle = c; g.beginPath(); for (let i = 0; i <= 32; i++) { const t = i / 32 * 6.283, k = s * (1 + 0.07 * Math.cos(t * 8)); g.lineTo(w * (0.5 + 0.27 * k * Math.cos(t)), h * (0.5 + 0.30 * k * Math.sin(t))); } g.fill(); }
    for (let i = 0; i < 70; i++) { const x = 0.13 + 0.74 * rnd(), y = 0.19 + 0.62 * rnd(); if (Math.hypot((x - 0.5) / 0.29, (y - 0.5) / 0.32) < 1) continue; g.fillStyle = ["#7c5f3f", "#24262f", "#743a2e"][i % 3]; g.beginPath(); g.ellipse(x * w, y * h, w * 0.012, w * 0.005, rnd() * 3, 0, 6.3); g.fill(); }
    for (let y = 0; y < h; y += 2) fill(`rgba(0,0,0,${rnd() * 0.16})`, 0, y, w, 1);
  });
  cell("runner", (w, h) => {              // one repeat of the landing's carpet, ends meeting
    fill("#22242c", 0, 0, w, h); fill("#4a211d", 0, h * 0.13, w, h * 0.74); fill("#7c5f3f", 0, h * 0.055, w, h * 0.022); fill("#7c5f3f", 0, h * 0.923, w, h * 0.022);
    for (let i = 0; i < 4; i++) for (const [s, c] of [[1, "#24262f"], [0.74, "#7c5f3f"], [0.58, "#5a2620"], [0.26, "#8a6f4c"]]) { g.fillStyle = c; g.beginPath(); const x = w * (i + 0.5) / 4; g.moveTo(x - w * 0.10 * s, h / 2); g.lineTo(x, h * (0.5 - 0.30 * s)); g.lineTo(x + w * 0.10 * s, h / 2); g.lineTo(x, h * (0.5 + 0.30 * s)); g.fill(); }
    for (let i = 0; i < 4; i++) for (const y of [0.24, 0.76]) { g.fillStyle = "#6b4a36"; g.beginPath(); g.ellipse(w * i / 4, h * y, w * 0.022, h * 0.045, 0, 0, 6.3); g.fill(); if (!i) { g.beginPath(); g.ellipse(w, h * y, w * 0.022, h * 0.045, 0, 0, 6.3); g.fill(); } }
    const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0.2, "rgba(150,132,108,0)"); q.addColorStop(0.5, "rgba(150,132,108,.34)"); q.addColorStop(0.8, "rgba(150,132,108,0)"); g.fillStyle = q; g.fillRect(0, 0, w, h);     // walked thin down the middle
    for (let y = 0; y < h; y += 2) fill(`rgba(0,0,0,${rnd() * 0.18})`, 0, y, w, 1);
  });
  mottle(g, S, 9, 0.35, "soft-light", rnd, 30, 220);
  cell("lake", (w, h) => {                // a brown landscape nobody has looked at in years
    const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, "#4b4436"); q.addColorStop(0.45, "#8d7a56"); q.addColorStop(0.55, "#6c5f45"); q.addColorStop(1, "#231f18"); g.fillStyle = q; g.fillRect(0, 0, w, h);
    g.fillStyle = "#3a3529"; g.beginPath(); g.moveTo(0, h * 0.56); for (let i = 0; i <= 20; i++) g.lineTo(w * i / 20, h * (0.50 - 0.05 * Math.sin(i * 0.9) - 0.03 * rnd())); g.lineTo(w, h * 0.58); g.fill();
    for (const [x, s] of [[0.14, 1], [0.24, 0.75], [0.86, 1.15]]) { g.strokeStyle = "#16130e"; g.lineWidth = w * 0.014 * s; g.beginPath(); g.moveTo(w * x, h * 0.86); g.lineTo(w * (x + 0.015), h * (0.86 - 0.5 * s)); g.stroke(); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(24,21,15,${0.3 + rnd() * 0.4})`; g.beginPath(); g.ellipse(w * (x + (rnd() - 0.5) * 0.16 * s), h * (0.44 - 0.22 * s + rnd() * 0.30 * s), w * 0.022, w * 0.014, rnd() * 3, 0, 6.3); g.fill(); } }
    for (let i = 0; i < 26; i++) fill(`rgba(196,172,124,${rnd() * 0.16})`, w * rnd(), h * (0.58 + 0.3 * rnd()), w * (0.04 + 0.12 * rnd()), h * 0.005);
  });
  [["photo1", 0], ["photo2", 1], ["photo3", 2]].forEach(([k, i]) => cell(k, (w, h) => {
    fill("#b3a585", 0, 0, w, h); fill("#5c5240", w * 0.13, h * 0.11, w * 0.74, h * 0.72); fill("#7d7058", w * 0.13, h * 0.11, w * 0.74, h * 0.38);
    g.fillStyle = "#2f2a21"; if (i === 1) { g.fillRect(w * 0.30, h * 0.36, w * 0.40, h * 0.34); g.beginPath(); g.moveTo(w * 0.25, h * 0.37); g.lineTo(w * 0.5, h * 0.22); g.lineTo(w * 0.75, h * 0.37); g.fill(); }
    else for (let p = 0; p < 3 + i; p++) { const x = w * (0.28 + p * (0.44 / (2 + i))), s = 0.8 + 0.3 * ((p * 5) % 3) / 2; g.beginPath(); g.ellipse(x, h * (0.52 - 0.03 * s), w * 0.028, w * 0.034, 0, 0, 6.3); g.fill(); g.fillRect(x - w * 0.04, h * 0.545, w * 0.08, h * 0.26 * s); }
  }));
  cell("clock", (w, h) => {
    fill("#c9bfa4", 0, 0, w, h); g.translate(w / 2, h / 2); g.strokeStyle = g.fillStyle = "#1d1a16";
    for (let i = 0; i < 60; i++) { g.save(); g.rotate(i * 0.10472); g.fillRect(-w * (i % 5 ? 0.003 : 0.009), -h * 0.44, w * (i % 5 ? 0.006 : 0.018), h * (i % 5 ? 0.03 : 0.075)); g.restore(); }
    for (const [an, l, lw] of [[1.70, 0.24, 0.026], [0.87, 0.36, 0.016]]) { g.save(); g.rotate(an); g.fillRect(-w * lw / 2, -h * l, w * lw, h * (l + 0.05)); g.restore(); }      // ten past three
    g.beginPath(); g.arc(0, 0, w * 0.022, 0, 6.3); g.fill();
  });
  cell("page", (w, h) => { fill("#b9ae93", 0, 0, w, h); for (let i = 2; i < 24; i++) fill("rgba(40,34,28,.55)", w * 0.12, h * i / 26, w * (0.55 + 0.2 * rnd()), h * 0.010); });
  cell("bare", (w, h) => { fill("#8f8570", 0, 0, w, h); });
  mottle(g, S, 21, 0.25, "soft-light", rnd, 30, 220); mottle(g, S, 256, 0.22, "soft-light", rnd);
  return { map: g };
});

// ---------- The same rooms, lived in today (ctx.place "bedroom") ----------
// Pale oak boards, painted walls, clean linen: light and nearly plain, since
// the part's own colour multiplies them. Each has a name of its own in the
// store, so changing the look never hands back the old house's sheet.
const oakMaps = () => onceEach("home-boards", (low) => {
  const S = low ? 512 : 1024, u = S / 1024, rnd = seeded(43), a = pad(S), h = pad(S), r = halfPad(S), N = 15, bw = S / N;
  h.fillStyle = "#b0b0b0"; h.fillRect(0, 0, S, S); r.fillStyle = "#a6a6a6"; r.fillRect(0, 0, S, S);
  for (let i = 0; i < N; i++) {
    const x0 = i * bw, joint = (0.12 + 0.76 * rnd()) * S;
    for (const [y0, y1] of [[0, joint], [joint, S]]) {
      const v = 0.93 + rnd() * 0.11, w = rnd() * 8; a.save(); a.beginPath(); a.rect(x0, y0, bw, y1 - y0); a.clip(); a.fillStyle = `rgb(${212 * v},${184 * v - w * 0.4},${148 * v - w})`; a.fillRect(x0, y0, bw, y1 - y0);
      for (let k = 0; k < (low ? 14 : 26); k++) { const gx = x0 + rnd() * bw, ph = rnd() * 6, am = (0.6 + rnd() * 2) * u; a.strokeStyle = rnd() < 0.7 ? `rgba(134,96,58,${0.05 + rnd() * 0.13})` : `rgba(248,230,200,${rnd() * 0.16})`; a.lineWidth = (0.5 + rnd() * 1.5) * u; a.beginPath(); for (let q = 0; q <= 16; q++) a.lineTo(gx + Math.sin(q * 0.785 + ph) * am, q / 16 * S); a.stroke(); }
      a.restore();
    }
    for (const [g, c, wd] of [[a, "rgba(92,64,40,.55)", 1.6], [h, "#5a5a5a", 2]]) { g.fillStyle = c; g.fillRect(x0, 0, wd * u, S); g.fillRect(x0, joint, bw, wd * u); }
  }
  mottle(a, S, 6, 0.10, "soft-light", rnd, 60, 200); mottle(r, S, 24, 0.20, "soft-light", rnd);
  return { map: a, normalMap: reliefMap(h, S, 0.010), roughnessMap: r };
});
// Emulsion off a roller on the walls; satin on the doors and trim.
const wallMaps = () => onceEach("home-wall", (low) => {
  const S = low ? 128 : 256, rnd = seeded(29), a = pad(S), h = pad(S), r = pad(S / 2);
  a.fillStyle = "#f3f1ec"; a.fillRect(0, 0, S, S); h.fillStyle = "#808080"; h.fillRect(0, 0, S, S); r.fillStyle = "#ebebeb"; r.fillRect(0, 0, S / 2, S / 2);
  mottle(a, S, 5, 0.06, "soft-light", rnd, 60, 200); mottle(h, S, 128, 0.22, "soft-light", rnd); mottle(h, S, 48, 0.16, "soft-light", rnd);
  return { map: a, normalMap: reliefMap(h, S, 0.005), roughnessMap: r };
});
const satinMaps = () => onceEach("home-satin", (low) => { const S = low ? 64 : 128, rnd = seeded(31), a = pad(S), h = pad(S); a.fillStyle = "#f5f3ee"; a.fillRect(0, 0, S, S); h.fillStyle = "#808080"; h.fillRect(0, 0, S, S); mottle(h, S, 24, 0.10, "soft-light", rnd); return { map: a, normalMap: reliefMap(h, S, 0.006) }; });
const grainMaps = () => onceEach("home-wood", (low) => {
  const S = low ? 256 : 512, u = S / 512, rnd = seeded(17), a = pad(S), h = pad(S), r = pad(S / 2);
  a.fillStyle = "#ebe3d6"; a.fillRect(0, 0, S, S); h.fillStyle = "#a0a0a0"; h.fillRect(0, 0, S, S); r.fillStyle = "#a8a8a8"; r.fillRect(0, 0, S / 2, S / 2);
  for (let k = 0; k < 150; k++) { const x = rnd() * S, ph = rnd() * 6, am = (1 + rnd() * 4) * u, al = 0.03 + rnd() * 0.10; for (const g of [a, h]) { g.strokeStyle = `rgba(116,80,46,${al})`; g.lineWidth = (0.5 + rnd() * 1.6) * u; g.beginPath(); for (let q = 0; q <= 12; q++) g.lineTo(x + Math.sin(q / 12 * 6.283 + ph) * am, q / 12 * S); g.stroke(); } }
  return { map: a, normalMap: reliefMap(h, S, 0.006), roughnessMap: r };
});
const linenMaps = () => onceEach("home-cloth", (low) => {
  const S = low ? 256 : 512, u = S / 512, rnd = seeded(67), a = pad(S), h = pad(S);
  a.fillStyle = "#efece6"; a.fillRect(0, 0, S, S); h.fillStyle = "#909090"; h.fillRect(0, 0, S, S);
  for (let k = 0; k < S; k += 4) { h.fillStyle = `rgba(0,0,0,${0.08 + rnd() * 0.12})`; h.fillRect(0, k, S, 2); h.fillStyle = `rgba(255,255,255,${0.05 + rnd() * 0.10})`; h.fillRect(k, 0, 2, S); a.fillStyle = `rgba(90,80,66,${rnd() * 0.05})`; a.fillRect(0, k, S, 2); a.fillStyle = `rgba(255,255,255,${rnd() * 0.08})`; a.fillRect(k, 0, 2, S); }
  for (let i = 0; i < 8; i++) { const x = rnd() * S, y = rnd() * S, an = rnd() * 6.28, l = (60 + rnd() * 160) * u, wd = (12 + rnd() * 22) * u; for (const o of [-1, 1]) { h.strokeStyle = o > 0 ? "rgba(255,255,255,.06)" : "rgba(0,0,0,.07)"; h.lineWidth = wd; h.lineCap = "round"; h.beginPath(); h.moveTo(x + o * wd * 0.4, y); h.lineTo(x + Math.cos(an) * l + o * wd * 0.4, y + Math.sin(an) * l); h.stroke(); } }
  return { map: a, normalMap: reliefMap(h, S, 0.012) };
});
const homeArt = () => onceEach("home-art", (low) => {
  const S = low ? 512 : 1024, rnd = seeded(6), g = pad(S), fill = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const cell = (k, paint) => { const [a, b, u, v] = ART[k]; g.save(); g.beginPath(); g.rect(a * S, b * S, (u - a) * S, (v - b) * S); g.clip(); g.translate(a * S, b * S); paint((u - a) * S, (v - b) * S); g.restore(); };
  fill("#d8d2c6", 0, 0, S, S);
  const weave = (w, h) => { for (let y = 0; y < h; y += 2) fill(`rgba(70,60,50,${rnd() * 0.10})`, 0, y, w, 1); };
  cell("rug", (w, h) => { fill("#e4dccd", 0, 0, w, h); for (const [k, c] of [[0.035, "#7f9aa6"], [0.075, "#c98f63"]]) { g.strokeStyle = c; g.lineWidth = h * 0.018; g.strokeRect(w * k, h * k * 1.45, w * (1 - 2 * k), h * (1 - 2.9 * k)); } g.lineWidth = h * 0.012; for (let i = -6; i < 16; i++) for (const s of [1, -1]) { g.strokeStyle = "rgba(127,154,166,.55)"; g.save(); g.beginPath(); g.rect(w * 0.11, h * 0.16, w * 0.78, h * 0.68); g.clip(); g.beginPath(); g.moveTo(w * i / 10, s > 0 ? 0 : h); g.lineTo(w * i / 10 + h, s > 0 ? h : 0); g.stroke(); g.restore(); } weave(w, h); });
  cell("runner", (w, h) => { fill("#d9d0c0", 0, 0, w, h); for (const y of [0.07, 0.89]) fill("#6f8c98", 0, h * y, w, h * 0.04); for (const y of [0.14, 0.84]) fill("#c98f63", 0, h * y, w, h * 0.018); for (let i = 0; i < 16; i++) { g.strokeStyle = "rgba(111,140,152,.45)"; g.lineWidth = h * 0.02; g.beginPath(); g.moveTo(w * i / 16, h * 0.32); g.lineTo(w * (i + 0.5) / 16, h * 0.5); g.lineTo(w * i / 16, h * 0.68); g.stroke(); } weave(w, h); });
  cell("lake", (w, h) => {                // a bay in the morning, painted loosely
    fill("#f7f3ea", 0, 0, w, h); const X = w * 0.09, Y = h * 0.11, W = w * 0.82, H = h * 0.78; g.beginPath(); g.rect(X, Y, W, H); g.clip(); const q = g.createLinearGradient(0, Y, 0, Y + H); q.addColorStop(0, "#a9d0e2"); q.addColorStop(0.5, "#f0e2c4"); q.addColorStop(0.52, "#6fa9b8"); q.addColorStop(1, "#3f8496"); fill(q, X, Y, W, H);
    for (const [y, c, a, p] of [[0.50, "#8fb0a6", 0.10, 1], [0.53, "#6f9a7c", 0.07, 2.6]]) { g.fillStyle = c; g.beginPath(); g.moveTo(X, Y + H * 0.54); for (let i = 0; i <= 24; i++) g.lineTo(X + W * i / 24, Y + H * (y - a * Math.max(0, Math.sin(i * 0.22 + p)))); g.lineTo(X + W, Y + H * 0.54); g.fill(); }
    g.fillStyle = "#f3dfae"; g.beginPath(); g.moveTo(X, Y + H); g.quadraticCurveTo(X + W * 0.35, Y + H * 0.72, X + W * 0.75, Y + H); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(X + W * 0.62, Y + H * 0.64); g.lineTo(X + W * 0.62, Y + H * 0.42); g.lineTo(X + W * 0.70, Y + H * 0.64); g.fill(); fill("#b4573c", X + W * 0.58, Y + H * 0.65, W * 0.13, H * 0.025);
    for (let i = 0; i < 40; i++) fill(`rgba(255,255,255,${rnd() * 0.35})`, X + W * rnd(), Y + H * (0.56 + 0.4 * rnd()), W * (0.02 + 0.07 * rnd()), h * 0.006);
  });
  [["photo1", 0], ["photo2", 1], ["photo3", 2]].forEach(([k, i]) => cell(k, (w, h) => {
    fill("#faf8f3", 0, 0, w, h); const X = w * 0.13, Y = h * 0.11, W = w * 0.74, H = h * 0.72; g.beginPath(); g.rect(X, Y, W, H); g.clip(); fill(["#a9d3e6", "#bfe0ee", "#f0d9b0"][i], X, Y, W, H); fill(["#7fae6a", "#8dba74", "#e2c08c"][i], X, Y + H * 0.62, W, H * 0.4);
    if (i === 1) { fill("#f2ece0", X + W * 0.25, Y + H * 0.38, W * 0.5, H * 0.34); g.fillStyle = "#b9583e"; g.beginPath(); g.moveTo(X + W * 0.18, Y + H * 0.40); g.lineTo(X + W * 0.5, Y + H * 0.18); g.lineTo(X + W * 0.82, Y + H * 0.40); g.fill(); fill("#4f7f8f", X + W * 0.43, Y + H * 0.52, W * 0.14, H * 0.2); }
    else for (let p = 0; p < 3 + (i >> 1); p++) { const x = w * (0.30 + p * (0.40 / (2 + (i >> 1)))), s = [1, 0.96, 0.7, 0.85][p]; g.fillStyle = ["#e9b48e", "#c98d66", "#efc2a0", "#d6a27c"][p]; g.beginPath(); g.ellipse(x, h * (0.64 - 0.22 * s), w * 0.036, w * 0.044, 0, 0, 6.3); g.fill(); g.fillStyle = ["#d2694e", "#3f7f97", "#eec25a", "#5f9a6d"][p]; g.beginPath(); g.ellipse(x, h * (0.72 - 0.10 * s), w * 0.058, h * 0.15 * s, 0, 0, 6.3); g.fill(); }
  }));
  cell("clock", (w, h) => {
    fill("#fbfaf6", 0, 0, w, h); g.translate(w / 2, h / 2); g.fillStyle = "#2b2d30"; for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * 0.5236); g.fillRect(-w * 0.008, -h * 0.44, w * 0.016, h * (i % 3 ? 0.05 : 0.09)); g.restore(); }
    for (const [an, l, lw] of [[5.02, 0.24, 0.030], [3.67, 0.36, 0.018]]) { g.save(); g.rotate(an); g.fillRect(-w * lw / 2, -h * l, w * lw, h * (l + 0.05)); g.restore(); } g.fillStyle = "#c8643f"; g.beginPath(); g.arc(0, 0, w * 0.022, 0, 6.3); g.fill();      // twenty-five to ten
  });
  cell("page", (w, h) => { fill("#f8f6f0", 0, 0, w, h); for (let i = 2; i < 24; i++) fill("rgba(60,64,72,.45)", w * 0.12, h * i / 26, w * (0.55 + 0.2 * rnd()), h * 0.010); });
  cell("bare", (w, h) => { fill("#ffffff", 0, 0, w, h); });
  return { map: g };
});
// The street outside at bedtime: a clear blue night, a neighbour's lit
// windows, a leafy tree. One small branch reaches the glass: it is what taps.
function homeSky(g, S, rung) {
  const k = S / 256, rn = seeded(88), last = rung === 4, hall = rung === 3, q = g.createLinearGradient(0, 0, 0, S * 0.8), blob = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x * k, y * k, r * k, 0, 6.3); g.fill(); };
  [[0, "#1c2c50"], [0.6, "#33507c"], [1, "#6a7f9c"]].forEach(([t, c]) => q.addColorStop(t, last ? ["#141b2c", "#1a2438", "#222c40"][Math.round(t * 1.4)] : c)); g.fillStyle = q; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 46; i++) blob(rn() * 256, rn() * 130, 0.35 + rn() * 0.5, `rgba(236,242,255,${0.25 + rn() * 0.6})`);
  if (rung === 2) { const m = g.createRadialGradient(74 * k, 66 * k, 2, 74 * k, 66 * k, 60 * k); m.addColorStop(0, "rgba(214,226,250,.55)"); m.addColorStop(1, "rgba(160,184,230,0)"); g.fillStyle = m; g.fillRect(0, 0, S, S); blob(74, 66, 9, "#f3f0e2"); }
  g.fillStyle = last ? "#0d121b" : "#182338"; g.beginPath(); for (const [x, y] of [[20, 256], [20, 176], [78, 142], [136, 176], [136, 256]]) g.lineTo(x * k, y * k); g.fill(); g.fillRect(150 * k, 190 * k, 110 * k, 70 * k); g.fillRect(100 * k, 144 * k, 10 * k, 20 * k);
  if (!last) for (const [x, y] of [[44, 186], [96, 186], [44, 216]]) { g.fillStyle = "#ffcf86"; g.fillRect(x * k, y * k, 16 * k, 18 * k); g.fillStyle = "#6a5236"; g.fillRect((x + 7.4) * k, y * k, 1.3 * k, 18 * k); g.fillRect(x * k, (y + 8) * k, 16 * k, 1.3 * k); }
  if (hall) { const m = g.createRadialGradient(150 * k, 118 * k, 0, 150 * k, 118 * k, 70 * k); [[0, "rgba(255,238,200,1)"], [0.06, "rgba(255,214,150,.9)"], [0.3, "rgba(255,196,120,.25)"], [1, "rgba(255,190,110,0)"]].forEach((s) => m.addColorStop(...s)); g.fillStyle = m; g.fillRect(0, 0, S, S); g.fillStyle = "#1b2230"; g.fillRect(149 * k, 122 * k, 2 * k, 130 * k); }
  const leaf = last ? ["#0f1512", "#121a15"] : ["#1b3230", "#234039", "#2b4c40"]; for (let i = 0; i < 420; i++) { const an = rn() * 6.3, r = Math.sqrt(rn()) * 42; blob(214 + Math.cos(an) * r * 1.15, 172 + Math.sin(an) * r, 1.4 + rn() * 3, leaf[i % leaf.length]); } g.fillStyle = leaf[0]; g.fillRect(210 * k, 200 * k, 7 * k, 56 * k);
  g.strokeStyle = leaf[0]; g.lineWidth = 2 * k; g.beginPath(); g.moveTo(236 * k, 100 * k); g.quadraticCurveTo(206 * k, 98 * k, 178 * k, 112 * k); g.stroke(); for (let i = 0; i < 15; i++) { g.fillStyle = leaf[i % leaf.length]; const t = i / 14; g.beginPath(); g.ellipse((180 + t * 56) * k, (111 - 12 * t + (i % 2 ? -5 : 5)) * k, 5.6 * k, 2.9 * k, (i % 2 ? -0.9 : 0.9), 0, 6.3); g.fill(); }
}
// What the old house's own parts are painted today (doors, skirting, stairs):
// old colour, new one.
const REPAINT = new Map([[0x9b917b, 0xece8e0], [0x8d836e, 0xe6e2d9], [0x9a917d, 0xf0ede6], [0x81775f, 0xe3dfd6], [0xa89e87, 0xf0ede6], [0x5a5344, 0xeae6de], [0x6a614f, 0xf0ede6], [0x3a362e, 0xd9d4ca], [0x2a1f16, 0xcdb594], [0xa1977f, 0xf0ede6], [0x6e654f, 0xdedad0], [0x8c826c, 0xf2efe9], [0x8d8571, 0xf4f3ef], [0xb9b2a4, 0xf7f5f0]]);

// The light baked into the vertices, kept per layout and tier (see bake()).
const _bakes = new Map();

// ---------- The dark: "The House at Night" ----------
// An upstairs bedroom in an old house (and, on rung 4, the landing outside
// it). Nothing hides in it: the old scene grew red-eyed "lurkers" that crept
// at you until you shone a light on them — the fear's own story, played
// straight. What frightens here is what frightens in any house: an overcoat
// under a hat on its peg, clothes on a chair, a shape under a blanket, a
// wardrobe door that won't stay shut, a doorway with nothing in it but black.
// Each one is built to be somebody in the dark and to be plainly itself the
// moment a light or a hand reaches it — finding that out IS the exercise, so
// nothing ever moves toward you and nothing is ever more than it is. The
// flashlight and the match still work, and they're what they are in real
// life: relief that teaches nothing (a safety behaviour) — the coach says so.
function setupDark(scene, camera, level, levelIdx, ctx) {
  const rung = Math.max(0, Math.min(4, levelIdx || 0));
  const V = ctx || sceneContext("dark", levelIdx, false);
  const hall = rung === 3;
  // The everyday look: the same two places, in a home somebody keeps nicely.
  const HOME = V.place === "bedroom";
  const add = (o) => { scene.add(o); return o; };
  const r = scene.userData && scene.userData.renderer;
  if (r) r.toneMappingExposure = 1.15;
  scene.background = new THREE.Color(0x000001);
  scene.fog = null;
  let calmMotion = false;
  try { calmMotion = localStorage.getItem("fobia.reducedMotion") === "1" || !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch {}

  // ---- Shell ----
  // Bedroom: x −2.2…2.2, z −2.8…2.6, floor y −1, ceiling y 1.6. The landing
  // (rung 4): x −0.8…0.8, z −6.2…2.0, with the stairwell open on its right.
  const LOW = sceneQuality() === "low";
  const R = hall ? { x0: -0.8, x1: 0.8, z0: -6.2, z1: 2.0, top: 1.5 } : { x0: -2.2, x1: 2.2, z0: -2.8, z1: 2.6, top: 1.6 };
  const W = R.x1 - R.x0, D = R.z1 - R.z0, CX = (R.x0 + R.x1) / 2, CZ = (R.z0 + R.z1) / 2;
  const WIN = hall ? { cx: 0, cy: 0.55, hw: 0.35, hh: 0.45 } : { cx: 0.55, cy: 0.5, hw: 0.62, hh: 0.66 };
  const DOOR = { cx: hall ? 0 : 0.2, hw: 0.43, top: 1.03 };
  const STAIR = { z0: -1.45, z1: 0.62, x1: 1.72 };        // the well beside the landing

  // ---- What the dark does to a surface ----
  // One set of uniforms for everything the house is made of.
  //   uNight  colour drains out of things (a light in the room gives it back)
  //   uSky    the window, as a lamp: how much of it each vertex can see is
  //           baked (aBake.y), so its light falls off across the room and
  //           stops behind furniture without costing a light or a shadow map
  //   uLine   the same for the strip under a door (aBake.z)
  //   uEig    the grain and slow blotches an eye makes of its own when there
  //           is almost nothing to see
  //   uFovea  …and its blind middle: at night you see best what you don't
  //           look straight at
  //   uCar    headlights in the street, cast through the window's own shape
  const U = {
    uNight: { value: 0 }, uSky: { value: new THREE.Color(0, 0, 0) }, uLine: { value: new THREE.Color(0, 0, 0) }, uEig: { value: 0 }, uFovea: { value: 0 }, uT: { value: 0 },
    uCar: { value: new THREE.Vector4(0, 0, -14, 0) }, uWin: { value: new THREE.Vector4(WIN.cx, WIN.cy, WIN.hw, WIN.hh) }, uWinZ: { value: R.z0 }, uBar: { value: 1 },
    uOccA: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uOccB: { value: [new THREE.Vector3(-1, -1, -1), new THREE.Vector3(-1, -1, -1)] },
    uDraft: { value: 0 }, uLift: { value: 0 },
  };
  // Light out of the open ends of the lamp shade, soft at the edge as a real
  // bulb's is. The lamp is the first point light of the only rung that has it.
  const SHADE_GLSL = `getPointLightInfo( pointLight, geometryPosition, directLight );
		#if UNROLLED_LOOP_INDEX == 0
		{ float up = normalize(vAt - vec3(-0.575, -0.205, -2.55)).y; directLight.color *= vec3(1.0) + vec3(3.1, 3.4, 3.8) * (smoothstep(0.52, 0.90, up) + 1.2 * smoothstep(0.22, 0.70, -up)); }
		#endif`;
  const matte = (o, cloth = 0) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = "attribute vec3 aBake; varying vec3 vBake; varying vec3 vAt; uniform float uDraft, uT;\n" + sh.vertexShader
        .replace("#include <begin_vertex>", `#include <begin_vertex>${cloth ? `
          { float hang = clamp(0.5 - position.y / ${cloth.toFixed(2)}, 0.0, 1.0); hang *= hang;      // free at the hem, held at the rail
            transformed.z += uDraft * hang * (0.055 + 0.045 * sin(uT * 0.9 + position.x * 5.0) + 0.02 * sin(uT * 1.7 + position.x * 11.0));
            transformed.x += uDraft * hang * 0.02 * sin(uT * 0.7 + 1.3); }` : ""}`)
        .replace("#include <project_vertex>", `#include <project_vertex>
          vBake = aBake; vAt = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      sh.fragmentShader = `
        uniform float uLift, uNight, uEig, uFovea, uT, uWinZ, uBar; uniform vec3 uSky, uLine, uOccA[2], uOccB[2]; uniform vec4 uCar, uWin;
        varying vec3 vBake; varying vec3 vAt;
        float nHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float nSoft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(nHash(i), nHash(i + vec2(1.0, 0.0)), f.x), mix(nHash(i + vec2(0.0, 1.0)), nHash(i + vec2(1.0, 1.0)), f.x), f.y); }
        ` + sh.fragmentShader
        .replace("#include <color_fragment>", `#include <color_fragment>
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.24, 0.62, 0.14))), uNight);`)
        .replace("#include <lights_fragment_begin>", rung === 0 ? THREE.ShaderChunk.lights_fragment_begin.replace("getPointLightInfo( pointLight, geometryPosition, directLight );", SHADE_GLSL) : "#include <lights_fragment_begin>")
        .replace("#include <lights_fragment_end>", `#if defined( RE_IndirectDiffuse )
          irradiance = irradiance * vBake.x + uSky * vBake.y + uLine * vBake.z;
          if (uEig > 0.0) {
            vec2 sc = vViewPosition.xy / max(0.05, vViewPosition.z);
            float n = nSoft(sc * 6.0 + vec2(uT * 0.13, -uT * 0.08)) * 0.6 + nSoft(sc * 17.0 + vec2(-uT * 0.21, uT * 0.10)) * 0.4;
            irradiance *= (1.0 + uEig * (n - 0.5) * 2.0) * (1.0 - uFovea * (1.0 - smoothstep(0.04, 0.36, length(sc))));
          }
          if (uCar.w > 0.0) {
            vec3 toCar = uCar.xyz - vAt; float k = (uWinZ - vAt.z) / toCar.z;
            vec2 q = abs(vAt.xy + toCar.xy * k - uWin.xy);
            float m = (1.0 - smoothstep(uWin.z - 0.045, uWin.z + 0.02, q.x)) * (1.0 - smoothstep(uWin.w - 0.045, uWin.w + 0.02, q.y));
            m *= mix(1.0, smoothstep(0.008, 0.040, q.x) * smoothstep(0.008, 0.040, q.y), uBar);
            if (m > 0.0) {
              for (int i = 0; i < 2; i++) { vec3 a = (uOccA[i] - vAt) / toCar, b = (uOccB[i] - vAt) / toCar, lo = min(a, b), hi = max(a, b); float n0 = max(lo.x, max(lo.y, lo.z)), n1 = min(hi.x, min(hi.y, hi.z)); if (n0 < n1 && n0 > 0.002) m = 0.0; }
              irradiance += vec3(1.0, 0.93, 0.80) * uCar.w * m * max(0.0, dot(inverseTransformDirection(normal, viewMatrix), normalize(toCar)));
            }
          }
          #endif
          #include <lights_fragment_end>`)
        // The fear grade takes an eighth of the range off the bottom of the
        // picture at full alarm — in this room, the whole picture. Most of
        // that is put back here, so fear narrows the view without ending it.
        .replace("#include <tonemapping_fragment>", "gl_FragColor.rgb += uLift;\n#include <tonemapping_fragment>")
        // No post chain on the low tier to add the grain that hides banding.
        .replace("#include <dithering_fragment>", LOW ? `#include <dithering_fragment>
          { vec2 g = gl_FragCoord.xy + floor(uT * 12.0) * vec2(17.0, 31.0); gl_FragColor.rgb += (nHash(g) + nHash(g + 57.3) - 1.0) * 0.016; }` : "#include <dithering_fragment>");
    };
    m.customProgramCacheKey = () => "house" + LOW + (rung === 0) + cloth.toFixed(2);
    return m;
  };

  // ---- Kit ----
  // The house is built out of many small parts and drawn as one mesh per
  // material: colour lives in the vertices. Collision is separate (solid()),
  // and so is what stops light in the bake (shade()).
  const rnd = seeded(hall ? 1201 : 1187);
  const [board, paper, wood, paint, cloth, art] = (HOME ? HOME_MAPS : OLD_MAPS).map((bake) => bake());
  if (HOME) for (const t of [paper.map, paper.normalMap, paper.roughnessMap]) t.repeat.set(5, 5);
  board.map.repeat.set(1 / 2.4, 1 / 2.4); board.normalMap.repeat.copy(board.map.repeat); board.roughnessMap.repeat.copy(board.map.repeat);
  const M = {
    floor: matte({ ...board, vertexColors: true, roughness: HOME ? 0.8 : 1, normalScale: new THREE.Vector2(1.1, 1.1) }),
    paper: matte({ ...paper, vertexColors: true, roughness: 1 }),
    wood: matte({ ...wood, vertexColors: true, roughness: 0.95 }),
    paint: matte({ ...paint, vertexColors: true, roughness: 0.55 }),
    cloth: matte({ ...cloth, vertexColors: true, roughness: 0.98, side: THREE.DoubleSide }),
    plain: matte({ vertexColors: true, roughness: 0.5 }),
    art: matte({ map: art.map, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }),
  };
  const TILE = { wood: [0.36, 0.95], paint: [0.9, 0.9], cloth: [0.5, 0.5], plain: [1, 1], floor: [1, 1] };
  const bins = new Map(), _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _one = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _col = new THREE.Color();
  let frame = null;                       // the group the next parts belong to
  const at = (x, y, z, ry = 0) => { frame = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); };
  const then = (x, y, z, ry = 0) => { const f = frame.clone(); frame.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)); return () => { frame = f; }; };
  const room0 = () => { frame = null; };
  const _bb = new THREE.Box3(), _sz = new THREE.Vector3();
  // Texture coordinates in metres, grain along the part's longest side.
  function mapPart(geo, mat) {
    const [tu, tv] = TILE[mat] || [1, 1], u = geo.attributes.uv, p = geo.attributes.position, ou = rnd() * 7, ov = rnd() * 7;
    _bb.setFromBufferAttribute(p); _bb.getSize(_sz);
    if (geo.type === "BoxGeometry") {
      const s = [_sz.x, _sz.y, _sz.z], grain = s.indexOf(Math.max(...s)), g = geo.parameters, a = (g.widthSegments || 1) + 1, b = (g.heightSegments || 1) + 1, c = (g.depthSegments || 1) + 1;
      const faces = [[0, c * b], [0, c * b], [1, a * c], [1, a * c], [2, a * b], [2, a * b]];
      let i = 0;
      for (const [n, count] of faces) {
        let vA = n === 1 ? 2 : 1, uA = n === 0 ? 2 : 0;
        if (grain === uA) { const t = uA; uA = vA; vA = t; }
        for (const e = i + count; i < e; i++) u.setXY(i, p.getComponent(i, uA) / tu + ou, p.getComponent(i, vA) / tv + ov);
      }
    } else {
      const flat = geo.type === "PlaneGeometry" ? 1 : 3.14, su = flat * Math.max(_sz.x, _sz.z), sv = Math.max(_sz.y, flat === 1 ? _sz.z : 0.02);
      for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * su / tu + ou, u.getY(i) * sv / tv + ov);
    }
  }
  const put = (mat, geo, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    if (HOME) hex = REPAINT.get(hex) ?? hex;
    if (!geo.index) { const n = geo.attributes.position.count, ix = []; for (let i = 0; i < n; i++) ix.push(i); geo.setIndex(ix); }
    if (!geo.userData.mapped && mat !== "plain") mapPart(geo, mat);
    for (const k of Object.keys(geo.attributes)) if (!/^(position|normal|uv|color)$/.test(k)) geo.deleteAttribute(k);
    geo.applyMatrix4(_m4.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _one));
    if (frame) geo.applyMatrix4(frame);
    if (!geo.attributes.color) {
      _col.set(hex); const k = 0.93 + rnd() * 0.14, n = geo.attributes.position.count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { col[i * 3] = _col.r * k; col[i * 3 + 1] = _col.g * k; col[i * 3 + 2] = _col.b * k; }
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    }
    geo.morphAttributes = {}; geo.userData = {};
    if (!bins.has(mat)) bins.set(mat, []);
    bins.get(mat).push(geo);
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (r0, r1, h, n = 14, open = false) => new THREE.CylinderGeometry(r0, r1, h, LOW ? Math.min(n, 9) : n, 1, open);
  const ball = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, LOW ? 9 : 16, LOW ? 7 : 11).scale(sx, sy, sz);
  const tube = (pts, rad, n = 14, k = 9) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), LOW ? Math.ceil(n * 0.6) : n, rad, LOW ? 6 : k);
  // A picture from the sheet on a w×h plane.
  const pic = (k, w, h, sg = 1) => { const g = new THREE.PlaneGeometry(w, h, sg, sg), u = g.attributes.uv, [a, b, c, d2] = ART[k]; for (let i = 0; i < u.count; i++) u.setXY(i, a + (c - a) * u.getX(i), 1 - d2 + (d2 - b) * u.getY(i)); g.userData.mapped = true; return g; };
  // Rounded box: a subdivided box whose corners are pulled onto a radius.
  const rbox = (w, h, d, rad, seg = 4) => {
    if (LOW) seg = Math.min(seg, 2);
    const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
    const p = g.attributes.position, v = new THREE.Vector3(), inner = new THREE.Vector3();
    const hx = w / 2 - rad, hy = h / 2 - rad, hz = d / 2 - rad, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      inner.set(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
      v.sub(inner); if (v.lengthSq() > 1e-9) { v.normalize(); n.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(rad); }
      p.setXYZ(i, inner.x + v.x, inner.y + v.y, inner.z + v.z);
    }
    return g;
  };
  const bend = (g, fn) => { const p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };
  const solid = (w, h, d, x, y, z, ry = 0) => { const m = add(new THREE.Mesh(box(w, h, d), M.plain)); m.position.set(x, y, z); m.rotation.y = ry; m.visible = false; m.userData.noPick = true; };
  const mesh = (geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; m.userData.noCollide = m.userData.house = true; return m; };
  const [WOOD, WOOD_D, OAK, TRIM, BRASS, IRON] = HOME ? [0xcfa674, 0xbf9361, 0xcaa172, 0xf4f1ea, 0xb99a62, 0x55585a] : [0x6a4a30, 0x3f2a1b, 0x7c6044, 0xbdb39a, 0x6f5a33, 0x24211e];

  // What blocks the light in the bake: a few boxes, in world space.
  const occ = [];
  const shade = (x0, y0, z0, x1, y1, z1) => occ.push([Math.min(x0, x1), y0, Math.min(z0, z1), Math.max(x0, x1), y1, Math.max(z0, z1)]);
  const lineAt = [];                      // [x, z, nx, nz]: points along the lit gap under a door
  // How open each vertex is (x), how much window it sees (y) and how much of
  // the strip of light under the door (z). Ray against box, a few rays each:
  // ~20 ms here, once per layout and tier, then kept.
  const RAYS = (() => { const o = [], n = LOW ? 9 : 12; for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, a = i * 2.39996, s = Math.sqrt(u); o.push([s * Math.cos(a), s * Math.sin(a), Math.sqrt(1 - u)]); } return o; })();
  const hits = (ox, oy, oz, dx, dy, dz, far) => {
    let best = far;
    for (const b of occ) {
      const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
      let a = (b[0] - ox) * ix, c = (b[3] - ox) * ix, lo = Math.min(a, c), hi = Math.max(a, c);
      a = (b[1] - oy) * iy; c = (b[4] - oy) * iy; lo = Math.max(lo, Math.min(a, c)); hi = Math.min(hi, Math.max(a, c));
      a = (b[2] - oz) * iz; c = (b[5] - oz) * iz; lo = Math.max(lo, Math.min(a, c)); hi = Math.min(hi, Math.max(a, c));
      if (lo < hi && lo > 1e-3 && lo < best) best = lo;
    }
    return best;
  };
  function bake(m, name) {
    const g = m.geometry, p = g.attributes.position, nn = g.attributes.normal, n = p.count, key = `${HOME ? "home-" : ""}${hall ? "hall" : "room"}|${LOW}|${name}|${n}`;
    let out = _bakes.get(key);
    if (!out) {
      out = new Float32Array(n * 3); m.updateMatrixWorld(true);
      const v = new THREE.Vector3(), q = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld), FAR = 1.25;
      const G = LOW ? 2 : 3, area = 4 * WIN.hw * WIN.hh / (G * G * Math.PI);
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); q.fromBufferAttribute(nn, i).applyMatrix3(nm).normalize();
        if (Math.abs(q.y) < 0.9) t1.set(-q.z, 0, q.x).normalize(); else t1.set(1, 0, 0); t2.crossVectors(q, t1); t1.crossVectors(t2, q);
        const ox = v.x + q.x * 0.012, oy = v.y + q.y * 0.012, oz = v.z + q.z * 0.012;
        const inside = ox > R.x0 - 0.02 && ox < R.x1 + 0.02 && oz > R.z0 - 0.02 && oz < R.z1 + 0.02;
        let dark = 0;
        for (const [a, b, c] of RAYS) {
          const dx = t1.x * a + t2.x * b + q.x * c, dy = t1.y * a + t2.y * b + q.y * c, dz = t1.z * a + t2.z * b + q.z * c;
          const h = hits(ox, oy, oz, dx, dy, dz, FAR); let k = h < FAR ? 1 - 0.75 * h / FAR : 0;
          if (inside) { const w = Math.min(dx > 0 ? (R.x1 - ox) / dx : (R.x0 - ox) / (dx || -1e-9), dy > 0 ? (R.top - oy) / dy : (-1 - oy) / (dy || -1e-9), dz > 0 ? (R.z1 - oz) / dz : (R.z0 - oz) / (dz || -1e-9)); if (w < FAR) k = Math.max(k, (1 - Math.max(0, w) / FAR) * 0.62); }
          dark += k;
        }
        out[i * 3] = Math.pow(1 - dark / RAYS.length, 1.35);
        // Down the stairs and out in the passage it simply goes on into black.
        if (oz > R.z1 + 0.03) out[i * 3] *= Math.exp(-(oz - R.z1) * (HOME ? 0.7 : 2.4)); if (oy < -1.02) out[i * 3] *= Math.exp((oy + 1.02) * 1.9);
        let sky = 0;
        if (oz > R.z0 - 0.005) for (let a = 0; a < G; a++) for (let b = 0; b < G; b++) {
          const lx = WIN.cx + ((a + 0.5) / G * 2 - 1) * WIN.hw - ox, ly = WIN.cy + ((b + 0.5) / G * 2 - 1) * WIN.hh - oy, lz = R.z0 - 0.03 - oz, d2 = lx * lx + ly * ly + lz * lz, d = Math.sqrt(d2);
          const cs = (lx * q.x + ly * q.y + lz * q.z) / d; if (cs <= 0) continue;
          if (hits(ox, oy, oz, lx / d, ly / d, lz / d, d) < d) continue;
          sky += cs * (-lz / d) / Math.max(0.05, d2);
        }
        // …and what the bright side wall by the window throws back into its
        // corner: just enough for a coat hanging there to stand out against.
        if (!hall && q.z > 0.9 && v.z < R.z0 + 0.02) sky += 0.09 / area * Math.exp(-(((v.x - 2.05) / 0.62) ** 2) - (((v.y - 0.25) / 1.1) ** 2));
        out[i * 3 + 1] = sky * area;
        let line = 0;
        for (const [x, z, nx, nz] of lineAt) { const lx = x - ox, ly = -0.985 - oy, lz = z - oz, d2 = lx * lx + ly * ly + lz * lz, d = Math.sqrt(d2) + 1e-4, front = -(lx * nx + lz * nz) / d; if (front <= 0) continue; const cs = Math.max(0.10, (lx * q.x + ly * q.y + lz * q.z) / d); if (d > 0.3 && hits(ox, oy, oz, lx / d, ly / d, lz / d, d - 0.06) < d - 0.06) continue; line += cs * (0.25 + 0.75 * front) * 0.02 / (0.012 + d2); }
        out[i * 3 + 2] = line;
      }
      _bakes.set(key, out);
    }
    g.setAttribute("aBake", new THREE.BufferAttribute(out, 3));
    return m;
  }

  // A house plant in a pot, foot at (x, y, z).
  const plant = (x, y, z, k = 1, pot = 0xf0ece2) => {
    const f = frame; frame = new THREE.Matrix4().makeTranslation(x, y, z); put("plain", cyl(0.062 * k, 0.046 * k, 0.10 * k, 18), pot, 0, 0.05 * k, 0); put("plain", cyl(0.056 * k, 0.056 * k, 0.006, 14), 0x4a3a2c, 0, 0.098 * k, 0);
    for (let i = 0; i < (LOW ? 11 : 17); i++) { const an = i * 2.4, lean = 0.25 + 0.75 * (i / 17), L = (0.13 + 0.06 * ((i * 7) % 5) / 5) * k; put("cloth", bend(new THREE.PlaneGeometry(0.052 * k, L, 2, 4), (v) => { const t = Math.max(0, v.y / L + 0.5), w = Math.sin(Math.pow(t, 0.8) * 3.0 + 0.12); const px = v.x * w, out = lean * L * t * (0.5 + t * 0.6), up = L * t * (1.25 - 0.55 * lean * t); v.set(Math.cos(an) * out - Math.sin(an) * px, 0.095 * k + up + Math.abs(v.x) * 0.25, Math.sin(an) * out + Math.cos(an) * px); }), [0x5f8f58, 0x6f9f62, 0x4f7f50][i % 3]); }
    frame = f;
  };

  // ---- Walls, floor, ceiling ----
  // Sheets subdivided finely enough to carry the baked light, and stained in
  // the vertices so no mark repeats with the paper.
  const STEP = LOW ? 0.24 : 0.11;
  const nz3 = (() => { const h = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }; const L = (a, b, t) => a + (b - a) * t; return (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = x - X, g = y - Y, k = z - Z, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = k * k * (3 - 2 * k); return L(L(L(h(X, Y, Z), h(X + 1, Y, Z), u), L(h(X, Y + 1, Z), h(X + 1, Y + 1, Z), u), v), L(L(h(X, Y, Z + 1), h(X + 1, Y, Z + 1), u), L(h(X, Y + 1, Z + 1), h(X + 1, Y + 1, Z + 1), u), v), w); }; })();
  const sheet = (mat, w, h, x, y, z, ry, rx, hex, tint, u0 = 0) => {
    const g = new THREE.PlaneGeometry(w, h, Math.max(1, Math.round(w / STEP)), Math.max(1, Math.round(h / STEP)));
    if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); g.translate(x, y, z);
    const p = g.attributes.position, u = g.attributes.uv, n = p.count, col = new Float32Array(n * 3), c = Math.cos(ry), s = Math.sin(ry); _col.set(HOME ? REPAINT.get(hex) ?? hex : hex); if (HOME) tint = null;   // (no stains)
    for (let i = 0; i < n; i++) {
      const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), k = tint ? tint(X, Y, Z) : [1, 1, 1];
      if (mat === "paper") u.setXY(i, (X * c - Z * s) / 2.65 + u0, (Y + 1) / 2.6);
      else if (mat === "floor") u.setXY(i, X, -Z);
      else u.setXY(i, (rx ? X : X * c - Z * s) / 0.9, (rx ? Z : Y) / 0.9);
      col[i * 3] = _col.r * k[0]; col[i * 3 + 1] = _col.g * k[1]; col[i * 3 + 2] = _col.b * k[2];
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.userData.mapped = true;
    put(mat, g, hex);
  };
  const ease = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const DAMP = hall ? [[-0.8, 1.5, -4.0, 1.0], [0.8, 1.2, 1.6, 0.7]] : [[-2.2, 1.6, -2.8, 1.25], [2.2, 1.6, 1.9, 0.8]];
  const wallTint = (x, y, z) => {
    const up = (y + 1) / (R.top + 1), n = nz3(x * 1.7 + 3, y * 1.7, z * 1.7), f = nz3(x * 6, y * 5 + 9, z * 6);
    let k = 0.90 + 0.34 * n + 0.10 * f; k *= 1 - 0.30 * ease(0.86, 1, up); k *= 0.80 + 0.20 * ease(0, 0.20 + 0.1 * f, up);
    let a = k, b = k * 0.985, c = k * 0.95;
    for (const [dx, dy, dz, rad] of DAMP) { const d = Math.hypot(x - dx, (y - dy) * 0.8, z - dz) / rad + 0.22 * (f - 0.5) + 0.3 * (n - 0.5); if (d < 1.1) { const w = 1 - ease(0.62, 1.0, d), e = Math.exp(-(((d - 0.92) / 0.09) ** 2)); a *= 1 - 0.36 * w - 0.22 * e; b *= 1 - 0.44 * w - 0.32 * e; c *= 1 - 0.54 * w - 0.42 * e; } }
    return [a, b, c];
  };
  const floorTint = (x, y, z) => { const n = nz3(x * 1.3 + 7, 1, z * 1.3), path = Math.exp(-(((x - (hall ? 0 : 0.15 + 0.12 * Math.sin(z))) / 0.42) ** 2)); const k = 0.66 + 0.42 * n + 0.22 * path; return [k, k * 0.99, k * 0.97]; };
  const ceilTint = (x, y, z) => { const n = nz3(x * 1.1 + 1, 4, z * 1.1), f = nz3(x * 4, 2, z * 4), k = 0.60 + 0.34 * n + 0.08 * f; const t = wallTint(x, 1.35, z); return [k * (0.5 + 0.5 * Math.min(1.1, t[0])), k * 0.97 * (0.5 + 0.5 * Math.min(1.1, t[1])), k * 0.90 * (0.5 + 0.5 * Math.min(1.1, t[2]))]; };
  const PAPER = HOME ? (hall ? 0xf1ebe0 : 0xe9e4da) : hall ? 0xd2c4aa : 0xc9ccb8;
  sheet("floor", W, D + 0.1, CX, -1, CZ + 0.05, 0, -Math.PI / 2, 0xffffff, floorTint);
  sheet("paint", W, D, CX, R.top, CZ, 0, Math.PI / 2, 0xb9b2a4, ceilTint);
  {
    // Far wall round its window; near wall round its door; the two long ones.
    const z = R.z0, y0 = WIN.cy - WIN.hh, y1 = WIN.cy + WIN.hh, xl = WIN.cx - WIN.hw, xr = WIN.cx + WIN.hw;
    const piece = (xa, xb, ya, yb, zz, ry) => { if (xb - xa > 0.01 && yb - ya > 0.01) sheet("paper", xb - xa, yb - ya, (xa + xb) / 2, (ya + yb) / 2, zz, ry, 0, PAPER, wallTint, ry ? 0.37 : 0.11); };
    piece(R.x0, xl, -1, R.top, z, 0); piece(xr, R.x1, -1, R.top, z, 0); piece(xl, xr, -1, y0, z, 0); piece(xl, xr, y1, R.top, z, 0);
    const zd = R.z1, dl = DOOR.cx - DOOR.hw, dr = DOOR.cx + DOOR.hw;
    piece(R.x0, dl, -1, R.top, zd, Math.PI); piece(dr, R.x1, -1, R.top, zd, Math.PI); piece(dl, dr, DOOR.top, R.top, zd, Math.PI);
    sheet("paper", D, R.top + 1, R.x0, (R.top - 1) / 2, CZ, Math.PI / 2, 0, PAPER, wallTint, 0.63);
    if (!hall) sheet("paper", D, R.top + 1, R.x1, (R.top - 1) / 2, CZ, -Math.PI / 2, 0, PAPER, wallTint, 0.21);
    else for (const [a, b] of [[R.z0, STAIR.z0], [STAIR.z1, R.z1]]) sheet("paper", b - a, R.top + 1, R.x1, (R.top - 1) / 2, (a + b) / 2, -Math.PI / 2, 0, PAPER, wallTint, 0.21);
  }
  // Skirting with a century of shoes on it, a picture rail, a cornice crack.
  {
    const run = (w, x, z, ry) => { at(x, 0, z, ry); put("paint", box(w, 0.17, 0.022), 0x9b917b, 0, -0.915, 0.011); put("paint", box(w, 0.022, 0.030), 0x8d836e, 0, -0.822, 0.012); if (!HOME) put("wood", box(w, 0.034, 0.022), 0x5b4632, 0, R.top - 0.46, 0.012); put("paint", box(w, 0.045, 0.045), 0x9a917d, 0, R.top - 0.022, 0.022); room0(); };
    run(W, CX, R.z0, 0); run(D, R.x0, CZ, Math.PI / 2);
    if (!hall) { run(D, R.x1, CZ, -Math.PI / 2); run(DOOR.cx - DOOR.hw - 0.09 - R.x0, (DOOR.cx - DOOR.hw - 0.09 + R.x0) / 2, R.z1, Math.PI); run(R.x1 - DOOR.cx - DOOR.hw - 0.09, (R.x1 + DOOR.cx + DOOR.hw + 0.09) / 2, R.z1, Math.PI); }
    else { run(STAIR.z0 - R.z0, R.x1, (STAIR.z0 + R.z0) / 2, -Math.PI / 2); run(R.z1 - STAIR.z1, R.x1, (R.z1 + STAIR.z1) / 2, -Math.PI / 2); }
  }
  // The door you came in by stands open on the passage, and the passage is
  // black: the way back is the one thing in the room you can't see into.
  {
    const z = R.z1;
    for (const sd of [-1, 1]) { put("paint", box(0.09, 2.10, 0.03), TRIM, DOOR.cx + sd * (DOOR.hw + 0.04), 0.05, z - 0.012); put("paint", box(0.03, 2.04, 0.14), 0x9b917b, DOOR.cx + sd * (DOOR.hw + 0.004), 0.02, z + 0.06); }
    put("paint", box(DOOR.hw * 2 + 0.17, 0.09, 0.034), TRIM, DOOR.cx, DOOR.top + 0.04, z - 0.012); put("paint", box(DOOR.hw * 2, 0.03, 0.14), 0x9b917b, DOOR.cx, DOOR.top + 0.004, z + 0.06);
    put("wood", box(DOOR.hw * 2, 0.012, 0.16), WOOD_D, DOOR.cx, -0.994, z + 0.06);
    const leaf = (w) => { put("paint", box(w, 2.0, 0.038), 0xa89e87, w / 2, 1.005, 0); for (const [x, y, pw, ph] of [[0.27, 1.45, 0.29, 0.86], [0.73, 1.45, 0.29, 0.86], [0.27, 0.52, 0.29, 0.62], [0.73, 0.52, 0.29, 0.62]]) for (const s of [-1, 1]) put("paint", box(pw * w, ph, 0.006), 0x81775f, x * w, y, s * 0.018); for (const s of [-1, 1]) { put("plain", ball(0.026), BRASS, w - 0.07, 1.0, s * 0.055); put("plain", cyl(0.009, 0.009, 0.05, 8), BRASS, w - 0.07, 1.0, s * 0.03, Math.PI / 2); } };
    at(DOOR.cx - DOOR.hw + 0.01, -1, z + 0.12, -1.02); leaf(DOOR.hw * 2 - 0.02); room0();
    // The passage: a wall opposite with a shut door in it.
    const DK = 0x3a362e, z2 = z + 1.45;
    put("paint", box(5, 2.7, 0.03), DK, DOOR.cx, 0.3, z2); put("wood", box(5, 0.02, 1.5), 0x2a1f16, DOOR.cx, -1.012, z + 0.76); put("paint", box(5, 0.02, 1.5), DK, DOOR.cx, 1.45, z + 0.76);
    if (!hall) { at(DOOR.cx - 0.62, -1, z2 - 0.03, Math.PI); put("paint", box(0.84, 2.0, 0.03), 0x5a5344, 0, 1.012, 0); for (const s of [-1, 1]) put("paint", box(0.07, 2.08, 0.05), 0x6a614f, s * 0.46, 1.04, 0); put("paint", box(0.99, 0.07, 0.05), 0x6a614f, 0, 2.07, 0); room0(); }
  }

  // ---- The window ----
  // A sash that has been painted shut and forced open so often it no longer
  // closes: a finger of night air at the sill, which is what stirs the curtain.
  {
    const z = R.z0, { cx, cy, hw, hh } = WIN;
    for (const sd of [-1, 1]) { put("paint", box(0.075, hh * 2 + 0.15, 0.03), TRIM, cx + sd * (hw + 0.035), cy, z + 0.014); put("paint", box(0.02, hh * 2, 0.16), 0x8d836e, cx + sd * (hw - 0.006), cy, z - 0.07); }
    put("paint", box(hw * 2 + 0.17, 0.085, 0.034), TRIM, cx, cy + hh + 0.04, z + 0.016); put("paint", box(hw * 2, 0.02, 0.16), 0x8d836e, cx, cy + hh - 0.006, z - 0.07);
    put("paint", box(hw * 2 + 0.17, 0.032, 0.14), TRIM, cx, cy - hh - 0.012, z + 0.018); put("paint", box(hw * 2 + 0.14, 0.07, 0.02), 0x9b917b, cx, cy - hh - 0.06, z + 0.012);
    const bar = (w, h, x, y, dz) => put("paint", box(w, h, 0.032), 0xa89e87, x, y, z + dz);
    // upper sash behind, lower sash in front and 4 cm up
    for (const [y0, y1, dz] of [[cy - 0.02, cy + hh, -0.075], [cy - hh + 0.04, cy + 0.03, -0.035]]) { const h = y1 - y0, y = (y0 + y1) / 2; bar(hw * 2, 0.045, cx, y0 + 0.022, dz); bar(hw * 2, 0.040, cx, y1 - 0.02, dz); bar(0.045, h, cx - hw + 0.022, y, dz); bar(0.045, h, cx + hw - 0.022, y, dz); bar(0.018, h, cx, y, dz); }
  }
  if (HOME) { const bx = WIN.cx + (hall ? 0.16 : 0.30), y = WIN.cy - WIN.hh + 0.004; plant(bx, y, R.z0 + 0.03, hall ? 0.7 : 0.8); }
  // The night outside: a low sky, bare twigs across it, roofs with nobody up.
  const SKYLINE = [[0x20, 0x26, 0x33], [0x10, 0x13, 0x1a], [0x39, 0x46, 0x5c], [0x30, 0x27, 0x20], [0x18, 0x1c, 0x25]][rung];
  let outside = null;
  {
    const S = LOW ? 256 : 512, g = pad(S), rn = seeded(300 + rung), [a, b, c] = SKYLINE, k = S / 256;
    if (HOME) homeSky(g, S, rung); else {
    const sky = g.createLinearGradient(0, 0, 0, S); sky.addColorStop(0, `rgb(${a * 0.7},${b * 0.7},${c * 0.75})`); sky.addColorStop(0.72, `rgb(${a * 1.25},${b * 1.2},${c * 1.1})`); sky.addColorStop(1, `rgb(${a},${b},${c})`); g.fillStyle = sky; g.fillRect(0, 0, S, S);
    mottle(g, S, 4, 0.55, "soft-light", rn, 10, 245); mottle(g, S, 9, 0.30, "soft-light", rn, 20, 235);
    if (rung === 2) { const m = g.createRadialGradient(62 * k, 42 * k, 2, 62 * k, 42 * k, 70 * k); m.addColorStop(0, "rgba(206,218,240,.85)"); m.addColorStop(0.12, "rgba(170,188,220,.42)"); m.addColorStop(0.45, "rgba(120,140,180,.14)"); m.addColorStop(1, "rgba(120,140,180,0)"); g.fillStyle = m; g.fillRect(0, 0, S, S); }
    g.fillStyle = "#050608"; g.beginPath(); g.moveTo(0, S); g.lineTo(0, 205 * k); g.lineTo(30 * k, 190 * k); g.lineTo(66 * k, 204 * k); g.lineTo(66 * k, 198 * k); g.lineTo(128 * k, 198 * k); g.lineTo(156 * k, 180 * k); g.lineTo(196 * k, 199 * k); g.lineTo(S, 194 * k); g.lineTo(S, S); g.fill(); g.fillRect(84 * k, 184 * k, 9 * k, 20 * k); g.fillRect(150 * k, 172 * k, 10 * k, 20 * k);
    if (hall) { // the streetlight, a long way down the road
      const lx = 150 * k, ly = 118 * k, m = g.createRadialGradient(lx, ly, 0, lx, ly, 60 * k); m.addColorStop(0, "rgba(255,206,130,1)"); m.addColorStop(0.05, "rgba(255,176,90,.8)"); m.addColorStop(0.25, "rgba(255,150,64,.20)"); m.addColorStop(1, "rgba(255,140,60,0)"); g.fillStyle = m; g.fillRect(0, 0, S, S); g.fillStyle = "#050608"; g.fillRect(lx + 1.4 * k, ly + 1.5 * k, 1.2 * k, 90 * k);
    }
    const twig = (x, y, an, len, w) => { if (w < 0.5) return; const bend1 = (rn() - 0.5) * 0.5, x1 = x + Math.cos(an) * len * 0.5, y1 = y + Math.sin(an) * len * 0.5, x2 = x1 + Math.cos(an + bend1) * len * 0.5, y2 = y1 + Math.sin(an + bend1) * len * 0.5; g.strokeStyle = "#050608"; g.lineCap = "round"; g.lineWidth = w * k; g.beginPath(); g.moveTo(x * k, y * k); g.quadraticCurveTo(x1 * k, y1 * k, x2 * k, y2 * k); g.stroke(); twig(x2, y2, an + bend1 - 0.25 - rn() * 0.45, len * (0.62 + rn() * 0.2), w * 0.66); twig(x2, y2, an + bend1 + 0.2 + rn() * 0.5, len * (0.58 + rn() * 0.2), w * 0.6); };
    twig(262, 128, Math.PI + 0.35, 58, 6.5); twig(262, 60, Math.PI - 0.05, 44, 4);
    }
    const t = new THREE.CanvasTexture(g.canvas); t.colorSpace = THREE.SRGBColorSpace;
    outside = add(new THREE.Mesh(new THREE.PlaneGeometry(WIN.hw * 2 + 1.3, WIN.hh * 2 + 1.2), new THREE.MeshBasicMaterial({ map: t })));
    outside.position.set(WIN.cx, WIN.cy, R.z0 - 0.75); outside.userData.noCollide = true;
    const dust = add(mesh(new THREE.PlaneGeometry(WIN.hw * 2, WIN.hh * 2), new THREE.MeshStandardMaterial({ color: 0x6a6f74, roughness: 0.25, transparent: true, opacity: 0.10, depthWrite: false }), WIN.cx, WIN.cy, R.z0 - 0.055, false));
    dust.receiveShadow = false; dust.userData.noPick = true;
  }
  // Curtains to the floor, lined and heavy (drawn across on rung 2). The
  // free hem moves in the draught; the rail holds the top.
  const curtains = [];
  {
    const closed = rung === 1, top = WIN.cy + WIN.hh + 0.16, bottom = hall ? WIN.cy - WIN.hh - 0.16 : -0.965, ch = top - bottom, mat = matte({ ...cloth, color: HOME ? (hall ? 0xe8e0d2 : 0x9fb4b6) : hall ? 0x8a7e69 : 0x7f806c, roughness: 0.98, side: THREE.DoubleSide }, ch);
    for (const side of [-1, 1]) {
      const cw = closed ? WIN.hw + 0.13 : hall ? 0.17 : 0.36, folds = (closed ? 7.5 : 5.5) + side * 0.4;
      const geo = new THREE.PlaneGeometry(cw, ch, LOW ? 30 : 64, LOW ? 6 : 14), p = geo.attributes.position, u = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i) / cw, dn = 0.5 - p.getY(i) / ch, w = Math.sin(x * 6.283 * folds + Math.sin(x * 9 + side) * 0.9 + dn * 0.7);
        p.setZ(i, (w * (0.026 + 0.016 * dn) + 0.010 * Math.sin(x * 23 + side * 2)) * (0.6 + 0.4 * Math.sin(x * 5 + 1)));
        u.setXY(i, x * cw * 3.2, -dn * ch * 2);
        p.setX(i, p.getX(i) + 0.012 * Math.sin(dn * 5 + x * 7));
      }
      geo.computeVertexNormals();
      const m = mesh(geo, mat, WIN.cx + side * (closed ? cw / 2 + (side > 0 ? 0.012 : 0) : WIN.hw + (hall ? -0.02 : 0.02)), (top + bottom) / 2, R.z0 + 0.150);
      m.userData.baseX = m.position.x; m.userData.side = side; m.userData.w = cw;
      add(m); curtains.push(m);
    }
    put("wood", cyl(0.014, 0.014, WIN.hw * 2 + (hall ? 0.3 : 0.75), 8), WOOD_D, WIN.cx, top + 0.018, R.z0 + 0.150, 0, 0, Math.PI / 2);
    for (const sd of [-1, 1]) put("wood", ball(0.026), WOOD_D, WIN.cx + sd * (WIN.hw + (hall ? 0.15 : 0.375)), top + 0.018, R.z0 + 0.150);
  }

  // ---- Furniture ----
  let lampLight = null, lampShade = null, lampK = rung === 0 ? 1 : 0, glassMat = null;
  const LAMP_I = 1.6, MATCH_I = 0.95;
  const HOOK = 0.80;                        // the peg the coat hangs from: 1.80 m up
  const COAT = hall ? { x: 0.79, z: -2.6, ry: -Math.PI / 2 } : { x: 1.72, z: -2.79, ry: 0 };
  const LEDS = hall ? { x: 0.62, y: -0.945, z: -5.95 } : { x: 1.513, y: -0.712, z: -0.20 };
  const LAMP = hall ? { x: 0.60, y: -0.185, z: -4.98 } : { x: -0.33, y: -0.478, z: -2.46 };     // where the trial's lantern stands
  const BOOKS = HOME ? [0xc8643f, 0x3f7f97, 0xe0b45c, 0x6f9a7c, 0x4f6f8a, 0xe9e2d2, 0xb9583e, 0x8ba0a6] : [0x4a2a22, 0x27343a, 0x4d4128, 0x2f3a2c, 0x35293a, 0x6b6048, 0x1e232c, 0x54442f];
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const books = (x0, x1, y, z, hMax) => { for (let x = x0; x < x1 - 0.03;) { const w = 0.020 + rnd() * 0.034, h = hMax * (0.66 + rnd() * 0.34), lean = rnd() < 0.10 ? 0.20 : 0; put("wood", box(w, h, 0.15 + rnd() * 0.03), pick(BOOKS), x + w / 2 + lean * h / 2, y + h / 2, z + rnd() * 0.02, 0, 0, -lean); x += w + 0.002 + lean * h + (rnd() < 0.07 ? 0.05 : 0); } };
  const pillow = (w, h, d) => bend(new THREE.SphereGeometry(0.5, LOW ? 16 : 26, LOW ? 9 : 14), (v) => { const s = (q) => Math.sign(q) * Math.pow(Math.abs(q * 2), 0.55) / 2; const x = s(v.x), z = s(v.z), e = 1 - 0.55 * Math.pow(Math.max(Math.abs(x), Math.abs(z)) * 2, 6); const y = v.y * e - 0.17 * Math.exp(-((x * x + z * z) / 0.045)) * (v.y > 0 ? 1 : 0); v.set(x * w + 0.02 * Math.sin(z * 19), y * h + 0.010 * Math.sin(x * 21 + z * 13), z * d); });
  if (HOME) { if (hall) homeHall(); else homeRoom(); }
  else if (!hall) {
    // The bed, left the way somebody left it: the blanket pushed into a long
    // heap with the pillow above it, and a hand's breadth of black under the
    // rails. By lamplight, a heap; by no light, someone lying very still.
    at(-1.46, -1, -1.72);
    for (const [z, h] of [[-1.03, 1.12], [1.03, 0.68]]) {
      for (const x of [-0.70, 0.70]) { put("wood", cyl(0.028, 0.034, h, 12), WOOD_D, x, h / 2, z); put("wood", ball(0.040, 1, 1.2, 1), WOOD_D, x, h + 0.03, z); }
      put("wood", box(1.38, 0.09, 0.035), WOOD_D, 0, h - 0.06, z); put("wood", box(1.38, 0.10, 0.030), WOOD_D, 0, 0.36, z);
      put("wood", box(1.36, h - 0.56, 0.016), WOOD, 0, (h + 0.32) / 2, z);
    }
    for (const x of [-0.69, 0.69]) put("wood", box(0.030, 0.16, 2.0), WOOD_D, x, 0.36, 0);
    put("cloth", rbox(1.34, 0.20, 1.96, 0.06), 0xb5ad9b, 0, 0.465, 0);
    for (let i = 0; i < 7; i++) put("wood", box(1.36, 0.018, 0.09), WOOD_D, 0, 0.345, -0.84 + i * 0.28);
    const KEYS = [[-0.70, 0.05, 0.15, -0.20], [-0.44, 0.235, 0.215, -0.22], [-0.10, 0.165, 0.18, -0.24], [0.18, 0.225, 0.20, -0.20], [0.46, 0.18, 0.21, -0.06], [0.74, 0.12, 0.15, -0.16], [0.96, 0.07, 0.13, -0.20], [1.2, 0.02, 0.12, -0.2]];
    const heap = (x, z) => { let i = 0; while (i < KEYS.length - 2 && z > KEYS[i + 1][0]) i++; const A = KEYS[i], B = KEYS[i + 1], t = ease(A[0], B[0], z), h = A[1] + (B[1] - A[1]) * t, w = A[2] + (B[2] - A[2]) * t, c = A[3] + (B[3] - A[3]) * t, q = (x - c) / w; return h * Math.exp(-q * q * (0.9 + 0.35 * q * q)); };
    {
      const g = new THREE.PlaneGeometry(1.78, 1.66, LOW ? 24 : 46, LOW ? 20 : 40).rotateX(-Math.PI / 2);
      bend(g, (v) => {
        const x = v.x + 0.18, z = v.z + 0.27, over = Math.max(0, x - 0.68), drop = 1 + 0.75 * Math.exp(-(((z - 0.28) / 0.24) ** 2)) - 0.3 * Math.exp(-(((z - 0.85) / 0.2) ** 2));
        const cr = 0.010 * Math.sin(z * 17 + x * 6) * Math.sin(x * 9 + 2) + 0.014 * Math.sin((x + 0.22) * 26 + Math.sin(z * 5) * 2) * Math.exp(-(((x + 0.05) / 0.30) ** 2)) + 0.006 * Math.sin(x * 41 + z * 29);
        const y = 0.606 + heap(x, z) + cr - Math.pow(over, 1) * drop - (z > 0.97 ? (z - 0.97) * 1.5 : 0);
        v.set(over > 0 ? 0.68 + 0.05 * ease(0, 0.06, over) + 0.022 * Math.sin(z * 15 + 1) * ease(0, 0.2, over) + 0.012 : x + 0.012 * Math.sin(z * 9), y, Math.min(z, 1.0) + 0.022 * Math.sin(x * 7 + 1));
      });
      put("cloth", g, 0x85836f);
      // the sheet, dragged back over it
      const s = bend(new THREE.PlaneGeometry(1.52, 0.46, LOW ? 20 : 38, LOW ? 5 : 10).rotateX(-Math.PI / 2), (v) => { const x = v.x + 0.02, z = v.z - 0.56; const o = Math.max(0, x - 0.68); v.set(o > 0 ? 0.70 + 0.014 * Math.sin(z * 30) : x, 0.630 + heap(x, z) * 1.03 + 0.016 * Math.sin(z * 34 + x * 5) + 0.012 * Math.sin(x * 19 + z * 8) + 0.014 - o * 1.0, z + 0.03 * Math.sin(x * 6 + 1)); });
      put("cloth", s, 0xc9c1af);
    }
    put("cloth", pillow(0.64, 0.24, 0.40), 0xcac2b1, -0.30, 0.70, -0.80, -0.14, 0.10); put("cloth", pillow(0.60, 0.20, 0.38), 0xbfb7a5, 0.36, 0.67, -0.78, -0.05, -0.22, 0.03);
    // A case pushed under it, long ago.
    put("wood", rbox(0.62, 0.17, 0.42, 0.02, 2), 0x2e2219, -0.12, 0.088, 0.50, 0, 0.12); room0();
    solid(1.48, 0.75, 2.12, -1.46, -0.62, -1.72);
    shade(-2.17, -0.74, -2.74, -0.76, -0.40, -0.70); shade(-2.17, -0.4, -2.78, -0.75, 0.12, -2.73); shade(-2.17, -0.6, -0.72, -0.75, -0.34, -0.67); shade(-1.92, -0.40, -2.35, -1.42, -0.20, -0.85);
    // Nightstand: the lamp, a glass of water, the lantern's place.
    at(-0.46, -1, -2.55);
    put("wood", box(0.46, 0.40, 0.40), WOOD_D, 0, 0.30, 0); put("wood", box(0.52, 0.022, 0.45), WOOD, 0, 0.511, 0); for (const [x, z] of [[-0.20, -0.17], [0.20, -0.17], [-0.20, 0.17], [0.20, 0.17]]) put("wood", cyl(0.018, 0.012, 0.11, 8), WOOD_D, x, 0.055, z);
    put("wood", box(0.40, 0.15, 0.016), WOOD, 0, 0.405, 0.205); put("plain", ball(0.013), BRASS, 0, 0.405, 0.22); put("wood", box(0.40, 0.19, 0.012), WOOD, 0, 0.215, 0.203); put("plain", ball(0.013), BRASS, 0.15, 0.22, 0.217);
    put("plain", cyl(0.055, 0.075, 0.020, 18), BRASS, -0.115, 0.532, 0); put("plain", cyl(0.012, 0.020, 0.05), BRASS, -0.115, 0.565, 0); put("plain", ball(0.034, 1, 1.25, 1), BRASS, -0.115, 0.618, 0); put("plain", cyl(0.007, 0.010, 0.14, 8), BRASS, -0.115, 0.71, 0);
    room0();
    solid(0.48, 0.52, 0.42, -0.46, -0.74, -2.55); shade(-0.72, -0.9, -2.78, -0.20, -0.48, -2.33);
    // An old pleated shade: the light goes up the wall and down onto the wood,
    // and only a dull glow comes through the cloth.
    lampShade = mesh(cyl(0.075, 0.135, 0.17, 26, true), matte({ ...cloth, color: 0x8f7a58, roughness: 0.95, side: THREE.DoubleSide, emissive: 0xff9c4a, emissiveIntensity: 0 }), -0.575, -0.215, -2.55, false); add(lampShade);
    if (rung === 0) {
      // The lamp as the room gets it through the cloth. What spills out of the
      // top and the bottom of the shade is added in the surfaces' own shader
      // (LAMP): a shadow map cut that edge like a stage spot's.
      lampLight = add(new THREE.PointLight(0xffa25a, LAMP_I, 8, 1.6)); lampLight.position.set(-0.575, -0.20, -2.55);
      lampLight._lowKept = true;
    }
    // Wardrobe on the right wall: too big for the room, a spotted looking
    // glass in one door, and the other door that never did stay shut.
    at(1.88, -1, -0.55, -Math.PI / 2);
    for (const x of [-0.60, 0.60]) put("wood", box(0.035, 1.94, 0.56), WOOD_D, x, 1.02, 0); put("wood", box(1.20, 1.94, 0.014), 0x140d08, 0, 1.02, -0.27); put("wood", box(1.24, 0.12, 0.56), WOOD_D, 0, 0.10, 0);
    put("wood", box(1.24, 0.06, 0.56), WOOD_D, 0, 1.97, 0); put("wood", box(1.32, 0.045, 0.62), WOOD_D, 0, 2.02, 0.01); put("wood", box(1.38, 0.030, 0.66), WOOD, 0, 2.055, 0.015); put("wood", box(0.05, 1.82, 0.022), WOOD_D, 0, 1.06, 0.268);
    put("wood", box(0.020, 1.8, 0.50), 0x0c0805, 0.02, 1.05, 0);
    for (let i = 0; i < 5; i++) put("cloth", rbox(0.045, 1.05 - 0.12 * (i % 3), 0.36, 0.02, 3), [0x15130f, 0x1b1a18, 0x120f12, 0x191510, 0x0f1114][i], -0.50 + i * 0.10, 1.18, -0.02, 0, 0.06 * (i % 2 ? 1 : -1));
    {
      const door = (sgn, glass) => {        // built from its hinge (x = 0) toward the middle
        const X = (q) => sgn * q;
        put("wood", box(0.575, 1.80, 0.022), WOOD, X(0.288), 1.06, 0);
        for (const [w, h, x, y] of [[0.085, 1.80, 0.043, 1.06], [0.085, 1.80, 0.532, 1.06], [0.41, 0.10, 0.288, 1.91], [0.41, 0.16, 0.288, 0.24]]) put("wood", box(w, h, 0.016), WOOD_D, X(x), y, 0.016);
        if (!glass) { put("wood", box(0.36, 0.72, 0.012), 0x54391f, X(0.288), 1.47, 0.015); put("wood", box(0.36, 0.66, 0.012), 0x54391f, X(0.288), 0.68, 0.015); put("wood", box(0.41, 0.07, 0.016), WOOD_D, X(0.288), 1.06, 0.016); }
        put("plain", ball(0.017), BRASS, X(0.535), 1.04, 0.040); put("plain", box(0.014, 0.05, 0.004), 0x0a0806, X(0.535), 0.985, 0.026);
      };
      let out = then(0.60, 0, 0.292, 0); door(-1, true); out();
      out = then(-0.60, 0, 0.292, -0.33); door(1, false); out();
    }
    put("wood", rbox(0.58, 0.20, 0.36, 0.02, 2), 0x35281c, 0.20, 2.17, 0.02, 0, 0.10); put("plain", tube([[-0.05, 0, 0], [-0.03, 0.03, 0], [0.03, 0.03, 0], [0.05, 0, 0]], 0.007, 8, 6), IRON, 0.20, 2.17, 0.21); put("cloth", rbox(0.36, 0.16, 0.30, 0.06, 4), 0x4b473e, -0.38, 2.15, -0.02, 0, -0.2); room0();
    // A pile of books shoved up against the glass, with a charger left on it.
    [[0.045, 0x3a2620, 0.05], [0.032, 0x26323a, -0.14], [0.050, 0x4d4128, 0.10], [0.028, 0x35293a, -0.06], [0.040, 0x2f3a2c, 0.20], [0.055, 0x4a2a22, -0.09]].reduce((y, [h, hex, ry]) => { put("wood", box(0.165, h, 0.235), hex, 1.468, y + h / 2, -0.20, 0, ry); return y + h; }, -1);
    solid(0.62, 2.0, 1.28, 1.88, 0, -0.55); solid(0.2, 0.3, 0.26, 1.47, -0.85, -0.20); solid(0.20, 1.8, 0.10, 1.50, 0, -1.0);
    shade(1.60, -0.96, -1.17, 2.18, 1.06, 0.07); U.uOccA.value[0].set(1.56, -1, -1.2); U.uOccB.value[0].set(2.2, 1.06, 0.1); U.uOccA.value[1].set(-2.18, -0.75, -2.75); U.uOccB.value[1].set(-0.74, -0.36, -0.68);
    // A writing desk against the same wall, by the door, with the day's papers
    // still on it.
    at(1.90, -1, 1.42, -Math.PI / 2);
    put("wood", box(1.12, 0.030, 0.58), WOOD, 0, 0.755, 0); put("wood", box(1.06, 0.10, 0.02), WOOD_D, 0, 0.69, 0.25);
    for (const x of [-0.37, 0.37]) { put("wood", box(0.33, 0.66, 0.52), WOOD_D, x, 0.40, -0.01); for (const y of [0.60, 0.40, 0.18]) { put("wood", box(0.28, y < 0.3 ? 0.22 : 0.17, 0.014), WOOD, x, y, 0.255); put("plain", cyl(0.010, 0.010, 0.05, 8), BRASS, x, y, 0.270, 0, 0, Math.PI / 2); } }
    put("art", pic("page", 0.21, 0.29).rotateX(-Math.PI / 2), 0xffffff, -0.12, 0.7715, 0.10, 0, 0.2); put("art", pic("page", 0.21, 0.29).rotateX(-Math.PI / 2), 0xe6e0d0, 0.04, 0.7725, 0.06, 0, -0.35);
    [[0, 0.785, 0.1, 0x3a2620], [0.01, 0.815, -0.12, 0x26323a], [-0.01, 0.842, 0.3, 0x4d4128]].forEach(([dx, y, ry, hex]) => put("wood", box(0.17, 0.028, 0.24), hex, -0.40 + dx, y, -0.08, 0, ry));
    put("plain", cyl(0.075, 0.085, 0.022, 16), IRON, 0.42, 0.781, -0.10); put("plain", tube([[0.42, 0.78, -0.10], [0.44, 0.96, -0.16], [0.40, 1.12, -0.14], [0.30, 1.16, -0.02]], 0.008, 14, 6), IRON); put("plain", new THREE.ConeGeometry(0.075, 0.12, LOW ? 10 : 18, 1, true), IRON, 0.27, 1.12, 0.02, 0.35, 0, -0.5);
    room0(); solid(0.58, 0.76, 1.14, 1.90, -0.62, 1.42); shade(1.62, -0.94, 0.88, 2.18, -0.23, 1.96);
    // The clock you can hear.
    put("wood", cyl(0.155, 0.155, 0.045, 28), WOOD_D, 2.175, 0.90, 0.5, 0, 0, Math.PI / 2); { const g = new THREE.CircleGeometry(0.130, 28), u = g.attributes.uv, [a, b, c, d2] = ART.clock; for (let i = 0; i < u.count; i++) u.setXY(i, a + (c - a) * u.getX(i), 1 - d2 + (d2 - b) * u.getY(i)); g.userData.mapped = true; put("art", g, 0xffffff, 2.150, 0.90, 0.5, 0, -Math.PI / 2); }
    // A chair at the foot of the bed with yesterday on it: a hooded coat over
    // the back, trousers over the seat, shoes under them.
    at(-1.02, -1, 0.04, Math.PI + 0.42);
    put("wood", rbox(0.44, 0.035, 0.42, 0.012, 2), WOOD, 0, 0.455, 0);
    for (const x of [-0.19, 0.19]) { put("wood", cyl(0.017, 0.014, 0.45, 8), WOOD_D, x, 0.225, -0.18); put("wood", cyl(0.018, 0.016, 0.96, 8), WOOD_D, x, 0.48, 0.19); put("wood", box(0.016, 0.02, 0.36), WOOD_D, x, 0.20, 0); }
    for (const y of [0.62, 0.77, 0.92]) put("wood", box(0.38, 0.05, 0.016), WOOD, 0, y, 0.19);
    {
      const J = 0x5a5a53, back = bend(new THREE.CylinderGeometry(0.5, 0.5, 1, LOW ? 18 : 30, LOW ? 7 : 12, true), (v) => {
        const dn = 0.5 - v.y, a = Math.atan2(v.z, v.x), w = 0.10 + 0.155 * ease(0, 0.16, dn) + 0.02 * Math.sin(dn * 7), dp = 0.045 + 0.040 * ease(0, 0.3, dn), f = 1 + (0.05 + 0.10 * dn) * Math.sin(a * 6 + dn * 3);
        v.set(Math.cos(a) * w * f, 1.045 - dn * 0.62 - 0.05 * (Math.abs(Math.cos(a)) ** 2) * ease(0, 0.12, dn), 0.190 + Math.sin(a) * dp * f - 0.02 * Math.sin(dn * 4)); });
      put("cloth", back, J);
      // The hood stands up by itself, with nothing in it but its lining.
      const hood = (k) => bend(new THREE.SphereGeometry(0.5, LOW ? 12 : 20, LOW ? 8 : 13, 1.5 * Math.PI + 0.72, 2 * Math.PI - 1.44), (v) => { const y = v.y; v.set(v.x * 0.25 * k * (1 - 0.35 * y) + 0.012 * Math.sin(y * 14), y * 0.25 * k - 0.03 * Math.max(0, -v.z) * 2, v.z * 0.21 * k - 0.05 * y); });
      put("cloth", hood(1), J, 0, 1.090, 0.165, 0.10, 0, 0.12); put("cloth", hood(0.86), 0x7d6550, 0, 1.090, 0.165, 0.10, 0, 0.12);
      const limp = (pts, rad, sx, sz, n) => { const g = tube(pts, rad, n, 9), p = g.attributes.position, c = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), o = new THREE.Vector3(), row = (LOW ? 6 : 9) + 1; for (let i = 0; i < p.count; i++) { c.getPointAt(Math.min(1, Math.floor(i / row) / (p.count / row - 1)), o); p.setXYZ(i, o.x + (p.getX(i) - o.x) * sx, p.getY(i), o.z + (p.getZ(i) - o.z) * sz); } g.computeVertexNormals(); return g; };
      for (const s of [-1, 1]) put("cloth", limp([[s * 0.195, 0.965, 0.19], [s * 0.262, 0.86, 0.17], [s * 0.278, 0.66, 0.145], [s * 0.270, 0.48, 0.125], [s * 0.262, 0.385, 0.12]], 0.050, 0.72, 1.05, 14), 0x54544d);
      for (const s of [-1, 1]) put("cloth", bend(limp([[s * 0.10, 0.50, 0.12], [s * 0.105, 0.505, -0.08], [s * 0.115, 0.485, -0.215], [s * 0.12, 0.32, -0.255], [s * 0.125, 0.12, -0.245]], 0.064, 1.05, 0.62, 18), (v) => { if (v.y > 0.44) v.y = 0.485 + (v.y - 0.49) * 0.40; }), 0x7a6b55);
      for (const s of [-1, 1]) { const x = s * 0.13 + 0.02, ry = s > 0 ? -0.22 : 0.05; put("cloth", rbox(0.092, 0.055, 0.26, 0.025, 4), 0x33281f, x, 0.030, -0.30, 0, ry); put("cloth", rbox(0.085, 0.085, 0.12, 0.030, 3), 0x33281f, x, 0.050, -0.235, 0, ry); }
    }
    room0(); solid(0.46, 0.95, 0.60, -1.04, -0.52, 0.10, 0.42); shade(-1.25, -0.56, -0.18, -0.80, -0.52, 0.26); shade(-1.32, -0.45, -0.26, -0.86, 0.10, -0.10);
    // Shelves by the door, more dust than books.
    at(-2.03, -1, 1.32, Math.PI / 2);
    for (const x of [-0.45, 0.45]) put("wood", box(0.024, 1.62, 0.28), WOOD_D, x, 0.81, 0); put("wood", box(0.9, 1.62, 0.010), 0x1d140d, 0, 0.81, -0.135);
    for (let i = 0; i < 5; i++) put("wood", box(0.88, 0.022, 0.28), WOOD_D, 0, 0.05 + i * 0.385, 0); put("wood", box(0.94, 0.03, 0.30), WOOD, 0, 1.63, 0);
    books(-0.42, 0.40, 0.061, 0.02, 0.31); books(-0.42, 0.10, 0.446, 0.02, 0.29); books(0.02, 0.42, 0.831, 0.02, 0.28); books(-0.42, -0.04, 1.216, 0.02, 0.27);
    put("wood", rbox(0.24, 0.17, 0.20, 0.012, 2), 0x4d4128, 0.27, 0.535, 0.01, 0, 0.12); put("plain", cyl(0.05, 0.035, 0.20, 16), 0x3d4a48, -0.24, 0.94, 0.02); put("cloth", rbox(0.30, 0.10, 0.20, 0.04, 4), 0x514c41, 0.22, 1.27, 0.0, 0, 0.1); put("wood", rbox(0.34, 0.12, 0.24, 0.02, 2), 0x42382a, -0.18, 1.71, 0, 0, 0.16);
    room0(); solid(0.3, 1.6, 0.92, -2.03, -0.2, 1.32); shade(-2.17, -0.98, 0.86, -1.90, 0.63, 1.78);
    // The rug, worn to its string down the middle.
    put("art", bend(pic("rug", 1.9, 1.3, LOW ? 6 : 12).rotateX(-Math.PI / 2), (v) => { v.y = 0.006 + 0.010 * Math.max(0, Math.sin(v.x * 3 + 1)) * Math.exp(-(((v.z + 0.3) / 0.25) ** 2)); }), 0xb4a898, 0.16, -0.996, -0.42, 0, 0.04);
    // Slippers, left where they were stepped out of, half under the bed.
    for (const [x, z, ry] of [[-0.70, -1.30, 1.75], [-0.66, -1.44, 1.45]]) { put("cloth", rbox(0.088, 0.024, 0.25, 0.011, 4), 0x2c2620, x, -0.985, z, 0, ry); put("cloth", rbox(0.092, 0.050, 0.13, 0.024, 4), 0x3a302a, x - Math.sin(ry) * -0.055, -0.968, z + Math.cos(ry) * 0.055, 0, ry); }
    // A landscape nobody looks at; the clean oblong where its neighbour hung.
    at(R.x0, 0.52, -0.45, Math.PI / 2); put("wood", box(0.66, 0.05, 0.030), WOOD_D, 0, 0.24, 0.020, -0.03); put("wood", box(0.66, 0.05, 0.030), WOOD_D, 0, -0.24, 0.016, -0.03); for (const s of [-1, 1]) put("wood", box(0.05, 0.53, 0.030), WOOD_D, s * 0.305, 0, 0.018, -0.03, 0, 0); put("art", pic("lake", 0.57, 0.44), 0xffffff, 0, 0, 0.016, -0.03); room0();
    sheet("paper", 0.42, 0.52, R.x0 + 0.004, 0.50, 0.46, Math.PI / 2, 0, 0xc4c0aa, null, 0.63); put("plain", cyl(0.003, 0.003, 0.03, 5), IRON, R.x0 + 0.012, 0.735, 0.46, 0, 0, 1.45);
    // A drop of paper come away from the wall over the bed, and the plaster it left.
    at(-1.70, 0, R.z0, 0); put("paint", box(0.245, 0.36, 0.002), 0xd0c4ac, 0, 0.93, 0.002);
    put("art", bend(pic("bare", 0.25, 1, 12), (v) => { const t = v.y + 0.5, n = 12, L = t * 0.36; let y = 0, z = 0; for (let i = 0; i < n; i++) { const q = 2.5 * Math.pow(t * (i + 0.5) / n, 1.8) * (1 + 1.4 * v.x); y += Math.cos(q) * L / n; z += Math.sin(q) * L / n; } v.set(v.x, 0.75 + y, 0.005 + z + 0.006 * Math.sin(v.x * 34) * t); }), 0xb8a98a); room0();
    // The ceiling light, off: a cloth shade on a long flex.
    put("plain", cyl(0.045, 0.045, 0.025, 14), IRON, -0.1, R.top - 0.013, 0.25); put("plain", cyl(0.0035, 0.0035, 0.42, 5), IRON, -0.1, R.top - 0.22, 0.25); put("cloth", cyl(0.09, 0.21, 0.19, 24, true), 0x5e533e, -0.1, R.top - 0.50, 0.25); put("plain", ball(0.028), 0x6a675e, -0.1, R.top - 0.50, 0.25);
    lineAt.push(...[-0.36, -0.18, 0, 0.18, 0.36].map((q) => [DOOR.cx - 0.62 + q, R.z1 + 1.40, 0, -1]));
  } else {
    // The landing: three shut doors that aren't all shut, a runner, a cold
    // radiator, a table under the end window — and the stairwell, open on the
    // right behind its banister, going down into the unlit house.
    for (const [x, z, sd, ajar] of [[-0.8, -1.0, 1, 1], [0.8, -3.9, -1, 0], [-0.8, -4.8, 1, 0]]) {
      at(x, -1, z, sd * Math.PI / 2);
      const leaf = () => { put("paint", box(0.80, 2.0, 0.036), 0xa1977f, 0, 1.012, 0); for (const [px, py, pw, ph] of [[-0.19, 1.45, 0.27, 0.82], [0.19, 1.45, 0.27, 0.82], [-0.19, 0.52, 0.27, 0.62], [0.19, 0.52, 0.27, 0.62]]) { put("paint", box(pw, ph, 0.006), 0x6e654f, px, py, 0.0185); put("paint", box(pw - 0.05, ph - 0.05, 0.010), 0xa1977f, px, py, 0.0185); } put("plain", ball(0.027), BRASS, 0.33, 1.0, 0.065); put("plain", cyl(0.010, 0.010, 0.05, 8), BRASS, 0.33, 1.0, 0.04, Math.PI / 2); put("plain", box(0.04, 0.12, 0.004), BRASS, 0.33, 0.96, 0.0195); };
      if (ajar) { put("plain", box(0.80, 2.0, 0.004), 0x010101, 0, 1.012, 0.004); const out = then(-0.40, 0, 0.012, -0.26), o2 = then(0.40, 0, 0); leaf(); o2(); out(); }
      else { const out = then(0, 0, 0.004); leaf(); out(); }
      for (const q of [-0.455, 0.455]) put("paint", box(0.09, 2.08, 0.05), TRIM, q, 1.04, 0.012); put("paint", box(1.0, 0.09, 0.05), TRIM, 0, 2.08, 0.012);
    }
    room0(); shade(-0.8, -0.98, -1.42, -0.60, 1.0, -1.32);
    lineAt.push(...[-0.34, -0.17, 0, 0.17, 0.34].map((q) => [-0.77, -4.8 + q, 1, 0]));
    for (let i = 0; i < 5; i++) { const g = pic("runner", 1.38, 0.72, LOW ? 6 : 12).rotateX(-Math.PI / 2), z0 = 0.35 - i * 1.38; put("art", bend(g, (v) => { v.y = 0.005 + 0.008 * Math.max(0, Math.sin((v.x + i * 1.38) * 2.1)) * Math.max(0, Math.sin((v.x + i * 1.38) * 9 + v.z * 3)); }), 0xcbbfae, 0, -0.997, z0, 0, Math.PI / 2); }
    // Cast-iron radiator under the photographs.
    for (let i = 0; i < 11; i++) put("paint", rbox(0.10, 0.60, 0.058, 0.024, 2), 0x8d8571, -0.725, -0.60, -3.2 + i * 0.076); put("plain", cyl(0.012, 0.012, 0.16, 8), IRON, -0.725, -0.92, -3.28); shade(-0.78, -0.9, -3.24, -0.67, -0.30, -2.40);
    put("wood", rbox(0.36, 0.03, 0.74, 0.01, 2), WOOD, 0.61, -0.2, -5.2); put("wood", box(0.32, 0.10, 0.68), WOOD_D, 0.62, -0.26, -5.2); for (const [x, z] of [[0.47, -5.52], [0.47, -4.88], [0.76, -5.52], [0.76, -4.88]]) put("wood", cyl(0.018, 0.012, 0.7, 8), WOOD_D, x, -0.65, z); shade(0.45, -0.31, -5.56, 0.79, -0.19, -4.84);
    put("plain", cyl(0.055, 0.035, 0.20, 16), 0x3d4a48, 0.62, -0.085, -5.42); for (let i = 0; i < 7; i++) { const a = i * 0.9; put("plain", tube([[0.62, 0.0, -5.42], [0.62 + Math.cos(a) * 0.05, 0.16, -5.42 + Math.sin(a) * 0.05], [0.62 + Math.cos(a) * 0.13, 0.30 + 0.05 * (i % 3), -5.42 + Math.sin(a) * 0.13]], 0.0028, 8, 4), 0x3a3022); }     // dead stalks in a vase
    for (const [k, z, y, t] of [["photo1", -1.95, 0.62, 0.02], ["photo2", -2.35, 0.50, -0.05], ["photo3", -3.35, 0.62, 0.01]]) { at(-0.8, y, z, Math.PI / 2); put("wood", box(0.27, 0.35, 0.022), WOOD_D, 0, 0, 0.012, 0, 0, t); put("art", pic(k, 0.215, 0.29), 0xffffff, 0, 0, 0.0245, 0, 0, t); } room0();
    // The stairwell.
    {
      const { z0, z1, x1 } = STAIR, L = z1 - z0, zc = (z0 + z1) / 2, DW = 0x8c826c;
      sheet("paper", L, 4.6, x1, R.top - 2.3, zc, -Math.PI / 2, 0, PAPER, wallTint, 0.4); sheet("paper", x1 - R.x1, 4.6, (x1 + R.x1) / 2, R.top - 2.3, z1, Math.PI, 0, PAPER, wallTint, 0.1); sheet("paper", x1 - R.x1, 4.6, (x1 + R.x1) / 2, R.top - 2.3, z0, 0, 0, PAPER, wallTint, 0.8); sheet("paint", x1 - R.x1, L, (x1 + R.x1) / 2, R.top, zc, 0, Math.PI / 2, 0xb9b2a4, ceilTint);
      put("wood", box(0.05, 0.30, L), WOOD_D, R.x1 + 0.02, -1.15, zc);
      for (let i = 0; i < 9; i++) { const y = -1.18 - i * 0.185, z = z1 - 0.12 - i * 0.225; put("wood", box(x1 - R.x1 - 0.04, 0.03, 0.26), OAK, (x1 + R.x1) / 2 + 0.02, y, z); put("wood", box(x1 - R.x1 - 0.04, 0.17, 0.016), WOOD_D, (x1 + R.x1) / 2 + 0.02, y - 0.09, z - 0.10); }
      const xr = R.x1 - 0.03; put("wood", rbox(0.06, 0.05, L + 0.02, 0.018, 2), WOOD_D, xr, -0.09, zc);
      for (let i = 0; i <= 13; i++) put("paint", cyl(0.014, 0.014, 0.88, 8), DW, xr, -0.55, z0 + 0.09 + i * (L - 0.18) / 13); put("paint", box(0.05, 0.045, L), DW, xr, -0.975, zc);
      for (const z of [z0 + 0.02, z1 - 0.02]) { put("wood", box(0.085, 1.06, 0.085), WOOD_D, xr, -0.47, z); put("wood", ball(0.052), WOOD_D, xr, 0.10, z); }
      solid(0.10, 1.0, L, xr, -0.5, zc);
    }
    // The way into the roof, its board not quite back in its frame.
    at(0.02, R.top, -3.45); for (const s of [-1, 1]) { put("paint", box(0.07, 0.035, 0.74), 0x9a917d, s * 0.335, -0.016, 0); put("paint", box(0.60, 0.035, 0.07), 0x9a917d, 0, -0.016, s * 0.335); } put("plain", box(0.60, 0.004, 0.60), 0x010101, 0, -0.003, 0); put("paint", box(0.58, 0.018, 0.56), 0x857b66, 0.055, -0.020, -0.045, 0, 0.13, 0.03); put("plain", ball(0.012), IRON, 0.05, -0.04, 0.18); room0();
    // Shoes in a row along the wall under the coat; a clock; the light, off.
    for (const [x, z, ry, hex] of [[0.63, -1.78, 1.45, 0x211a14], [0.63, -1.90, 1.62, 0x211a14], [0.60, -2.10, 1.5, 0x2f2a26], [0.61, -2.22, 1.68, 0x2f2a26]]) { put("cloth", rbox(0.085, 0.05, 0.26, 0.022, 4), hex, x, -0.97, z, 0, ry); put("cloth", rbox(0.082, 0.085, 0.12, 0.03, 3), hex, x + 0.065, -0.95, z, 0, ry); }
    put("wood", cyl(0.155, 0.155, 0.045, 28), WOOD_D, 0.775, 0.80, 1.0, 0, 0, Math.PI / 2); { const g = new THREE.CircleGeometry(0.130, 28), u = g.attributes.uv, [a, b, c, d2] = ART.clock; for (let i = 0; i < u.count; i++) u.setXY(i, a + (c - a) * u.getX(i), 1 - d2 + (d2 - b) * u.getY(i)); g.userData.mapped = true; put("art", g, 0xffffff, 0.750, 0.80, 1.0, 0, -Math.PI / 2); }
    put("plain", cyl(0.0035, 0.0035, 0.26, 5), IRON, 0, R.top - 0.13, -1.7); put("cloth", cyl(0.08, 0.17, 0.16, 22, true), 0x5e533e, 0, R.top - 0.34, -1.7);
  }

  // ---- The same furniture in the same places, as you'd choose it now ----
  function clockAt(x, y, z) { put("plain", cyl(0.155, 0.155, 0.035, 32), 0xe9e6df, x, y, z, 0, 0, Math.PI / 2); const g = new THREE.CircleGeometry(0.140, 30), u = g.attributes.uv, [a, b, c, d2] = ART.clock; for (let i = 0; i < u.count; i++) u.setXY(i, a + (c - a) * u.getX(i), 1 - d2 + (d2 - b) * u.getY(i)); g.userData.mapped = true; put("art", g, 0xffffff, x - 0.0185, y, z, 0, -Math.PI / 2); }
  function homeRoom() {
    // The bed, made: an upholstered headboard, a plump quilt turned back, a throw.
    const LINEN = 0xf6f3ec, QUILT = 0xb9c9c4, BLUE = 0x8ba0a6;
    at(-1.46, -1, -1.72);
    put("cloth", rbox(1.46, 0.74, 0.09, 0.04, 5), BLUE, 0, 0.74, -1.02); for (const x of [-0.36, 0, 0.36]) put("cloth", rbox(0.012, 0.66, 0.012, 0.004, 1), 0x788d93, x, 0.75, -0.972);
    put("wood", box(1.42, 0.16, 2.02), WOOD, 0, 0.27, 0); for (const x of [-0.62, 0.62]) for (const z of [-0.9, 0.9]) put("wood", cyl(0.028, 0.020, 0.19, 10), WOOD_D, x, 0.095, z);
    put("cloth", rbox(1.38, 0.22, 1.98, 0.07), LINEN, 0, 0.455, 0);
    const quilt = (w, d, z0, lift, hex, over = 0.24) => put("cloth", bend(new THREE.PlaneGeometry(w, d, LOW ? 22 : 40, LOW ? 14 : 30).rotateX(-Math.PI / 2), (v) => { const x = v.x, z = v.z + z0, o = Math.max(0, Math.abs(x) - 0.70), e = Math.max(0, z - 0.99); v.set(o ? Math.sign(x) * (0.70 + lift * 0.55 + 0.045 * ease(0, 0.08, o) + 0.010 * Math.sin(z * 13)) : x, 0.592 + lift + 0.030 * Math.cos(x * 6.2) * Math.cos(z * 7.4) * (o ? 0 : 1) + 0.006 * Math.sin(x * 19 + z * 11) - Math.min(over, o * 1.05) - e * 1.2, Math.min(z, 1.0) + 0.012 * Math.sin(x * 6)); }), hex);
    quilt(1.86, 1.42, 0.32, 0.03, QUILT); quilt(1.80, 0.24, -0.37, 0.062, LINEN); quilt(1.90, 0.46, 0.62, 0.048, 0xd48c62, 0.26);
    put("cloth", pillow(0.64, 0.26, 0.42), LINEN, -0.33, 0.70, -0.74, 0.42, 0.04); put("cloth", pillow(0.64, 0.26, 0.42), LINEN, 0.33, 0.70, -0.74, 0.42, -0.04); put("cloth", pillow(0.40, 0.18, 0.34), 0xe0b45c, 0.02, 0.76, -0.56, 0.75, 0.05);
    room0(); solid(1.48, 0.75, 2.12, -1.46, -0.62, -1.72);
    shade(-2.17, -0.80, -2.74, -0.76, -0.40, -0.70); shade(-2.17, -0.4, -2.78, -0.75, 0.10, -2.70);
    // Nightstand: white, an oak top; the lamp, tonight's book, a glass of water.
    at(-0.46, -1, -2.55);
    put("paint", rbox(0.46, 0.34, 0.40, 0.012, 2), 0xf2efe8, 0, 0.33, 0); put("wood", rbox(0.50, 0.024, 0.43, 0.008, 2), WOOD, 0, 0.511, 0); for (const [x, z] of [[-0.19, -0.16], [0.19, -0.16], [-0.19, 0.16], [0.19, 0.16]]) put("wood", cyl(0.016, 0.012, 0.16, 8), WOOD, x, 0.08, z);
    for (const y of [0.41, 0.25]) { put("paint", box(0.42, 0.145, 0.012), 0xfaf8f3, 0, y, 0.204); put("plain", ball(0.013), BRASS, 0, y, 0.217); }
    put("plain", lampBase(), 0xe9e0d0, -0.115, 0.524, 0); put("plain", cyl(0.006, 0.006, 0.08, 8), BRASS, -0.115, 0.74, 0);
    put("wood", box(0.125, 0.022, 0.185), 0x3f7f97, 0.12, 0.534, 0.10, 0, 0.25); put("plain", box(0.118, 0.014, 0.176), 0xf4efe2, 0.121, 0.534, 0.101, 0, 0.25);
    room0(); solid(0.48, 0.52, 0.42, -0.46, -0.74, -2.55); shade(-0.72, -0.84, -2.78, -0.20, -0.48, -2.33);
    lampShade = mesh(cyl(0.095, 0.125, 0.17, 30, true), matte({ ...cloth, color: 0xf2e6cf, roughness: 0.95, side: THREE.DoubleSide, emissive: 0xffc27c, emissiveIntensity: 0 }), -0.575, -0.215, -2.55, false); add(lampShade);
    if (rung === 0) { lampLight = add(new THREE.PointLight(0xffc790, LAMP_I, 9, 1.5)); lampLight.position.set(-0.575, -0.20, -2.55); lampLight._lowKept = true; }
    // Wardrobe: plain white doors, both shut, a long mirror on one; baskets on top.
    at(1.88, -1, -0.55, -Math.PI / 2);
    const W0 = 0xf3f0ea; put("paint", box(1.24, 1.98, 0.56), W0, 0, 1.03, 0); put("wood", box(1.20, 0.05, 0.50), WOOD_D, 0, 0.025, 0); put("wood", box(1.28, 0.028, 0.60), WOOD, 0, 2.034, 0.01);
    for (const s of [-1, 1]) { put("paint", rbox(0.606, 1.90, 0.020, 0.005, 2), 0xfaf8f3, s * 0.306, 1.03, 0.291); put("wood", rbox(0.018, 0.26, 0.022, 0.007, 2), WOOD_D, s * 0.045, 1.05, 0.313); }
    put("plain", box(0.44, 1.56, 0.012), 0xc9c4b8, 0.312, 1.09, 0.301);
    for (const [x, w, c] of [[-0.32, 0.44, 0xd2b083], [0.24, 0.50, 0xc49f70]]) put("cloth", rbox(w, 0.20, 0.38, 0.03, 3), c, x, 2.15, 0.02); room0();
    [[0.045, 0xc8643f, 0.05], [0.032, 0x3f7f97, -0.14], [0.050, 0xe0b45c, 0.10], [0.028, 0xf0ece2, -0.06], [0.040, 0x6f9a7c, 0.16], [0.055, 0x4f6f8a, -0.09]].reduce((y, [h, hex, ry]) => { put("wood", box(0.165, h, 0.235), hex, 1.468, y + h / 2, -0.20, 0, ry); return y + h; }, -1);
    solid(0.62, 2.0, 1.28, 1.88, 0, -0.55); solid(0.2, 0.3, 0.26, 1.47, -0.85, -0.20); solid(0.20, 1.8, 0.10, 1.50, 0, -1.0);
    shade(1.60, -0.96, -1.17, 2.18, 1.03, 0.07); U.uOccA.value[0].set(1.56, -1, -1.2); U.uOccB.value[0].set(2.2, 1.06, 0.1); U.uOccA.value[1].set(-2.18, -0.75, -2.75); U.uOccB.value[1].set(-0.74, -0.36, -0.68);
    // Desk by the door: a closed laptop, pens, a plant, a small white lamp.
    at(1.90, -1, 1.42, -Math.PI / 2);
    put("wood", rbox(1.12, 0.030, 0.58, 0.008, 2), WOOD, 0, 0.755, 0); put("paint", box(0.36, 0.62, 0.50), 0xf2efe8, 0.36, 0.43, -0.01); for (const y of [0.62, 0.43, 0.23]) { put("paint", box(0.33, 0.175, 0.014), 0xfaf8f3, 0.36, y, 0.247); put("wood", box(0.09, 0.014, 0.016), WOOD_D, 0.36, y + 0.05, 0.258); } for (const z of [-0.23, 0.23]) put("wood", box(0.040, 0.74, 0.040), WOOD, -0.50, 0.37, z);
    put("plain", rbox(0.33, 0.016, 0.23, 0.006, 2), 0xc3c8cb, -0.08, 0.779, 0.05, 0, 0.06); put("art", pic("page", 0.21, 0.29).rotateX(-Math.PI / 2), 0xffffff, -0.36, 0.7715, 0.06, 0, 0.18);
    put("plain", cyl(0.036, 0.034, 0.095, 16), 0x6f9a7c, 0.20, 0.818, -0.16); [[0.01, 0x3f7f97], [-0.012, 0xe0b45c], [0.002, 0xc8643f]].forEach(([x, c], i) => put("plain", cyl(0.0035, 0.0035, 0.16, 6), c, 0.20 + x, 0.87, -0.16 + (i - 1) * 0.012, (i - 1) * 0.16, 0, x * 14));
    put("plain", cyl(0.070, 0.075, 0.016, 20), W0, 0.44, 0.778, -0.12); put("plain", tube([[0.44, 0.78, -0.12], [0.45, 0.98, -0.15], [0.40, 1.14, -0.12], [0.31, 1.17, -0.02]], 0.007, 14, 7), W0); put("plain", new THREE.ConeGeometry(0.075, 0.11, LOW ? 12 : 22, 1, true), W0, 0.28, 1.13, 0.02, 0.35, 0, -0.5); room0(); plant(1.99, -0.23, 1.90, 0.95, 0xd48c62);
    solid(0.58, 0.76, 1.14, 1.90, -0.62, 1.42); shade(1.62, -0.94, 0.88, 2.18, -0.23, 1.96);
    clockAt(2.182, 0.90, 0.5);
    // A chair at the foot of the bed, tomorrow's jumper folded on the seat.
    at(-1.02, -1, 0.04, Math.PI + 0.42);
    put("wood", rbox(0.44, 0.032, 0.42, 0.012, 2), WOOD, 0, 0.455, 0); for (const x of [-0.18, 0.18]) { put("wood", cyl(0.017, 0.012, 0.45, 10), WOOD, x, 0.225, -0.17); put("wood", cyl(0.017, 0.012, 0.45, 10), WOOD, x, 0.225, 0.17, 0.06); put("wood", cyl(0.013, 0.016, 0.42, 10), WOOD, x, 0.66, 0.205, -0.10); }
    put("wood", bend(rbox(0.42, 0.13, 0.022, 0.010, 4), (v) => { v.z += 0.9 * v.x * v.x * -0.4; }), WOOD, 0, 0.86, 0.232, -0.10);
    put("cloth", rbox(0.32, 0.062, 0.27, 0.030, 4), 0xc9705a, 0, 0.503, 0.0, 0, 0.05); put("cloth", rbox(0.30, 0.050, 0.25, 0.024, 4), 0x4f6f8a, 0.005, 0.553, 0.0, 0, -0.06); room0();
    solid(0.46, 0.95, 0.60, -1.04, -0.52, 0.10, 0.42); shade(-1.25, -0.56, -0.18, -0.80, -0.50, 0.26);
    // Shelves by the door: books that get read, two boxes, a plant.
    at(-2.03, -1, 1.32, Math.PI / 2);
    for (const x of [-0.45, 0.45]) put("wood", box(0.024, 1.62, 0.28), WOOD, x, 0.81, 0); put("paint", box(0.9, 1.62, 0.010), 0xefebe2, 0, 0.81, -0.135); for (let i = 0; i < 5; i++) put("wood", box(0.88, 0.022, 0.28), WOOD, 0, 0.05 + i * 0.385, 0); put("wood", box(0.94, 0.03, 0.30), WOOD, 0, 1.63, 0);
    books(-0.42, 0.16, 0.446, 0.02, 0.29); books(-0.02, 0.42, 0.831, 0.02, 0.28); books(-0.42, 0.10, 1.216, 0.02, 0.27); for (const x of [-0.22, 0.22]) { put("cloth", rbox(0.38, 0.27, 0.25, 0.02, 3), 0xd2b083, x, 0.20, 0.01); put("plain", box(0.09, 0.03, 0.006), 0xf4efe2, x, 0.24, 0.138); }
    put("wood", box(0.18, 0.23, 0.014), WOOD_D, 0.31, 0.575, 0.05, -0.12); put("art", pic("photo1", 0.155, 0.20), 0xffffff, 0.31, 0.576, 0.0585, -0.12); put("plain", ball(0.075, 1, 1.15, 1), 0x8ba0a6, -0.26, 0.92, 0.02); put("plain", cyl(0.024, 0.036, 0.06, 14), 0x8ba0a6, -0.26, 1.02, 0.02); put("cloth", rbox(0.20, 0.14, 0.17, 0.05, 4), 0xc9a27a, 0.28, 1.30, 0.02); for (const s of [-1, 1]) put("cloth", ball(0.032), 0xc9a27a, 0.28 + s * 0.07, 1.39, 0.02); room0();
    plant(-2.03, 0.645, 1.52, 1.05); solid(0.3, 1.6, 0.92, -2.03, -0.2, 1.32); shade(-2.17, -0.98, 0.86, -1.90, 0.63, 1.78);
    put("art", bend(pic("rug", 1.9, 1.3, 4).rotateX(-Math.PI / 2), (v) => { v.y = 0.008; }), 0xffffff, 0.16, -0.996, -0.42, 0, 0.0);
    for (const [x, z, ry] of [[-0.62, -1.30, 1.57], [-0.62, -1.42, 1.57]]) { put("cloth", rbox(0.088, 0.024, 0.25, 0.011, 4), 0xf0e6d6, x, -0.985, z, 0, ry); put("cloth", rbox(0.092, 0.050, 0.13, 0.024, 4), 0xd48c62, x - 0.055, -0.968, z, 0, ry); }
    // A painting of the bay over the bed's foot, two photographs beside it.
    at(R.x0, 0.52, -0.45, Math.PI / 2); put("wood", box(0.68, 0.54, 0.022), WOOD, 0, 0, 0.012); put("art", pic("lake", 0.62, 0.48), 0xffffff, 0, 0, 0.0245); for (const [k, x, y] of [["photo2", -0.62, 0.13], ["photo3", -0.62, -0.19]]) { put("wood", box(0.21, 0.27, 0.020), 0xf4f1ea, x, y, 0.011); put("art", pic(k, 0.185, 0.245), 0xffffff, x, y, 0.0225); } room0();
    // A paper globe on the ceiling, off.
    put("plain", cyl(0.045, 0.045, 0.022, 16), 0xf4f1ea, -0.1, R.top - 0.012, 0.25); put("plain", cyl(0.003, 0.003, 0.30, 5), 0xf4f1ea, -0.1, R.top - 0.16, 0.25); put("cloth", bend(new THREE.SphereGeometry(0.21, LOW ? 16 : 28, LOW ? 12 : 22), (v) => { v.y *= 0.9; }), 0xfaf6ec, -0.1, R.top - 0.46, 0.25);
    lineAt.push(...[-0.36, -0.18, 0, 0.18, 0.36].map((q) => [DOOR.cx - 0.62 + q, R.z1 + 1.40, 0, -1]));
  }
  function lampBase() { return new THREE.LatheGeometry([[0, 0], [0.050, 0], [0.066, 0.05], [0.070, 0.10], [0.050, 0.155], [0.016, 0.180], [0.012, 0.200], [0, 0.200]].map(([x, y]) => new THREE.Vector2(x, y)), LOW ? 14 : 26); }
  // The hallway outside: white doors, family photographs, a console table with
  // a plant on it, a radiator, and the stairs going down on the right.
  function homeHall() {
    for (const [x, z, sd] of [[-0.8, -1.0, 1], [0.8, -3.9, -1], [-0.8, -4.8, 1]]) {
      at(x, -1, z, sd * Math.PI / 2); put("paint", box(0.80, 2.0, 0.036), 0xf6f3ed, 0, 1.012, 0.004); for (const [py, ph] of [[1.50, 0.76], [0.62, 0.76]]) { put("paint", box(0.56, ph, 0.004), 0xdedad0, 0, py, 0.0225); put("paint", box(0.52, ph - 0.04, 0.010), 0xf6f3ed, 0, py, 0.0225); }
      put("plain", cyl(0.024, 0.024, 0.010, 18), 0xb8bbbd, 0.33, 1.0, 0.026, Math.PI / 2); put("plain", tube([[0.33, 1.0, 0.024], [0.33, 1.0, 0.062], [0.31, 1.0, 0.070], [0.23, 1.0, 0.070]], 0.0085, 14, 8), 0xc4c7c9);
      for (const q of [-0.455, 0.455]) put("paint", box(0.09, 2.08, 0.05), TRIM, q, 1.04, 0.012); put("paint", box(1.0, 0.09, 0.05), TRIM, 0, 2.08, 0.012);
    }
    room0(); lineAt.push(...[-0.34, -0.17, 0, 0.17, 0.34].map((q) => [-0.77, -4.8 + q, 1, 0]));
    for (let i = 0; i < 5; i++) put("art", bend(pic("runner", 1.38, 0.72, 2).rotateX(-Math.PI / 2), (v) => { v.y = 0.006; }), 0xffffff, 0, -0.997, 0.35 - i * 1.38, 0, Math.PI / 2);
    put("paint", rbox(0.085, 0.60, 0.84, 0.012, 2), 0xf6f5f1, -0.735, -0.60, -2.82); for (let i = 0; i < 20; i++) put("paint", box(0.006, 0.54, 0.018), 0xe2dfd8, -0.692, -0.60, -3.21 + i * 0.041); put("plain", cyl(0.010, 0.010, 0.16, 8), 0xc4c7c9, -0.725, -0.92, -3.28); shade(-0.78, -0.9, -3.24, -0.69, -0.30, -2.40);
    put("wood", rbox(0.36, 0.03, 0.74, 0.01, 2), WOOD, 0.61, -0.2, -5.2); for (const [x, z] of [[0.47, -5.52], [0.47, -4.88], [0.76, -5.52], [0.76, -4.88]]) put("wood", cyl(0.014, 0.010, 0.78, 8), WOOD, x, -0.60, z); put("wood", box(0.30, 0.018, 0.66), WOOD, 0.62, -0.74, -5.2); put("cloth", rbox(0.26, 0.18, 0.30, 0.03, 3), 0xd2b083, 0.62, -0.64, -5.33); shade(0.45, -0.24, -5.56, 0.79, -0.19, -4.84);
    plant(0.62, -0.185, -5.42, 1.25, 0x8ba0a6); put("plain", cyl(0.055, 0.035, 0.03, 18), 0xe0b45c, 0.54, -0.17, -5.16);
    for (const [k, z, y] of [["photo1", -1.80, 0.60], ["photo2", -2.18, 0.60], ["photo3", -3.35, 0.60], ["photo1", -3.72, 0.60]]) { at(-0.8, y, z, Math.PI / 2); put("wood", box(0.27, 0.35, 0.022), WOOD, 0, 0, 0.012); put("art", pic(k, 0.235, 0.31), 0xffffff, 0, 0, 0.0245); } room0();
    const { z0, z1, x1 } = STAIR, L = z1 - z0, zc = (z0 + z1) / 2, xm = (x1 + R.x1) / 2, w = x1 - R.x1;
    sheet("paper", L, 4.6, x1, R.top - 2.3, zc, -Math.PI / 2, 0, PAPER, null, 0.4); sheet("paper", w, 4.6, xm, R.top - 2.3, z1, Math.PI, 0, PAPER, null, 0.1); sheet("paper", w, 4.6, xm, R.top - 2.3, z0, 0, 0, PAPER, null, 0.8); sheet("paint", w, L, xm, R.top, zc, 0, Math.PI / 2, 0xb9b2a4, null);
    put("paint", box(0.05, 0.30, L), TRIM, R.x1 + 0.02, -1.15, zc); for (let i = 0; i < 9; i++) { const y = -1.18 - i * 0.185, z = z1 - 0.12 - i * 0.225; put("wood", box(w - 0.04, 0.03, 0.26), OAK, xm + 0.02, y, z); put("paint", box(w - 0.04, 0.17, 0.016), TRIM, xm + 0.02, y - 0.09, z - 0.10); }
    const xr = R.x1 - 0.03; put("wood", rbox(0.06, 0.05, L + 0.02, 0.018, 2), WOOD, xr, -0.09, zc); for (let i = 0; i <= 13; i++) put("paint", box(0.022, 0.88, 0.022), TRIM, xr, -0.55, z0 + 0.09 + i * (L - 0.18) / 13); put("paint", box(0.05, 0.045, L), TRIM, xr, -0.975, zc); for (const z of [z0 + 0.02, z1 - 0.02]) { put("paint", box(0.080, 1.06, 0.080), TRIM, xr, -0.47, z); put("wood", box(0.095, 0.025, 0.095), WOOD, xr, 0.07, z); } solid(0.10, 1.0, L, xr, -0.5, zc);
    for (const [x, z, ry, hex] of [[0.63, -1.78, 1.55, 0xf0ece2], [0.63, -1.90, 1.59, 0xf0ece2], [0.62, -2.10, 1.55, 0x4f6f8a], [0.62, -2.22, 1.60, 0x4f6f8a]]) { put("cloth", rbox(0.085, 0.028, 0.27, 0.012, 3), 0xfaf8f3, x, -0.984, z, 0, ry); put("cloth", rbox(0.080, 0.055, 0.25, 0.026, 4), hex, x, -0.952, z, 0, ry); put("cloth", rbox(0.078, 0.080, 0.12, 0.03, 3), hex, x + 0.062, -0.935, z, 0, ry); }
    clockAt(0.782, 0.80, 1.0); put("plain", cyl(0.003, 0.003, 0.22, 5), 0xf4f1ea, 0, R.top - 0.11, -1.7); put("cloth", cyl(0.13, 0.16, 0.15, 26, true), 0xfaf6ec, 0, R.top - 0.30, -1.7);
  }

  // A dressing gown hung by its loop from one peg: no shoulders in it, the
  // cloth gathered at the top, both sleeves hanging, the belt through its loops.
  function robe(tint) {
    const C = 0xe7b7a0, D = 0xd9a48c, SH = [[0, 0.035, 0.030], [0.06, 0.085, 0.055], [0.16, 0.140, 0.075], [0.40, 0.170, 0.082], [0.70, 0.190, 0.088], [1, 0.205, 0.092]];
    const at2 = (dn) => { let i = 0; while (i < SH.length - 2 && dn > SH[i + 1][0]) i++; const k = ease(SH[i][0], SH[i + 1][0], dn); return [1, 2].map((j) => SH[i][j] + (SH[i + 1][j] - SH[i][j]) * k); };
    tint(bend(new THREE.CylinderGeometry(0.5, 0.5, 1, LOW ? 28 : 56, LOW ? 12 : 24, true), (v) => { const dn = 0.5 - v.y, a = Math.atan2(v.z, v.x), [w, d] = at2(dn), f = 1 + (0.05 + 0.13 * dn) * Math.sin(a * 9 + 0.6 + dn) + 0.05 * dn * Math.sin(a * 17 + 2); v.set(Math.cos(a) * w * f, -0.03 - dn * 1.18, Math.max(0.018, 0.105 + Math.sin(a) * d * f)); }), C);
    for (const s of [-1, 1]) {
      tint(bend(new THREE.CylinderGeometry(0.052, 0.070, 0.62, LOW ? 10 : 16, 8, true), (v) => { const dn = 0.31 - v.y; v.x = v.x * 0.8 + s * (0.105 + 0.085 * ease(0, 0.5, dn)); v.z = v.z * 0.7 * (1 + 0.12 * Math.sin(dn * 16)) + 0.135; v.y -= 0.47; }), D);
      tint(new THREE.CylinderGeometry(0.073, 0.074, 0.09, LOW ? 10 : 16, 1, true).scale(0.82, 1, 0.74).translate(s * 0.190, -0.76, 0.135), 0xf7efe6);
      tint(bend(new THREE.PlaneGeometry(0.075, 0.74, 2, 10), (v) => { const t = 0.37 - v.y; v.set(s * 0.018 + (v.x * 0.6 + s * 0.052 * Math.sin(Math.min(1, t / 0.74) * 3.0)), -0.05 - t, 0.105 + at2(Math.min(1, t / 1.18))[1] * 1.12 + 0.006); }), 0xf7efe6);
      tint(tube([[s * 0.02, -0.66, 0.205], [s * 0.045, -0.80, 0.215], [s * 0.05, -1.02, 0.212]], 0.010, 10, 6), D);
      tint(rbox(0.115, 0.14, 0.014, 0.005, 2).translate(s * 0.105, -0.86, 0.196), D);
    }
    tint(rbox(0.30, 0.048, 0.016, 0.006, 3).translate(0, -0.655, 0.198), D); tint(new THREE.TorusGeometry(0.020, 0.004, 5, 14).translate(0, -0.012, 0.105), 0xf7efe6);
  }

  // ---- The tall shape ----
  // A long overcoat on its peg with a hat hung over it and boots stood under
  // it: exactly a man, at exactly a man's height, until a light says whose
  // they are. Built from the hook down, so that a touch swings it.
  let coat = null;
  {
    const parts = [], tint = (g, hex, k = 1) => { _col.set(hex); const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set([_col.r * k, _col.g * k, _col.b * k], i * 3); g.setAttribute("color", new THREE.BufferAttribute(c, 3)); if (!g.index) { const ix = []; for (let i = 0; i < n; i++) ix.push(i); g.setIndex(ix); } mapPart(g, "cloth"); parts.push(g); };
    if (HOME) robe(tint); else {
    const CL = 0x5a534a;
    const lerpK = (K, t) => { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const s = ease(K[i][0], K[i + 1][0], t); return [1, 2].map((j) => K[i][j] + (K[i + 1][j] - K[i][j]) * s); };
    const SH = [[0, 0.070, 0.055], [0.045, 0.125, 0.075], [0.095, 0.215, 0.098], [0.15, 0.232, 0.108], [0.45, 0.205, 0.105], [0.62, 0.222, 0.112], [1, 0.285, 0.140]];
    tint(bend(new THREE.CylinderGeometry(0.5, 0.5, 1, LOW ? 26 : 46, LOW ? 12 : 22, true), (v) => { const dn = 0.5 - v.y, a = Math.atan2(v.z, v.x), [w, d] = lerpK(SH, dn), low = ease(0.3, 1, dn), f = 1 + low * (0.10 * Math.sin(a * 7 + 0.6) + 0.055 * Math.sin(a * 12 + 2)) + 0.012 * Math.sin(dn * 22 + a * 2); v.set(Math.cos(a) * w * f, -0.13 - dn * 1.28 + 0.018 * low * Math.sin(a * 3), Math.max(0.018, 0.135 + Math.sin(a) * d * f)); }), CL);
    for (const s of [-1, 1]) {
      tint(tube([[s * 0.185, -0.245, 0.135], [s * 0.262, -0.34, 0.135], [s * 0.292, -0.56, 0.145], [s * 0.300, -0.76, 0.170], [s * 0.292, -0.93, 0.195]], 0.060, 18, 10), CL, 0.94);
      tint(new THREE.SphereGeometry(0.066, 12, 9).scale(1.1, 0.9, 1).translate(s * 0.198, -0.262, 0.135), CL);
      tint(new THREE.CylinderGeometry(0.063, 0.062, 0.05, 12, 1, true).rotateX(-0.12).translate(s * 0.292, -0.925, 0.194), 0x4a443c);
      tint(rbox(0.13, 0.055, 0.016, 0.006, 2).translate(s * 0.135, -0.86, 0.249), 0x4f4941);
      tint(bend(new THREE.PlaneGeometry(0.085, 0.34, 3, 6), (v) => { v.set(s * (0.052 + v.x * 0.9 - v.y * 0.10), v.y - 0.33, 0.236 + 0.012 * Math.cos(v.y * 8)); }), 0x665e53);
    }
    // The collar turned up round a scarf: nothing between it and the hat.
    tint(bend(new THREE.CylinderGeometry(0.108, 0.088, 0.13, LOW ? 14 : 24, 2, true), (v) => { v.z = v.z * 0.86 + 0.135; v.y += -0.095 + 0.02 * Math.cos(Math.atan2(v.z - 0.135, v.x)); }), 0x524b42);
    tint(new THREE.TorusGeometry(0.066, 0.036, LOW ? 6 : 9, LOW ? 12 : 20).rotateX(1.45).scale(1.08, 0.9, 0.95).translate(0, -0.085, 0.145), 0x8a5f45); tint(rbox(0.080, 0.44, 0.030, 0.012, 4).rotateZ(0.05).translate(0.050, -0.32, 0.252), 0x8a5f45);
    tint(new THREE.CircleGeometry(0.082, 14).rotateX(-Math.PI / 2).translate(0, -0.055, 0.135), 0x050506);
    tint(box(0.010, 0.98, 0.006).rotateX(-0.028).translate(0.004, -0.78, 0.258), 0x1b1c1f); for (let i = 0; i < 4; i++) tint(new THREE.CylinderGeometry(0.014, 0.014, 0.008, 10).rotateX(Math.PI / 2).translate(0.034, -0.50 - i * 0.17, 0.250 + i * 0.005), 0x16120f);
    // Hat: brim dipped at the front, a pinched crown.
    tint(bend(new THREE.CylinderGeometry(0.158, 0.158, 0.010, LOW ? 20 : 34, 1), (v) => { const a = Math.atan2(v.z, v.x), q = Math.hypot(v.x, v.z) / 0.158; v.y += 0.020 + q * q * (0.012 * Math.cos(a * 2) - 0.016 * Math.sin(a)); v.z = v.z * 0.90 + 0.140; }), 0x4a3c2f);
    tint(bend(new THREE.CylinderGeometry(0.076, 0.095, 0.115, LOW ? 18 : 30, 4), (v) => { if (v.y > 0.05) v.y -= 0.028 * Math.exp(-((v.x / 0.03) ** 2)); if (v.y > 0) { v.x *= 1 - 0.16 * Math.max(0, v.z / 0.09) * (v.y / 0.057); } v.y += 0.080; v.z = v.z * 1.08 + 0.138; }), 0x4a3c2f); tint(new THREE.CylinderGeometry(0.0965, 0.0975, 0.026, 26, 1, true).scale(1, 1, 1.08).translate(0, 0.040, 0.138), 0x100e0d);
    }
    coat = add(mesh(mergeGeometries(parts.map((g) => { for (const k of Object.keys(g.attributes)) if (!/^(position|normal|uv|color)$/.test(k)) g.deleteAttribute(k); return g; })), matte({ ...cloth, vertexColors: true, roughness: 0.98, side: THREE.DoubleSide }), COAT.x, HOOK, COAT.z));
    parts.forEach((g) => g.dispose());
    coat.rotation.order = "YXZ"; coat.rotation.y = COAT.ry; coat.name = "coat";
    at(COAT.x, -1, COAT.z, COAT.ry); put("wood", box(0.70, 0.10, 0.022), WOOD_D, 0, 1.80, 0.012); for (const x of [-0.26, 0, 0.26]) { put("plain", cyl(0.008, 0.010, 0.10, 8), BRASS, x, 1.80, 0.06, Math.PI / 2 - 0.30); put("plain", ball(0.013), BRASS, x, 1.815, 0.112); }
    if (HOME) { put("cloth", bend(rbox(0.26, 0.30, 0.09, 0.03, 4), (v) => { v.x *= 1 + 0.15 * (0.5 - v.y); }), 0xe9dcc3, -0.29, 1.36, 0.075); for (const q of [-0.07, 0.07]) put("cloth", tube([[-0.29 + q, 1.48, 0.075], [-0.262 + q * 0.3, 1.70, 0.085], [-0.26, 1.80, 0.09]], 0.007, 8, 5), 0xc9a27a); } else
    put("cloth", rbox(0.10, 0.52, 0.05, 0.020, 4), 0x6d675a, -0.265, 1.52, 0.055, 0, 0, -0.03);        // a bag on the next peg
    if (!HOME) for (const s of [-1, 1]) { put("cloth", bend(cyl(0.062, 0.052, 0.33, 14, true), (v) => { v.x += 0.006 * Math.sin(v.y * 30); }), 0x15120f, s * 0.085, 0.235, 0.115); put("cloth", rbox(0.098, 0.085, 0.27, 0.035, 5), 0x15120f, s * 0.090, 0.045, 0.165, 0, s * 0.10); } room0();
    // You can't walk into it, only up to it.
    if (hall) solid(0.24, 1.7, 0.5, COAT.x - 0.12, -0.1, COAT.z); else solid(0.54, 1.7, 0.26, COAT.x, -0.1, COAT.z + 0.13);
    const sn = Math.sin(COAT.ry), cs = Math.cos(COAT.ry); shade(COAT.x - 0.22 * Math.abs(cs) + 0.03 * sn, -0.55, COAT.z - 0.22 * Math.abs(sn) + 0.03 * cs, COAT.x + 0.22 * Math.abs(cs) + 0.24 * sn, 0.62, COAT.z + 0.22 * Math.abs(sn) + 0.24 * cs);
  }

  // Everything put() so far, one mesh per material, then the baked light.
  for (const [k, geos] of bins) { const m = add(mesh(mergeGeometries(geos), M[k], 0, 0, 0, k !== "paper" && k !== "floor")); m.name = "kit-" + k; geos.forEach((q) => q.dispose()); bake(m, k); }
  bins.clear();
  bake(coat, "coat"); curtains.forEach((c, i) => bake(c, "curtain" + i + (rung === 1))); if (lampShade) bake(lampShade, "shade");
  // Small things that make their own light: the charger's two standby lamps
  // — the "eyes" — and, on some nights, the gap under a door down the
  // passage with a lamp on behind it.
  const lineOn = rung === 1 || hall;
  {
    const parts = [], glint = (g, r0, g0, b0, x, y, z) => { g.translate(x, y, z); const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set([r0, g0, b0], i * 3); g.setAttribute("color", new THREE.BufferAttribute(c, 3)); parts.push(g); };
    // In the bedroom there is one, and the glass behind it makes the pair.
    for (const q of hall ? [-0.042, 0.042] : [0]) glint(new THREE.SphereGeometry(0.0052, 8, 6), 0.16, 0.85, 0.34, LEDS.x - 0.012, LEDS.y, LEDS.z + q);
    if (lineOn) { if (hall) glint(box(0.004, 0.011, 0.78), 0.85, 0.42, 0.14, -0.772, -0.985, -4.8); else glint(box(0.80, 0.012, 0.004), 0.95, 0.52, 0.20, DOOR.cx - 0.62, -0.987, R.z1 + 1.398); }
    add(mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ vertexColors: true }), 0, 0, 0, false)).receiveShadow = false; parts.forEach((g) => g.dispose());
    const brick = add(mesh(rbox(0.055, 0.040, 0.17, 0.008, 2), M.plain, LEDS.x + (hall ? 0.02 : -0.035), LEDS.y - 0.020, LEDS.z, false)); { const n = brick.geometry.attributes.position.count, c = new Float32Array(n * 3).fill(0.012), b = new Float32Array(n * 3); for (let i = 0; i < n; i++) b[i * 3] = 0.6; brick.geometry.setAttribute("color", new THREE.BufferAttribute(c, 3)); brick.geometry.setAttribute("aBake", new THREE.BufferAttribute(b, 3)); }
  }

  // ---- The looking glass ----
  // No second render: the reflected ray is walked through the room by
  // formula (walls, window, bed, the door behind you, the lamp) and lands on
  // glass gone brown and spotted. The one figure in it is you — a shape the
  // size of you, where you are, moving when you move.
  if (!hall) {
    glassMat = new THREE.ShaderMaterial({
      uniforms: {
        uA: { value: new THREE.Vector3(R.x0, -1, R.z0) }, uB: { value: new THREE.Vector3(R.x1, R.top, R.z1) }, uLift: U.uLift, uWin: U.uWin, uDoor: { value: new THREE.Vector3(DOOR.cx, DOOR.hw, DOOR.top) }, uLampAt: { value: new THREE.Vector3(-0.575, -0.2, -2.55) },
        uAmb: { value: new THREE.Color() }, uPane: { value: new THREE.Color() }, uOld: { value: HOME ? 0 : 1 }, uLed: { value: new THREE.Vector3(LEDS.x - 0.012, LEDS.y, LEDS.z) }, uLamp: { value: 0 }, uYou: { value: new THREE.Vector3(0, 0.62, 9) }, uFlame: { value: new THREE.Vector4(0, -9, 0, 0) }, uShut: { value: rung === 1 ? 1 : 0 },
      },
      vertexShader: "varying vec3 vP; varying vec2 vUv2; void main() { vUv2 = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `
        varying vec3 vP; varying vec2 vUv2; uniform vec3 uA, uB, uDoor, uLampAt, uAmb, uPane, uYou, uLed; uniform vec4 uWin, uFlame; uniform float uLamp, uShut, uLift, uOld;
        float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float s2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
        float slab(vec3 o, vec3 d, vec3 a, vec3 b) { vec3 x = (a - o) / d, y = (b - o) / d, lo = min(x, y), hi = max(x, y); float n = max(lo.x, max(lo.y, lo.z)), f = min(hi.x, min(hi.y, hi.z)); return n < f && n > 0.0 ? n : 1e3; }
        void main() {
          vec3 d = normalize(vP - cameraPosition);
          vec2 w = vP.zy * vec2(1.0, 0.6);
          vec3 n = normalize(vec3(-1.0, 0.010 * (s2(w * 7.0) - 0.5), 0.016 * (s2(w * 5.0 + 9.0) - 0.5)));
          d = reflect(d, n); d += step(abs(d), vec3(1e-4)) * 1e-4;
          vec3 far = max((uA - vP) / d, (uB - vP) / d); float t = min(far.x, min(far.y, far.z)); vec3 p = vP + d * t;
          vec3 e = min(p - uA, uB - p); float c1 = min(max(e.x, e.y), min(max(e.y, e.z), max(e.x, e.z)));
          float open = 0.45 + 0.55 * smoothstep(0.0, 0.7, c1);
          vec3 col = uAmb * (p.y < -0.98 ? 0.012 : 0.022) * (3.0 - 2.0 * uOld) * open;
          col += vec3(1.0, 0.55, 0.24) * uLamp * 0.045 / (0.22 + dot(p - uLampAt, p - uLampAt)) + vec3(1.0, 0.52, 0.22) * uFlame.w * 0.050 / (0.35 + dot(p - uFlame.xyz, p - uFlame.xyz));
          if (p.z < uA.z + 0.02) {                    // the window wall
            vec2 q = abs(p.xy - uWin.xy); float pane = (1.0 - smoothstep(uWin.z - 0.03, uWin.z + 0.02, q.x)) * (1.0 - smoothstep(uWin.w - 0.03, uWin.w + 0.02, q.y)) * smoothstep(0.006, 0.022, q.x) * smoothstep(0.012, 0.034, q.y);
            float drape = smoothstep(uWin.z - 0.20, uWin.z - 0.12, q.x) * (1.0 - smoothstep(uWin.z + 0.20, uWin.z + 0.24, q.x));
            col = mix(col, uPane, pane * (1.0 - drape) * (1.0 - uShut)); col *= 1.0 - 0.5 * max(drape, uShut * step(q.x, uWin.z + 0.2));
          }
          if (p.z > uB.z - 0.02) col *= 1.0 - 0.97 * (1.0 - smoothstep(uDoor.y - 0.02, uDoor.y + 0.02, abs(p.x - uDoor.x))) * (1.0 - smoothstep(uDoor.z - 0.02, uDoor.z + 0.02, p.y));
          float bed = slab(vP, d, vec3(-2.18, -0.76, -2.75), vec3(-0.74, -0.34, -0.68)), foot = slab(vP, d, vec3(-2.18, -1.0, -0.72), vec3(-0.74, -0.30, -0.68)), pil = slab(vP, d, vec3(-2.1, -0.4, -2.75), vec3(-0.8, 0.10, -2.70)), sh = slab(vP, d, vec3(-2.18, -1.0, 0.86), vec3(-1.88, 0.62, 1.78));
          float b = min(min(bed, foot), min(pil, sh));
          if (b < t) { t = b; vec3 k = vP + d * b; col = uAmb * (bed <= b ? 0.022 * (k.y > -0.36 ? 1.2 : 0.35) : 0.006) + vec3(1.0, 0.55, 0.24) * uLamp * (bed <= b ? 0.03 : 0.008) / (0.3 + dot(k - uLampAt, k - uLampAt)); }
          // you: head and neck, shoulders, the rest of you down to the floor
          vec3 o = vP - uYou; float tb = -dot(o.xz, d.xz) / max(1e-4, dot(d.xz, d.xz)); vec3 y = o + d * tb;
          if (tb > 0.0 && tb < t) {
            float s = length(y.xz) * sign(y.x * d.z - y.z * d.x), drop = -y.y;
            float half0 = drop < 0.10 ? 0.0 : mix(0.055, 0.21, smoothstep(0.17, 0.30, drop)); half0 = mix(half0, 0.175, smoothstep(0.45, 0.75, drop));
            float in1 = 1.0 - smoothstep(half0 - 0.012, half0 + 0.014, abs(s)), head = 1.0 - smoothstep(0.92, 1.12, length(vec2(s / 0.082, (y.y - 0.035) / 0.125)));
            float m = max(head, drop > 0.05 ? in1 : 0.0) * step(-1.62, y.y);
            vec3 me = uAmb * 0.005 + vec3(1.0, 0.52, 0.22) * uFlame.w * 0.008 * smoothstep(0.7, 0.0, abs(drop - 0.35));
            col = mix(col, me, m);
          }
          if (uFlame.w > 0.0) { vec3 f = uFlame.xyz - vP; float a = max(0.0, dot(f, d)); float q = length(f - d * a); vec3 g = f - d * a; col += vec3(1.0, 0.56, 0.20) * uFlame.w * (exp(-(g.x * g.x + g.z * g.z) * 16000.0 - g.y * g.y * 3600.0) * 3.0 + 0.0009 / (0.004 + q * q)); }
          // the glass itself: silver gone at the edges, spots, a skin of dust
          vec2 u = vUv2; float rim = min(min(u.x, 1.0 - u.x) * 0.41, min(u.y, 1.0 - u.y) * 1.52);
          float spots = smoothstep(0.70, 0.84, s2(w * vec2(74.0, 52.0)) * 0.50 + s2(w * vec2(27.0, 16.0) + 3.0) * 0.50 + 0.16 * smoothstep(0.10, 0.0, rim));
          float gone = uOld * clamp(spots + 0.8 * smoothstep(0.045, 0.0, rim + 0.03 * (s2(w * 24.0) - 0.5)), 0.0, 1.0);
          float haze = 0.35 + 0.65 * s2(w * 4.0 + 20.0);
          vec3 veil = (uAmb * 0.004 + vec3(1.0, 0.55, 0.24) * uLamp * 0.004) * haze;
          col = mix(col * mix(vec3(0.90), vec3(0.66, 0.62, 0.52), uOld), uAmb * 0.006, gone * 0.85) + veil;
          { vec3 f = uLed - vP; float a = max(0.0, dot(f, d)), q = length(f - d * a), r = 0.0045 + 0.0011 * length(vP - cameraPosition); col += vec3(0.16, 0.85, 0.34) * 0.8 * (1.0 - smoothstep(r * 0.6, r * 1.3, q)); }
          gl_FragColor = vec4(col + uLift, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const g = add(new THREE.Mesh(new THREE.PlaneGeometry(0.405, 1.52), glassMat));
    g.position.set(1.571, 0.09, -0.238); g.rotation.y = -Math.PI / 2; g.userData.noCollide = true; g.name = "glass";
  }

  // ---- Light ----
  // Rung 1: the bedside lamp, and a wet blue evening left in the window.
  // 2: curtains drawn, a night-light low on the wall, so everything stands on
  // top of its own shadow. 3: no lamp; the moon, when the cloud lets it.
  // 4: the landing, a streetlight a long way down the road. 5: a sky with
  // nothing in it — and your own eyes.
  //
  // `night` is what the eye makes of each rung: [the moment you step in,
  // once it has got used to it]. The floor is never quite black, on any
  // screen: on a phone a pixel under ~14/255 is off, and the shapes only
  // work if there is just enough to misread.
  const LOOK = [
    { air: [0xa08a70, 0x2a2420], night: [2.2, 2.7], sky: [0.40, 0.54, 0.95], skyI: [6, 7], out: [1.5, 1.7], drain: 0.30, eig: 0, fovea: 0, car: 0.30 },
    { air: [0x94806a, 0x211b17], night: [0.5, 0.95], sky: [0.5, 0.6, 0.9], skyI: [0, 0], out: [2.4, 3.8], drain: 0.25, eig: 0.12, fovea: 0, car: 0.55 },
    { air: [0x8ea6d8, 0x22242c], night: [0.45, 1.5], sky: [0.50, 0.66, 1.0], skyI: [2.0, 5.5], out: [1.0, 1.5], drain: 0.70, eig: 0.26, fovea: 0.12, car: 0.90 },
    { air: [0x9a93a0, 0x201d1c], night: [0.5, 1.4], sky: [1.0, 0.64, 0.32], skyI: [3, 8], out: [1.0, 1.4], drain: 0.55, eig: 0.32, fovea: 0.18, car: 0.55 },
    { air: [0x8ea6d8, 0x1c1e26], night: [0.27, 0.9], sky: [0.50, 0.64, 1.0], skyI: [0.8, 3.4], out: [1.1, 3.0], drain: 0.92, eig: 0.55, fovea: 0.32, car: 0 },
  ][rung];
  // At home the lamp fills the room, the night is blue rather than black, and
  // the eye makes fewer patterns of its own. The last rung is still dark.
  if (HOME) Object.assign(LOOK, [
    { air: [0xffe9cc, 0xb08d68], night: [2.1, 2.4], sky: [0.42, 0.56, 0.95], skyI: [2.5, 3], out: [1.0, 1.1], drain: 0.05, car: 0.12 },
    { air: [0xffdcb4, 0x8a6a4c], night: [0.62, 0.95], out: [1, 1.2], drain: 0.10, eig: 0, car: 0.20 },
    { air: [0xa9c0ee, 0x4c5264], night: [0.42, 0.95], skyI: [2.2, 4.4], out: [0.8, 1.0], drain: 0.35, eig: 0.10, fovea: 0, car: 0.40 },
    { air: [0xe2cdb4, 0x7a6248], night: [0.55, 1.15], sky: [1.0, 0.74, 0.46], skyI: [3, 6], out: [0.9, 1.1], drain: 0.25, eig: 0.12, fovea: 0, car: 0.25 },
    { air: [0x9cb2e0, 0x2c303c], night: [0.13, 0.42], skyI: [0.45, 1.7], out: [0.7, 1.5], drain: 0.70, eig: 0.30, fovea: 0.15 },
  ][rung]);
  let alarmNow = 0;
  const offFear = LOW ? null : window.PhobiaFear?.subscribe?.((v) => { alarmNow = Math.max(0, Math.min(1, v / 100)); });
  let eyeAdapt = rung === 0 ? 0.6 : 0, colour = rung === 0 ? 1 : 0;
  const hemi = add(new THREE.HemisphereLight(LOOK.air[0], LOOK.air[1], 0));
  // Every light here says for itself when its shadows need drawing again: the
  // engine refreshes point lights every other frame, and a cube is six passes
  // over the room — for a match nobody has lit, or a lamp nothing moves near.
  // (Once the engine has given up on shadows altogether, always: the map must
  // not freeze with a shadow in it.)
  const redrawWhen = (L, want) => {
    let first = true; L.shadow.autoUpdate = false;
    Object.defineProperty(L.shadow, "needsUpdate", { get: () => first || want() || !coat.castShadow, set: (v) => { if (!v) first = false; } });
    return () => { first = true; };
  };
  const casters = [];
  const steady = [];                       // maps drawn once and kept (low tier)
  const shadows = (L, size, near, far, bias = -0.0012) => {
    casters.push(L); L.castShadow = true; L.shadow.mapSize.set(size, size); L.shadow.bias = bias; L.shadow.normalBias = 0.02; L.shadow.camera.near = near; L.shadow.camera.far = far;
    // A phone draws the room's shadows once: nothing in it moves but you.
    if (LOW) steady.push(redrawWhen(L, () => false));
  };
  if (lampLight) { shadows(lampLight, LOW ? 256 : 512, 0.10, 8, -0.004); lampLight.shadow.radius = 2.5; }
  if (rung === 1) {
    // It is plugged in behind the chair, so what the far wall shows over the
    // bed is the chair's shadow, twice as big as anybody.
    const nl = add(new THREE.SpotLight(HOME ? 0xffb676 : 0xff9a50, HOME ? 3.2 : 8, 9, 1.2, 0.5, 1.2)); nl.position.set(-1.24, -0.58, 2.50); nl.target.position.set(-0.35, 0.05, -2.8); add(nl.target); shadows(nl, LOW ? 512 : 1024, 0.10, 8, -0.002);
    const g0 = add(new THREE.PointLight(0xff9448, 0.22, 2.2, 2)); g0.position.set(-1.24, -0.55, 2.44); g0._lowKept = true;
    add(mesh(new THREE.SphereGeometry(0.030, 14, 10, 0, 6.2832, 0, 1.5708).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.56, 0.22) }), -1.24, -0.58, 2.59, false));
  }
  // Light from outside comes in as the window's own shape: a lamp a long way
  // off with the panes for a stencil, so it can't leak through a wall on any
  // tier and the bars lie across the floor.
  let moon = null; const own = [];
  const MOON_I = rung === 2 ? 3.6 : 2.6;
  if (rung === 2 || hall) {
    const c0 = new THREE.Vector3(WIN.cx, WIN.cy, R.z0 - 0.05), dir = new THREE.Vector3(hall ? 0.085 : 0.15, hall ? -0.33 : -0.56, 1).normalize(), from = c0.clone().addScaledVector(dir, -13);
    const cam = new THREE.PerspectiveCamera(1, 1, 1, 40); cam.position.copy(from); cam.lookAt(c0); cam.updateMatrixWorld(true);
    const corner = (x, y) => new THREE.Vector3(WIN.cx + x * WIN.hw, WIN.cy + y * WIN.hh, R.z0 - 0.05), v = new THREE.Vector3(); let half = 0;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { v.copy(corner(x, y)).applyMatrix4(cam.matrixWorldInverse); half = Math.max(half, Math.atan(Math.hypot(v.x, v.y) / -v.z)); }
    half *= 1.08; cam.fov = half * 2 * 180 / Math.PI; cam.updateProjectionMatrix();
    const S = 256, g = pad(S), pt = (x, y) => { v.copy(corner(x, y)).project(cam); return [(v.x + 1) / 2 * S, (1 - v.y) / 2 * S]; };
    g.fillStyle = "#000"; g.fillRect(0, 0, S, S);
    const poly = (xa, xb, ya, yb, c) => { g.fillStyle = c; g.beginPath(); for (const [x, y] of [[xa, ya], [xb, ya], [xb, yb], [xa, yb]]) g.lineTo(...pt(x, y)); g.fill(); };
    const edge = [0.10, 0.075, 0.05, 0.03]; edge.forEach((e, i) => { const k = Math.round(255 * [0.22, 0.5, 0.8, 1][i]); for (const [xa, xb] of [[-1, 0], [0, 1]]) for (const [ya, yb] of [[-0.93, 0.0], [0.04, 1]]) poly(xa + e * (xa < 0 ? 0.9 : 0.55), xb - e * (xb > 0 ? 0.9 : 0.55), ya + e * 0.7, yb - e * 0.7, `rgb(${k},${k},${k})`); });
    if (!hall && !HOME) { g.strokeStyle = "rgba(0,0,0,.55)"; g.lineCap = "round"; const rn = seeded(12), tw = (x, y, an, l, w) => { if (w < 0.8) return; const x2 = x + Math.cos(an) * l, y2 = y + Math.sin(an) * l; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); tw(x2, y2, an - 0.3 - rn() * 0.4, l * 0.74, w * 0.68); tw(x2, y2, an + 0.25 + rn() * 0.45, l * 0.7, w * 0.62); }; tw(S * 1.02, S * 0.34, Math.PI + 0.25, S * 0.20, 7); }
    const t = new THREE.CanvasTexture(g.canvas); own.push(t);
    moon = add(new THREE.SpotLight(hall ? 0xf2a868 : 0xa9c0f0, MOON_I, 40, half, 0.01, 0)); moon.map = t; moon.position.copy(from); moon.target.position.copy(c0); add(moon.target);
    shadows(moon, LOW ? 512 : 1024, 12.4, 24, -0.0008);
  }
  // Cloud over the moon and cars in the street: both slow, both real.
  let nextCar = 9 + V.rng() * 8, carT = -1, carDir = 1, clock = 0;
  const cloudAt = (t) => hall ? 1 : 0.16 + 0.84 * ease(0.30, 0.62, 0.5 + 0.30 * Math.sin(t * 0.17 + 1.1) + 0.22 * Math.sin(t * 0.071 + 0.4));
  // The room as the eye has it right now.
  const seeRoom = (lit = 0, d = 0) => {
    colour += (lit - colour) * Math.min(1, d * 3);
    U.uNight.value = LOOK.drain * (1 - colour);
    const k = eyeAdapt * eyeAdapt * (3 - 2 * eyeAdapt), up = (a) => a[0] + (a[1] - a[0]) * k, cloud = cloudAt(clock), airK = rung === 0 ? (lampOn ? 1 : 0.35) : rung === 2 ? 0.72 + 0.28 * cloud : 1;
    hemi.intensity = up(LOOK.night) * airK;
    U.uLift.value = LOW ? 0 : 0.003 + 0.022 * alarmNow;
    U.uSky.value.setRGB(...LOOK.sky).multiplyScalar(up(LOOK.skyI) * (rung === 2 ? 0.55 + 0.45 * cloud : 1));
    U.uLine.value.setRGB(1, 0.52, 0.20).multiplyScalar(lineOn ? (hall ? 0.55 : 0.8) : 0);
    U.uEig.value = LOOK.eig * (1 - 0.6 * colour); U.uFovea.value = LOOK.fovea * (1 - colour);
    outside.material.color.setScalar(up(LOOK.out) * (rung === 2 ? 0.45 + 0.55 * cloud : 1));
    if (moon) moon.intensity = MOON_I * (0.55 + 0.45 * k) * cloud;
    if (glassMat) { const u = glassMat.uniforms; u.uAmb.value.copy(hemi.color).multiplyScalar(hemi.intensity); u.uPane.value.setRGB(...LOOK.sky).multiplyScalar(up(LOOK.out) * 0.035 * (rung === 2 ? 0.45 + 0.55 * cloud : 1)); u.uLamp.value = lampLight ? lampLight.intensity : 0; }
  };
  function streetLife(d) {
    U.uT.value = calmMotion ? clock * 0.35 : clock;
    U.uDraft.value = (calmMotion ? 0.35 : 1) * (0.34 + 0.22 * Math.sin(clock * 0.23) + 1.5 * curtainSway * curtainSway * (3 - 2 * curtainSway));
    if (!LOOK.car) return;
    if (carT < 0) { nextCar -= d; if (nextCar < 0) { carT = 0; carDir = Math.random() < 0.5 ? -1 : 1; nextCar = 26 + Math.random() * 26; } U.uCar.value.w = 0; return; }
    carT += d / 6.5; if (carT >= 1) { carT = -1; U.uCar.value.w = 0; return; }
    const w = carT, s = Math.sin(w * Math.PI);
    U.uCar.value.set(WIN.cx + carDir * (1 - 2 * w) * (hall ? 5 : 11), -3.1, R.z0 - (hall ? 15 : 12), LOOK.car * s * s * (calmMotion ? 0.6 : 1));
    if (rung === 1) U.uWin.value.z = 0.020 + 0.5 * curtainOpen;
  }
  let curtainSway = 0, curtainOpen = 0, lampOn = rung === 0;
  if (rung === 1) { U.uBar.value = 0; U.uWin.value.z = 0.02; }
  if (rung === 1 && glassMat) glassMat.uniforms.uWin = { value: new THREE.Vector4(WIN.cx, WIN.cy, WIN.hw, WIN.hh) };
  seeRoom();
  const redraw = () => { steady.forEach((again) => again()); drawn = 0; };
  let drawn = 0; const you = [];
  if (r && steady.length) {
    r.domElement.addEventListener("webglcontextrestored", redraw);
    // …without you in it: your shadow would stay on the wall by the door for
    // the whole trial.
    scene.onBeforeRender = () => { if (drawn++ < 3) scene.traverse((o) => { if (o.isMesh && o.castShadow && !o.userData.house) { o.castShadow = false; you.push(o); } }); };
    scene.onAfterRender = () => { while (you.length) you.pop().castShadow = true; };
  }

  // ---- Flashlight + match (kept: they're real, and the coach names what they do) ----
  // Both throw shadows on the tiers that can afford it. Their maps are only
  // redrawn while they burn, so an unlit torch costs nothing.
  const flashlight = new THREE.SpotLight(0xffe2b4, 0, 9, 0.52, 0.35, 1.7);
  flashlight.position.set(0, -0.05, 0); flashlight.target.position.set(0, -0.15, -1);
  {
    // An old torch: a hot middle, a dim skirt, the rings of a dented reflector.
    const S = 128, g = pad(S), q = g.createRadialGradient(S * 0.51, S * 0.49, 0, S / 2, S / 2, S / 2);
    for (const [k, v] of [[0, 1], [0.16, 0.96], [0.30, 0.55], [0.36, 0.60], [0.44, 0.26], [0.60, 0.17], [0.68, 0.21], [0.80, 0.12], [1, 0.05]]) q.addColorStop(k, `rgb(${255 * v},${250 * v},${240 * v})`);
    g.fillStyle = q; g.fillRect(0, 0, S, S); const t = new THREE.CanvasTexture(g.canvas); own.push(t); flashlight.map = t;
  }
  camera.add(flashlight); camera.add(flashlight.target);
  if (!scene.children.includes(camera)) scene.add(camera);
  let flashlightHeld = false, matchT = 0, strikeAnim = 0, disposed = false, torchPausedT = 0, torchToldAt = -99;
  // The match's light exists from the start, at 0 — like the flashlight. Adding
  // a light mid-scene changes the light count, and three then recompiles every
  // lit program on the next frame: a freeze at the very moment the player
  // reaches for the match.
  // It hangs a forearm's length from the flame, not in it, and falls off more
  // gently than a real one: 7 cm from the stick (and from the fingers that
  // hold it) an inverse-square light burned both to a white bar. From here
  // the hand and your own front take a warm, readable light and the room
  // behind you stays black.
  const matchLight = add(new THREE.PointLight(0xff9f4a, 0, 6, 1.0));
  matchLight._lowKept = true;
  if (!LOW) {
    shadows(flashlight, 1024, 0.25, 9, -0.002); redrawWhen(flashlight, () => flashlight.intensity > 0);
    // Nothing nearer than an arm's length is in its shadow map: the hand that
    // holds it came out pebbled with its own shadow.
    shadows(matchLight, 256, 0.42, 6, -0.008); redrawWhen(matchLight, () => matchT > 0);
  }
  // The match: a 46 mm splint with a burnt head and a small teardrop flame,
  // pinched between thumb and index of the first-person hand (Hands.setHold).
  // Unlit materials — it is its own light source, and a lit stick this close
  // to any lamp blows out.
  const matchGroup = new THREE.Group();
  const stickMat = new THREE.MeshBasicMaterial({ color: 0xa98a5c });
  const matchStick = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0013, 0.046, 6), stickMat);
  matchStick.position.y = 0.015; matchGroup.add(matchStick);
  const matchHead = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 8, 6), new THREE.MeshBasicMaterial({ color: 0x2a120a }));
  matchHead.scale.y = 1.5; matchHead.position.y = 0.0385; matchGroup.add(matchHead);
  const flameTex = (() => {
    const c = document.createElement("canvas"); c.width = 64; c.height = 128;
    const g = c.getContext("2d");
    // Teardrop: round at the base, drawn out to a point.
    const tear = () => { g.beginPath(); g.moveTo(32, 6); g.bezierCurveTo(37, 40, 54, 66, 54, 92); g.bezierCurveTo(54, 122, 10, 122, 10, 92); g.bezierCurveTo(10, 66, 27, 40, 32, 6); g.closePath(); };
    const body = g.createRadialGradient(32, 94, 3, 32, 80, 74);
    body.addColorStop(0, "rgba(255,252,236,1)"); body.addColorStop(0.22, "rgba(255,236,160,1)");
    body.addColorStop(0.50, "rgba(255,178,70,0.95)"); body.addColorStop(0.80, "rgba(255,110,30,0.55)");
    body.addColorStop(1, "rgba(255,70,10,0)");
    g.shadowColor = "rgba(255,130,40,0.75)"; g.shadowBlur = 9;
    tear(); g.fillStyle = body; g.fill();
    g.shadowBlur = 0;
    // The cool, almost clear base where the gas hasn't caught yet.
    g.globalCompositeOperation = "source-atop";
    const base = g.createRadialGradient(32, 114, 1, 32, 114, 20);
    base.addColorStop(0, "rgba(70,110,230,0.9)"); base.addColorStop(1, "rgba(70,110,230,0)");
    g.fillStyle = base; g.fillRect(0, 88, 64, 40);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const glowTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d"); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(255,190,100,0.55)"); r.addColorStop(0.4, "rgba(255,150,60,0.16)"); r.addColorStop(1, "rgba(255,120,40,0)");
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const flameMat = new THREE.SpriteMaterial({ map: flameTex, transparent: true, opacity: 0, depthWrite: false });
  const matchFlame = new THREE.Sprite(flameMat);
  matchFlame.center.set(0.5, 0.10); matchFlame.scale.set(0.013, 0.029, 1); matchFlame.position.y = 0.0375;
  matchGroup.add(matchFlame);
  const glowMat = new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
  const matchGlow = new THREE.Sprite(glowMat);
  matchGlow.scale.set(0.11, 0.11, 1); matchGlow.position.y = 0.05; matchGroup.add(matchGlow);
  matchGroup.rotation.set(-0.18, 0, -0.22);
  matchGroup.position.set(0.15, -0.10, -0.40); matchGroup.visible = false;
  matchGroup.traverse((o) => { o.userData.noCollide = true; o.userData.noPick = true; });
  camera.add(matchGroup);
  // The torch, gripped overhand in the same fist; the beam itself is the
  // SpotLight above. Rides the hand (copied from its pose each frame).
  const torch = new THREE.Group();
  {
    // A little self-light: in a dark room a black torch in a dim fist was
    // invisible, and the hand looked like it was holding nothing.
    const tm = new THREE.MeshStandardMaterial({ color: 0x3c4048, roughness: 0.5, metalness: 0.4, emissive: 0x15171b });
    const hm = new THREE.MeshStandardMaterial({ color: 0x8d929b, roughness: 0.4, metalness: 0.5, emissive: 0x2c2e33 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0145, 0.095, 14), tm);
    body.rotation.z = Math.PI / 2; body.position.x = 0.0025; torch.add(body);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.0150, 0.0225, 0.040, 16), hm);
    head.rotation.z = Math.PI / 2; head.position.x = 0.070; torch.add(head);
    torch.userData.head = hm;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.0195, 16), new THREE.MeshBasicMaterial({ color: 0xfff3dc }));
    lens.rotation.y = Math.PI / 2; lens.position.x = 0.0905; torch.add(lens);
    torch.userData.lens = lens;
  }
  torch.visible = false;
  torch.traverse((o) => { o.userData.noCollide = true; o.userData.noPick = true; });
  camera.add(torch);
  const _pinch = new THREE.Vector3(), _torchOff = new THREE.Vector3(), _flame = new THREE.Vector3(), MATCH_AT = [0.174, -0.133, -0.372], TORCH_AT = [0.165, -0.150, -0.42];
  const MATCH_HOLD = { pos: [0.174, -0.133, -0.372], rot: [0.41, -0.24, -0.80], grip: "pinch" };
  const TORCH_HOLD = { pos: [0.165, -0.150, -0.42], rot: [0.22, 1.20, 0.0], grip: "fist", radius: 0.0145 }, TORCH_IN = { kind: "bar", r: 0.0145 };

  // ---- The coach ----
  const D_COACH = [
    { sizeMul: 0.40, tau: 11, hFloor: 0.30 },
    { sizeMul: 0.52, tau: 12, hFloor: 0.32 },
    { sizeMul: 0.64, tau: 14, hFloor: 0.34 },
    { sizeMul: 0.74, tau: 16, hFloor: 0.36 },
    { sizeMul: 0.84, tau: 18, hFloor: 0.38 },
  ][rung];
  // The "dark heart": the far end of the room / landing. Walking into it,
  // away from the door you came in by, is the approach.
  const HEART = hall ? { x: 0, z: -5.2 } : { x: 0.4, z: -1.7 };
  const dZone = 1.9;
  // The skill star is naming what's really there (🔍): look at a thing in
  // the dark and say what it is. Reading the shapes is this fear's version
  // of reading the dog — attention ON the dark, not away from it. With the
  // lamp on; then by the night-light alone; then the tall shape itself; then
  // at the far end of the landing. (The last rung is sound only.)
  const dSkill = [
    { id: "name3",      icon: "🔍", verb: "name", need: 3, text: window.t("dc.d.gName3", "Name three things you can see") },
    { id: "nameDark",   icon: "🔍", verb: "name", need: 3, text: window.t("dc.d.gNameDark", "Name three things by the night-light — no flashlight") },
    { id: "nameShape",  icon: "🧥", verb: "name", text: window.t("dc.d.gNameShape", "Look at the tall shape and name it") },
    { id: "nameHall",   icon: "🔍", verb: "name", text: window.t("dc.d.gNameHall", "Walk to the end of the landing and name what's there") },
    { id: "threeSounds",icon: "👂", need: 3, text: window.t("dc.d.gSounds", "Stay through three sounds, no light") },
  ][rung];
  // Offered once the hold is met: one step further, never the rung's own star.
  const dDare = [
    { id: "lampOff",  icon: "💡", text: window.t("dare.d.lamp", "Tap the lamp and switch it off yourself") },
    { id: "curtain",  icon: "🌙", text: window.t("dare.d.curtain", "Go to the window and look past the curtain") },
    { id: "touchCoat",icon: "✋", text: window.t("dare.d.coat", "Walk up to the tall shape and touch it") },
    { id: "turnBack", icon: "🔄", text: window.t("dare.d.turn", "Turn your back to the far end for 5 seconds") },
    { id: "matchOut", icon: "🔥", verb: "match", when: () => !burned, text: window.t("dare.d.match", "Light a match, let it die, stay 8 seconds") },
  ][rung];
  let dareT = 0, burned = false, coatTouch = 0;
  const coach = makeCreatureCoach({
    dare: dDare,
    kit: creatureKit("dark"),
    stage: document.getElementById("stage"),
    levelIdx: rung, intensity: rung >= 4 ? "apex" : rung >= 2 ? "alert" : "calm",
    dogName: window.t("coach.d.name", "the dark"), title: window.t(`level.dark.${rung}.title`, level.title),
    inZoneDist: dZone, nearD: 0.4, farSpan: 3.6,
    sizeMul: D_COACH.sizeMul, tau: D_COACH.tau, hFloor: D_COACH.hFloor,
    minHold: level.minHold || 12, coarse: IS_COARSE_POINTER,
    expect: (() => { const e = window.__pendingExpect; return (e && e.phobia === "dark" && e.level === levelIdx) ? e : null; })(),
    goals: [
      dSkill,
      { id: "read", icon: "👁", need: 2, text: window.t("dc.d.gRead2", "Read each sound and shape for what it is") },
      { id: "settle", icon: "〰", need: 2, text: window.t("dc.gCheck", "Stay, and rate your fear twice") },
    ],
  });
  coach.setFoot(window.t(`dc.d.foot.${rung}`, ["lamp on", "night-light only", "moonlight only", "streetlight only", "no light"][rung]));
  window.__coach = coach;
  let lastDist = 9;
  if (window.PhobiaFear && window.PhobiaFear.setDirect) window.PhobiaFear.setDirect(() => coach.target(), (st) => coach.pulse(st, "event", lastDist));
  const holdPolicy = {
    ...coach.holdPolicy,
    engaged: () => !flashlightHeld && matchT <= 0.05 && coach.holdPolicy.engaged(),
    ready: (sec, minHold) => {
      const ready = coach.holdPolicy.ready(sec, minHold);
      return !flashlightHeld && matchT <= 0.05 && ready;
    },
    label: (sec, minHold, engaged, ready) => flashlightHeld || matchT > 0.05
      ? { label: window.t("sc.d.lightPaused", "Paused while the light is on"), pill: window.t("dc.pPaused", "paused") }
      : coach.holdPolicy.label(sec, minHold, engaged, ready),
  };
  window.__holdPolicy = holdPolicy;
  const sig = (id) => {
    if (disposed || document.hidden || document.querySelector(".tour-overlay:not(.dismiss), .countdown")) return false;
    // A read is of the dark, met in the dark: none while the torch is held
    // or a match burns, or before you're in it. (With the light on the
    // whole trial — never engaged, the trial paused — the read star still
    // landed off the house's creaks.)
    if (flashlightHeld || matchT > 0.05 || !coach.engaged) return false;
    return coach.signal(id, { dist: lastDist });
  };
  // Night-time happenings, one at a time, each a real thing.
  const EVENTS = ["creak", "hum", "creak"];
  if (!hall) EVENTS.push("tap");
  if (rung === 0 || rung === 2) EVENTS.push("curtain");
  let nextEventAt = 6 + Math.random() * 3, soundsHeard = 0, soundsInDark = 0;
  let figureSeen = false, eyesSeen = false, shadowSaid = false, moved = 0, prevX = null, prevZ = null;
  const _dir = new THREE.Vector3(), _to = new THREE.Vector3();
  const lookingAt = (x, y, z, cos = 0.93) => {
    camera.getWorldDirection(_dir); camera.getWorldPosition(_to);
    _to.set(x - _to.x, y - _to.y, z - _to.z).normalize();
    return _dir.dot(_to) > cos;
  };
  // ---- Naming what's there (the 🔍 button) ----
  // The thing nearest the middle of your view (within ~25°, a few metres)
  // gets its name said back — the same room as in daylight — and counts.
  const NAMEABLE = (hall ? [
    { k: "door", x: -0.8, y: 0, z: -1.0 }, { k: "door", x: 0.8, y: 0, z: -3.9 }, { k: "door", x: -0.8, y: 0, z: -4.8 },
    { k: "runner", x: 0, y: -1, z: -2.2 }, { k: "radiator", x: -0.74, y: -0.55, z: -2.8 },
    { k: "table", x: 0.62, y: -0.2, z: -5.2, end: true }, { k: "window", x: WIN.cx, y: WIN.cy, z: R.z0, end: true },
    { k: "coat", x: COAT.x, y: 0.5, z: COAT.z }, { k: "leds", x: LEDS.x, y: LEDS.y, z: LEDS.z, end: true },
  ] : [
    { k: "bed", x: -1.45, y: -0.40, z: -1.72 }, { k: "lamp", x: -0.575, y: -0.25, z: -2.54 },
    { k: "wardrobe", x: 1.60, y: 0, z: -0.60 }, { k: "desk", x: 1.70, y: -0.25, z: 1.42 },
    { k: "chair", x: -1.02, y: -0.25, z: 0.05 }, { k: "shelf", x: -1.95, y: -0.20, z: 1.32 },
    { k: "picture", x: -2.17, y: 0.52, z: -0.45 }, { k: "window", x: WIN.cx, y: WIN.cy, z: R.z0 },
    { k: "coat", x: COAT.x, y: 0.5, z: COAT.z }, { k: "rug", x: 0.16, y: -1, z: -0.42 },
    { k: "leds", x: LEDS.x, y: LEDS.y, z: LEDS.z, minRung: 3 }, { k: "door", x: DOOR.cx, y: 0, z: R.z1 },
  ]).filter((n) => rung >= (n.minRung || 0));
  const NAME_LABEL = {
    door: ["dc.d.n.door", "a door"], runner: ["dc.d.n.runner", "the runner"], radiator: ["dc.d.n.radiator", "the radiator"],
    table: ["dc.d.n.table", "the hall table"], window: ["dc.d.n.window", "the window"], coat: ["dc.d.n.coat", "a coat on a hook"],
    leds: ["dc.d.n.leds", "two standby lights"], bed: ["dc.d.n.bed", "the bed"], lamp: ["dc.d.n.lamp", "the bedside lamp"],
    wardrobe: ["dc.d.n.wardrobe", "the wardrobe"], desk: ["dc.d.n.desk", "the desk"], chair: ["dc.d.n.chair", "the chair"],
    shelf: ["dc.d.n.shelf", "the bookshelf"], picture: ["dc.d.n.picture", "a picture"], rug: ["dc.d.n.rug", "the rug"],
  };
  const namedIdx = new Set();
  let namedDark = 0, nameFlashT = 0;
  function nameWhatYouSee() {
    camera.getWorldDirection(_dir);
    const cp = camera.getWorldPosition(new THREE.Vector3());
    let best = -1, bestDot = 0.9;
    NAMEABLE.forEach((n, i) => {
      _to.set(n.x - cp.x, n.y - cp.y, n.z - cp.z);
      const dist = _to.length();
      if (dist > 6 || dist < 0.2) return;
      const dot = _dir.dot(_to.normalize());
      if (dot > bestDot) { bestDot = dot; best = i; }
    });
    const btnLbl = document.querySelector('.scene-cmd-bar[data-scene="dark"] [data-cmd="name"] .cmd-label');
    const flash = (txt) => {
      if (!btnLbl) return;
      if (!btnLbl.dataset.base) btnLbl.dataset.base = btnLbl.textContent;
      btnLbl.textContent = txt; nameFlashT = 1.8;
    };
    if (best < 0) { flash(window.t("dc.d.lookFirst", "Look at something")); return; }
    const n = NAMEABLE[best];
    const L = NAME_LABEL[n.k];
    const label = window.t(L[0], L[1]);
    const cap = label.charAt(0).toUpperCase() + label.slice(1);
    flash("✓ " + cap);
    const line = n.k === "coat" ? window.t("dc.d.namedCoat", "A coat on a hook — that's the tall shape.")
      : n.k === "leds" ? window.t("dc.d.namedLeds", "Two standby lights — a charger, not eyes.")
      : window.tf("dc.d.named", "{thing} — the same as in daylight.", { thing: cap });
    // Said now or not at all (ttl 1 s): queued behind a lesson, "the lamp —
    // same as in daylight" used to arrive seconds later, over the window.
    // And naming counts once you're IN the dark: the star used to land from
    // the doorway, before the trial had begun.
    const inIt = !!coach.engaged;
    if (window.PhobiaFX && window.PhobiaFX.contextPrompt) {
      window.PhobiaFX.contextPrompt(inIt ? line : window.t("dc.d.nameInside", "That's it — now walk in, and name things from inside the dark."), 2600, { ttl: 1, reply: true });
    }
    if (!inIt) return;
    const fresh = !namedIdx.has(best);
    namedIdx.add(best);
    coach.note("named");
    const lit = flashlightHeld || matchT > 0.05;
    // (Asked of the end of the corridor, however early you first named the
    // thing: named from halfway, it used to be spent and the star with it.)
    if (rung === 3 && n.end && controlsPos.z < -4.2) coach.goalDone("nameHall");
    if (!fresh) return;
    if (rung === 0) coach.goalCount("name3", namedIdx.size);
    if (rung === 1 && !lit) coach.goalCount("nameDark", ++namedDark);
    if (rung === 2 && n.k === "coat") coach.goalDone("nameShape");
  }
  const controlsPos = { x: 0, z: 0 };
  const ELSEWHERE = hall ? [[1.3, -2.2, -0.8], [0.1, 1.9, -3.4], [-1.9, -1, -1.0], [1.9, -1, -3.9]] : [[0.4, -1, 3.8], [-0.5, 2.0, -0.6], [3.2, -1, -0.8], [-3.2, -1, -1.4]];
  function fireEvent(kind) {
    const A = window.PhobiaAudio;
    if (kind === "creak") {
      // Never from a board you can see: the stairs, the loft, the room next door.
      const [x, y, z] = ELSEWHERE[Math.floor(Math.random() * ELSEWHERE.length)];
      try { A && A.floorCreak && A.floorCreak({ x, y, z }); } catch {}
      coach.pulse(0.22, "sound", lastDist); coach.note("creak"); sig("creak");
    } else if (kind === "tap") {
      try { A && A.windowTap && A.windowTap({ x: WIN.cx, y: WIN.cy, z: R.z0 }, 3); } catch {}
      coach.pulse(0.2, "sound", lastDist); coach.note("tap"); setTimeout(() => sig("tap"), 900);
    } else if (kind === "hum") {
      try { A && A.fridgeHum && A.fridgeHum(4.5, { x: 0, y: -4, z: 0 }); } catch {}
      coach.pulse(0.12, "sound", lastDist); coach.note("hum"); setTimeout(() => sig("hum"), 4600);
    } else if (kind === "curtain") {
      curtainSway = 1; snd("curtain", { x: WIN.cx, y: WIN.cy, z: R.z0 }); coach.note("curtain"); sig("curtain");
    }
    if (kind !== "curtain") {
      soundsHeard++;
      if (coach.engaged && !flashlightHeld && matchT <= 0.05) { soundsInDark++; if (rung === 4) coach.goalCount("threeSounds", soundsInDark); }
    }
  }
  // ---- The dares ----
  const _hand = new THREE.Vector3(), _palmN = new THREE.Vector3(Math.sin(COAT.ry), 0.1, Math.cos(COAT.ry)).normalize(), _fingers = new THREE.Vector3(-0.35, 1, 0).normalize();
  function stepDare(d, px, pz, lightOn) {
    if (dDare.id === "lampOff") { dareT = lampOn ? 0 : dareT + d; if (dareT > 2) coach.dareDone(); }
    // At the window the curtains draw themselves aside for you.
    else if (dDare.id === "curtain") {
      if (Math.abs(px - WIN.cx) < 0.9 && pz < R.z0 + 1.35 && lookingAt(WIN.cx, WIN.cy, R.z0, 0.8) && !curtainOpen) { curtainOpen = 0.01; snd("curtain", { x: WIN.cx, y: WIN.cy, z: R.z0 }); }
      if (curtainOpen > 0) dareT += d;
      if (dareT > 3) coach.dareDone();
    }
    else if (dDare.id === "touchCoat") {
      const near = Math.hypot(px - COAT.x, pz - COAT.z) < 1.05 && lookingAt(COAT.x, 0.35, COAT.z, 0.75), hh = active && active.hands;
      if (near) {
        dareT += d;
        if (hh && hh.setReachTarget) hh.setReachTarget(_hand.set(COAT.x - 0.07 + 0.25 * _palmN.x, 0.34, COAT.z + 0.265 * _palmN.z), { hand: "right", grip: "flat", soft: 0.012, normal: _palmN, fingers: _fingers, maxReach: 0.9 });
        if (dareT > 0.9) { if (!coatTouch) snd("coat"); coatTouch = 1; }
        if (dareT > 1.8) { hh?.clearReachTarget?.(); coach.dareDone(); }
      } else if (dareT > 0) { dareT = 0; hh?.clearReachTarget?.(); }
    }
    else if (dDare.id === "turnBack") {
      camera.getWorldDirection(_dir);
      dareT = pz < HEART.z + 2.4 && _dir.z > 0.55 && !lightOn ? dareT + d : 0;
      if (dareT > 5) coach.dareDone();
    }
    else if (dDare.id === "matchOut") {
      if (matchT > 0.05) { burned = true; dareT = 0; } else if (burned) { dareT = flashlightHeld ? 0 : dareT + d; if (dareT > 8) coach.dareDone(); }
    }
  }
  const snd = (name, pos) => { try { window.PhobiaAudio?.object?.(name, pos); } catch {} };
  function livelyCloth(d) {
    if (curtainOpen > 0) {
      curtainOpen = Math.min(1, curtainOpen + d * 0.7);
      const k = 1 - 0.55 * curtainOpen * curtainOpen * (3 - 2 * curtainOpen);
      for (const c of curtains) { c.scale.x = k; c.position.x = c.userData.baseX + c.userData.side * c.userData.w * (1 - k) / 2; }
    }
    if (coatTouch > 0) { coatTouch = Math.max(0, coatTouch - d * 0.30); coat.rotation.x = 0.030 * Math.sin(clock * 3.1) * coatTouch * coatTouch * (calmMotion ? 0.4 : 1); }
  }

  // ---- Command bar ----
  function lightMatch() {
    matchT = 1; strikeAnim = 1;
    snd("match");
    coach.safety("match");
  }
  function wireDarkCmds() {
    const bar = document.querySelector('.scene-cmd-bar[data-scene="dark"]');
    if (!bar || bar.dataset.wired === "1") return;
    bar.dataset.wired = "1";
    const fb = bar.querySelector('[data-cmd="flashlight"]');
    if (fb) {
      const press = (e) => { e.stopPropagation(); if (!flashlightHeld) snd("switch"); flashlightHeld = true; fb.classList.add("pressed"); coach.safety("light"); };
      const release = () => { flashlightHeld = false; fb.classList.remove("pressed"); };
      fb.addEventListener("pointerdown", press); fb.addEventListener("pointerup", release);
      fb.addEventListener("pointerleave", release); fb.addEventListener("pointercancel", release);
    }
    const nb = bar.querySelector('[data-cmd="name"]');
    if (nb) nb.onclick = (e) => { e.stopPropagation(); nameWhatYouSee(); };
    const mb = bar.querySelector('[data-cmd="match"]');
    if (mb) mb.onclick = (e) => { e.stopPropagation(); lightMatch(); };
  }
  const timers = [setTimeout(wireDarkCmds, 0)];
  // The bedside lamp is a real lamp: tap it (or press E beside it) and it goes
  // off, and on again. Only the first rung starts with it lit.
  const canvasEl = r ? r.domElement : null, ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let downX = 0, downY = 0, downId = -1;
  const lampHit = hall || rung !== 0 ? null : add(new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), new THREE.MeshBasicMaterial()));
  if (lampHit) { lampHit.position.set(-0.575, -0.28, -2.55); lampHit.visible = false; lampHit.userData.noCollide = lampHit.userData.noPick = true; }
  function switchLamp() {
    if (!lampHit || Math.hypot(controlsPos.x + 0.575, controlsPos.z + 2.54) > 3.2) return;
    lampOn = !lampOn;
    snd("switch", { x: -0.575, y: -0.3, z: -2.54 });
    if (!lampOn) eyeAdapt = 0; else coach.safety("light");
  }
  const onDown = (e) => { downX = e.clientX; downY = e.clientY; downId = e.pointerId; };
  const onUp = (e) => {
    if (e.pointerId !== downId || Math.hypot(e.clientX - downX, e.clientY - downY) > 8) return;
    const b = canvasEl.getBoundingClientRect();
    ray.setFromCamera(ndc.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), camera);
    if (ray.intersectObject(lampHit).length) switchLamp();
  };
  if (lampHit && canvasEl) { canvasEl.addEventListener("pointerdown", onDown); canvasEl.addEventListener("pointerup", onUp); }
  const onKey = (e) => {
    if (e.code === "KeyE" && e.type === "keydown" && !e.repeat && !(e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) { switchLamp(); return; }
    if (e.code !== "KeyF" || e.repeat || (e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) return;
    if (e.type === "keydown") { snd("switch"); flashlightHeld = true; coach.safety("light"); } else flashlightHeld = false;
  };
  const releaseLight = () => {
    flashlightHeld = false;
    document.querySelector('.scene-cmd-bar[data-scene="dark"] [data-cmd="flashlight"]')?.classList.remove("pressed");
  };
  window.addEventListener("keydown", onKey); window.addEventListener("keyup", onKey);
  window.addEventListener("blur", releaseLight);
  document.addEventListener("visibilitychange", releaseLight);

  const spawnZ = hall ? 1.4 : 1.95;
  return {
    controls: {
      mode: "walkable",
      initialPos: [0, 0, spawnZ], initialYaw: 0, initialPitch: -0.04,
      bounds: { minX: R.x0 + 0.35, maxX: R.x1 - 0.35, minZ: R.z0 + 0.35, maxZ: R.z1 - 0.35 },
      runSpeed: 1.85,
      speed: 1.1, lookSpeed: 0.0035,
      cameraModeLocked: "fp",
    },
    hands: { skinColor: 0xd4a07a, sleeveColor: 0x1a1c22 },
    travelerTone: HOME ? [1, 0.85, 0.8, 0.8, 0.7][rung] : 0.72,
    ...(HOME ? { corners: 0.14, conditions: { hour: "night", weather: "clear" } } : {}),
    bloom: HOME ? { strength: 0.16, threshold: 0.95 } : { strength: 0.35, threshold: 0.9 },
    environment: false,
    surface: hall ? "soft" : "wood",
    groundY: -1,
    // Its flame is judged against the room it's lit in: by the last rung a
    // candle's worth would be noon.
    lantern: { x: LAMP.x, y: LAMP.y, z: LAMP.z, mount: "ground", ry: 0.4, scale: hall ? 0.95 : 0.85, maxI: [0.7, 0.5, 0.4, 0.34, 0.22][rung], kindleAt: "end" },
    afterPose() {
      const hh = active?.hands;
      camera.getWorldDirection(_dir);
      if (matchT > 0) {
        // Above the flame and on the side away from you: whichever way you
        // hold it the light falls back over the hand and your own front, and
        // never starts from inside your chest.
        const f = Math.max(0.15, Math.hypot(_dir.x, _dir.z)), fx = _dir.x / f, fz = _dir.z / f;
        camera.updateMatrixWorld(); camera.localToWorld(_flame.copy(matchGroup.position));
        matchLight.position.set(_flame.x + fx * 0.20, _flame.y + 0.26, _flame.z + fz * 0.20);
      }
      if (!hh || hh.cameraMode !== "fp") return;
      const wantTorch = flashlightHeld, wantMatch = !wantTorch && matchT > 0.05;
      const hk = hh._holdK || 0, held = hh._holdLast && hh._holdLast.src;
      // Match: at the pinch, once the fingers have closed on it.
      if (wantMatch && held === MATCH_HOLD) {
        hh.getPinchPoint(_pinch);
        matchGroup.position.copy(_pinch);
        matchGroup.visible = hk > 0.35;
      } else if (matchGroup.visible && !wantMatch) matchGroup.visible = false;
      // Torch: in the palm, along the knuckle line, lens out past the little finger.
      const showTorch = held === TORCH_HOLD && hk > 0.25 && (wantTorch || hk > 0.5);
      if (showTorch) {
        torch.quaternion.copy(hh.right.quaternion);
        torch.position.copy(hh.right.userData.middle(TORCH_IN, _torchOff).applyQuaternion(hh.right.quaternion)).add(hh.right.position);
      }
      torch.visible = !!showTorch;
      // The beam leaves the lens, not the eye: from the eye it lit the
      // torch and the fist holding it to a white blob.
      if (showTorch) {
        flashlight.position.copy(_torchOff.set(0.094, 0, 0).applyQuaternion(torch.quaternion)).add(torch.position);
        flashlight.target.position.set(flashlight.position.x * 0.25, -0.20, -2.2);
      } else if (flashlight.intensity < 0.05) { flashlight.position.set(0, -0.05, 0); flashlight.target.position.set(0, -0.15, -1); }
      const on = Math.min(1, flashlight.intensity / 14);
      torch.userData.lens.material.color.setScalar(0.12 + 0.88 * on);
      torch.userData.head.emissive.setRGB(0.012 + 0.035 * on, 0.012 + 0.030 * on, 0.014 + 0.022 * on);
    },
    update(t, controls, dt) {
      const d = Math.min(0.1, dt || 0.016);
      clock += d;
      if (!controls) return;
      // Flashlight + match.
      flashlight.intensity += ((flashlightHeld ? 11 : 0) - flashlight.intensity) * Math.min(1, d * 9);
      if (flashlight.intensity < 0.004) flashlight.intensity = 0;
      if (matchT > 0 && matchLight) {
        matchT = Math.max(0, matchT - d * (flashlightHeld ? 3 : 0.2));       // one hand: the torch replaces it
        // A flame leans and gutters, slowly: three uneven sways, none quicker
        // than twice a second and none deeper than a tenth.
        const flick = 1 + (calmMotion || steadyLight() ? 0.25 : 1) * (0.055 * Math.sin(t * 4.1) + 0.035 * Math.sin(t * 7.7 + 1.3) + 0.025 * Math.sin(t * 12.1 + 0.4));
        matchLight.intensity = Math.min(1, matchT * 1.7) * Math.min(1, (1 - matchT) * 9 + 0.15) * flick * MATCH_I;

        flameMat.opacity = Math.min(1, matchT * 2.2);
        glowMat.opacity = Math.min(1, matchT * 1.6) * (0.75 + 0.25 * flick);
        // The flame shrinks as the match burns down, and never holds still.
        const fs = 0.55 + 0.45 * Math.min(1, matchT * 1.6);
        matchFlame.scale.set(0.013 * fs * (1 + Math.sin(t * 9.3) * 0.05), 0.029 * fs * (0.5 + 0.5 * flick), 1);
        matchFlame.material.rotation = Math.sin(t * 5.3) * 0.07;
        strikeAnim = Math.max(0, strikeAnim - d * 4);
      } else if (matchLight) { matchLight.intensity = 0; flameMat.opacity = 0; glowMat.opacity = 0; matchGroup.visible = false; }
      // The hand that holds them. A lit match is pinched in the fingers; the
      // torch sits in the fist while its button is held (the torch wins).
      {
        const hh = active && active.hands;
        const fp = hh && hh.setHold && hh.cameraMode !== "tp";
        const wantTorch = flashlightHeld, wantMatch = !wantTorch && matchT > 0.05;
        if (fp) {
          // Looking down, your own chest is where the hand would be: carry it out in front.
          const down = Math.max(0, -controls.pitch - 0.55);
          if (wantTorch) { TORCH_HOLD.pos[1] = TORCH_AT[1] + down * 0.16; TORCH_HOLD.pos[2] = TORCH_AT[2] + down * 0.05; hh.setHold(TORCH_HOLD); }
          else if (wantMatch) { MATCH_HOLD.pos[0] = MATCH_AT[0] + strikeAnim * 0.05; MATCH_HOLD.pos[1] = MATCH_AT[1] - strikeAnim * 0.05 + down * 0.18; MATCH_HOLD.pos[2] = MATCH_AT[2] + down * 0.03; hh.setHold(MATCH_HOLD); }
          else if (hh._hold) hh.clearHold();
        } else {
          torch.visible = false;
          if (wantMatch) { matchGroup.position.set(0.15, -0.10, -0.40); matchGroup.visible = true; }
        }
      }
      const lightOn = flashlightHeld || matchT > 0.05;
      // Curtain stirs.
      if (curtainSway > 0) curtainSway = Math.max(0, curtainSway - d * 0.28);
      // The coach.
      const px = controls.position.x, pz = controls.position.z;
      if (coach.dareOpen) stepDare(d, px, pz, lightOn);
      if (curtainOpen > 0 || coatTouch > 0) livelyCloth(d);
      controlsPos.x = px; controlsPos.z = pz;
      if (nameFlashT > 0) {
        nameFlashT -= d;
        if (nameFlashT <= 0) { const lb = document.querySelector('.scene-cmd-bar[data-scene="dark"] [data-cmd="name"] .cmd-label'); if (lb && lb.dataset.base) lb.textContent = lb.dataset.base; }
      }
      // Eyes adapt, over about 18 s: the shapes come back first, then their
      // names. A light undoes it, as it does for real eyes.
      if (flashlightHeld || matchT > 0.05) eyeAdapt = Math.max(0, eyeAdapt - d * 0.5);
      else eyeAdapt = Math.min(1, eyeAdapt + d / 18);
      if (lampLight && rung === 0) {
        lampK += ((lampOn ? 1 : 0) - lampK) * Math.min(1, d * 14);
        lampLight.intensity = lampK * LAMP_I;
        lampShade.material.emissiveIntensity = lampK * 0.55;
      }
      streetLife(d);
      if (glassMat) { const u = glassMat.uniforms; u.uYou.value.set(px, 0.62, pz); if (matchT > 0) u.uFlame.value.set(_flame.x, _flame.y + 0.04, _flame.z, matchLight.intensity / MATCH_I); else if (flashlight.intensity > 0) { camera.localToWorld(_flame.copy(flashlight.position)); u.uFlame.value.set(_flame.x, _flame.y, _flame.z, flashlight.intensity / 14); } else u.uFlame.value.w = 0; }
      seeRoom(lightOn || (rung === 0 && lampOn) ? 1 : window.__rungHoldComplete ? 0.6 : 0, d);
      const dh = Math.hypot(px - HEART.x, pz - HEART.z);
      lastDist = dh + (flashlightHeld ? 2.2 : matchT > 0.05 ? 1.4 : 0);
      // Standing in the dark with the torch on pauses the trial — say so,
      // instead of leaving "walk into the dark to begin" up while they're in it.
      if (flashlightHeld && dh < dZone && !window.__rungHoldComplete) {
        torchPausedT += d;
        if (torchPausedT > 1.5 && clock - torchToldAt > 12) {
          torchToldAt = clock;
          try { window.PhobiaFX && window.PhobiaFX.contextPrompt && window.PhobiaFX.contextPrompt(
            window.t("sc.d.torchPause", "The light keeps the dark away, so the trial waits while it's on. Let it go when you're ready."), 4500, { reply: true }); } catch {}
        }
      } else torchPausedT = 0;
      const facing = lookingAt(HEART.x, -0.2, HEART.z, 0.5) ? 1 : 0.3;
      coach.update(d, {
        dist: lastDist, gaze: facing, dogToward: 0,
        px, pz, dogX: HEART.x, dogZ: HEART.z,
        onScreen: true, dogGazing: false, trust: null,
        exposureBlocked: lightOn,
      });
      const eng = coach.engaged;
      if (prevX != null) moved += Math.hypot(px - prevX, pz - prevZ);
      prevX = px; prevZ = pz;
      // Scheduled happenings — quiet once the trial is complete, unless its
      // read star is still open: then the house carries on a little, so the
      // star you stayed for is still there to earn.
      if (clock > nextEventAt && (!window.__rungHoldComplete || coach.goalOpen("read") || coach.goalOpen("threeSounds"))) {
        fireEvent(EVENTS[Math.floor(Math.random() * EVENTS.length)]);
        nextEventAt = clock + 10 + Math.random() * 8;
      }
      // Things you notice by looking.
      const coatY = 0.5;
      if (!figureSeen && rung >= 1 && clock > 5 && lookingAt(COAT.x, coatY, COAT.z) && Math.hypot(px - COAT.x, pz - COAT.z) < 5) {
        if (sig("figure")) { figureSeen = true; coach.note("figure"); coach.pulse(0.18, "shape", lastDist); }
      }
      if (!eyesSeen && rung >= 3 && clock > 5 && lookingAt(LEDS.x, LEDS.y, LEDS.z, 0.95)) {
        if (sig("eyes")) { eyesSeen = true; coach.note("eyes"); coach.pulse(0.16, "shape", lastDist); }
      }
      if (!shadowSaid && eng && coach.alarm > 32 && clock > 14 && Math.random() < d * 0.05) {
        if (sig("shadow")) { shadowSaid = true; coach.note("shadow"); }
      }
      // Rung goals.
      // (Rungs 1–4's stars land in nameWhatYouSee.)
      void soundsHeard;
    },
    dispose() {
      disposed = true;
      timers.forEach((id) => clearTimeout(id));
      window.removeEventListener("blur", releaseLight);
      document.removeEventListener("visibilitychange", releaseLight);
      try { window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onKey); } catch {}
      if (lampHit && canvasEl) { canvasEl.removeEventListener("pointerdown", onDown); canvasEl.removeEventListener("pointerup", onUp); }
      try { active?.hands?.clearReachTarget?.(); } catch {}
      try {
        const ev = coach.evidence();
        ev.notes.moved = +moved.toFixed(1);
        if (hall) ev.notes.hall = 1;
        window.__lastTrialEvidence = Object.assign(ev, { phobia: "dark", level: levelIdx, ts: Date.now() });
      } catch {}
      try { coach.dispose(); } catch {}
      try { if (window.PhobiaFear && window.PhobiaFear.setDirect) window.PhobiaFear.setDirect(null); } catch {}
      try { if (window.__holdPolicy === holdPolicy) window.__holdPolicy = null; } catch {}
      try { if (window.__coach === coach) window.__coach = null; } catch {}
      try { const bar = document.querySelector('.scene-cmd-bar[data-scene="dark"]'); if (bar) bar.dataset.wired = ""; } catch {}
      if (r && steady.length) r.domElement.removeEventListener("webglcontextrestored", redraw);
      own.forEach((t) => t.dispose()); casters.forEach((L) => L.dispose());
      offFear?.();
    },
  };
}

// The one-time work of a first visit, in pieces (main.js does it ahead).
const OLD_MAPS = [boardMaps, paperMaps, woodMaps, paintMaps, clothMaps, artMaps], HOME_MAPS = [oakMaps, wallMaps, grainMaps, satinMaps, linenMaps, homeArt];
setupDark.warm = (rung, room, me, place) => (place === "bedroom" ? HOME_MAPS : OLD_MAPS);

export { setupDark };
