// The Summit — heights (acrophobia). The same city square from five heights:
// a café terrace, a balcony, a tenth-floor deck, a rooftop, a glass skywalk.
// The city itself lives in ../city.js; this file is the place you stand and
// everything that happens there.

import * as THREE from "three";
import { IS_COARSE_POINTER, sceneQuality } from "../renderer.js";
import { _UP } from "../hands.js";
import { makeConcreteMaps, makePlankMaps, makePlasterMaps } from "../textures.js";
import { makeCreatureCoach } from "../coach.js";
import { active } from "../live.js";
import {
  buildCity, buildSky, buildRain, buildMotes, cityHour, cityEnvironment, Geo, cityColors as C, lin, mul,
  bakedOnce, ctx2d, asTex, awning, cafeSet, bench, planterBox, pavingTex, PAVE,
} from "../city.js";

// ---------- painted surfaces of the perches ----------
// What you see through a lit doorway: a café, a living room or a lobby.
const interiorTex = bakedOnce((kind) => {
  const g = ctx2d(512, 256), box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const glow = (x, y, r, c) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, "rgba(0,0,0,0)"); g.globalCompositeOperation = "lighter"; g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); g.globalCompositeOperation = "source-over"; };
  const bg = (a, b, c) => { const q = g.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, a); q.addColorStop(0.72, b); q.addColorStop(0.73, c); q.addColorStop(1, c); g.fillStyle = q; g.fillRect(0, 0, 512, 256); };
  let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  if (kind === "cafe") {
    bg("#4a2f1e", "#6d4529", "#33211a");
    for (let r = 0; r < 3; r++) { box(40, 62 + r * 34, 432, 4, "#2c1a10"); for (let x = 48; x < 462; x += 9 + R() * 8) box(x, 62 + r * 34 - 10 - R() * 14, 5 + R() * 3, 24, ["#8a5a2c", "#4d6a4a", "#b88a45", "#7a2f26", "#d8c79c", "#38506a"][R() * 6 | 0]); }
    box(0, 172, 512, 60, "#4b2c1b"); box(0, 168, 512, 6, "#8c5c36");
    for (const x of [90, 256, 422]) { box(x - 1, 0, 2, 44, "#1c120c"); glow(x, 52, 90, "rgba(255,190,100,.75)"); glow(x, 52, 14, "rgba(255,240,200,1)"); }
    for (const x of [140, 330]) { g.fillStyle = "#1d1512"; g.beginPath(); g.arc(x, 128, 13, 0, 7); g.fill(); box(x - 19, 141, 38, 34, "#241a16"); }
  } else if (kind === "home") {
    bg("#8d7355", "#b39470", "#6b4a32");
    box(150, 50, 70, 52, "#3b2d22"); box(156, 56, 58, 40, "#c9a26a"); box(290, 62, 40, 40, "#2f3a40");
    box(130, 146, 200, 44, "#51616b"); box(120, 134, 24, 60, "#465660"); box(318, 134, 24, 60, "#465660");
    box(398, 84, 3, 104, "#2b211a"); glow(400, 78, 120, "rgba(255,196,120,.8)"); box(384, 66, 32, 22, "#ffe2b0");
    for (let i = 0; i < 6; i++) { box(i * 9, 0, 6, 240, i % 2 ? "#e9dcc6" : "#d4c4aa"); box(458 + i * 9, 0, 6, 240, i % 2 ? "#e9dcc6" : "#d4c4aa"); }
  } else {
    bg("#2a221d", "#6e5038", "#2b2522");
    for (let i = 0; i < 9; i++) box(i * 60, 52, 3, 130, "#3a2a1e");
    for (let r = 0; r < 4; r++) for (let i = 0; i < 9 - r; i++) { const w = 26 - r * 5, x = 256 + (i - (8 - r) / 2) * (62 - r * 9); box(x - w / 2, 8 + r * 11, w, 3, "#ffe7bd"); glow(x, 10 + r * 11, 26, "rgba(255,205,130,.4)"); }
    box(170, 140, 172, 46, "#8a6239"); box(166, 134, 180, 7, "#d8b27a"); glow(256, 130, 110, "rgba(255,190,110,.5)");
    for (const x of [60, 440]) { g.fillStyle = "#1b1715"; g.beginPath(); g.arc(x, 122, 8, 0, 7); g.fill(); box(x - 12, 130, 24, 58, "#1f1a18"); }
  }
  return { map: asTex(g, true) };
});
// One glass pane: almost nothing in the middle, a ceramic edge, a few streaks.
const paneTex = bakedOnce(() => {
  const g = ctx2d(256);
  g.fillStyle = "rgba(205,226,230,.07)"; g.fillRect(0, 0, 256, 256);
  g.save(); g.rotate(-0.5); for (const [x, w, a] of [[-40, 34, 0.10], [18, 8, 0.12], [90, 60, 0.05]]) { g.fillStyle = `rgba(235,246,250,${a})`; g.fillRect(x, -60, w, 460); } g.restore();
  g.strokeStyle = "rgba(196,224,216,.55)"; g.lineWidth = 5; g.strokeRect(0, 0, 256, 256);
  return { map: asTex(g, true) };
});
const tileTex = bakedOnce(() => {
  const S = 256, g = ctx2d(S), u = S / 4;
  for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
    const X = x * u, Y = y * u, v = (x * 7 + y * 13) % 5 - 2; g.fillStyle = `rgb(${226 + v * 3},${214 + v * 3},${190 + v * 3})`; g.fillRect(X, Y, u, u);
    g.fillStyle = "#a5553a"; for (const [a, b] of [[0, 0], [u, 0], [0, u], [u, u]]) { g.beginPath(); g.moveTo(X + a, Y + b); g.arc(X + a, Y + b, u * 0.34, 0, 7); g.save(); g.beginPath(); g.rect(X, Y, u, u); g.clip(); g.beginPath(); g.arc(X + a, Y + b, u * 0.34, 0, 7); g.fill(); g.restore(); }
    g.fillStyle = "#3d5e63"; g.save(); g.translate(X + u / 2, Y + u / 2); g.rotate(Math.PI / 4); g.fillRect(-u * 0.13, -u * 0.13, u * 0.26, u * 0.26); g.restore();
    g.strokeStyle = "rgba(90,74,60,.55)"; g.lineWidth = 1.5; g.strokeRect(X, Y, u, u);
  }
  return { map: asTex(g, true) };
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
function buildPerch(scene, { rung, H, T, platLen, glassDepth, uT, uGust }) {
  const hl = platLen / 2, low = sceneQuality() === "low", night = H.night;
  const S = new Geo(), M = new Geo(), W = new Geo(), D = new Geo(), G = new Geo(), E = new Geo(), I = new Geo();
  const out = { solids: [], pots: [], own: [], railSegments: [], railPosts: [] };
  const add = (geo, mat, cast, recv, order) => { const m = geo.isMesh ? geo : new THREE.Mesh(geo, mat); m.castShadow = !!cast; m.receiveShadow = !!recv; m.userData.noCollide = true; if (order) m.renderOrder = order; scene.add(m); return m; };
  // Merged meshes have no useful box of their own: walls the camera must not
  // pass and props you could walk into get an unseen one.
  const solid = (x0, y0, z0, x1, y1, z1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), new THREE.MeshBasicMaterial()); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.visible = false; m.userData.noPick = true; scene.add(m); out.solids.push(m); };
  const W1 = [1, 1, 1], back = [7.2, 7.0, 8.6, 16, 8][rung], gz = -0.5 + glassDepth;
  const cream = lin(0xe9dcc0), stone = lin(0xcfc2ab), iron = lin(0x1d2023), steel = lin(0xa9b1b8), green = lin(0x2c4f42), brass = lin(0xb58a45), bronze = lin(0x5d4632);

  // --- floor and its edge ---
  const uvs = [3.2, 1.6, 1.4, 4, 3][rung];
  if (glassDepth) {
    D.flat(-hl, gz, hl, back, T, W1, uvs);
  } else D.flat(-hl, -0.5, hl, back, T, W1, uvs);
  const nSeg = 2 * Math.round((hl - 1) / 2) + 1, seg = platLen / nSeg;   // odd: a clear span in the middle, no post in your face
  if (rung === 0) {
    D.quad([-hl, PAVE, -0.5], [-hl, T, -0.5], [hl, T, -0.5], [hl, PAVE, -0.5], [0.8, 0.8, 0.8], null, [0, 0, -1]);
    { const u = D.u, k = (D.nv - 4) * 2, w = platLen / 3.2; u.splice(k, 8, 0, 0, 0, 0.18, w, 0.18, w, 0); }
    S.box(-hl - 0.06, T - 0.1, -0.58, hl + 0.06, T + 0.004, -0.46, stone, { bottom: true });
    for (const s of [-1, 1]) S.box(s > 0 ? hl : -hl - 0.12, PAVE, -0.5, s > 0 ? hl + 0.12 : -hl, T, back, mul(stone, 0.85));
  } else {
    const edge = [0, stone, lin(0x6d5138), lin(0x8d9296), lin(0x2b2f35)][rung], t = [0, 0.32, 0.30, 0.34, 0.26][rung];
    S.box(-hl - 0.05, T - t, -0.56, hl + 0.05, T + 0.01, -0.44, edge, { bottom: true, lowCol: mul(edge, 0.7) });
    for (const s of [-1, 1]) S.box(s > 0 ? hl : -hl - 0.06, T - t, -0.5, s > 0 ? hl + 0.06 : -hl, T + 0.01, back, edge, { bottom: true });
    if (rung === 1) for (let x = -hl + 0.6; x < hl; x += 1.2) S.box(x - 0.08, T - 0.62, -0.42, x + 0.08, T - t, -0.36, stone);
    if (glassDepth) {
      S.box(-hl, T - 0.34, gz - 0.02, hl, T + 0.006, gz + 0.09, rung === 2 ? edge : steel, { lowCol: mul(steel, 0.5) });
      for (let i = 0; i <= nSeg; i++) { const x = -hl + i * seg; M.box(Math.max(-hl, x - 0.035), T - 0.22, -0.46, Math.min(hl, x + 0.035), T + 0.004, gz, mul(steel, 0.42), { bottom: true, lowCol: mul(steel, 0.25) }); }
      for (let i = 0; i < nSeg; i++) { const a = -hl + i * seg + 0.035, b = a + seg - 0.07; G.quad([a, T, gz], [b, T, gz], [b, T, -0.46], [a, T, -0.46], W1, null, [0, 1, 0]); }
      // The deck you can't see through hangs off the tower: its dark underside.
      S.quad([-hl, T - 0.3, gz], [hl, T - 0.3, gz], [hl, T - 0.3, back], [-hl, T - 0.3, back], mul(edge, 0.3), null, [0, -1, 0]);
    }
  }

  // --- railing: one panel per span, instanced, so a rattle moves the lot ---
  const P = new Geo(), railY = T + 0.975, L = seg, h2 = L / 2, ironwork = rung <= 1;
  const railCol = [iron, iron, steel, lin(0xc7ccd0), lin(0xb9c1c8)][rung];
  P.tube(-h2, 0, 0, h2, 0, 0, RAIL_R, RAIL_R, ironwork ? lin(0x6b4a2e) : railCol, 14);
  if (ironwork) {
    P.box(-h2, -0.056, -0.012, h2, -0.034, 0.012, railCol, { bottom: true }); P.box(-h2, -0.20, -0.012, h2, -0.18, 0.012, railCol, { bottom: true }); P.box(-h2, -0.86, -0.012, h2, -0.835, 0.012, railCol, { bottom: true });
    const n = Math.round(L / 0.125); for (let i = 0; i < n; i++) { const x = -h2 + (i + 0.5) * L / n; P.box(x - 0.007, -0.84, -0.007, x + 0.007, -0.18, 0.007, railCol, { noTop: true }); const r = new THREE.TorusGeometry(0.048, 0.007, 4, low ? 8 : 14); P.add(r, new THREE.Matrix4().makeTranslation(x, -0.128, 0), railCol); r.dispose(); if (i % 2) P.ball(x, -0.5, 0, 0.017, brass, 6, 4, 1.7); }
  } else if (rung === 3) { for (const y of [-0.30, -0.60]) P.tube(-h2, y, 0, h2, y, 0, 0.02, 0.02, railCol, 8); P.box(-h2, -0.96, -0.01, h2, -0.82, 0.01, lin(0xd6a81f), { bottom: true }); }
  else { P.box(-h2, -0.93, -0.03, h2, -0.87, 0.03, mul(railCol, 0.8), { bottom: true }); }
  const railMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: ironwork ? 0.35 : 0.85, roughness: ironwork ? 0.48 : 0.3, envMapIntensity: 0.9 });
  const side = Math.min(back, [7.2, 7.0, 8.6, 7.2, 8][rung]) + 0.4, nSide = Math.round(side / 1.9), sl = side / nSide;
  const rail = new THREE.InstancedMesh(P.build(), railMat, nSeg + 2 * nSide), Q = new Geo();
  if (ironwork) { Q.box(-0.02, -0.98, -0.02, 0.02, -0.03, 0.02, railCol); Q.ball(0, -0.5, 0, 0.034, railCol, 8, 6, 1.4); Q.box(-0.06, -0.98, -0.06, 0.06, -0.955, 0.06, railCol); }
  else { Q.box(-0.012, -0.98, -0.035, 0.012, -0.03, 0.035, railCol, { noTop: true }); Q.box(-0.07, -0.98, -0.07, 0.07, -0.965, 0.07, railCol); for (const a of [-1, 1]) for (const b of [-1, 1]) Q.tube(a * 0.05, -0.965, b * 0.05, a * 0.05, -0.95, b * 0.05, 0.009, 0.009, mul(railCol, 0.5), 6); }
  const posts = new THREE.InstancedMesh(Q.build(), railMat, nSeg + 1 + 2 * nSide), o3 = () => new THREE.Object3D();
  for (let i = 0; i < nSeg; i++) { const o = o3(), x = -hl + (i + 0.5) * seg; o.position.set(x, railY, -0.4); o.userData = { baseX: x, baseY: railY, baseZ: -0.4 }; out.railSegments.push(o); }
  for (let i = 0; i <= nSeg; i++) { const o = o3(), x = Math.max(-hl + 0.15, Math.min(hl - 0.15, -hl + i * seg)); o.position.set(x, railY, -0.4); o.userData = { baseX: x }; out.railPosts.push(o); }
  out.setRail = () => {
    out.railSegments.forEach((o, i) => { o.updateMatrix(); rail.setMatrixAt(i, o.matrix); }); out.railPosts.forEach((o, i) => { o.updateMatrix(); posts.setMatrixAt(i, o.matrix); });
    rail.instanceMatrix.needsUpdate = posts.instanceMatrix.needsUpdate = true;
  };
  { const o = o3(); let k = 0; for (const s of [-1, 1]) for (let i = 0; i < nSide; i++, k++) { o.rotation.y = Math.PI / 2; o.position.set(s * (hl - 0.15), railY, -0.4 + (i + 0.5) * sl); o.scale.set(sl / seg, 1, 1); o.updateMatrix(); rail.setMatrixAt(nSeg + k, o.matrix); o.scale.set(1, 1, 1); o.position.z = -0.4 + (i + 1) * sl; o.updateMatrix(); posts.setMatrixAt(nSeg + 1 + k, o.matrix); } }
  out.setRail(); add(rail, null, 1, 1); add(posts, null, 1, 1); rail.computeBoundingSphere(); posts.computeBoundingSphere(); out.railMeshes = [rail, posts];
  if (rung === 2 || rung === 4) {                                       // glass infill
    for (let i = 0; i < nSeg; i++) { const a = -hl + i * seg + 0.03, b = a + seg - 0.06; G.quad([b, T + 0.09, -0.4], [a, T + 0.09, -0.4], [a, railY - 0.034, -0.4], [b, railY - 0.034, -0.4], W1); }
    for (const s of [-1, 1]) for (let i = 0; i < nSide; i++) { const a = -0.4 + i * sl + 0.03, b = a + sl - 0.06, x = s * (hl - 0.15); G.quad([x, T + 0.09, a], [x, T + 0.09, b], [x, railY - 0.034, b], [x, railY - 0.034, a], W1); }
  }

  // --- the wall behind you ---
  const wallQ = (x0, y0, x1, y1, z, col, s = 2.4) => W.quad([x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], col, [-x1 / s, y0 / s, -x0 / s, y1 / s], [0, 0, -1]);
  // A glazed opening: lit room, frame, bars. `n` leaves across.
  const opening = (x, y, w, h, z, n, col, o = {}) => {
    const a = x - w / 2, b = x + w / 2, f = o.f || 0.07, u = o.u != null ? o.u : (x * 0.13) % 1;
    I.quad([b, y, z - 0.012], [a, y, z - 0.012], [a, y + h, z - 0.012], [b, y + h, z - 0.012], W1, [u, 0.02, u + w / (o.room || 6), 0.98], [0, 0, -1]);
    G.quad([b, y, z - 0.05], [a, y, z - 0.05], [a, y + h, z - 0.05], [b, y + h, z - 0.05], W1);
    const bar = (x0, y0, x1, y1, d) => S.box(x0, y0, z - d, x1, y1, z, col, { bottom: true, lowCol: mul(col, 0.8) });
    bar(a - f, y, a, y + h + f, 0.12); bar(b, y, b + f, y + h + f, 0.12); bar(a, y + h, b, y + h + f, 0.12); if (o.sill) bar(a - f, y - 0.09, b + f, y, 0.2);
    for (let i = 1; i < n; i++) { const m = a + w * i / n; bar(m - f * 0.45, y, m + f * 0.45, y + h, 0.09); } for (const k of o.bars || []) bar(a, y + h * k - 0.02, b, y + h * k + 0.02, 0.08);
  };
  const lampOn = (x, y, z) => { S.box(x - 0.05, y - 0.14, z - 0.03, x + 0.05, y + 0.1, z, iron); S.tube(x, y + 0.02, z, x, y + 0.08, z - 0.2, 0.012, 0.012, iron, 5); S.tube(x, y + 0.03, z - 0.2, x, y + 0.12, z - 0.2, 0.09, 0.03, iron, 8); E.ball(x, y - 0.03, z - 0.2, 0.055, mul([1, 0.72, 0.42], 0.9 + night * 2.2), 8, 6, 1.2); };
  const pot = (x, z, r, h, col, tree) => { S.tube(x, T, z, x, T + h, z, r * 0.72, r, col, 14); S.tube(x, T + h - 0.05, z, x, T + h, z, r * 1.08, r * 1.08, mul(col, 1.1), 14); S.tube(x, T + h, z, x, T + h + 0.005, z, r * 0.92, r * 0.92, C.soil, 12); if (tree) out.pots.push([x, z, tree, T + h - 0.12]); };
  const GER = [lin(0xc93a3f), lin(0xe0567a), lin(0xf0e6dc)];
  const flowerBox = (x0, x1, y = T + 0.56) => { planterBox(S, x0, -0.74, x1, -0.5, y, 0.2, lin(0x8a5238), GER, x0 * 7 + 90); for (const x of [x0 + 0.15, x1 - 0.15]) S.box(x - 0.012, y, -0.52, x + 0.012, y + 0.3, -0.38, iron); };

  if (rung === 0) {
    const wx = hl + 0.65, top = T + 4.35;
    wallQ(-wx, PAVE, wx, top, back, stone); S.box(-wx, T, back - 0.08, wx, T + 0.42, back, mul(stone, 0.72)); S.box(-wx, top - 0.42, back - 0.36, wx, top, back + 0.1, stone, { bottom: true, lowCol: mul(stone, 0.8) }); S.box(-wx, top - 0.62, back - 0.16, wx, top - 0.42, back, mul(stone, 0.9), { bottom: true });
    for (const x of [-7.1, -1.75, 1.75, 7.1]) { S.box(x - 0.2, T, back - 0.14, x + 0.2, top - 0.62, back, mul(stone, 1.05)); }
    opening(0, T, 2.2, 2.75, back, 2, green, { bars: [0.32, 0.78], u: 0.32 });
    for (const s of [-1, 1]) { opening(s * 4.4, T + 0.55, 4.4, 2.2, back, 4, green, { bars: [0.74], sill: 1, u: s > 0 ? 0.05 : 0.5 }); awning(S, s * 4.4, back - 0.1, 4.9, 0, -1, T + 3.3, [lin(0xa8342c), cream], 1.7); lampOn(s * 1.75, T + 2.35, back - 0.14); }
    awning(S, 0, back - 0.1, 2.7, 0, -1, T + 3.45, [lin(0xa8342c), cream], 1.1);
    cafeSet(S, -4.5, 4.9, T, [lin(0xa8342c), cream], 3); cafeSet(S, 4.3, 4.7, T, [lin(0xa8342c), cream], 8); cafeSet(S, -6.1, 5.9, T, [cream], 14, false); cafeSet(S, 6.2, 6.0, T, [cream], 21, false);
    for (const s of [-1, 1]) { planterBox(S, s > 0 ? hl - 0.72 : -hl + 0.22, 0.2, s > 0 ? hl - 0.22 : -hl + 0.72, 3.2, T, 0.42, lin(0x6f8a78), GER, 40 + s); pot(s * 1.5, back - 0.55, 0.3, 0.5, lin(0xa8593f), 0.42); }
    for (const [a, b] of [[2.6, 4.3], [5.0, 6.7], [-4.3, -2.6], [-6.7, -5.0]]) flowerBox(a, b);
    out.own.push({ x0: -wx, x1: wx, z0: back, z1: back + 12, y0: top, y1: top + 3.4 * 2, kind: "stone", tint: 0xe6d9c0, roof: 1 });
    solid(-wx, T, back, wx, top, back + 0.4);
  } else if (rung === 1) {
    const wx = hl + 0.6, top = T + 3.6, wash = lin(0xe7b48c);
    wallQ(-wx, T, wx, top, back, wash); S.box(-wx, top - 0.25, back - 0.26, wx, top, back + 0.1, cream, { bottom: true }); S.box(-wx, T, back - 0.05, wx, T + 0.3, back, mul(cream, 0.8));
    for (const x of [-5.4, 0, 5.4]) {
      S.box(x - 0.98, T, back - 0.06, x + 0.98, T + 2.72, back, cream); S.box(x - 1.1, T + 2.72, back - 0.22, x + 1.1, T + 2.84, back, cream, { bottom: true });
      opening(x, T + 0.02, 1.5, 2.45, back - 0.06, 2, lin(0xf0e8d8), { bars: [0.3, 0.72], room: 4 });
      for (const s of [-1, 1]) { const a = x + s * 1.52, sh = lin(0x3f6b62); S.box(a - 0.42, T + 0.05, back - 0.06, a + 0.42, T + 2.55, back, sh); for (let i = 0; i < 22; i++) S.box(a - 0.35, T + 0.18 + i * 0.105, back - 0.085, a + 0.35, T + 0.245 + i * 0.105, back - 0.05, mul(sh, 1.25), { bottom: true, lowCol: mul(sh, 0.6) }); }
    }
    for (const x of [-2.7, 2.7]) lampOn(x, T + 2.2, back);
    cafeSet(S, 3.9, 4.9, T, [lin(0x3f6b62), cream], 5); bench(S, -4.4, 6.35, T, Math.PI); for (const [x, c] of [[-4.8, 0xd98f4e], [-4.0, 0x5d8a86]]) S.ball(x, T + 0.62, 6.35, 0.19, lin(c), 10, 7, 0.9);
    pot(-7.3, 4.6, 0.34, 0.55, lin(0xb0633f), 0.5); pot(7.3, 5.6, 0.34, 0.55, lin(0xb0633f), 0.5); pot(-7.4, 1.6, 0.22, 0.36, lin(0x7c9a94)); S.ball(-7.4, T + 0.5, 1.6, 0.26, mul(C.hedge, 1.2), 8, 6); pot(7.5, 1.2, 0.22, 0.36, lin(0xd0a050)); S.ball(7.5, T + 0.5, 1.2, 0.26, mul(C.hedge, 1.2), 8, 6);
    for (const [px, pz, pr] of [[-7.3, 4.6, 0.34], [7.3, 5.6, 0.34], [-7.4, 1.6, 0.22], [7.5, 1.2, 0.22]]) solid(px - pr, T, pz - pr, px + pr, T + 0.7, pz + pr);
    for (const [a, b] of [[2.9, 4.6], [5.4, 7.1], [-5.0, -3.3], [-7.4, -5.7]]) flowerBox(a, b);
    out.own.push({ x0: -wx, x1: wx, z0: back, z1: back + 12, y0: top, y1: top + 3.4 * 2, kind: "plaster", tint: 0xe7b48c, roof: 1 }, { x0: -hl, x1: hl, z0: -0.36, z1: back + 2, y0: PAVE, y1: T - 0.3, kind: "shop", tint: 0xe8ddc8 });
    solid(-wx, T, back, wx, top, back + 0.4);
  } else if (rung === 2) {
    const top = T + 3.3, frame = lin(0x2f3336), wood = lin(0x9a6a42);
    wallQ(-hl, T, hl, top, back, cream); for (const x of [-7.4, -2.5, 2.5, 7.4]) opening(x, T + 0.03, 4.3, 2.6, back, 2, frame, { room: 5.2, f: 0.06 });
    // Pergola over the back half: slats throw their shade on the boards.
    for (const x of [-8.6, 8.6]) { S.box(x - 0.07, T, 4.35, x + 0.07, T + 2.72, 4.49, wood); solid(x - 0.07, T, 4.35, x + 0.07, T + 2.72, 4.49); } S.box(-9.2, T + 2.72, 4.34, 9.2, T + 2.9, 4.5, wood, { bottom: true });
    for (let x = -9; x <= 9; x += 0.6) S.box(x - 0.03, T + 2.9, 4.0, x + 0.03, T + 3.04, back, mul(wood, 1.1), { bottom: true });
    const cush = lin(0xd9d2c4), base = lin(0x7a5638);
    for (const [a, b, c, d] of [[-7.4, 6.9, -4.2, 7.8], [-8.3, 5.0, -7.4, 7.8]]) { S.box(a, T + 0.1, b, c, T + 0.3, d, base); S.box(a + 0.04, T + 0.3, b + 0.04, c - 0.04, T + 0.46, d - 0.04, cush); }
    S.box(-7.4, T + 0.3, 7.6, -4.2, T + 0.85, 7.82, cush); S.box(-8.34, T + 0.3, 5.0, -8.12, T + 0.85, 7.82, cush); for (const [x, z, c] of [[-6.9, 7.4, 0xc4703c], [-4.8, 7.4, 0x47656b], [-7.9, 5.5, 0xd8b25a]]) S.ball(x, T + 0.63, z, 0.2, lin(c), 10, 7, 0.95);
    S.box(-6.3, T, 5.5, -5.2, T + 0.32, 6.2, wood); S.tube(-5.8, T + 0.32, 5.85, -5.8, T + 0.5, 5.85, 0.05, 0.03, cream, 8);
    for (const x of [4.6, 6.2]) { S.box(x - 0.34, T + 0.2, 5.3, x + 0.34, T + 0.3, 7.0, base, { bottom: true }); S.box(x - 0.31, T + 0.3, 5.32, x + 0.31, T + 0.38, 6.6, cush); S.quad([x + 0.31, T + 0.38, 6.55], [x - 0.31, T + 0.38, 6.55], [x - 0.31, T + 0.86, 7.15], [x + 0.31, T + 0.86, 7.15], cush); S.quad([x - 0.31, T + 0.32, 6.6], [x + 0.31, T + 0.32, 6.6], [x + 0.31, T + 0.82, 7.2], [x - 0.31, T + 0.82, 7.2], base); for (const z of [5.4, 6.9]) S.box(x - 0.3, T, z, x + 0.3, T + 0.2, z + 0.06, base); }
    for (const s of [-1, 1]) { const a = s > 0 ? hl - 0.85 : -hl + 0.25, tr = lin(0x55504a); planterBox(S, a, 1.6, a + 0.6, 4.1, T, 0.5, tr, [lin(0xd8c9e8), lin(0x9a7ab8)], 60 + s); out.pots.push([a + 0.3, 2.1, 0.46, T + 0.4], [a + 0.3, 3.5, 0.54, T + 0.4]); }
    out.own.push({ x0: -hl, x1: hl, z0: gz + 0.12, z1: 21, y0: PAVE, y1: T - 0.32, kind: "plaster", tint: 0xdcd2c0 }, { x0: -hl, x1: hl, z0: back, z1: 21, y0: top, y1: top + 3.4 * 7, kind: "plaster", tint: 0xdcd2c0, roof: 1 });
    solid(-hl, T, back, hl, top, back + 0.4);
  } else if (rung === 3) {
    const par = lin(0xa8a49a), house = lin(0xb9a78c), sx = -7.4;
    for (const s of [-1, 1]) { const x = s * (hl - 0.18); S.box(x - 0.18, T, 7.0, x + 0.18, T + 1.05, back, par); S.box(x - 0.24, T + 1.05, 7.0, x + 0.24, T + 1.13, back, mul(par, 1.15), { bottom: true }); } S.box(-hl, T, back - 0.36, hl, T + 1.05, back, par); S.box(-hl, T + 1.05, back - 0.42, hl, T + 1.13, back + 0.06, mul(par, 1.15), { bottom: true });
    // Stair head: the door you came up through, its lamp and its sign.
    wallQ(sx - 1.7, T, sx + 1.7, T + 2.85, 8.4, house, 1.6); S.box(sx - 1.7, T, 8.41, sx + 1.7, T + 2.85, 12, house); S.box(sx - 1.9, T + 2.85, 8.15, sx + 1.9, T + 3.0, 12.2, mul(par, 0.8), { bottom: true });
    S.box(sx - 0.56, T, 8.32, sx + 0.56, T + 2.16, 8.41, mul(iron, 1.6)); S.box(sx - 0.46, T + 0.02, 8.29, sx + 0.46, T + 2.06, 8.33, lin(0x7a3326)); S.box(sx - 0.3, T + 1.2, 8.27, sx + 0.3, T + 1.8, 8.3, mul(iron, 1.4)); I.quad([sx + 0.25, T + 1.25, 8.262], [sx - 0.25, T + 1.25, 8.262], [sx - 0.25, T + 1.75, 8.262], [sx + 0.25, T + 1.75, 8.262], W1, [0.1, 0.55, 0.25, 0.95]); S.box(sx + 0.3, T + 0.98, 8.2, sx + 0.38, T + 1.02, 8.3, steel);
    lampOn(sx - 1.05, T + 2.2, 8.4); S.box(sx - 0.75, T, 7.7, sx + 0.75, T + 0.05, 8.3, lin(0x4a4640));
    // Air handlers, a duct, the water tank on its legs.
    for (const [x, z] of [[1.6, 10.2], [4.2, 10.2]]) { S.box(x - 1, T + 0.18, z - 0.8, x + 1, T + 1.35, z + 0.8, C.ac, { bottom: true }); for (const q of [-0.8, 0.8]) S.box(x + q - 0.08, T, z - 0.7, x + q + 0.08, T + 0.18, z + 0.7, iron); S.tube(x, T + 1.35, z, x, T + 1.47, z, 0.58, 0.58, mul(steel, 0.7), 18); S.tube(x, T + 1.47, z, x, T + 1.475, z, 0.5, 0.5, C.dark, 18); for (let i = 0; i < 9; i++) S.box(x - 0.85, T + 0.32 + i * 0.1, z - 0.825, x + 0.85, T + 0.36 + i * 0.1, z - 0.79, mul(C.ac, 0.55), { bottom: true }); }
    M.box(5.2, T + 0.5, 9.9, 8.2, T + 1.05, 10.5, mul(steel, 0.9), { bottom: true }); for (const x of [5.9, 6.9]) M.box(x, T + 0.46, 9.86, x + 0.05, T + 1.09, 10.54, steel);
    { const x = 8.9, z = 12.2; for (const a of [-1.05, 1.05]) for (const b of [-1.05, 1.05]) S.tube(x + a, T, z + b, x + a * 0.9, T + 2.1, z + b * 0.9, 0.07, 0.07, iron, 6); S.box(x - 1.3, T + 2.05, z - 1.3, x + 1.3, T + 2.2, z + 1.3, C.wood, { bottom: true }); S.tube(x, T + 2.2, z, x, T + 4.9, z, 1.45, 1.4, lin(0x8a6444), 22); for (const y of [2.5, 3.2, 3.9, 4.6]) S.tube(x, T + y, z, x, T + y + 0.06, z, 1.47, 1.47, iron, 22); S.tube(x, T + 4.9, z, x, T + 5.9, z, 1.6, 0.06, lin(0x5d4a3a), 22); }
    // Two deckchairs facing the evening, and bulbs strung over them.
    for (const [x, c] of [[2.3, 0xc4552f], [3.5, 0x2f6a72]]) { const col = lin(c), q = [[x + 0.28, T + 0.28, 6.7], [x - 0.28, T + 0.28, 6.7], [x - 0.28, T + 0.42, 6.15], [x + 0.28, T + 0.42, 6.15]]; S.quad(q[3], q[2], q[1], q[0], col); S.quad([x + 0.28, T + 0.28, 6.7], [x - 0.28, T + 0.28, 6.7], [x - 0.28, T + 0.98, 7.35], [x + 0.28, T + 0.98, 7.35], col); S.quad([x - 0.28, T + 0.28, 6.72], [x + 0.28, T + 0.28, 6.72], [x + 0.28, T + 0.98, 7.37], [x - 0.28, T + 0.98, 7.37], mul(col, 0.6)); for (const s of [-0.3, 0.3]) { S.tube(x + s, T, 7.2, x + s, T + 0.46, 6.1, 0.02, 0.02, C.wood, 5); S.tube(x + s, T, 6.3, x + s, T + 1.02, 7.4, 0.02, 0.02, C.wood, 5); } }
    S.box(2.75, T, 6.8, 3.05, T + 0.34, 7.15, C.wood); S.tube(6.6, T, 7.3, 6.6, T + 3.1, 7.3, 0.04, 0.03, iron, 6);
    { let p = null; for (let i = 0; i <= 22; i++) { const k = i / 22, x = -5.7 + 12.3 * k, z = 8.3 - k, y = T + 2.9 + 0.2 * k - 0.62 * (1 - Math.pow(2 * k - 1, 2)); if (p) S.tube(p[0], p[1], p[2], x, y, z, 0.007, 0.007, iron, 3); if (i % 2) E.ball(x, y - 0.06, z, 0.042, mul([1, 0.68, 0.34], 2.6), 7, 5, 1.25); p = [x, y, z]; } }
    S.tube(-10.6, T, 9.2, -10.6, T + 6.5, 9.2, 0.07, 0.03, C.steel, 6); for (const y of [3.4, 4.4, 5.2]) S.box(-11.2, T + y, 9.18, -10.0, T + y + 0.03, 9.21, C.steel);
    out.own.push({ x0: -hl, x1: hl, z0: gz + 0.12, z1: back, y0: PAVE, y1: T - 0.32, kind: "stone", tint: 0xd8c7a6 });
    out.sign = [sx, T + 2.42, 8.33];
    solid(sx - 1.7, T, 8.4, sx + 1.7, T + 3, 12); solid(0.6, T, 9.4, 5.2, T + 1.5, 11);
  } else {
    const top = T + 4.2, fin = bronze;
    opening(0, T + 0.02, platLen - 0.6, 3.75, back, 14, fin, { room: 9.5, f: 0.08, bars: [0.72] }); for (let i = 0; i <= 14; i++) { const x = -hl + 0.3 + (platLen - 0.6) * i / 14; S.box(x - 0.04, T, back - 0.42, x + 0.04, T + 3.8, back - 0.1, fin); }
    S.box(-hl, T + 3.8, 4.7, hl, T + 4.05, back + 0.2, lin(0x3a342f), { bottom: true, lowCol: lin(0x4a3a2c) }); for (let i = 0; i < 9; i++) { const x = -hl + 1.6 + i * (platLen - 3.2) / 8; E.quad([x - 0.5, T + 3.79, 5.3], [x + 0.5, T + 3.79, 5.3], [x + 0.5, T + 3.79, 5.36], [x - 0.5, T + 3.79, 5.36], mul([1, 0.74, 0.44], 2.6), null, [0, -1, 0]); }
    // Light lines: along the glass and under the handrail, low enough to keep the night.
    E.box(-hl, T, gz + 0.02, hl, T + 0.012, gz + 0.045, mul([1, 0.66, 0.32], 1.5)); E.quad([-hl, railY - 0.042, -0.385], [hl, railY - 0.042, -0.385], [hl, railY - 0.042, -0.405], [-hl, railY - 0.042, -0.405], mul([1, 0.7, 0.4], 1.6), null, [0, -1, 0]); E.quad([hl, railY - 0.075, -0.385], [-hl, railY - 0.075, -0.385], [-hl, railY - 0.042, -0.385], [hl, railY - 0.042, -0.385], mul([1, 0.7, 0.4], 1.1));
    for (const s of [-1, 1]) {                                          // coin viewers, and low benches
      const x = s * 7.2, z = 2.1, m = lin(0x8a949c); M.tube(x, T, z, x, T + 0.04, z, 0.2, 0.2, m, 16); M.tube(x, T, z, x, T + 1.12, z, 0.06, 0.05, m, 10); M.tube(x, T + 1.08, z, x, T + 1.2, z, 0.1, 0.08, m, 12); for (const q of [-0.08, 0.08]) { M.tube(x + q, T + 1.3, z + 0.17, x + q, T + 1.27, z - 0.22, 0.06, 0.078, m, 12); S.tube(x + q, T + 1.27, z - 0.215, x + q, T + 1.2695, z - 0.225, 0.062, 0.062, C.dark, 12); } M.box(x - 0.14, T + 1.17, z - 0.1, x + 0.14, T + 1.38, z + 0.12, m, { bottom: true });
      solid(x - 0.2, T, z - 0.2, x + 0.2, T + 1.4, z + 0.2);
      S.box(s * 4.6 - 1.1, T + 0.36, 6.4, s * 4.6 + 1.1, T + 0.44, 6.9, C.wood, { bottom: true }); for (const q of [-0.9, 0.9]) S.box(s * 4.6 + q - 0.04, T, 6.45, s * 4.6 + q + 0.04, T + 0.36, 6.85, iron); pot(s * 9.4, 6.7, 0.36, 0.6, lin(0x35383c), 0.5);
      solid(s * 4.6 - 1.1, T, 6.4, s * 4.6 + 1.1, T + 0.44, 6.9); solid(s * 9.4 - 0.36, T, 6.34, s * 9.4 + 0.36, T + 0.9, 7.06); }
    out.own.push({ x0: -hl, x1: hl, z0: gz + 0.12, z1: 28, y0: PAVE, y1: T - 0.3, kind: "glass", tint: 0x9fb6c4 }, { x0: -hl, x1: hl, z0: back + 0.2, z1: 28, y0: top, y1: top + 3.4 * 6, kind: "glass", tint: 0x9fb6c4, roof: 1 });
    solid(-hl, T, back, hl, top, back + 0.4);
  }

  // --- the lantern's crane: a swan neck off the edge, so the flame hangs over the drop ---
  const lx = -0.78, lz = -2.9, ly = T + 2.16, px = -1.75, pz = -0.62;
  {
    const crane = ironwork ? iron : lin(0x33383d), pts = [[px, T - 0.5, pz], [px, T + 1.2, pz], [px, T + 2.05, pz - 0.03], [px + 0.12, T + 2.36, pz - 0.34], [px + 0.4, T + 2.48, pz - 0.98], [px + 0.76, T + 2.44, pz - 1.72], [lx, T + 2.34, lz + 0.05], [lx, T + 2.24, lz]].map((p) => new THREE.Vector3(...p));
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "centripetal"), low ? 24 : 44, 0.0125, 6); S.add(g, new THREE.Matrix4(), crane); g.dispose();
    const br = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[px, T + 1.5, pz], [px + 0.05, T + 1.95, pz - 0.28], [px + 0.2, T + 2.16, pz - 0.66], [px + 0.42, T + 2.47, pz - 1.0]].map((p) => new THREE.Vector3(...p))), 16, 0.0075, 5); S.add(br, new THREE.Matrix4(), crane); br.dispose();
    const ring = new THREE.TorusGeometry(0.022, 0.006, 5, 12); S.add(ring, new THREE.Matrix4().makeTranslation(lx, ly + 0.05, lz), crane); ring.dispose();
    S.ball(px, T + 2.02, pz - 0.03, 0.026, ironwork ? brass : crane, 8, 6); for (const y of [T - 0.42, T - 0.12]) S.box(px - 0.05, y, pz - 0.03, px + 0.05, y + 0.07, -0.5, crane, { bottom: true });
  }
  out.lantern = { x: lx, y: ly, z: lz, mount: "hook", ry: 0.5, scale: 1.15, maxI: [0.5, 0.45, 0.6, 0.85, 0.7][rung] };

  // --- what shows the wind: a ribbon tied by the lantern, and a flag on the roof ---
  // They stand out when a gust blows, which on the roof is when to lean.
  const cloth = (len, hgt, x, y, z, col) => {
    const g = new THREE.PlaneGeometry(len, hgt, 18, hgt > 0.2 ? 6 : 2); g.translate(len / 2, 0, 0);
    const m = new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: 0.8 });
    m.onBeforeCompile = (s) => { s.uniforms.uT = uT; s.uniforms.uG = uGust; s.uniforms.uL = { value: len }; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT, uG, uL;").replace("#include <begin_vertex>", `#include <begin_vertex>
      { float k = position.x / uL, g = clamp(uG, 0., 1.), dr = mix(1.2, .12, g); transformed.x = position.x * cos(dr * k); transformed.y -= position.x * sin(dr) * mix(.9, .25, g); transformed.z += sin(k * 7. - uT * mix(3., 13., g)) * .13 * k * uL; }`); };
    const f = add(g, m, 1, 1); f.position.set(x, y, z); f.userData.noPick = true;
  };
  if (rung >= 2) for (const [d, l] of [[0, 0.62], [0.05, 0.46]]) cloth(l, 0.045, lx + 0.01, ly + 0.17 - d, lz + 0.02, 0xc8382a);
  if (rung === 3) {
    S.tube(2.1, T - 0.3, -0.66, 2.1, T + 3.5, -0.66, 0.025, 0.018, C.steel, 6); S.ball(2.1, T + 3.52, -0.66, 0.04, brass, 8, 6);
    cloth(1.15, 0.62, 2.12, T + 3.14, -0.66, 0xc23b2c);
  }

  // --- meshes ---
  const deckMat = () => {
    if (rung === 0) { const t = pavingTex(); return { map: t.map, normalMap: t.normal, roughness: 0.8, color: 0xf0e4d0 }; }
    if (rung === 1) return { map: tileTex().map, roughness: 0.5 };
    if (rung === 2) { const t = makePlankMaps(); return { map: t.albedo, normalMap: t.normal, roughnessMap: t.roughness, color: 0xd9c3a4 }; }
    if (rung === 3) { const t = pavingTex(); return { map: t.map, normalMap: t.normal, normalScale: new THREE.Vector2(0.35, 0.35), roughness: 0.92, color: 0xb4b2ac }; }
    const t = makeConcreteMaps(); return { map: t.albedo, normalMap: t.normal, normalScale: new THREE.Vector2(0.3, 0.3), roughness: 0.38, metalness: 0.1, color: 0x9aa0a8 };
  };
  const wetK = H.wet ? 0.55 : 1, dm = deckMat(); dm.roughness *= wetK; if (H.wet) dm.color = new THREE.Color(dm.color || 0xffffff).multiplyScalar(0.72);
  add(D.build(), new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true }, dm)), 1, 1);
  add(S.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }), 1, 1);
  if (M.nv) add(M.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rung === 4 ? 0.62 : 0.4, metalness: rung === 4 ? 0.45 : 0.75 }), 1, 1);
  if (W.nv) { const t = makePlasterMaps(); add(W.build(), new THREE.MeshStandardMaterial({ map: t.albedo, normalMap: t.normal, vertexColors: true, roughness: 0.9, color: 0xffffff }), 1, 1); }
  if (I.nv) { const k = 0.42 + night * 0.75; add(I.build(), new THREE.MeshBasicMaterial({ map: interiorTex(["cafe", "home", "home", "home", "lobby"][rung]).map, color: new THREE.Color(k, k, k) })).userData.noPick = true; }
  if (E.nv) { const m = add(E.build(), new THREE.MeshBasicMaterial({ vertexColors: true })); m.userData.noPick = m.userData.ssaoSkip = true; }
  if (G.nv) { const m = add(G.build(), new THREE.MeshStandardMaterial({ map: paneTex().map, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.08, metalness: 0, envMapIntensity: 1.6 }), 0, 0, 2); m.userData.noPick = m.userData.ssaoSkip = true; }
  // Two warm lamps at most; by day they are only a hint.
  const lamp = (x, y, z, i, d) => { const l = new THREE.PointLight(0xffb870, i, d, 1.7); l.position.set(x, y, z); l.userData.noContextGrade = true; scene.add(l); };
  if (rung === 0) lamp(0, T + 2.2, 6.2, 2.2, 7); if (rung === 1) lamp(0, T + 2.0, 6.1, 1.2, 6);
  if (rung === 3) { lamp(1, T + 2.4, 7.4, 7, 11); lamp(-8.4, T + 2.1, 7.9, 4, 7); } if (rung === 4) { lamp(-5, T + 3.2, 4.6, 20, 18); lamp(5, T + 3.2, 4.6, 20, 18); }
  return out;
}

const RAIL_R = 0.038;   // a handrail a hand can close on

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
  const glassDepth = hasGlass ? Math.min(1.8, platDepth * 0.42) : 0;

  // ---------- Hour, sky, light ----------
  // One record (hour of the rung + this visit's weather) colours the sky, the
  // haze, the reflections and the lamps, so they cannot disagree.
  const H = cityHour(rung, ctx);
  scene.background = new THREE.Color(H.hor[0], H.hor[1], H.hor[2]);
  const sky = buildSky(H);
  scene.add(sky);
  const sun = new THREE.DirectionalLight(new THREE.Color(...H.sunCol), H.sunI);
  const reach = [44, 46, 78, 125, 150][rung];     // half-width of the shadowed city
  const sunAt = new THREE.Vector3(0, rung > 1 ? DROP * 0.45 : 0, -reach * 0.42);
  sun.target.position.copy(sunAt); sun.position.copy(sunAt).addScaledVector(H.sunDir, 420);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(quality === "high" ? 2048 : 1024);
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 60, far: 860 });
  sun.shadow.bias = -0.0006;
  sun.userData.noContextGrade = true;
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
    rung, hour: H, offsetZ: offZ, reach: [250, 270, 400, 560, 640][rung],
    own: perch.own, pots: perch.pots,
    row: rung < 2 ? { z0: perch.own[0].z0 - offZ, z1: perch.own[0].z1 - offZ, gap: perch.own[0].x1 } : null,
    reserve: rung < 2 ? null : [-halfLen - 1.5, -5, halfLen + 1.5, 30],
  });
  scene.add(city.group);
  const motes = buildMotes(H, low ? 40 : 90); if (rung > 0) scene.add(motes.mesh);
  const rain = H.wet ? buildRain(low ? 260 : 700) : null; if (rain) scene.add(rain.mesh);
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
    const chalk = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshStandardMaterial({ map: chalkTex().map, transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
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
  camera.updateProjectionMatrix();

  // Fence-shake state: which segments are wobbling, and timer
  let shakeT = 0, railStill = true;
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
    // Bigger than life above the second floor, or it is gone at once.
    const r = DROP > 10 ? 0.14 : 0.035;
    const coin = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, r * 0.18, 18),
      new THREE.MeshStandardMaterial({ color: 0xe9c25a, metalness: 0.75, roughness: 0.28, emissive: 0x6a4a10, emissiveIntensity: 0.5 })
    );
    coin.position.set(x + (Math.random() - 0.5) * 0.05, y, Math.min(z, -0.5));   // always clear of the edge
    coin.userData = { noPick: true, vy: -1.5, vx: (Math.random() - 0.5) * 0.6, vz: -1 - Math.random() * 1.5,
                      spinX: (Math.random() - 0.5) * 6, spinZ: (Math.random() - 0.5) * 4,
                      landed: false, eng: hCoach.engaged, fallT: 0, watchT: 0 };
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

  // ---- The coach: the alarm, this trial's card, alarm-or-not prompts ----
  // Same learning loop as the creature realms (makeCreatureCoach). "Distance"
  // is how far you stand from the rail; the alarm rises as you walk up to the
  // edge and look down, and falls while you stay there.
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
      { id: "settle", icon: "〰", required: true, text: window.t("dc.gSettle", "Stay until your alarm settles") },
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
      initialPos: [0, cameraY, Math.max(1.4, platDepth - 2.5)],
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
      tpShoulder: 0.55, tpDistance: 4.2, tpHeight: 0.5,
    },
    // What the third-person camera must not pass: the walls behind you.
    collisionObjects,
    lantern: perch.lantern,
    environment: cityEnvironment(H),
    conditions: { hour: ["morning", "noon", "afternoon", "golden", "night"][rung], weather: H.weather },
    vary: { daylight: 0 },   // the hour is ours (cityHour); no generic re-grade on top
    hands: { skinColor: 0xd4a07a, sleeveColor: 0x2d3a52 },
    surface: "hard",
    groundY: platTopY, // body feet pinned to the platform surface
    // Wind exposure scales with rung height. The Body's scarf and hair-flutter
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
          window.PhobiaFX.contextPrompt(window.t("sc.h.rail", "The railing is solid. It moves a little — it's strong."), 3500, { reply: true });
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
    update(t, controls, dt) {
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
        controls.opts.surface = onGlass ? "glass" : "hard";
        if (onGlass && !_wasOnGlass) {
          if (!_glassCrossed) { _glassCrossed = true; hCoach.pulse(0.22, "glass", hLastDist); }
          if (controls.kickShake) controls.kickShake(0.02);
          try { window.PhobiaAudio?.object?.("glass_floor", { x: controls.position.x, y: platTopY, z: controls.position.z }); } catch {}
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
      const swayBoost = (h > 0.85 ? 2.2 : 1.0) * mScale;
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
        if (_gustPeak > 0.9 && h > 0.5 && controls && controls.kickShake
            && !controls._reduceMotion) {
          controls.kickShake(0.02 + _gustPeak * 0.025);
        }
      }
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
      // scarf flutter, and a subtle stomach-drop FOV punch.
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
        // which popped the FOV, howl cadence and scarf all at once.
        const vk = vertigo > _vertigoSm ? 3.5 : 1.6;
        _vertigoSm += (vertigo - _vertigoSm) * Math.min(1, (dt || 0.016) * vk);
        vertigo = _vertigoSm;
        // Feed the unified Fear state. Proximity drives the bulk; gaze (pitch
        // looking down) adds the second axis; duration is built up by Fear
        // itself when the player stays in-zone. The Fear value then drives
        // ALL effects — visual, audio, narration — through a single channel.
        // The alarm is the coach's (see hCoach): distance to the rail, how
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
            if (hCoach.everSettled) hCoach.goalDone("settle");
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
      if (window.PhobiaAudio && window.PhobiaAudio.windHowl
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
        if (isDown && !active._lastWasLookingDown) active._fovPunchT = 0.5;
        active._lastWasLookingDown = isDown;
        let punch = 0;
        if (active._fovPunchT > 0) {
          const k = active._fovPunchT / 0.5;
          punch = Math.sin(k * Math.PI) * 5;
          active._fovPunchT -= dt || 0.016;
        }
        const fovTarget = baseFov + vertigo * 9 + punch;
        active._fovSm = (active._fovSm == null)
          ? baseFov
          : active._fovSm + (fovTarget - active._fovSm) * Math.min(1, (dt || 0.016) * 5);
        camera.fov = active._fovSm;
        camera.updateProjectionMatrix();
      }

      // Sync the body's wind exposure with the vertigo intensity so the scarf
      // flaps harder + hair flutters more when the user is at the edge.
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
        // Reach for the railing once you're within ~1.5 m of it
        const reach = edgeProx > 0.4 ? Math.min(1, (edgeProx - 0.4) * 2.5) : 0;
        // Lean forward steeply when peering over the edge or auto-lean fired
        const lean = Math.max(_leanEnv, (edgeProx * 0.5 + lookDown * 0.7) * 0.85 * (1 - _leanEnv));
        // Arm spread for high-wind balance (only at scary heights, h > 0.6)
        const armSpread = h > 0.6 ? Math.min(0.4, vertigo * 0.5) : 0;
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
          } else if (reach > 0.25 && Math.cos(controls.yaw) > 0.2 && z > -0.55) {
            let gripY = cameraY - 0.5;
            if (shakeT > 0) {
              // Knuckles ride the wobbling segment while the metal visibly
              // moves — pinning them to the static rail height broke the grip.
              let best = null, bestD = Infinity;
              for (const seg of railSegments) {
                const d = Math.abs(seg.userData.baseX - controls.position.x);
                if (d < bestD) { bestD = d; best = seg; }
              }
              if (best) gripY = best.position.y;
            }
            // (The palm lies on TOP of the tube: aimed at its centre, both
            // hands sat inside the metal and only the forearms showed.)
            _railGrip.set(controls.position.x, gripY + RAIL_R, -0.4);
            active.hands.setReachTarget(_railGrip, {
              hand: "both", grip: "wrap", normal: _UP, palm: true, spread: 0.24, maxReach: 0.74,
            });
            _gripSteady = reach;
          } else {
            active.hands.clearReachTarget();
            _gripSteady = 0;
          }
        }
      }

      uTime.value = t; sky.material.uniforms.uP.value.w = t;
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
            hand: "right", grip: "wrap", curl: 0.5, normal: _UP, palm: true, contact: false, maxReach: 0.7,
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
      // Fence-shake animation — segments near the user wobble for 1 s after click
      if (shakeT > 0) {
        const dt2 = dt || 0.016;
        shakeT = Math.max(0, shakeT - dt2 * 1.6);
        const userX = controls ? controls.position.x : 0;
        for (const seg of railSegments) {
          const distFromUser = Math.abs(seg.userData.baseX - userX);
          // Closer segments shake harder
          const localAmt = Math.max(0, 1 - distFromUser / 4) * shakeT;
          const phase = t * 22 + seg.userData.baseX;
          seg.position.y = seg.userData.baseY + Math.sin(phase) * 0.025 * localAmt;
          seg.position.z = seg.userData.baseZ + Math.cos(phase * 0.7) * 0.012 * localAmt;
          seg.rotation.x = Math.sin(phase * 1.1) * 0.035 * localAmt;
        }
        for (const post of railPosts) {
          const distFromUser = Math.abs(post.userData.baseX - userX);
          const localAmt = Math.max(0, 1 - distFromUser / 4) * shakeT;
          post.position.x = post.userData.baseX + Math.sin(t * 24) * 0.015 * localAmt;
        }
        perch.setRail();
        railStill = false;
      } else if (!railStill) {
        // Settle back to base
        railStill = true;
        for (const seg of railSegments) {
          seg.position.y += (seg.userData.baseY - seg.position.y) * 0.2;
          seg.position.z += (seg.userData.baseZ - seg.position.z) * 0.2;
          seg.rotation.x += (0 - seg.rotation.x) * 0.2;
          if (Math.abs(seg.position.y - seg.userData.baseY) > 1e-4) railStill = false;
        }
        for (const post of railPosts) post.position.x += (post.userData.baseX - post.position.x) * 0.2;
        perch.setRail();
      }
    },
    dispose() {
      // (Heartbeat teardown now lives in the global body-feel rig.)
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

export { setupHeights };