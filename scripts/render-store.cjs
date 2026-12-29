#!/usr/bin/env node
// Pictures for the public page (landing/img) and the store listing
// (docs/store/screenshots), taken from the game's own trials. Run it again
// whenever a realm or the trial screen changes its look.
//
//   play shots   the trial as a phone shows it, buttons and all: 1080×1920
//                --wide: the same trial on a computer, 1920×1080
//   scene shots  the place alone, wide, free camera: 1920×1080
//
// Usage:  node scripts/render-store.cjs play  <outDir> [en|fa] [shot …]
//         node scripts/render-store.cjs scene <outDir> [shot …]
//         --set='{"yaw":0.2}' tries a change to one shot without editing it.
//         ROOT=/some/copy serves that copy of the game instead of this one.
// JPEG masters land in outDir; look at them, then copy the keepers.
// Needs Google Chrome (override with CHROME=/path/to/chrome) and
// `npm install` in scripts/ (puppeteer-core).
"use strict";
const fs = require("fs"), http = require("http"), path = require("path");
const puppeteer = require("puppeteer-core");
const ROOT = path.resolve(process.env.ROOT || path.join(__dirname, ".."));
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// near: stand this far (m) from the animal, facing it. pos/yaw/pitch: stand
// there and look that way (radians; 0 looks down -z). wait: seconds of play
// before the picture. tap: selectors tapped first.
const PLAY = {
  title:    { route: "#/", wait: 1.5 },
  // The first minute: two steps from the shape in the hall.
  opening:  { route: "#/", opening: true, tap: ['.op [data-op="go"]', '.op [data-op="go"]'], wait: 2 },
  // goto: stand at x, z in the valley, looking at x, z.
  valley:   { route: "#/valley", valley: true, goto: [4, 3, -2, -6], end: { pitch: -0.02 }, wait: 11 },
  dog:      { realm: "dogs", rung: 4, visit: 8, near: 3.4, aim: 0.06, up: 0.4, wait: 4 },   // --burst=4: it bounds over
  spider: { realm: "spiders", rung: 3, visit: 2, near: 1.25, aim: 0.14, wait: 4 },
  snake: { realm: "snakes", rung: 3, visit: 2, near: 1.7, aim: 0.10, up: 0.15, wait: 4 },
  heights: { realm: "heights", rung: 3, visit: 1, dz: -1.2, end: { yaw: 0.22, pitch: -0.42 }, wait: 4 },
  dark: { realm: "dark", rung: 2, visit: 3, dz: -0.8, wait: 5 },
  lift: { realm: "enclosed", rung: 2, visit: 1, wait: 5 },
  needles: { realm: "needles", rung: 2, visit: 2, wait: 5 },
  flying:   { realm: "flying", rung: 1, visit: 2, pos: [0, 10.6], yaw: 0, end: { yaw: 0, pitch: -0.06 }, wait: 4 },
  water: { realm: "water", rung: 1, visit: 4, dz: -5.5, end: { pitch: -0.2 }, wait: 4 },
};
// World: the floor is y = -1 (the lake's water is y = 0). `eye`: y measured
// from the player's eye. `subject`: x and z measured from the animal.
const SCENE = {
  heights:  { realm: "heights", rung: 3, eye: true, at: [0.30, 0.10, 0.55], look: [-0.15, -0.65, -3.0], fov: 50, wait: 2.5 },
  yard:     { realm: "dogs", rung: 3, at: [-0.10, 0.45, 2.7], look: [0.35, -0.35, -2.6], fov: 44, wait: 2.5 },
  lake:     { realm: "water", rung: 1, at: [0.10, 1.15, -1.2], look: [1.0, 0.75, -8.0], fov: 46, wait: 2.5 },
  // The hero and the share cards: words go on the left, so what matters sits right.
  path:     { realm: "snakes", rung: 3, visit: 2, at: [0.5, 0.1, -1.7], look: [-2.0, -0.3, -5.5], fov: 44, wait: 2.5 },   // past the snake: only the lantern and the path
  "yard-dog": { realm: "dogs", rung: 4, visit: 1, subject: true, at: [-0.5, 0.05, 3.0], look: [-0.82, -0.02, -0.4], fov: 40, wait: 2.5 },
  trail:    { realm: "snakes", rung: 3, at: [-0.10, 0.35, 1.5], look: [0.05, -0.45, -3.2], fov: 46, wait: 2.5 },
  cellar:   { realm: "spiders", rung: 1, at: [0.10, 0.30, 2.4], look: [-0.10, -0.40, -2.0], fov: 52, wait: 2.5 },
};

const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".m4a": "audio/mp4", ".mp3": "audio/mpeg", ".woff2": "font/woff2" };
function serve() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]);
    if (p.endsWith("/")) p += "index.html";
    const file = path.normalize(path.join(ROOT, p));
    if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-cache" });
      res.end(buf);
    });
  });
  return new Promise((r) => server.listen(0, "127.0.0.1", () => r(server)));
}
// Each visit to a trial has its own hour and weather, always the same for the
// same visit number (src/3d/scene-context.js): `visit` picks a good one.
const seed = (page, realm, lang, s = {}) => page.evaluateOnNewDocument((realm, lang, s) => {
  if (s.visit) localStorage.setItem("fobia.sceneVisits.v1", JSON.stringify({ [`${s.realm}:${s.rung}`]: s.visit - 1 }));
  const c = { id: "c-shot", name: lang === "fa" ? "سارا" : "Sara", bodyType: "woman", skinTone: "fair", hairColor: "brown", hairStyle: "long", topColor: "teal", topStyle: "tee", eyeColor: "hazel", glasses: "none", facialHair: "none", headwear: "none", primaryPhobia: realm || "dogs", additionalPhobias: [], createdAt: Date.now() };
  if (realm || s.valley) {   // the title screen is shown as a newcomer meets it
    localStorage.setItem("fobia.characters.v2", JSON.stringify([c]));
    localStorage.setItem("fobia.activeCharacter.v1", c.id);
  }
  for (const [k, v] of [["fobia.consent.v1", "1"], ["fobia.tutorialSeen", "1"], ["fobia.quality", s.quality || "high"], ["fobia.stickUsed", "1"], ["fobia.swipeUsed", "1"], ["fobia.lang", lang], ...(s.opening ? [] : [["fobia.opening.v1", "1"]])]) localStorage.setItem(k, v);
}, realm || null, lang, s);
const ready = (page) => page.waitForFunction(() => !!(window.__active && document.getElementById("stage") && document.getElementById("stage").dataset.sceneReady === "1"), { timeout: 20000 });
const stepIn = (page) => page.evaluate(() => {
  const c = document.querySelector("#trialIntro .expect-chip"); if (c) c.click();
  const go = document.querySelector("#trialIntro .ti-go"); if (go) go.click();
});

const WIDE = process.argv.includes("--wide");
const BURST = Math.max(1, parseInt((process.argv.find((a) => a.startsWith("--burst=")) || "").slice(8), 10) || 1);
async function play(page, base, s, out, lang) {
  await page.setViewport(WIDE ? { width: 1280, height: 720, deviceScaleFactor: 1.5 } : { width: 405, height: 720, deviceScaleFactor: 1080 / 405, isMobile: true, hasTouch: true });
  await seed(page, s.realm, lang, s);
  await page.goto(base + "/" + (s.route || `#/${s.realm}/exposure/${s.rung}`), { waitUntil: "load" });
  if (s.realm) {
    await ready(page);
    await sleep(500); await stepIn(page); await sleep(1200);
    await page.evaluate((s) => {
      const A = window.__active, c = A.controls, p = c.position;
      const face = (yaw, pitch) => { if (yaw != null) c.yaw = c._yawT = yaw; if (pitch != null) c.pitch = c._pitchT = pitch; };
      if (s.near) {
        let cr = null;
        A.scene.traverse((o) => { if (!cr && o.userData && o.userData.parts && o.userData.parts.mixer && o.userData.parts.model && o.position.y > -10) cr = o; });
        const q = c.tpSubject || (cr && cr.position); if (!q) return;
        const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz) || 1;
        if (d > s.near) { p.x = q.x + dx / d * s.near; p.z = q.z + dz / d * s.near; }
        face(Math.atan2(p.x - q.x, p.z - q.z), s.pitch);
      } else {
        if (s.pos) { p.x = s.pos[0]; p.z = s.pos[1]; }
        if (s.dz) p.z += s.dz; if (s.dx) p.x += s.dx;
        face(s.yaw, s.pitch);
      }
    }, s);
  }
  if (s.valley) {
    await page.waitForFunction(() => !!(window.Valley && Valley.scene && Valley.scene.qa && Valley.scene.qa.ctl() && !document.querySelector(".vly-hud").hidden), { timeout: 30000 });
    await page.evaluate(async (s) => {
      const T = Date.now(), nap = (ms) => new Promise((r) => setTimeout(r, ms));
      await nap(1200);
      while (window.Story && Story.isOpen && Date.now() - T < 9000) { document.querySelector(".story-ov .st-skip, .story-ov .btn-primary, .story-ov .st-opt")?.click(); await nap(80); }
      Valley.scene.qa.goto(...s.goto);
      const c = Valley.scene.qa.ctl(); if (s.end && s.end.pitch != null) c.pitch = c._pitchT = s.end.pitch;
    }, s);
  }
  for (const q of s.tap || []) { await sleep(700); await page.evaluate((q) => { const e = document.querySelector(q); if (e) e.click(); }, q); }
  await sleep((s.wait || 3) * 1000);
  // The animal moves, so --burst=4 takes four a second apart to choose from.
  for (let i = 1; i <= BURST; i++) {
    if (s.realm) {
      await page.evaluate((s) => {
        const A = window.__active, c = A.controls, p = c.position, e = s.end || {};
        if (e.yaw != null) c.yaw = c._yawT = e.yaw;
        if (e.pitch != null) c.pitch = c._pitchT = e.pitch;
        if (s.aim == null) return;
        // Look at the animal, a little below it: the buttons cover the foot of the screen.
        let cr = null;
        A.scene.traverse((o) => { if (!cr && o.userData && o.userData.parts && o.userData.parts.mixer && o.userData.parts.model && o.position.y > -10) cr = o; });
        const q = c.tpSubject || (cr && cr.position); if (!q) return;
        const dx = p.x - q.x, dz = p.z - q.z;
        c.yaw = c._yawT = Math.atan2(dx, dz) + (s.turn || 0);
        c.pitch = c._pitchT = Math.atan2((q.y == null ? -1 : q.y) + (s.up || 0) - p.y, Math.hypot(dx, dz)) - s.aim;
      }, s);
      await sleep(450);
    }
    await page.screenshot({ path: BURST > 1 ? out.replace(".jpg", `-${i}.jpg`) : out, type: "jpeg", quality: 88 });
    if (i < BURST) await sleep(550);
  }
  return page.evaluate(() => { const A = window.__active; if (!A || !A.controls) return ""; const c = A.controls, p = c.position; return `pos ${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)} yaw ${(+c.yaw).toFixed(2)} pitch ${(+c.pitch).toFixed(2)}`; });
}

async function scene(page, base, s, out) {
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await seed(page, s.realm, "en", s);
  await page.goto(`${base}/#/${s.realm}/exposure/${s.rung}`, { waitUntil: "load" });
  await ready(page);
  await page.evaluate(() => {
    const st = document.createElement("style");
    st.textContent = "body *{visibility:hidden!important}#stage,#stage>canvas:first-of-type,#stage canvas[data-engine]{visibility:visible!important}#stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;border:0!important;border-radius:0!important;z-index:99999}#stage>*:not(canvas){display:none!important}";
    document.head.appendChild(st);
  });
  await stepIn(page);
  await page.evaluate(() => window.dispatchEvent(new Event("resize")));
  await sleep((s.wait || 2.5) * 1000);
  // Stop the loop and let its last frame land: it places the camera itself.
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; try { window.__active.renderer.setAnimationLoop(null); } catch {} });
  await sleep(150);
  await page.evaluate((s) => {
    const A = window.__active, cam = A.camera, sj = A.controls && A.controls.tpSubject;
    const oy = s.eye ? A.controls.position.y : 0, ox = s.subject && sj ? sj.x : 0, oz = s.subject && sj ? sj.z : 0;
    if (A.body && A.body.group) A.body.group.visible = false;
    if (A.hands && A.hands.group) A.hands.group.visible = false;
    if (cam.children) cam.children.forEach((o) => { if (!o.isLight) o.visible = false; });
    if (cam.parent && cam.parent !== A.scene) A.scene.attach(cam);
    cam.position.set(s.at[0] + ox, s.at[1] + oy, s.at[2] + oz); cam.up.set(0, 1, 0); cam.fov = s.fov; cam.updateProjectionMatrix();
    cam.lookAt(s.look[0] + ox, s.look[1] + oy, s.look[2] + oz); cam.updateMatrixWorld(true);
    for (let i = 0; i < 3; i++) window.__renderNow();
  }, s);
  await page.screenshot({ path: out, type: "jpeg", quality: 90 });
  return "";
}

(async () => {
  const args = process.argv.slice(2).filter((a) => !a.startsWith("--")), kind = args.shift(), outDir = path.resolve(args.shift() || "shots");
  const lang = args[0] === "fa" || args[0] === "en" ? args.shift() : "en";
  const table = kind === "scene" ? SCENE : PLAY, names = args.length ? args : Object.keys(table);
  const set = (process.argv.find((a) => a.startsWith("--set=")) || "").slice(6);
  if (!/^(play|scene)$/.test(kind || "") || names.some((n) => !table[n])) { console.error("render-store: play|scene, then an output folder, then shot names: " + Object.keys(table).join(", ")); process.exit(1); }
  if (set) Object.assign(table[names[0]], JSON.parse(set));
  fs.mkdirSync(outDir, { recursive: true });
  const server = await serve(), base = `http://127.0.0.1:${server.address().port}`;
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist", "--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
  let failed = 0;
  try {
    for (const n of names) {
      const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), t0 = Date.now();
      try {
        const out = path.join(outDir, kind === "scene" ? `scene-${n}.jpg` : `${lang}-${n}${WIDE ? "-wide" : ""}.jpg`);
        const info = await (kind === "scene" ? scene : play)(page, base, table[n], out, lang);
        console.log(`${n}: ${((Date.now() - t0) / 1000).toFixed(0)} s, ${fs.existsSync(out) ? (fs.statSync(out).size / 1024).toFixed(0) + " KB" : BURST + " pictures"} ${info}`);
      } catch (e) { failed++; console.error(`${n}: ${String(e).slice(0, 200)}`); }
      await ctx.close();
    }
  } finally { await browser.close(); server.close(); }
  process.exit(failed ? 1 : 0);
})();
