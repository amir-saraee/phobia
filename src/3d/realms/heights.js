// The Summit — heights (acrophobia). The same city square from five heights:
// a café terrace, a balcony, a tenth-floor deck, a rooftop, a glass skywalk.
// The city itself lives in ../city.js; this file is the place you stand and
// everything that happens there.
//
// It has two looks. The old one is worn, windy and grim. The everyday one
// (ctx.place "daycity", carried as H.day) is the same city, the same floors and
// the same rules on a clear day: looked after, open and full of colour.

import * as THREE from "three";
import { IS_COARSE_POINTER, sceneQuality } from "../renderer.js";
import { _UP } from "../hands.js";
import { makePlankMaps, makePlasterMaps } from "../textures.js";
import { makeCreatureCoach } from "../coach.js";
import { active } from "../live.js";
import {
  buildCity, buildSky, buildRain, buildMotes, cityHour, cityEnvironment, Geo, cityColors as C, lin, mul,
  warmCity, cityPaint, bakedOnce, ctx2d, asTex, normalTex, noiseTex, awning, cafeSet, planterBox, PAVE,
} from "../city.js";

// ---------- painted surfaces of the perches ----------
const lcg = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
// What you see through a window behind you. Painted small and stretched, so it
// stays as soft as a dim room seen past a reflection, never a drawing of one.
const interiorTex = bakedOnce((kind, day) => {
  const g = ctx2d(160, 80), box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, R = lcg(7);
  const glow = (x, y, r, c) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, "rgba(0,0,0,0)"); g.globalCompositeOperation = "lighter"; g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); g.globalCompositeOperation = "source-over"; };
  const bg = (a, b, c) => { const q = g.createLinearGradient(0, 0, 0, 80); q.addColorStop(0, a); q.addColorStop(0.72, b); q.addColorStop(0.74, c); q.addColorStop(1, c); g.fillStyle = q; g.fillRect(0, 0, 160, 80); };
  if (kind === "cafe") {
    bg("#1d1814", "#2f261e", "#16110d"); for (let r = 0; r < 3; r++) for (let x = 12; x < 146; x += 3 + R() * 3) box(x, 17 + r * 10, 2, 7, ["#3b2f22", "#2d332a", "#4a3c26", "#35241f"][R() * 4 | 0]);
    box(0, 54, 160, 18, "#1b130d"); glow(118, 16, 30, "rgba(190,140,80,.35)"); for (let i = 0; i < 6; i++) { const x = 8 + i * 26; box(x, 44, 12, 2, "#0f0b08"); box(x + 1, 33, 1, 12, "#0f0b08"); box(x + 9, 33, 1, 12, "#0f0b08"); }
  } else if (kind === "home") {
    bg("#2b2621", "#3a322a", "#1d1712"); box(98, 14, 30, 45, "#1c1510"); box(44, 40, 42, 18, "#23272a"); box(50, 16, 14, 12, "#1a1613"); glow(20, 30, 46, "rgba(200,150,90,.42)");
    for (let i = 0; i < 9; i++) box(i * 5, 0, 3, 80, i % 2 ? "rgba(168,158,140,.8)" : "rgba(140,131,115,.8)");
  } else if (kind === "office") {
    bg("#23282b", "#2c3133", "#171a1c"); for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { const on = R() < 0.3; box(6 + i * 27 + r * 3, 3 + r * 6, 18 - r * 4, 2, on ? "#c9d2d2" : "#3a4143"); if (on) glow(14 + i * 27, 4 + r * 6, 16, "rgba(150,170,175,.22)"); }
    for (let i = 0; i < 7; i++) box(4 + i * 24, 46 + (i % 2) * 5, 18, 14, "#14181a"); for (let i = 0; i < 5; i++) box(10 + i * 32, 40, 7, 6, i === 3 ? "#5f7a88" : "#0f1213"); box(120, 0, 34, 80, "rgba(96,100,98,.55)");
  } else {
    bg("#1a1715", "#3a2f27", "#1a1613"); for (let i = 0; i < 6; i++) box(6 + i * 28, 16, 1, 42, "#14100d"); for (const x of [58, 84]) { box(x, 24, 18, 34, "#4a4641"); box(x + 8.5, 24, 1, 34, "#1b1917"); }
    for (let i = 0; i < 5; i++) { box(14 + i * 32, 6, 8, 1, "#e8cfa6"); glow(18 + i * 32, 8, 20, "rgba(190,140,86,.30)"); } glow(136, 22, 12, "rgba(40,170,110,.45)"); box(133, 21, 7, 3, "#5fd6a0"); box(0, 60, 160, 1, "#6a5540");
  }
  // By day the rooms are lit from the window side: the same rooms, lighter.
  if (day) { g.globalCompositeOperation = "screen"; const q = g.createLinearGradient(0, 0, 0, 80); q.addColorStop(0, "#4a443c"); q.addColorStop(0.72, "#5e564b"); q.addColorStop(0.74, "#4c3f31"); q.addColorStop(1, "#665744"); g.fillStyle = q; g.fillRect(0, 0, 160, 80); g.globalCompositeOperation = "source-over"; }
  return { map: asTex(g, true) };
});
// Glass that has been stood on for years. Left half: a floor pane with its
// frosted border, scratches in arcs, dusty shoe prints. Right half: an upright
// one with run marks and greasy hands. Drops on both, in the relief too.
const paneTex = bakedOnce((wet, day) => {
  const N = sceneQuality() === "low" ? 512 : 1024, k = N / 1024, g = ctx2d(2 * N, N), h = ctx2d(N, N / 2), R = lcg(11), K = 1024;
  g.scale(k, k); h.scale(k / 2, k / 2); h.fillStyle = "#808080"; h.fillRect(0, 0, 2048, 1024);
  for (const [ox, floor] of [[0, 1], [K, 0]]) {
    g.save(); g.beginPath(); g.rect(ox, 0, K, K); g.clip(); g.translate(ox, 0);
    g.fillStyle = "rgba(168,190,186,.045)"; g.fillRect(0, 0, K, K);
    for (let i = 0; i < 26; i++) { const x = R() * K, y = R() * K, r = 50 + R() * 200, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(190,190,180,${0.015 + R() * 0.045})`); q.addColorStop(1, "rgba(190,190,180,0)"); g.fillStyle = q; g.fillRect(0, 0, K, K); }
    if (floor) {
      g.lineCap = "round"; for (let i = 0; i < (day ? 14 : 150); i++) { g.strokeStyle = `rgba(225,232,230,${0.05 + R() * 0.17})`; g.lineWidth = 0.7 + R() * 1.1; const x = R() * K, y = R() * K, a = R() * 7, l = 20 + R() * 150; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + R() * 12, y + Math.sin(a) * l * 0.5 + R() * 12, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
      if (!day) for (let i = 0; i < 26; i++) { g.save(); g.translate(R() * K, R() * K); g.rotate(R() * 7); g.fillStyle = `rgba(${R() < 0.5 ? "30,30,30" : "210,208,200"},${0.05 + R() * 0.10})`; g.fillRect(0, 0, 14 + R() * 60, 3 + R() * 9); g.restore(); }
      for (let i = 0; i < (day ? 2 : 11); i++) {                        // shoes: heel, sole, the tread across them
        g.save(); g.translate(120 + R() * 780, 120 + R() * 780); g.rotate(Math.PI * (R() < 0.7 ? 0 : 1) + (R() - 0.5) * 0.9); const al = 0.05 + R() * 0.11; g.fillStyle = `rgba(196,190,176,${al})`;
        g.beginPath(); g.ellipse(0, -44, 27, 44, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(3, 46, 21, 27, 0, 0, 7); g.fill(); g.globalCompositeOperation = "destination-out"; g.fillStyle = "rgba(0,0,0,.6)"; for (let q = -84; q < 72; q += 9) g.fillRect(-30, q, 60, 3); g.restore();
      }
      const fr = 30; g.fillStyle = "rgba(118,128,124,.62)"; g.fillRect(0, 0, K, fr); g.fillRect(0, K - fr, K, fr); g.fillRect(0, 0, fr, K); g.fillRect(K - fr, 0, fr, K); g.fillStyle = "rgba(118,128,124,.5)"; for (let i = 0; i < K; i += 13) for (const o of [0, 13]) { const r = 4.2 - o * 0.16; for (const [x, y] of [[i, fr + 6 + o], [i, K - fr - 6 - o], [fr + 6 + o, i], [K - fr - 6 - o, i]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } }
    } else {
      for (let i = 0; i < (day ? 8 : 90); i++) { const x = R() * K, y = R() * K * 0.7, l = 60 + R() * 420, q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, "rgba(205,208,202,0)"); q.addColorStop(0.7, `rgba(205,208,202,${0.03 + R() * 0.07})`); q.addColorStop(1, "rgba(205,208,202,0)"); g.fillStyle = q; g.fillRect(x, y, 1.5 + R() * 5, l); }
      for (const [x, y, a] of [[300, 210, 0.3], [390, 240, -0.2], [760, 180, 0.1]]) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = "rgba(210,205,195,.10)"; g.beginPath(); g.ellipse(0, 0, 26, 30, 0, 0, 7); g.fill(); for (let f = 0; f < 4; f++) { g.beginPath(); g.ellipse(-21 + f * 14, -58 + Math.abs(f - 1.5) * 6, 6, 25, (f - 1.5) * 0.1, 0, 7); g.fill(); } g.restore(); }
      g.fillStyle = "rgba(150,166,160,.5)"; g.fillRect(0, 0, K, 5);
    }
    // Drops: dark on the side toward the light, a bright rim opposite.
    for (let i = 0; i < (day ? 0 : wet ? 620 : 90); i++) {
      const x = R() * K, y = R() * K, r = 2.2 + R() * R() * 11, sq = floor ? 1 : 1.3; g.save(); g.translate(x, y); g.scale(1, sq);
      const q = g.createRadialGradient(r * 0.3, r * 0.35, r * 0.1, 0, 0, r); q.addColorStop(0, "rgba(225,235,238,.42)"); q.addColorStop(0.55, "rgba(120,134,140,.16)"); q.addColorStop(0.9, "rgba(14,18,22,.36)"); q.addColorStop(1, "rgba(14,18,22,0)"); g.fillStyle = q; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
      g.fillStyle = "rgba(255,255,255,.75)"; g.beginPath(); g.arc(-r * 0.36, -r * 0.4, Math.max(0.6, r * 0.13), 0, 7); g.fill(); g.restore();
      const X = ox + x, u = h.createRadialGradient(X, y, 0, X, y, r * 1.1); u.addColorStop(0, "#f4f4f4"); u.addColorStop(0.6, "#cacaca"); u.addColorStop(1, "rgba(128,128,128,0)"); h.fillStyle = u; h.fillRect(X - 14, y - 14, 28, 28);
    }
    g.restore();
  }
  return { map: asTex(g, true, false), normal: normalTex(h, 1.1) };
});
// One pane has taken a knock: a star, three hairlines, the tape someone put on it.
const crackTex = bakedOnce(() => {
  const g = ctx2d(256), R = lcg(23); g.lineCap = "round";
  for (let i = 0; i < 9; i++) { let a = i / 9 * 6.283 + R() * 0.4, x = 112, y = 120; const n = i % 3 === 0 ? 13 : 3 + R() * 4; g.strokeStyle = `rgba(232,242,240,${i % 3 === 0 ? 0.75 : 0.5})`; g.lineWidth = i % 3 === 0 ? 1.3 : 0.8; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < n; j++) { a += (R() - 0.5) * 0.45; x += Math.cos(a) * 8.5; y += Math.sin(a) * 8.5; g.lineTo(x, y); } g.stroke(); }
  g.strokeStyle = "rgba(232,242,240,.4)"; for (const r of [7, 13]) { g.beginPath(); g.arc(112, 120, r, R() * 6, R() * 6 + 3.6); g.stroke(); } g.fillStyle = "rgba(240,246,245,.7)"; g.beginPath(); g.arc(112, 120, 3, 0, 7); g.fill();
  g.save(); g.translate(150, 74); g.rotate(-0.35); g.fillStyle = "rgba(170,160,128,.62)"; g.fillRect(-46, -11, 92, 22); g.fillStyle = "rgba(90,82,60,.35)"; for (let i = 0; i < 40; i++) g.fillRect(-46 + R() * 90, -11 + R() * 21, 2 + R() * 6, 1); g.restore();
  return { map: asTex(g, true, false) };
});
// The floors, a couple of metres to the tile, seen from an eye's height.
const floorTex = bakedOnce((kind, day) => {
  const low = sceneQuality() === "low", S = low ? 512 : 1024, g = ctx2d(S), h = ctx2d(S / 2), R = lcg({ flag: 5, tile: 9, felt: 13, granite: 17 }[kind]), K = 1024;
  g.scale(S / K, S / K); h.scale(S / K / 2, S / K / 2);
  const put = (x, y, w, hh, c, ht) => { for (const ox of x + w > K ? [0, -K] : [0]) for (const oy of y + hh > K ? [0, -K] : [0]) { if (c) { g.fillStyle = c; g.fillRect(x + ox, y + oy, w, hh); } if (ht != null) { h.fillStyle = `rgb(${ht | 0},${ht | 0},${ht | 0})`; h.fillRect(x + ox, y + oy, w, hh); } } };
  const rgb = (v, a = 1, b = 0.98, c = 0.94) => { if (day) v = 98 + v * 0.95; return `rgb(${v * a | 0},${v * b | 0},${v * c | 0})`; };
  const spots = (n, r0, r1, al, dark = 0.6) => { if (day) al *= 0.22; for (let i = 0; i < n; i++) { const x = R() * K, y = R() * K, r = r0 + R() * r1, c = R() < dark ? "24,22,19" : "205,200,188", q = g.createRadialGradient(x, y, r * 0.15, x, y, r); q.addColorStop(0, `rgba(${c},${al * (0.3 + R())})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); } };
  const grit = (n, lo, hi, s = 2) => { if (day) hi *= 0.5; for (let i = 0; i < n; i++) { g.fillStyle = R() < 0.55 ? `rgba(0,0,0,${lo + R() * hi})` : `rgba(255,255,255,${lo + R() * hi})`; g.fillRect(R() * K, R() * K, 1 + R() * s, 1 + R() * s); } };
  const crack = (x, y, a, n, w = 1.6) => { if (day) return; for (const G of [g, h]) { G.strokeStyle = G === g ? "rgba(18,16,14,.75)" : "rgb(60,60,60)"; G.lineWidth = w; } g.beginPath(); h.beginPath(); g.moveTo(x, y); h.moveTo(x, y); for (let i = 0; i < n; i++) { a += (R() - 0.5) * 0.9; x += Math.cos(a) * 16; y += Math.sin(a) * 16; g.lineTo(x, y); h.lineTo(x, y); } g.stroke(); h.stroke(); };
  if (kind === "flag") {                                              // 2.6 m of sandstone flags, a century old
    put(0, 0, K, K, day ? "#8f887b" : "#2b2a24", 70); let y = 0; for (const rh of [196, 236, 172, 226, 194]) { let x = R() * 120, x0 = x; while (x < x0 + K - 1) { let w = 170 + R() * 230; if (x0 + K - x - w < 150) w = x0 + K - x; const v = 104 + R() * 40, t = 0.93 + R() * 0.05; put(x % K + 5, y + 5, w - 10, rh - 10, rgb(v, 1, 0.98, t), 150 + R() * 26); x += w; } y += rh; }
    if (!day) for (let i = 0; i < 700; i++) { const x = R() * K, yy = R() * K; g.fillStyle = `rgba(${52 + R() * 26},${60 + R() * 26},34,.35)`; g.fillRect(x, yy, 1 + R() * 4, 1 + R() * 3); }
    spots(60, 20, 120, 0.30); grit(9000, 0.03, 0.12); for (let i = 0; i < 5; i++) crack(R() * K, R() * K, R() * 7, 8 + R() * 14);
    h.globalAlpha = 0.35; for (let i = 0; i < 260; i++) { const v = 90 + R() * 130; h.fillStyle = `rgb(${v},${v},${v})`; h.beginPath(); h.arc(R() * K, R() * K, 4 + R() * 24, 0, 7); h.fill(); } h.globalAlpha = 1;
  } else if (kind === "tile") {                                       // 20 cm cement tiles, two colours that have nearly become one
    put(0, 0, K, K, day ? "#a89c8c" : "#2e2a26", 80); const n = 12, u = K / n;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const v = 104 + R() * 24, x = a * u, y = b * u, red = (a + b) % 2, gone = R() < 0.025; if (gone) { put(x, y, u, u, rgb(96, 1, 0.97, 0.92), 100); continue; }
      put(x + 1.5, y + 1.5, u - 3, u - 3, red ? rgb(v * 0.92, 1, day ? 0.70 : 0.80, day ? 0.56 : 0.70) : rgb(v * 1.12, 1, 0.965, 0.87), 158 + R() * 20 - (R() < 0.05 ? 34 : 0));
      if (!red) { g.strokeStyle = "rgba(74,62,52,.34)"; g.lineWidth = 3; g.strokeRect(x + 13, y + 13, u - 26, u - 26); g.fillStyle = "rgba(86,62,50,.30)"; g.save(); g.translate(x + u / 2, y + u / 2); g.rotate(0.785); g.fillRect(-10, -10, 20, 20); g.restore(); }
      if (R() < 0.08) crack(x + R() * u, y, 1.2 + R() * 0.8, 5, 1.3); if (!day && R() < 0.12) { g.fillStyle = "rgba(40,36,32,.6)"; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 8 + R() * 18, y); g.lineTo(x, y + 8 + R() * 18); g.fill(); }
    }
    spots(40, 60, 170, 0.34, 0.45); spots(50, 14, 60, 0.30); grit(9000, 0.03, 0.13); crack(100, 300, 0.5, 40, 2.2);
  } else if (kind === "felt") {                                       // mineral felt: metre strips, torched seams, mends
    put(0, 0, K, K, "#5f5e5b", 150); for (let i = 0; i < 3; i++) { const v = 84 + R() * 18; put(i * K / 3, 0, K / 3, K, rgb(v), 146 + i * 6); put(i * K / 3 - 8, 0, 18, K, day ? "#8f8d88" : "#1d1d1e", 176); put(i * K / 3, 200 + i * 290, K / 3, 14, day ? "#8f8d88" : "#1d1d1e", 172); }
    if (!day) for (let i = 0; i < 6; i++) { const x = R() * 800, y = R() * 800, w = 60 + R() * 200, hh = 60 + R() * 150; put(x - 7, y - 7, w + 14, hh + 14, "#1a1a1b", 170); put(x, y, w, hh, rgb(70 + R() * 26), 184); }
    grit(26000, 0.05, 0.22, 2.4); spots(18, 60, 200, 0.36); spots(16, 8, 26, 0.5, 0.1);
    if (!day) for (let i = 0; i < 7; i++) { const x = R() * K, y = R() * K, r = 60 + R() * 130; g.strokeStyle = "rgba(168,160,142,.16)"; g.lineWidth = 3; for (const q of [0, 8, 13]) { g.beginPath(); g.ellipse(x, y, r - q, (r - q) * 0.8, 0.4, 0, 7); g.stroke(); } }
  } else {                                                            // granite, flamed, 60 cm
    put(0, 0, K, K, day ? "#7c8084" : "#17181a", 70); for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) put(a * 256 + 2, b * 256 + 2, 252, 252, rgb(62 + R() * 16, 0.98, 1, 1.03), 150 + R() * 12);
    grit(34000, 0.05, 0.26, 2.2); spots(26, 40, 160, 0.26, 0.5); if (!day) for (let i = 0; i < 24; i++) { g.fillStyle = `rgba(20,20,20,${0.3 + R() * 0.4})`; g.beginPath(); g.arc(R() * K, R() * K, 4 + R() * 6, 0, 7); g.fill(); }
  }
  return { map: asTex(g, true), normal: normalTex(h, kind === "granite" ? 0.35 : 0.9) };
});
// A child's lantern in chalk, on the paving right under the café terrace.
const chalkTex = bakedOnce(() => {
  const g = ctx2d(256); let s = 3; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const line = (pts, c, w = 6) => { for (let k = 0; k < 3; k++) { g.strokeStyle = c; g.globalAlpha = 0.5; g.lineWidth = w * (0.6 + R() * 0.5); g.lineCap = "round"; g.beginPath(); pts.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x + (R() - 0.5) * 3, y + (R() - 0.5) * 3)); g.stroke(); } g.globalAlpha = 1; };
  const arc = (x, y, r, a, b, c, w) => { const p = []; for (let i = 0; i <= 16; i++) { const q = a + (b - a) * i / 16; p.push([x + Math.cos(q) * r, y + Math.sin(q) * r]); } line(p, c, w); };
  const W = "#fff7e6", Y = "#ffd45e", P = "#ff9d8a", B = "#9fd4ee";
  line([[92, 206], [164, 206], [156, 188], [100, 188], [92, 206]], W); line([[102, 188], [102, 112]], W); line([[154, 188], [154, 112]], W); line([[94, 112], [162, 112], [144, 88], [112, 88], [94, 112]], W); arc(128, 76, 20, Math.PI, Math.PI * 2, W);
  line([[128, 178], [114, 156], [128, 126], [142, 156], [128, 178]], Y, 8); arc(128, 160, 8, 0, 6.3, P, 7);
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; if (Math.abs(Math.cos(a)) < 0.4) continue; line([[128 + Math.cos(a) * 58, 150 + Math.sin(a) * 58], [128 + Math.cos(a) * 82, 150 + Math.sin(a) * 82]], Y); }
  arc(50, 224, 11, 0, 6.3, B, 5); arc(206, 224, 11, 0, 6.3, P, 5); arc(206, 44, 13, 0, 6.3, B, 5);
  g.globalCompositeOperation = "destination-out"; for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(0,0,0,${R() * 0.6})`; g.fillRect(R() * 256, R() * 256, 2, 2); }
  return { map: asTex(g, true, false) };
});

// ---------- the place you stand ----------
// Front edge at z = -0.5, floor at y = T, rail (tuned: the hands grip it) at
// T + 0.975, z = -0.4. The deck runs further back than you can walk, so the
// third-person camera and the furniture have somewhere to be.
//
// Everything here has been out in the rain for years. One noise, laid in world
// space over every surface, does the ageing: blotches, runs down the uprights,
// rust breaking through paint, water standing where the floor has sunk.
// By day it only keeps a surface from looking printed: no rust, no puddles.
function worn(params, H, noise, o = {}) {
  const day = H.day; if (day) o = { ...o, rust: 0, pud: 0, bare: 0, run: 0 };
  const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true }, params));
  m.onBeforeCompile = (s) => {
    s.uniforms.tN = { value: noise }; s.uniforms.uWetP = { value: H.wet }; s.uniforms.uK = { value: new THREE.Vector4(o.rust || 0, o.pud || 0, o.run ?? 0.8, o.bare || 0) };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vPW;").replace("#include <project_vertex>", `#include <project_vertex>
      vec4 pw4 = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        pw4 = instanceMatrix * pw4;
      #endif
      vPW = (modelMatrix * pw4).xyz;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vPW; uniform sampler2D tN; uniform float uWetP; uniform vec4 uK; float pPud = 0., pRust = 0.;" + (o.head || ""))
      .replace("#include <map_fragment>", `#include <map_fragment>
        { vec3 wn = normalize((vec4(normalize(vNormal), 0.) * viewMatrix).xyz); wn *= gl_FrontFacing ? 1. : -1.; float side = 1. - abs(wn.y); vec2 q = side < .5 ? vPW.xz : vec2(dot(vPW.xz, vec2(.31 + abs(wn.z), .31 + abs(wn.x))), vPW.y);
          float a = texture2D(tN, q * .23).r, b = texture2D(tN, q * 1.7).g, c = texture2D(tN, q * 7.3).g, r = texture2D(tN, vec2(q.x * 1.9, vPW.y * .16)).r;
          diffuseColor.rgb *= ${day ? "(.86 + .10 * a + .08 * b + .06 * c)" : "(.48 + .52 * a + .36 * b + .24 * c)"} * mix(1., .52 + .96 * r, side * uK.z);
          if (uK.w > 0.) {   // render blown off the wall, the brick courses showing where it went
            float e = texture2D(tN, q * .37 + .3).r * .60 + texture2D(tN, q * .083 + .7).r * .27 + b * .10 + c * .03 - (1. - uK.w);
            diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .55, .15))) * vec3(1.10, 1.03, .93), diffuseColor.rgb, .34);
            vec2 bq = q / vec2(.23, .077); bq.x += .5 * mod(floor(bq.y), 2.); vec2 bf = abs(fract(bq) - .5); float bw = smoothstep(.55, .15, fwidth(q.y) / .077), mo = max(smoothstep(.36, .46, bf.y), smoothstep(.44, .48, bf.x));
            vec3 br = mix(vec3(.215, .120, .085) * (.62 + .76 * fract(sin(dot(floor(bq), vec2(12.9, 78.2))) * 437.5)), vec3(.27, .245, .21), mix(.3, mo, bw)) * (.55 + .5 * b + .3 * c);
            diffuseColor.rgb = mix(diffuseColor.rgb * (1. + .4 * smoothstep(-.02, 0., e)), br, smoothstep(.0, .010, e) * side); }
          pRust = smoothstep(.0, .05, b * .56 + c * .34 + a * .10 - (1. - uK.x)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.050, .020, .010), vec3(.150, .058, .022), c), pRust);
          pPud = uK.y * smoothstep(.62 - .16 * uWetP, .67 - .16 * uWetP, a * .7 + b * .3) * smoothstep(.12, .5, uWetP) * smoothstep(.9, .98, wn.y);
          diffuseColor.rgb *= mix(1. - .34 * uWetP * smoothstep(-.2, .6, wn.y), .42, pPud); }` + (o.map || ""))
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = mix(clamp(roughnessFactor * (.72 + .56 * texture2D(tN, vPW.xz * 1.3 + vPW.y * .7).g), .05, 1.) * (1. - .38 * uWetP), .95, pRust); roughnessFactor = mix(roughnessFactor, .13, pPud);`)
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - pRust;")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, pPud * .96));" + (o.normal || ""))
      // The sun in a puddle is bright, not a searchlight: bloom made a white hole of it.
      .replace("#include <opaque_fragment>", "outgoingLight = min(outgoingLight, vec3(1.9, 1.8, 1.65));\n#include <opaque_fragment>");
    if (o.frag) s.fragmentShader = o.frag(s.fragmentShader);
  };
  m.customProgramCacheKey = () => "perch|" + (o.key || "") + (day ? "D" : "");
  return m;
}
// Reflections keep their strength where the pane itself is nearly invisible:
// plain alpha blending dimmed them along with the glass.
const GLASS_FRAG = (f) => f.replace("#include <opaque_fragment>", `{ vec3 sp = min(reflectedLight.directSpecular + reflectedLight.indirectSpecular, vec3(4.)); float a0 = diffuseColor.a, sl = clamp(max(sp.r, max(sp.g, sp.b)), 0., 1.), A = a0 + (1. - a0) * sl; outgoingLight = ((outgoingLight - reflectedLight.directSpecular - reflectedLight.indirectSpecular) * a0 + sp) / max(A, .001); diffuseColor.a = A; }
  #include <opaque_fragment>`);
// Open steel grating: 41 mm between bars, 32 mm deep, running toward the drop.
// Worked out per pixel, so straight down you look through it and a few steps
// away it closes up, as a real one does, for the price of one quad.
const GRATE_FRAG = `{ vec3 gv = normalize(vPW - cameraPosition); float dx = gv.x / max(.05, -gv.y) * .032, P = .041, L = .005 + abs(dx), w = max(fwidth(vPW.x), 1e-5), wz = max(fwidth(vPW.z), 1e-5);
  float t = mod(vPW.x + max(dx, 0.) + .5 * w, P) - .5 * w, bar = mix(clamp(min(t, L - t) / w + .5, 0., 1.), clamp(L / P, 0., 1.), smoothstep(.25, .8, w / P)); if (L >= P) bar = 1.;
  float u = mod(vPW.x + .5 * w, P) - .5 * w, top = mix(clamp(min(u, .005 - u) / w + .5, 0., 1.), .12, smoothstep(.25, .8, w / P));
  float z = mod(vPW.z, .10), rod = mix(clamp(min(z, .007 - z) / wz + .5, 0., 1.), .07, smoothstep(.02, .06, wz));
  float cov = 1. - (1. - bar) * (1. - rod); diffuseColor.rgb *= mix(.34, 1.25, clamp((top + rod) / max(cov, .01), 0., 1.)); diffuseColor.a = cov; }`;

const _RIGHT = new THREE.Vector3(1, 0, 0);   // the way the rail runs
const RAIL_R = 0.0255;   // a tube a hand closes right round
function buildPerch(scene, { rung, H, T, platLen, glassDepth, uT, uGust }) {
  const hl = platLen / 2, low = sceneQuality() === "low", night = H.night, day = H.day, R = lcg(97 + rung);
  const S = new Geo(), M = new Geo(), W = new Geo(), D = new Geo(), G = new Geo(), E = new Geo(), I = new Geo(), N = new Geo(), K = new Geo();
  const noise = noiseTex().map;
  const out = { noise, solids: [], overhead: [], pots: [], own: [], railSegments: [], railPosts: [] };
  const add = (geo, mat, cast, recv, order) => { const m = geo.isMesh ? geo : new THREE.Mesh(geo, mat); m.castShadow = !!cast; m.receiveShadow = !!recv; m.userData.noCollide = true; if (order) m.renderOrder = order; scene.add(m); return m; };
  // Merged meshes have no useful box of their own: walls the camera must not
  // pass and props you could walk into get an unseen one.
  const unseen = (x0, y0, z0, x1, y1, z1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), new THREE.MeshBasicMaterial()); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.visible = false; m.userData.noPick = true; scene.add(m); return m; };
  const solid = (...b) => { out.solids.push(unseen(...b)); };
  // Beams over your head: only the third-person camera has to know of them.
  const over = (...b) => { const m = unseen(...b); m.userData.noCollide = true; out.overhead.push(m); };
  const W1 = [1, 1, 1], back = [7.2, 7.0, 8.6, 16, 8][rung], gz = -0.5 + glassDepth;
  const [conc, stone, cream, iron, steel, galv, green, bronze, rust, tarp, plast] = (day
    ? [0xd6d1c6, 0xe0d8c8, 0xf6efe0, 0x39444a, 0xb8c0c6, 0xc4cbd0, 0x2f6f5a, 0x8a7a68, 0x9aa4aa, 0xf3e8d0, 0xf4f4f0]
    : [0x8b877f, 0x938c80, 0xa39a88, 0x1b1d1f, 0x7c8287, 0x868c90, 0x27342e, 0x352c26, 0x5a3322, 0x4f5f66, 0xa6a9a4]).map(lin);
  const BLOOM = [0xf2f0e8, 0xf2c230, 0xe0566a, 0xb27ad0, 0xf08a4a].map(lin);

  // --- floor and its edge ---
  const uvs = [2.6, 2.4, 1.4, 3, 2.4][rung];
  D.flat(-hl, glassDepth ? gz : -0.5, hl, back, T, W1, uvs);
  const nSeg = 2 * Math.round((hl - 1) / 2) + 1, seg = platLen / nSeg;   // odd: a clear span in the middle, no post in your face
  // An edge that people have leaned on, knocked and patched: every hand's
  // breadth of it is broken back a little differently, paler where it is fresh.
  const brokenEdge = (zF, zB, th, col, deep) => {
    if (day) deep *= 0.06;
    const n = Math.round(platLen / (low ? 0.2 : 0.07)), L = []; let c = 0;
    for (let i = 0; i <= n; i++) { const r = R(); c = c * 0.62 + deep * r * r * r * r * 1.3; L.push([-hl - 0.05 + (platLen + 0.1) * i / n, c, (R() - 0.5) * 0.006]); }
    for (let i = 0; i < n; i++) {
      const [x0, c0, y0] = L[i], [x1, c1, y1] = L[i + 1], fresh = mul(col, 1 + Math.min(0.5, (c0 + c1) * 9)), lo = mul(col, 0.5);
      S.quad([x0, T + 0.004, zB], [x1, T + 0.004, zB], [x1, T + 0.004 + y1, zF + c1], [x0, T + 0.004 + y0, zF + c0], col, null, [0, 1, 0]);
      S.quad([x1, T - c1 * 1.3 - 0.004, zF + c1 * 0.12], [x0, T - c0 * 1.3 - 0.004, zF + c0 * 0.12], [x0, T + 0.004 + y0, zF + c0], [x1, T + 0.004 + y1, zF + c1], fresh, null, [0, 0.6, -0.8]);
      S.quad([x1, T - th, zF], [x0, T - th, zF], [x0, T - c0 * 1.3 - 0.004, zF + c0 * 0.12], [x1, T - c1 * 1.3 - 0.004, zF + c1 * 0.12], lo, null, [0, 0, -1], null, col);
    }
    S.quad([-hl, T - th, zF], [hl, T - th, zF], [hl, T - th, zB], [-hl, T - th, zB], mul(col, 0.35), null, [0, -1, 0]);
  };
  if (rung === 0) {
    brokenEdge(-0.52, -0.22, T - PAVE, stone, 0.05);
    for (const s of [-1, 1]) S.box(s > 0 ? hl : -hl - 0.12, PAVE, -0.5, s > 0 ? hl + 0.12 : -hl, T, back, mul(stone, 0.8));
  } else if (rung === 1) {
    brokenEdge(-0.55, -0.26, 0.24, conc, 0.055);
    for (const s of [-1, 1]) S.box(s > 0 ? hl : -hl - 0.06, T - 0.24, -0.5, s > 0 ? hl + 0.06 : -hl, T + 0.01, back, conc, { bottom: true });
    for (let x = -hl + 0.6; x < hl; x += 1.2) S.box(x - 0.07, T - 0.6, -0.44, x + 0.07, T - 0.24, -0.36, conc);
    // Where the concrete has dropped off, the bars inside it show, rusting.
    if (!day) for (const [x, l] of [[-1.05, 0.42], [2.2, 0.7], [-4.1, 0.5], [5.2, 0.4]]) for (const q of [0, 0.05]) S.tube(x + q, T - 0.09 - q, -0.558 + q * 0.2, x + l - q, T - 0.10 - q, -0.557 + q * 0.2, 0.006, 0.006, rust, 5);
  } else {
    const nose = rung === 4 ? lin(day ? 0x9aa2a8 : 0x2a2d31) : rung === 3 ? galv : steel;
    S.box(-hl - 0.05, T - 0.24, -0.55, hl + 0.05, T + 0.008, -0.45, nose, { bottom: true, lowCol: mul(nose, 0.5) });
    for (let x = -hl + 0.25; x < hl; x += low ? 1.0 : 0.5) { S.tube(x, T - 0.07, -0.55, x, T - 0.07, -0.562, 0.013, 0.013, rust, 6); S.tube(x, T + 0.008, -0.5, x, T + 0.014, -0.5, 0.010, 0.010, mul(nose, 0.6), 6); }
    for (const s of [-1, 1]) S.box(s > 0 ? hl : -hl - 0.06, T - 0.28, -0.5, s > 0 ? hl + 0.06 : -hl, T + 0.01, back, nose, { bottom: true });
    // The strip you can see through, on cantilevers sticking out of the wall.
    S.box(-hl, T - 0.34, gz - 0.03, hl, T + 0.006, gz + 0.09, rung === 4 ? nose : steel, { lowCol: mul(steel, 0.4) });
    const beams = rung === 3 ? 2 * nSeg : nSeg, bw = platLen / beams;
    for (let i = 0; i <= beams; i++) { const x = -hl + i * bw; M.box(Math.max(-hl, x - 0.028), T - 0.20, -0.46, Math.min(hl, x + 0.028), T + (rung === 3 ? -0.034 : 0.004), gz, mul(steel, 0.5), { bottom: true, lowCol: mul(steel, 0.3) }); if (rung !== 3) for (const z of [-0.36, gz - 0.12]) M.tube(x, T + 0.004, z, x, T + 0.011, z, 0.022, 0.022, mul(steel, 0.8), 10); }
    // No two panes side by side alike.
    for (let i = 0; i < nSeg; i++) { const a = -hl + i * seg + 0.03, b = a + seg - 0.06, fu = i % 2, fv = (i >> 1) % 2, uv = [fu ? 0.498 : 0.002, fv, fu ? 0.002 : 0.498, 1 - fv]; (rung === 3 ? N : G).quad([a, T, gz], [b, T, gz], [b, T, -0.46], [a, T, -0.46], rung === 3 ? galv : W1, rung === 3 ? null : uv, [0, 1, 0]); }
    if (rung === 3) for (let i = 0; i <= beams; i++) { const x = -hl + i * bw; for (const z of [-0.3, 0.42, 1.1]) M.box(x - 0.035, T + 0.001, z - 0.02, x + 0.035, T + 0.007, z + 0.02, mul(galv, 0.8)); }
    S.quad([-hl, T - 0.3, gz], [hl, T - 0.3, gz], [hl, T - 0.3, back], [-hl, T - 0.3, back], mul(nose, 0.3), null, [0, -1, 0]);
    // Just under your soles: a drain, a cable run with a loop hanging out of it.
    S.tube(-hl, T - 0.95, 1.14 + (rung === 4 ? 0.7 : 0), hl, T - 1.02, 1.14 + (rung === 4 ? 0.7 : 0), 0.07, 0.07, mul(galv, 0.6), 8);
    if (!day) { const z = gz - 0.24; let p = null; for (let i = 0; i <= 40; i++) { const x = -hl + platLen * i / 40, y = T - 0.46 - 0.10 * Math.abs(Math.sin(i * 0.785)) - (i > 21 && i < 26 ? 0.5 * Math.sin((i - 21) / 5 * 3.14) : 0); if (p) S.tube(p[0], p[1], z, x, y, z, 0.011, 0.011, iron, 4); p = [x, y]; } }
    // The window cleaners' cradle, left hanging a few floors down.
    if (!day) { const y = T - [0, 0, 7.5, 9, 16][rung], x0 = rung === 4 ? -5.6 : 2.6, x1 = x0 + 2.8, z0 = 0.05, z1 = gz - 0.45, c = lin(0x7a6a3c); S.box(x0, y, z0, x1, y + 0.06, z1, mul(galv, 0.7), { bottom: true }); for (const z of [z0, z1]) for (const q of [0.5, 1.0]) S.tube(x0, y + q, z, x1, y + q, z, 0.02, 0.02, c, 5); for (const x of [x0, (x0 + x1) / 2, x1]) for (const z of [z0, z1]) S.tube(x, y, z, x, y + 1.0, z, 0.02, 0.02, c, 5); S.box(x0 + 0.4, y + 0.06, z0 + 0.2, x0 + 0.75, y + 0.4, z0 + 0.5, lin(0x37434a)); for (const x of [x0 + 0.1, x1 - 0.1]) for (const z of [z0, z1]) S.tube(x, y + 1.0, z, x, T - 0.2, (z0 + z1) / 2 + (z - (z0 + z1) / 2) * 0.5, 0.006, 0.006, iron, 3); }
  }

  // --- railing: one panel per span, instanced, so a rattle moves the lot ---
  const P = new Geo(), railY = T + 0.975, L = seg, h2 = L / 2, ironwork = rung <= 1;
  const railCol = day ? [0x2f6f5a, 0x35454f, 0xaeb7bd, 0xd8dcde, 0xc6ccd0].map(lin)[rung] : [lin(0x343a3b), lin(0x3a3d3a), mul(steel, 0.85), galv, lin(0x8f9498)][rung];
  P.tube(-h2, 0, 0, h2, 0, 0, RAIL_R, RAIL_R, railCol, 14);
  if (ironwork) {
    P.box(-h2, -0.20, -0.010, h2, -0.185, 0.010, railCol, { bottom: true }); P.box(-h2, -0.86, -0.012, h2, -0.84, 0.012, railCol, { bottom: true });
    const n = Math.round(L / (rung ? 0.118 : 0.13)); for (let i = 0; i < n; i++) { const x = -h2 + (i + 0.5) * L / n, bent = i === 5 && !day ? 0.02 : 0; P.box(x - 0.0065 + bent, -0.84, -0.0065, x + 0.0065 + bent, rung ? -0.185 : -0.02, 0.0065, railCol, { noTop: true }); if (rung) { const r = new THREE.TorusGeometry(0.05, 0.006, 4, low ? 8 : 12); P.add(r, new THREE.Matrix4().makeTranslation(x, -0.112, 0), railCol); r.dispose(); } }
  } else if (rung === 2) { for (let i = 0; i < 7; i++) { const y = -0.12 - i * 0.115, sag = i === 4 && !day ? 0.03 : 0.002; P.tube(-h2, y, 0, 0, y - sag, 0, 0.0036, 0.0036, mul(galv, 0.9), 4); P.tube(0, y - sag, 0, h2, y, 0, 0.0036, 0.0036, mul(galv, 0.9), 4); } }
  else if (rung === 3) { for (const y of [-0.33, -0.65]) P.tube(-h2, y, 0, h2, y, 0, 0.02, 0.02, railCol, 8); P.box(-h2, -0.965, -0.006, h2, -0.885, 0.006, lin(day ? 0xf2c230 : 0x7d6c33), { bottom: true }); }
  else { P.box(-h2, -0.93, -0.025, h2, -0.885, 0.025, mul(railCol, 0.7), { bottom: true }); }
  const railMat = worn({ metalness: ironwork ? 0.2 : 0.7, roughness: ironwork ? 0.55 : 0.42, envMapIntensity: 0.9 }, H, noise, { key: "rail", rust: [0.48, 0.52, 0.42, 0.40, 0.30][rung], run: 0.3 });
  const side = Math.min(back, [7.2, 7.0, 8.6, 7.2, 8][rung]) + 0.4, nSide = Math.round(side / 1.9), sl = side / nSide;
  const rail = new THREE.InstancedMesh(P.build(), railMat, nSeg + 2 * nSide), Q = new Geo();
  if (ironwork) { Q.box(-0.017, -0.98, -0.017, 0.017, -0.02, 0.017, railCol); Q.box(-0.05, -0.98, -0.05, 0.05, -0.965, 0.05, railCol); }
  else if (rung === 3) { Q.tube(0, -0.98, 0, 0, 0.09, 0, 0.022, 0.022, railCol, 8); for (const y of [0, -0.33, -0.65]) Q.box(-0.036, y - 0.03, -0.034, 0.036, y + 0.03, 0.04, mul(rust, 1.3), { bottom: true }); Q.box(-0.07, -0.98, -0.07, 0.07, -0.965, 0.07, railCol); }
  else { Q.box(-0.010, -0.98, -0.032, 0.010, -0.02, 0.032, railCol, { noTop: true }); Q.box(-0.065, -0.98, -0.065, 0.065, -0.965, 0.065, railCol); }
  for (const a of [-1, 1]) for (const b of [-1, 1]) Q.tube(a * 0.036, -0.965, b * 0.036, a * 0.036, -0.948, b * 0.036, 0.009, 0.009, rust, 6);
  const posts = new THREE.InstancedMesh(Q.build(), railMat, nSeg + 1 + 2 * nSide), o3 = () => new THREE.Object3D();
  for (let i = 0; i < nSeg; i++) { const o = o3(), x = -hl + (i + 0.5) * seg; o.position.set(x, railY, -0.4); o.userData = { baseX: x, baseY: railY, baseZ: -0.4 }; out.railSegments.push(o); }
  for (let i = 0; i <= nSeg; i++) { const o = o3(), x = Math.max(-hl + 0.15, Math.min(hl - 0.15, -hl + i * seg)); o.position.set(x, railY, -0.4); o.userData = { baseX: x }; out.railPosts.push(o); }
  out.setRail = () => {
    out.railSegments.forEach((o, i) => { o.updateMatrix(); rail.setMatrixAt(i, o.matrix); }); out.railPosts.forEach((o, i) => { o.updateMatrix(); posts.setMatrixAt(i, o.matrix); });
    rail.instanceMatrix.needsUpdate = posts.instanceMatrix.needsUpdate = true;
  };
  { const o = o3(); let k = 0; for (const s of [-1, 1]) for (let i = 0; i < nSide; i++, k++) { o.rotation.y = Math.PI / 2; o.position.set(s * (hl - 0.15), railY, -0.4 + (i + 0.5) * sl); o.scale.set(sl / seg, 1, 1); o.updateMatrix(); rail.setMatrixAt(nSeg + k, o.matrix); o.scale.set(1, 1, 1); o.position.z = -0.4 + (i + 1) * sl; o.updateMatrix(); posts.setMatrixAt(nSeg + 1 + k, o.matrix); } }
  out.setRail(); add(rail, null, 1, 1); add(posts, null, 1, 1); rail.computeBoundingSphere(); posts.computeBoundingSphere(); out.railMeshes = [rail, posts];
  if (rung === 4) {                                                     // glass infill
    const up = (i) => (i % 2 ? [0.998, 0, 0.502, 1] : [0.502, 0, 0.998, 1]);
    for (let i = 0; i < nSeg; i++) { const a = -hl + i * seg + 0.03, b = a + seg - 0.06; G.quad([b, T + 0.09, -0.4], [a, T + 0.09, -0.4], [a, railY - 0.03, -0.4], [b, railY - 0.03, -0.4], W1, up(i)); }
    for (const s of [-1, 1]) for (let i = 0; i < nSide; i++) { const a = -0.4 + i * sl + 0.03, b = a + sl - 0.06, x = s * (hl - 0.15); G.quad([x, T + 0.09, a], [x, T + 0.09, b], [x, railY - 0.03, b], [x, railY - 0.03, a], W1, up(i)); }
  }

  // --- the wall behind you ---
  const wallQ = (x0, y0, x1, y1, z, col, s = 2.4) => W.quad([x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], col, [-x1 / s, y0 / s, -x0 / s, y1 / s], [0, 0, -1]);
  // A glazed opening: dim room, frame, bars. `n` leaves across; `shut` = how
  // much of it (0..1) the roller shutter covers.
  const opening = (x, y, w, h, z, n, col, o = {}) => {
    const a = x - w / 2, b = x + w / 2, f = o.f || 0.07, u = o.u != null ? o.u : (((x * 0.13) % 1) + 1) % 1;
    I.quad([b, y, z - 0.012], [a, y, z - 0.012], [a, y + h, z - 0.012], [b, y + h, z - 0.012], W1, [u, 0.02, u + w / (o.room || 6), 0.98], [0, 0, -1]);
    K.quad([b, y, z - 0.05], [a, y, z - 0.05], [a, y + h, z - 0.05], [b, y + h, z - 0.05], W1);
    const bar = (x0, y0, x1, y1, d) => S.box(x0, y0, z - d, x1, y1, z, col, { bottom: true, lowCol: mul(col, 0.8) });
    bar(a - f, y, a, y + h + f, 0.12); bar(b, y, b + f, y + h + f, 0.12); bar(a, y + h, b, y + h + f, 0.12); if (o.sill) bar(a - f, y - 0.09, b + f, y, 0.2);
    for (let i = 1; i < n; i++) { const m = a + w * i / n; bar(m - f * 0.45, y, m + f * 0.45, y + h, 0.09); } for (const k of o.bars || []) bar(a, y + h * k - 0.02, b, y + h * k + 0.02, 0.08);
    if (o.shut) { const y0 = y + h * (1 - o.shut), sc = lin(0x55595a); for (let q = y0; q < y + h; q += 0.085) S.box(a, q, z - 0.085, b, q + 0.07, z - 0.055, sc, { bottom: true, lowCol: mul(sc, 0.5) }); S.box(a, y0 - 0.05, z - 0.09, b, y0, z - 0.05, mul(sc, 0.7), { bottom: true }); S.box(a - 0.05, y + h, z - 0.3, b + 0.05, y + h + 0.26, z, mul(sc, 0.8), { bottom: true }); }
  };
  const lampOn = (x, y, z, k = 1) => { S.box(x - 0.05, y - 0.14, z - 0.03, x + 0.05, y + 0.1, z, iron); S.tube(x, y + 0.02, z, x, y + 0.08, z - 0.16, 0.012, 0.012, iron, 5); S.tube(x, y + 0.03, z - 0.16, x, y + 0.10, z - 0.16, 0.10, 0.05, iron, 10); E.ball(x, y - 0.02, z - 0.16, 0.05, day ? [0.9, 0.88, 0.82] : mul([1, 0.80, 0.56], (0.5 + night * 1.9) * k), 8, 6, 1.1); };
  const pot = (x, z, r, h, col, tree) => { S.tube(x, T, z, x, T + h, z, r * 0.72, r, col, 14); S.tube(x, T + h - 0.05, z, x, T + h, z, r * 1.08, r * 1.08, mul(col, 1.1), 14); S.tube(x, T + h, z, x, T + h + 0.005, z, r * 0.92, r * 0.92, C.soil, 12); if (tree) out.pots.push([x, z, tree, T + h - 0.12]); };
  const SCRUB = day ? BLOOM : [mul(C.hedge, 1.5), lin(0x5c5338), mul(C.hedge, 0.8)];
  // A mound of leaves and flowers in a pot, or anywhere else round.
  const posy = (x, y, z, r, n = 9) => { for (let i = 0; i < n * 1.6; i++) { const a = i * 2.4, q = r * Math.sqrt(i / (n * 1.6)), k = r * (0.26 + R() * 0.16), px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q, py = y + r * (0.6 - 0.5 * q / r); S.ball(px, py, pz, k, mul(C.hedge, 0.7 + R() * 0.6), 6, 4, 0.8); const c = BLOOM[(R() * 1.6 + Math.abs(x) * 3 | 0) % BLOOM.length]; for (let j = 0; j < 2; j++) S.ball(px + (R() - 0.5) * k * 1.6, py + k * (0.55 + R() * 0.3), pz + (R() - 0.5) * k * 1.6, 0.016 + R() * 0.014, c, 5, 3); } };
  // Dead stalks and grass, bent the way the wind goes.
  const grass = (x0, z0, x1, z1, y, n, h) => { for (let i = 0; i < n; i++) { const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0), hh = h * (0.5 + R() * 0.7), b = 0.1 + R() * 0.24, w = 0.006 + R() * 0.006, c = mul(lin(0x6b6240), 0.6 + R() * 0.7); S.quad([x - w, y, z], [x + w, y, z], [x + b * 0.4 + w, y + hh * 0.7, z + 0.02], [x + b * 0.4 - w, y + hh * 0.7, z + 0.02], c); S.quad([x + b * 0.4 - w, y + hh * 0.7, z + 0.02], [x + b * 0.4 + w, y + hh * 0.7, z + 0.02], [x + b, y + hh, z + 0.03], [x + b, y + hh, z + 0.03], c); S.quad([x + w, y, z], [x - w, y, z], [x + b * 0.4 - w, y + hh * 0.7, z + 0.02], [x + b * 0.4 + w, y + hh * 0.7, z + 0.02], c); S.quad([x + b * 0.4 + w, y + hh * 0.7, z + 0.02], [x + b * 0.4 - w, y + hh * 0.7, z + 0.02], [x + b, y + hh, z + 0.03], [x + b, y + hh, z + 0.03], c); } };
  const chairs = (x, z, n, col, a = 0) => { for (let i = 0; i < n; i++) { const y = T + i * 0.075, o = i * 0.03; S.box(x - 0.22 + o, y + 0.44, z - 0.21, x + 0.22 + o, y + 0.462, z + 0.21, col, { bottom: true }); S.box(x + 0.21 + o, y + 0.62, z - 0.2, x + 0.23 + o, y + 0.88, z + 0.2, col, { bottom: true }); for (const u of [-0.2, 0.2]) for (const w of [-0.19, 0.19]) S.tube(x + u + o, i ? y + 0.36 : T, z + w, x + u + o, y + (u > 0 ? 0.88 : 0.44), z + w, 0.011, 0.011, mul(iron, 1.6), 4); } };
  const ac = (x, y, z, s = 1) => { S.box(x - 0.42 * s, y, z - 0.32 * s, x + 0.42 * s, y + 0.6 * s, z, mul(C.ac, 0.9), { bottom: true, lowCol: mul(C.ac, 0.6) }); const f = new THREE.CylinderGeometry(0.22 * s, 0.22 * s, 0.02, 18); f.rotateX(Math.PI / 2); S.add(f, new THREE.Matrix4().makeTranslation(x - 0.12 * s, y + 0.3 * s, z - 0.325 * s), C.dark); f.dispose(); for (let i = -4; i <= 4; i++) S.box(x - 0.34 * s, y + (0.3 + i * 0.05) * s, z - 0.342 * s, x + 0.10 * s, y + (0.306 + i * 0.05) * s, z - 0.336 * s, mul(C.ac, 0.7)); S.tube(x + 0.36 * s, y + 0.1, z - 0.06, x + 0.44 * s, y - 0.9, z - 0.04, 0.014, 0.014, mul(cream, 0.7), 5); };
  const cable = (pts, r = 0.009, col = iron) => { for (let i = 1; i < pts.length; i++) S.tube(...pts[i - 1], ...pts[i], r, r, col, 4); };
  const hang = (a, b, sag, r = 0.011, n = 14) => { const p = []; for (let i = 0; i <= n; i++) { const k = i / n; p.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - sag * 4 * k * (1 - k), a[2] + (b[2] - a[2]) * k]); } cable(p, r); };

  if (rung === 0) {
    // A café that has not opened yet. Everything is stacked, shut and wet.
    // (By day it is open: tables laid, parasols up, both awnings out.)
    const shade = day ? [lin(0xcf4f3c), cream] : [lin(0x46382f)];
    const wx = hl + 0.65, top = T + 4.35;
    wallQ(-wx, PAVE, wx, top, back, stone); S.box(-wx, T, back - 0.08, wx, T + 0.42, back, mul(stone, 0.6)); S.box(-wx, top - 0.42, back - 0.36, wx, top, back + 0.1, stone, { bottom: true, lowCol: mul(stone, 0.7) }); S.box(-wx, top - 0.62, back - 0.16, wx, top - 0.42, back, mul(stone, 0.85), { bottom: true });
    for (const x of [-7.1, -1.75, 1.75, 7.1]) S.box(x - 0.2, T, back - 0.14, x + 0.2, top - 0.62, back, stone);
    opening(0, T, 2.2, 2.75, back, 2, green, { bars: [0.32, 0.78], u: 0.32 });
    opening(-4.4, T + 0.55, 4.4, 2.2, back, 4, green, { bars: [0.74], sill: 1, u: 0.5, shut: day ? 0 : 0.36 }); opening(4.4, T + 0.55, 4.4, 2.2, back, 4, green, { sill: 1, u: 0.05, shut: day ? 0 : 1 });
    lampOn(-1.75, T + 2.35, back - 0.14); awning(S, -4.4, back - 0.1, 4.9, 0, -1, T + 3.45, shade, 0.9);
    if (day) awning(S, 4.4, back - 0.1, 4.9, 0, -1, T + 3.45, shade, 0.9); else S.tube(1.9, T + 3.5, back - 0.16, 6.9, T + 3.5, back - 0.16, 0.10, 0.10, lin(0x46382f), 8);
    if (day) { cafeSet(S, -5.2, 5.6, T, [lin(0x2f8f78), cream], 21); cafeSet(S, 4.6, 5.6, T, [lin(0x2f8f78), cream], 33); cafeSet(S, 6.1, 3.9, T, [cream], 14, false); cafeSet(S, -6.2, 3.7, T, [cream], 17, false); }
    else { chairs(-5.5, 5.6, 5, lin(0x554331)); chairs(-4.8, 5.8, 4, lin(0x554331)); chairs(4.6, 5.9, 5, lin(0x554331)); cafeSet(S, 6.0, 4.6, T, [cream], 21, false); cafeSet(S, -6.2, 3.7, T, [cream], 14, false); }
    if (!day) for (const [x, z] of [[3.5, 5.6], [5.4, 6.3]]) { S.tube(x, T, z, x, T + 0.05, z, 0.26, 0.24, conc, 12); S.tube(x, T, z, x, T + 1.3, z, 0.025, 0.025, C.wood, 6); S.tube(x, T + 0.95, z, x, T + 2.5, z, 0.12, 0.03, mul(cream, 0.72), 9); }     // parasols, tied
    for (const s of [-1, 1]) planterBox(S, s > 0 ? hl - 0.72 : -hl + 0.22, 0.4, s > 0 ? hl - 0.22 : -hl + 0.72, 2.9, T, 0.42, mul(conc, 0.8), SCRUB, 40 + s);
    pot(-1.45, back - 0.5, 0.28, 0.46, day ? lin(0xc9714a) : mul(conc, 0.9), 0.42); if (day) { pot(1.45, back - 0.5, 0.28, 0.46, lin(0xc9714a), 0.42); posy(-1.45, T + 0.4, back - 0.5, 0.26); posy(1.45, T + 0.4, back - 0.5, 0.26); } else { S.box(1.0, T, back - 0.62, 1.62, T + 0.32, back - 0.2, lin(0x3a4a45), { bottom: true }); S.box(1.06, T + 0.32, back - 0.6, 1.58, T + 0.62, back - 0.22, lin(0x4c4030)); S.tube(1.72, T, back - 0.42, 1.92, T + 1.4, back - 0.1, 0.012, 0.012, C.wood, 5); }
    solid(-6, T, 5.3, -4.4, T + 1.2, 6.1); solid(4.2, T, 5.6, 5.0, T + 1.2, 6.2);
    out.own.push({ x0: -wx, x1: wx, z0: back, z1: back + 12, y0: top, y1: top + 3.4 * 2, kind: "stone", tint: day ? 0xf0e2c6 : 0xb3aa99, roof: 1 });
    solid(-wx, T, back, wx, top, back + 0.4);
  } else if (rung === 1) {
    // Somebody's balcony, in a house nobody has painted since they were a child.
    const wx = hl + 0.6, top = T + 3.6, wash = lin(day ? 0xffe3ac : 0x9f8c78);
    wallQ(-wx, T, wx, top, back, wash); S.box(-wx, top - 0.25, back - 0.26, wx, top, back + 0.1, cream, { bottom: true }); S.box(-wx, T, back - 0.05, wx, T + 0.3, back, mul(cream, 0.6));
    for (const x of [-5.4, 0, 5.4]) {
      S.box(x - 0.98, T, back - 0.06, x + 0.98, T + 2.72, back, cream); S.box(x - 1.1, T + 2.72, back - 0.22, x + 1.1, T + 2.84, back, cream, { bottom: true });
      opening(x, T + 0.02, 1.5, 2.45, back - 0.06, 2, lin(day ? 0xf4f1e8 : 0x9d9686), { bars: [0.3, 0.72], room: 4 });
      for (const s of [-1, 1]) { if (x === 5.4 && s === 1 && !day) continue; const a = x + s * 1.52, sh = lin(day ? 0x4d9484 : 0x47544c); S.box(a - 0.42, T + 0.05, back - 0.04, a + 0.42, T + 2.55, back, mul(sh, 0.4)); for (const q of [-0.42, 0.36]) S.box(a + q, T + 0.05, back - 0.07, a + q + 0.06, T + 2.55, back, sh); for (const q of [0.05, 1.25, 2.48]) S.box(a - 0.42, T + q, back - 0.07, a + 0.42, T + q + 0.07, back, sh, { bottom: true }); for (let i = 0; i < 22; i++) { const r = day ? 0.5 : R(); if (r < 0.10) continue; const d = r > 0.95 ? 0.05 : 0; S.quad([a + 0.36, T + 0.15 + i * 0.108 - d, back - 0.068], [a - 0.36, T + 0.15 + i * 0.108, back - 0.068], [a - 0.36, T + 0.235 + i * 0.108, back - 0.03], [a + 0.36, T + 0.235 + i * 0.108 - d, back - 0.03], mul(sh, day ? 0.95 : 0.8 + R() * 0.5)); } }
    }
    lampOn(2.7, T + 2.2, back, 0.5); if (day) S.tube(3.4, T, back - 0.07, 3.4, top, back - 0.07, 0.05, 0.05, cream, 8); else { ac(-2.75, T + 2.0, back); cable([[-hl, T + 2.95, back - 0.02], [-2.3, T + 2.92, back - 0.02], [-2.3, T + 2.4, back - 0.02]]); cable([[-hl, T + 2.99, back - 0.02], [hl, T + 2.97, back - 0.02]], 0.012); S.tube(3.4, T, back - 0.07, 3.4, top, back - 0.07, 0.05, 0.05, mul(rust, 0.9), 8); S.box(6.9, T + 1.1, back - 0.14, 7.3, T + 1.75, back, mul(C.ac, 0.7), { bottom: true }); }
    if (!day) { const f = new THREE.SphereGeometry(0.36, 14, 6, 0, Math.PI * 2, 0, 0.9); f.scale(1, 0.55, 1); f.rotateX(2.0); S.add(f, new THREE.Matrix4().makeTranslation(-hl + 0.42, T + 1.45, 1.2), mul(cream, 0.9)); f.dispose(); S.tube(-hl + 0.18, T + 0.6, 1.2, -hl + 0.36, T + 1.36, 1.2, 0.02, 0.02, iron, 5); }
    // A rack of washing nobody took in, a chair, a gas bottle, dead plants.
    { const x = -4.7, z = 4.3; for (const s of [-0.65, 0.65]) { S.tube(x + s, T, z - 0.3, x + s, T + 1.05, z + 0.25, 0.010, 0.010, plast, 4); S.tube(x + s, T, z + 0.3, x + s, T + 1.05, z - 0.25, 0.010, 0.010, plast, 4); } for (const q of [-0.25, -0.08, 0.08, 0.25]) S.tube(x - 0.65, T + 1.05, z + q, x + 0.65, T + 1.05, z + q, 0.005, 0.005, plast, 4); for (const [a, b, c, y, k] of [[-0.55, -0.1, -0.25, 0.55, day ? 0xf6f4ec : 0x9a9688], [0.05, 0.5, 0.08, 0.42, day ? 0x5b9ccc : 0x5b646c]]) for (const f of [1, -1]) S.quad([x + (f > 0 ? b : a), T + 1.05 - y, z + c + 0.03], [x + (f > 0 ? a : b), T + 1.05 - y, z + c + 0.02], [x + (f > 0 ? a : b), T + 1.055, z + c], [x + (f > 0 ? b : a), T + 1.055, z + c], lin(k)); solid(x - 0.7, T, z - 0.32, x + 0.7, T + 1.1, z + 0.32); }
    // (By day: the washing is clean, and every pot is in flower.)
    if (day) { const tc = lin(0xc9714a); chairs(4.1, 4.9, 1, lin(0x4d9484)); solid(3.85, T, 4.6, 4.35, T + 0.9, 5.2); pot(6.6, 6.4, 0.16, 0.34, tc); posy(6.6, T + 0.3, 6.4, 0.22); pot(-7.2, 3.0, 0.24, 0.4, tc); posy(-7.2, T + 0.36, 3.0, 0.32, 14); pot(-6.85, 3.45, 0.17, 0.3, lin(0x5b9ccc)); posy(-6.85, T + 0.26, 3.45, 0.22); pot(7.3, 3.2, 0.26, 0.42, tc, 0.36); posy(7.3, T + 0.38, 3.2, 0.24); for (const x of [-2.7, 0.2, 2.7]) { S.box(x - 0.34, T + 0.52, -0.33, x + 0.34, T + 0.68, -0.18, tc, { bottom: true }); for (let i = 0; i < 4; i++) posy(x - 0.26 + i * 0.17, T + 0.64, -0.25, 0.10, 4); } }
    else {
    chairs(4.1, 4.9, 1, mul(plast, 0.85)); solid(3.85, T, 4.6, 4.35, T + 0.9, 5.2); S.tube(6.6, T, 6.4, 6.6, T + 0.5, 6.4, 0.15, 0.15, lin(0x5b3a30), 14); S.ball(6.6, T + 0.5, 6.4, 0.15, lin(0x5b3a30), 12, 6, 0.6); S.tube(6.6, T + 0.55, 6.4, 6.6, T + 0.68, 6.4, 0.05, 0.05, iron, 8);
    pot(-7.2, 3.0, 0.24, 0.4, mul(conc, 0.8)); pot(-6.85, 3.45, 0.17, 0.3, lin(0x6b4636)); pot(7.3, 3.2, 0.26, 0.42, lin(0x6b4636), 0.36); grass(-7.35, 2.85, -7.05, 3.15, T + 0.4, 26, 0.55); grass(-6.95, 3.35, -6.75, 3.55, T + 0.3, 12, 0.3);
    S.box(5.0, T, 6.3, 5.5, T + 0.28, 6.7, lin(0x4c4030)); S.box(5.04, T + 0.28, 6.32, 5.46, T + 0.52, 6.68, lin(0x3a4a45)); S.tube(2.0, T, 6.75, 2.15, T + 1.35, 6.95, 0.012, 0.012, C.wood, 5); S.box(1.85, T, 6.62, 2.15, T + 0.1, 6.78, lin(0x5c5338));
    }
    for (const [px, pz, pr] of [[-7.0, 3.2, 0.4], [7.3, 3.2, 0.26], [6.6, 6.4, 0.16]]) solid(px - pr, T, pz - pr, px + pr, T + 0.7, pz + pr);
    // Cables slung across the street right under the edge.
    if (!day) for (const [a, b, s] of [[[-hl - 0.6, T - 0.42, -0.6], [9.5, T + 1.4, -34], 1.7], [[-hl - 0.6, T - 0.52, -0.6], [-16, T + 1.2, -34], 1.5], [[hl + 0.6, T - 0.4, -0.6], [-10, T + 1.6, -36], 1.9]]) hang(a, b, s, 0.012, low ? 10 : 20);
    out.own.push({ x0: -wx, x1: wx, z0: back, z1: back + 12, y0: top, y1: top + 3.4 * 2, kind: "plaster", tint: day ? 0xf0cb88 : 0xa58f78, roof: 1 }, { x0: -hl, x1: hl, z0: -0.36, z1: back + 2, y0: PAVE, y1: T - 0.24, kind: "shop", tint: day ? 0xf4ecdc : 0xa8a08f });
    solid(-wx, T, back, wx, top, back + 0.4);
  } else if (rung === 2) {
    // Tenth floor: a terrace shut for repairs, furniture under sheets.
    // (By day it is open: sofas, a canvas roof, planters in flower.)
    const top = T + 3.3, frame = lin(day ? 0x5a666c : 0x3a3f42), post = day ? lin(0xf2efe6) : mul(rust, 0.9);
    wallQ(-hl, T, hl, top, back, mul(conc, 1.05)); for (const x of [-7.4, -2.5, 2.5, 7.4]) opening(x, T + 0.03, 4.3, 2.6, back, 2, frame, { room: 5.2, f: 0.06, shut: x === 7.4 && !day ? 0.55 : 0 });
    for (let i = 0; i < 6; i++) { const x = -8.6 + i * 3.44; S.box(x - 0.05, T + 2.74, 4.36, x + 0.05, T + 2.84, back, post, { bottom: true }); over(x - 0.06, T + 2.7, 4.3, x + 0.06, T + 2.9, back); }
    for (const x of [-8.6, 8.6]) { S.box(x - 0.05, T, 4.37, x + 0.05, T + 2.74, 4.47, post); solid(x - 0.07, T, 4.35, x + 0.07, T + 2.72, 4.49); } S.box(-8.7, T + 2.74, 4.36, 8.7, T + 2.88, 4.48, post, { bottom: true }); over(-8.7, T + 2.68, 4.3, 8.7, T + 2.92, 4.54); for (const z of [5.7, 7.1]) S.box(-8.6, T + 2.84, z, 8.6, T + 2.88, z + 0.05, post, { bottom: true });
    for (const [a, b, z0, z1] of [[-8.5, -5.2, 4.5, 8.5], [-5.1, -1.8, 5.8, 8.5], [5.2, 8.5, 4.5, 7.1]]) { S.quad([a, T + 2.90, z1], [b, T + 2.90, z1], [b, T + 2.90, z0], [a, T + 2.90, z0], tarp, null, [0, 1, 0]); S.quad([a, T + 2.895, z0], [b, T + 2.895, z0], [b, T + 2.895, z1], [a, T + 2.895, z1], mul(tarp, 0.6), null, [0, -1, 0]); }
    // Furniture under tarpaulins. The sheet hangs in folds.
    for (const [x0, z0, x1, z1, h] of [[-7.6, 6.3, -5.0, 7.7, 0.82], [5.0, 5.6, 6.5, 7.6, 0.74]]) {
      if (day) {
        const teak = C.wood, cu = lin(0x4f9aa8), n = Math.round((x1 - x0) / 0.85), cw = (x1 - x0 - 0.24) / n;
        S.box(x0, T + 0.08, z0, x1, T + 0.26, z1, teak, { bottom: true }); S.box(x0, T + 0.26, z1 - 0.12, x1, T + h, z1, teak); for (const x of [x0, x1 - 0.12]) S.box(x, T + 0.26, z0, x + 0.12, T + 0.56, z1, teak);
        for (let i = 0; i < n; i++) { const a = x0 + 0.12 + i * cw; S.box(a + 0.015, T + 0.26, z0 + 0.03, a + cw - 0.015, T + 0.42, z1 - 0.32, cream); S.box(a + 0.015, T + 0.42, z1 - 0.32, a + cw - 0.015, T + h + 0.02, z1 - 0.12, cream); if (i % 2 === 0) S.box(a + 0.16, T + 0.43, z1 - 0.44, a + 0.54, T + 0.78, z1 - 0.32, [cu, lin(0xf0b840)][(i / 2 | 0) % 2]); }
        solid(x0, T, z0, x1, T + h, z1); continue;
      }
      const w = x1 - x0, d = z1 - z0, g = new THREE.PlaneGeometry(1, 1, low ? 16 : 34, low ? 12 : 26), p = g.attributes.position, sm = (v) => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
      for (let i = 0; i < p.count; i++) { const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5, ex = Math.min(u, 1 - u) * w, ez = Math.min(v, 1 - v) * d, e = sm(ex / 0.16) * sm(ez / 0.16), fold = Math.sin((ex < ez ? v * d : u * w) * 21 + Math.sin(u * 9) * 1.4) * 0.035 * (1 - e) + Math.sin(u * 7 + v * 5) * 0.03 * e, seat = 1 - 0.38 * sm((v - 0.34) / 0.08) * sm((0.96 - v) / 0.1); p.setXYZ(i, x0 + u * w + fold, T + 0.015 + e * h * seat + fold * 0.5, z1 - v * d + fold); }
      g.computeVertexNormals(); S.add(g, new THREE.Matrix4(), tarp); g.dispose(); solid(x0, T, z0, x1, T + h, z1);
    }
    if (day) { pot(-3.55, 7.4, 0.3, 0.5, lin(0xc9714a), 0.42); posy(-3.55, T + 0.44, 7.4, 0.28); } else chairs(-3.6, 7.4, 6, mul(plast, 0.7)); solid(-3.9, T, 7.1, -3.2, T + 1.2, 7.7); ac(0, T + 0.14, 8.45, 1.1); solid(-0.5, T, 8.0, 0.5, T + 0.85, 8.6);
    for (const s of [-1, 1]) { const a = s > 0 ? hl - 0.85 : -hl + 0.25; S.box(a, T, 1.7, a + 0.6, T + 0.46, 4.0, mul(conc, 0.8), { topCol: C.soil, lowCol: mul(conc, day ? 0.75 : 0.5) }); if (day) for (let i = 0; i < 6; i++) posy(a + 0.3, T + 0.42, 1.95 + i * 0.36, 0.26, 8); else grass(a + 0.05, 1.75, a + 0.55, 3.95, T + 0.46, low ? 60 : 150, 0.62); solid(a, T, 1.7, a + 0.6, T + 0.6, 4.0); }
    if (day) { S.tube(-6.3, T, 5.5, -6.3, T + 0.34, 5.5, 0.04, 0.04, iron, 8); S.tube(-6.3, T + 0.34, 5.5, -6.3, T + 0.38, 5.5, 0.42, 0.42, C.wood, 20); posy(-6.3, T + 0.38, 5.5, 0.12, 5); }
    else { S.tube(3.2, T, 7.9, 3.2, T + 0.42, 7.9, 0.13, 0.16, mul(galv, 0.6), 12); { const p = new THREE.CatmullRomCurve3([[-1.2, 8.3], [-1.6, 6.8], [-0.9, 5.9], [-2.4, 5.2], [-4.6, 5.6]].map(([x, z]) => new THREE.Vector3(x, T + 0.012, z))).getPoints(34); cable(p.map((v) => [v.x, v.y, v.z]), 0.011); } }
    out.own.push({ x0: -hl, x1: hl, z0: gz + 0.12, z1: 21, y0: PAVE, y1: T - 0.32, kind: "plaster", tint: day ? 0xf2e2c4 : 0xaaa294 }, { x0: -hl, x1: hl, z0: back, z1: 21, y0: top, y1: top + 3.4 * 7, kind: "plaster", tint: day ? 0xf2e2c4 : 0xaaa294, roof: 1 });
    solid(-hl, T, back, hl, top, back + 0.4);
  } else if (rung === 3) {
    // The roof: felt, plant, a mast. The grating out over the street is for
    // whoever services the façade; there is nothing here meant for visitors.
    const par = conc, house = lin(day ? 0xf0e4cc : 0x86807a), sx = -7.4;
    for (const s of [-1, 1]) { const x = s * (hl - 0.18); S.box(x - 0.18, T, 7.0, x + 0.18, T + 1.05, back, par); S.box(x - 0.24, T + 1.05, 7.0, x + 0.24, T + 1.13, back, mul(par, 0.9), { bottom: true }); } S.box(-hl, T, back - 0.36, hl, T + 1.05, back, par); S.box(-hl, T + 1.05, back - 0.42, hl, T + 1.13, back + 0.06, mul(par, 0.9), { bottom: true });
    // Stair head: the door you came up through, its lamp and its sign.
    wallQ(sx - 1.7, T, sx + 1.7, T + 2.85, 8.4, house, 1.6); S.box(sx - 1.7, T, 8.41, sx + 1.7, T + 2.85, 12, house); S.box(sx - 1.9, T + 2.85, 8.15, sx + 1.9, T + 3.0, 12.2, mul(par, 0.7), { bottom: true });
    S.box(sx - 0.56, T, 8.32, sx + 0.56, T + 2.16, 8.41, mul(iron, 1.6)); S.box(sx - 0.46, T + 0.02, 8.29, sx + 0.46, T + 2.06, 8.33, lin(day ? 0x3f8f78 : 0x4d5a58)); S.box(sx - 0.44, T + 0.03, 8.284, sx + 0.44, T + 0.30, 8.292, mul(galv, 0.7)); S.box(sx + 0.3, T + 0.98, 8.2, sx + 0.38, T + 1.02, 8.3, steel);
    lampOn(sx - 1.05, T + 2.2, 8.4); S.box(sx - 0.75, T, 7.7, sx + 0.75, T + 0.05, 8.3, mul(conc, 0.6)); over(sx - 1.9, T + 2.8, 8.1, sx + 1.9, T + 3.05, 12.2);
    // Air handlers, a duct, the water tank on its legs, pipes, vents, cables.
    for (const [x, z] of [[1.6, 10.2], [4.2, 10.2]]) { S.box(x - 1, T + 0.18, z - 0.8, x + 1, T + 1.35, z + 0.8, mul(C.ac, 0.85), { bottom: true }); for (const q of [-0.8, 0.8]) S.box(x + q - 0.08, T, z - 0.7, x + q + 0.08, T + 0.18, z + 0.7, iron); S.tube(x, T + 1.35, z, x, T + 1.47, z, 0.58, 0.58, mul(steel, 0.7), 18); S.tube(x, T + 1.47, z, x, T + 1.475, z, 0.5, 0.5, C.dark, 18); for (let i = 0; i < 9; i++) S.box(x - 0.85, T + 0.32 + i * 0.1, z - 0.825, x + 0.85, T + 0.36 + i * 0.1, z - 0.79, mul(C.ac, 0.45), { bottom: true }); }
    M.box(5.2, T + 0.5, 9.9, 8.2, T + 1.05, 10.5, mul(steel, 0.8), { bottom: true }); for (const x of [5.9, 6.9]) M.box(x, T + 0.46, 9.86, x + 0.05, T + 1.09, 10.54, steel);
    { const x = 8.9, z = 12.2; for (const a of [-1.05, 1.05]) for (const b of [-1.05, 1.05]) S.tube(x + a, T, z + b, x + a * 0.9, T + 2.1, z + b * 0.9, 0.07, 0.07, iron, 6); S.box(x - 1.3, T + 2.05, z - 1.3, x + 1.3, T + 2.2, z + 1.3, C.wood, { bottom: true }); S.tube(x, T + 2.2, z, x, T + 4.9, z, 1.45, 1.4, C.tank, 22); for (const y of [2.5, 3.2, 3.9, 4.6]) S.tube(x, T + y, z, x, T + y + 0.06, z, 1.47, 1.47, iron, 22); S.tube(x, T + 4.9, z, x, T + 5.9, z, 1.6, 0.06, mul(C.tank, 0.7), 22); }
    for (const [x, z, h, r] of [[-3.1, 7.6, 0.7, 0.09], [-2.7, 7.9, 0.45, 0.06], [7.9, 6.4, 0.8, 0.11], [-10.8, 5.2, 0.55, 0.08]]) { S.tube(x, T, z, x, T + h, z, r, r, mul(galv, 0.7), 10); S.tube(x, T + h + 0.04, z, x, T + h + 0.12, z, r * 1.8, r * 0.4, mul(galv, 0.6), 10); S.tube(x, T, z, x, T + 0.03, z, r * 2, r * 1.8, C.dark, 10); solid(x - r, T, z - r, x + r, T + h, z + r); }
    for (const [z, y] of [[6.2, 0.10], [6.36, 0.12]]) S.tube(-hl + 0.4, T + y, z, 3.6, T + y, z, 0.045, 0.045, mul(galv, 0.55), 8); for (let x = -hl + 1; x < 3.6; x += 1.8) S.box(x - 0.08, T, 6.1, x + 0.08, T + 0.07, 6.46, conc);
    S.tube(-10.6, T, 9.2, -10.6, T + 6.5, 9.2, 0.07, 0.03, C.steel, 6); for (const y of [3.4, 4.4, 5.2]) S.box(-11.2, T + y, 9.18, -10.0, T + y + 0.03, 9.21, C.steel); hang([-10.6, T + 6.2, 9.2], [-hl + 0.2, T + 1.1, 7.1], 0.15, 0.006, 6); hang([-10.6, T + 6.2, 9.2], [-6.0, T + 3.0, 10.6], 0.15, 0.006, 6);
    // A scaffold frame at the edge, what is left of its sheeting still on it.
    // (By day a small white pergola stands there instead, on the same feet.)
    if (day) {
      const wh = lin(0xf6f3ea); for (const x of [4.6, 6.7]) { for (const z of [1.9, 2.9]) S.box(x - 0.05, T, z - 0.05, x + 0.05, T + 2.0, z + 0.05, wh); S.box(x - 0.04, T + 1.98, 1.72, x + 0.04, T + 2.08, 3.08, wh, { bottom: true }); planterBox(S, x - 0.1, 1.98, x + 0.1, 2.82, T, 0.34, lin(0xc9714a), BLOOM, 50 + x); }
      for (let i = 0; i < 9; i++) S.box(4.32, T + 2.08, 1.76 + i * 0.155, 6.98, T + 2.14, 1.80 + i * 0.155, wh, { bottom: true });
    } else {
    for (const x of [4.6, 6.7]) for (const z of [1.9, 2.9]) { S.tube(x, T, z, x, T + 3.9, z, 0.024, 0.024, galv, 8); S.box(x - 0.08, T, z - 0.08, x + 0.08, T + 0.02, z + 0.08, C.wood); } for (const y of [1.0, 2.0, 3.7]) { for (const z of [1.9, 2.9]) S.tube(4.4, T + y, z, 6.9, T + y, z, 0.022, 0.022, galv, 7); for (const x of [4.6, 6.7]) S.tube(x, T + y + 0.05, 1.7, x, T + y + 0.05, 3.1, 0.022, 0.022, galv, 7); } S.tube(4.6, T + 0.1, 2.93, 6.7, T + 2.0, 2.93, 0.02, 0.02, rust, 6); for (let i = 0; i < 4; i++) S.box(4.3, T + 2.07, 1.92 + i * 0.245, 7.0, T + 2.11, 2.15 + i * 0.245, mul(C.wood, 0.8 + R() * 0.4), { bottom: true });
    }
    solid(4.5, T, 1.85, 4.7, T + 2.1, 2.95); solid(6.6, T, 1.85, 6.8, T + 2.1, 2.95); over(4.3, T + 1.95, 1.7, 7.0, T + 2.2, 3.1);
    // The line you are not meant to cross, nearly walked away.
    if (day) S.box(-hl + 0.4, T, 1.76, hl - 0.4, T + 0.004, 1.86, lin(0xf2c230)); else for (let x = -hl + 0.6; x < hl - 0.4; x += 0.34) if (R() > 0.16) S.quad([x, T + 0.004, 1.86], [x + 0.30 * (0.6 + R() * 0.5), T + 0.004, 1.86], [x + 0.30, T + 0.004, 1.76], [x, T + 0.004, 1.76], mul(lin(0x8a7434), 0.6 + R() * 0.5), null, [0, 1, 0]);
    if (!day) for (let i = 0; i < 5; i++) { const t = new THREE.TorusGeometry(0.24 - i * 0.012, 0.014, 5, 20); t.rotateX(Math.PI / 2); S.add(t, new THREE.Matrix4().makeTranslation(-4.2 + (R() - 0.5) * 0.03, T + 0.016 + i * 0.024, 3.4), lin(0x7c745c)); t.dispose(); }
    out.own.push({ x0: -hl, x1: hl, z0: gz + 0.12, z1: back, y0: PAVE, y1: T - 0.32, kind: "stone", tint: day ? 0xf0e4cc : 0xa1978a });
    out.sign = [sx, T + 2.42, 8.33];
    solid(sx - 1.7, T, 8.4, sx + 1.7, T + 3, 12); solid(0.6, T, 9.4, 5.2, T + 1.5, 11);
  } else {
    // The skywalk after closing: half the lights off, the lifts behind you.
    const top = T + 4.2, fin = bronze;
    opening(0, T + 0.02, platLen - 0.6, 3.75, back, 14, fin, { room: 9.5, f: 0.08, bars: [0.72], u: 0.1 }); for (let i = 0; i <= 14; i++) { const x = -hl + 0.3 + (platLen - 0.6) * i / 14; S.box(x - 0.04, T, back - 0.42, x + 0.04, T + 3.8, back - 0.1, fin); }
    S.box(-hl, T + 3.8, 4.9, hl, T + 4.05, back + 0.2, lin(day ? 0xe6e2da : 0x2b2927), { bottom: true, lowCol: lin(day ? 0xf0ece4 : 0x35312c) }); over(-hl, T + 3.74, 4.85, hl, T + 4.1, back); for (let i = 0; i < 9; i++) { if (i % 4 === 2 && !day) continue; const x = -hl + 1.6 + i * (platLen - 3.2) / 8; E.quad([x - 0.4, T + 3.79, 5.5], [x + 0.4, T + 3.79, 5.5], [x + 0.4, T + 3.79, 5.55], [x - 0.4, T + 3.79, 5.55], mul([1, 0.82, 0.60], 1.7), null, [0, -1, 0]); }
    // A thread of light along the lip of the glass, dead in two places.
    if (!day) for (const [a, b] of [[-hl, -4.9], [-3.6, 5.2], [6.4, hl]]) E.box(a, T, gz + 0.02, b, T + 0.010, gz + 0.034, mul([1, 0.76, 0.48], 1.2));
    // Strips down the tower's front: four lines running together at the street.
    if (!day) for (const x of [-7.7, -2.6, 2.6, 7.7]) { let y = T - 1.4; while (y > 4) { const n = Math.max(3, y - 13.6); if (R() > 0.12) E.box(x - 0.03, n + 0.3, gz - 0.03, x + 0.03, y, gz + 0.02, mul([0.72, 0.84, 1], 0.16 + 0.26 * (y / T)), { noTop: true }); y = n; } }
    if (!day) E.ball(-hl + 0.6, T - 0.8, 0.4, 0.07, [2.6, 0.16, 0.08], 8, 6); S.box(-hl + 0.5, T - 0.74, 0.3, -hl + 0.7, T - 0.3, 0.5, iron);
    for (const s of [-1, 1]) {                                          // coin viewers, and low benches
      const x = s * 7.2, z = 2.6, m = lin(day ? 0x2f7f9c : 0x62696f); M.tube(x, T, z, x, T + 0.04, z, 0.2, 0.2, m, 16); M.tube(x, T, z, x, T + 1.12, z, 0.06, 0.05, m, 10); M.tube(x, T + 1.08, z, x, T + 1.2, z, 0.1, 0.08, m, 12); for (const q of [-0.08, 0.08]) { M.tube(x + q, T + 1.3, z + 0.17, x + q, T + 1.27, z - 0.22, 0.06, 0.078, m, 12); S.tube(x + q, T + 1.27, z - 0.215, x + q, T + 1.2695, z - 0.225, 0.062, 0.062, C.dark, 12); } M.box(x - 0.14, T + 1.17, z - 0.1, x + 0.14, T + 1.38, z + 0.12, m, { bottom: true });
      solid(x - 0.2, T, z - 0.2, x + 0.2, T + 1.4, z + 0.2);
      for (let i = 0; i < 4; i++) S.box(s * 4.6 - 1.1, T + 0.38, 6.4 + i * 0.125, s * 4.6 + 1.1, T + 0.43, 6.5 + i * 0.125, mul(C.wood, 0.8 + R() * 0.3), { bottom: true }); for (const q of [-0.9, 0.9]) S.box(s * 4.6 + q - 0.04, T, 6.45, s * 4.6 + q + 0.04, T + 0.38, 6.85, iron);
      solid(s * 4.6 - 1.1, T, 6.4, s * 4.6 + 1.1, T + 0.44, 6.9);
    }
    if (day) { pot(9.3, 6.6, 0.2, 0.44, lin(0xf2efe6), 0.4); posy(9.3, T + 0.4, 6.6, 0.18); } else S.tube(9.3, T, 6.6, 9.3, T + 0.7, 6.6, 0.16, 0.18, mul(galv, 0.5), 14); solid(9.1, T, 6.4, 9.5, T + 0.7, 6.8);
    out.own.push({ x0: -hl, x1: hl, z0: gz + 0.12, z1: 28, y0: PAVE, y1: T - 0.3, kind: "glass", tint: day ? 0xb6d2e2 : 0x7c8d98 }, { x0: -hl, x1: hl, z0: back + 0.2, z1: 28, y0: top, y1: top + 3.4 * 6, kind: "glass", tint: day ? 0xb6d2e2 : 0x7c8d98, roof: 1 });
    solid(-hl, T, back, hl, top, back + 0.4);
  }

  // --- the lantern's crane: a swan neck off the edge, so the flame hangs over the drop ---
  const lx = -0.78, lz = -2.9, ly = T + 2.16, px = -1.75, pz = -0.62;
  {
    const crane = ironwork ? iron : lin(0x2f3336), pts = [[px, T - 0.5, pz], [px, T + 1.2, pz], [px, T + 2.05, pz - 0.03], [px + 0.12, T + 2.36, pz - 0.34], [px + 0.4, T + 2.48, pz - 0.98], [px + 0.76, T + 2.44, pz - 1.72], [lx, T + 2.34, lz + 0.05], [lx, T + 2.24, lz]].map((p) => new THREE.Vector3(...p));
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "centripetal"), low ? 24 : 44, 0.0125, 6); S.add(g, new THREE.Matrix4(), crane); g.dispose();
    const br = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[px, T + 1.5, pz], [px + 0.05, T + 1.95, pz - 0.28], [px + 0.2, T + 2.16, pz - 0.66], [px + 0.42, T + 2.47, pz - 1.0]].map((p) => new THREE.Vector3(...p))), 16, 0.0075, 5); S.add(br, new THREE.Matrix4(), crane); br.dispose();
    const ring = new THREE.TorusGeometry(0.022, 0.006, 5, 12); S.add(ring, new THREE.Matrix4().makeTranslation(lx, ly + 0.05, lz), crane); ring.dispose();
    for (const y of [T - 0.42, T - 0.12]) S.box(px - 0.05, y, pz - 0.03, px + 0.05, y + 0.07, -0.5, crane, { bottom: true });
  }
  out.lantern = { x: lx, y: ly, z: lz, mount: "hook", ry: 0.5, scale: 1.15, maxI: day ? 0.45 : [0.5, 0.45, 0.6, 0.85, 0.7][rung] };

  // --- what shows the wind ---
  // Loose ends: they hang, and stand straight out when a gust blows, which on
  // the roof is when to lean.
  const cloth = (len, hgt, x, y, z, col, o = {}) => {
    const nx = low ? 12 : 22, g = new THREE.PlaneGeometry(len, hgt, nx, hgt > 0.2 ? 6 : 1); g.translate(len / 2, 0, 0);
    if (o.torn) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = p.getX(i) / len, row = (i / (nx + 1)) | 0; if (k > 0.3) p.setX(i, p.getX(i) * (1 - o.torn * (0.5 + 0.5 * Math.sin(row * 5.1 + len * 9)) * (k - 0.3) / 0.7)); } }
    const m = new THREE.MeshStandardMaterial(Object.assign({ color: col, side: THREE.DoubleSide, roughness: 0.62 }, o.mat));
    m.onBeforeCompile = (s) => { s.uniforms.uT = uT; s.uniforms.uG = uGust; s.uniforms.uL = { value: len }; s.uniforms.uS = { value: x * 3.1 + y }; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT, uG, uL, uS;").replace("#include <begin_vertex>", `#include <begin_vertex>
      { float k = position.x / uL, g = clamp(uG, 0., 1.), dr = mix(1.35, .10, g); transformed.x = position.x * cos(dr * (.6 + .4 * k)); transformed.y -= position.x * sin(dr) * mix(.92, .25, g); transformed.z += (sin(k * 7. - uT * mix(2.4, 15., g) + uS) * .13 + sin(k * 17. - uT * mix(4., 27., g) + position.y * 5.) * .035 * g) * k * uL; }`);
      // Thin film right against the lens is a grey board (the camera behind you, when you turn at the rail, hangs out where it flies).
      s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.a *= smoothstep(.7, 1.5, length(vViewPosition));"); };
    m.customProgramCacheKey = () => "cloth";
    const f = add(g, m, 1, 1); f.position.set(x, y, z); if (o.ry) f.rotation.y = o.ry; f.userData.noPick = true;
  };
  const poly = { transparent: true, opacity: 0.72, roughness: 0.35 };
  // On the crane, in plain view from the rail: the tail of the rope the lantern
  // was hauled up on, and a rag of sheeting that blew into it and stayed.
  if (rung >= 2 && !day) { cloth(0.5, 0.016, lx + 0.01, ly + 0.14, lz + 0.02, 0x6f6a5c); cloth(0.62, 0.05, px + 0.62, T + 2.45, pz - 1.36, 0x7d807c, { torn: 0.8, mat: poly }); }
  over(px - 0.06, T - 0.4, pz - 0.06, px + 0.06, T + 2.1, pz + 0.06);
  // (By day: bright ribbons on the terrace, a flag on the roof.)
  if (rung === 2 && day) [[-5.15, 0xe0566a], [-1.7, 0xf2c230], [1.7, 0x4f9aa8], [5.2, 0xf08a4a]].forEach(([x, c]) => cloth(0.7, 0.07, x, T + 2.7, 4.34, c));
  if (rung === 2 && !day) { cloth(1.5, 0.9, -5.15, T + 2.42, 4.42, 0x9aa19f, { torn: 0.5, mat: poly }); cloth(1.1, 0.5, 1.6, T + 2.62, 4.42, 0x7d8784, { torn: 0.6, mat: poly }); }
  if (rung === 3) {
    const fx = 2.9; S.tube(fx, T - 0.3, -0.62, fx, T + 3.3, -0.62, 0.024, 0.024, galv, 8); for (const y of [0.4, 0.9]) S.box(fx - 0.04, T + y - 0.03, -0.66, fx + 0.04, T + y + 0.03, -0.38, day ? galv : rust, { bottom: true }); over(fx - 0.06, T - 0.3, -0.68, fx + 0.06, T + 3.3, -0.56);
    if (day) { cloth(1.35, 0.36, fx + 0.02, T + 3.02, -0.62, 0xf07a3a); cloth(1.35, 0.36, fx + 0.02, T + 2.66, -0.62, 0xf6f3ea); }
    else { cloth(1.35, 0.8, fx + 0.02, T + 2.78, -0.62, 0xa5a9a6, { torn: 0.55, mat: poly }); cloth(0.9, 0.05, fx + 0.02, T + 1.95, -0.62, 0x8b8574); cloth(1.9, 1.4, 6.72, T + 2.95, 1.9, 0x9ba19f, { torn: 0.5, mat: poly }); }
  }

  // --- meshes ---
  const FT = rung === 2 ? null : floorTex(["flag", "tile", 0, "felt", "granite"][rung], day), PL = rung === 2 ? makePlankMaps() : null;
  const dm = rung === 2 ? { map: PL.albedo, normalMap: PL.normal, roughnessMap: PL.roughness, roughness: 1, color: day ? 0xf2dcbc : 0x9d9a94 } : { map: FT.map, normalMap: FT.normal, normalScale: new THREE.Vector2(0.9, 0.9), roughness: [0.82, 0.66, 1, 0.9, 0.5][rung] };
  // (Boards out in the rain go silver: most of the wood's own colour is gone.)
  add(D.build(), worn(dm, H, noise, { key: rung === 2 ? "boards" : "deck", pud: [0.95, 0.5, 0.35, 1, 0.9][rung], map: rung === 2 && !day ? "diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.32, .54, .14))) * vec3(1.02, 1., .96), diffuseColor.rgb, .38);" : "" }), 1, 1);
  add(S.build(), worn({ roughness: 0.8, side: day ? THREE.FrontSide : THREE.DoubleSide }, H, noise, { key: "solid", rust: 0.24, pud: 0.6 }), 1, 1);
  if (M.nv) add(M.build(), worn({ roughness: 0.46, metalness: 0.6 }, H, noise, { key: "metal", rust: 0.42 }), 1, 1);
  if (W.nv) { const t = makePlasterMaps(); add(W.build(), worn({ map: t.albedo, normalMap: t.normal, roughness: 0.92 }, H, noise, { key: "wall", run: 0.5, bare: [0.36, 0.47, 0.30, 0.43, 0][rung] }), 1, 1); }
  if (I.nv) { const k = day ? 0.95 : 0.55 + night * 1.7; add(I.build(), new THREE.MeshBasicMaterial({ map: interiorTex(["cafe", "home", "office", "home", "lobby"][rung], day).map, color: new THREE.Color(k, k, k) })).userData.noPick = true; }
  if (E.nv) { const m = add(E.build(), new THREE.MeshBasicMaterial({ vertexColors: true })); m.userData.noPick = m.userData.ssaoSkip = true; }
  const PT = G.nv ? paneTex(H.wet > 0.5, day) : null, clear = (o) => Object.assign({ transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.06, metalness: 0, envMapIntensity: 1.15, vertexColors: false }, o);
  if (G.nv) { const m = add(G.build(), worn(clear({ map: PT.map, normalMap: PT.normal, normalScale: new THREE.Vector2(0.55, 0.55) }), { wet: 0 }, noise, { key: "pane", frag: GLASS_FRAG }), 0, 0, 2); m.userData.noPick = m.userData.ssaoSkip = true; }
  // The windows behind you mostly give you back the sky and the far side of the square.
  if (K.nv) { const m = add(K.build(), worn(clear({ color: 0x20262a, opacity: 0.16, envMapIntensity: 1.5 }), { wet: 0 }, noise, { key: "win", frag: GLASS_FRAG }), 0, 0, 2); m.userData.noPick = m.userData.ssaoSkip = true; }
  if (N.nv) { const m = add(N.build(), worn({ transparent: true, depthWrite: false, roughness: 0.5, metalness: 0.55 }, H, noise, { key: "grate", rust: 0.36, map: GRATE_FRAG }), 0, 1, 1); m.userData.ssaoSkip = true; }
  if (rung === 4 && !day) { const m = add(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshStandardMaterial({ map: crackTex().map, transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), 0, 0, 3); m.rotation.x = -Math.PI / 2; m.position.set(0.62, T + 0.002, 0.55); m.userData.noPick = m.userData.ssaoSkip = true; }
  // The rest of the building stands between you and the sun: a plain box that
  // only the shadow map sees (the city's own shadows are baked, see city.js).
  for (const o of out.own) if (o.y1 > T + 1) { const g = new THREE.BoxGeometry(Math.min(60, o.x1 - o.x0), o.y1 - o.y0, o.z1 - o.z0 - 0.06), m = add(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), 1, 0); m.position.set((o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2, (o.z0 + o.z1) / 2 + 0.03); m.userData.noPick = m.userData.ssaoSkip = true; }
  // Two warm lamps at most; by day they are only a hint.
  const lamp = (x, y, z, i, d) => { const l = new THREE.PointLight(0xffc896, i, d, 1.7); l.position.set(x, y, z); l.userData.noContextGrade = true; scene.add(l); };
  if (day) return out;
  if (rung === 0) lamp(-1.75, T + 2.2, 6.4, 1.1, 6);
  if (rung === 3) lamp(-8.4, T + 2.1, 7.9, 5, 8); if (rung === 4) { lamp(-5, T + 3.2, 4.8, 30, 20); lamp(5, T + 3.2, 4.8, 30, 20); }
  return out;
}

function setupHeights(scene, camera, level, levelIdx, ctx) {
  const h = level.height;            // 0..1 (drives platform size, wind, sway)
  const rung = Math.max(0, Math.min(4, levelIdx || 0));
  // The real drop below your feet, per rung: ledge → balcony → tenth-floor
  // terrace → rooftop → glass skywalk.
  const DROP = [0.6, 3.4, 31, 92, 165][rung];
  const cameraY = 1.6 + DROP;        // eye height above the street
  // Street level is y = 0 (the camera goes up, not the ground down); the
  // pavements and the square stand a kerb higher, and coins land on those.
  const groundY = PAVE;
  const quality = sceneQuality(), low = quality === "low";

  const platLen = 14 + h * 14;          // walking corridor along the edge
  const platDepth = 4 + h * 4;          // how far back you can go
  const halfLen = platLen / 2;
  const platTopY = cameraY - 1.475;
  // From the tenth floor up, the front strip of the floor is glass: walk onto
  // it and the street is straight down between your feet.
  const hasGlass = h >= 0.45;
  // On the roof it is a steel grating instead: you see through that too.
  const glassDepth = hasGlass ? (rung === 4 ? 2.5 : 1.8) : 0, grating = rung === 3;

  // ---------- Hour, sky, light ----------
  // One record (hour of the rung + this visit's weather) colours the sky, the
  // haze, the reflections and the lamps, so they cannot disagree.
  const H = cityHour(rung, ctx), DAY = !!H.day;
  cityPaint(DAY);
  scene.background = new THREE.Color(H.hor[0], H.hor[1], H.hor[2]);
  const sky = buildSky(H);
  scene.add(sky);
  const sun = new THREE.DirectionalLight(new THREE.Color(...H.sunCol), H.sunI);
  // The city's shadows are baked once (city.bakeShadow). This map is kept for
  // the few metres round you, so it is fine enough for a handrail, a hand on
  // it and the folds of a shirt: spread over the whole town it had drawn those
  // 8 cm to the pixel, and left hard-edged scraps of sun on the shirt front.
  const shR = rung < 2 ? 9 : 7.5, shC = new THREE.Vector3(0, platTopY + 0.6, rung < 2 ? 0.4 : 1.6), shX = new THREE.Vector3(1, 0, 0), shA = new THREE.Vector3(), shB = new THREE.Vector3(), shP = new THREE.Vector3();
  shA.crossVectors(new THREE.Vector3(0, 1, 0), H.sunDir).normalize(); shB.crossVectors(H.sunDir, shA).normalize();
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(quality === "high" ? 2048 : 1024);
  Object.assign(sun.shadow.camera, { left: -shR, right: shR, top: shR, bottom: -shR, near: 1, far: 130 });
  sun.shadow.bias = low ? -0.0012 : -0.0004; sun.shadow.normalBias = 0.02;
  sun.userData.noContextGrade = true;
  // It walks along the edge with you, whole texels at a time, or it would crawl.
  const followSun = (x) => {
    const tx = 2 * shR / sun.shadow.mapSize.x; shP.copy(shC).addScaledVector(shX, x);
    const a = shP.dot(shA), b = shP.dot(shB);
    shP.addScaledVector(shA, Math.round(a / tx) * tx - a).addScaledVector(shB, Math.round(b / tx) * tx - b);
    sun.target.position.copy(shP); sun.position.copy(shP).addScaledVector(H.sunDir, 70);
  };
  followSun(0);
  const hemi = new THREE.HemisphereLight(new THREE.Color(...H.hemiS), new THREE.Color(...H.hemiG), H.hemiI);
  hemi.userData.noContextGrade = true;
  scene.add(sun, sun.target, hemi);

  // ---------- The city, and the place you stand ----------
  // At street level the terrace juts into the square itself; higher up a
  // pavement and a street lie directly under the rail, then the square.
  const offZ = rung < 2 ? 31 : 0;
  const uGust = { value: 0 }, uTime = { value: 0 };
  const perch = buildPerch(scene, { rung, H, T: platTopY, platLen, glassDepth, uT: uTime, uGust });
  const { railSegments, railPosts } = perch, collisionObjects = perch.solids;
  const city = buildCity({
    rung, hour: H, offsetZ: offZ, eye: cameraY, reach: [250, 270, 400, 560, 640][rung],
    own: perch.own, pots: perch.pots,
    row: rung < 2 ? { z0: perch.own[0].z0 - offZ, z1: perch.own[0].z1 - offZ, gap: perch.own[0].x1 } : null,
    reserve: rung < 2 ? null : [-halfLen - 1.5, -5, halfLen + 1.5, 30],
  });
  scene.add(city.group); cityPaint(false);
  const motes = buildMotes(H, low ? 40 : 90); if (rung > 0 && !DAY) scene.add(motes.mesh);
  const rain = H.rain ? buildRain((low ? 260 : 700) * (rung > 1 ? 1.6 : 1) | 0, rung > 1) : null; if (rain) scene.add(rain.mesh);
  // Looked at from the edge, the fountain is the thing you find far below.
  const fountain = city.fountain;

  // "ROOF ACCESS" over the stair-head door
  if (perch.sign) {
    const g = ctx2d(256, 64);
    g.fillStyle = "#24483c"; g.fillRect(0, 0, 256, 64); g.strokeStyle = "#e9e2d0"; g.lineWidth = 3; g.strokeRect(5, 5, 246, 54);
    g.fillStyle = "#f2ecdc";
    const faSign = !!(window.I18n && window.I18n.isRTL && window.I18n.isRTL());
    g.font = faSign ? "bold 26px Vazirmatn, Tahoma, sans-serif" : "bold 24px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    if (faSign) g.direction = "rtl";
    g.fillText(window.t("sc.h.roofSign", "ROOF ACCESS"), 128, 33);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.29), new THREE.MeshStandardMaterial({ map: asTex(g, true, false), roughness: 0.6 }));
    sign.position.set(...perch.sign); sign.rotation.y = Math.PI; sign.userData.noPick = true;
    scene.add(sign);
  }
  // The café terrace's dare: a lantern someone's child chalked below the edge.
  const chalkX = 0.55;
  if (rung === 0) {
    const chalk = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshStandardMaterial({ map: chalkTex().map, transparent: true, opacity: 0.72, color: 0xc9c4ba, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    chalk.rotation.x = -Math.PI / 2; chalk.position.set(chalkX, PAVE + 0.012, -1.5); chalk.receiveShadow = true; chalk.renderOrder = 1; chalk.userData.noPick = chalk.userData.ssaoSkip = true;
    scene.add(chalk);
  }
  // The balcony's: a small basin on the pavement, right where a coin lands.
  const basin = rung === 1 ? city.basin(1.4, -2.05) : null;

  // ---------- Goal ring: where to stand ----------
  // Fades once you reach it. Not on the glass rungs: the pane marks the zone.
  let goalZone = null;
  if (!hasGlass) {
    goalZone = new THREE.Mesh(
      new THREE.RingGeometry(0.34, 0.42, 56),
      new THREE.MeshBasicMaterial({ color: 0xffd79a, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false })
    );
    goalZone.rotation.x = -Math.PI / 2;
    goalZone.position.set(0, platTopY + 0.014, 0.30);
    goalZone.userData.noPick = goalZone.userData.ssaoSkip = true;
    scene.add(goalZone);
  }

  // Camera position + tilt — controls take over after this
  camera.fov = 62 + h * 8;
  // The street is a hundred times further off than the rail. With the usual
  // 2 cm near plane the depth buffer had no digits left for it, and kerbs and
  // road paint flickered through each other.
  camera.near = 0.05;
  camera.updateProjectionMatrix();

  // Fence-shake state: which segments are wobbling, and timer
  let shakeT = 0, railStill = true, _bakedFor = null;
  // Wind-gust state for chaotic (non-sinusoidal) sway, and a reusable vector
  // for driving the FP hands onto the real top rail.
  let _gustT = 0, _gustDur = 0, _gustPeak = 0, _gustDir = 1, _nextGust = 2;
  let _vertigoSm = 0;   // smoothed vertigo — raw value can step instantly
  const _railGrip = new THREE.Vector3();
  // Grip strength from last frame's posture pass — a held rail steadies the
  // body against the sway, and rail shakes only reach the head through it.
  let _gripSteady = 0;
  // Glass-skywalk underfoot edge-detect (first-crossing jolt fires once)
  let _wasOnGlass = false, _glassCrossed = false;
  const _glassDir = new THREE.Vector3();   // the camera's real gaze, for the look-down star
  const _toFountain = new THREE.Vector3(), _buf = new THREE.Vector2();
  // Auto-look-down animation state (driven by the "Look down" command button)
  let autoLookT = 0;
  let autoLookFrom = 0, autoLookTarget = 0;
  // "Walk to" animation state — user clicks "edge" / "back", camera position
  // smoothly lerps over a couple of seconds so the body visibly steps. The
  // walk amount is also fed into FPControls.moving so the legs cycle.
  let walkAnimT = 0;
  let walkAnimFrom = 0, walkAnimTo = 0;
  let _walkScriptPh = null;   // stride phase of the scripted walk (see the update loop)
  // "Lean over" animation — camera pitch drops AND z slides forward past the
  // bound for a held moment, then returns. The visceral peek-over.
  let leanT = 0;
  let leanFromPitch = 0;
  let leanFromZ = 0;
  // Where the lean comes back to: your spot if you leaned from the rail, the
  // rail if you pressed "Lean over" from further back — gliding a few metres
  // back afterwards read (to you and to the coach) as stepping away.
  let leanBackZ = 0;
  // 0..1 through the lean (ease out → hold → ease back): drives the camera
  // peek in first person and the avatar's hinge over the rail in third.
  let _leanEnv = 0;
  let storedActiveControls = null;

  const playerState = { pressingAgainstRail: 0, leanOffered: 0 };
  // Falling coins (one per "Drop a coin" press) — they tumble far below
  const coins = [];
  let coinDropAnim = null;   // pending hand-extend beat before the coin exists
  function spawnCoin(x, y, z) {
    // Bigger than life, or it is gone at once. (It leaves
    // the hand at its real size and grows as it falls away: see the fall below.)
    const r = DROP > 10 ? 0.14 : 0.035;
    const coin = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, r * 0.18, 18),
      new THREE.MeshStandardMaterial({ color: 0xe9c25a, metalness: 0.75, roughness: 0.28, emissive: 0x6a4a10, emissiveIntensity: 0.5 })
    );
    coin.position.set(x + (Math.random() - 0.5) * 0.05, y, Math.min(z, -0.5));   // always clear of the edge
    coin.userData = { noPick: true, vy: -1.5, vx: (Math.random() - 0.5) * 0.6, vz: -1 - Math.random() * 1.5,
                      spinX: (Math.random() - 0.5) * 6, spinZ: (Math.random() - 0.5) * 4,
                      landed: false, y0: y, eng: hCoach.engaged, fallT: 0, watchT: 0 };
    coin.scale.setScalar(DROP > 10 ? 0.17 : 0.4);
    scene.add(coin);
    coins.push(coin);
    // The low ledge's star: at the edge, a coin over it.
    if (rung === 0 && hCoach.engaged) hCoach.goalDone("coinEdge");
  }
  // Over the edge or not at all: from further back, or with your back to it,
  // the coin fell through the deck (and still paid the low ledge's star).
  const coinReady = (c) => c.position.z < 0.35 && Math.cos(c.yaw) > 0.45;
  function dropCoin(controls) {
    if (!coinReady(controls)) {
      try { window.PhobiaFX && window.PhobiaFX.contextPrompt && window.PhobiaFX.contextPrompt(
        window.t("sc.h.coinWalk", "Stand at the edge and face the drop — then let the coin go."), 3200, { ttl: 4000, reply: true }); } catch {}
      return false;
    }
    // The hand extends past the rail and opens BEFORE the coin exists — the
    // coin falls from the fingertips, not from a point under the camera.
    // Release point: ~0.4 m ahead of the face, 0.3 m below the eye line.
    const hx = controls.position.x - Math.sin(controls.yaw) * 0.4;
    const hz = controls.position.z - Math.cos(controls.yaw) * 0.4;
    const hy = controls.position.y - 0.3;
    if (coinDropAnim) return false;
    if (active?.hands) {
      coinDropAnim = { t: 0, pos: new THREE.Vector3(hx, hy, hz) };
      return true;
    }
    spawnCoin(hx, hy, hz);
    return true;
  }

  // Wire the heights command bar buttons. We re-query each tick of the bar
  // because the bar is rendered before this fires; a setTimeout(0) lets the
  // host's innerHTML settle first.
  function wireHeightsCommands() {
    const bar = document.querySelector('.scene-cmd-bar[data-scene="heights"]');
    if (!bar) return;
    bar.querySelectorAll("[data-cmd]").forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const c = storedActiveControls;
        if (!c) return;
        switch (btn.dataset.cmd) {
          case "edge":
            // Smoothly walk the user TO the edge. Animated over ~2.5 seconds
            // so the user feels the approach instead of teleporting — that
            // gradual closing of the distance is the actual exposure cue.
            walkAnimTo = (c.opts.bounds.minZ ?? -0.2) + 0.05;
            walkAnimT  = 1.0;
            walkAnimFrom = c.position.z;
            if (window.PhobiaVoice) window.PhobiaVoice.speak(window.t("sc.h.walk", "Walking to the edge. Notice your feet."));
            break;
          case "back":
            // Smoothly walk back to the safe zone behind the door.
            walkAnimTo = (c.opts.bounds.maxZ ?? 4) - 0.2;
            walkAnimT  = 1.0;
            walkAnimFrom = c.position.z;
            if (window.PhobiaVoice) window.PhobiaVoice.speak(window.t("sc.h.back", "Stepping back. Reset your breath."));
            break;
          case "lean":
            // Leaning over is done AT the railing (z = -0.4). Pressed from
            // the back of the platform it glided you 3–5 m to and over the
            // rail in about a second — past the fear-gait and the colliders
            // — and paid the lean star for a walk you never made. Within
            // ~0.6 m of the rail it leans; further back it says walk up first.
            if (leanT > 0) break;   // already leaning: a second tap used to start it over
            if (c.position.z + 0.4 > LEAN_REACH) {
              try { window.PhobiaFX && window.PhobiaFX.contextPrompt && window.PhobiaFX.contextPrompt(
                window.t("sc.h.leanWalk", "Walk up to the railing first — then lean over."), 3200, { ttl: 4000, reply: true }); } catch {}
              break;
            }
            hCoach.note("lean"); setTimeout(() => hSignal("pull"), 900);
            // Lean OVER the railing: the camera tips down + slides forward
            // past the edge for a held moment, then returns. This is the
            // visceral "I want to peek down / I could fall" sensation —
            // the visual brain reads the body weight pitching forward.
            leanT = 1.0;
            leanFromPitch = c.pitch;
            leanFromZ = c.position.z;
            leanBackZ = Math.min(leanFromZ, (c.opts.bounds.minZ ?? -0.2) + 0.45);
            if (window.PhobiaVoice) {
              window.PhobiaVoice.speak(window.t("sc.h.lean", "Leaning over. Hold the rail. Let yourself feel it. You are safe."));
            }
            break;
          case "lookdown":
            // Smoothly tilt the camera straight down for a few seconds, then return
            autoLookT = 1.0;
            autoLookFrom = c.pitch;
            autoLookTarget = -1.45;       // 83° below horizon
            if (window.PhobiaVoice) window.PhobiaVoice.speak(window.t("sc.h.down", "Looking down. The drop is real. So is the railing."));
            break;
          case "shake":
            shakeT = 1.0;
            hCoach.note("shake"); setTimeout(() => hSignal("rattle"), 700);
            // Steel clatter at the rail position — irregular 40–90 ms gaps so
            // the rattle doesn't loop like a sample.
            if (window.PhobiaAudio && window.PhobiaAudio.metalRattle) {
              let rd = 0;
              for (let i = 0; i < 6; i++) {
                rd += 40 + Math.random() * 50;
                setTimeout(() => window.PhobiaAudio.metalRattle(0.9,
                  { x: c.position.x, y: cameraY - 0.5, z: -0.4 }), rd);
              }
            }
            // A gripped rail transmits the wobble into the hands/head
            if (_gripSteady > 0.25 && c.kickShake) c.kickShake(0.02);
            break;
          case "coin":
            if (!dropCoin(c)) break;
            setTimeout(() => hSignal("coin"), Math.min(3500, 900 + Math.sqrt(2 * DROP / 9.8) * 1000));
            if (window.PhobiaVoice) window.PhobiaVoice.speak(window.t("sc.h.coin", "Watch it fall. The drop is real. So is the railing under your hand."));
            break;
        }
      };
    });
  }
  setTimeout(wireHeightsCommands, 0);

  // Vertigo heartbeat: now provided by the GLOBAL body-feel rig in mount(),
  // driven by the unified fear value (edge proximity + look-down already feed
  // it via setInput). The scene-local heartbeat was removed so the two don't
  // double up.
  let lastHowlAt = -10;

  // ---- The coach: check-ins, this trial's card, alarm-or-not prompts ----
  // Same learning loop as the creature realms (makeCreatureCoach). "Distance"
  // is how far you stand from the rail; the scene's intensity rises as you walk
  // up to the edge and look down, and eases while you stay there.
  const H_COACH = [
    { sizeMul: 0.46, tau: 11, hFloor: 0.30 },
    { sizeMul: 0.56, tau: 12, hFloor: 0.32 },
    { sizeMul: 0.70, tau: 14, hFloor: 0.34 },
    { sizeMul: 0.82, tau: 16, hFloor: 0.36 },
    { sizeMul: 0.92, tau: 18, hFloor: 0.38 },
  ][rung];
  const hZone = 1.1;   // within ~1 m of the rail
  let hLastDist = 9;
  let hRailDist = 9;            // the rail itself: standing on glass counts as "at the edge" above, not here
  // How near the rail a lean starts from. A lean sets you back at 0.65 m: with
  // the reach at 0.62 the button went away after every one of them.
  const LEAN_REACH = 0.7;
  // The skill star is something to do at the edge: drop a coin over
  // the low ledge; lean over the railing and look down; drop a coin from ten
  // floors and watch it all the way to the street; lean out into the wind.
  // (The skywalk is standing on glass and looking down.)
  // (A verb at the rail comes up only where it works: within a hand's reach.)
  const atRail = (m) => () => hRailDist <= m;
  const hSkill = [
    { id: "coinEdge",  icon: "🪙", verb: "coin", when: atRail(0.75), text: window.t("dc.h.gCoinEdge", "Step up to the edge and drop a coin over") },
    { id: "leanLook",  icon: "⤴", verb: "lean", when: atRail(LEAN_REACH), text: window.t("dc.h.gLeanLook", "Lean over the railing and look down") },
    { id: "coinWatch", icon: "🪙", verb: "coin", when: atRail(0.75), text: window.t("dc.h.gCoinWatch", "Drop a coin and watch it all the way down") },
    { id: "leanGust",  icon: "💨", verb: "lean", when: atRail(LEAN_REACH), text: window.t("dc.h.gLeanGust", "Lean over the edge while the wind blows") },
    { id: "glassLook", icon: "⤓", verb: "lookdown", when: () => _wasOnGlass, text: window.t("dc.h.gGlassLook", "On the glass, look straight down for 8 seconds") },
  ][rung];
  // One step further, for whoever wants it once the trial is met.
  const hDare = [
    { id: "chalk",  icon: "🔎", verb: "lean", when: atRail(LEAN_REACH), text: window.t("dc.h.dChalk", "Lean over and find the chalk lantern below") },
    { id: "wish",   icon: "⛲", verb: "coin", when: atRail(0.75), text: window.t("dc.h.dWish", "Drop a coin into the little basin below") },
    { id: "glass",  icon: "⤓", verb: "lookdown", when: () => _wasOnGlass, text: window.t("dc.h.dGlass", "Step on the glass and look straight down") },
    { id: "find",   icon: "🔎", text: window.t("dc.h.dFind", "Find the fountain, far down in the square") },
    { id: "glassEnd", icon: "👣", text: window.t("dc.h.dGlassEnd", "Walk the glass all the way to its end") },
  ][rung];
  const hCoach = makeCreatureCoach({
    kit: creatureKit("heights"),
    stage: document.getElementById("stage"),
    levelIdx: rung, intensity: rung >= 4 ? "apex" : rung >= 2 ? "alert" : "calm",
    dogName: window.t("coach.h.name", "the edge"), title: window.t(`level.heights.${rung}.title`, level.title),
    inZoneDist: hZone, nearD: 0.1, farSpan: 2.6,
    sizeMul: H_COACH.sizeMul, tau: H_COACH.tau, hFloor: H_COACH.hFloor,
    minHold: level.minHold || 12,
    coarse: IS_COARSE_POINTER,
    expect: (() => { const e = window.__pendingExpect; return (e && e.phobia === "heights" && e.level === levelIdx) ? e : null; })(),
    goals: [
      hSkill,
      { id: "read", icon: "👁", need: 2, text: window.t("dc.h.gRead", "Tell your alarm from a danger") },
      { id: "settle", icon: "〰", need: 2, text: window.t("dc.gCheck", "Stay, and rate your fear twice") },
    ],
    dare: hDare,
  });
  hCoach.setFoot(window.tf("coach.h.drop", "{m} m drop", { m: DROP < 2 ? DROP.toFixed(1) : Math.round(DROP) }));
  window.__coach = hCoach;
  if (window.PhobiaFear && window.PhobiaFear.setDirect) {
    window.PhobiaFear.setDirect(() => hCoach.target(), (st) => hCoach.pulse(st, "event", hLastDist));
  }
  window.__holdPolicy = hCoach.holdPolicy;
  const hState = { leanHoldT: 0, leanGustT: 0, glassLookT: 0, dareT: 0, lastLookPulse: -99, wasLooking: false,
                   legsT: 0, movedAtEdge: 0, prevX: null, prevZ: null, clock: 0 };
  function hSignal(id) {
    if (document.querySelector(".tour-overlay:not(.dismiss), .countdown")) return false;
    return hCoach.signal(id, { dist: hLastDist });
  }

  return {
    controls: {
      mode: "walkable",
      // Back from the rail, in the middle: you choose when to walk up to it.
      // Never a long walk: two or three steps, and from the top the glass
      // already lies in front of your shoes.
      initialPos: [0, cameraY, [1.7, 2.1, 2.6, 2.8, 3.1][rung]],
      initialYaw: 0,
      // Initial pitch: looking ahead toward the cityscape, not straight down.
      // The user has to actively peer over the edge to trigger vertigo.
      initialPitch: -0.05,
      bounds: { minX: -halfLen + 1, maxX: halfLen - 1, minZ: -0.2, maxZ: Math.max(2.0, platDepth - 1.0) },
      runSpeed: 1.95,
      speed: 1.4,
      lookSpeed: 0.0035,
      // First-person by default — for acrophobia, BEING on the ledge looking
      // straight down at the drop is the whole point; watching a 3rd-person
      // doll kills it. The 3rd-person toggle is still there for anyone who
      // wants it (and any saved preference still wins).
      preferredCameraMode: "fp",
      // Over-the-shoulder framing (used only if the user toggles to 3rd person).
      tpShoulder: 0.5, tpDistance: 2.4, tpHeight: 0.12,
    },
    // What the third-person camera must not pass: the walls behind you.
    collisionObjects: collisionObjects.concat(perch.overhead),
    lantern: perch.lantern,
    environment: cityEnvironment(H),
    conditions: { hour: (DAY ? ["morning", "morning", "noon", "afternoon", "afternoon"] : ["morning", "noon", "afternoon", "golden", "night"])[rung], weather: H.weather },
    ...(DAY ? { travelerTone: 1, travelerEnv: 0.8, bloom: { strength: 0.10, threshold: 0.98 } } : {}),
    vary: { daylight: 0 },   // the hour is ours (cityHour); no generic re-grade on top
    hands: { skinColor: 0xd4a07a, sleeveColor: 0x2d3a52 },
    surface: "hard",
    groundY: platTopY, // body feet pinned to the platform surface
    // Wind exposure scales with rung height. The Body's hair-flutter
    // visibly react so the user sees a tangible "I'm somewhere with real wind"
    // signal even before they look around. Heights amplifies it dynamically
    // when the user steps close to the edge / looks down.
    windExposure: 0.20 + h * 0.50,
    afterPose(_t, controls) {
      if (!coinDropAnim || coinDropAnim.t < 0.35) return;
      const rig = controls.cameraMode === "tp" ? active?.body : active?.hands;
      const p = coinDropAnim.pos;
      if (rig) rig.palmPoint(p);
      spawnCoin(p.x, p.y, p.z);
      active?.hands?.clearReachTarget();
      coinDropAnim = null;
    },
    interact(controls) {
      if (!controls) return null;
      if (controls.position.z >= ((controls.opts.bounds && controls.opts.bounds.minZ) || -0.2) + 0.4) return { gesture: "rest", hint: "" };
      // Turned away from the drop there is no rail in front of you to hold.
      if (Math.cos(controls.yaw) < 0.2) return { gesture: "rest", hint: "" };
      // One short line, and only what a click would do right now: aimed at the
      // rail it rattles, aimed below it lets a coin go. Leaning has its button.
      const down = -controls.pitch, dz = (controls.position.z + 0.4) / Math.max(0.3, Math.cos(controls.yaw));
      const atRail = Math.abs(down - Math.atan2(controls.position.y - (cameraY - 0.5), dz)) < 0.085;
      const T = window.t;
      const hint = atRail ? (IS_COARSE_POINTER ? T("sc.h.tapRail", "tap to shake the railing") : T("sc.h.clickRail", "click to shake the railing"))
        : down > 0.3 && coinReady(controls) ? (IS_COARSE_POINTER ? T("sc.h.tapDrop", "tap to drop a coin") : T("sc.h.clickDrop", "click to drop a coin")) : "";
      return { gesture: "grab", hint };
    },
    onClick(controls, hands, scene) {
      // World-aware click. Three behaviours emerge from where the user is
      // pointing:
      //   1. Pointing at / near the railing → shake the railing
      //   2. Pointing down past the edge (at the ground far below) → drop a
      //      pebble at that spot. The pebble tumbles + makes a tiny click
      //      when it lands. Replaces the explicit "Drop a coin" button.
      //   3. Otherwise → micro-vibration of the rail (light grip pulse)
      // We use a raycaster from the camera through the screen centre,
      // matching where the FP crosshair would be, so the click feels
      // like it's reacting to where you LOOK rather than where you click.
      if (!controls) return;
      // Build a ray from the camera through the centre of the view (where
      // the user is looking). This makes "click below to drop a pebble"
      // intuitive — they look down + click and the pebble falls from where
      // their hand is.
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(0, 0), camera);
      // Did we hit the railing? (any segment / post)
      const railHits = ray.intersectObjects(perch.railMeshes, false);
      if (railHits.length > 0) {
        // SHAKE — the user is touching the rail; their grip rocks it.
        shakeT = 1.0;
        hCoach.note("shake"); setTimeout(() => hSignal("rattle"), 700);
        if (window.PhobiaAudio && window.PhobiaAudio.metalRattle) {
          let rd = 0;
          for (let i = 0; i < 4; i++) {
            rd += 40 + Math.random() * 50;
            setTimeout(() => window.PhobiaAudio.metalRattle(0.75,
              { x: controls.position.x, y: cameraY - 0.5, z: -0.4 }), rd);
          }
        }
        // A gripped rail transmits the wobble into the hands/head
        if (_gripSteady > 0.25 && controls.kickShake) controls.kickShake(0.02);
        if (window.PhobiaFX && window.PhobiaFX.contextPrompt) {
          window.PhobiaFX.contextPrompt(window.t("sc.h.rail", "This railing holds. It moves a little, and in here that's fine."), 3500, { reply: true });
        }
        return;
      }
      // Did we look toward the ground (negative pitch)? Then drop a pebble
      // from the user's hand into the world. The pebble lands far below
      // and the user hears a tiny ping when it does.
      if (controls.pitch < -0.20 && coinReady(controls)) {
        if (!dropCoin(controls)) return;
        setTimeout(() => hSignal("coin"), Math.min(3500, 900 + Math.sqrt(2 * DROP / 9.8) * 1000));
        return;
      }
      // Otherwise: a small grip-pulse on the rail (subtle, single-segment
      // wobble) so the click still does something visible.
      shakeT = Math.max(shakeT, 0.4);
    },
    // (The city's shadow is drawn once, into a picture a lost context takes.)
    contextRestored() { _bakedFor = null; },
    update(t, controls, dt) {
      if (_bakedFor !== active.renderer) { _bakedFor = active.renderer; city.bakeShadow(active.renderer); }
      // Capture for command-bar handlers
      if (controls) storedActiveControls = controls;

      // Auto "Look down" animation — smoothly drive pitch to the target,
      // hold for a moment, then return. Implemented as a 0..1 timer.
      // The user's own look input outranks the scripted tilt — dragging
      // cancels the auto-look instead of fighting it frame by frame.
      if (autoLookT > 0 && controls && controls.dragging) autoLookT = 0;
      if (autoLookT > 0 && controls) {
        // On the glass floor the look stays down until you lift it yourself
        // (a drag cancels, above) or the star is in: it used to spring back
        // after ~1.5 s while the star asks for 8 s of looking down, and
        // nothing said to press again. (The tenth floor's dare holds it too.)
        const kNow = 1 - autoLookT;
        const wantsDown = rung === 4 ? hState.glassLookT <= 8.3 : rung === 2 && hCoach.dareOpen;
        const holdDown = kNow >= 0.4 && kNow < 0.7 && _wasOnGlass && wantsDown;
        if (!holdDown) autoLookT -= (dt || 0.016) * 0.25;       // ~4-second total run
        const k = 1 - autoLookT;                 // 0..1
        // Ease in to look down (first 40 %), hold (40-70 %), ease back out (70-100 %)
        let pitch;
        if (k < 0.4)        pitch = autoLookFrom + (autoLookTarget - autoLookFrom) * (k / 0.4);
        else if (k < 0.7)   pitch = autoLookTarget;
        else                pitch = autoLookTarget + (autoLookFrom - autoLookTarget) * ((k - 0.7) / 0.3);
        controls.pitch = pitch;
        // The smoothed look eases toward where you last dragged: left there,
        // it pulled this halfway back up (the skywalk star never counted).
        if (controls._pitchT != null) controls._pitchT = pitch;
      }

      // Auto "Walk to edge / back" animation — interpolate position.z from
      // the captured start to the target over ~2.5 seconds, easing in/out.
      // Feeding moving=true into FPControls drives the body's leg cycle so
      // the user visibly walks (in third-person) instead of sliding.
      // Manual movement input cancels the auto-walk immediately — otherwise
      // the animation keeps overwriting position.z and the player feels
      // dragged along rails they can't get off.
      if (walkAnimT > 0 && controls && controls.hasMoveInput && controls.hasMoveInput()) walkAnimT = 0;
      if (walkAnimT > 0 && controls) {
        walkAnimT -= (dt || 0.016) * 0.40;       // ~2.5-second total
        const k = Math.max(0, Math.min(1, 1 - walkAnimT));
        // Smoothstep ease: k*k*(3-2k)
        const ease = k * k * (3 - 2 * k);
        const zWas = controls.position.z;
        controls.position.z = walkAnimFrom + (walkAnimTo - walkAnimFrom) * ease;
        // Drive the walk cycle so the legs actually move — by the DISTANCE
        // covered, as the controls do for a real walk, and easing the stride
        // out as the glide slows. A fixed two steps a second at full stride
        // kept marching on the spot while the glide eased to a halt, and the
        // last footfall landed a full half-stride ahead of a body that had
        // already stopped: the traveler stood at the rail in a lunge, one
        // shoe out under the bottom bar.
        if (k < 1) {
          const dd = Math.abs(controls.position.z - zWas);
          const spd = dd / Math.max(1e-3, dt || 0.016);
          const amtT = Math.max(0, Math.min(1, spd / 0.5));
          controls._walkAmt = Math.min(amtT, Math.min(1, (controls._walkAmt || 0) + 0.10));
          // The phase is kept here and written over the controls' own: with
          // no move input they ease it back to the nearest standing pose
          // every frame, which would hold the legs still under a gliding body.
          if (_walkScriptPh == null) _walkScriptPh = controls._walkPhase || 0;
          _walkScriptPh += (dd / Math.max(0.3, controls._strideLen || 0.62)) * Math.PI;
          controls._walkPhase = _walkScriptPh;
          // …and which way the legs are stepping, in the body's own frame.
          // Left unset, a glide to the rail that followed a backpedal ran the
          // stride BACKWARDS under a body moving forwards.
          if (dd > 1e-5) {
            const sg = controls.position.z > zWas ? 1 : -1;
            controls._moveFwd = -Math.cos(controls.yaw) * sg;
            controls._moveSide = -Math.sin(controls.yaw) * sg;
          }
        } else _walkScriptPh = null;
      } else {
        _walkScriptPh = null;
      }

      // "Lean over" animation — over ~3 s the camera pitches steeply down
      // and the position glides ~0.6 m forward past the bound, mimicking the
      // body weight pitching over the railing. Then it eases back. The vertigo
      // intensity (computed below) will spike during this animation, ramping
      // the heartbeat / wind howl, since pitch and edge proximity both peak.
      if (leanT > 0 && controls) {
        // Retreat is sacred: pulling back (S/↓/stick-down) mid-lean skips
        // straight to the lean-back phase instead of pinning the player over
        // the railing for the full three seconds.
        if (controls.isMovingBackward && controls.isMovingBackward() && (1 - leanT) < 0.65) {
          const kNow = Math.max(0, 1 - leanT);
          // Mirror progress into the return phase so pitch/position continue
          // from where they are (no snap to full lean before coming back).
          const u = kNow < 0.35 ? kNow / 0.35 : 1;        // how far out we got
          leanT = 1 - (0.65 + 0.35 * (1 - u));
          leanBackZ = leanFromZ;   // pulling back means back to where you were
        }
        leanT -= (dt || 0.016) * 0.33;            // ~3 s total
        const k = Math.max(0, Math.min(1, 1 - leanT));
        // The traveler's FEET stay on the platform, a hand's length behind
        // the rail (which stands at z = -0.4). The peek past the edge is the
        // HEAD's: a camera offset in first person, a hip hinge over the rail
        // in third. Sliding the whole player to z = -0.50 — as this used to —
        // put the avatar's body through the railing with the rail grip 10 cm
        // BEHIND its chest (both elbows folded backwards), and in first
        // person parked your own shoulders under the camera.
        const standZ = -0.15;
        let p, z, env;
        if (k < 0.35) {
          // Lean OUT: pitch drops fast, the head goes forward past the edge
          const u = k / 0.35;
          p = leanFromPitch + (-1.30 - leanFromPitch) * u;
          z = leanFromZ + (standZ - leanFromZ) * u;
          env = u * u * (3 - 2 * u);
        } else if (k < 0.65) {
          // Hold: peeked over, can see straight down
          p = -1.30; z = standZ; env = 1;
          // Held out over the drop (at the edge, not a lean cut short):
          // rung 2's star — and rung 4's, if the wind is blowing as you do.
          if (hCoach.engaged) {
            hState.leanHoldT += dt || 0.016;
            if (_gustT < _gustDur + 1.0) hState.leanGustT += dt || 0.016;
          }
        } else {
          // Lean BACK: pitch and position return
          const u = (k - 0.65) / 0.35;
          p = -1.30 + (leanFromPitch - (-1.30)) * u;
          z = standZ + (leanBackZ - standZ) * u;
          env = 1 - u * u * (3 - 2 * u);
        }
        controls.pitch = p;
        if (controls._pitchT != null) controls._pitchT = p;
        controls.position.z = z;
        _leanEnv = leanT > 0 ? env : 0;
        // Eye past the rail: 0.35 m forward of the feet at the hold, which
        // lands the first-person camera where the old slide put it (z -0.50).
        // Faded out with the third-person blend — there the boom follows the
        // body and the avatar's own hinge carries the lean.
        const fpK = 1 - Math.max(0, Math.min(1, controls.tpBlend || 0));
        camera.position.z += (-0.50 - standZ) * _leanEnv * fpK;
        if (controls._leanBypass) controls._leanBypass = false;
      } else {
        _leanEnv = 0;
        if (controls && controls._leanBypass) controls._leanBypass = false;
      }

      // Lean-forward: when looking very steeply down, the camera nudges
      // slightly toward the railing — the body language of peering over.
      // A transient CAMERA offset, not a write into controls.position: the
      // old version integrated a per-frame drift into the player position
      // (frame-rate dependent, and aimed the wrong way — it crept the player
      // backwards, away from the rail, the longer they dared to look down).
      if (controls) {
        const leaning = Math.max(0, -controls.pitch - 0.7) * 0.6;  // 0..~0.5
        camera.position.z -= leaning * 0.16;   // toward the drop (railing is at -z)
      }

      // ---- Glass skywalk underfoot ----
      // Crossing from concrete onto the pane has to register in the body:
      // footfalls brighten to glass taps, fear ticks up (fed into the
      // proximity input below), and the first step over the void lands a
      // small jolt plus a faint underfoot click.
      if (hasGlass && controls) {
        const onGlass = controls.position.z < (-0.5 + glassDepth);
        controls.opts.surface = onGlass && !grating ? "glass" : "hard";
        if (onGlass && !_wasOnGlass) {
          if (!_glassCrossed) { _glassCrossed = true; hCoach.pulse(0.22, "glass", hLastDist); }
          if (controls.kickShake) controls.kickShake(0.02);
          const at = { x: controls.position.x, y: platTopY, z: controls.position.z };
          try { if (grating) window.PhobiaAudio?.metalRattle?.(0.5, at); else window.PhobiaAudio?.object?.("glass_floor", at); } catch {}
        }
        _wasOnGlass = onGlass;
      }

      // ---- Wind sway: chaotic gusts, not a clean sine ----
      // Real edge-of-a-tall-building sway is unpredictable — a low constant
      // jitter with sudden gusts that shove you, then ease off. A predictable
      // sine lets the body "learn" the rhythm and the dread fades; layered
      // incommensurate noise + Poisson-timed gusts keep it unsettling. Scaled
      // by the reduce-motion accessibility setting (cached on the controller).
      const mScale = controls && controls._reduceMotion ? 0.3 : 1;
      const swayBoost = (DAY ? 0.6 : h > 0.85 ? 2.2 : 1.0) * mScale;
      _gustT += dt || 0.016;
      if (_gustT > _nextGust) {
        _gustT = 0;
        _nextGust = (1.4 + Math.random() * 3.4) / (0.5 + h);   // gusts come faster up high
        _gustDur  = 0.5 + Math.random() * 1.3;
        _gustPeak = 0.45 + Math.random() * 0.9;
        _gustDir  = Math.random() < 0.5 ? -1 : 1;
        // A strong gust near the edge is a spike the alarm learns to shrug off.
        if (_gustPeak > 0.85 && hLastDist < hZone + 0.8) {
          hCoach.pulse(0.18 + 0.12 * (_gustPeak - 0.85), "gust", hLastDist);
          hSignal(rung >= 3 && Math.random() < 0.5 ? "sway" : "gust");
        }
        // A hard gust up high lands a sharp involuntary head-jolt on top of
        // the smooth shove — the flinch a real edge gust forces out of you.
        if (_gustPeak > 0.9 && h > 0.5 && !DAY && controls && controls.kickShake
            && !controls._reduceMotion) {
          controls.kickShake(0.02 + _gustPeak * 0.025);
        }
      }
      // A tall building gives in the wind. It takes you and the rail with it, so
      // what you see is the town and the horizon tipping by a hair, slowly,
      // against the rail in front of you.
      if (rung >= 3) { const a = controls && controls._reduceMotion ? 0 : (rung === 4 ? 0.0036 : 0.0024) * (DAY ? 0.35 : 1) * (Math.sin(t * 0.76) + 0.35 * Math.sin(t * 1.19 + 1)); city.sway(a, platTopY); sky.rotation.z = a; }
      const gust = _gustT < _gustDur ? Math.sin((_gustT / _gustDur) * Math.PI) * _gustPeak : 0;
      // Incommensurate sines → no perceptible period (cheap value-noise).
      const nX = Math.sin(t * 1.7) + 0.6 * Math.sin(t * 3.31 + 1.3) + 0.4 * Math.sin(t * 5.13 + 2.7);
      const nY = Math.sin(t * 1.27 + 2.1) + 0.5 * Math.sin(t * 2.91 + 0.7);
      // Two hands on the rail steady the body — the sway can't shove a braced
      // stance as far as a free-standing one.
      const amp = (0.35 + h) * swayBoost * (1 - 0.45 * _gripSteady);
      camera.position.x += nX * 0.018 * amp + _gustDir * gust * 0.05 * amp;
      camera.position.y += nY * 0.014 * amp;
      camera.rotation.z += (nX * 0.0035 + _gustDir * gust * 0.012) * h * mScale;
      camera.rotation.x += nY * 0.0016 * gust * h * mScale;   // a gust nudges your gaze
      uGust.value += (gust - uGust.value) * Math.min(1, (dt || 0.016) * 4);
      motes.update(dt || 0.016, camera, _gustDir * (0.4 + h * 1.4 + gust * 5));
      if (rain) rain.update(t, camera, _gustDir * gust);

      // ---- Edge-proximity vertigo intensity ----
      // Combines two factors: (a) how close the user is to the railing, and
      // (b) how steeply they're peering down. Both rise from 0 to 1 as the
      // user approaches the cliff edge / tips their head down. We use this
      // single number to drive the heartbeat audio, the wind howl, the
      // hair flutter, and a subtle stomach-drop FOV punch.
      let vertigo = 0;
      if (controls) {
        // edgeProx: 1 at the railing (low z), 0 at the back of the platform.
        // (This was previously inverted — vertigo/fear/wind peaked at the BACK
        // and fell to nothing at the edge. Now they correctly intensify as the
        // user approaches the drop.)
        const edgeProx = Math.max(0, Math.min(1, 1 - (controls.position.z + 0.2) / 1.6));
        const lookProx = Math.max(0, Math.min(1, (-controls.pitch - 0.10) / 1.2));
        vertigo = (edgeProx * 0.5 + lookProx * 0.7) * (0.4 + h);
        vertigo = Math.max(0, Math.min(1, vertigo));
        // Smooth like a body, not a meter: real vertigo washes in over a
        // beat and drains slower than it builds. Raw value could step from
        // 0 to 1 in one frame (walk into railing while snapping gaze down),
        // which popped the FOV, howl cadence and hair all at once.
        const vk = vertigo > _vertigoSm ? 3.5 : 1.6;
        _vertigoSm += (vertigo - _vertigoSm) * Math.min(1, (dt || 0.016) * vk);
        vertigo = _vertigoSm;
        // Feed the unified Fear state. Proximity drives the bulk; gaze (pitch
        // looking down) adds the second axis; duration is built up by Fear
        // itself when the player stays in-zone. The Fear value then drives
        // ALL effects — visual, audio, narration — through a single channel.
        // The intensity is the coach's (see hCoach): distance to the rail, how
        // steeply you look down, and the glass underfoot. The old weighted
        // model's "duration" input made the fear climb the longer you stayed.
        {
          const dtN = dt || 0.016;
          hState.clock += dtN;
          // Standing on glass counts as standing right at the edge.
          const edgeDist = Math.max(0, controls.position.z + 0.4);
          hRailDist = edgeDist;
          hLastDist = _wasOnGlass ? Math.min(edgeDist, 0.15) : edgeDist;
          const lookK = lookProx;
          hCoach.update(dtN, {
            dist: hLastDist, gaze: Math.min(1, lookK * 1.2), dogToward: 0,
            px: controls.position.x, pz: controls.position.z, dogX: controls.position.x, dogZ: -0.45,
            onScreen: true, dogGazing: false, trust: null,
          });
          const eng = hCoach.engaged;
          // Looking straight down is its own habituating spike.
          const lookingHard = controls.pitch < -0.85;
          if (lookingHard && !hState.wasLooking && eng && hState.clock - hState.lastLookPulse > 6) {
            hState.lastLookPulse = hState.clock;
            hCoach.pulse(0.16, "look", hLastDist);
            if (Math.random() < 0.6) hSignal(Math.random() < 0.5 ? "pull" : "swim");
          }
          hState.wasLooking = lookingHard;
          if (vertigo > 0.62 && eng && Math.random() < dtN * 0.12 && hSignal("swim")) hCoach.note("swim");
          // Body alarms, once the alarm is actually up.
          if (eng && hCoach.alarm > 34) {
            hState.legsT += dtN;
            if (hState.legsT > 4 && Math.random() < dtN * 0.15 && hSignal("legs")) hState.legsT = -20;
          }
          // Movement while near the edge (for "I'll freeze").
          if (hState.prevX != null && eng) hState.movedAtEdge += Math.hypot(controls.position.x - hState.prevX, controls.position.z - hState.prevZ);
          hState.prevX = controls.position.x; hState.prevZ = controls.position.z;
          // Rung goals.
          // (The coin stars land with the coin.)
          if (rung === 1 && hState.leanHoldT > 0.6) hCoach.goalDone("leanLook");
          if (rung === 3 && hState.leanGustT > 0.4) hCoach.goalDone("leanGust");
          const dareGlass = rung === 2 && hCoach.dareOpen;
          if (rung === 4 || dareGlass) {
            // "Look straight down" counts what the VIEW does. controls.pitch
            // alone also counted in third person, where the boom camera
            // frames the floor behind you and the star landed on a view of
            // concrete. First person, and the camera's own gaze ~40° or more
            // below the horizon (what pitch < -0.7 meant in first person).
            const fpView = controls.cameraMode !== "tp";
            camera.updateMatrixWorld(); camera.getWorldDirection(_glassDir);
            const seen = _wasOnGlass && fpView && _glassDir.y < -0.64;
            if (seen && rung === 4) hState.glassLookT += dtN;
            if (dareGlass) { hState.dareT = seen ? hState.dareT + dtN : 0; if (hState.dareT > 5) hCoach.dareDone?.(); }
            if (hState.glassLookT > 8) hCoach.goalDone("glassLook");
            // Looking down on the glass in third person: say how to see it.
            else if (_wasOnGlass && !fpView && controls.pitch < -0.7 && (dareGlass || hCoach.goalOpen("glassLook"))
                     && hState.clock - (hState.glassTpHintAt ?? -99) > 6) {
              let shown = false;
              try { shown = !!(window.PhobiaFX && window.PhobiaFX.contextPrompt && window.PhobiaFX.contextPrompt(IS_COARSE_POINTER
                ? window.t("sc.h.glassFpT", "To look straight down through the glass, use your own eyes: tap your lantern, then the view.")
                : window.t("sc.h.glassFp", "To look straight down through the glass, use your own eyes: press V."), 4500, { ttl: 12000, reply: true })); } catch {}
              // Retried every few seconds until it's queued; then a long rest. (It
              // waits up to 12 s for the lane: reads and lessons held it longer
              // than the default and the queued line expired unseen.)
              hState.glassTpHintAt = hState.clock + (shown ? 40 : 0);
            }
          }
          // The other dares (the basin's lands with its coin).
          if (hCoach.dareOpen) {
            if (rung === 0) {
              if (_leanEnv > 0.9 && Math.abs(controls.position.x - chalkX) < 1.3) hState.dareT += dtN;
              if (hState.dareT > 0.5) hCoach.dareDone?.();
            } else if (rung === 3) {
              // Found = held in the middle of the view for a couple of seconds.
              camera.updateMatrixWorld(); camera.getWorldDirection(_glassDir);
              _toFountain.copy(fountain).sub(camera.position).normalize();
              // (Through your own eyes, from the edge: from further back the
              // roof is in the way, and staring at the paving counted.)
              const canSee = controls.cameraMode !== "tp" && controls.position.z < 0.9;
              hState.dareT = canSee && _glassDir.dot(_toFountain) > 0.985 ? hState.dareT + dtN : Math.max(0, hState.dareT - dtN);
              if (hState.dareT > 2) hCoach.dareDone?.();
            } else if (rung === 4 && _wasOnGlass && Math.abs(controls.position.x) > halfLen - 2.4) hCoach.dareDone?.();
          }
          // Diegetic completion beat: the wind drops.
          if (window.__rungHoldComplete && !hState.beat) {
            hState.beat = true;
          }
          // ...and the wind drops — once no open star needs it: an open read
          // star keeps the gusts coming (its signals ride them), and so does
          // the rooftop's "lean while the wind blows" — stopping the wind for
          // good once the hold was met left that star unearnable.
          if (hState.beat && !hState.calm && !hCoach.goalOpen("read") && !hCoach.goalOpen("leanGust")) { hState.calm = true; _nextGust = 999; }
        }
      }

      // Walking INTO the railing for most of a second brings up Lean over:
      // leaning is a choice, and an unasked-for pitch toward a drop is a
      // startle (and a nausea risk).
      if (controls && window.TrialHud) {
        const minZ = (controls.opts.bounds && controls.opts.bounds.minZ) || -0.2;
        const goingIn = controls.isMovingForward
          ? controls.isMovingForward()
          : (controls.keys && (controls.keys.KeyW || controls.keys.ArrowUp));
        playerState.pressingAgainstRail = goingIn && controls.position.z <= minZ + 0.05 ? playerState.pressingAgainstRail + (dt || 0.016) : 0;
        if (playerState.pressingAgainstRail > 0.8) playerState.leanOffered = 12;
        else if (playerState.leanOffered > 0) playerState.leanOffered -= dt || 0.016;
        window.TrialHud.want("spot", playerState.leanOffered > 0 && controls.position.z + 0.4 < LEAN_REACH && leanT <= 0 ? "lean" : null);
      }

      // Heartbeat audio now comes from the global body-feel rig (mount()),
      // fed by the same vertigo → fear inputs below.

      // Wind howl gusts: occasional bursts on top of the continuous wind, with
      // frequency scaling on vertigo. At full vertigo we get a howl every
      // ~3 s; at rest none at all. Real cliff wind isn't constant — it comes
      // and goes — so this is the cue that turns "wind ambience" into "wind".
      if (!DAY && window.PhobiaAudio && window.PhobiaAudio.windHowl
          && t - lastHowlAt > (10.0 + Math.random() * 12.0) / Math.max(0.05, vertigo + 0.1 * h)) {
        try { window.PhobiaAudio.windHowl(0.35 + h * 0.5 + vertigo * 0.3); } catch {}
        lastHowlAt = t;
      }

      // ---- Vertigo FOV ----
      // The view widens CONTINUOUSLY as you near the edge AND look down — the
      // periphery stretches and the ground seems to pull away, a real
      // peripheral-vision vertigo cue rather than a one-shot punch. A brief
      // extra punch still fires the instant you tip past a hard look-down, for
      // the stomach-drop. Smoothed so it breathes with you instead of snapping.
      if (controls) {
        const baseFov = 62 + h * 8;
        const isDown = controls.pitch < -0.85;
        // Once in a while: glancing down again and again pumped the zoom.
        if (isDown && !DAY && !active._lastWasLookingDown && t - (active._fovPunchAt ?? -99) > 7) { active._fovPunchT = 0.5; active._fovPunchAt = t; }
        active._lastWasLookingDown = isDown;
        let punch = 0;
        if (active._fovPunchT > 0) {
          const k = active._fovPunchT / 0.5;
          punch = Math.sin(k * Math.PI) * 3;
          active._fovPunchT -= dt || 0.016;
        }
        const fovTarget = baseFov + (controls._reduceMotion ? 0 : vertigo * 5 + punch);
        active._fovSm = (active._fovSm == null)
          ? baseFov
          : active._fovSm + (fovTarget - active._fovSm) * Math.min(1, (dt || 0.016) * 5);
        camera.fov = active._fovSm;
        camera.updateProjectionMatrix();
      }

      // Sync the body's wind exposure with the vertigo intensity so the hair
      // flutters more when the user is at the edge.
      if (active.body && active.body.setWindExposure) {
        const exp = (0.20 + h * 0.50) + vertigo * 0.55;
        active.body.setWindExposure(exp);
      }

      // ---- Body posture from player state ----
      // The character physically reacts to where they are:
      //   - At the edge: both hands reach forward to grip the railing
      //   - Looking down hard: full forward lean over the rail
      //   - Walking in strong wind (high rung): slight arm spread for balance
      // The smoother in Body.update lerps between targets so the motion
      // is fluid, not snappy.
      if (active.body && active.body.setPosture && controls) {
        const z = controls.position.z;
        const minZ = (controls.opts.bounds && controls.opts.bounds.minZ) || -0.2;
        // Edge proximity 0..1 (0 = back of platform, 1 = touching railing)
        const edgeProx = Math.max(0, Math.min(1, 1 - (z - minZ) / 1.5));
        // Look-down proximity (0 = horizon, 1 = looking straight down)
        const lookDown = Math.max(0, Math.min(1, (-controls.pitch - 0.10) / 1.3));
        // Reach for the railing once it is within an arm's length. (From a step
        // further back both hands hung in the air in front of it, on nothing.)
        // And only while you face it: turned round, there is nothing to hold.
        const atArm = Math.max(0, Math.min(1, (0.37 - controls.position.z) / 0.15));
        const facing = Math.max(0, Math.min(1, (Math.cos(controls.yaw) - 0.1) * 2.5));
        const near = edgeProx > 0.4 ? Math.min(1, (edgeProx - 0.4) * 2.5) * atArm : 0, reach = near * facing;
        // Lean forward steeply when peering over the edge or auto-lean fired
        const lean = Math.max(_leanEnv, (edgeProx * 0.5 * facing + lookDown * 0.7) * 0.85 * (1 - _leanEnv));
        // Arm spread for high-wind balance (only at scary heights, h > 0.6)
        // Through your own eyes it only put two arms out in the air at the sides
        // of the view, palms down on nothing, a step short of the rail.
        const armSpread = h > 0.6 && controls.cameraMode === "tp" ? Math.min(0.4, vertigo * 0.5) : 0;
        active.body.setPosture({
          reach,
          reachHeight: 0.9,        // chest-height grip (railing is at chest)
          lean: Math.max(0, Math.min(1, lean)),
          armSpread: armSpread * (1 - _leanEnv),
          crouch: 0,
          // Leaning over: fold at the hips so the chest goes out over the
          // rail while the feet stay behind it.
          hinge: _leanEnv,
        });
        // FP hands physically wrap the REAL top rail when you're at it and
        // facing the drop — knuckles on the metal instead of a canned grab
        // pose floating in the air. The rail top sits at cameraY-0.5, z=-0.4.
        if (active.hands && active.hands.setReachTarget) {
          if (coinDropAnim) {
            // Hand is busy with the coin-drop beat (target set below) — the
            // grip must not overwrite it, and a rail off both hands doesn't
            // steady anything.
            _gripSteady = 0;
          } else if (near > 0.25 && z > -0.55 && (controls.cameraMode !== "tp" || facing > 0.3)) {
            // (Published however you are turned: the hands judge for themselves
            // when the rail is behind you and put themselves away at once.
            // Withdrawing it here left them floating for a second.)
            let gripY = cameraY - 0.5, gripZ = -0.4;
            if (!railStill) {
              // Knuckles ride the wobbling segment while the metal visibly
              // moves — pinning them to the static rail height broke the grip.
              let best = null, bestD = Infinity;
              for (const seg of railSegments) {
                const d = Math.abs(seg.userData.baseX - controls.position.x);
                if (d < bestD) { bestD = d; best = seg; }
              }
              if (best) { gripY = best.position.y; gripZ = best.position.z; }
            }
            _railGrip.set(controls.position.x, gripY, gripZ);
            active.hands.setReachTarget(_railGrip, {
              hand: "both", grip: "wrap", radius: RAIL_R, axis: _RIGHT, spread: 0.24, maxReach: 0.74,
            });
            _gripSteady = reach;
          } else {
            active.hands.clearReachTarget();
            _gripSteady = 0;
          }
        }
      }

      uTime.value = t; sky.material.uniforms.uP.value.w = t; if (controls) followSun(controls.position.x);
      active.renderer.getDrawingBufferSize(_buf);
      city.update(t, dt || 0.016, _buf.y / (2 * Math.tan(camera.fov * Math.PI / 360)));
      // Goal zone — gentle pulse when user is far, fades when they reach it.
      // Tells the user WHERE to walk to start earning hold credit.
      if (goalZone && controls) {
        const distZ = controls.position.z - 0.30;          // distance to goal stripe
        const reached = distZ < 0.6 && distZ > -0.6;
        const targetOp = reached ? 0.0 : (0.30 + Math.sin(t * 2.4) * 0.10);
        goalZone.material.opacity += (targetOp - goalZone.material.opacity) * 0.06;
      }
      // Coin-drop hand beat: the right hand holds the release point for
      // ~0.35 s, then the coin is spawned AT the hand and falls from it.
      if (coinDropAnim && controls) {
        coinDropAnim.t += dt || 0.016;
        if (active.hands && active.hands.setReachTarget) {
          active.hands.setReachTarget(coinDropAnim.pos, {
            hand: "right", grip: "ball", radius: 0.013, normal: _UP, contact: false, maxReach: 0.7,
          });
        }
      }
      // Falling coins — gravity + spin until they hit the ground (groundY)
      const dtCoin = dt || 0.016;
      for (let i = coins.length - 1; i >= 0; i--) {
        const coin = coins[i];
        if (coin.userData.landed) continue;
        coin.userData.vy -= 9.8 * dtCoin;       // gravity
        coin.position.x += coin.userData.vx * dtCoin;
        coin.position.y += coin.userData.vy * dtCoin;
        coin.position.z += coin.userData.vz * dtCoin;
        { const k = Math.min(1, (coin.userData.y0 - coin.position.y) / (DROP > 10 ? 9 : 1.6)), k0 = DROP > 10 ? 0.17 : 0.4; coin.scale.setScalar(k0 + (1 - k0) * k); }
        coin.rotation.x += coin.userData.spinX * dtCoin;
        coin.rotation.z += coin.userData.spinZ * dtCoin;
        // Watching it fall = eyes down past the rail while it drops.
        coin.userData.fallT += dtCoin;
        if (controls && controls.pitch < -0.55) coin.userData.watchT += dtCoin;
        const inBasin = basin && Math.hypot(coin.position.x - basin.x, coin.position.z - basin.z) < basin.r;
        const floorY = inBasin ? basin.y : Math.abs(coin.position.z + 11) < 6 && !offZ ? 0 : groundY;
        if (coin.position.y <= floorY + 0.02) {
          coin.position.y = floorY + 0.02;
          coin.rotation.set(0, 0, 0);
          coin.userData.landed = true;
          coin.userData.vy = 0;
          // Ten floors' star: dropped from the edge and watched most of the way.
          if (rung === 2 && coin.userData.eng && coin.userData.watchT > coin.userData.fallT * 0.65) hCoach.goalDone("coinWatch");
          if (inBasin) {
            basin.splash(t);
            if (hCoach.dareOpen) hCoach.dareDone?.();
            try { window.PhobiaAudio?.object?.("coin_water", { x: coin.position.x, y: basin.y, z: coin.position.z }); } catch {}
          }
          // Tiny ping on landing — delayed by the real speed of sound over
          // the drop height, spatialised at the landing spot so distance
          // attenuation makes a rooftop drop faint and a balcony drop crisp.
          // Beyond ~60 m the ping wouldn't reach the ear at all: skip it.
          if (!inBasin && window.PhobiaAudio?.object && cameraY <= 60) {
            const delayMs = Math.max(80, (cameraY / 343) * 1000);
            const landPos = { x: coin.position.x, y: groundY, z: coin.position.z };
            setTimeout(() => window.PhobiaAudio.object("coin_stone", landPos), delayMs);
          }
          // Remove old coins after a few seconds to avoid clutter
          setTimeout(() => {
            const idx = coins.indexOf(coin);
            if (idx >= 0) coins.splice(idx, 1);
            scene.remove(coin);
            coin.geometry.dispose();
            coin.material.dispose();
          }, 3000);
        }
      }
      // The rail moves: it wobbles for a second when you shake it, and from the
      // tenth floor up it hums under your hands while a gust leans on it.
      {
        const dt2 = dt || 0.016, still = controls && controls._reduceMotion;
        if (shakeT > 0) shakeT = Math.max(0, shakeT - dt2 * 1.6);
        const hum = rung < 2 || still ? 0 : (0.05 + Math.min(1, uGust.value)) * (rung === 4 ? 0.6 : 1);
        if (shakeT > 0 || hum > 0.06 || !railStill) {
          const userX = controls ? controls.position.x : 0; railStill = !(shakeT > 0 || hum > 0.06);
          for (const seg of railSegments) {
            const u = seg.userData, amt = Math.max(0, 1 - Math.abs(u.baseX - userX) / 4) * shakeT, ph = t * 22 + u.baseX, q = t * 41 + u.baseX * 2.3;
            seg.position.y = u.baseY + Math.sin(ph) * 0.025 * amt + Math.sin(q) * 0.0011 * hum;
            seg.position.z = u.baseZ + Math.cos(ph * 0.7) * 0.012 * amt - (0.004 * hum + Math.sin(q * 0.83) * 0.0022 * hum);
            seg.rotation.x = Math.sin(ph * 1.1) * 0.035 * amt + Math.sin(q * 0.61) * 0.004 * hum;
          }
          for (const post of railPosts) post.position.x = post.userData.baseX + Math.sin(t * 24) * 0.015 * Math.max(0, 1 - Math.abs(post.userData.baseX - userX) / 4) * shakeT;
          perch.setRail();
        }
      }
    },
    dispose() {
      // (Heartbeat teardown now lives in the global body-feel rig.)
      try { city.dispose(); perch.noise.dispose(); } catch {}
      try {
        const ev = hCoach.evidence();
        ev.notes.moved = +hState.movedAtEdge.toFixed(1);
        window.__lastTrialEvidence = Object.assign(ev, { phobia: "heights", level: levelIdx, ts: Date.now() });
      } catch {}
      try { hCoach.dispose(); } catch {}
      try { if (window.PhobiaFear && window.PhobiaFear.setDirect) window.PhobiaFear.setDirect(null); } catch {}
      try { if (window.__holdPolicy === hCoach.holdPolicy) window.__holdPolicy = null; } catch {}
      try { if (window.__coach === hCoach) window.__coach = null; } catch {}
      try { const bar = document.querySelector('.scene-cmd-bar[data-scene="heights"]'); if (bar) bar.dataset.wired = ""; } catch {}
    },
  };
}

// The one-time work of a first visit, in pieces (main.js does it ahead).
setupHeights.warm = (rung, _room, _me, place) => {
  const day = place === "daycity" || undefined;
  return [
    ...(rung === 2 ? [makePlankMaps] : [() => floorTex(["flag", "tile", 0, "felt", "granite"][rung], day)]), ...(rung < 4 ? [makePlasterMaps] : day ? [() => paneTex(false, day)] : [crackTex]),
    () => interiorTex(["cafe", "home", "office", "home", "lobby"][rung], day), ...warmCity(day),
  ];
};

export { setupHeights };