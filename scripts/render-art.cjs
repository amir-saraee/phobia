#!/usr/bin/env node
// The pictures of the realms on Home, the realm pages and the results page
// (assets/art/<realm>.webp, 1200×900, and <realm>-s.webp, 600×450), taken from
// the game's own scenes — so what a player taps is what they walk into. Run it
// again whenever a realm's look changes. A realm's everyday place has its own
// picture, <realm>-<place>.webp (see src/app/places.js).
//
// Usage:  node scripts/render-art.cjs [realm …]      (default: all of them)
//         node scripts/render-art.cjs dogs --shot='{"at":[0,0,1]}'
// Needs Google Chrome (override with CHROME=/path/to/chrome), `npm install`
// in scripts/ (puppeteer-core), and cwebp (brew install webp).
"use strict";
const fs = require("fs"), http = require("http"), os = require("os"), path = require("path");
const { execFileSync } = require("child_process");
const puppeteer = require("puppeteer-core");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "assets", "art");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Where the picture is taken from. World: the floor is y = -1, a standing eye
// is y ≈ 0.65, and the player walks toward -z. `wait` is how long the scene
// plays before it is held still. `subject`: x and z are measured from the
// animal (it wanders), not from the middle of the room.
const SHOTS = {
  dogs:     { rung: 2, at: [-0.10, 0.50, 2.7], look: [0.35, -0.45, -2.6], fov: 52, wait: 2500 },
  // (Home is the first thing a frightened person sees: the place leads, the
  // animal stays small. The close-up is the trial's to give, when they choose.)
  spiders:  { rung: 1, subject: true, at: [0.70, -0.22, 1.9], look: [-0.10, -0.72, -1.2], fov: 54, wait: 2500 },
  snakes:   { rung: 2, at: [-0.10, 0.45, 1.5], look: [0.05, -0.35, -3.2], fov: 54, wait: 2500 },
  // (y from the eye up here: the platforms stand at their real heights.)
  heights:  { rung: 3, eye: true, at: [0.30, 0.10, 0.55], look: [-0.15, -0.65, -3.0], fov: 56, wait: 2500 },
  dark:     { rung: 0, at: [0.25, 0.55, 0.2],  look: [0.15, 0.0, -3.4],   fov: 60, wait: 2500 },
  enclosed: { rung: 1, at: [0.4, 0.6, 1.8],  look: [0, 0.1, -2.6],   fov: 60, wait: 2500 },
  needles:  { rung: 0, at: [-0.55, 0.50, 1.35], look: [0.20, -0.15, -1.6], fov: 58, wait: 2500 },
  flying:   { rung: 1, at: [0, 0.72, 11.2], look: [0, 0.42, 0], fov: 58, wait: 2500 },
  // (the lake's own measure: its water lies at y = 0.)
  water:    { rung: 2, at: [0.10, 1.15, -1.2], look: [1.0, 0.75, -8.0], fov: 54, wait: 2500 },
  "dogs-park": { rung: 1, at: [0.10, 0.30, 1.75], look: [0.35, 0.10, -4.0], fov: 56, wait: 2500 },
  "water-pool": { rung: 0, at: [-2.2, 1.25, 2.2], look: [1.4, 0.55, -9], fov: 60, wait: 2500 },
  "needles-dayclinic": { rung: 0, at: [1.0, 0.62, 1.35], look: [-0.62, -0.18, -1.7], fov: 62, wait: 2500 },
  "snakes-reserve": { rung: 1, at: [-0.10, 0.62, 1.5], look: [0.10, -0.10, -4.0], fov: 56, wait: 2500 },
  "heights-daycity": { rung: 2, eye: true, at: [0.35, 0.10, 0.75], look: [-0.10, -0.62, -3.0], fov: 58, wait: 2500 },
  "dark-bedroom": { rung: 0, at: [0.9, 0.7, 1.7], look: [-1.0, -0.5, -2.8], fov: 60, wait: 2500 },
  "enclosed-brightrooms": { rung: 1, at: [0.4, 0.6, 1.8], look: [0, 0.1, -2.6], fov: 60, wait: 2500 },
  "flying-dayflight": { rung: 0, at: [-4.6, 0.75, 2.6], look: [2.6, -0.1, -9], fov: 60, wait: 2500 },
  "spiders-kitchen": { rung: 0, at: [0.62, 0.52, 3.55], look: [-0.92, -0.30, -0.9], fov: 58, wait: 2500 },
};
// Try a framing without editing the table: --shot='{"at":[…]}' (one realm).
const TRY = (process.argv.find((a) => a.startsWith("--shot=")) || "").slice(7);
if (TRY) Object.assign(SHOTS[process.argv.slice(2).find((a) => SHOTS[a])], JSON.parse(TRY));

const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".webp": "image/webp" };
function serve() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]);
    if (p.endsWith("/")) p += "index.html";
    const file = path.normalize(path.join(ROOT, p));
    if (!file.startsWith(ROOT + path.sep) || /[\\/]\.(git|claude)[\\/]/.test(file)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-cache" });
      res.end(buf);
    });
  });
  return new Promise((r) => server.listen(0, "127.0.0.1", () => r(server)));
}

async function shoot(browser, base, name, tmp) {
  const s = SHOTS[name], [realm, place] = name.split("-");
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1200, height: 900, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument((key) => {
    const c = { id: "c-art", name: "Art", bodyType: "woman", skinTone: "fair", hairColor: "brown", hairStyle: "long", topColor: "teal", topStyle: "tee", eyeColor: "hazel", glasses: "none", facialHair: "none", headwear: "none", primaryPhobia: key, additionalPhobias: [], createdAt: Date.now() };
    localStorage.setItem("fobia.characters.v2", JSON.stringify([c]));
    localStorage.setItem("fobia.activeCharacter.v1", c.id);
    for (const [k, v] of [["fobia.consent.v1", "1"], ["fobia.tutorialSeen", "1"], ["fobia.quality", "high"], ["fobia.horror", "1"]]) localStorage.setItem(k, v);
  }, realm);
  if (place) {
    await page.goto(`${base}/#/`, { waitUntil: "load" });
    await page.evaluate((r, p) => window.setPlace(r, p), realm, place);
    await page.evaluate((h) => { location.hash = h; }, `#/${realm}/exposure/${s.rung}`);
  } else await page.goto(`${base}/#/${realm}/exposure/${s.rung}`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__active && document.getElementById("stage") && document.getElementById("stage").dataset.sceneReady === "1", { timeout: 30000 });
  await page.evaluate(() => {
    const st = document.createElement("style");
    // Only the canvas, edge to edge.
    st.textContent = "body *{visibility:hidden!important}#stage,#stage>canvas:first-of-type,#stage canvas[data-engine]{visibility:visible!important}#stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;border:0!important;border-radius:0!important;z-index:99999}#stage>*:not(canvas){display:none!important}";
    document.head.appendChild(st);
    const c = document.querySelector("#trialIntro .expect-chip"); if (c) c.click();
    const go = document.querySelector("#trialIntro .ti-go"); if (go) go.click();
    window.dispatchEvent(new Event("resize"));
  });
  await sleep(s.wait);
  // Stop the game's loop first and let its last frame land: it places the
  // camera itself, and would put it back.
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; try { window.__active.renderer.setAnimationLoop(null); } catch {} });
  await sleep(150);
  await page.evaluate((s) => {
    const A = window.__active, cam = A.camera, sj = A.controls && A.controls.tpSubject;
    const oy = s.eye ? A.controls.position.y : 0;
    const ox = s.subject && sj ? sj.x : 0, oz = s.subject && sj ? sj.z : 0;
    s.at = [s.at[0] + ox, s.at[1] + oy, s.at[2] + oz]; s.look = [s.look[0] + ox, s.look[1] + oy, s.look[2] + oz];
    // The picture is of the place, not of whoever is standing in it.
    if (A.body && A.body.group) A.body.group.visible = false;
    if (A.hands && A.hands.group) A.hands.group.visible = false;
    if (cam.children) cam.children.forEach((o) => { if (!o.isLight) o.visible = false; });
    if (cam.parent && cam.parent !== A.scene) A.scene.attach(cam);
    cam.position.set(...s.at); cam.up.set(0, 1, 0); cam.fov = s.fov; cam.updateProjectionMatrix();
    cam.lookAt(...s.look); cam.updateMatrixWorld(true);
    for (let i = 0; i < 3; i++) window.__renderNow();
  }, s);
  const png = path.join(tmp, name + ".png");
  await page.screenshot({ path: png });
  await ctx.close();
  fs.mkdirSync(OUT, { recursive: true });
  execFileSync("cwebp", ["-quiet", "-q", "80", png, "-o", path.join(OUT, name + ".webp")]);
  execFileSync("cwebp", ["-quiet", "-q", "78", "-resize", "600", "450", png, "-o", path.join(OUT, name + "-s.webp")]);
  const kb = (f) => (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0) + " KB";
  console.log(`${name}: ${kb(name + ".webp")}, ${kb(name + "-s.webp")}`);
}

(async () => {
  const want = process.argv.slice(2).filter((a) => !a.startsWith("--")), realms = want.length ? want : Object.keys(SHOTS);
  const bad = realms.filter((r) => !SHOTS[r]);
  if (bad.length) { console.error("render-art: no shot for " + bad.join(", ")); process.exit(1); }
  const server = await serve(), base = `http://127.0.0.1:${server.address().port}`;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "render-art-"));
  let failed = 0;
  for (const r of realms) {
    // One browser per picture: a page in a background tab stops drawing.
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist", "--mute-audio"] });
    try { await shoot(browser, base, r, tmp); } catch (e) { failed++; console.error(`${r}: ${String(e).slice(0, 200)}`); }
    await browser.close();
  }
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(failed ? 1 : 0);
})();
