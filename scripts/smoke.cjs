// Launch smoke test — plays the real game in headless Chrome and fails on any
// page error or broken step. Runs before every push (.githooks/pre-push) and
// by hand:  node scripts/smoke.cjs        (SMOKE_SHOTS=1 keeps screenshots)
//
// It serves the repo itself on a free port (no dev server needed), then:
//   0. before Chrome starts, the two hand-kept lists: every file in sw.js's
//      precache exists (one 404 fails the whole install, so no offline play),
//      and index.html's modulepreload links match src/3d/main.js's static
//      import graph (a drift only costs load time, but it's free to catch)
//   1. first run: home asks which fear (nine tiles, no notice over them) →
//      tap Dogs → consent → straight into trial 1: its opening card stands
//      over the room (holding still), tells the chapter's opening as one
//      card, and a tapped number is the guess and the step in
//   2. trial 1: no orientation card and no blinking chrome; walk to the dog,
//      stay and rate your fear when it asks (never two messages on screen at
//      once), and it ends on those numbers,
//      rate (tap the two readings), complete — with its trial stars logged and
//      shown, and the creator offered for the traveler made on the way in
//   3. the hardest dog trial mounts and runs; a spider and a snake trial run
//      the same coach and complete; so do a heights, a dark and a tight-space
//      trial (walk in — and close the door behind you), and a clinic, an
//      airport and a lake trial
//   4. launch scope: nine realms on the map; a legacy realm shows "coming
//      soon"; ?all=1 opens it
//   5. Persian: the realm page renders RTL with translated trial names, and a
//      scene opens with a translated, right-to-left countdown (when turned
//      on) + intro hint
//   6. phone viewport: landing + gate + creator render with no sideways
//      scroll, in English and in Persian (right-to-left); a real tap works
//      the MRI's controls and never sends the scene fullscreen
//   7. the story: the book renders every chapter; a returning traveler gets
//      "Continue" and Mira's note on home; continuing lands in the next
//      trial, its card offering the page that's waiting; a page at Mira's
//      hut asks, waits for an answer and keeps it; the finale opens only
//      when all nine lanterns burn
//   8. the phone's walking stick follows the thumb with nothing lying over
//      it; a trial in VR (a pretend headset, scripts/fake-headset.js): in
//      from the opening card, standing where the trial starts, walking,
//      turning, Calm, and out again
// Without a GPU (software WebGL) the high tier crawls at a few fps — too slow
// to walk anywhere in time — so off macOS the run uses the low graphics tier.
// Override with SMOKE_QUALITY=auto|low|medium|high.
// Needs Google Chrome (override with CHROME=/path/to/chrome) and
// `npm install` in scripts/ (puppeteer-core).
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const puppeteer = require("puppeteer-core");

const ROOT = path.join(__dirname, "..");
// What the browser gets: the repo itself, or the published copy
// (SMOKE_ROOT=dist after `npm run build`), which is what players run.
const SERVED = path.resolve(ROOT, process.env.SMOKE_ROOT || ".");
const CHROME = process.env.CHROME || (process.platform === "darwin"
  ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  : ["/opt/pw-browsers/chromium", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => fs.existsSync(p)) || "google-chrome");
const SHOTS = process.env.SMOKE_SHOTS ? path.join(ROOT, ".smoke-shots") : null;
const QUALITY = process.env.SMOKE_QUALITY || (process.platform === "darwin" ? "" : "low");
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".webp": "image/webp", ".gltf": "model/gltf+json", ".glb": "model/gltf-binary", ".bin": "application/octet-stream",
  ".hdr": "application/octet-stream", ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".ogg": "audio/ogg", ".wav": "audio/wav", ".wasm": "application/wasm", ".txt": "text/plain", ".woff2": "font/woff2",
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function serve() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]);
    if (p.endsWith("/")) p += "index.html";
    const file = path.normalize(path.join(SERVED, p));
    if (!file.startsWith(SERVED) || /[\\/]\.(git|claude)[\\/]/.test(file)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-cache" });
      res.end(buf);
    });
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

const results = [];
let failed = false;
function check(name, ok, detail = "") {
  results.push(`${ok ? "✓" : "✗"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failed = true;
}

async function newPage(browser, { mobile = false } = {}) {
  const ctx = await browser.createBrowserContext();   // fresh storage per flow
  const page = await ctx.newPage();
  await page.setViewport(mobile
    ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { width: 1280, height: 800 });
  if (QUALITY) await page.evaluateOnNewDocument((q) => { try { localStorage.setItem("fobia.quality", q); } catch {} }, QUALITY);
  // A player at the questions: opens and answers the reads right, and rates
  // the fear when asked, from __fears (the last one again and again; [] never).
  await page.evaluateOnNewDocument(() => {
    window.__fears = [6, 3];
    window.__answer = (realm) => {
      const C = window.__coach; if (!C) return;
      if (C.asking) {
        const F = window.__fears, v = F[Math.min(C.felt.length, F.length - 1)];
        const b = v == null ? null : document.querySelector(`.dc-read.ask.show .dc-opt[data-v="${v}"]`); b && b.click();
        return;
      }
      document.querySelector(".dc-read-offer:not([hidden])")?.click();
      if (C.readId) { const b = document.querySelector(`.dc-read .dc-opt[data-c="${CREATURE_KITS[realm].signals[C.readId].cls}"]`); b && b.click(); }
    };
  });
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push("pageerror: " + String(e).slice(0, 300)));
  page.on("console", (m) => { if (m.type() === "error") page.errors.push("console: " + m.text().slice(0, 300)); });
  page.on("requestfailed", (r) => {
    const u = r.url();
    if (u.startsWith("http://127.0.0.1") && !/favicon/.test(u)) page.errors.push("request failed: " + u.replace(/^http:\/\/127\.0\.0\.1:\d+/, ""));
  });
  return { ctx, page };
}
async function shot(page, name) { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + ".png") }); } }
async function click(page, q) {
  return page.evaluate((q) => {
    let el = null; try { el = document.querySelector(q); } catch {}
    if (!el) el = [...document.querySelectorAll("button, a, [role=button]")].find((b) => b.offsetParent !== null && b.textContent.trim().toLowerCase().includes(q.toLowerCase()));
    if (!el) return false;
    el.click(); return true;
  }, q);
}
async function waitFor(page, fn, ms, arg) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try { if (await page.evaluate(fn, arg)) return true; } catch {}
    await sleep(250);
  }
  return false;
}
const hash = (page) => page.evaluate(() => location.hash);
// A story page (src/story.js) is a full-screen overlay; a player in a hurry
// taps Skip. Returns whether one was showing (optionally a specific page).
async function storyPage(page, beat, ms = 3000) {
  const shown = await waitFor(page, (b) => { const o = document.querySelector(".story-ov"); return !!o && (!b || (window.Story && !window.Story.isSeen(b))); }, ms, beat || null);
  if (shown) { await click(page, ".st-skip"); await sleep(350); }
  return shown;
}

// The trial's opening card: name a fear (optional), tap a number — that is
// stepping in. Returns once the card is gone and the room is live.
async function stepIn(page, v = 6, fear = true) {
  await page.evaluate((fear) => {
    if (!fear) return;
    const c = document.querySelector('#trialIntro [data-action="pick-fear"][data-fear="bite"]') || document.querySelector("#trialIntro .expect-chip");
    c && c.click();
  }, fear);
  await page.evaluate((v) => { const pc = document.querySelector(`#trialIntro .suds-chips[data-for="predictedSuds"] .sc[data-v="${v}"]`); pc && pc.click(); }, v);
  return waitFor(page, () => !document.getElementById("trialIntro") && !document.querySelector("#stage.pre-start"), 4000);
}

async function firstRunAndTrial(browser, base) {
  const { ctx, page } = await newPage(browser);
  await page.goto(base + "/", { waitUntil: "load" });
  check("landing: home asks which fear, nothing over it", await waitFor(page, () =>
    /Lanternwalk/.test((document.querySelector(".home-mark") || {}).textContent || "") && !!document.querySelector(".valley-hero")
    && document.querySelectorAll(".fear-tile[data-action='quick-start']").length === 9 && !document.querySelector(".consent-overlay"), 8000));
  await click(page, ".fear-tile[data-phobia='dogs']");
  check("landing: the first tap asks for consent", await waitFor(page, () => !!document.querySelector(".consent-overlay"), 3000));
  await click(page, "I understand");
  check("first run: one tap lands in trial 1 — no gate page, no slideshow, no creator", await waitFor(page, () => location.hash === "#/dogs/exposure/0" && !!document.getElementById("trialIntro"), 4000)
    && !(await page.evaluate(() => !!document.querySelector(".story-ov"))), await hash(page));
  check("card: the chapter's opening told as one card", await page.evaluate(() =>
    !!document.querySelector('#trialIntro .gate-story [data-action="story-play"][data-beat="dogs.open"]')));
  check("card: the room mounts behind it and holds still", await waitFor(page, async () => {
    const A = window.__active; if (!A || !A.renderer || document.getElementById("stage").dataset.sceneReady !== "1") return false;
    await new Promise((r) => setTimeout(r, 1800));
    const f0 = A.renderer.info.render.frame; await new Promise((r) => setTimeout(r, 900));
    return A.renderer.info.render.frame === f0 && lastRungOutcome === null;
  }, 20000));
  check("first run: a traveler was made for the chosen fear", await page.evaluate(() => { const c = window.Character.loadCharacter(); return !!c && c.primaryPhobia === "dogs"; }));
  await shot(page, "01-gate");
  check("card: a tapped number steps in", await stepIn(page, 6));
  check("trial 1: scene mounts", await waitFor(page, () => !!(window.__active && window.__active.scene && window.__dogCoach), 15000));
  check("card: stepping in turns the chapter's opening, keeps the guess", await page.evaluate(() => window.Story.isSeen("dogs.open") && pendingPrediction && pendingPrediction.predicted === 6));
  // The room comes in almost bare: one opening line, Step out and Calm in one
  // corner, the lantern in the other. No tour card, no countdown, and every
  // action, goal and setting put away until it is useful (src/app/hud.js). A
  // watcher counts how many transient messages are ever on screen at once
  // for the rest of the trial.
  await sleep(2500);
  const bare = await page.evaluate(() => {
    const hit = (q) => { const e = document.querySelector(q); if (!e) return false; const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && (h === e || e.contains(h)); };
    const seen = [...document.querySelectorAll(".stage-wrap button")].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 2 && r.height > 2 && b.checkVisibility({ opacityProperty: true, visibilityProperty: true }); }).map((b) => b.id || b.dataset.cmd || b.className);
    return { extra: !!document.querySelector(".tour-card, .countdown, .cmd-toggle"), hint: !!document.querySelector(".controls-hint"), corners: ["#continueBtn", "#calmBtn", "#hudMore"].filter(hit).length, seen, tools: document.querySelectorAll(".scene-cmd-bar .cmd-btn").length };
  });
  check("trial 1: the room comes in bare — Step out, Calm and the lantern, every tool put away", !bare.extra && bare.hint && bare.corners === 3 && bare.seen.length === 3 && bare.tools > 0, JSON.stringify(bare));
  await page.evaluate(() => {
    window.__maxMsgs = 0;
    const vis = (e) => { if (!e) return false; const cs = getComputedStyle(e); return cs.display !== "none" && cs.visibility !== "hidden" && +cs.opacity > 0.1; };
    window.__msgWatch = setInterval(() => {
      const st = document.getElementById("stage"); if (!st) return;
      const on = [".captions.show", ".ctx-prompt.visible", ".dc-callout.show", ".dc-read.show", ".reach-hint", ".controls-hint", ".hud-held.show"].filter((q) => { const e = document.querySelector(".stage-wrap " + q); return vis(e) && !!(e.textContent || "").trim(); });
      if (on.length > window.__maxMsgs) { window.__maxMsgs = on.length; window.__overlap = on.join(" + "); }
      if (st.classList.contains("chrome-hidden")) window.__chromeHid = true;
    }, 120);
  });
  await shot(page, "02-trial-start");
  // Walk to the dog like a player: face it, hold W until ~2.4 m.
  await page.keyboard.down("KeyW");
  const t0 = Date.now(); let dist = 99;
  while (Date.now() - t0 < 12000) {
    dist = await page.evaluate(() => {
      const A = window.__active; let dog = null;
      A.scene.traverse((o) => { if (!dog && o.userData && o.userData.parts && o.userData.parts.mixer && o.userData.parts.model) dog = o; });
      if (!dog) return 99;
      const c = A.controls, dx = dog.position.x - c.position.x, dz = dog.position.z - c.position.z;
      c.yaw = c._yawT = Math.atan2(-dx, -dz);
      return Math.hypot(dx, dz);
    });
    if (dist < 2.4) break;
    await sleep(100);
  }
  await page.keyboard.up("KeyW");
  check("trial 1: player can walk to the dog", dist < 2.6, `${dist.toFixed(2)} m`);
  // Stay like a player: keep within the zone if the dog wanders off, answer
  // the read-the-dog prompts (correctly), wait for the hold policy.
  let diag = "";
  const met = await (async () => {
    const tEnd = Date.now() + 75000;
    while (Date.now() < tEnd) {
      diag = await page.evaluate(() => {
        const C = window.__coach;
        window.__answer("dogs");
        const A = window.__active; let dog = null;
        A.scene.traverse((o) => { if (!dog && o.userData && o.userData.parts && o.userData.parts.mixer && o.userData.parts.model) dog = o; });
        const c = A.controls, dx = dog.position.x - c.position.x, dz = dog.position.z - c.position.z, d = Math.hypot(dx, dz);
        c.yaw = c._yawT = Math.atan2(-dx, -dz);
        return JSON.stringify({ d: +d.toFixed(2), eng: C && C.engaged, felt: C && C.felt, hold: (document.getElementById("holdLabel") || {}).textContent });
      });
      const d = JSON.parse(diag).d;
      if (d > 2.3) { await page.keyboard.down("KeyW"); await sleep(Math.min(900, (d - 1.9) * 700)); await page.keyboard.up("KeyW"); }
      if (await page.evaluate(() => /ready|continue/i.test((document.getElementById("continueBtn") || {}).textContent || ""))) return true;
      await sleep(1000);
    }
    return false;
  })();
  check("trial 1: staying completes it, on the numbers the player gave", met && JSON.stringify(JSON.parse(diag).felt) === "[6,3]", diag);
  const quiet = await page.evaluate(() => { clearInterval(window.__msgWatch); return { max: window.__maxMsgs, hid: !!window.__chromeHid, at: window.__overlap }; });
  check("trial 1: one message at a time, chrome never blinks", quiet.max <= 1 && !quiet.hid, JSON.stringify(quiet));
  await shot(page, "03-trial-met");
  await click(page, "#continueBtn");
  check("rate page renders", await waitFor(page, () => /#\/dogs\/rate\/0/.test(location.hash) && !!document.getElementById("sudsPeak"), 6000), await hash(page));
  // The two readings are tap-a-number chips; Save waits for both.
  await click(page, '.suds-chips[data-for="sudsPeak"] .sc[data-v="4"]');
  const saveAfterOne = await page.evaluate(() => document.getElementById("rateSubmit").disabled);
  await click(page, '.suds-chips[data-for="suds"] .sc[data-v="3"]');
  const rated = await page.evaluate(() => ({ disabled: document.getElementById("rateSubmit").disabled, peak: document.getElementById("sudsPeak").value, now: document.getElementById("suds").value }));
  check("rate: tapping both readings enables Save", saveAfterOne && !rated.disabled && rated.peak === "4" && rated.now === "3", JSON.stringify(rated));
  await click(page, "#rateSubmit");
  await sleep(1500);
  // A reality check may sit between rate and complete; step through it.
  for (let i = 0; i < 3 && !/\/done\//.test(await hash(page)); i++) {
    await page.evaluate(() => { const b = [...document.querySelectorAll("button.btn-primary")].find((x) => x.offsetParent); b && b.click(); });
    await sleep(1200);
  }
  check("complete page renders", /#\/dogs\/done\/0/.test(await hash(page)), await hash(page));
  check("complete: primer, Mirror and the creator offered after trial 1", await page.evaluate(() =>
    !!document.querySelector(".first-next [data-action='open-primer']") && !!document.querySelector(".first-next [data-action='edit-character']")));
  const starInfo = await page.evaluate(() => {
    const l = state.log[state.log.length - 1];
    return { logged: l && l.stars, goals: l && Array.isArray(l.goals) ? l.goals.length : 0, felt: ((l && l.ev && l.ev.felt) || []).map((f) => f.v).join(), chart: document.querySelectorAll(".wave-card .wave-svg circle").length, said: (document.querySelector(".wave-card") || {}).textContent || "", lit: document.querySelectorAll(".vc-stars i.on").length, cta: !!document.querySelector(".vc-cta [data-action='next-level']") };
  });
  check("complete: trial stars logged and shown", typeof starInfo.logged === "number" && starInfo.logged >= 1 && starInfo.goals === 3 && starInfo.lit === starInfo.logged && starInfo.cta, JSON.stringify(starInfo));
  check("complete: the results show the player's own ratings, and nothing guessed", starInfo.felt === "6,3" && starInfo.chart >= 2 && /from 6 to 3/.test(starInfo.said), JSON.stringify({ felt: starInfo.felt, chart: starInfo.chart, said: starInfo.said }));
  // A finished trial turns a page of the story (an early exit doesn't).
  const fin = await page.evaluate(() => { const l = state.log[state.log.length - 1]; return !!(l && l.finished); });
  if (fin) check("complete: the page trial 1 turned is offered", await page.evaluate(() => !!document.querySelector('.story-card[data-beat="dogs.a0"]')));
  check("complete: feedback link present", await page.evaluate(() => !!document.querySelector(".fb-after [data-action='open-feedback']")));
  await shot(page, "04-complete");
  await page.evaluate(() => document.querySelector(".fb-after [data-action='open-feedback']").click());
  check("feedback box opens", await waitFor(page, () => !!document.querySelector(".fb-modal textarea"), 2000));
  check("first run + trial 1: no page errors", page.errors.length === 0, page.errors.slice(0, 5).join(" | "));
  await ctx.close();
}

async function hardestTrial(browser, base) {
  const { ctx, page } = await newPage(browser);
  await page.evaluateOnNewDocument(() => {
    if (localStorage.getItem("fobia.consent.v1")) return;
    const c = { id: "c-smoke", name: "Smoke", bodyType: "man", skinTone: "tan", hairColor: "black", hairStyle: "short", topColor: "navy", topStyle: "tee", eyeColor: "brown", glasses: "none", facialHair: "none", headwear: "none", primaryPhobia: "dogs", additionalPhobias: [], createdAt: Date.now() };
    localStorage.setItem("fobia.characters.v2", JSON.stringify([c]));
    localStorage.setItem("fobia.activeCharacter.v1", c.id);
    localStorage.setItem("fobia.consent.v1", "1");
    localStorage.setItem("fobia.tutorialSeen", "1");
  });
  await page.goto(base + "/#/dogs/predict/4", { waitUntil: "load" });
  await sleep(800);
  check("trial 5: the old gate address opens the trial", await waitFor(page, () => location.hash === "#/dogs/exposure/4" && !!document.getElementById("trialIntro"), 4000), await hash(page));
  await stepIn(page, 6, false);
  check("trial 5: scene mounts", await waitFor(page, () => !!(window.__active && window.__active.scene), 15000));
  await page.keyboard.down("KeyW"); await sleep(2500); await page.keyboard.up("KeyW");
  await sleep(4000);
  const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t < 1500) requestAnimationFrame(f); else r(n / 1.5); }; requestAnimationFrame(f); }));
  check("trial 5: renders frames", fps > 10, `${fps.toFixed(0)} fps (headless)`);
  await shot(page, "05-trial5");
  // Launch scope
  await page.goto(base + "/#/storms", { waitUntil: "load" }); await sleep(900);
  check("legacy realm shows 'coming soon'", await page.evaluate(() => !!document.querySelector(".soon-panel")));
  await page.goto(base + "/#/heights", { waitUntil: "load" }); await sleep(900);
  check("heights is open", await page.evaluate(() => !document.querySelector(".soon-panel")));
  await page.goto(base + "/#/fears", { waitUntil: "load" }); await sleep(1500);
  check("the old map address is home: nine open realms", await page.evaluate(() => location.hash === "#/" && document.querySelectorAll(".fear-tile").length === 9));
  await page.goto(base + "/?all=1#/storms", { waitUntil: "load" }); await sleep(900);
  check("?all=1 opens closed realms for QA", await page.evaluate(() => !document.querySelector(".soon-panel") && !!document.querySelector(".realm-view, .trial")));
  // Persian
  await page.evaluate(() => localStorage.setItem("fobia.lang", "fa"));
  await page.goto(base + "/#/dogs", { waitUntil: "load" }); await sleep(1200);
  const fa = await page.evaluate(() => ({ dir: document.documentElement.dir, en: [...document.querySelectorAll(".trial-head strong")].filter((e) => /[a-z]{3}/i.test(e.textContent)).length }));
  check("Persian: RTL with translated trial names", fa.dir === "rtl" && fa.en === 0, JSON.stringify(fa));
  await shot(page, "06-fa");
  // Scene entry in Persian: the countdown and the intro hint are translated
  // and read right-to-left (key names like Esc / W stay Latin).
  await page.evaluate(() => localStorage.setItem("fobia.countdown", "1"));   // opt-in since the launch pass
  await page.goto(base + "/#/heights/exposure/0", { waitUntil: "load" }); await sleep(900);
  check("Persian: the trial card reads right to left", await page.evaluate(() => { const c = document.querySelector("#trialIntro .ti-card"); return !!c && getComputedStyle(c).direction === "rtl" && /[؀-ۿ]/.test(c.textContent); }));
  await stepIn(page, 6);
  await waitFor(page, () => !!document.querySelector(".countdown .label"), 8000);
  const cd = await page.evaluate(() => (document.querySelector(".countdown .label") || {}).textContent || "");
  await waitFor(page, () => ((document.querySelector(".controls-hint") || {}).textContent || "").length > 10, 8000);
  const fh = await page.evaluate(() => { const h = document.querySelector(".controls-hint"); return { text: h.textContent, dir: getComputedStyle(h).direction }; });
  const latin = (s) => /[A-Za-z]{3,}/.test(s.replace(/\b(Esc|WASD|Shift)\b/g, ""));
  check("Persian: countdown + intro hint translated, RTL", /[؀-ۿ]/.test(cd) && !latin(cd) && /[؀-ۿ]/.test(fh.text) && !latin(fh.text) && fh.dir === "rtl", JSON.stringify({ cd, ...fh }));
  await page.evaluate(() => localStorage.removeItem("fobia.countdown"));
  await shot(page, "06b-fa-scene");
  check("trial 5 + scope + fa: no page errors", page.errors.length === 0, page.errors.slice(0, 5).join(" | "));
  await ctx.close();
}

// A spider and a snake trial: same coach, walk in, stay, it completes.
async function creatures(browser, base) {
  const { ctx, page } = await newPage(browser);
  await page.evaluateOnNewDocument(() => {
    if (localStorage.getItem("fobia.consent.v1")) return;
    const c = { id: "c-smoke2", name: "Smoke", bodyType: "woman", skinTone: "fair", hairColor: "brown", hairStyle: "long", topColor: "teal", topStyle: "tee", eyeColor: "hazel", glasses: "none", facialHair: "none", headwear: "none", primaryPhobia: "spiders", additionalPhobias: ["snakes"], createdAt: Date.now() };
    localStorage.setItem("fobia.characters.v2", JSON.stringify([c]));
    localStorage.setItem("fobia.activeCharacter.v1", c.id);
    localStorage.setItem("fobia.consent.v1", "1");
    localStorage.setItem("fobia.tutorialSeen", "1");
  });
  for (const [realm, rung, stop] of [["spiders", 1, 1.2], ["snakes", 1, 3.0]]) {
    await page.goto(`${base}/?r=${Date.now()}#/${realm}/exposure/${rung}`, { waitUntil: "load" }); await sleep(800);
    // A traveler's first trial ever asks one question: no "what will it do?"
    // chips on that card (and so no reality check after it). They join from
    // the second trial on.
    const novice = await page.evaluate(() => !(state.log && state.log.length));
    check(`${realm}: ${novice ? "a first-ever card asks only the number" : `the card asks what the ${realm === "spiders" ? "spider" : "snake"} will do`}`, await page.evaluate((nv) => { const n = document.querySelectorAll("#trialIntro .expect-chip").length; return nv ? n === 0 && !!document.querySelector("#trialIntro .sc") : n >= 6; }, novice));
    await stepIn(page, 6);
    check(`${realm}: scene + coach mount`, await waitFor(page, () => !!(window.__active && window.__active.scene && window.__coach && document.querySelector(".dog-coach")), 15000));
    await sleep(2500);
    await soundsLikeThePlace(page, realm);
    await page.keyboard.down("KeyW");
    const t0 = Date.now(); let dist = 99;
    while (Date.now() - t0 < 14000) {
      dist = await page.evaluate(() => {
        const A = window.__active; let cr = null;
        A.scene.traverse((o) => { if (!cr && o.userData && o.userData.parts && o.userData.parts.mixer && o.userData.parts.model && o.position.y > -10) cr = o; });
        if (!cr) return 99;
        const c = A.controls, dx = cr.position.x - c.position.x, dz = cr.position.z - c.position.z;
        c.yaw = c._yawT = Math.atan2(-dx, -dz);
        return Math.hypot(dx, dz);
      });
      if (dist < stop) break;
      await sleep(100);
    }
    await page.keyboard.up("KeyW");
    const met = await waitFor(page, (stop) => {
      window.__answer(location.hash.split("/")[1]);
      // Keep within reach if it wanders (a small step, like a player would).
      const A = window.__active; let cr = null;
      A.scene.traverse((o) => { if (!cr && o.userData && o.userData.parts && o.userData.parts.mixer && o.userData.parts.model && o.position.y > -10) cr = o; });
      if (cr) {
        const c = A.controls, dx = cr.position.x - c.position.x, dz = cr.position.z - c.position.z, d = Math.hypot(dx, dz);
        c.yaw = c._yawT = Math.atan2(-dx, -dz);
        if (d > stop + 0.4) { const k = Math.min(0.25, d - stop) / d; c.position.x += dx * k; c.position.z += dz * k; }
      }
      return /ready|continue/i.test((document.getElementById("continueBtn") || {}).textContent || "");
    }, 75000, stop);
    check(`${realm}: staying completes the trial`, met, `${dist.toFixed(2)} m`);
    await shot(page, `08-${realm}`);
    await page.evaluate(() => document.getElementById("continueBtn").click());
    await sleep(1200);
    await page.evaluate(() => { document.querySelectorAll('input[type="range"]').forEach((r) => { r.value = "3"; r.dispatchEvent(new Event("input", { bubbles: true })); r.dispatchEvent(new Event("change", { bubbles: true })); }); const b = document.getElementById("rateSubmit"); b && b.click(); });
    await sleep(1500);
    check(`${realm}: ${novice ? "the complete page" : "reality check on the complete page"}`, await page.evaluate((nv) => /\/done\//.test(location.hash) && (nv || !!document.querySelector(".reality-card")), novice), await hash(page));
  }
  check("spider + snake trials: no page errors", page.errors.length === 0, page.errors.slice(0, 5).join(" | "));
  await ctx.close();
}

// Every realm is heard through its own place (src/app/acoustics.js).
async function soundsLikeThePlace(page, realm) {
  const at = await page.evaluate(() => ({ where: PhobiaAudio.where, known: !!PhobiaAcoustics.PLACES[PhobiaAudio.where] }));
  check(`${realm}: its sounds are heard in its own place`, at.known, String(at.where));
}

// Heights, the dark, tight spaces: no animal — walk in (and in tight spaces,
// close the door behind you), name what you feel, stay until it settles.
const places = (browser, base) => playPlaces(browser, base, [["heights", 1, 3000], ["dark", 0, 2200], ["enclosed", 0, 3000]], 9);
// (the lake's first trial is a walk into the shallows)
const newPlaces = (browser, base) => playPlaces(browser, base, [["needles", 0, 4000], ["flying", 0, 8200], ["water", 0, 4200]], 13);
async function playPlaces(browser, base, list, no) {
  const { ctx, page } = await newPage(browser);
  await page.evaluateOnNewDocument(() => {
    if (localStorage.getItem("fobia.consent.v1")) return;
    const c = { id: "c-smoke3", name: "Smoke", bodyType: "man", skinTone: "tan", hairColor: "black", hairStyle: "short", topColor: "navy", topStyle: "tee", eyeColor: "brown", glasses: "none", facialHair: "none", headwear: "none", primaryPhobia: "heights", additionalPhobias: ["dark", "enclosed"], createdAt: Date.now() };
    localStorage.setItem("fobia.characters.v2", JSON.stringify([c]));
    localStorage.setItem("fobia.activeCharacter.v1", c.id);
    localStorage.setItem("fobia.consent.v1", "1");
    localStorage.setItem("fobia.tutorialSeen", "1");
  });
  for (const [realm, rung, walk] of list) {
    await page.goto(`${base}/?r=${Date.now()}#/${realm}/exposure/${rung}`, { waitUntil: "load" }); await sleep(800);
    // A traveler's first trial ever asks one question: no "what will it do?"
    // chips on that card (and so no reality check after it). They join from
    // the second trial on.
    const novice = await page.evaluate(() => !(state.log && state.log.length));
    check(`${realm}: ${novice ? "a first-ever card asks only the number" : "the card asks what the alarm predicts"}`, await page.evaluate((nv) => { const n = document.querySelectorAll("#trialIntro .expect-chip").length; return nv ? n === 0 && !!document.querySelector("#trialIntro .sc") : n >= 6 && /alarm predicting/i.test((document.querySelector("#trialIntro .ti-q") || {}).textContent || ""); }, novice));
    await stepIn(page, 6);
    // Two of them don't answer like the rest: one never rates, one stays at 8.
    // Neither may keep a player in a room.
    await page.evaluate((r) => { window.__fears = { heights: [], dark: [8] }[r] || [6, 3]; }, realm);
    check(`${realm}: scene + coach mount`, await waitFor(page, () => !!(window.__active && window.__active.scene && window.__coach && document.querySelector(".dog-coach")), 15000));
    await sleep(2500);
    await soundsLikeThePlace(page, realm);
    if (walk) { await page.keyboard.down("KeyW"); await sleep(walk); await page.keyboard.up("KeyW"); }
    if (realm === "dark") {
      await page.keyboard.down("KeyF");
      const paused = await waitFor(page, () =>
        !window.__holdPolicy?.engaged() && /paused while the light is on/i.test(document.getElementById("holdLabel")?.textContent), 4000);
      const before = await page.evaluate(() => lastRungOutcome?.heldSec);
      await sleep(1200);
      const after = await page.evaluate(() => lastRungOutcome?.heldSec);
      await page.evaluate(() => window.dispatchEvent(new Event("blur")));
      const released = await waitFor(page, () =>
        !/paused while the light is on/i.test(document.getElementById("holdLabel")?.textContent), 4000);
      await page.keyboard.up("KeyF");
      check("dark: flashlight pauses credit and releases on focus loss", paused && before === after && released);
    }
    let lastE = 0;
    const t0 = Date.now(); let met = false, diag = "";
    while (Date.now() - t0 < 60000) {
      diag = await page.evaluate((realm) => {
        const C = window.__coach;
        window.__answer(realm);
        return JSON.stringify({ eng: C && C.engaged, felt: C && C.felt, hold: (document.getElementById("holdLabel") || {}).textContent });
      }, realm);
      if (await page.evaluate(() => /ready|continue/i.test((document.getElementById("continueBtn") || {}).textContent || ""))) { met = true; break; }
      // In a tight space the trial starts when YOU close the door (E).
      if (realm === "enclosed" && !JSON.parse(diag).eng && Date.now() - lastE > 3000) { lastE = Date.now(); await page.keyboard.press("KeyE"); }
      await sleep(1000);
    }
    check(`${realm}: staying completes the trial${{ heights: ", though the fear was never rated", dark: ", though it was still loud" }[realm] || ""}`, met, diag);
    const said = await page.evaluate(() => window.__coach.felt);
    check(`${realm}: only the ratings the player gave`, realm === "heights" ? !said.length : realm === "dark" ? said.length >= 2 && said.every((v) => v === 8) : said.join() === "6,3", said.join());
    await shot(page, `${String(no).padStart(2, "0")}-${realm}`);
    await page.evaluate(() => document.getElementById("continueBtn").click());
    await sleep(1200);
    await page.evaluate(() => { document.querySelectorAll('input[type="range"]').forEach((r) => { r.value = "3"; r.dispatchEvent(new Event("input", { bubbles: true })); r.dispatchEvent(new Event("change", { bubbles: true })); }); const b = document.getElementById("rateSubmit"); b && b.click(); });
    await sleep(1500);
    check(`${realm}: ${novice ? "the complete page" : "reality check on the complete page"}`, await page.evaluate((nv) => /\/done\//.test(location.hash) && (nv || !!document.querySelector(".reality-card")), novice), await hash(page));
  }
  check("place trials: no page errors", page.errors.length === 0, page.errors.slice(0, 5).join(" | "));
  await ctx.close();
}

async function phone(browser, base) {
  const { ctx, page } = await newPage(browser, { mobile: true });
  await page.goto(base + "/", { waitUntil: "load" }); await sleep(1500);
  const land = await page.evaluate(() => { const ts = [...document.querySelectorAll(".fear-tile")]; return { n: ts.length, onScreen: ts.every((t) => { const r = t.getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; }), sideways: document.documentElement.scrollWidth - window.innerWidth }; });
  check("phone: all nine fears on the first screen, no sideways scroll", land.n === 9 && land.onScreen && land.sideways <= 1, JSON.stringify(land));
  await click(page, ".fear-tile[data-phobia='spiders']"); await sleep(400);
  await click(page, "I understand"); await sleep(1500);
  const g = await page.evaluate(() => { const ns = [...document.querySelectorAll('#trialIntro .suds-chips .sc')]; return { route: location.hash, numbersVisible: ns.length === 11 && ns.every((b) => { const r = b.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top >= 0; }), sideways: document.documentElement.scrollWidth - window.innerWidth }; });
  check("phone: a fear tile lands in its trial, the guess in reach, no sideways scroll", g.route === "#/spiders/exposure/0" && g.numbersVisible && g.sideways <= 1, JSON.stringify(g));
  await shot(page, "07-phone-card");
  await page.goto(base + "/?r=2#/traveler", { waitUntil: "load" }); await sleep(2500);
  const m = await page.evaluate(() => ({ route: location.hash, sideways: document.documentElement.scrollWidth - window.innerWidth, stage: !!document.querySelector("#travelerStage canvas") }));
  check("phone: creator renders, no sideways scroll", m.route === "#/traveler" && m.stage && m.sideways <= 1, JSON.stringify(m));
  await shot(page, "07-phone-creator");
  // Persian is right-to-left: anything parked off the LEFT edge becomes
  // scrollable there (a skip link at -9999px once made every page swipe
  // sideways into nothing).
  await page.evaluate(() => localStorage.setItem("fobia.lang", "fa"));
  await page.goto(base + "/?fa=1#/about", { waitUntil: "load" }); await sleep(1200);   // query forces a real reload
  const fsw = await page.evaluate(() => ({ dir: document.documentElement.dir, sideways: document.documentElement.scrollWidth - window.innerWidth }));
  check("phone, Persian: no sideways scroll", fsw.dir === "rtl" && fsw.sideways <= 1, JSON.stringify(fsw));
  check("phone: no page errors", page.errors.length === 0, page.errors.slice(0, 5).join(" | "));
  await ctx.close();
}

// Touch on a phone: the MRI's controls answer a real tap where they sit (not
// covered by anything), and touching the scene never goes fullscreen (that
// floated the hold row over the joystick and the Ground-me pill).
async function phoneTouch(browser, base) {
  const { ctx, page } = await newPage(browser, { mobile: true });
  await page.evaluateOnNewDocument(() => {
    if (localStorage.getItem("fobia.consent.v1")) return;
    const c = { id: "c-smoke4", name: "Smoke", bodyType: "woman", skinTone: "fair", hairColor: "brown", hairStyle: "long", topColor: "teal", topStyle: "tee", eyeColor: "hazel", glasses: "none", facialHair: "none", headwear: "none", primaryPhobia: "enclosed", additionalPhobias: [], createdAt: Date.now() };
    localStorage.setItem("fobia.characters.v2", JSON.stringify([c]));
    localStorage.setItem("fobia.activeCharacter.v1", c.id);
    localStorage.setItem("fobia.consent.v1", "1");
    localStorage.setItem("fobia.tutorialSeen", "1");
    localStorage.setItem("fobia.skipCountdown", "1");
  });
  await page.goto(base + "/#/enclosed/exposure/4", { waitUntil: "load" }); await sleep(900);
  await stepIn(page, 6);
  check("phone MRI: scene + coach mount", await waitFor(page, () => !!(window.__active && window.__active.scene && window.__coach), 15000));
  await sleep(2000);
  // The stage grows and the page scrolls it into view as the scene starts;
  // tap only once the button has stopped moving (two equal reads 300 ms apart).
  { let prev = null; const tEnd = Date.now() + 6000;
    while (Date.now() < tEnd) {
      const y = await page.evaluate(() => { const b = document.querySelector('.cmd-btn[data-cmd="slide"]'); return b ? Math.round(b.getBoundingClientRect().top) : null; });
      if (y !== null && y === prev) break;
      prev = y; await sleep(300);
    } }
  const at = await page.evaluate(() => {
    const b = document.querySelector('.cmd-btn[data-cmd="slide"]'); if (!b) return null;
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
    return { x, y, clear: !!top && (top === b || b.contains(top)) };
  });
  check("phone MRI: 'Slide in' is on screen and uncovered", !!at && at.clear, JSON.stringify(at));
  if (at) await page.touchscreen.tap(at.x, at.y);
  check("phone MRI: a tap slides you in", await waitFor(page, () => /squeeze|توپ/i.test((document.querySelector('.cmd-btn[data-cmd="slide"]') || {}).textContent || ""), 6000));
  const cv = await page.evaluate(() => { const r = document.querySelector("#stage canvas").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 3 }; });
  await page.touchscreen.tap(cv.x, cv.y); await sleep(600);
  check("phone: touching the scene doesn't go fullscreen", await page.evaluate(() => !document.fullscreenElement && !document.webkitFullscreenElement));
  // The hand: everything else you can do here, one tap away and big enough.
  const middle = (q) => page.evaluate((q) => { const e = document.querySelector(q); if (!e || !e.checkVisibility()) return null; const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, h = document.elementFromPoint(x, y); return { x, y, clear: !!h && (h === e || e.contains(h)) }; }, q);
  await waitFor(page, () => { const b = document.getElementById("hudDo"); return !!b && !b.hidden; }, 10000);
  const handAt = await middle("#hudDo");
  if (handAt) await page.touchscreen.tap(handAt.x, handAt.y);
  await sleep(500);
  const tray = await page.evaluate(() => {
    const t = document.getElementById("hudTray"), all = [...t.querySelectorAll(".cmd-btn")].filter((b) => b.checkVisibility());
    return { open: !t.hidden, n: all.length, small: all.filter((b) => { const r = b.getBoundingClientRect(); return r.width < 44 || r.height < 44; }).length, nameless: all.filter((b) => !b.textContent.trim()).length };
  });
  check("phone: the hand opens everything you can do here, each a full-size named button", !!handAt && handAt.clear && tray.open && tray.n > 0 && !tray.small && !tray.nameless, JSON.stringify({ handAt, ...tray }));
  const againAt = await middle("#hudDo");
  if (againAt) await page.touchscreen.tap(againAt.x, againAt.y);
  await sleep(400);
  check("phone: the hand puts it away again", await page.evaluate(() => document.getElementById("hudTray").hidden));
  await shot(page, "07b-phone-mri");
  check("phone touch: no page errors", page.errors.length === 0, page.errors.slice(0, 5).join(" | "));
  await ctx.close();
}

async function story(browser, base) {
  const { ctx, page } = await newPage(browser);
  await page.evaluateOnNewDocument(() => {
    if (localStorage.getItem("fobia.consent.v1")) return;
    const c = { id: "c-story", name: "Smoke", bodyType: "woman", skinTone: "fair", hairColor: "brown", hairStyle: "long", topColor: "teal", topStyle: "tee", eyeColor: "hazel", glasses: "none", facialHair: "none", headwear: "none", primaryPhobia: "heights", additionalPhobias: [], createdAt: Date.now() };
    localStorage.setItem("fobia.characters.v2", JSON.stringify([c]));
    localStorage.setItem("fobia.activeCharacter.v1", c.id);
    localStorage.setItem("fobia.consent.v1", "1");
    localStorage.setItem("fobia.tutorialSeen", "1");
    // Yesterday: heights trials 1–2 finished, the first page unread.
    const y = Date.now() - 864e5;
    const st = { byCharacter: { "c-story": {
      progress: { heights: { highestCompleted: 1 } }, courage: 40, goals: {},
      log: [{ phobia: "heights", level: 0, suds: 3, predicted: 6, peak: 5, ts: y - 60000, finished: true },
            { phobia: "heights", level: 1, suds: 2, predicted: 6, peak: 5, ts: y, finished: true }],
      story: { seen: { prologue: y, "heights.open": y, "heights.a0": y } } } }, _charScoped: true };
    localStorage.setItem("fobia.state.v1", JSON.stringify(st));
  });
  await page.goto(base + "/#/story", { waitUntil: "load" }); await sleep(900);
  const book = await page.evaluate(() => ({ chapters: document.querySelectorAll(".sb-chapter").length, read: document.querySelectorAll(".sb-page.read").length }));
  check("story: the book renders every chapter", book.chapters >= 8 && book.read === 3, JSON.stringify(book));
  await page.goto(base + "/?r=1#/", { waitUntil: "load" }); await sleep(1500);
  const home = await page.evaluate(() => ({ cont: !!document.querySelector('.home-next [data-action="story-continue"]'), note: !!document.querySelector(".mira-note"), kicker: (document.querySelector(".hn-kicker") || {}).textContent }));
  check("story: returning traveler — continue + Mira's note", home.cont && home.note && /Sahar/.test(home.kicker || ""), JSON.stringify(home));
  await shot(page, "08-returning");
  await click(page, '[data-action="story-continue"]');
  check("story: continuing lands in the next trial (no slideshow first)", await waitFor(page, () => location.hash === "#/heights/exposure/2" && !!document.getElementById("trialIntro"), 4000)
    && !(await page.evaluate(() => !!document.querySelector(".story-ov"))), await hash(page));
  check("story: the page trial 2 turned is offered on its card", await page.evaluate(() => !!document.querySelector('#trialIntro .story-card[data-beat="heights.a1"]')));
  check("story: today's practice on the card", await page.evaluate(() => !!document.querySelector("#trialIntro .ti-focus")));
  await click(page, '#trialIntro .story-card [data-action="story-play"]');
  check("story: the waiting page plays from the card", await storyPage(page, "heights.a1"));
  // Mira's hut: a question that waits for its answer, and remembers it.
  await page.goto(base + "/?r=3#/", { waitUntil: "load" }); await sleep(900);
  await page.evaluate(() => Story.play("hut.1")); await sleep(700);
  const ask = await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    for (let i = 0; i < 12 && !document.querySelector(".story-ov .st-opt"); i++) { const n = document.querySelector(".story-ov .st-next"); if (!n || n.disabled) break; n.click(); await wait(300); }
    const opts = [...document.querySelectorAll(".story-ov .st-opt")], held = (document.querySelector(".story-ov .st-next") || {}).disabled;
    if (opts[1]) opts[1].click(); await wait(300);
    return { opts: opts.length, held, free: !(document.querySelector(".story-ov .st-next") || { disabled: true }).disabled, reply: !!document.querySelector(".story-ov .st-reply:not([hidden])"), kept: !!Story.choiceOf("why") };
  });
  check("story: Mira's question waits for an answer and keeps it", ask.opts >= 2 && ask.held && ask.free && ask.reply && ask.kept, JSON.stringify(ask));
  check("story: the finale stays shut until every lantern burns", await page.evaluate(() => !Story.finaleNext()));
  check("story: no page errors", page.errors.length === 0, page.errors.slice(0, 5).join(" | "));
  await ctx.close();
}

// The phone's walking stick, then a trial in VR (a pretend headset, see
// scripts/fake-headset.js): nobody notices VR breaking on a screen.
const TRAVELER = () => {
  if (localStorage.getItem("fobia.consent.v1")) return;
  const c = { id: "c-smoke6", name: "Smoke", bodyType: "woman", skinTone: "fair", hairColor: "brown", hairStyle: "long", topColor: "teal", topStyle: "tee", eyeColor: "hazel", glasses: "none", facialHair: "none", headwear: "none", primaryPhobia: "heights", additionalPhobias: [], createdAt: Date.now() };
  localStorage.setItem("fobia.characters.v2", JSON.stringify([c]));
  localStorage.setItem("fobia.activeCharacter.v1", c.id);
  localStorage.setItem("fobia.consent.v1", "1");
};
const HEADSET = fs.readFileSync(path.join(__dirname, "fake-headset.js"), "utf8");
const inTrial = () => !!(window.__active && window.__active.scene && document.getElementById("stage").dataset.sceneReady === "1");
async function stickAndHeadset(browser, base) {
  // ---- a phone that says it can do VR (most Android phones do) ----
  {
    const { ctx, page } = await newPage(browser, { mobile: true });
    await page.setUserAgent("Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36");
    await page.evaluateOnNewDocument(TRAVELER);
    await page.evaluateOnNewDocument('window.__XRKIND = "cardboard";\n' + HEADSET);
    await page.goto(base + "/#/enclosed/exposure/0", { waitUntil: "load" }); await sleep(900);
    await stepIn(page, 6);
    await waitFor(page, inTrial, 15000);
    check("phone: VR is a row in the lantern, not a button over the room", await waitFor(page, () => !!document.querySelector("#hudSheet .vr-row") && !document.getElementById("VRButton"), 6000));
    const at = await page.evaluate(() => {
      const r = document.querySelector(".stage .joystick").getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      return { x, y, clear: [[0, 0], [-r.width / 3, 0], [r.width / 3, 0], [0, r.height / 3]].every(([a, b]) => { const e = document.elementFromPoint(x + a, y + b); return !!e && !e.closest("button"); }) };
    });
    check("phone: nothing lies over the walking stick", at.clear, JSON.stringify(at));
    const cdp = await page.createCDPSession(), touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    const z = () => page.evaluate(() => window.__active.controls.position.z);
    const z0 = await z();
    await touch("touchStart", at.x + 40, at.y - 50); await sleep(120);
    for (let i = 1; i <= 6; i++) { await touch("touchMove", at.x + 40, at.y - 50 - i * 8); await sleep(30); }
    await sleep(700);
    const z1 = await z();
    await touch("touchEnd"); await sleep(500);
    const z2 = await z(); await sleep(300);
    check("phone: the stick starts wherever the thumb lands, and stops when it lifts", z0 - z1 > 0.3 && Math.abs(await z() - z2) < 0.02, JSON.stringify({ walked: +(z0 - z1).toFixed(2) }));
    check("phone stick: no page errors", page.errors.length === 0, page.errors.slice(0, 5).join(" | "));
    await ctx.close();
  }
  // ---- a headset with two controllers, up on a roof ----
  const { ctx, page } = await newPage(browser);
  await page.evaluateOnNewDocument(TRAVELER);
  await page.evaluateOnNewDocument(HEADSET);
  await page.goto(base + "/#/heights/exposure/2", { waitUntil: "load" });
  check("VR: the opening card offers the headset", await waitFor(page, () => !!document.querySelector("#trialIntro .ti-vr"), 15000));
  await page.evaluate(() => document.querySelector("#trialIntro .ti-vr").click());
  const start = await page.evaluate(() => window.__active.controls.position.toArray());
  await stepIn(page, 6);
  check("VR: the guess steps you in, headset on", await waitFor(page, () => window.__active.renderer.xr.isPresenting && !!window.__active.vr.kit, 8000));
  // The first frame readies every material, seconds of it on a busy machine,
  // behind black. Look once the black has lifted, as a player would.
  check("VR: the view clears", await waitFor(page, () => window.__active.vr.kit.shade.material.uniforms.all.value === 0, 20000));
  const where = () => page.evaluate(() => ({ body: window.__active.controls.position.toArray(), eye: window.__active.camera.position.toArray(), yaw: window.__active.controls.yaw }));
  const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  const s0 = await where();
  check("VR: you stand where the trial starts, at its own height", flat(s0.eye, start) < 0.2 && Math.abs(s0.eye[1] - start[1]) < 0.15, JSON.stringify({ start, eye: s0.eye }));
  await page.evaluate(() => { window.__XR.axes.left = [0, 0, 0, -1]; }); await sleep(700);
  await page.evaluate(() => { window.__XR.axes.left = [0, 0, 0, 0]; window.__XR.axes.right = [0, 0, 1, 0]; }); await sleep(300);
  await page.evaluate(() => { window.__XR.axes.right = [0, 0, 0, 0]; }); await sleep(200);
  const s1 = await where();
  check("VR: the left stick walks, the right one turns", flat(s1.body, s0.body) > 0.4 && Math.abs(s1.yaw - s0.yaw + Math.PI / 6) < 0.05, JSON.stringify({ walked: +flat(s1.body, s0.body).toFixed(2), turned: +(s1.yaw - s0.yaw).toFixed(2) }));
  // Aim the right hand at one of the board's buttons and pull the trigger.
  const press = async (name) => {
    const aim = () => page.evaluate((name) => {
      const A = window.__active, ui = A.vr.kit.ui, b = ui.buttons.find((b) => b.text.startsWith(name));
      if (!b) return false;
      const m = ui.board, p = A.camera.position.clone().set((b.l + b.w / 2) / 1024 - 0.5, 0.5 - (b.t + b.h / 2) / m.material.map.image.height, 0).applyMatrix4(m.matrixWorld).sub(A.camera.position);
      const h = window.__XR.head, o = window.__XR.hands.right;
      p.applyAxisAngle(A.camera.up, h.yaw - A.controls.yaw);          // out of the world, back into the room
      const x = h.x + p.x - o.x, y = h.y + p.y - o.y, z = h.z + p.z - o.z;
      o.yaw = Math.atan2(-x, -z); o.pitch = Math.atan2(y, Math.hypot(x, z));
      return true;
    }, name);
    if (!await waitFor(page, (n) => window.__active.vr.kit.ui.buttons.some((b) => b.text.startsWith(n)), 3000, name)) return false;
    await aim(); await sleep(250); await aim(); await sleep(150);
    await page.evaluate(() => window.__XR.select("right", true)); await sleep(90);
    await page.evaluate(() => window.__XR.select("right", false)); await sleep(300);
    return true;
  };
  check("VR: Calm answers a pointed trigger", await press("Calm") && await page.evaluate(() => window.TrialHud.resting));
  check("VR: and lets you carry on", await press("I'm okay") && !(await page.evaluate(() => window.TrialHud.resting)));
  // The fear question is on the board too: eleven numbers, one trigger.
  await page.evaluate(() => { window.__XR.axes.left = [0, 0, 0, -1]; });
  await waitFor(page, () => window.__coach.engaged, 8000);
  await page.evaluate(() => { window.__XR.axes.left = [0, 0, 0, 0]; });
  const asked = await waitFor(page, () => window.__coach.asking, 25000);
  await sleep(400);
  const nums = await page.evaluate(() => window.__active.vr.kit.ui.buttons.filter((b) => b.num).map((b) => b.text).join());
  check("VR: the fear question is on the board, and a trigger answers it", asked && nums === "0,1,2,3,4,5,6,7,8,9,10" && await press("7") && await page.evaluate(() => window.__coach.felt.join()) === "7", nums);
  // (The answered card folds away and the board's buttons move: look first.)
  await waitFor(page, () => !document.querySelector(".dc-read.show"), 3000); await sleep(500);
  await press("Step out");
  check("VR: Step out leaves VR and goes to the rating", await waitFor(page, () => /\/rate\//.test(location.hash) && !window.__XR.session, 5000), await hash(page));
  const xr = await page.evaluate(() => ({ errors: window.__XR.errors.slice(0, 2), outside: window.__XR.outside.slice(0, 3) }));
  check("VR: no errors, nothing fetched from anywhere else", !page.errors.length && !xr.errors.length && !xr.outside.length, JSON.stringify([page.errors.slice(0, 3), xr]));
  await ctx.close();
}

// ---- the ready-made heads (scripts/bake-heads.cjs) still fit the sculpt ----
async function heads(browser, base) {
  const { ctx, page } = await newPage(browser);
  await page.goto(base + "/", { waitUntil: "load" });
  const bad = await page.evaluate(async () => {
    const H = await import("./src/3d/human-head.js"), out = [];
    for (const b of ["woman", "man", "other"]) for (const lo of [true, false]) if (!(await H.loadHeadBake(b, lo))) out.push(b + (lo ? "-lo" : "-hi"));
    return out;
  });
  check("the ready-made heads match the sculpt", !bad.length, bad.length ? "run scripts/bake-heads.cjs: " + bad.join(", ") : "6 files");
  await ctx.close();
}

// ---- 0. static checks: the hand-kept lists in sw.js and index.html ----
function staticChecks() {
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
  const isFile = (rel) => { try { return fs.statSync(path.join(ROOT, rel)).isFile(); } catch { return false; } };

  const shell = (read("sw.js").match(/const SHELL = \[([\s\S]*?)\];/) || [])[1] || "";
  const entries = [...shell.matchAll(/"(\.\/[^"]*)"/g)].map((m) => m[1]);
  const missing = entries.filter((u) => !isFile(u === "./" ? "index.html" : u.slice(2)));
  check("sw.js: every precached file exists", entries.length > 0 && !missing.length,
    missing.length ? "missing: " + missing.join(", ") : `${entries.length} entries`);

  // Miss one and the installed app opens offline without it.
  const scripts = [...read("index.html").matchAll(/<script src="(src\/[^"]+)"/g)].map((m) => m[1]), uncached = scripts.filter((f) => !entries.includes("./" + f));
  check("sw.js: every script index.html loads is precached", scripts.length > 0 && !uncached.length, uncached.length ? "missing: " + uncached.join(", ") : `${scripts.length} scripts`);

  // main.js's static graph, resolved through the import map: our modules and
  // the three.js files, following the addons' own imports too. Dynamic
  // import() is skipped on purpose: the engine and realms load on demand.
  const html = read("index.html");
  const importMap = JSON.parse((html.match(/<script type="importmap">([\s\S]*?)<\/script>/) || [])[1] || "{}").imports || {};
  const resolve = (spec, from) => {
    if (/^\.\.?\//.test(spec)) return path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
    const key = importMap[spec] ? spec : Object.keys(importMap).filter((k) => k.endsWith("/") && spec.startsWith(k)).sort((a, b) => b.length - a.length)[0];
    return key ? path.posix.normalize(importMap[key] + spec.slice(key.length)) : null;
  };
  const want = new Set(), stack = ["src/3d/main.js"];
  while (stack.length) {
    const f = stack.pop();
    if (want.has(f)) continue;
    want.add(f);
    if (!isFile(f)) continue;
    for (const m of read(f).matchAll(/^import\s(?:[^;]*?\sfrom\s*)?["']([^"']+)["']/gm)) {
      const dep = resolve(m[1], f);
      if (dep) stack.push(dep);
    }
  }
  const have = new Set([...html.matchAll(/<link rel="modulepreload" href="([^"]+)"/g)].map((m) => path.posix.normalize(m[1])));
  const unlisted = [...want].filter((f) => !have.has(f)), stale = [...have].filter((f) => !want.has(f));
  check("index.html: modulepreload matches main.js's static imports", !unlisted.length && !stale.length,
    [unlisted.length && "not preloaded: " + unlisted.join(", "), stale.length && "stale: " + stale.join(", ")].filter(Boolean).join(" · ") || `${want.size} files`);
}

(async () => {
  staticChecks();
  if (failed) {   // no point spending minutes in Chrome
    console.log(results.join("\n") + "\n\nSMOKE FAILED (static checks)");
    process.exit(1);
  }
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: "new",
    args: [
      process.platform === "darwin" ? "--use-angle=metal" : "--use-angle=swiftshader",
      "--enable-webgl", "--ignore-gpu-blocklist", "--mute-audio", "--autoplay-policy=no-user-gesture-required",
      // Containers and CI run as root, where Chrome refuses to start sandboxed.
      ...(process.getuid && process.getuid() === 0 ? ["--no-sandbox"] : []),
    ],
  });
  const t0 = Date.now();
  try {
    // SMOKE_ONLY=creatures,story runs just those flows, so the suite can be
    // split across processes (each flow has its own browser context).
    const only = (process.env.SMOKE_ONLY || "").split(",").filter(Boolean);
    const flows = [firstRunAndTrial, hardestTrial, creatures, places, newPlaces, phone, phoneTouch, stickAndHeadset, story, heads];
    const unknown = only.filter((n) => !flows.some((f) => f.name === n));
    if (unknown.length) check("SMOKE_ONLY names real flows", false, unknown.join(", "));
    for (const flow of only.length ? flows.filter((f) => only.includes(f.name)) : flows) {
      try { await flow(browser, base); } catch (e) { check(flow.name + " crashed", false, String(e).slice(0, 300)); }
    }
  } finally {
    await browser.close();
    server.close();
  }
  console.log(results.join("\n"));
  console.log(`\n${failed ? "SMOKE FAILED" : "smoke ok"} (${((Date.now() - t0) / 1000).toFixed(0)} s)${SHOTS ? " · shots in .smoke-shots/" : ""}`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
