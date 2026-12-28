// The aeroplane, inside and out: the narrow cabin and its worn seats, the
// people in them, the wing outside the window, and the wet airport and the
// night it flies through. The flying realm (realms/flying.js) places them.
// Asked for with `day`, the same aeroplane is clean and white with blue seats,
// and the airport and the sky are a sunny morning's.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { sceneQuality, texAniso } from "./renderer.js";
import { buildAvatarFigure } from "./avatar.js";
import { makePrivateRig, applyPrivateRig } from "./human-rig.js";

// ---------- Paint ----------
// Every sheet is baked once per graphics tier and handed out as clones.
const seeded = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pad = (w, h = w) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c.getContext("2d", { willReadFrequently: true }); };
function mottle(g, S, n, alpha, op, rnd, lo = 0, hi = 255, rgb = [1, 1, 1], H = S) {
  const q = pad(n), im = q.createImageData(n, n), d = im.data;
  for (let i = 0; i < n * n; i++) { const v = lo + rnd() * (hi - lo); d[i * 4] = v * rgb[0]; d[i * 4 + 1] = v * rgb[1]; d[i * 4 + 2] = v * rgb[2]; d[i * 4 + 3] = 255; }
  q.putImageData(im, 0, 0);
  g.save(); g.globalCompositeOperation = op; g.globalAlpha = alpha; g.imageSmoothingEnabled = true;
  g.scale(S / n, S / n); g.fillStyle = g.createPattern(q.canvas, "repeat"); g.fillRect(0, 0, n, n * H / S); g.restore();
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
const _sheets = new Map();
function onceEach(name, bake) {
  const key = sceneQuality() + "|" + name;
  if (!_sheets.has(key)) _sheets.set(key, bake(sceneQuality() === "low"));
  const src = _sheets.get(key), out = {};
  for (const k in src) {
    const t = new THREE.CanvasTexture(src[k].canvas || src[k]);
    if (k === "map") t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = texAniso();
    out[k] = t;
  }
  return out;
}
const lines = (g, n, rnd, S, fn) => { for (let i = 0; i < n; i++) { fn(i); g.beginPath(); const x = rnd() * S, y = rnd() * S, a = rnd() * 6.28, l = (0.02 + rnd() * rnd() * 0.22) * S; g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (rnd() - 0.5) * l * 0.2, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } };

// Seat cloth, 32 cm to the sheet: a dull woven dash pattern, sat flat and shiny.
const fabricMaps = (day) => onceEach(day ? "fabric-day" : "fabric", (low) => {
  const S = low ? 256 : 512, u = S / 512, rnd = seeded(31), a = pad(S), h = pad(S), r = pad(S / 2);
  a.fillStyle = day ? "#dcdde0" : "#b2afab"; a.fillRect(0, 0, S, S); h.fillStyle = "#808080"; h.fillRect(0, 0, S, S); r.fillStyle = "#ececec"; r.fillRect(0, 0, S, S);
  const st = Math.max(2, Math.round(4 * u));
  for (let y = 0; y < S; y += st) for (let x = 0; x < S; x += st) {
    const over = ((x / st) + (y / st)) % 2 === 0, v = rnd();
    h.fillStyle = over ? `rgba(255,255,255,${0.20 + v * 0.22})` : `rgba(0,0,0,${0.16 + v * 0.22})`; h.fillRect(x, y, st, st);
    a.fillStyle = over ? `rgba(255,255,255,${v * 0.10})` : `rgba(0,0,0,${0.06 + v * 0.16})`; a.fillRect(x, y, st, st);
  }
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
    const x = (i + (j % 2) * 0.5) * S / 16, y = (j + 0.5) * S / 16, w = S / 16;
    a.save(); a.translate(x, y); a.rotate(j % 2 ? 0.6 : -0.6); a.fillStyle = day ? ((i * 7 + j * 3) % 5 === 0 ? "rgba(255,255,255,.55)" : "rgba(40,60,110,.16)") : (i * 7 + j * 3) % 5 === 0 ? "rgba(214,170,104,.42)" : "rgba(24,28,38,.34)"; a.fillRect(-w * 0.28, -w * 0.05, w * 0.56, w * 0.10); a.restore();
  }
  if (!day) { mottle(a, S, 4, 0.45, "soft-light", rnd, 30, 215); mottle(a, S, 19, 0.35, "soft-light", rnd, 30, 225); } mottle(a, S, 128, 0.25, "soft-light", rnd);
  mottle(h, S, 7, 0.30, "soft-light", rnd); mottle(r, S / 2, 5, 0.45, "multiply", rnd, 120, 255);
  return { map: a, normalMap: reliefMap(h, S, 0.016), roughnessMap: r };
});
// Moulded cabin plastic, a metre to the sheet: yellowed, scuffed, wiped in arcs.
const plasticMaps = (day) => onceEach(day ? "plastic-day" : "plastic", (low) => {
  const S = low ? 256 : 512, u = S / 512, rnd = seeded(77), a = pad(S), h = pad(S), r = pad(S);
  if (day) {   // nearly new: a fine grain, and nothing else on it
    a.fillStyle = "#f3f4f5"; a.fillRect(0, 0, S, S); h.fillStyle = "#808080"; h.fillRect(0, 0, S, S); r.fillStyle = "#8c8c8c"; r.fillRect(0, 0, S, S); mottle(a, S, 5, 0.05, "soft-light", rnd); mottle(r, S, 40, 0.2, "soft-light", rnd); mottle(h, S, 256, 0.45, "soft-light", rnd);
    return { map: a, normalMap: reliefMap(h, S, 0.006), roughnessMap: r };
  }
  a.fillStyle = "#c8c3b6"; a.fillRect(0, 0, S, S); h.fillStyle = "#808080"; h.fillRect(0, 0, S, S); r.fillStyle = "#a8a8a8"; r.fillRect(0, 0, S, S);
  mottle(a, S, 3, 0.36, "soft-light", rnd, 40, 215); mottle(a, S, 11, 0.20, "soft-light", rnd, 40, 215); mottle(a, S, 60, 0.12, "soft-light", rnd);
  lines(a, 110, rnd, S, () => { a.strokeStyle = `rgba(52,46,38,${0.04 + rnd() * 0.12})`; a.lineWidth = (0.5 + rnd() * rnd() * 1.4) * u; });
  lines(a, 16, rnd, S, () => { a.strokeStyle = `rgba(30,28,26,${0.05 + rnd() * 0.12})`; a.lineWidth = (0.8 + rnd() * 1.2) * u; });
  lines(r, 70, rnd, S, () => { r.strokeStyle = `rgba(${rnd() < 0.5 ? "240,240,240" : "70,70,70"},${0.08 + rnd() * 0.18})`; r.lineWidth = (2 + rnd() * 14) * u; });
  mottle(r, S, 7, 0.6, "soft-light", rnd); mottle(r, S, 40, 0.4, "soft-light", rnd); mottle(h, S, 256, 0.55, "soft-light", rnd); mottle(h, S, 90, 0.10, "soft-light", rnd);
  lines(h, 22, rnd, S, () => { h.strokeStyle = `rgba(0,0,0,${0.15 + rnd() * 0.3})`; h.lineWidth = u; });
  return { map: a, normalMap: reliefMap(h, S, 0.007), roughnessMap: r };
});
// Hard-wearing carpet, 80 cm to the sheet, trodden grey.
const carpetMaps = (day) => onceEach(day ? "carpet-day" : "carpet", (low) => {
  const S = low ? 256 : 512, u = S / 512, rnd = seeded(13), a = pad(S), h = pad(S);
  a.fillStyle = day ? "#a9adb4" : "#71757c"; a.fillRect(0, 0, S, S); h.fillStyle = "#808080"; h.fillRect(0, 0, S, S);
  for (let i = 0; i < (low ? 9000 : 26000); i++) { const x = rnd() * S, y = rnd() * S, v = rnd(), s = (1.2 + rnd() * 2.2) * u; a.fillStyle = v < 0.45 ? `rgba(28,32,42,${0.2 + rnd() * 0.4})` : v < 0.9 ? `rgba(164,168,176,${rnd() * 0.35})` : `rgba(176,128,72,${rnd() * 0.5})`; a.fillRect(x, y, s, s); h.fillStyle = v < 0.5 ? "rgba(0,0,0,.4)" : "rgba(255,255,255,.35)"; h.fillRect(x, y, s, s); }
  if (!day) { mottle(a, S, 4, 0.55, "soft-light", rnd, 30, 220); mottle(a, S, 13, 0.45, "soft-light", rnd, 30, 220); }
  for (let i = 0; i < (day ? 0 : 30); i++) { a.fillStyle = `rgba(206,200,188,${0.2 + rnd() * 0.4})`; a.fillRect(rnd() * S, rnd() * S, (1 + rnd() * 5) * u, (1 + rnd() * 2) * u); }
  return { map: a, normalMap: reliefMap(h, S, 0.018) };
});
// Aluminium, 60 cm to the sheet, brushed once and scratched since.
const metalMaps = (day) => onceEach(day ? "metal-day" : "metal", (low) => {
  const S = low ? 256 : 512, u = S / 512, rnd = seeded(59), a = pad(S), h = pad(S), r = pad(S);
  a.fillStyle = day ? "#dfe2e4" : "#b8b9b9"; a.fillRect(0, 0, S, S); h.fillStyle = "#808080"; h.fillRect(0, 0, S, S); r.fillStyle = "#808080"; r.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y++) { const v = rnd(); a.fillStyle = v < 0.5 ? `rgba(0,0,0,${v * 0.14})` : `rgba(255,255,255,${(v - 0.5) * 0.16})`; a.fillRect(0, y, S, 1); r.fillStyle = v < 0.5 ? `rgba(0,0,0,${v * 0.3})` : `rgba(255,255,255,${(v - 0.5) * 0.4})`; r.fillRect(0, y, S, 1); h.fillStyle = v < 0.5 ? `rgba(0,0,0,${v * 0.3})` : `rgba(255,255,255,${(v - 0.5) * 0.3})`; h.fillRect(0, y, S, 1); }
  lines(a, day ? 0 : 80, rnd, S, () => { a.strokeStyle = `rgba(${rnd() < 0.5 ? "30,30,32" : "250,250,250"},${0.08 + rnd() * 0.25})`; a.lineWidth = (0.5 + rnd()) * u; });
  lines(h, 60, rnd, S, () => { h.strokeStyle = `rgba(0,0,0,${0.2 + rnd() * 0.4})`; h.lineWidth = (0.6 + rnd()) * u; });
  if (!day) { mottle(a, S, 5, 0.5, "soft-light", rnd, 30, 220); mottle(a, S, 23, 0.3, "soft-light", rnd, 30, 220); } mottle(r, S, 6, 0.6, "soft-light", rnd); mottle(r, S, 33, 0.4, "soft-light", rnd);
  return { map: a, normalMap: reliefMap(h, S, 0.006), roughnessMap: r };
});
// Black vinyl off a waiting-room chair, 45 cm to the sheet: creased, cracked at the folds.
const vinylMaps = (day) => onceEach(day ? "vinyl-day" : "vinyl", (low) => {
  const S = low ? 256 : 512, u = S / 512, rnd = seeded(91), a = pad(S), h = pad(S), r = pad(S);
  a.fillStyle = day ? "#d8d9da" : "#8d8a88"; a.fillRect(0, 0, S, S); h.fillStyle = "#909090"; h.fillRect(0, 0, S, S); r.fillStyle = "#8a8a8a"; r.fillRect(0, 0, S, S);
  mottle(h, S, 100, 0.5, "soft-light", rnd); mottle(h, S, 200, 0.4, "soft-light", rnd);
  for (let i = 0; i < (day ? 0 : 120); i++) { const x = rnd() * S, y = rnd() * S, a0 = rnd() * 6.28, l = (12 + rnd() * 80) * u; for (const [g, c, w] of [[h, `rgba(20,20,20,${0.2 + rnd() * 0.5})`, 1.4], [a, `rgba(200,192,180,${rnd() * 0.22})`, 1]]) { g.strokeStyle = c; g.lineWidth = w * u; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a0) * l * 0.5 + 5 * u * (rnd() - 0.5), y + Math.sin(a0) * l * 0.5); g.lineTo(x + Math.cos(a0) * l, y + Math.sin(a0) * l); g.stroke(); } }
  if (!day) { mottle(a, S, 5, 0.5, "soft-light", rnd, 30, 225); mottle(a, S, 30, 0.35, "soft-light", rnd, 30, 225); } mottle(r, S, 5, 0.7, "soft-light", rnd); mottle(r, S, 60, 0.4, "soft-light", rnd);
  return { map: a, normalMap: reliefMap(h, S, 0.012), roughnessMap: r };
});
// Terminal floor, a metre and a half to the sheet: stone chips under polish worn off along the ways people walk.
const terrazzoMaps = (day) => onceEach(day ? "terrazzo-day" : "terrazzo", (low) => {
  const S = low ? 512 : 1024, u = S / 1024, rnd = seeded(151), a = pad(S), r = pad(S / 2);
  a.fillStyle = day ? "#d3d2cd" : "#6f6c66"; a.fillRect(0, 0, S, S); r.fillStyle = "#5c5c5c"; r.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) { const x = rnd() * S, y = rnd() * S, q = (1.5 + rnd() * rnd() * 8) * u, v = rnd(); a.fillStyle = day ? (v < 0.4 ? `rgba(120,122,126,${0.2 + rnd() * 0.4})` : v < 0.85 ? `rgba(250,250,248,${0.3 + rnd() * 0.5})` : `rgba(176,150,126,${0.2 + rnd() * 0.4})`) : v < 0.4 ? `rgba(40,38,36,${0.3 + rnd() * 0.5})` : v < 0.8 ? `rgba(168,162,150,${0.2 + rnd() * 0.45})` : `rgba(140,92,66,${0.2 + rnd() * 0.4})`; a.beginPath(); a.ellipse(x, y, q, q * (0.4 + rnd() * 0.5), rnd() * 6.3, 0, 6.3); a.fill(); }
  if (!day) { mottle(a, S, 4, 0.22, "soft-light", rnd, 60, 200); mottle(a, S, 17, 0.16, "soft-light", rnd, 60, 200); }
  for (let i = 0; i < (day ? 0 : 26); i++) { a.strokeStyle = `rgba(16,15,14,${0.08 + rnd() * 0.22})`; a.lineWidth = (1 + rnd() * 3) * u; const x = rnd() * S, y = rnd() * S, l = (10 + rnd() * 60) * u, q = rnd() * 6.3; a.beginPath(); a.moveTo(x, y); a.quadraticCurveTo(x + l * Math.cos(q), y + l * Math.sin(q), x + l * 1.6 * Math.cos(q + 0.5), y + l * 1.6 * Math.sin(q + 0.5)); a.stroke(); }
  a.fillStyle = day ? "rgba(150,150,148,.7)" : "rgba(122,112,82,.8)"; a.fillRect(0, 0, S, 3 * u + 1); a.fillRect(0, 0, 3 * u + 1, S);
  mottle(r, S / 2, 5, 0.40, "soft-light", rnd); mottle(r, S / 2, 40, 0.18, "soft-light", rnd); lines(r, 60, rnd, S / 2, () => { r.strokeStyle = `rgba(210,210,210,${0.05 + rnd() * 0.25})`; r.lineWidth = (0.5 + rnd() * 2) * u; });
  return { map: a, roughnessMap: r };
});
// Everything with a word or a picture on it.
const ART = {   // x, y, w, h in sixteenths of the sheet, from the top left
  belt: [0, 0, 3, 1], exit: [3, 0, 3, 1.5], r14: [0, 1, 2, 0.6], rows: [0, 1.6, 2, 0.6], placard: [2, 1.5, 1, 1.3], vent: [6, 0, 2, 2], gate: [8, 0, 4, 4], board: [0, 3, 6, 4],
  card: [6, 3, 1.5, 2.6], mag: [12, 0, 2, 2.8], paper: [12, 3, 4, 5], panel: [8, 4, 4, 3], wet: [6.2, 6, 1.6, 3], ad: [0, 7, 4, 6], clock: [14, 0, 2, 2], cart: [4, 7, 2, 4], seatmap: [8, 7, 3, 4], sill: [12, 8, 4, 2], logo: [14, 2, 2, 1],
};
const artMaps = (day) => onceEach(day ? "art-day" : "art", (low) => {
  const S = low ? 512 : 1024, K = S / 16, rnd = seeded(5), g = pad(S);
  g.fillStyle = "#77756f"; g.fillRect(0, 0, S, S);
  const clean = { r14: "#e9ebed", rows: "#e9ebed", placard: "#f2f3f4", card: "#eef0f2", paper: "#e9e7e0", cart: "#d9dcdf", seatmap: "#f0f0ee", sill: "#c9cdd0", clock: "#f6f6f4", vent: "#c9cdd0" };
  const cell = (k, bg, paint) => { if (day && clean[k]) bg = clean[k]; const [x, y, w, h] = ART[k]; g.save(); g.beginPath(); g.rect(x * K, y * K, w * K, h * K); g.clip(); g.translate(x * K, y * K); g.fillStyle = bg; g.fillRect(0, 0, w * K, h * K); paint(w * K, h * K); g.restore(); };
  const fill = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const say = (s, x, y, px, c, w = "bold", al = "center") => { g.fillStyle = c; g.font = `${w} ${px}px Arial, sans-serif`; g.textAlign = al; g.textBaseline = "middle"; g.fillText(s, x, y); };
  cell("belt", "#0c0b0a", (w, h) => {        // fasten seat belt, no smoking
    g.strokeStyle = g.fillStyle = "#ffb45a"; g.lineWidth = h * 0.10; g.lineCap = "round";
    g.beginPath(); g.moveTo(w * 0.08, h * 0.72); g.lineTo(w * 0.24, h * 0.52); g.stroke(); g.beginPath(); g.moveTo(w * 0.42, h * 0.52); g.lineTo(w * 0.58, h * 0.72); g.stroke(); g.strokeRect(w * 0.25, h * 0.36, w * 0.10, h * 0.30); g.fillRect(w * 0.36, h * 0.44, w * 0.05, h * 0.14);
    g.lineWidth = h * 0.07; g.beginPath(); g.arc(w * 0.80, h * 0.5, h * 0.32, 0, 6.3); g.stroke(); g.beginPath(); g.moveTo(w * 0.735, h * 0.28); g.lineTo(w * 0.865, h * 0.72); g.stroke(); g.fillRect(w * 0.73, h * 0.46, w * 0.14, h * 0.08);
  });
  cell("exit", "#12100e", (w, h) => { fill("#c9291c", w * 0.03, h * 0.06, w * 0.94, h * 0.88); say("EXIT", w / 2, h * 0.54, h * 0.62, "#ffe9dc"); });
  cell("r14", "#8c887c", (w, h) => say("14", w * 0.22, h * 0.54, h * 0.72, "#22252b") || say("A B C", w * 0.68, h * 0.54, h * 0.5, "#22252b"));
  cell("rows", "#8c887c", (w, h) => { for (let i = 0; i < 2; i++) fill("#30333a", w * (0.14 + i * 0.09), h * 0.26, w * 0.055, h * 0.5); for (let i = 0; i < 3; i++) fill("#30333a", w * (0.48 + i * 0.15), h * 0.34, w * 0.07, h * 0.34); });
  cell("placard", "#a9a498", (w, h) => { fill("#8e2018", w * 0.08, h * 0.05, w * 0.84, h * 0.20); for (let i = 0; i < 7; i++) fill("#3a3833", w * 0.12, h * (0.33 + i * 0.09), w * (0.5 + 0.26 * rnd()), h * 0.035); });
  cell("vent", "#1d1e1f", (w, h) => { for (let i = 0; i < 9; i++) { fill("#5d605f", 0, h * (i / 9), w, h * 0.055); fill("#0a0a0a", 0, h * (i / 9 + 0.055), w, h * 0.03); } });
  cell("gate", "#d8b33c", (w, h) => { fill("#17181a", w * 0.05, h * 0.05, w * 0.90, h * 0.90); say("14", w / 2, h * 0.55, h * 0.72, "#e8c044"); });
  cell("board", "#08090a", (w, h) => {
    const T = day ? [["10:05", "LISBON", "14", "BOARDING"], ["10:20", "OSLO", "11", "GO TO GATE"], ["10:35", "ATHENS", "16", "ON TIME"], ["10:40", "VIENNA", "12", "ON TIME"], ["10:55", "TEHRAN", "18", "ON TIME"], ["11:10", "DUBLIN", "15", "ON TIME"], ["11:25", "MILAN", "13", "ON TIME"]] : [["18:05", "LISBON", "14", "BOARDING"], ["18:20", "OSLO", "11", "GO TO GATE"], ["18:35", "ATHENS", "16", "ON TIME"], ["18:40", "VIENNA", "12", "DELAYED"], ["18:55", "TEHRAN", "18", "ON TIME"], ["19:10", "DUBLIN", "15", "ON TIME"], ["19:25", "MILAN", "13", "DELAYED"]];
    if (day) fill("#12335c", 0, 0, w, h); fill(day ? "#f4c542" : "#26241c", 0, 0, w, h * 0.10); T.forEach((r, i) => { const y = h * (0.18 + i * 0.115), c = day ? "#ffffff" : r[3] === "DELAYED" ? "#d8653c" : "#d9b45a"; say(r[0], w * 0.04, y, h * 0.075, c, "bold", "left"); say(r[1], w * 0.24, y, h * 0.075, "#c9c3b2", "bold", "left"); say(r[2], w * 0.58, y, h * 0.075, c, "bold", "left"); say(r[3], w * 0.70, y, h * 0.060, c, "bold", "left"); });
  });
  cell("card", "#b9b5a8", (w, h) => {
    fill("#274a63", 0, 0, w, h * 0.16); g.strokeStyle = "#34444f"; g.lineWidth = w * 0.015;
    for (let i = 0; i < 6; i++) { const x = w * (0.07 + (i % 2) * 0.46), y = h * (0.21 + ((i / 2) | 0) * 0.26); g.strokeRect(x, y, w * 0.40, h * 0.22); fill("#7f9099", x + w * 0.06, y + h * 0.09, w * 0.22, h * 0.10); g.fillStyle = "#c98a5a"; g.beginPath(); g.arc(x + w * 0.2, y + h * 0.07, w * 0.05, 0, 6.3); g.fill(); fill("#a63024", x + w * 0.27, y + h * 0.03, w * 0.08, h * 0.03); }
  });
  cell("mag", "#3f4d52", (w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, "#8a9aa0"); q.addColorStop(0.6, "#c49a6a"); q.addColorStop(1, "#2a3034"); g.fillStyle = q; g.fillRect(0, 0, w, h); fill("#2a3a40", 0, h * 0.62, w, h * 0.14); say("AERIAL", w / 2, h * 0.12, h * 0.13, "#f0ece0"); for (let i = 0; i < 3; i++) fill("#e8e2d2", w * 0.08, h * (0.82 + i * 0.05), w * (0.6 - i * 0.12), h * 0.02); });
  cell("paper", "#b7b1a2", (w, h) => { fill("#2b2a28", w * 0.05, h * 0.04, w * 0.9, h * 0.09); for (let c = 0; c < 3; c++) for (let i = 0; i < 34; i++) fill("rgba(40,38,34,.55)", w * (0.05 + c * 0.31), h * (0.17 + i * 0.024), w * (0.24 + 0.04 * rnd()), h * 0.009); fill("#6d6a62", w * 0.36, h * 0.17, w * 0.28, h * 0.26); });
  cell("panel", "#3b3f42", (w, h) => { for (let i = 0; i < 40; i++) { const x = (i % 8) * w / 8, y = ((i / 8) | 0) * h / 5; fill("#24272a", x + 2, y + 2, w / 8 - 4, h / 5 - 4); if (rnd() < 0.5) fill(["#c8522a", "#58a06a", "#c9a04a", "#cfcabc"][(rnd() * 4) | 0], x + w * 0.04, y + h * 0.05, w * 0.04, h * 0.035); fill("#8d9092", x + w * 0.03, y + h * 0.13, w * 0.06, h * 0.012); } });
  cell("wet", "#c9a22c", (w, h) => { g.fillStyle = "#1c1b18"; g.beginPath(); g.moveTo(w / 2, h * 0.08); g.lineTo(w * 0.86, h * 0.36); g.lineTo(w * 0.14, h * 0.36); g.fill(); g.strokeStyle = "#1c1b18"; g.lineWidth = w * 0.07; g.beginPath(); g.moveTo(w * 0.3, h * 0.82); g.lineTo(w * 0.52, h * 0.60); g.lineTo(w * 0.44, h * 0.48); g.moveTo(w * 0.52, h * 0.60); g.lineTo(w * 0.74, h * 0.76); g.stroke(); g.beginPath(); g.arc(w * 0.42, h * 0.43, w * 0.06, 0, 6.3); g.fill(); });
  cell("ad", "#4a3a34", (w, h) => {
    if (day) {   // a beach at noon
      const q = g.createLinearGradient(0, 0, 0, h * 0.5); q.addColorStop(0, "#3f9be0"); q.addColorStop(1, "#c4e6f7"); g.fillStyle = q; g.fillRect(0, 0, w, h * 0.5); fill("#1f9fb8", 0, h * 0.5, w, h * 0.2); fill("#f2dcae", 0, h * 0.7, w, h * 0.3); fill("#ffffff", 0, h * 0.695, w, h * 0.012);
      g.fillStyle = "#e8574a"; g.beginPath(); g.moveTo(w * 0.22, h * 0.72); g.quadraticCurveTo(w * 0.44, h * 0.50, w * 0.66, h * 0.72); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(w * 0.36, h * 0.72); g.quadraticCurveTo(w * 0.44, h * 0.50, w * 0.52, h * 0.72); g.fill(); fill("#8a6a48", w * 0.433, h * 0.70, w * 0.014, h * 0.2); say("SOMEWHERE", w / 2, h * 0.13, w * 0.12, "#fff"); say("WARMER", w / 2, h * 0.21, w * 0.12, "#fff"); return;
    }
    const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, "#d2a06a"); q.addColorStop(0.45, "#a86a4c"); q.addColorStop(0.5, "#26343c"); q.addColorStop(1, "#1a2228"); g.fillStyle = q; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) fill(`rgba(230,180,120,${rnd() * 0.3})`, w * (0.3 + rnd() * 0.4), h * (0.5 + rnd() * 0.45), w * (0.05 + rnd() * 0.2), h * 0.004); say("SOMEWHERE", w / 2, h * 0.13, w * 0.12, "#f3e7d2"); say("WARMER", w / 2, h * 0.21, w * 0.12, "#f3e7d2"); });
  cell("clock", "#bdb7a6", (w, h) => { g.translate(w / 2, h / 2); g.fillStyle = "#1d1a16"; for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * 0.5236); g.fillRect(-w * 0.012, -h * 0.44, w * 0.024, h * 0.08); g.restore(); } for (const [an, l, lw] of [[day ? 5.28 : 3.10, 0.24, 0.04], [0.42, 0.37, 0.026]]) { g.save(); g.rotate(an); g.fillRect(-w * lw / 2, -h * l, w * lw, h * (l + 0.05)); g.restore(); } });
  cell("cart", "#8f9192", (w, h) => { fill("#73777a", w * 0.06, h * 0.03, w * 0.88, h * 0.94); for (const y of [0.36, 0.68]) fill("#3d4042", w * 0.06, h * y, w * 0.88, h * 0.012); fill("#a5282a", w * 0.40, h * 0.07, w * 0.20, h * 0.05); fill("#2d3032", w * 0.36, h * 0.46, w * 0.28, h * 0.05); for (let i = 0; i < 26; i++) fill(`rgba(230,230,230,${rnd() * 0.3})`, w * rnd(), h * rnd(), w * 0.2 * rnd(), 1); });
  cell("seatmap", "#d2cdbf", (w, h) => { for (let y = 0; y < 14; y++) for (let x = 0; x < 6; x++) fill(rnd() < 0.7 ? "#4b6070" : "#b7b2a4", w * (0.14 + x * 0.11 + (x > 2 ? 0.08 : 0)), h * (0.06 + y * 0.064), w * 0.08, h * 0.045); });
  cell("sill", "#6b6d6c", (w, h) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 20; x++) { g.fillStyle = "#17181a"; g.beginPath(); g.ellipse(w * (x + 0.5 + (y % 2) * 0.5) / 20, h * (y + 0.5) / 8, w * 0.013, h * 0.035, 0, 0, 6.3); g.fill(); } });
  cell("logo", "#24435a", (w, h) => { g.fillStyle = "#e0a84a"; g.beginPath(); g.arc(w * 0.5, h * 0.62, h * 0.24, Math.PI, 0); g.fill(); fill("#c9ccc8", w * 0.2, h * 0.66, w * 0.6, h * 0.06); });
  if (!day) { mottle(g, S, 21, 0.18, "soft-light", rnd, 30, 220); mottle(g, S, 256, 0.18, "soft-light", rnd); }
  return { map: g };
});
const pic = (k, w, h) => { const q = new THREE.PlaneGeometry(w, h), u = q.attributes.uv, [x, y, a, b] = ART[k]; for (let i = 0; i < u.count; i++) u.setXY(i, (x + a * (0.02 + 0.96 * u.getX(i))) / 16, 1 - (y + b * (0.98 - 0.96 * u.getY(i))) / 16); q.userData.mapped = true; return q; };

// ---------- The cabin's own light ----------
// Ordinary lit plastic and cloth, plus one thing a lamp in the scene can't
// give cheaply: light that comes IN through the row of windows. A lamp on the
// apron or the strobe on the wingtip is a point outside; each point of the
// cabin looks back along the ray to it and asks whether it passes a window.
// So patches of light slide over the seats as the plane rolls past the masts.
const WIN = { pitch: 0.52, y: 1.045, hw: 0.118, hh: 0.168, wall: 1.74 };
function makeInside(LOW, day = false) {
  const U = { uBeam: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uBeamCol: { value: [new THREE.Color(), new THREE.Color()] }, uOrg: { value: new THREE.Vector3() }, uWinZ: { value: 0 }, uShut: { value: -99 }, uT: { value: 0 } };
  const patch = (m) => {
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = "varying vec3 vAt; varying vec3 vNw;\n" + sh.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
        { vec4 q = vec4(transformed, 1.0); vec3 nq = objectNormal;
          #ifdef USE_INSTANCING
            q = instanceMatrix * q; nq = mat3(instanceMatrix) * nq;
          #endif
          vAt = (modelMatrix * q).xyz; vNw = normalize(mat3(modelMatrix) * nq); }`);
      sh.fragmentShader = "uniform vec4 uBeam[2]; uniform vec3 uBeamCol[2]; uniform vec3 uOrg; uniform float uWinZ, uShut, uT; varying vec3 vAt; varying vec3 vNw;\n" + sh.fragmentShader
        .replace("#include <lights_fragment_end>", `#if defined( RE_IndirectDiffuse )
          for (int i = 0; i < 2; i++) if (uBeam[i].w > 0.0) {
            vec3 p = vAt - uOrg, to = uBeam[i].xyz - p; float s = sign(uBeam[i].x), k = (s * ${WIN.wall.toFixed(2)} - p.x) / to.x;
            if (k > 0.0 && k < 1.0) {
              vec2 q = p.yz + to.yz * k; float cell = floor((q.y - uWinZ) / ${WIN.pitch.toFixed(2)} + 0.5);
              vec2 e = vec2(abs(q.y - uWinZ - cell * ${WIN.pitch.toFixed(2)}) / ${WIN.hw.toFixed(3)}, abs(q.x - ${WIN.y.toFixed(3)}) / ${WIN.hh.toFixed(3)});
              float soft = 0.05 + 0.5 * abs(k);
              float m = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, pow(e.x * e.x * e.x + e.y * e.y * e.y, 0.3333));
              if (s < 0.0 && abs(cell - uShut) < 0.5) m = 0.0;
              irradiance += uBeamCol[i] * uBeam[i].w * m * max(0.0, dot(normalize(vNw) * (gl_FrontFacing ? 1.0 : -1.0), normalize(to)) * 0.9 + 0.1);
            }
          }
          #endif
          #include <lights_fragment_end>`)
        .replace("#include <dithering_fragment>", LOW ? `#include <dithering_fragment>
          { vec2 g = gl_FragCoord.xy + floor(uT * 12.0) * vec2(17.0, 31.0); vec3 q = fract(vec3(g.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); gl_FragColor.rgb += (fract((q.x + q.y) * q.z) - 0.5) * 0.020; }` : "#include <dithering_fragment>");
    };
    m.customProgramCacheKey = () => "cabin" + LOW;
    return m;
  };
  const std = (o) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }));
  const n = (v) => new THREE.Vector2(v, v), art = artMaps(day).map, weave = fabricMaps(day);
  const M = {
    fabric: std({ ...weave, roughness: 1, normalScale: n(0.9) }),
    cloth: std({ normalMap: weave.normalMap, normalScale: n(0.28), roughness: 0.95, side: THREE.DoubleSide }),
    plastic: std({ ...plasticMaps(day), roughness: 0.95, normalScale: n(0.16) }),
    carpet: std({ ...carpetMaps(day), roughness: 1 }),
    metal: std({ ...metalMaps(day), roughness: 0.75, metalness: 0.65 }),
    vinyl: std({ ...vinylMaps(day), roughness: 0.85, normalScale: new THREE.Vector2(0.35, 0.35) }),
    plain: std({ roughness: 0.62 }),
    skin: std({ roughness: 0.82 }),
    art: std({ map: art, roughness: 0.6, side: THREE.DoubleSide }),
    lit: new THREE.MeshBasicMaterial({ map: art, vertexColors: true }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
  Object.defineProperty(M, "day", { value: day });             // kits read it; loops over the materials don't see it
  return { U, M, dispose() { const seen = new Set(); for (const m of Object.values(M)) { for (const k of ["map", "normalMap", "roughnessMap"]) if (m[k] && !seen.has(m[k])) { seen.add(m[k]); m[k].dispose(); } m.dispose(); } } };
}

// ---------- Kit ----------
// Many small parts, one mesh per material: colour and shade live in the
// vertices. `shade` lists the boxes that block light in the bake.
const TILE = { fabric: [0.32, 0.32], cloth: [0.15, 0.15], plastic: [1, 1], carpet: [0.8, 0.8], metal: [0.6, 0.6], vinyl: [0.45, 0.45] };
// By day the parts keep their shapes and get a cleaner colour each: some by
// name, the greys by a curve that lifts them toward white.
const DAY_HEX = {
  fabric: { 0x465468: 0x3a6fb4, 0x363c46: 0x27508a },
  cloth: { 0x8b877c: 0xf3f4f6, 0x15171b: 0x39465c, 0x2b3340: 0x5b8cc4, 0x4a3d35: 0xd8b48c, 0x39453f: 0x74a48e, 0x565b60: 0xe4e4e0, 0x5a2f2c: 0xc65b4d, 0x22252b: 0x34486c, 0x6a6252: 0xe3d2a2, 0x303a4d: 0x8fa3c4, 0x24272e: 0x415a80, 0x2e3138: 0x66728a, 0x3a332c: 0xa88f70, 0x1c1d20: 0x343a48, 0x3c4452: 0x4a78b8, 0x5a4a3e: 0xc98f5a, 0x4c3f31: 0xb98f5e },
  carpet: { 0x8a8f98: 0x6d83a8, 0x55585e: 0x6d83a8, 0x54575d: 0x6d83a8 },
  vinyl: { 0x2b2c30: 0x4a7cb8, 0x6b6a66: 0xc9ced3, 0x3c3c3e: 0x9aa3ac },
  floor: { 0x9c978e: 0xf4f4f2 },
  glow: { 0x8d7a4a: 0xf2f6ff, 0xffe2b4: 0xffffff, 0xfff0d6: 0xffffff, 0xd9c08a: 0xffffff, 0xffe6bc: 0xffffff, 0xe6f0ea: 0xffffff, 0x1a1b1a: 0xffffff, 0x1c1b18: 0xffffff },
  plain: { 0x0c0c0d: 0xb4b9be, 0x3c3a35: 0xa9adb1, 0x1a1b1c: 0x59626c, 0x24324a: 0x2a62b0, 0x2a2a28: 0xd5d8db, 0x1b1b1c: 0xdfe2e5, 0x23231f: 0xf0f0ee, 0x1a1a18: 0xf4f4f2, 0x1a1a19: 0xe4e6e8, 0x232425: 0xb4bac0, 0x232322: 0xaab0b6, 0x141516: 0xd4d8dc, 0x1e2227: 0x3a5f94, 0x40302a: 0xb0563f, 0x2f3b33: 0x5f8a72, 0x23303a: 0x3f73ad, 0x40211c: 0xc4543f, 0x1b1c1e: 0x59626c, 0x2c3a30: 0x6a9a7a, 0x4d4c48: 0xd2d5d8, 0x55544f: 0x9aa0a6, 0x1c1d1d: 0xdfe2e5, 0x1b1d1f: 0xb8bec4 },
  plastic: { 0x6f6d66: 0x4a78b6, 0x34332f: 0xf4f4f2, 0x5a5750: 0xf0f1f2, 0x868c88: 0xe6e9ec, 0x6d726f: 0xd3d8dc, 0x6d695f: 0xeceef0, 0x5d5a52: 0xe4e8ec, 0x5b5954: 0xeef0f1 },
  metal: { 0x3b3e40: 0xe6e9eb, 0x6f7171: 0xf0f1f2, 0x3c3e40: 0xb8bec4, 0x3f4143: 0xc4c9ce, 0x3a3c3e: 0x7a5c40, 0x4d4f4f: 0xc9ced2, 0x4a4c4e: 0xd4d8dc },
};
const _hsl = {}, _pc = new THREE.Color();
function dayPaint(mat, hex) {
  const named = DAY_HEX[mat]?.[hex]; if (named != null) return named;
  if (typeof hex !== "number" || mat === "skin" || mat === "glow" || mat === "cloth" || mat === "fabric") return hex;
  if (mat === "lit") return 0xffffff;
  _pc.set(hex).getHSL(_hsl, THREE.SRGBColorSpace); const v = _hsl.l; if (_hsl.s > 0.30) return hex;
  const l = mat === "plastic" ? 1 - Math.pow(1 - v, 3.2) : mat === "art" ? Math.min(1, v * 1.35) : mat === "metal" ? 1 - Math.pow(1 - v, 1.9) : v < 0.45 ? 0.20 + v * 0.8 : v;
  return _pc.setHSL(0.58, 0.05, l, THREE.SRGBColorSpace).getHex();
}
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _one = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _col = new THREE.Color(), _bb = new THREE.Box3(), _sz = new THREE.Vector3();
function makeKit(LOW, M, seed = 1) {
  const bins = new Map(), rnd = seeded(seed), occ = [], day = !!M.day, paint = day ? dayPaint : (mat, hex) => hex;
  let frame = null;
  const at = (x, y, z, ry = 0) => { frame = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); };
  const room0 = () => { frame = null; };
  function mapPart(geo, mat) {
    const [tu, tv] = TILE[mat], u = geo.attributes.uv, p = geo.attributes.position, ou = rnd() * 7, ov = rnd() * 7;
    _bb.setFromBufferAttribute(p); _bb.getSize(_sz);
    if (geo.type === "BoxGeometry") {
      const s = [_sz.x, _sz.y, _sz.z], grain = s.indexOf(Math.max(...s)), g = geo.parameters, a = (g.widthSegments || 1) + 1, b = (g.heightSegments || 1) + 1, c = (g.depthSegments || 1) + 1;
      let i = 0;
      for (const [n, count] of [[0, c * b], [0, c * b], [1, a * c], [1, a * c], [2, a * b], [2, a * b]]) {
        let vA = n === 1 ? 2 : 1, uA = n === 0 ? 2 : 0; if (grain === vA) { const t = uA; uA = vA; vA = t; }
        for (const e = i + count; i < e; i++) u.setXY(i, p.getComponent(i, uA) / tu + ou, p.getComponent(i, vA) / tv + ov);
      }
    } else {
      const flat = geo.type === "PlaneGeometry" ? 1 : 3.14, su = flat * Math.max(_sz.x, _sz.z), sv = Math.max(_sz.y, flat === 1 ? _sz.z : 0.02);
      for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * su / tu + ou, u.getY(i) * sv / tv + ov);
    }
  }
  const put = (mat, geo, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    if (!geo.index) { const n = geo.attributes.position.count, ix = []; for (let i = 0; i < n; i++) ix.push(i); geo.setIndex(ix); }
    if (!geo.userData.mapped && TILE[mat]) mapPart(geo, mat);
    for (const k of Object.keys(geo.attributes)) if (!/^(position|normal|uv|color)$/.test(k)) geo.deleteAttribute(k);
    geo.applyMatrix4(_m4.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _one));
    if (frame) geo.applyMatrix4(frame);
    if (!geo.attributes.color) {
      _col.set(paint(mat, hex)); const k = mat === "glow" || mat === "lit" ? 1 : 0.93 + rnd() * 0.14, n = geo.attributes.position.count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { col[i * 3] = _col.r * k; col[i * 3 + 1] = _col.g * k; col[i * 3 + 2] = _col.b * k; }
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    }
    geo.morphAttributes = {}; geo.userData = {};
    if (!bins.has(mat)) bins.set(mat, []);
    bins.get(mat).push(geo);
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (r0, r1, h, n = 14, open = false) => new THREE.CylinderGeometry(r0, r1, h, LOW ? Math.min(n, 8) : n, 1, open);
  const ball = (r, sx = 1, sy = 1, sz = 1, n = 14) => new THREE.SphereGeometry(r, LOW ? Math.min(n, 9) : n, LOW ? 7 : Math.max(8, n * 0.7 | 0)).scale(sx, sy, sz);
  const tube = (pts, rad, n = 14, k = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), LOW ? Math.ceil(n * 0.6) : n, rad, LOW ? Math.min(5, k) : k);
  const rbox = (w, h, d, rad, seg = 3) => {
    if (LOW) seg = Math.max(w, h, d) < 0.09 ? 1 : Math.min(seg, 2);
    const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg), p = g.attributes.position, v = new THREE.Vector3(), q = new THREE.Vector3(), hx = w / 2 - rad, hy = h / 2 - rad, hz = d / 2 - rad, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      // Rows of vertices sit on the edges of the rounding, not spread evenly.
      if (seg > 1) { const f = (c, half, r) => { const s = Math.abs(c) / half; return s > 0.999 ? c : Math.sign(c) * (half - r) * Math.min(1, s * seg / Math.max(1, seg - 2)); }; v.set(f(v.x, w / 2, rad), f(v.y, h / 2, rad), f(v.z, d / 2, rad)); }
      q.set(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
      v.sub(q); if (v.lengthSq() > 1e-9) { v.normalize(); n.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(rad); }
      p.setXYZ(i, q.x + v.x, q.y + v.y, q.z + v.z);
    }
    return g;
  };
  // A soft skin through a row of ellipses: limbs, sleeves, hoods, hulls.
  const loft = (rings, n = 12, ref = [0, 0, 1], shape = null) => {
    if (LOW) n = Math.max(6, Math.round(n * 0.7));
    const R = rings.length, pos = new Float32Array(R * (n + 1) * 3), uv = new Float32Array(R * (n + 1) * 2), ix = [], T = new THREE.Vector3(), S = new THREE.Vector3(), F = new THREE.Vector3(), rf = new THREE.Vector3(...ref);
    for (let i = 0; i < R; i++) {
      const a = rings[Math.max(0, i - 1)], b = rings[Math.min(R - 1, i + 1)], c = rings[i];
      T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); S.crossVectors(T, rf).normalize(); F.crossVectors(S, T);
      for (let k = 0; k <= n; k++) {
        const an = k / n * Math.PI * 2, m = shape ? shape(an, i / (R - 1)) : 1, cx = Math.cos(an) * c[3] * m, cz = Math.sin(an) * c[4] * m, j = i * (n + 1) + k;
        pos[j * 3] = c[0] + S.x * cx + F.x * cz; pos[j * 3 + 1] = c[1] + S.y * cx + F.y * cz; pos[j * 3 + 2] = c[2] + S.z * cx + F.z * cz; uv[j * 2] = k / n; uv[j * 2 + 1] = i / (R - 1);
        if (i < R - 1 && k < n) { const q = j + n + 1; ix.push(j, q, j + 1, j + 1, q, q + 1); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
    // close the seam's shading
    const N = g.attributes.normal; for (let i = 0; i < R; i++) { const a = i * (n + 1), b = a + n; T.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, T.x, T.y, T.z); N.setXYZ(b, T.x, T.y, T.z); }
    return g;
  };
  const bend = (g, fn) => { const p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };
  const tint = (g, fn) => { const p = g.attributes.position, n = p.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { fn(_col, p.getX(i), p.getY(i), p.getZ(i), i); c[i * 3] = _col.r; c[i * 3 + 1] = _col.g; c[i * 3 + 2] = _col.b; } g.setAttribute("color", new THREE.BufferAttribute(c, 3)); return g; };
  const shade = (x0, y0, z0, x1, y1, z1) => { const v = [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)]; occ.push(v); };
  // Merge what has been put down. With `ao`, each vertex is dimmed by how much
  // of the space around it is taken up by the shade boxes.
  function flush(ao = 0) {
    const out = {};
    for (const [k, geos] of bins) { const g = geos.length > 1 ? mergeGeometries(geos) : geos[0]; if (geos.length > 1) geos.forEach((q) => q.dispose()); if (ao && k !== "glow" && k !== "lit") bakeAO(g, occ, LOW, ao); out[k] = g; }
    bins.clear();
    return out;
  }
  const mesh = (geo, mat, cast = false) => { const m = new THREE.Mesh(geo, M[mat]); m.castShadow = cast && !/^(glow|lit|carpet)$/.test(mat); m.receiveShadow = mat !== "glow" && mat !== "lit"; m.userData.noCollide = true; if (mat === "glow") m.userData.ssaoSkip = true; m.name = "kit-" + mat; return m; };
  const build = (parent, ao = 0, cast = false) => { const g = flush(ao), out = {}; for (const k in g) { out[k] = mesh(g[k], k, cast); parent.add(out[k]); } return out; };
  return { low: LOW, day, paint, put, at, room0, box, cyl, ball, tube, rbox, loft, bend, tint, shade, occ, flush, build, mesh, rnd, bins };
}
const RAYS = (n) => { const o = []; for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, a = i * 2.39996, s = Math.sqrt(u); o.push([s * Math.cos(a), s * Math.sin(a), Math.sqrt(1 - u)]); } return o; };
function bakeAO(g, occ, LOW, gain = 1, FAR = 0.7) {
  const rays = RAYS(LOW ? 7 : 10), p = g.attributes.position, nn = g.attributes.normal, c = g.attributes.color, q = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), near = [];
  for (let i = 0; i < p.count; i++) {
    q.fromBufferAttribute(nn, i);
    if (Math.abs(q.y) < 0.9) t1.set(-q.z, 0, q.x).normalize(); else t1.set(1, 0, 0); t2.crossVectors(q, t1); t1.crossVectors(t2, q);
    const x = p.getX(i) + q.x * 0.012, y = p.getY(i) + q.y * 0.012, z = p.getZ(i) + q.z * 0.012;
    near.length = 0; for (const b of occ) if (x > b[0] - FAR && x < b[3] + FAR && y > b[1] - FAR && y < b[4] + FAR && z > b[2] - FAR && z < b[5] + FAR) near.push(b);
    if (!near.length) continue;
    let dark = 0;
    for (const [a, b, e] of rays) {
      const ix = 1 / (t1.x * a + t2.x * b + q.x * e || 1e-9), iy = 1 / (t1.y * a + t2.y * b + q.y * e || 1e-9), iz = 1 / (t1.z * a + t2.z * b + q.z * e || 1e-9); let best = FAR;
      for (const w of near) {
        let u = (w[0] - x) * ix, v = (w[3] - x) * ix, lo = Math.min(u, v), hi = Math.max(u, v);
        u = (w[1] - y) * iy; v = (w[4] - y) * iy; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v));
        u = (w[2] - z) * iz; v = (w[5] - z) * iz; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v));
        if (lo < hi && lo > 1e-3 && lo < best) best = lo;
      }
      if (best < FAR) dark += 1 - 0.7 * best / FAR;
    }
    const k = Math.pow(1 - dark / rays.length, 1.25 * gain) * 0.94 + 0.06; c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  }
}

// ---------- The cabin ----------
// Its own frame: floor y = 0, aisle down x = 0, nose toward −z, the wall a
// shoulder's width from the window seat. Row n sits at rowZ(n); row 14 is 0.
// Widths are the real ones: three 46 cm seats a side and a 54 cm aisle.
const rowZ = (n) => (n - 14) * 0.79;
const SEATX = [0.53, 0.995, 1.46], ARMX = [0.2975, 0.7625, 1.2275, 1.6925];
const wallX = (y) => 1.745 - 0.215 * (y - 1.0) * (y - 1.0) - 0.02 * (y - 1.0);
const FABRIC = 0x465468, SHELL_HEX = 0x8f8b80, DARK = 0x1c1d1f, STEEL = 0x8b8d8d;

// Three seats bolted to one frame, on the +x side (side −1 mirrors them).
// `fine` is for the ones you sit against; `tray` folds down the window tray.
function seatTriple(K, side, z, { fine = false, tray = false, LOW = false, gap = -1 } = {}) {
  const { put, rbox, box, cyl, bend, rnd } = K, seg = fine ? 5 : 3, lean = 0.13;
  for (let i = 0; i < 3; i++) {
    const x = side * SEATX[i];
    // cushion, dished where people sit, with a piped front edge
    put("fabric", bend(rbox(0.425, 0.115, 0.47, 0.035, seg), (v) => { v.y += v.y > 0 ? -0.018 * Math.cos(Math.min(1, Math.abs(v.x) / 0.21) * 1.57) + (v.z < -0.1 ? 0.012 : 0) : 0; }), FABRIC, x, 0.425, z - 0.02, 0.05);
    // the back: bolstered at the sides, a lumbar swell, wings on the headrest
    const bk = bend(new THREE.BoxGeometry(0.425, 0.80, 0.075, LOW ? 4 : 6, LOW ? 6 : fine ? 14 : 9, 1), (v) => {
      const u = v.x / 0.2125, t = (v.y + 0.4) / 0.8, w = t > 0.92 ? 1 - 0.16 * Math.pow((t - 0.92) / 0.08, 2) : 1; v.x *= w * (1 - 0.05 * t);
      if (v.z < 0) v.z += -0.022 * u * u - 0.020 * Math.exp(-Math.pow((t - 0.22) / 0.16, 2)) + 0.012 * Math.exp(-Math.pow((t - 0.62) / 0.12, 2)) - (t > 0.72 ? 0.020 * Math.pow(Math.abs(u), 3) : 0) + (t > 0.93 ? (t - 0.93) * 0.35 : 0);
      else v.z += -0.02 * u * u * (1 - t * 0.5) - (t > 0.90 ? (t - 0.90) * 0.25 : 0);
    });
    put("fabric", bk, FABRIC, x, 0.855, z + 0.245, lean);
    // a paper-thin cover over the headrest, greyed by heads
    put("cloth", bend(new THREE.BoxGeometry(0.34, 0.23, 0.080, LOW && !fine ? 4 : 6, LOW && !fine ? 2 : 4, 1), (v) => { const u = v.x / 0.2125, t = (v.y + 0.685) / 0.8, w = Math.max(0, (v.y - 0.07) / 0.045); if (v.z < 0) v.z += -0.022 * u * u - 0.020 * Math.pow(Math.abs(u), 3) - 0.004 + 0.016 * w; else v.z += 0.004 - 0.02 * u * u * (1 - t * 0.5) - 0.018 * w; v.y += 0.004 * Math.sin(v.x * 40) * (v.y < 0 ? 1 : 0); }), 0x8b877c, x, 1.140, z + 0.281, lean);
    put("art", pic("logo", 0.052, 0.026), 0x9a968a, x, 1.112, z + 0.281 + 0.0455, lean, 0, 0);
    // the shell on its back, the tray and the pocket
    put("plastic", rbox(0.405, 0.56, 0.018, 0.008, 2), 0x6f6d66, x, 0.79, z + 0.283, lean);
    if (i === 2 && tray) {
      put("plastic", rbox(0.395, 0.020, 0.265, 0.008, fine ? 4 : 2), 0xa39e92, x, 0.700, z + 0.505); put("plastic", rbox(0.375, 0.004, 0.245, 0.002, 2), 0x8d887d, x, 0.7105, z + 0.505);
      put("plain", K.loft([[0, -0.0015, 0, 0.040, 0.040], [0, 0, 0, 0.040, 0.040], [0, 0.0004, 0, 0.036, 0.036]], 20), 0x6f6b62, x + side * 0.13, 0.7135, z + 0.44);
      for (const s of [-1, 1]) put("metal", box(0.008, 0.024, 0.32), 0x77797a, x + s * 0.204, 0.692, z + 0.47, 0.02);
      put("plastic", rbox(0.36, 0.24, 0.010, 0.005, 2), 0x55534e, x, 0.86, z + 0.300, lean);
    } else {
      put("plastic", rbox(0.385, 0.255, 0.018, 0.008, 2), 0x98937f, x, 0.845, z + 0.306, lean); put("plain", box(0.05, 0.016, 0.010), 0x3a3a38, x, 0.988, z + 0.330, lean);
    }
    put("fabric", bend(rbox(0.37, 0.25, 0.022, 0.009, 3), (v) => { if (v.y > 0.02 && v.z > 0) v.z += 0.016 * (1 - (v.x / 0.185) ** 2); }), 0x363c46, x, 0.585, z + 0.272, 0.08);
    const r0 = rnd(); put("art", pic(r0 < 0.45 ? "card" : "mag", 0.115, 0.16), 0xb8b2a4, x + (rnd() - 0.5) * 0.14, 0.690, z + 0.292, 0.12, 0, (rnd() - 0.5) * 0.16);
    // the belt, left as the last person dropped it
    if (i !== gap) { const o = rnd() * 0.05; put("cloth", box(0.045, 0.005, 0.21), 0x15171b, x - 0.12, 0.482, z - 0.02 + o, 0.05, 0.5 - rnd() * 0.5); put("cloth", box(0.045, 0.005, 0.19), 0x15171b, x + 0.12, 0.484, z - 0.03, 0.05, -0.5 + rnd() * 0.6); put("metal", rbox(0.055, 0.012, 0.075, 0.004, 2), 0xa9abaa, x + 0.06 - o, 0.492, z - 0.12, 0, 0.6 - rnd()); }
  }
  for (let i = 0; i < 4; i++) {
    const x = side * ARMX[i];
    put("plastic", bend(rbox(0.050, 0.042, 0.40, 0.014, fine ? 4 : 3), (v) => { if (v.z < -0.16) v.y -= (v.z + 0.16) * -0.10; }), 0x4a4a4a, x, 0.655, z - 0.075);
    put("plastic", rbox(0.040, 0.26, 0.10, 0.012, 2), 0x55534e, x, 0.53, z + 0.12); if (!LOW || fine) put("metal", cyl(0.007, 0.007, 0.052, 8).rotateZ(1.5708), 0xb0b0ae, x, 0.650, z - 0.225);
    if (i === 0) put("plastic", rbox(0.030, 0.30, 0.34, 0.012, 2), 0x4d4b47, x, 0.47, z + 0.0);
  }
  for (const dz of [-0.17, 0.10]) put("metal", cyl(0.018, 0.018, 1.40, 8).rotateZ(1.5708), 0x6b6d6e, side * 0.995, 0.335, z + dz);
  for (const x of [0.56, 1.36]) { put("metal", box(0.028, 0.32, 0.05), 0x5f6162, side * x, 0.17, z - 0.17, -0.20); put("metal", box(0.028, 0.34, 0.05), 0x5f6162, side * x, 0.17, z + 0.12, 0.35); put("metal", box(0.034, 0.018, 0.52), 0x77797a, side * x, 0.012, z); }
}
const seatShade = (K, side, z) => { const a = side * 0.30, b = side * 1.69; K.shade(a, 0.36, z - 0.25, b, 0.47, z + 0.20); K.shade(a, 0.47, z + 0.20, b, 0.82, z + 0.29); K.shade(a, 0.82, z + 0.25, b, 1.24, z + 0.33); };

// ---------- The people in it ----------
// Seen from behind and from the side, in bad light, between seat backs: a
// weight on the seat, a collar, hair, a hand on a phone. Nobody looks at you.
const HAIRS = [0x1b1410, 0x2c1e14, 0x46301e, 0x0f0e0e, 0x6d6a66, 0x5b3d22], SKINS = [0xc99a78, 0xa97452, 0x7a4e36, 0xd8ac8c, 0x8d5f43], TOPS = [0x2b3340, 0x4a3d35, 0x39453f, 0x565b60, 0x5a2f2c, 0x22252b, 0x6a6252, 0x303a4d];
function passenger(K, x, z, o = {}) {
  const plain = K.low || !(o.fine ?? true), { put, loft, ball, box, rnd, tint, bend } = K, pick = (a) => a[(rnd() * a.length) | 0];
  const skin = o.skin || pick(SKINS), top = o.top || pick(TOPS), hair = o.hair || pick(HAIRS), legs = pick([0x24272e, 0x2e3138, 0x3a332c, 0x1c1d20]), style = o.style || pick(["short", "short", "long", "bun", "cap", "hood", "phones"]);
  const w = o.w || 0.94 + rnd() * 0.14, nod = o.nod ?? 0.30 + rnd() * 0.30, turn = o.turn ?? (rnd() - 0.5) * 0.5, tip = o.tip ?? (rnd() - 0.5) * 0.24, lx = (o.lean ?? (rnd() - 0.5) * 0.06);
  const fold = (an, t) => 1 + 0.035 * Math.sin(an * 3 + t * 17) + 0.02 * Math.sin(an * 5 - t * 23);
  put("cloth", loft([[x, 0.46, z + 0.05, 0.02, 0.02], [x, 0.47, z + 0.05, 0.17 * w, 0.13], [x, 0.60, z + 0.07, 0.165 * w, 0.125], [x + lx * 0.4, 0.78, z + 0.10, 0.165 * w, 0.115], [x + lx * 0.7, 0.92, z + 0.12, 0.190 * w, 0.112], [x + lx * 0.85, 0.99, z + 0.125, 0.180 * w, 0.095], [x + lx, 1.035, z + 0.125, 0.115, 0.076], [x + lx, 1.06, z + 0.12, 0.066, 0.064]], 14, [0, 0, 1], fold), top);
  put("skin", loft([[x + lx, 1.03, z + 0.115, 0.055, 0.055], [x + lx, 1.12, z + 0.085 - nod * 0.05, 0.050, 0.052]], 9), skin);
  const hx = x + lx + tip * 0.10, hy = 1.215 - nod * 0.03, hz = z + 0.055 - nod * 0.10, pose = [nod * -1, turn, -tip];
  // The head: a skull, a brow, a nose, a mouth and a jaw. The mesh is drawn finer
  // toward the face, and the eyes are lowered: nobody here is looking at you.
  const N = plain ? 18 : 30, NV = plain ? 15 : 24, geo = new THREE.SphereGeometry(1, N, NV), gp = geo.attributes.position, g2 = (d, w) => Math.exp(-(d * d) / (w * w)), beard = !o.shaven && style !== "long" && style !== "bun" && rnd() < 0.4;
  for (let i = 0; i < gp.count; i++) {
    let ay = Math.asin(clampN(gp.getY(i), -1, 1)), an = Math.atan2(gp.getX(i), -gp.getZ(i)); an -= 0.58 * Math.sin(an); ay -= 0.16 * Math.sin(ay * 2 + 0.4);
    let X = Math.cos(ay) * Math.sin(an), Y = Math.sin(ay), Z = -Math.cos(ay) * Math.cos(an); const f = Math.max(0, -Z);
    let x1 = X * 0.076, y1 = Y * 0.114, z1 = Z * 0.095; if (y1 < -0.02) { const t = (-0.02 - y1) / 0.094; x1 *= 1 - 0.36 * t; z1 *= z1 > 0 ? 1 - 0.55 * t : 1 - 0.03 * t; }
    if (f > 0.3) {
      const u = Math.abs(x1), nose = y1 < 0.026 && y1 > -0.026 ? clampN((0.026 - y1) / 0.040, 0, 1) : 0;
      z1 -= g2(x1, 0.0085 + 0.006 * nose) * (nose * 0.021 + 0.004 * g2(y1 - 0.022, 0.02));
      z1 += 0.0085 * g2(u - 0.030, 0.017) * g2(y1 - 0.016, 0.013) - 0.0045 * g2(u - 0.030, 0.011) * g2(y1 - 0.012, 0.009) - 0.004 * g2(y1 - 0.037, 0.010) * g2(u - 0.026, 0.03);
      z1 -= 0.0045 * g2(x1, 0.022) * (g2(y1 + 0.044, 0.006) + g2(y1 + 0.056, 0.007)) - 0.003 * g2(y1 + 0.050, 0.003) * g2(x1, 0.02); z1 -= 0.006 * g2(x1, 0.022) * g2(y1 + 0.084, 0.016); z1 += 0.004 * g2(u - 0.046, 0.016) * g2(y1 + 0.036, 0.022);
    }
    gp.setXYZ(i, x1, y1, z1);
  }
  geo.computeVertexNormals(); const head = geo, C = new THREE.Color(skin), HC = new THREE.Color(hair);
  tint(head, (c, px, py, pz) => { const f = pz < -0.035 ? 1 : 0, u = Math.abs(px); c.copy(C).multiplyScalar(0.96 - 0.3 * Math.max(0, -py / 0.1 - 0.6)); if (!f) return;
    c.multiplyScalar(1 - 0.30 * g2(u - 0.029, 0.020) * g2(py - 0.018, 0.013) - 0.25 * g2(u - 0.012, 0.008) * g2(py + 0.024, 0.006)); c.lerp(_red, 0.45 * g2(px, 0.022) * g2(py + 0.050, 0.0085) + 0.10 * g2(u - 0.042, 0.018) * g2(py + 0.018, 0.018));
    c.lerp(_dark, 0.62 * g2(u - 0.030, 0.015) * g2(py - 0.0065, 0.0050)); c.lerp(HC, 0.75 * g2(u - 0.030, 0.019) * g2(py - 0.036 + u * 0.1, 0.0062)); if (beard) c.lerp(HC, 0.55 * clampN((-0.028 - py) / 0.02, 0, 1) * (1 - 0.8 * g2(px, 0.020) * g2(py + 0.050, 0.007))); });
  const Q = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pose[0], pose[1], pose[2], "YXZ")).setPosition(hx, hy, hz), on = (mat, g, hex) => { g.applyMatrix4(Q); put(mat, g, hex); };
  // Lids, brows and a mouth are laid on as thin ribbons that follow the face, so they stay sharp on a coarse head.
  {
    const hpos = head.attributes.position, hix = head.index, skinZ = (x0, y0) => { let best = 0; for (let i = 0; i < hix.count; i += 3) { const a = hix.getX(i), b = hix.getX(i + 1), c = hix.getX(i + 2), az = hpos.getZ(a); if (az > -0.02) continue; const ax = hpos.getX(a), ay = hpos.getY(a), bx = hpos.getX(b) - ax, by = hpos.getY(b) - ay, cx = hpos.getX(c) - ax, cy = hpos.getY(c) - ay, d = bx * cy - by * cx; if (Math.abs(d) < 1e-12) continue; const px = x0 - ax, py = y0 - ay, u = (px * cy - py * cx) / d, v = (bx * py - by * px) / d; if (u >= -0.001 && v >= -0.001 && u + v <= 1.002) best = Math.min(best, az + u * (hpos.getZ(b) - az) + v * (hpos.getZ(c) - az)); } return best; };
    const ribbon = (x0, x1, y, arch, h, hex) => { const n = plain ? 3 : 6, P = [], I = []; for (let i = 0; i <= n; i++) { const t = i / n, xx = x0 + (x1 - x0) * t, m = Math.sin(t * Math.PI), yy = y + arch * m, hh = h * (0.35 + 0.65 * m); for (const q of [hh / 2, -hh / 2]) P.push(xx, yy + q, skinZ(xx, yy + q) - 0.0011); if (i < n) { const j = i * 2; x1 > x0 ? I.push(j, j + 2, j + 1, j + 1, j + 2, j + 3) : I.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); g.computeVertexNormals(); on("skin", g, hex); };
    const lip = C.clone().lerp(_red, 0.40).multiplyScalar(0.85).getHex(), lash = C.clone().multiplyScalar(0.16).getHex(), brow = C.clone().lerp(HC, 0.75).multiplyScalar(0.8).getHex();
    for (const q of [-1, 1]) { ribbon(q * 0.044, q * 0.017, 0.0060, -0.0030, 0.0042, lash); ribbon(q * 0.050, q * 0.013, 0.0325, 0.0045, 0.0068, brow); ribbon(q * 0.013, q * 0.003, -0.0290, 0.0015, 0.0035, lash); }
    ribbon(0.023, -0.023, -0.0465, 0.002, 0.0075, lip); ribbon(0.019, -0.019, -0.0555, -0.0025, 0.0085, lip); ribbon(0.024, -0.024, -0.0510, -0.0012, 0.0024, C.clone().lerp(_red, 0.3).multiplyScalar(0.25).getHex());
  }
  on("skin", head, skin);
  if (style !== "hood") for (const s of [-1, 1]) on("skin", ball(0.017, 0.5, 1.4, 1, 8).translate(s * 0.077, 0.004, 0.012), skin);
  const lock = (an, t) => 1 + 0.03 * Math.sin(an * 11 + t * 5) + 0.02 * Math.sin(an * 23);
  // Hair: a cap of it, pulled back off the face, ragged at the edge.
  const strands = (g) => tint(g, (c, px, py, pz) => { const an = Math.atan2(px, pz); c.copy(HC).multiplyScalar(0.80 + 0.26 * Math.sin(an * 31 + py * 40) * Math.sin(an * 13 - py * 22) + 1.6 * Math.max(0, py - 0.03)); });
  const mop = (r, low, front) => strands(bend(ball(r, 0.80, 1.14, 1.0, plain ? 14 : 26), (v) => {
    const an = Math.atan2(v.x / 0.8, -v.z), side = Math.abs(an), t = clampN((side - 0.75) / 0.75, 0, 1), e = front + 0.012 * Math.cos(an * 2.2) + (low - front) * t * t * (3 - 2 * t) + 0.004 * Math.sin(an * 23);
    if (v.z < 0 && v.y < e + 0.05) { const h = clampN((e + 0.05 - v.y) / 0.05, 0, 1) * clampN(Math.cos(an) * 1.6, 0, 1); v.z *= 1 - 0.075 * h; v.x *= 1 - 0.03 * h; }
    if (v.y < e) { const d = clampN((e - v.y) / 0.03, 0, 1); v.y = e - 0.010 * d; v.x *= 1 - 0.16 * d; v.z = v.z < 0 ? v.z * (1 - 0.30 * d) : v.z * (1 - 0.12 * d); }
    const q = 1 + 0.018 * Math.sin(v.x * 210 + v.y * 60) + 0.014 * Math.sin(v.z * 170 + v.y * 90); v.x *= q; v.z *= q; }));
  if (style === "hood") on("cloth", bend(ball(0.121, 0.88, 1.16, 1.08, 16), (v) => { if (v.z < -0.03) { v.z = -0.03 + (v.z + 0.03) * 0.55; const e = Math.hypot(v.x / 0.07, (v.y + 0.005) / 0.095); if (e < 1) v.z = 0.02; } }), top);
  else if (style === "cap") { on("cloth", bend(ball(0.106, 0.82, 1.06, 1.02, 14), (v) => { if (v.y < 0.035) v.y = 0.035 - (v.z > 0 ? 0.02 : 0); }), pick(TOPS)); on("cloth", bend(box(0.13, 0.006, 0.09), (v) => { v.y -= v.x * v.x * 1.6; }).translate(0, 0.044, -0.125), 0x1c1d20); on("skin", mop(0.103, -0.045, 0.04), hair); }
  else {
    on("skin", mop(0.107, style === "long" ? -0.085 : -0.045, 0.069), hair);
    if (style === "long") on("skin", loft([[0, 0.02, 0.040, 0.082, 0.066], [0, -0.09, 0.055, 0.088, 0.056], [0, -0.19, 0.070, 0.084, 0.044], [0, -0.27, 0.070, 0.060, 0.026], [0, -0.30, 0.066, 0.02, 0.01]], 12, [0, 0, 1], lock), hair);
    if (style === "bun") on("skin", ball(0.040, 1, 0.9, 0.9, 10).translate(0, 0.045, 0.118), hair);
    if (style === "phones") { on("plain", new THREE.TorusGeometry(0.099, 0.009, 6, 16, Math.PI).scale(0.92, 1.15, 1).translate(0, 0.012, 0.008), 0x1a1b1d); for (const s of [-1, 1]) on("plain", K.cyl(0.036, 0.036, 0.026, 14).rotateZ(1.5708).translate(s * 0.094, 0.0, 0.010), 0x1f2022); }
  }
  // Arms and lap.
  const busy = o.busy || pick(["phone", "fold", "rest", "paper", "phone"]);
  for (const s of [-1, 1]) {
    const hnd = busy === "phone" ? [x + s * 0.045 + 0.03, 0.74, z - 0.24] : busy === "paper" ? [x + s * 0.13, 0.80, z - 0.27] : busy === "fold" ? [x - s * 0.06, 0.72, z - 0.12] : [x + s * 0.09, 0.62, z - 0.22];
    put("cloth", loft([[x + lx * 0.8 + s * 0.150 * w, 0.985, z + 0.12, 0.030, 0.030], [x + lx * 0.7 + s * 0.186 * w, 0.955, z + 0.11, 0.055, 0.058], [x + s * 0.208 * w, 0.84, z + 0.075, 0.050, 0.052], [x + s * 0.212 * w, 0.70, z + 0.01, 0.046, 0.046], [(x + s * 0.21 + hnd[0]) / 2 + s * 0.02, (0.68 + hnd[1]) / 2, (z + hnd[2]) / 2 - 0.02, 0.040, 0.038], [hnd[0] + s * 0.02, hnd[1], hnd[2] + 0.05, 0.030, 0.029]], 9, [0, 0, 1], fold), top);
    // A hand: the back of it, four fingers curled over whatever it's doing, a thumb.
    const D = busy === "rest" ? [0, -0.15, -1] : [-s * 0.80, -0.10, -0.60], P = [-D[2], 0, D[0]], hp = (a, b, c) => [hnd[0] + D[0] * a + P[0] * b, hnd[1] + D[1] * a + c, hnd[2] + D[2] * a + P[2] * b];
    put("skin", ball(0.036, 0.95, 0.42, 0.95, 10), skin, hnd[0], hnd[1] + 0.003, hnd[2] + 0.012);
    if (!plain || o.fine) for (let i = 0; i < 4; i++) { const b = (i - 1.5) * 0.0165, l = 1 - 0.12 * Math.abs(i - 1.3); put("skin", K.tube([hp(0.012, b, 0.006), hp(0.036 * l, b, 0.007), hp(0.058 * l, b, -0.006), hp(0.062 * l, b, -0.024)], 0.0082, plain ? 4 : 7, plain ? 5 : 7), skin); }
    if (!plain || o.fine) put("skin", K.tube([hp(-0.015, -s * 0.024, 0.002), hp(0.012, -s * 0.038, 0.006), hp(0.036, -s * 0.036, 0.004)], 0.0092, 4, 6), skin);
    put("cloth", loft([[x + s * 0.085, 0.52, z + 0.08, 0.075, 0.070], [x + s * 0.095, 0.555, z - 0.10, 0.078, 0.070], [x + s * 0.105, 0.565, z - 0.30, 0.062, 0.062], [x + s * 0.108, 0.53, z - 0.385, 0.056, 0.055], [x + s * 0.108, 0.40, z - 0.40, 0.052, 0.056], [x + s * 0.108, 0.12, z - 0.36, 0.044, 0.046]], 9, [0, 1, 0.3], fold), legs);
    put("plain", K.rbox(0.085, 0.07, 0.24, 0.03, 2), 0x1f1d1b, x + s * 0.108, 0.045, z - 0.40);
  }
  if (busy === "phone") { put("plain", box(0.072, 0.145, 0.009), 0x111214, x + 0.03, 0.795, z - 0.255, -0.75); put("glow", new THREE.PlaneGeometry(0.062, 0.128), 0x9fc0d8, x + 0.03, 0.798, z - 0.2495, -0.75); }
  if (busy === "paper") put("art", bend(pic("paper", 0.30, 0.38), (v) => { v.z += 0.05 * Math.abs(v.x / 0.15); }), 0xb4afa2, x, 0.90, z - 0.30, -0.55);
  if (busy === "rest" && style !== "hood") put("cloth", new THREE.TorusGeometry(0.075, 0.036, 8, 16, 4.6).rotateX(1.5708).rotateY(-0.7), pick([0x4d5a6b, 0x6d5f52]), x + lx, 1.085, z + 0.09);
}
const _red = new THREE.Color(0x7c3a30), _dark = new THREE.Color(0x0d0907), clampN = (v, a, b) => Math.min(b, Math.max(a, v));

// One window bay of the side wall: the panel, a moulded frame, and the hole
// going out through the thickness of the wall to the pane.
const windowBay = (N) => {
  const hw = WIN.pitch / 2, y0 = 0.72, y1 = 1.38, se = (a, b, t, n) => Math.pow(Math.pow(Math.abs(Math.cos(t)) / a, n) + Math.pow(Math.abs(Math.sin(t)) / b, n), -1 / n);
  const ang = []; for (let i = 0; i < N; i++) ang.push((i + 0.5) / N * Math.PI * 2);
  for (const [a, b] of [[hw, y1 - WIN.y], [-hw, y1 - WIN.y], [-hw, y0 - WIN.y], [hw, y0 - WIN.y]]) ang.push((Math.atan2(b, a) + Math.PI * 2) % (Math.PI * 2)); ang.sort((a, b) => a - b);
  const rings = [
    (t) => { const c = Math.cos(t), s = Math.sin(t), k = Math.min(hw / Math.abs(c || 1e-9), (s > 0 ? y1 - WIN.y : WIN.y - y0) / Math.abs(s || 1e-9)); return [c * k, s * k, 0, 1]; },
    (t) => { const k = se(0.176, 0.232, t, 3); return [Math.cos(t) * k, Math.sin(t) * k, 0, 0.96]; },
    (t) => { const k = se(0.168, 0.224, t, 3); return [Math.cos(t) * k, Math.sin(t) * k, -0.010, 1.08]; },
    (t) => { const k = se(0.148, 0.200, t, 3); return [Math.cos(t) * k, Math.sin(t) * k, -0.006, 1.0]; },
    (t) => { const k = se(0.134, 0.186, t, 3); return [Math.cos(t) * k, Math.sin(t) * k, 0.022, 0.72]; },
    (t) => { const k = se(WIN.hw, WIN.hh, t, 3); return [Math.cos(t) * k, Math.sin(t) * k, 0.075, 0.42]; },
  ];
  return { ang, rings, y0, y1 };
};
function bay(K, side, z, N, hex) {
  const { ang, rings } = windowBay(N), n = ang.length, R = rings.length, pos = [], uv = [], col = [], ix = [], c = new THREE.Color(K.paint("plastic", hex)), soft = (k) => (K.day ? 0.45 + 0.55 * k : k);
  for (let r = 0; r < R; r++) for (let i = 0; i <= n; i++) { const [a, b, d, k0] = rings[r](ang[i % n]), k = soft(k0), y = WIN.y + b; pos.push(side * (wallX(y) + d), y, z + a); uv.push(z + a, y); col.push(c.r * k, c.g * k, c.b * k); if (r < R - 1 && i < n) { const j = r * (n + 1) + i, q = j + n + 1; if (side > 0) ix.push(j, j + 1, q, j + 1, q + 1, q); else ix.push(j, q, j + 1, j + 1, q, q + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uv), 2)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(col), 3)); g.setIndex(ix); g.computeVertexNormals();
  g.userData.mapped = true; K.put("plastic", g, hex);
}
// A profile drawn along the cabin: pts are [x, y, shade], for the +x side.
function strip(K, mat, pts, side, z0, z1, nz, hex, jitter = 0) {
  const P = pts.length, pos = [], uv = [], col = [], ix = [], c = new THREE.Color(K.paint(mat, hex)); let len = 0; if (K.day) { jitter = 0; pts = pts.map(([a, b, k = 1]) => [a, b, 0.5 + 0.5 * k]); }
  for (let i = 0; i < P; i++) {
    if (i) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    for (let j = 0; j <= nz; j++) { const z = z0 + (z1 - z0) * j / nz, k = (pts[i][2] ?? 1) * (1 - jitter * (0.5 + 0.5 * Math.sin(z * 3.1 + i * 1.7) * Math.sin(z * 1.3 + i))); pos.push(side * pts[i][0], pts[i][1], z); uv.push(z, len); col.push(c.r * k, c.g * k, c.b * k); if (i < P - 1 && j < nz) { const a = i * (nz + 1) + j, b = a + nz + 1; if (side > 0) ix.push(a, a + 1, b, b, a + 1, b + 1); else ix.push(a, b, a + 1, b, b + 1, a + 1); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uv), 2)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(col), 3)); g.setIndex(ix); g.computeVertexNormals();
  // UVs are metres already; the sheet sizes are close enough to a metre.
  const [tu, tv] = TILE[mat] || [1, 1]; for (let i = 0; i < uv.length; i += 2) { g.attributes.uv.setXY(i / 2, uv[i] / tu, uv[i + 1] / tv); }
  g.userData.mapped = true; K.put(mat, g, hex);
}
const BIN = [[0.775, 1.598, 0.55], [0.730, 1.625, 0.85], [0.672, 1.720, 1], [0.640, 1.850, 1], [0.660, 1.985, 0.95], [0.745, 2.080, 0.8], [0.800, 2.098, 0.5]];

/** Build the cabin into `parent`. opts:
 *  from, to     first and last row
 *  light        colour of the ceiling strips (hex), 0 = off
 *  winPhase     z of one window's middle
 *  open         [[side, bin index]…] bins standing open
 *  people       [[row, seat (−3…3, 0 excluded; − is the A side), options]…]
 *  mine         { tray } the seats in front of and at 14A, built finer
 *  skipBay      z range on the −x side with no wall (the door)
 */
function buildCabin(parent, inside, LOW, opts) {
  const K = makeKit(LOW, inside.M, 401), { put, at, room0, box, cyl, rbox, tube, bend, ball, rnd } = K, { from, to } = opts;
  const z0 = rowZ(from) - 0.75, z1 = rowZ(to) + 0.62, L = z1 - z0, lit = opts.light ?? 0, winZ = opts.winPhase ?? -0.12, NZ = Math.round(L / (LOW ? 0.8 : 0.4));
  inside.U.uWinZ.value = winZ;
  // ---- the seats: one frame of three, forty times over ----
  const rowsN = [], mine = opts.mine ? new Set(["13,-1", "14,-1"]) : new Set();
  for (let r = from; r <= to; r++) for (const s of [-1, 1]) if (!mine.has(r + "," + s)) rowsN.push([r, s]);
  const m4 = new THREE.Matrix4(), tone = new THREE.Color();
  for (const s of [-1, 1]) {
    const S = makeKit(LOW, inside.M, 77 + s); seatTriple(S, s, 0, { LOW });
    for (const z of [-0.79, 0, 0.79]) seatShade(S, s, z); S.shade(-0.4 * s, -0.1, -2, 2 * s, 0.0, 2); S.shade(1.72 * s, 0, -2, 1.9 * s, 1.4, 2);
    const one = S.flush(1.1), list = rowsN.filter((q) => q[1] === s);
    for (const k in one) {
      const im = new THREE.InstancedMesh(one[k], inside.M[k], list.length);
      list.forEach(([r], i) => { im.setMatrixAt(i, m4.makeTranslation(0, 0, rowZ(r))); const v = 0.80 + 0.32 * rnd(); im.setColorAt(i, tone.setRGB(v, v * (0.97 + rnd() * 0.05), v * (0.95 + rnd() * 0.09))); });
      im.frustumCulled = false; im.receiveShadow = true; im.castShadow = false; im.userData.noCollide = true; im.name = "seats-" + k; parent.add(im);
    }
  }
  if (opts.mine) {
    const F = makeKit(LOW, inside.M, 9); seatTriple(F, -1, rowZ(13), { fine: true, tray: opts.mine.tray, LOW }); seatTriple(F, -1, 0, { fine: true, LOW, gap: 2 });
    for (const z of [-1.58, -0.79, 0, 0.79]) seatShade(F, -1, z); F.shade(0.4, -0.1, -2, -2, 0.0, 2); F.shade(-1.76, 0, -2, -1.9, 0.8, 2);
    F.build(parent, 1, !LOW);
  }
  // ---- the shell ----
  const pale = SHELL_HEX;
  const bays = []; for (let z = winZ + Math.ceil((z0 - winZ) / WIN.pitch) * WIN.pitch; z < z1; z += WIN.pitch) bays.push(z);
  const cut = opts.skipBay;
  for (const s of [-1, 1]) {
    const runs = s < 0 && cut ? [[z0, cut[0]], [cut[1], z1]] : [[z0, z1]];
    for (const [a, b] of runs) {
      if (b - a < 0.05) continue; const n = Math.max(1, Math.round(NZ * (b - a) / L));
      strip(K, "plastic", [[1.44, 0, 0.30], [1.50, 0.10, 0.42], [1.62, 0.34, 0.62], [1.69, 0.56, 0.80], [wallX(0.72), 0.72, 0.95]], s, a, b, n, 0x6f6c66, 0.12);
      strip(K, "plastic", [[wallX(1.38), 1.38, 0.86], [1.650, 1.500, 0.62], [1.585, 1.565, 0.42]], s, a, b, n, pale, 0.1);
      strip(K, "plastic", [[1.585, 1.565, 0.42], [1.20, 1.585, 0.66], [0.80, 1.600, 0.50]], s, a, b, n, 0x837f74, 0.1);
      strip(K, "plastic", [[0.800, 2.098, 0.35], [0.815, 2.120, 0.45], [0.700, 2.165, 0.85], [0.36, 2.196, 0.95], [0, 2.205, 0.98]], s, a, b, n, 0xa09c91, 0.1);
      strip(K, "carpet", [[0, 0, 1], [0.24, 0, 0.92], [0.36, 0, 0.50], [0.8, 0, 0.26], [1.45, 0, 0.18]], s, a, b, n, 0x8a8f98, 0.15);
      strip(K, "plain", [[0.835, 1.60, 1], [0.835, 2.10, 1]], s, a, b, 1, 0x0c0c0d);
    }
    for (const z of bays) if (!(s < 0 && cut && z > cut[0] - 0.2 && z < cut[1] + 0.2)) bay(K, s, z, LOW ? (s < 0 && Math.abs(z) < 0.7 ? 28 : 12) : Math.abs(z) < 2.2 ? 36 : 22, pale);
    // bins, a metre each, a dark finger's width between them
    let i = 0;
    for (let z = z0 + 0.02; z < z1 - 0.3; z += 1.03, i++) {
      if (s < 0 && cut && z + 1.0 > cut[0] - 0.05 && z < cut[1]) continue;
      const e = Math.min(z1 - 0.02, z + 1.018);
      if ((opts.open || []).some(([a, b]) => a === s && b === i)) {
        // standing open: the door up over your head, somebody's bags inside
        const zm = (z + e) / 2, wd = e - z - 0.02; put("plastic", bend(rbox(0.49, 0.024, wd, 0.010, 4), (v) => { v.y -= 0.42 * v.x * v.x; }), 0xaba79b, s * 0.545, 2.098, zm);
        put("plain", box(0.012, 0.13, e - z + 0.04), 0x3c3a35, s * 0.826, 2.135, zm); for (const q of [z - 0.012, e + 0.004]) put("plain", new THREE.ExtrudeGeometry(new THREE.Shape([[0.835, 1.60], ...BIN, [0.835, 2.13]].map(([x, y]) => new THREE.Vector2(s * x, y))), { depth: 0.008, bevelEnabled: false }), 0x55544f, 0, 0, q);
        put("plain", rbox(0.030, 0.014, 0.13, 0.005, 2), 0x55544f, s * 0.325, 2.062, zm); for (const q of [-1, 1]) put("metal", cyl(0.006, 0.006, 0.26, 8), 0x8a8c8c, s * 0.735, 1.985, zm + q * (wd / 2 - 0.03), 0, 0, s * 0.55);
        at(0, 0, 0); put("plain", rbox(0.36, 0.26, 0.52, 0.05), [0x1e2227, 0x40302a, 0x2f3b33][i % 3], s * 0.99, 1.745, z + 0.30); put("cloth", rbox(0.34, 0.20, 0.34, 0.07), 0x5a4a3e, s * 0.96, 1.72, z + 0.78); put("metal", box(0.03, 0.02, 0.98), 0x7d7f7e, s * 0.82, 1.612, z + 0.51); room0(); continue;
      }
      strip(K, "plastic", BIN, s, z, e, LOW ? 1 : 3, 0x9b978c, 0.06); put("plain", rbox(0.012, 0.030, 0.13, 0.005, 2), 0x55544f, s * 0.706, 1.652, (z + e) / 2, 0, 0, s * -0.5);
      if (lit) { const dead = !K.day && (i * 7 + (s > 0 ? 3 : 0)) % 11 === 4, h = dead ? 0x15150f : lit; put("glow", box(0.030, 0.006, e - z - 0.05), h, s * 0.795, 2.108, (z + e) / 2, 0, 0, s * 0.6); }
      put("plain", box(1.38, 0.004, 0.006), 0x3c3a35, 0, 2.170, z - 0.006);
    }
    // what is over each seat: air nozzles, lamps, the lit signs, the row number
    for (let r = from; r <= to; r++) {
      const z = rowZ(r) - 0.10, x = s * 1.20; if (s < 0 && cut && z > cut[0] - 0.3 && z < cut[1] + 0.3) continue;
      const near = !LOW || Math.abs(r - 14) < 3;
      put("plastic", rbox(0.62, 0.012, 0.24, 0.005, 2), 0x8d897d, x, 1.581, z);
      if (near) for (let q = 0; q < 3; q++) { const px = x + (q - 1) * 0.10; put("plain", cyl(0.018, 0.022, 0.016, 12), 0x3a3b3b, px, 1.570, z - 0.06); put("plain", cyl(0.017, 0.017, 0.008, 12), 0x16171a, px, 1.573, z + 0.02); }
      if (near) put("plain", box(0.26, 0.002, 0.07), 0x4d4c48, x + s * 0.0, 1.5745, z + 0.078);
      if (opts.sign !== false) { const g = pic("belt", 0.15, 0.05); put("lit", g, 0xffffff, x - s * 0.225, 1.5735, z - 0.01, 1.5708, 0, 0); }
      put("art", pic(r === 14 ? "r14" : "rows", 0.13, 0.039), 0xc9c5b8, s * 0.705, 1.640, z + 0.05, 0, s > 0 ? -1.5708 : 1.5708, 0);
      put("glow", box(0.012, 0.006, 0.05), 0x8d7a4a, s * 0.285, 0.006, rowZ(r) + 0.05);
    }
  }
  // the panes, some with their blinds pulled
  const glass = [], N2 = LOW ? 10 : 20;
  for (const s of [-1, 1]) for (const z of bays) {
    if (s < 0 && cut && z > cut[0] - 0.2 && z < cut[1] + 0.2) continue; const own = s < 0 && Math.abs(z - winZ) < 0.1;
    if (own && opts.mine) continue;
    const v = rnd(), shut = opts.blinds === false ? 0.1 : v < 0.22 ? 1 : v < 0.5 ? 0.2 + rnd() * 0.4 : 0.07;
    const h = WIN.hh * 2 * shut; put("plastic", box(0.006, h + 0.02, WIN.hw * 2 + 0.03), 0x8a867a, s * (wallX(1.05) + 0.050), WIN.y + WIN.hh - h / 2 + 0.01, z);
    if (shut < 1) { const g = new THREE.CircleGeometry(1, N2).scale(WIN.hw * 1.04, WIN.hh * 1.04, 1); g.rotateY(-s * 1.5708); g.translate(s * (wallX(1.0) + 0.077), WIN.y, z); glass.push(g); }
  }
  // ---- the far end: a bulkhead, half a curtain, the galley's lamp behind it ----
  if (opts.front !== false) {
    const zf = z0; for (const s of [-1, 1]) { put("plastic", rbox(1.40, 2.20, 0.04, 0.01, 2), 0x77736a, s * 1.10, 1.10, zf); put("metal", box(0.03, 2.06, 0.06), 0x7f8281, s * 0.405, 1.03, zf); put("art", pic("placard", 0.10, 0.13), 0xb9b5a8, s * 0.56, 1.55, zf + 0.021); }
    put("plastic", rbox(0.84, 0.30, 0.05, 0.01, 2), 0x6f6c63, 0, 2.10, zf); put("lit", pic("exit", 0.24, 0.12), 0xffffff, 0, 1.995, zf + 0.05); put("plain", box(0.26, 0.14, 0.05), 0x1b1b1c, 0, 1.995, zf + 0.022);
    put("cloth", bend(new THREE.PlaneGeometry(0.40, 1.86, LOW ? 14 : 34, 1), (v) => { v.z = 0.026 * Math.sin(v.x * 95) + 0.012 * Math.sin(v.x * 41); v.x *= 0.95; }), 0x3c4452, -0.18, 0.98, zf - 0.06); put("metal", cyl(0.008, 0.008, 0.82, 8).rotateZ(1.5708), 0x8d8f8e, 0, 1.925, zf - 0.06);
    put("metal", box(1.0, 2.1, 0.03), 0x5d6062, 0.1, 1.05, zf - 1.35); for (let i = 0; i < 3; i++) put("art", pic("cart", 0.29, 0.62), 0x9d9f9f, -0.24 + i * 0.32, 0.40, zf - 1.33); put("metal", rbox(1.0, 0.04, 0.4, 0.01, 2), 0x8d8f8e, 0.1, 0.92, zf - 1.16); put("glow", box(0.5, 0.012, 0.03), 0xd9c08a, 0.1, 1.98, zf - 1.30); put("plain", rbox(0.12, 0.22, 0.12, 0.03), 0x1c1d1f, 0.28, 1.05, zf - 1.2); put("carpet", box(1.7, 0.01, 1.5), 0x54575d, 0, -0.003, zf - 0.72); put("plain", box(1.8, 0.01, 1.5), 0x2a2a28, 0, 2.1, zf - 0.7); for (const s of [-1, 1]) put("plastic", box(0.03, 2.2, 1.45), 0x4d4b45, s * 0.62, 1.1, zf - 0.72);
  }
  if (opts.back) { const zb = z1; put("plastic", rbox(3.5, 2.24, 0.04, 0.01, 2), 0x6a675f, 0, 1.11, zb); }
  // hung from the ceiling, over the wing
  const zx = rowZ(from + 5) + 0.35; put("plain", box(0.30, 0.15, 0.05), 0x1b1b1c, 0, 2.095, zx); for (const s of [-1, 1]) put("lit", pic("exit", 0.26, 0.12), 0xffffff, 0, 2.090, zx + s * 0.0265, 0, s > 0 ? 0 : Math.PI);
  // ---- the people ----
  for (const [row, seat, o] of opts.people || []) passenger(K, Math.sign(seat) * SEATX[Math.abs(seat) - 1], rowZ(row), { fine: false, ...o });
  opts.extra?.(K);
  K.build(parent, 0);
  if (glass.length) { const g = new THREE.Mesh(mergeGeometries(glass), new THREE.MeshStandardMaterial({ color: K.day ? 0xdfeaf4 : 0x0b0e12, roughness: 0.18, transparent: true, opacity: K.day ? 0.05 : 0.16, depthWrite: false })); glass.forEach((q) => q.dispose()); g.userData.noCollide = g.userData.ssaoSkip = true; g.renderOrder = 4; parent.add(g); }
  return { K, z0, z1, bays };
}

// ---------- Somebody sitting down ----------
// The traveler's own figure (or a crew member's), folded into a seat with its
// hands put where they are wanted.
const _v = [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3()), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _ma = new THREE.Matrix4();
function seated(c, { hip = 0.555, z = 0.07, lean = 0.10, spread = 0.10, own = false } = {}) {
  const fig = buildAvatarFigure(c, "idle"), rig = fig.userData.rig, g = new THREE.Group(); g.add(fig);
  fig.children.forEach((o) => { if (o !== rig.group) o.visible = false; });       // its floor shadow
  fig.rotation.y = Math.PI; fig.position.set(0, hip - rig.dims.L.hipY, z);
  rig.pelvis.rotation.set(-lean * 0.9, 0, 0); rig.spine.rotation.set(-lean * 0.35, 0, 0); rig.chest.rotation.set(lean * 0.2, 0, 0); rig.neck.rotation.set(lean * 0.6, 0, 0);
  rig.legs.forEach((l) => { l.hip.rotation.set(-1.5 + lean * 0.9, 0, l.side * spread); l.knee.rotation.set(1.42, 0, 0); l.foot.rotation.set(0.10, 0, 0); });
  g.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.userData.noCollide = o.userData.noPick = true; } });
  // Two bones and a hinge: shoulder to a wrist target, elbow out and back.
  const { upperLen: A, foreLen: B } = rig.dims;
  const reach = (a, wrist, fingers, palm, pole) => {
    const [S, T, u, f, X, Z] = _v; g.updateWorldMatrix(true, false); const P = a.root.parent; P.updateWorldMatrix(true, false);
    a.root.getWorldPosition(S); T.copy(wrist).applyMatrix4(g.matrixWorld).sub(S); const d = Math.min(T.length(), (A + B) * 0.995); T.normalize();
    const cs = (A * A + d * d - B * B) / (2 * A * d), k = Math.max(-1, Math.min(1, cs)); X.copy(pole).transformDirection(g.matrixWorld); X.addScaledVector(T, -X.dot(T)).normalize();
    u.copy(T).multiplyScalar(k).addScaledVector(X, Math.sqrt(1 - k * k));                                       // the upper arm
    f.copy(T).multiplyScalar(d).addScaledVector(u, -A).normalize();                                             // the forearm
    Z.copy(f).addScaledVector(u, -f.dot(u)); if (Z.lengthSq() < 1e-8) Z.set(0, 0, 1); Z.normalize(); const Y = u.clone().negate(); X.crossVectors(Y, Z);
    _qa.setFromRotationMatrix(_ma.makeBasis(X, Y, Z)); a.root.quaternion.copy(_qb.setFromRotationMatrix(_ma.extractRotation(P.matrixWorld)).invert().multiply(_qa));
    a.elbow.rotation.set(-Math.acos(Math.max(-1, Math.min(1, f.dot(u)))), 0, 0); a.root.updateWorldMatrix(false, false); a.elbow.updateWorldMatrix(false, false);
    // the hand: fingers along −Y, palm toward −Z of its own frame
    Y.copy(fingers).transformDirection(g.matrixWorld).negate(); Z.copy(palm).transformDirection(g.matrixWorld).negate(); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z);
    _qa.setFromRotationMatrix(_ma.makeBasis(X, Y, Z)); _qb.setFromRotationMatrix(_ma.extractRotation(a.elbow.matrixWorld)).invert();
    a.wrist.quaternion.copy(_qb.multiply(_qa).multiply(_qa.copy(a.hand.quaternion).invert()));
  };
  const skull = [rig.head, rig.head.userData.neckPart, rig.hairCurtain && (rig.hairCurtain.mesh || rig.hairCurtain)].filter((o) => o && o.isObject3D);
  const out = { group: g, fig, rig, reach, headless(on) { skull.forEach((o) => { o.visible = !on; }); if (out.lens) out.lens.uniforms.uPrivNear.value = on ? 0.13 : 0; } };
  if (own) { out.lens = makePrivateRig(); applyPrivateRig(g, out.lens); out.lens.uniforms.uPrivSky.value = 1; out.lens.uniforms.uPrivTone.value = 0.72; out.headless(true); }
  return out;
}

// ---------- Outside ----------
// The airport, the city and the air are lit by their own small shader, not by
// the cabin's lamps: a sky, a few floodlights, the strobe on the wing, rain or
// cloud in between. All of it is worked out in the airport's own frame, so it
// is the map that moves and tilts round the aeroplane, and the masts really do
// light the wing as it rolls under them.
const AIR_GLSL = `
  uniform vec3 uSkyTop, uSkyHor, uSkyLow, uGlow, uGlowDir, uFog, uFlashCol, uTip, uEye; uniform float uFogD, uT, uIn, uFlash, uRush, uBase;
  #ifdef DAY
    uniform vec3 uSunDir, uSunCol; uniform float uSea;
  #endif
  float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float n21(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
  float fbm(vec2 p) { float a = 0.0, w = 0.5; for (int i = 0; i < OCT; i++) { a += w * n21(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; w *= 0.5; } return a; }
  vec3 skyFlat(vec3 d) { float up = clamp(d.y, 0.0, 1.0); return d.y < 0.0 ? mix(uSkyHor, uSkyLow, smoothstep(0.0, 0.10, -d.y)) : mix(uSkyHor, uSkyTop, pow(smoothstep(0.0, 0.8, up), 0.5)); }
  #ifdef DAY
  // White clouds on blue: high ones drifting over, a bank along the horizon,
  // and (uSea) a floor of them from above. The sun is somewhere up there.
  vec3 skyAt(vec3 d) {
    vec3 c = skyFlat(d), wh = uFog; float s = max(dot(d, uSunDir), 0.0);
    if (d.y > 0.0) { vec2 p = d.xz / (d.y + 0.16) * 1.25 + vec2(uT * 0.004, uT * 0.0015); float n = fbm(p + 4.0), k = smoothstep(0.50, 0.70, n) * smoothstep(0.02, 0.16, d.y); c = mix(c, wh * mix(1.02, 0.80, smoothstep(0.62, 0.85, n)), k * 0.92); }
    float az = atan(d.x, -d.z), top = 0.035 + 0.17 * pow(fbm(vec2(az * 2.6 + uT * 0.0006, 1.7)), 1.6) + 0.030 * (fbm(vec2(az * 13.0, d.y * 22.0)) - 0.3), b = (1.0 - uSea) * (1.0 - smoothstep(top - 0.014, top + 0.004, d.y)) * smoothstep(-0.02, 0.03, d.y);
    c = mix(c, mix(uSkyHor, wh * (0.84 + 0.30 * fbm(vec2(az * 11.0, d.y * 30.0))), smoothstep(0.0, 0.05, d.y)), b);
    if (uSea > 0.0 && d.y < 0.03) { vec2 p = d.xz / (max(-d.y, 0.0) + 0.05); p.y -= uT * 0.05; float n = fbm(p * 0.75), m = fbm(p * 0.75 + uSunDir.xz * 0.22); vec3 q = wh * (0.62 + 0.42 * n) + uSunCol * 0.16 * clamp((n - m) * 6.0, -1.0, 1.0); q = mix(q, vec3(0.07, 0.17, 0.30), smoothstep(0.44, 0.30, n) * 0.85 * smoothstep(0.03, 0.25, -d.y)); c = mix(c, mix(uSkyHor, q, smoothstep(0.0, 0.07, -d.y)), smoothstep(0.03, -0.005, d.y) * uSea); }
    return c + uSunCol * (pow(s, 1400.0) * 6.0 + pow(s, 60.0) * 0.16 + pow(s, 8.0) * 0.05);
  }
  #else
  vec3 skyAt(vec3 d) {
    vec3 c = skyFlat(d); float up = max(d.y, 0.0);
    if (d.y > 0.0) { vec2 p = d.xz / (d.y + 0.12); float n = fbm(p * 0.9 + vec2(uT * 0.006, uT * 0.002)), m = n21(p * 3.1 + 7.0); c *= 0.52 + 0.98 * n; c *= 0.93 + 0.14 * m; }
    float a = max(dot(normalize(vec3(d.x, 0.0001, d.z)), uGlowDir), 0.0);
    return c + uGlow * (0.18 + 0.82 * a * a * a) * exp(-abs(d.y) * 7.0) * (0.55 + 0.9 * n21(vec2(atan(d.x, d.z) * 9.0, d.y * 34.0)));
  }
  #endif
  // Inside the cloud: grey going by, and the strobe lighting all of it at once.
  vec3 murk(vec3 d) {
    float r = length(d.xy) + 0.001; vec2 p = vec2(abs(atan(d.y, d.x)) * 2.2 + d.y * 1.9, d.z / r * 1.3 - uT * uRush);
    float n = fbm(p) * 0.65 + fbm(p * vec2(2.3, 1.1) + 3.7) * 0.35;
    #ifdef DAY
      return uFog * (0.94 + 0.34 * n);
    #endif
    vec3 c = uFog * (0.55 + 0.95 * n); float t = max(dot(d, uTip), 0.0);
    return c + uFlashCol * uFlash * (0.16 + 0.35 * t * t + 1.5 * pow(t, 14.0)) * (0.45 + 1.1 * n);
  }
  vec3 airFade(vec3 col, vec3 p, float gain) { vec3 to = p - uEye; float r = length(to), f = max(1.0 - exp(-r * uFogD * gain), smoothstep(uBase, uBase + 45.0, p.y)); if (f < 0.004) return col; vec3 d = to / r;
    #ifdef DAY
      return mix(col, mix(mix(skyFlat(vec3(d.x, max(d.y, 0.02), d.z)), uFog * 0.95, smoothstep(uBase, uBase + 45.0, p.y)), murk(d), uIn), f);
    #endif
    return mix(col, mix(skyFlat(vec3(d.x, max(d.y, 0.02), d.z)) * 0.9 + uGlow * 0.10, murk(d), uIn), f); }
`;
const END_GLSL = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  { float q = h21(gl_FragCoord.xy + floor(uT * 12.0) * 17.0) + h21(gl_FragCoord.xy + 57.3) - 1.0; gl_FragColor.rgb += q * DITH; }`;
function makeAir(LOW, day = false) {
  const LAMPS = LOW ? 5 : 8;
  const V3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) }), C = (x = 0) => ({ value: new THREE.Color(x) });
  const U = {
    uSkyTop: C(), uSkyHor: C(), uSkyLow: C(), uGlow: C(), uGlowDir: V3(1), uFog: C(), uFogD: { value: 0 }, uSteady: { value: 0 }, uT: { value: 0 }, uIn: { value: 0 }, uFlash: { value: 0 }, uFlashCol: C(0xffffff), uTip: V3(-1), uTipAt: V3(), uEye: V3(), uRush: { value: 0.6 }, uBase: { value: 1e6 },
    uMap: { value: new THREE.Matrix4() }, uAmb: C(), uGnd: C(), uWet: { value: 0 }, uFlex: { value: 0 }, uPx: { value: 800 },
    uLampP: { value: Array.from({ length: LAMPS }, () => new THREE.Vector3(0, 30, 0)) }, uLampC: { value: Array.from({ length: LAMPS }, () => new THREE.Color(0)) }, uNear: { value: new THREE.Vector4() }, uNearCol: C(), uSunDir: V3(0, 1), uSunCol: C(), uSea: { value: 0 },
  };
  const defines = { LAMPS, OCT: LOW ? 3 : 4, DITH: day ? "0.003" : LOW ? "0.012" : "0.004", ...(day ? { DAY: 1 } : {}) };
  const own = [];
  const mat = (o) => { const m = new THREE.ShaderMaterial({ ...o, defines: { ...defines, ...(o.defines || {}) }, uniforms: { ...U, ...(o.uniforms || {}) }, toneMapped: true }); own.push(m); return m; };
  // Painted metal, brick and rubber out there. FLEX bends the wing.
  const solid = (map, o = {}) => mat({
    uniforms: { uTex: { value: map || null }, uGloss: { value: o.gloss ?? 0.35 }, uSelf: { value: o.self ?? 1 } }, defines: { ...(map ? { TEX: 1 } : {}), ...(o.flex ? { FLEX: 1 } : {}) }, side: o.side || THREE.FrontSide,
    vertexShader: `attribute vec3 color; uniform mat4 uMap; uniform float uFlex; varying vec3 vP, vN, vC; varying vec2 vUv;
      void main() { mat4 m = modelMatrix; vec3 q = position;
        #ifdef USE_INSTANCING
          m = m * instanceMatrix;
        #endif
        vec4 w = m * vec4(q, 1.0);
        #ifdef FLEX
          { float s = max(0.0, (-w.x - 1.9) / 15.2); w.y += uFlex * s * s; }
        #endif
        vP = (uMap * w).xyz; vN = mat3(uMap) * mat3(m) * normal; vC = color; vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${AIR_GLSL} uniform vec3 uAmb, uGnd, uLampP[LAMPS], uLampC[LAMPS], uNearCol, uTipAt; uniform vec4 uNear; uniform sampler2D uTex; uniform float uGloss, uSelf, uWet; varying vec3 vP, vN, vC; varying vec2 vUv;
      void main() {
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), alb = vC, V = normalize(uEye - vP); float self = 0.0;
        #ifdef TEX
          vec3 tx = texture2D(uTex, vUv).rgb; alb *= tx; self = smoothstep(0.16, 0.40, tx.r - tx.b);
        #endif
        if (vC.r > 1.5) self = 1.0;                                  // a lamp's own face
        vec3 L = mix(uGnd, uAmb, n.y * 0.5 + 0.5), R = reflect(-V, n), S = vec3(0.0);
        #ifdef DAY
          self = 0.0; alb = min(alb, vec3(0.92)); L += uSunCol * max(dot(n, uSunDir), 0.0); S += uSunCol * pow(max(dot(R, uSunDir), 0.0), 60.0) * 0.8;
        #endif
        for (int i = 0; i < LAMPS; i++) { vec3 d = uLampP[i] - vP; float r2 = dot(d, d); vec3 l = d / sqrt(r2); float a = 1.0 / (1.0 + r2 * 0.0011); L += uLampC[i] * max(dot(n, l), 0.0) * a; S += uLampC[i] * pow(max(dot(R, l), 0.0), 46.0) * a; }
        if (uNear.w > 0.0) { vec3 d = uNear.xyz - vP; float r2 = dot(d, d); L += uNearCol * uNear.w * max(dot(n, d / sqrt(r2)) * 0.8 + 0.2, 0.0) / (0.4 + r2); }
        { vec3 d = uTipAt - vP; float r2 = dot(d, d); L += uFlashCol * uFlash * max(dot(n, d / sqrt(r2)) * 0.6 + 0.4, 0.0) * 5.0 / (1.0 + r2 * 0.12); }
        float fr = 0.04 + 0.5 * pow(1.0 - max(dot(n, V), 0.0), 4.0);
        vec3 col = alb * L * (1.0 - 0.25 * uWet) + (S * 1.3 + skyFlat(R) * 0.8) * fr * uGloss * (1.0 + uWet) + alb * self * uSelf;
        gl_FragColor = vec4(airFade(col, vP, 1.0), 1.0); ${END_GLSL}
      }`,
  });
  // Every lamp that is only ever a light: one draw. aL = size in metres,
  // smallest size on screen, how it blinks, and when.
  const lights = () => mat({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 color; attribute vec4 aL; uniform mat4 uMap; uniform vec3 uEye; uniform float uPx, uT, uSteady, uFogD, uFlex, uBase; varying vec3 vC; varying float vH;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0); vec3 p = (uMap * w).xyz; float r = distance(p, uEye), k = 1.0, b = aL.z;
        if (uSteady > 0.5 && b > 0.5 && b < 3.5) k = b < 1.5 ? 0.5 : b < 2.5 ? 0.35 : 0.8;                                                                                // held still (live.js, steadyLight)
        else if (b > 0.5 && b < 1.5) { float q = fract(uT * 0.78 + aL.w); k = max(1.0 - abs(q - 0.05) * 30.0, 1.0 - abs(q - 0.16) * 30.0); k = max(k, 0.0) * 3.2; }        // strobe, twice
        else if (b < 2.5 && b > 1.5) { float q = fract(uT * 0.62 + aL.w); k = pow(max(0.0, sin(q * 6.2832)), 6.0) * 1.6 + 0.02; }                                       // beacon
        else if (b > 2.5 && b < 3.5) { k = 0.75 + 0.25 * sin(uT * (2.0 + aL.w * 5.0) + aL.w * 60.0); }                                                                    // far off, through moving air
        else if (b > 3.5) { k = 1.0; w.xyz += normalize(vec3(sin(aL.w * 6.2832), 0.0, cos(aL.w * 6.2832))) * (fract(uT * 0.025 + aL.w * 7.0) - 0.5) * 420.0; }           // a car
        gl_Position = projectionMatrix * viewMatrix * w;
        float haze = 1.0 + min(3.0, r * uFogD * 1.4), want = uPx * aL.x * 5.0 * haze / max(gl_Position.w, 0.1), px = clamp(want, aL.y, 190.0);
        gl_PointSize = px; float dim = want < px ? pow(want / px, 0.62) : 1.0; vC = color * k * dim * exp(-r * uFogD * 0.8) * (1.0 - smoothstep(uBase, uBase + 70.0, p.y)); vH = haze;
      }`,
    fragmentShader: `uniform float uT; varying vec3 vC; varying float vH; ${"float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }"}
      void main() { float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; float a = 1.0 - r, core = smoothstep(0.42 / vH, 0.10 / vH, r); gl_FragColor = vec4(vC * (core * 1.7 + a * a * a * 0.42), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), mat({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: `uniform mat4 uMap; varying vec3 vD; void main() { vD = mat3(uMap) * position; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }`,
    fragmentShader: `${AIR_GLSL} varying vec3 vD; void main() { vec3 d = normalize(vD); vec3 c = uIn < 0.99 ? skyAt(d) : vec3(0.0); if (uIn > 0.0) c = mix(c, murk(d), uIn); gl_FragColor = vec4(c, 1.0); ${END_GLSL} }`,
  }));
  dome.frustumCulled = false; dome.renderOrder = -100; dome.userData.noCollide = dome.userData.noPick = dome.userData.ssaoSkip = true;
  // Something's shadow on the ground, by day: its own mesh, laid flat along the
  // sun. One tone all over, so where it folds over itself it stays one shadow.
  const shadow = () => { const m = mat({ side: THREE.DoubleSide, depthWrite: false,
    vertexShader: `uniform mat4 uMap; uniform vec3 uSunDir; varying vec3 vP; varying float vH; void main() { mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = m * instanceMatrix;
        #endif
        vec4 w = m * vec4(position, 1.0); vec3 p = (uMap * w).xyz, q = vec3(p.x - uSunDir.x / uSunDir.y * p.y, 0.03, p.z - uSunDir.z / uSunDir.y * p.y); vH = p.y; w.xyz += transpose(mat3(uMap)) * (q - p); vP = q; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${AIR_GLSL} uniform vec3 uAmb; varying vec3 vP; varying float vH; void main() { if (vH > 60.0) discard; gl_FragColor = vec4(airFade(vec3(0.24, 0.25, 0.26) * uAmb, vP, 1.0), 1.0); ${END_GLSL} }` }); m.polygonOffset = true; m.polygonOffsetFactor = -6; m.polygonOffsetUnits = -6; return m; };
  return { U, day, mat, solid, shadow, lights, dome, LAMPS, dispose() { own.forEach((m) => m.dispose()); dome.geometry.dispose(); } };
}
// A cloud of lamps: list of [x, y, z, hex, gain, size, minPx, blink, phase].
function lampCloud(air, list) {
  const n = list.length, p = new Float32Array(n * 3), c = new Float32Array(n * 3), l = new Float32Array(n * 4);
  list.forEach(([x, y, z, hex, gain = 1, size = 0.4, px = 2, blink = 0, ph = 0], i) => { p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; _col.set(hex); c[i * 3] = _col.r * gain; c[i * 3 + 1] = _col.g * gain; c[i * 3 + 2] = _col.b * gain; l[i * 4] = size; l[i * 4 + 1] = px; l[i * 4 + 2] = blink; l[i * 4 + 3] = ph; });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.setAttribute("aL", new THREE.BufferAttribute(l, 4));
  const m = new THREE.Points(g, air.lightMat || (air.lightMat = air.lights())); m.frustumCulled = false; m.renderOrder = 3; m.userData.noCollide = m.userData.noPick = m.userData.ssaoSkip = true; return m;
}

// The skin of an airliner, unrolled: nose to tail along u, belly to belly over v.
const hullMap = (day) => onceEach(day ? "hull-day" : "hull", (low) => {
  const W = low ? 1024 : 2048, H = W / 8, g = pad(W, H), rnd = seeded(303), m = W / 37.6, dg = H / 360;
  g.fillStyle = day ? "#f5f6f7" : "#b9bab8"; g.fillRect(0, 0, W, H); const belly = (y0, y1) => { g.fillStyle = day ? "#cfd5da" : "#7f8486"; g.fillRect(0, y0, W, y1 - y0); }; belly(0, H * 0.20); belly(H * 0.80, H);
  for (let i = 0; i < 38; i++) { g.fillStyle = `rgba(40,42,44,${0.05 + rnd() * 0.10})`; g.fillRect(i * W / 38, 0, 1, H); } for (const v of [0.14, 0.22, 0.33, 0.5, 0.67, 0.78, 0.86]) { g.fillStyle = "rgba(40,42,44,.12)"; g.fillRect(0, v * H, W, 1); }
  for (let i = 0; i < (day ? 0 : 90); i++) { const x = rnd() * W, y = rnd() * H, l = (0.4 + rnd() * 3) * m; const q = g.createLinearGradient(x, 0, x + l, 0); q.addColorStop(0, `rgba(60,54,46,${rnd() * 0.22})`); q.addColorStop(1, "rgba(60,54,46,0)"); g.fillStyle = q; g.fillRect(x, y, l, (0.02 + rnd() * 0.06) * m + 1); }
  for (const s of [1, -1]) {
    const Y = (a) => (s > 0 ? a : 360 - a) * dg, rect = (c, x, a, w, da) => { g.fillStyle = c; g.fillRect(x * m, Y(a) - (s > 0 ? 0 : da * dg), w * m, da * dg); };
    rect(day ? "#1f5fae" : "#2c4a60", 4.6, 75, 33, 3.2); rect("#c08a3c", 4.6, 79.2, 33, 1.0);
    for (let i = 0; i < 46; i++) { if (i === 19 || i === 21) continue; const lit = rnd(); rect("#6d7072", 5.95 + i * 0.52 - 0.02, 87.6, 0.32, 13.0); rect(day ? "#2b3744" : lit < 0.82 ? `rgb(${222 + rnd() * 30 | 0},${150 + rnd() * 34 | 0},${66 + rnd() * 30 | 0})` : "#14171b", 5.95 + i * 0.52 + 0.03, 88.8, 0.22, 10.6); }
    for (const x of [4.35, 31.3]) { g.strokeStyle = "rgba(40,44,48,.8)"; g.lineWidth = Math.max(1, 0.05 * m); g.strokeRect(x * m, Math.min(Y(70), Y(126)), 0.86 * m, 56 * dg); rect(day ? "#2b3744" : "#d8a050", x + 0.33, 92, 0.2, 7); }
    // the flight deck's windows wrap the nose
    for (const [x, a, w, d] of [[1.55, 132, 0.62, 44], [2.25, 128, 0.52, 30], [2.85, 124, 0.42, 22]]) { rect("#33373a", x - 0.05, a - 2, w + 0.10, d + 4); rect("#0d1115", x, a, w, d); }
  }
  g.fillStyle = "#2f3336"; g.fillRect(0, 0, 0.9 * m, H * 0.0);
  return { map: g };
}).map;
// Half the wing seen from above: root on the left, leading edge at the top.
const wingMap = (day) => onceEach(day ? "wing-day" : "wing", (low) => {
  const W = low ? 1024 : 2048, H = W / 4, g = pad(W, H), rnd = seeded(77), u = W / 2048;
  g.fillStyle = day ? "#c6cbcf" : "#9b9fa0"; g.fillRect(0, 0, W, H); g.fillStyle = day ? "#e6e9eb" : "#c2c4c3"; g.fillRect(0, 0, W, H * 0.10);           // bare-metal leading edge
  mottle(g, W, 5, 0.35, "soft-light", rnd, 60, 200, [1, 1, 1], H); mottle(g, W, 40, 0.22, "soft-light", rnd, 60, 200, [1, 1, 1], H);
  const ln = (x0, y0, x1, y1, c = "rgba(34,38,42,.55)", w = 1.6) => { g.strokeStyle = c; g.lineWidth = Math.max(1, w * u); g.beginPath(); g.moveTo(x0 * W, y0 * H); g.lineTo(x1 * W, y1 * H); g.stroke(); };
  ln(0, 0.10, 1, 0.10, "rgba(24,28,32,.8)", 2.4); ln(0, 0.60, 0.93, 0.60, "rgba(24,28,32,.7)", 2.2); ln(0, 0.34, 1, 0.34);
  for (let i = 1; i < 15; i++) { ln(i / 15, 0.10, i / 15, 0.60, "rgba(34,38,42,.42)"); for (let k = 0; k < 60; k++) { g.fillStyle = "rgba(30,34,38,.35)"; g.fillRect(i / 15 * W + 5 * u, (0.11 + k / 60 * 0.48) * H, 2 * u, 2 * u); } }
  for (let i = 0; i < 260; i++) { g.fillStyle = "rgba(30,34,38,.30)"; g.fillRect(i / 260 * W, 0.115 * H, 2 * u, 2 * u); g.fillRect(i / 260 * W, 0.585 * H, 2 * u, 2 * u); }
  for (let i = 0; i < 6; i++) { const x = 0.06 + i * 0.105; g.fillStyle = day ? (i % 2 ? "#bcc2c6" : "#c1c7cb") : i % 2 ? "#8f9394" : "#979b9c"; g.fillRect(x * W, 0.615 * H, 0.10 * W, 0.17 * H); g.strokeStyle = "rgba(20,24,28,.8)"; g.lineWidth = Math.max(1, 2.4 * u); g.strokeRect(x * W, 0.615 * H, 0.10 * W, 0.17 * H); }     // spoilers
  for (let i = 0; i < 6; i++) { g.fillStyle = "#83888a"; g.beginPath(); g.ellipse((0.12 + i * 0.12) * W, 0.45 * H, 0.012 * W, 0.028 * H, 0, 0, 6.3); g.fill(); g.strokeStyle = "rgba(24,28,32,.6)"; g.lineWidth = Math.max(1, 1.4 * u); g.stroke(); }
  g.strokeStyle = "rgba(24,26,28,.85)"; g.lineWidth = Math.max(1, 3 * u); g.setLineDash([18 * u, 10 * u]); g.strokeRect(0.02 * W, 0.16 * H, 0.17 * W, 0.40 * H); g.setLineDash([]);
  g.fillStyle = "rgba(150,40,28,.9)"; g.font = `bold ${26 * u}px Arial`; for (const [x, y] of [[0.24, 0.68], [0.45, 0.68], [0.66, 0.68], [0.30, 0.24]]) g.fillText("NO STEP", x * W, y * H);
  for (let i = 0; i < (day ? 14 : 70); i++) { const x = rnd() * W, y = (0.1 + rnd() * 0.6) * H, l = (0.05 + rnd() * 0.3) * H, q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, `rgba(40,34,28,${0.10 + rnd() * 0.28})`); q.addColorStop(1, "rgba(40,34,28,0)"); g.fillStyle = q; g.fillRect(x, y, (2 + rnd() * 9) * u, l); }
  return { map: g };
}).map;

// The wing's plan, on the −x side, in the cabin's frame. s: 0 at the hull, 1 at the tip.
const ROOT_LE = -8.5, WING_Y = -0.30, KINK = 0.27;
const wing = {
  x: (s) => -(1.88 + 15.24 * s), le: (s) => ROOT_LE + 15.24 * s * 0.522, te: (s) => ROOT_LE + 7.9 + Math.max(0, s - KINK) * 15.24 * 0.155,
  y: (s) => WING_Y + 15.24 * s * 0.105, thick: (s) => 0.128 - 0.035 * s,
};
// Airfoil: height above and below the chord line at u (0 leading, 1 trailing).
const foil = (u, t) => t * 5 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u * u * u - 0.1036 * u * u * u * u), camber = (u) => 0.022 * (1 - Math.pow(2 * u - 0.9, 2));
function foilGeo(s0, s1, u0, u1, nS, nU, o = {}) {
  const pos = [], uv = [], col = [], ix = [], c = new THREE.Color(o.hex ?? 0xffffff), M = nU * 2 + 1, dz = o.dz || 0;
  for (let i = 0; i <= nS; i++) {
    const s = s0 + (s1 - s0) * i / nS, ch = wing.te(s) - wing.le(s), up = o.up ? o.up(s) : 0, xx = wing.x(s) + (o.xs ? o.xs(s) : 0), sh = o.shrink ? o.shrink(s) : 1;
    for (let j = 0; j < M; j++) {
      const top = j <= nU, k = top ? j / nU : (M - 1 - j) / nU, q = o.sharp ? k : k * k * (o.full ? 1 : 0.6) + k * (o.full ? 0 : 0.4), u = u0 + (u1 - u0) * (o.round ? 1 - Math.cos(q * 1.5708) : q), f = foil(u, wing.thick(s)) * (o.tuck && !top ? 0.25 : 1);
      pos.push(xx, wing.y(s) + ch * sh * (camber(u) + (top ? f : -f)) + up, wing.le(s) + ch * (u * sh + (1 - sh) * 0.3) + dz); uv.push(s, 1 - (top ? u : 0.35 + 0.2 * u)); const d = top ? 1 : 0.55; col.push(c.r * d, c.g * d, c.b * d);
      if (i < nS && j < M - 1) { const a = i * M + j, b = a + M; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uv), 2)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(col), 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const plainUV = (g, hex, u = 0.5, v = 0.5) => { const n = g.attributes.position.count, c = new Float32Array(n * 3), t = new Float32Array(n * 2), k = new THREE.Color(hex); for (let i = 0; i < n; i++) { c[i * 3] = k.r; c[i * 3 + 1] = k.g; c[i * 3 + 2] = k.b; t[i * 2] = u; t[i * 2 + 1] = v; } g.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.setAttribute("uv", new THREE.BufferAttribute(t, 2)); for (const a of Object.keys(g.attributes)) if (!/^(position|normal|uv|color)$/.test(a)) g.deleteAttribute(a); if (!g.index) { const ix = []; for (let i = 0; i < n; i++) ix.push(i); g.setIndex(ix); } return g; };
const lathe = (pts, n, hex, x, y, z) => plainUV(new THREE.LatheGeometry(pts.map(([zz, r]) => new THREE.Vector2(r, -zz)), n).rotateX(-Math.PI / 2).translate(x, y, z), hex);
const ENG = { x: -4.83, y: -1.22, z: ROOT_LE - 2.35, r: 1.06 };
const engineGeo = (n, sx = 1) => {
  const x = sx * -ENG.x * -1, k = [];
  k.push(lathe([[4.4, 0.62], [3.7, 0.86], [2.6, 1.02], [1.2, 1.07], [0.35, 1.04], [0.05, 0.98], [0, 0.93], [0.08, 0.88], [0.5, 0.84]], n, 0x8d9294, x, ENG.y, ENG.z), lathe([[0.06, 0.985], [0, 0.93], [0.08, 0.875]], n, 0xd6d8d8, x, ENG.y, ENG.z - 0.004));
  k.push(plainUV(new THREE.CircleGeometry(0.85, n).rotateY(Math.PI).translate(x, ENG.y, ENG.z + 0.5), 0x0c0d0f), lathe([[5.3, 0.05], [4.6, 0.36], [4.2, 0.46], [3.6, 0.5]], n, 0x2a2725, x, ENG.y, ENG.z));
  k.push(plainUV(new THREE.BoxGeometry(0.30, 0.55, 3.4).translate(x, ENG.y + 1.18, ENG.z + 3.4), 0x8f9394));
  return k;
};
/** The left wing as seat 14A has it: skin, moving flaps, engine, lights. */
function buildOwnWing(air, LOW) {
  const g = new THREE.Group(), mat = air.solid(wingMap(air.day), { flex: true, gloss: 0.8, side: THREE.DoubleSide }), add = (geo) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.userData.noCollide = m.userData.noPick = m.userData.ssaoSkip = true; g.add(m); return m; }, nS = LOW ? 22 : 40, nU = LOW ? 9 : 16;
  // The fixed wing stops at 78 % of the chord where the flaps are, runs to the edge elsewhere.
  const parts = [foilGeo(0, 0.735, 0, 0.785, nS, nU), foilGeo(0.735, 1, 0, 1, LOW ? 8 : 14, nU)];
  // the winglet: the tip turned up through a short curve
  const wl = (s) => Math.max(0, Math.min(1, (s - 1) / 0.14)); parts.push(foilGeo(1, 1.14, 0, 1, LOW ? 6 : 10, 7, { up: (s) => 2.3 * Math.pow(wl(s), 1.4) - 0.224 * wl(s), xs: (s) => 15.24 * (s - 1) * 0.62, shrink: (s) => 1 - 0.55 * wl(s) }));
  // canoes over the flap tracks
  for (const s of [0.17, 0.42, 0.62]) { const z = wing.te(s), y = wing.y(s) - 0.20; parts.push(plainUV(new THREE.SphereGeometry(1, LOW ? 8 : 14, LOW ? 6 : 10).scale(0.13, 0.17, 1.35 - s * 0.6).rotateX(-0.05).translate(wing.x(s), y, z - 0.45), 0xd0d2d2, 0.42, 0.45)); }
  parts.push(plainUV(new THREE.BoxGeometry(0.5, 0.75, 8.4).translate(-1.72, WING_Y - 0.16, ROOT_LE + 4.0), 0xb9bcbc, 0.42, 0.45));
  add(mergeGeometries(parts)); add(mergeGeometries(engineGeo(LOW ? 18 : 36, 1)));
  const flaps = [[0.012, KINK - 0.008], [KINK + 0.012, 0.50], [0.508, 0.725]].map(([a, b], i) => { const f = new THREE.Group(), m = add(foilGeo(a, b, 0.76, 1, LOW ? 6 : 10, LOW ? 5 : 8, { round: true, tuck: true, hex: 0xe2e4e4 })), mid = (a + b) / 2, py = wing.y(mid) + 0.02, pz = wing.le(mid) + 0.78 * (wing.te(mid) - wing.le(mid)); g.remove(m); m.position.set(0, -py, -pz); f.position.set(0, py, pz); f.add(m); f.userData = { py, pz, k: 1 - i * 0.12 }; g.add(f); return f; });
  // the flap tracks and jacks you only see once they are out
  add(mergeGeometries([0.06, 0.17, 0.25, 0.34, 0.42, 0.54, 0.62, 0.70].map((s) => plainUV(new THREE.BoxGeometry(0.05, 0.10, 0.75).translate(wing.x(s), wing.y(s) - 0.04, wing.te(s) - 0.75), 0x3a3d3e, 0.42, 0.45))));
  const tip = new THREE.Vector3(wing.x(1.0) - 0.1, wing.y(1.0) + 0.12, wing.le(1.0) + 0.25), lights = lampCloud(air, [[tip.x, tip.y, tip.z, 0xff2a18, 3.0, 0.10, 2.5], [tip.x - 0.05, tip.y, tip.z + 1.3, 0xffffff, 3.2, 0.26, 2.5, 1, 0]]); g.add(lights);
  return { group: g, tip, set(flap, flex) { for (const f of flaps) { const q = flap * f.userData.k; f.position.set(0, f.userData.py - 0.20 * q, f.userData.pz + 0.62 * q); f.rotation.x = 0.62 * q; } air.U.uFlex.value = flex; lights.position.y = flex; } };
}
/** A whole airliner, wheels at y = 0, nose toward −z. */
function airlinerGeo(LOW, day) {
  const HY = 3.05, n = LOW ? 16 : 30, st = [[-18.75, 0.03, -0.62], [-18.6, 0.28, -0.60], [-18.2, 0.60, -0.54], [-17.5, 0.96, -0.42], [-16.6, 1.30, -0.28], [-15.4, 1.62, -0.12], [-14.0, 1.82, -0.02], [-12.4, 1.88, 0], [-6, 1.88, 0], [2, 1.88, 0], [7.2, 1.88, 0], [9.6, 1.76, 0.12], [12.0, 1.46, 0.40], [14.4, 1.06, 0.74], [16.6, 0.66, 1.06], [18.2, 0.34, 1.26], [18.75, 0.12, 1.34]];
  const pos = [], uv = [], ix = [];
  st.forEach(([z, r, y], i) => { for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2; pos.push(-Math.sin(a) * r, HY + y - Math.cos(a) * r, z); uv.push((z + 18.8) / 37.6, 1 - k / n); if (i < st.length - 1 && k < n) { const q = i * (n + 1) + k; ix.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); } } });
  let hull = new THREE.BufferGeometry(); hull.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3)); hull.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uv), 2)); hull.setIndex(ix); hull.computeVertexNormals(); hull.setAttribute("color", new THREE.BufferAttribute(new Float32Array(pos.length).fill(1), 3));
  const parts = [hull], lift = HY - 0.95, OFF = 4.2;        // the wing is drawn round row 14 of a longer hull
  for (const s of [-1, 1]) {
    const w = [foilGeo(0, 1, 0, 1, LOW ? 6 : 12, LOW ? 5 : 8, { hex: day ? 0xe2e6e9 : 0xb4b7b7 }), foilGeo(1, 1.14, 0, 1, 4, 4, { hex: day ? 0x1f5fae : 0x2c4a60, up: (q) => 2.3 * Math.pow((q - 1) / 0.14, 1.4), xs: (q) => 15.24 * (q - 1) * 0.62, shrink: (q) => 1 - 0.55 * (q - 1) / 0.14 }), ...engineGeo(LOW ? 12 : 20, 1)];
    for (const g of w) { const t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, 0.5, 0.5); g.translate(0, lift, OFF); if (s > 0) { g.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1)); const x = g.index; for (let i = 0; i < x.count; i += 3) { const a = x.getX(i); x.setX(i, x.getX(i + 1)); x.setX(i + 1, a); } } parts.push(g); }
  }
  const slab = (pts, hex, th) => {                       // a swept surface: [x, y, z(le), chord] root and tip
    const [a, b] = pts, g = new THREE.BoxGeometry(1, 1, 1, 1, 1, LOW ? 2 : 4), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, c = a[3] + (b[3] - a[3]) * t, q = p.getZ(i) + 0.5, f = th * c * Math.sin(Math.PI * Math.min(1, q * 0.9 + 0.06)); const e = p.getX(i) * f, horiz = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]); p.setXYZ(i, a[0] + (b[0] - a[0]) * t + (horiz ? 0 : e), a[1] + (b[1] - a[1]) * t + (horiz ? -e : 0), a[2] + (b[2] - a[2]) * t + q * c); }
    g.computeVertexNormals(); return plainUV(g, hex);
  };
  parts.push(slab([[0, HY + 1.2, 11.6, 6.3], [0, HY + 9.1, 17.2, 2.3]], day ? 0x1f5fae : 0x274459, 0.10), slab([[0, HY + 1.6, 8.6, 5.0], [0, HY + 2.7, 12.6, 1.2]], day ? 0x1f5fae : 0x274459, 0.05));
  for (const s of [-1, 1]) { const g = slab([[s * 0.5, HY + 1.35, 14.4, 3.7], [s * 7.1, HY + 1.95, 18.2, 1.4]], day ? 0xe2e6e9 : 0xb4b7b7, 0.09); if (s < 0) { const x = g.index; for (let i = 0; i < x.count; i += 3) { const a = x.getX(i); x.setX(i, x.getX(i + 1)); x.setX(i + 1, a); } g.computeVertexNormals(); } parts.push(g); }
  parts.push(plainUV(new THREE.CircleGeometry(0.95, 20).rotateY(-1.5708).translate(-0.33, HY + 6.0, 16.6), 0xd09a48), plainUV(new THREE.CircleGeometry(0.95, 20).rotateY(1.5708).translate(0.33, HY + 6.0, 16.6), 0xd09a48));
  const gear = []; const wheel = (x, z, r) => gear.push(plainUV(new THREE.CylinderGeometry(r, r, 0.30, LOW ? 10 : 18).rotateZ(1.5708).translate(x, r, z), 0x101113), plainUV(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.32, 10).rotateZ(1.5708).translate(x, r, z), 0x6f7274));
  for (const [x, z, r] of [[0, -13.9, 0.36], [-2.86, 1.6, 0.56], [2.86, 1.6, 0.56]]) { for (const s of [-0.24, 0.24]) wheel(x + s * (r / 0.42), z, r); gear.push(plainUV(new THREE.CylinderGeometry(0.09, 0.09, 1.9, 8).translate(x, 1.25, z), 0x8b8f91), plainUV(new THREE.BoxGeometry(0.06, 1.1, 0.75).translate(x + (x ? Math.sign(x) * 0.42 : 0.35), 1.6, z), 0xa4a7a7)); }
  return { body: mergeGeometries(parts), gear: mergeGeometries(gear) };
}
const jetLights = (land = 0) => [[-17.3, 4.05, 3.2, 0xff2a18, 2.4, 0.16, 2], [17.3, 4.05, 3.2, 0x28ff6a, 2.0, 0.16, 2], [-17.3, 4.05, 4.4, 0xffffff, 3.4, 0.5, 2.4, 1, 0.1], [17.3, 4.05, 4.4, 0xffffff, 3.4, 0.5, 2.4, 1, 0.1], [0, 5.0, -1, 0xff3020, 2.6, 0.32, 2.2, 2, 0.2], [0, 1.1, 0.5, 0xff3020, 2.6, 0.32, 2.2, 2, 0.7], [0, 4.4, 18.9, 0xffffff, 1.6, 0.16, 1.8], ...(land ? [[-2.1, 2.2, -5, 0xfff0d2, 4.6 * land, 0.75, 3], [2.1, 2.2, -5, 0xfff0d2, 4.6 * land, 0.75, 3], [0, 1.0, -14.2, 0xfff0d2, 3.2 * land, 0.5, 2.5]] : [])];

// ---------- The airport ----------
// Its frame: the runway along z at x = 0 with take-offs toward −z; a taxiway at
// x = −95; the apron in front of the terminal, whose glass stands at x = −215.
const tarMap = (day) => onceEach(day ? "tar-day" : "tar", (low) => {
  const S = low ? 512 : 1024, u = S / 1024, g = pad(S), rnd = seeded(808);
  g.fillStyle = "#8d8d8a"; g.fillRect(0, 0, S, S); if (!day) { mottle(g, S, 5, 0.5, "soft-light", rnd, 30, 220); mottle(g, S, 24, 0.4, "soft-light", rnd, 30, 220); } mottle(g, S, 256, 0.35, "soft-light", rnd);
  for (let i = 0; i < (day ? 0 : 60); i++) { const x = rnd() * S, y = rnd() * S, r = (6 + rnd() * rnd() * 70) * u, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(18,17,16,${0.12 + rnd() * 0.4})`); q.addColorStop(1, "rgba(18,17,16,0)"); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
  if (!day) for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(16,16,16,${0.05 + rnd() * 0.16})`; g.lineWidth = (8 + rnd() * 20) * u; const x = rnd() * S; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (rnd() - 0.5) * 90 * u, S); g.stroke(); }
  for (const k of [0, 0.5]) { g.fillStyle = "rgba(14,14,14,.75)"; g.fillRect(k * S, 0, 3 * u + 1, S); g.fillRect(0, k * S, S, 3 * u + 1); }
  return { map: g };
}).map;
// A kilometre and a half of streets at night, from above.
const CITY_T = 1500;
const streets = (() => { let L = null; return () => {
  if (L) return L; const rnd = seeded(4242); L = { roads: [], lamps: [] };
  const road = (x0, y0, x1, y1, w) => { L.roads.push([x0, y0, x1, y1, w]); const d = Math.hypot(x1 - x0, y1 - y0) * CITY_T, n = Math.floor(d / (w > 1.5 ? 34 : 46)); for (let i = 0; i < n; i++) L.lamps.push([x0 + (x1 - x0) * (i + 0.5) / n, y0 + (y1 - y0) * (i + 0.5) / n, w]); };
  for (const k of [0.08, 0.41, 0.74]) { road(k, 0, k, 1, 2.2); } for (const k of [0.22, 0.63]) road(0, k, 1, k, 2.2);
  for (let i = 0; i < 64; i++) { const v = rnd() < 0.5, a = rnd(), b = rnd() * 0.8, l = 0.08 + rnd() * 0.3; if (v) road(a, b, a + (rnd() - 0.5) * 0.03, Math.min(1, b + l), 1); else road(b, a, Math.min(1, b + l), a + (rnd() - 0.5) * 0.03, 1); }
  return L; }; })();
const cityMap = (day) => onceEach(day ? "city-day" : "city", (low) => {
  const S = low ? 512 : 1024, u = S / 1024, g = pad(S), rnd = seeded(99), { roads, lamps } = streets();
  if (day) {   // gardens, trees, roofs, pale roads
    g.fillStyle = "#7f9668"; g.fillRect(0, 0, S, S); mottle(g, S, 24, 0.35, "soft-light", rnd, 60, 200);
    for (let i = 0; i < 26; i++) { g.fillStyle = ["#8fae6a", "#6f9358", "#a9b07c"][(rnd() * 3) | 0]; g.fillRect(rnd() * S, rnd() * S, (20 + rnd() * 70) * u, (20 + rnd() * 60) * u); }
    for (let i = 0; i < 2600; i++) { const x = rnd() * S, y = rnd() * S, w = (4 + rnd() * 9) * u, h = (4 + rnd() * 8) * u; g.fillStyle = "rgba(40,50,44,.45)"; g.fillRect(x + 1.6 * u, y + 1.6 * u, w, h); g.fillStyle = ["#c98468", "#b8705a", "#d9d4ca", "#bfc3c6", "#a8a29a", "#e6e2d8"][(rnd() * 6) | 0]; g.fillRect(x, y, w, h); }
    for (let i = 0; i < 2600; i++) { g.fillStyle = rnd() < 0.5 ? "#4f7446" : "#5d8450"; g.beginPath(); g.arc(rnd() * S, rnd() * S, (1.4 + rnd() * 2.6) * u, 0, 6.3); g.fill(); }
    g.lineCap = "round"; for (const [a, b, c, d, w] of roads) { g.strokeStyle = w > 1.5 ? "#c4c5c4" : "#b3b4b2"; g.lineWidth = (w > 1.5 ? 8 : 4) * u; g.beginPath(); g.moveTo(a * S, b * S); g.lineTo(c * S, d * S); g.stroke(); }
    return { map: g };
  }
  g.fillStyle = "#050506"; g.fillRect(0, 0, S, S); mottle(g, S, 9, 0.5, "screen", rnd, 0, 26, [1, 0.8, 0.6]);
  for (let i = 0; i < 900; i++) { const x = rnd() * S, y = rnd() * S, w = (2 + rnd() * 9) * u; g.fillStyle = `rgba(${34 + rnd() * 26 | 0},${28 + rnd() * 18 | 0},${24 + rnd() * 16 | 0},.7)`; g.fillRect(x, y, w, (2 + rnd() * 9) * u); }
  g.globalCompositeOperation = "lighter"; g.lineCap = "round";
  for (const [a, b, c, d, w] of roads) for (const [lw, al] of [[26, 0.05], [10, 0.10], [3.4, 0.30]]) { g.strokeStyle = w > 1.5 ? `rgba(255,150,64,${al})` : `rgba(214,150,92,${al * 0.7})`; g.lineWidth = lw * u * (w > 1.5 ? 1 : 0.6); g.beginPath(); g.moveTo(a * S, b * S); g.lineTo(c * S, d * S); g.stroke(); }
  for (const [x, y, w] of lamps) { const r = (w > 1.5 ? 7 : 5) * u, q = g.createRadialGradient(x * S, y * S, 0, x * S, y * S, r); q.addColorStop(0, "rgba(255,190,110,.95)"); q.addColorStop(0.3, "rgba(255,150,70,.40)"); q.addColorStop(1, "rgba(255,140,60,0)"); g.fillStyle = q; g.fillRect(x * S - r, y * S - r, 2 * r, 2 * r); }
  for (let i = 0; i < 5200; i++) { const v = rnd(), q = rnd() < 0.08 ? 3.4 : 1.9; g.fillStyle = v < 0.62 ? `rgba(255,186,104,${0.25 + rnd() * 0.65})` : v < 0.92 ? `rgba(224,230,255,${0.2 + rnd() * 0.6})` : `rgba(255,70,50,${rnd() * 0.6})`; g.fillRect(rnd() * S, rnd() * S, q * u, q * u); }
  g.globalCompositeOperation = "source-over"; return { map: g };
}).map;
const facadeMap = (day) => onceEach(day ? "facade-day" : "facade", (low) => {
  const W = low ? 512 : 1024, H = W / 4, g = pad(W, H), rnd = seeded(66);        // 40 m by 14 m of glass front
  if (day) {   // white frames, and the sky in the glass
    g.fillStyle = "#eceef0"; g.fillRect(0, 0, W, H); g.fillStyle = "#c9ced3"; g.fillRect(0, H * 0.70, W, H * 0.30);
    for (const y0 of [0.08, 0.36]) { const h = 0.255, q = g.createLinearGradient(0, y0 * H, 0, (y0 + h) * H); q.addColorStop(0, "#a9cbe4"); q.addColorStop(0.55, "#7fa3bd"); q.addColorStop(1, "#5d7c92"); g.fillStyle = q; g.fillRect(0, y0 * H, W, h * H); for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(235,244,250,${0.05 + rnd() * 0.16})`; g.fillRect(rnd() * W, y0 * H, (0.01 + rnd() * 0.05) * W, h * H); } for (let i = 0; i <= 20; i++) { g.fillStyle = "#f4f5f6"; g.fillRect(i * W / 20 - W * 0.0018, y0 * H, W * 0.0036, h * H); } }
    for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? "#8a939b" : "#4b79ad"; g.fillRect((i + 0.2) * W / 5, H * 0.76, W / 9, H * 0.24); } return { map: g };
  }
  g.fillStyle = "#3a3d3f"; g.fillRect(0, 0, W, H); g.fillStyle = "#25282a"; g.fillRect(0, H * 0.70, W, H * 0.30);
  const sy = [0.08, 0.36], sh = 0.255;
  for (const [f, y0] of sy.entries()) {
    const q = g.createLinearGradient(0, y0 * H, 0, (y0 + sh) * H); q.addColorStop(0, "rgb(238,196,132)"); q.addColorStop(0.16, "rgb(186,136,78)"); q.addColorStop(0.7, "rgb(120,82,46)"); q.addColorStop(1, "rgb(74,52,34)"); g.fillStyle = q; g.fillRect(0, y0 * H, W, sh * H);
    for (let i = 0; i < 26; i++) { const x = rnd() * W, w = (0.01 + rnd() * 0.05) * W; g.fillStyle = rnd() < 0.6 ? `rgba(28,20,14,${0.2 + rnd() * 0.5})` : `rgba(255,214,150,${rnd() * 0.35})`; g.fillRect(x, (y0 + sh * (0.15 + rnd() * 0.3)) * H, w, sh * H * 0.8); }
    for (let i = 0; i < 34; i++) { const x = rnd() * W; g.fillStyle = "rgba(255,238,196,.95)"; g.fillRect(x, (y0 + 0.015 + rnd() * 0.03) * H, W * 0.012, Math.max(1, H * 0.006)); }
    for (let i = 0; i < 16; i++) { const x = rnd() * W, h = H * 0.095; g.fillStyle = "rgba(16,13,12,.85)"; g.beginPath(); g.ellipse(x, (y0 + sh) * H - h, W * 0.0024, W * 0.0030, 0, 0, 6.3); g.fill(); g.fillRect(x - W * 0.0032, (y0 + sh) * H - h * 0.92, W * 0.0064, h); }
    for (let i = 0; i <= 20; i++) { g.fillStyle = "#17191b"; g.fillRect(i * W / 20 - W * 0.0016, y0 * H, W * 0.0032, sh * H); } g.fillStyle = "#1b1d1f"; g.fillRect(0, (y0 + sh * 0.68) * H, W, Math.max(1, H * 0.008)); if (f) g.fillStyle = "rgba(20,20,22,.4)"; if (f) g.fillRect(W * 0.3, y0 * H, W * 0.15, sh * H);
  }
  for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? "#15181a" : "#4d4a42"; g.fillRect((i + 0.2) * W / 5, H * 0.76, W / 9, H * 0.24); } return { map: g };
}).map;
const MASTS = [-245, -175, -105, -35, 35, 105, 175, 245].map((z) => [-208, 21, z]);
const STANDS = [-210, -140, -70, 0, 70, 140, 210];
/** The field itself. o: { wet, planes: [z of parked aircraft…], city } */
function buildAirport(air, LOW, o = {}) {
  const g = new THREE.Group(), U = air.U, day = air.day, sun = (hex) => (day && typeof hex === "number" ? dayPaint("metal", hex) : hex), RX = o.runX ?? 0, TX = o.taxiX ?? -95; U.uWet.value = o.wet ?? 0;
  const far = o.city ? 15000 : 5200, ground = new THREE.Mesh(new THREE.PlaneGeometry(far, far, 1, 1).rotateX(-1.5708), air.mat({
    uniforms: { uTar: { value: tarMap(day) }, uCity: { value: o.city ? cityMap(day) : null }, uCars: { value: 0 } }, defines: { RUNX: RX.toFixed(1), TAXIX: TX.toFixed(1), ...(o.city ? { CITY: 1 } : {}) },
    vertexShader: `uniform mat4 uMap; varying vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = (uMap * w).xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${AIR_GLSL} uniform vec3 uAmb, uLampP[LAMPS], uLampC[LAMPS]; uniform float uWet; uniform sampler2D uTar, uCity; varying vec3 vP;
      void main() {
        vec2 p = vP.xz; vec3 to = uEye - vP; float r = length(to); vec3 V = to / r;
        float big = n21(p * 0.021), n = n21(p * 0.13) * 0.6 + n21(p * 0.61) * 0.4, fw = max(0.6, r * 0.004);
        float inZ = 1.0 - smoothstep(1500.0, 1500.0 + fw, abs(p.y)), run = (1.0 - smoothstep(29.0, 29.0 + fw, abs(p.x - (RUNX)))) * inZ;
        float taxi = (1.0 - smoothstep(12.0, 12.0 + fw, abs(p.x - (TAXIX)))) * inZ, loop = (1.0 - smoothstep(26.0, 26.0 + fw, abs(abs(p.y) - 306.0))) * step(-160.0, p.x) * (1.0 - smoothstep(-84.0, -84.0 + fw, p.x));
        float apron = (1.0 - smoothstep(-122.0, -122.0 + fw, p.x)) * step(-330.0, p.x) * (1.0 - smoothstep(420.0, 420.0 + fw, abs(p.y))), link = 0.0;
        for (int i = 0; i < 3; i++) { float z = float(i) * 450.0 - 450.0; link = max(link, (1.0 - smoothstep(11.0, 11.0 + fw, abs(p.y - z - (p.x - (TAXIX)) * 0.45))) * step(p.x, RUNX) * step(TAXIX - 2.0, p.x)); }
        float paved = max(max(run, taxi), max(max(apron, loop), link));
        vec3 tar = texture2D(uTar, p / 15.0).rgb * mix(0.17, 0.36, max(apron, loop)) * (0.62 + 0.62 * big);
        vec3 alb = mix(vec3(0.020, 0.026, 0.014) * (0.5 + n), tar, paved);
        #ifdef DAY
          alb = mix(vec3(0.095, 0.135, 0.050) * (0.75 + 0.45 * n + 0.2 * big), texture2D(uTar, p / 15.0).rgb * mix(0.62, 1.05, max(apron, loop)) * (0.90 + 0.16 * big), paved);
        #endif
        float pool = uWet * paved * smoothstep(0.46, 0.62, n21(p * 0.17) * 0.6 + big * 0.4);
        vec3 L = uAmb, S = vec3(0.0);
        #ifdef DAY
          L += uSunCol * uSunDir.y;
        #endif
        float rough = 0.055 * (1.0 - 0.85 * pool);
        vec3 nn = normalize(vec3((n21(p * 2.7) - 0.5) * rough, 1.0, (n21(p * 3.3 + 9.0) - 0.5) * rough)), R = reflect(-V, nn); vec2 rh = normalize(R.xz);
        for (int i = 0; i < LAMPS; i++) { vec3 d = uLampP[i] - vP; float r2 = dot(d, d), q = sqrt(r2); L += uLampC[i] * (d.y / q) / (1.0 + r2 * 0.0011); vec2 lh = normalize(d.xz); float az = 1.0 - dot(rh, lh), el = R.y - d.y / q; S += uLampC[i] * exp(-az * 1500.0) * exp(-el * el * 26.0); }
        vec3 col = alb * L * (1.0 - 0.35 * uWet);
        float fr = 0.03 + 0.97 * pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0), shine = uWet * paved * (0.35 + 0.65 * pool);
        col = mix(col, skyFlat(vec3(R.x, abs(R.y), R.z)) + uGlow * 0.12, min(1.0, fr * shine * 1.15)) + S * shine * (0.10 + fr) * 0.55;
        // the terminal's windows, laid down on the wet
        { float d = p.x + 215.0; if (d > 0.0 && d < 90.0) col += vec3(1.0, 0.62, 0.30) * shine * 0.09 * exp(-d * 0.06) * (1.0 - smoothstep(240.0, 262.0, abs(p.y))) * smoothstep(0.25, 0.7, n21(vec2(p.y * 0.42, p.x * 0.05))); }
        #ifdef CITY
          float away = smoothstep(330.0, 700.0, max(max(-p.x - 40.0, p.x - 100.0), abs(p.y) - 1500.0)), dens = smoothstep(0.24, 0.52, n21(p * 0.00052 + 3.0) * 0.7 + n21(p * 0.0021) * 0.3);
          vec2 q = p / ${CITY_T}.0;
          vec3 c = texture2D(uCity, q).rgb; float river = smoothstep(0.012, 0.030, abs(n21(p * 0.00021 + 11.0) - 0.5));
          #ifdef DAY
            vec3 land = mix(mix(vec3(0.13, 0.20, 0.07), vec3(0.26, 0.24, 0.11), step(0.55, h21(floor(p / vec2(310.0, 230.0))))) * (0.75 + 0.4 * n21(p * 0.004)), c, 0.25 + 0.75 * dens);
            col = mix(col, mix(vec3(0.05, 0.13, 0.17), land, river) * L, away); away = 0.0;
          #endif
          col = mix(col, vec3(0.006, 0.006, 0.007) + c * (0.35 + c) * 2.6 * (0.10 + 0.90 * dens) * river, away);
        #endif
        gl_FragColor = vec4(airFade(col, vP, 1.0), 1.0); ${END_GLSL}
      }`,
  }));
  ground.frustumCulled = false; ground.renderOrder = -50; ground.userData.noCollide = ground.userData.noPick = ground.userData.ssaoSkip = true; g.add(ground);
  const own = [ground.material.uniforms.uTar.value, ground.material.uniforms.uCity.value];
  // Paint on it: centre lines, lead-ins, the runway's dashes.
  const K = makeKit(true, {}, 17), { box } = K, paint = [], quad = (x, z, w, d, hex, ry = 0) => paint.push(plainUV(new THREE.PlaneGeometry(w, d).rotateX(-1.5708).rotateY(ry).translate(x, 0.02, z), day ? { 0x9a7a1c: 0xf0b91e, 0x8f2b1e: 0xd8452e }[hex] || 0xf2f3f3 : hex));
  for (let z = -1440; z < 1460; z += 60) quad(RX, z, 0.9, 30, 0x9b9b94); for (const s of [-1, 1]) quad(RX + s * 22, 0, 0.9, 2960, 0x8d8d86); quad(TX, 0, 0.35, 2960, 0x9a7a1c); quad(-140, 0, 0.35, 620, 0x9a7a1c); quad(-122, 0, 0.35, 840, 0x8d8d86);
  for (const z of STANDS) { quad(-173, z, 66, 0.35, 0x9a7a1c); quad(-198, z, 0.3, 26, 0x8f2b1e); } for (const s of [-1, 1]) quad(-100, s * 306, 100, 0.35, 0x9a7a1c);
  const pm = air.solid(null, { gloss: 0.6, side: THREE.DoubleSide }); pm.polygonOffset = true; pm.polygonOffsetFactor = -4; pm.polygonOffsetUnits = -4; pm.depthWrite = false;
  const add = (geo, m, order = 0) => { const q = new THREE.Mesh(geo, m); q.renderOrder = order; q.frustumCulled = false; q.userData.noCollide = q.userData.noPick = q.userData.ssaoSkip = true; g.add(q); return q; };
  add(mergeGeometries(paint), pm, -49); paint.forEach((q) => q.dispose());
  // Things standing about on the apron.
  const things = [], th = (geo, hex, x, y, z, ry = 0) => { geo.rotateY(ry); things.push(plainUV(geo.translate(x, y, z), sun(hex))); }, wheel = (x, z, r = 0.38) => th(new THREE.CylinderGeometry(r, r, 0.3, 10).rotateX(1.5708), 0x111214, x, r, z);
  for (const [x, , z] of MASTS) { th(new THREE.CylinderGeometry(0.14, 0.30, 21, 8), 0x5f6467, x, 10.5, z); th(box(0.5, 0.35, 3.4), 0x34383a, x + 0.3, 21, z); for (const k of [-1.2, -0.4, 0.4, 1.2]) th(box(0.12, 0.26, 0.62), new THREE.Color(9, 7.4, 5.2), x + 0.60, 21, z + k); }
  const van = (x, z, ry, body, cab) => { const c = Math.cos(ry), s = Math.sin(ry), P = (a, b) => [x + a * c + b * s, z - a * s + b * c]; for (const [w, h, d, a, y, hex] of [[5.2, 1.5, 2.1, -0.4, 1.35, body], [1.5, 1.9, 2.0, 2.7, 1.35, cab], [0.08, 0.62, 1.7, 3.46, 1.75, 0x0f1316]]) { const [px, pz] = P(a, 0); th(box(w, h, d), hex, px, y, pz, ry); } for (const a of [-2.0, 2.4]) for (const b of [-0.95, 0.95]) { const [px, pz] = P(a, b); wheel(px, pz, 0.42); } };
  const dolly = (x, z, ry, n) => { const c = Math.cos(ry), s = Math.sin(ry); for (let i = 0; i < n; i++) { const px = x + i * 3.6 * c, pz = z - i * 3.6 * s; th(box(3.0, 0.14, 1.6), 0x5b5d5c, px, 0.55, pz, ry); th(box(2.6, 1.25 - (i % 2) * 0.5, 1.4), [0x5d6468, 0x4a4f45, 0x6d6254][i % 3], px, 1.2 - (i % 2) * 0.25, pz, ry); th(box(3.0, 0.08, 1.6), 0x74787a, px, 2.05, pz, ry); for (const a of [-1.4, 1.4]) for (const b of [-0.75, 0.75]) th(box(0.06, 1.5, 0.06), 0x74787a, px + a * c + b * s, 1.3, pz - a * s + b * c, ry); wheel(px - c, pz + 0.7, 0.25); wheel(px + c, pz - 0.7, 0.25); } th(box(2.4, 0.9, 1.5), 0xa07a22, x - 3.4 * c, 0.85, z + 3.4 * s, ry); th(box(0.9, 0.8, 1.4), 0x1b1f22, x - 3.0 * c, 1.7, z + 3.0 * s, ry); };
  for (const [i, z] of STANDS.entries()) { if (i % 2) { van(-196, z + 17, 0.3, 0x9da0a0, 0xa8aaa8); dolly(-186, z + 12.5, 1.5, 3); } else { van(-178, z - 19, 1.75, day ? 0xe8842c : 0x8a4a22, 0xa8aaa8); dolly(-200, z - 13, 0.2, 2); } for (const [a, b] of [[-168, -19], [-168, 19], [-205, -6], [-205, 6]]) { th(new THREE.ConeGeometry(0.22, 0.72, 8), 0xb8461c, a, 0.40, z + b); th(box(0.5, 0.05, 0.5), 0x1d1d1d, a, 0.03, z + b); } }
  if (o.terminal !== false) for (const z of STANDS) {       // the bridges, folded back or reaching for a door
    const out = (o.planes || []).includes(z); const L = out ? 17 : 10; th(box(L, 2.7, 2.6), 0x7b7f80, -215 + L / 2, 5.6, z - 9.5, out ? -0.16 : 0.0); th(box(3.0, 3.1, 3.4), 0x5b5f61, -215 + L + 1.0, 5.6, z - 9.5 + (out ? 1.4 : 0), out ? -0.16 : 0); th(new THREE.CylinderGeometry(0.35, 0.35, 4.6, 10), 0x5b5f61, -215 + L - 2, 2.3, z - 9.2); th(box(0.05, 0.9, L * 0.8), 0x5b5f61, -215 + L / 2, 5.6, z - 8.15);
  }
  const fall = day ? air.shadow() : null, thing = mergeGeometries(things); if (fall) add(thing, fall, -48);
  add(thing, pm.clone ? (() => { const m = air.solid(null, { gloss: 0.7, side: THREE.DoubleSide }); return m; })() : pm);
  // The terminal, a hangar, sheds, and a far line of trees.
  if (o.terminal !== false) {
    const F = facadeMap(day), fm = air.solid(F, { self: 1.5, gloss: 0.9 }), fg = new THREE.PlaneGeometry(520, 14, 1, 1).rotateY(1.5708).translate(-215.2, 7, 0); own.push(F); F.repeat.set(1, 1);
    const u = fg.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * 13); fg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(12).fill(1), 3)); add(fg, fm);
    const blocks = [plainUV(box(26, 1.2, 524).translate(-226, 14.6, 0), 0x3a3d3f), plainUV(box(10, 8, 90).translate(-232, 19, -40), 0x3f4244), plainUV(box(9, 34, 9).translate(-262, 17, 90), 0x4d5052), plainUV(new THREE.CylinderGeometry(7.5, 5.2, 5.5, 14).translate(-262, 36, 90), 0x1c2226), plainUV(box(70, 20, 60).translate(-250, 10, 372), 0x4a4d4f), plainUV(box(60, 9, 46).translate(-250, 4.5, -350), 0x54504a)];
    if (day) blocks.forEach((b) => { const c = b.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, 0.62, 0.65, 0.68); });
    add(mergeGeometries(blocks), air.solid(null, { gloss: 0.3 }));
  }
  if (!o.city) { const pos = [], rnd = seeded(12), hill = []; for (let i = 0; i <= 120; i++) { const z = -2600 + i * 5200 / 120, h = 9 + 13 * rnd() + 26 * Math.max(0, Math.sin(i * 0.11 + 1)) * (0.6 + 0.4 * Math.sin(i * 0.43)); hill.push([z, h]); } for (let i = 0; i < 120; i++) { const [a, h] = hill[i], [b, k] = hill[i + 1]; pos.push(760, -2, a, 760, h, a, 760, -2, b, 760, h, a, 760, k, b, 760, -2, b); } const t = new THREE.BufferGeometry(); t.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3)); t.computeVertexNormals(); t.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); add(plainUV(t, day ? 0x5d7d52 : 0x0d0f0e), air.solid(null, { gloss: 0, side: THREE.DoubleSide })); }
  // Lamps: runway, taxiway, masts, stands, the road and the town.
  const L = [], rnd = seeded(31);
  for (let z = -1500; z <= 1500; z += 60) for (const s of [-1, 1]) L.push([RX + s * 24, 0.4, z, z < -900 ? 0xffc060 : 0xfff0d8, 2.0, 0.22, 2.2]); for (let z = -1500; z <= 1500; z += 30) L.push([RX, 0.1, z, z < -1200 ? 0xff3a28 : 0xfff4e2, 1.3, 0.12, 1.7]);
  for (let z = -1500; z <= 1500; z += 50) for (const s of [-1, 1]) L.push([TX + s * 13.5, 0.35, z, 0x2c5cff, 1.9, 0.18, 2.1]); for (let z = -1500; z <= 1500; z += 25) L.push([TX, 0.08, z, 0x36e07a, 0.8, 0.08, 1.5]);
  for (let z = -390; z <= 390; z += 30) L.push([-123.5, 0.35, z, 0x2c5cff, 1.7, 0.16, 2]); for (const s of [-1, 1]) for (let i = 0; i < 12; i++) L.push([RX, 0.4, s * (1530 + i * 30), s > 0 ? 0xfff4e2 : 0xff3a28, 2, 0.3, 2.4, 0]);
  for (const [x, y, z] of MASTS) for (const k of [-1.0, 0, 1.0]) L.push([x + 0.8, y, z + k, 0xffd9a0, 3.4, 0.9, 3]);
  for (const z of STANDS) { L.push([-213, 9.5, z - 9, 0xffca86, 1.6, 0.4, 2], [-196 + 3, 2.6, z + 17, 0xff9a20, 2.6, 0.3, 2.2, 2, rnd()], [-190, 1.4, z + 10, 0xff9a20, 1.6, 0.2, 2, 2, rnd()]); }
  L.push([-262, 40, 90, 0xff3020, 2.6, 0.5, 2.4, 2, 0.4]);
  // By day only the tower's beacon is worth lighting.
  if (day) L.splice(0, L.length - 1);
  else if (!o.city) { for (let i = 0; i < (LOW ? 220 : 420); i++) { const z = (rnd() - 0.5) * 4400, q = rnd(); L.push([780 + rnd() * 900, 4 + rnd() * rnd() * 60, z, q < 0.6 ? 0xffae5c : q < 0.92 ? 0xfff0d0 : 0xff4a30, 0.8 + rnd() * 1.2, 0.3 + rnd() * 0.4, 1.3, 3, rnd()]); } }
  else {
    const { lamps } = streets(), h = (x, z) => { const s = Math.sin(x * 12.99 + z * 78.23) * 43758.5; return s - Math.floor(s); }, near = LOW ? 3400 : 5200;
    // (The shader's own noise, so no lamp stands in the river or the dark hills.)
    const fr = (v) => v - Math.floor(v), hh = (x, y) => { let a = fr(x * 0.1031), b = fr(y * 0.1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); }, mix = (a, b, t) => a + (b - a) * t;
    const nn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g2 = y - j; f = f * f * (3 - 2 * f); g2 = g2 * g2 * (3 - 2 * g2); return mix(mix(hh(i, j), hh(i + 1, j), f), mix(hh(i, j + 1), hh(i + 1, j + 1), f), g2); };
    const dark = (x, z) => nn(x * 0.00052 + 3, z * 0.00052 + 3) * 0.7 + nn(x * 0.0021, z * 0.0021) * 0.3 < 0.31 + 0.12 * h(z, x) || Math.abs(nn(x * 0.00021 + 11, z * 0.00021 + 11) - 0.5) < 0.026;
    for (let i = -5; i < 5; i++) for (let j = -5; j < 5; j++) for (const [a, b, w] of lamps) { const x = (i + a) * CITY_T, z = (j + b) * CITY_T; if (dark(x, z) || Math.hypot(x + 2600, z + 2600) > near || (x > -760 && x < 500 && Math.abs(z) < 2100) || (w < 1.5 && h(x, z) < (LOW ? 0.55 : 0.30))) continue; L.push([x, 7, z, w > 1.5 ? 0xffa04c : h(z, x) < 0.35 ? 0xffe8c8 : 0xffb068, w > 1.5 ? 1.5 : 1.0, 0.75, 1.25, 3, h(x, z)]); }
    for (let i = 0; i < (LOW ? 260 : 620); i++) { const a = rnd() < 0.5, x = (Math.floor(rnd() * 8) - 6 + [0.08, 0.41, 0.74][(rnd() * 3) | 0]) * CITY_T, z = -rnd() * 7000; if (x > -700) continue; L.push([x + (a ? 5 : -5), 1, z, a ? 0xff4030 : 0xfff2d8, 1.6, 0.6, 1.4, 4, a ? 0.001 + Math.floor(rnd() * 400) / 400 * 0.0 + rnd() * 0.02 : 0.5 + rnd() * 0.02]); }
  }
  const lights = lampCloud(air, L); g.add(lights);
  // Parked aircraft, all one shape.
  const hull = hullMap(day); own.push(hull); const pmat = air.solid(hull, { self: 1.5, gloss: 1.0, side: THREE.DoubleSide }), P = airlinerGeo(LOW, day), list = o.planes || [];
  if (list.length) { const ry = new THREE.Matrix4(); for (const geo of [P.body, P.gear]) { const im = new THREE.InstancedMesh(geo, pmat, list.length); list.forEach((z, i) => im.setMatrixAt(i, ry.makeRotationY(1.5708).setPosition(-187, 0, z))); im.frustumCulled = false; im.userData.noCollide = im.userData.noPick = im.userData.ssaoSkip = true; g.add(im); if (fall && geo === P.body) { const sh = new THREE.InstancedMesh(geo, fall, list.length); sh.instanceMatrix = im.instanceMatrix; sh.frustumCulled = false; sh.renderOrder = -48; sh.userData.noCollide = sh.userData.noPick = sh.userData.ssaoSkip = true; g.add(sh); } }
    const pl = []; for (const z of list) for (const [x, y, q, ...r] of jetLights(0)) pl.push([-187 + q, y, z - x, ...r]); g.add(lampCloud(air, pl)); }
  // One that moves.
  const mover = new THREE.Group(); mover.userData.gear = null;
  if (o.mover) { for (const [k, geo] of [["body", P.body], ["gear", P.gear]]) { const m = new THREE.Mesh(geo, pmat); m.frustumCulled = false; m.userData.noCollide = m.userData.noPick = m.userData.ssaoSkip = true; mover.add(m); mover.userData[k] = m; if (fall && k === "body") { const sh = new THREE.Mesh(geo, fall); sh.frustumCulled = false; sh.renderOrder = -48; sh.userData.noCollide = sh.userData.noPick = sh.userData.ssaoSkip = true; mover.add(sh); } } const ml = lampCloud(air, jetLights(1)); mover.add(ml); mover.userData.lights = ml; mover.visible = false; g.add(mover); } mover.userData.x = RX;
  // Floodlights for the shader: the nearest masts, plus one that travels.
  const lampHex = new THREE.Color(0xffc98a), setLamps = (x, z, gain = 1) => { const near = MASTS.map((m) => [Math.hypot(m[0] - x, m[2] - z), m]).sort((a, b) => a[0] - b[0]); for (let i = 0; i < air.LAMPS; i++) { const m = near[i][1]; U.uLampP.value[i].set(m[0] + 1.5, m[1], m[2]); U.uLampC.value[i].copy(lampHex).multiplyScalar(day ? 0 : gain); } };
  setLamps(-150, 0, o.flood ?? 1);
  return { group: g, mover, lights, setLamps, ground, dispose() { own.forEach((t) => t && t.dispose()); } };
}

// ---------- Rain on a window ----------
// Beads that sit, and some that let go and run. Each is a small lens: the
// ground on top, the sky underneath, a lamp caught in the odd one. uv is in
// metres; `uWind` lays the runs over as the air takes them.
function rainPane(air, LOW, { film = 0.05, big = 1, beads = 1 } = {}) {
  const uniforms = { uWind: { value: 0 }, uBeads: { value: beads }, uFilm: { value: film }, uBig: { value: big }, uLit: { value: new THREE.Color(0xffc080) }, uRun: { value: 1 }, uSmear: { value: 0 } };
  const m = air.mat({ uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `uniform mat4 uMap; varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = (uMap * w).xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${AIR_GLSL} uniform float uWind, uBeads, uFilm, uBig, uRun, uSmear; uniform vec3 uLit; varying vec2 vUv; varying vec3 vP;
      vec4 bead(vec2 p, float cell, float keep, float sz) {             // offset in the drop, how much of one, its luck
        p.y += h21(vec2(floor(p.x / cell), cell * 900.0)) * cell; vec2 i = floor(p / cell), f = p / cell - i - 0.5; float a = h21(i), b = h21(i + 17.0), c = h21(i + 43.0); if (a > keep) return vec4(0.0);
        float r = sz * (0.30 + 0.70 * c); vec2 o = f - (vec2(b, c) - 0.5) * (1.0 - 2.0 * r) * 0.9; o.x += 0.05 * sin(f.y * 9.0 + a * 40.0); o.y *= 0.80 + 0.2 * b; float d = length(o) / r; return vec4(o / r, 1.0 - smoothstep(0.82, 1.0, d), b);
      }
      void main() {
        #ifdef DAY
          gl_FragColor = vec4(skyFlat(normalize(vP - uEye)), 0.02); return;                                           // dry, and clean
        #endif
        vec2 p = vUv / uBig; float px = fwidth(vUv.x) + fwidth(vUv.y); px /= uBig; vec4 D = vec4(0.0); float al = 0.0, tr = 0.0;
        float s = sin(uWind), c = cos(uWind); vec2 q = mat2(c, -s, s, c) * p;
        // the ones that run: a column each, stopping and starting on the way down
        for (int k = 0; k < ${LOW ? 1 : 2}; k++) {
          float fk = float(k), W = 0.062 - 0.022 * fk, H = 0.46 - 0.12 * fk, col = floor(q.x / W), r0 = h21(vec2(col, 3.0 + fk * 7.0)), sp = (0.028 + 0.05 * r0) * uRun; float y = q.y + uT * sp + r0 * 7.0 + 0.030 * sin(uT * (0.5 + r0) + r0 * 30.0) * step(0.2, r0);
          vec2 id = vec2(col, floor(y / H)); float r1 = h21(id + 9.0), live = step(r1, 0.62); vec2 f = vec2(q.x / W - col - 0.5, fract(y / H));
          float wob = (h21(id) - 0.5) * 0.5 + 0.10 * sin(q.y * 38.0 + r1 * 20.0) + 0.05 * sin(q.y * 91.0 + r0 * 9.0), dx = (f.x - wob) * W, dy = (f.y - 0.12) * H, rad = 0.0042 + 0.0030 * r1; vec2 o = vec2(dx, dy * (dy > 0.0 ? 0.55 : 0.95)) / rad; float d = length(o), on = live * (1.0 - smoothstep(0.85, 1.05, d));
          float tail = live * smoothstep(0.0, 0.03, dy) * (1.0 - smoothstep(0.15 * H, 0.86 * H, dy)) * (1.0 - smoothstep(0.0014, 0.0030 + px * 0.6, abs(dx) * (1.0 + dy * 2.0)));
          if (on > D.z) D = vec4(o, on, r1); tr = max(tr, tail);
        }
        float k1 = 1.0 - smoothstep(0.004, 0.011, px), k2 = 1.0 - smoothstep(0.0018, 0.0046, px);
        if (k1 > 0.0) { vec4 b = bead(p, 0.021, 0.42 * uBeads, 0.30); b.z *= k1; if (b.z > D.z) D = b; }
        ${LOW ? "" : "if (k2 > 0.0) { vec4 b = bead(p + 3.3, 0.0088, 0.50 * uBeads, 0.32); b.z *= k2; if (b.z > D.z) D = b; }"}
        vec3 V = normalize(vP - uEye), hor = skyFlat(vec3(V.x, 0.03, V.z)) + uGlow * 0.30, up = skyFlat(vec3(V.x, 0.7, V.z)), lo = uSkyLow * 0.8;
        float t = D.y * 0.5 + 0.5; vec3 lens = mix(hor * 1.5 + up * 0.4, lo, smoothstep(0.30, 0.85, t)); lens = mix(lens, murk(V) * 1.2, uIn * 0.8);
        lens += uLit * (step(0.72, D.w) * 1.5 + 0.12) * exp(-dot(D.xy - vec2(0.25, -0.42), D.xy - vec2(0.25, -0.42)) * 9.0); lens += up * 0.9 * exp(-dot(D.xy - vec2(-0.32, 0.45), D.xy - vec2(-0.32, 0.45)) * 26.0); lens *= 1.0 - 0.45 * smoothstep(0.72, 1.0, length(D.xy));
        float smear = uSmear * smoothstep(0.55, 0.9, n21(vUv * vec2(9.0, 34.0) + 4.0)) * 0.10;
        vec3 col = mix(hor * 0.9, lens, D.z); al = max(D.z * 0.86, max(tr * 0.24, uFilm * (0.6 + 0.8 * n21(vUv * 1.7)) * (1.0 - tr) + smear));
        gl_FragColor = vec4(col, al); ${END_GLSL}
      }` });
  return { m, u: uniforms };
}

// What shiny things reflect: a dim room with a few lit strips, no studio.
function dimEnvironment(r, paint) {
  if (!r) return null;
  const W = 64, H = 32, px = new Uint16Array(W * H * 4), c = [0, 0, 0], f = THREE.DataUtils.toHalfFloat;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const th = (y + 0.5) / H * Math.PI, ph = ((x + 0.5) / W - 0.5) * Math.PI * 2, i = (y * W + x) * 4; paint(c, Math.sin(th) * Math.cos(ph), -Math.cos(th), Math.sin(th) * Math.sin(ph)); px[i] = f(c[0]); px[i + 1] = f(c[1]); px[i + 2] = f(c[2]); px[i + 3] = f(1); }
  const src = new THREE.DataTexture(px, W, H, THREE.RGBAFormat, THREE.HalfFloatType); src.mapping = THREE.EquirectangularReflectionMapping; src.minFilter = src.magFilter = THREE.LinearFilter; src.needsUpdate = true;
  try { const gen = new THREE.PMREMGenerator(r), out = gen.fromEquirectangular(src); gen.dispose(); out.src = src; return out; } catch { return null; }
}

// Everything painted here, a sheet at a time, for whoever wants it done before
// the first visit rather than all at once inside it (main.js).
const warmCabin = (rung, day = false) => [
  artMaps, fabricMaps, plasticMaps, carpetMaps, metalMaps, vinylMaps, wingMap,
  ...(rung === 0 ? [terrazzoMaps] : []), ...(rung < 4 ? [tarMap, facadeMap, hullMap] : []), ...(rung === 3 ? [cityMap] : []),
].map((bake) => () => bake(day));

export { warmCabin, seeded, terrazzoMaps, makeInside, makeKit, buildCabin, passenger, seated, makeAir, lampCloud, buildAirport, buildOwnWing, rainPane, dimEnvironment, wing as wingPlan, strip, pic, rowZ, wallX, plainUV, SEATX, ARMX, WIN, WING_Y, STANDS };
