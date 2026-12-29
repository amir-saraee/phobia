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
//      card, asks nothing, and its one button steps in
//   2. trial 1: no orientation card and no blinking chrome; walk to the dog,
//      stay and rate your fear when it asks (never two messages on screen at
//      once), and it ends on those numbers. Stepping out keeps the trial by
//      itself: the results are the next page, with nothing to fill in, its
//      stars logged and shown, and the creator offered for the traveler made
//      on the way in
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
//   9. rounds and coming back: the results page lines up the player's own
//      ratings, round by round and against the last visit, in words that hold
//      whichever way they went; "Another round" sits beside the way on; home
//      and the realm say when to come back; damaged old logs still render
//  10. the fear scale: over nothing you need however the phone is held; a slide,
//      a tap, a typed number and ✕ all do what they say
//  11. the safety check (safety, safetyTrials): never on a first trial's card,
//      one line on the second; each answer changes something; lights that flash
//      stop at once; a headset asks first; no answer in a backup, report,
//      picture, feedback note, address or error log unless a box is ticked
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

async function newPage(browser, { mobile = false, opening = false } = {}) {
  const ctx = await browser.createBrowserContext();   // fresh storage per flow
  const page = await ctx.newPage();
  await page.setViewport(mobile
    ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { width: 1280, height: 800 });
  // Every flow but its own starts past the first-visit opening (src/app/opening.js).
  if (!opening) await page.evaluateOnNewDocument(() => { try { localStorage.setItem("fobia.opening.v1", "1"); } catch {} });
  if (QUALITY) await page.evaluateOnNewDocument((q) => { try { localStorage.setItem("fobia.quality", q); } catch {} }, QUALITY);
  // SMOKE_HORROR=1 plays the nine grim places instead of the everyday ones.
  if (process.env.SMOKE_HORROR) await page.evaluateOnNewDocument(() => { try { localStorage.setItem("fobia.horror", "1"); } catch {} });
  // A player at the questions: opens and answers the reads right, and rates
  // the fear when asked, from __fears (the last one again and again; [] never).
  await page.evaluateOnNewDocument(() => {
    window.__fears = [6, 3];
    // The trial card asks it that way, and its first three fears are about coping.
    window.__copingFirst = () => [...document.querySelectorAll("#trialIntro .expect-chip")].slice(0, 3).map((c) => c.dataset.fear).join() === "stay,spiral,bear" && /What do you fear will happen/.test(document.querySelector("#trialIntro .ti-expect .ti-q").textContent);
    window.__answer = (realm) => {
      const C = window.__coach; if (!C) return;
      if (C.asking) {
        const F = window.__fears, v = F[Math.min(C.felt.length, F.length - 1)];
        const b = v == null ? null : document.querySelector(`.dc-scale.show .ds-n[data-v="${v}"]`); b && b.click();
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

// The trial's opening card: name a fear (optional), then its one button.
// Returns once the card is gone and the room is live.
async function stepIn(page, fear = true) {
  await page.evaluate((fear) => {
    if (!fear) return;
    const c = document.querySelector('#trialIntro [data-action="pick-fear"][data-fear="stay"]') || document.querySelector("#trialIntro .expect-chip");
    c && c.click();
  }, fear);
  await page.evaluate(() => { const b = document.querySelector("#trialIntro .ti-go"); b && b.click(); });
  return waitFor(page, () => !document.getElementById("trialIntro") && !document.querySelector("#stage.pre-start"), 4000);
}

// Step out, and wait for the results. Nothing is asked on the way.
async function stepOut(page) {
  await page.evaluate(() => document.getElementById("continueBtn").click());
  return waitFor(page, () => /\/done\//.test(location.hash) && !!document.querySelector(".victory-panel .vc-cta .btn-primary"), 6000);
}

// A newcomer's first minute: walk up to the shape in the hall, find the
// lantern, watch the nine go out, and arrive at Home. Shown once.
async function opening(browser, base) {
  const { ctx, page } = await newPage(browser, { mobile: true, opening: true });
  const at = () => page.evaluate(() => { const o = document.querySelector(".op"); return o ? +o.dataset.step : -1; });
  const go = (what) => click(page, `.op [data-op="${what}"]`);
  await page.goto(base + "/", { waitUntil: "load" });
  check("opening: a first visit starts in the hall, named, with no notice over it", await waitFor(page, () =>
    document.querySelector(".op-name h1")?.textContent === "The Tenth Lantern" && document.querySelector(".op").dataset.step === "0" && !document.querySelector(".consent-overlay, .fear-tile"), 8000));
  await go("go"); await go("go");
  check("opening: each tap is a step closer", await at() === 2);
  await go("back");
  check("opening: and you can step back", await at() === 1);
  await click(page, '[data-action="toggle-lang"]');
  check("opening: changing the language keeps your place", await waitFor(page, () => document.documentElement.dir === "rtl" && document.querySelector(".op")?.dataset.step === "1" && document.querySelector(".op h1").textContent === "فانوس دهم", 3000));
  await click(page, '[data-action="toggle-lang"]');
  await go("go"); await go("go");
  check("opening: the shape is a coat", await page.evaluate(() => /coat/.test(document.querySelector(".op-say").textContent)));
  await go("go"); await go("go");
  check("opening: the nine lanterns go out, each with its fear", await waitFor(page, () => document.querySelectorAll(".op-words li.on").length === 9 && !document.querySelector(".op .vh-lantern.on"), 8000));
  const fits = await page.evaluate(() => { const r = document.querySelector(".op-go").getBoundingClientRect(); return r.bottom <= innerHeight && r.height >= 44 && document.documentElement.scrollWidth <= innerWidth + 1; });
  check("opening: its button is in reach on a phone", fits);
  await go("go");
  check("opening: ends at Home", await waitFor(page, () => !document.querySelector(".op") && document.querySelectorAll(".fear-tile").length === 9, 3000));
  await page.goto(base + "/?r=1", { waitUntil: "load" });
  check("opening: shown once", await waitFor(page, () => document.querySelectorAll(".fear-tile").length === 9 && !document.querySelector(".op"), 8000));
  await click(page, '[data-action="see-opening"]');
  check("opening: Home can show it again", await waitFor(page, () => !!document.querySelector('.op[data-step="0"]') && !document.querySelector(".consent-overlay"), 3000));
  await go("skip");
  check("opening: Skip goes Home", await waitFor(page, () => !document.querySelector(".op") && !!document.querySelector(".home-title"), 3000));
  check("opening: no errors", !page.errors.length, page.errors.slice(0, 3).join(" | "));
  await ctx.close();
}

async function firstRunAndTrial(browser, base) {
  const { ctx, page } = await newPage(browser);
  await page.goto(base + "/", { waitUntil: "load" });
  check("landing: home asks which fear, nothing over it", await waitFor(page, () =>
    /The Tenth Lantern/.test((document.querySelector(".home-mark") || {}).textContent || "") && !!document.querySelector(".valley-hero")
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
  check("card: a first-ever card asks nothing, and has one button", await page.evaluate(() => !document.querySelector("#trialIntro :is(.expect-chip, .sc, input, .pl-row)") && document.querySelectorAll("#trialIntro .db-primary").length === 1));
  check("card: its button steps in", await stepIn(page));
  check("trial 1: scene mounts", await waitFor(page, () => !!(window.__active && window.__active.scene && window.__dogCoach), 15000));
  check("card: stepping in turns the chapter's opening", await page.evaluate(() => window.Story.isSeen("dogs.open")));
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
      const on = [".captions.show", ".ctx-prompt.visible", ".dc-callout.show", ".dc-read.show", ".dc-scale.show", ".reach-hint", ".controls-hint", ".hud-held.show"].filter((q) => { const e = document.querySelector(".stage-wrap " + q); return vis(e) && !!(e.textContent || "").trim(); });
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
  check("step out: straight to the results, nothing to fill in", await stepOut(page) && await page.evaluate(() => !document.querySelector("#app input, #app .suds-chips")), await hash(page));
  check("complete page renders", /#\/dogs\/done\/0/.test(await hash(page)), await hash(page));
  // One way on, in view without scrolling, and no other call for attention.
  const lead = await page.evaluate(() => { const b = document.querySelectorAll(".vc-cta .btn-primary"), r = b[0].getBoundingClientRect(); return { n: b.length, seen: r.top >= 0 && r.bottom <= innerHeight, asks: document.querySelectorAll("#app :is(.fb-ask, .mirror-invite, .story-ov)").length }; });
  check("complete: one next step, in view, and nothing else asked of a new player", lead.n === 1 && lead.seen && !lead.asks, JSON.stringify(lead));
  const starInfo = await page.evaluate(() => {
    const l = state.log[state.log.length - 1];
    return { logged: l && l.stars, goals: l && Array.isArray(l.goals) ? l.goals.length : 0, felt: ((l && l.ev && l.ev.felt) || []).map((f) => f.v).join(), chart: document.querySelectorAll(".wave-card .wave-svg circle").length, said: (document.querySelector(".wave-card") || {}).textContent || "", lit: document.querySelectorAll(".vc-stars i.on").length, cta: !!document.querySelector(".vc-cta [data-action='next-level']") && !!document.querySelector(".vc-cta [data-action='start-level'][data-level='0']") };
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

// The browser's own ways to move: Back, the skip link, a shortcut key.
async function browserKeys(browser, base) {
  const { ctx, page } = await newPage(browser);
  await page.goto(base + "/", { waitUntil: "load" });
  await waitFor(page, () => !!document.querySelector(".fear-tile"), 8000);
  await page.evaluate(() => { location.hash = "#/dogs/exposure/0"; });
  const asked = await waitFor(page, () => !!document.querySelector(".consent-overlay") && !!document.getElementById("stage"), 5000);
  await page.goBack().catch(() => {});
  const out = await waitFor(page, () => !document.querySelector(".consent-overlay") && !document.getElementById("stage") && !!document.querySelector(".fear-tile"), 5000);
  check("Back: on the notice over a shared trial, it leaves the trial", asked && out, `asked ${asked}, now ${await hash(page)}`);
  await page.evaluate(() => { document.querySelector(".fear-tile[data-phobia='dogs']").click(); });
  await waitFor(page, () => !!document.querySelector(".consent-overlay"), 3000);
  await click(page, "I understand");
  await waitFor(page, () => !!document.getElementById("trialIntro") && document.getElementById("stage").dataset.sceneReady === "1", 20000);
  await stepIn(page);
  const keys = await page.evaluate(async () => {
    const C = window.__active.controls, down = () => Object.keys(C.keys).filter((k) => C.keys[k]);
    const key = (type, code, more) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code.slice(3).toLowerCase(), bubbles: true, cancelable: true, ...more }));
    key("keydown", "KeyW", { metaKey: true }); key("keydown", "KeyD", { ctrlKey: true });
    const shortcut = down(); key("keydown", "KeyW"); const walk = down(); key("keyup", "KeyW");
    return { shortcut, walk, left: down() };
  });
  check("keys: a browser shortcut doesn't walk, the letter alone does", !keys.shortcut.length && keys.walk.length === 1 && !keys.left.length, JSON.stringify(keys));
  const at = await hash(page);
  await page.evaluate(() => document.querySelector(".skip-link").click());
  await sleep(400);
  check("skip link: goes to the content, and a trial goes on", await page.evaluate(() => document.activeElement && document.activeElement.id === "view" && !!window.__active) && at === await hash(page), await hash(page));
  check("browser keys: no page errors", !page.errors.length, page.errors.join(" | "));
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
  await stepIn(page, false);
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
  await stepIn(page);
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
    // A traveler's first card ever asks nothing (and so there is no verdict
    // after it). From the second trial on it may be told a fear.
    const novice = await page.evaluate(() => !(state.log && state.log.length));
    check(`${realm}: ${novice ? "a first-ever card asks nothing" : "the card leads with coping fears"}`, await page.evaluate((nv) => { const n = document.querySelectorAll("#trialIntro .expect-chip").length; return nv ? n === 0 && !!document.querySelector("#trialIntro .ti-go") : __copingFirst(); }, novice));
    await stepIn(page);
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
    await stepOut(page);
    check(`${realm}: ${novice ? "the complete page" : "the complete page says they stayed"}`, await page.evaluate((nv) => /\/done\//.test(location.hash) && (nv || /You expected: “I won't be able to stay”\s+That didn't happen\. (You stayed|You took a break once, and stayed) to the end\./.test((document.querySelector(".reality-card") || {}).innerText || "")), novice), await page.evaluate(() => `${location.hash} ${(document.querySelector(".reality-card") || { innerText: "" }).innerText.replace(/\s+/g, " ")}`));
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
    // A traveler's first card ever asks nothing (and so there is no verdict
    // after it). From the second trial on it may be told a fear.
    const novice = await page.evaluate(() => !(state.log && state.log.length));
    check(`${realm}: ${novice ? "a first-ever card asks nothing" : "the card leads with coping fears"}`, await page.evaluate((nv) => { const n = document.querySelectorAll("#trialIntro .expect-chip").length; return nv ? n === 0 && !!document.querySelector("#trialIntro .ti-go") : __copingFirst(); }, novice));
    await stepIn(page);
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
    await stepOut(page);
    check(`${realm}: ${novice ? "the complete page" : "the complete page says they stayed"}`, await page.evaluate((nv) => /\/done\//.test(location.hash) && (nv || /You expected: “I won't be able to stay”\s+That didn't happen\. (You stayed|You took a break once, and stayed) to the end\./.test((document.querySelector(".reality-card") || {}).innerText || "")), novice), await page.evaluate(() => `${location.hash} ${(document.querySelector(".reality-card") || { innerText: "" }).innerText.replace(/\s+/g, " ")}`));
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
  const g = await page.evaluate(() => { const b = document.querySelector("#trialIntro .ti-go"), r = b && b.getBoundingClientRect(); return { route: location.hash, inReach: !!r && r.top >= 0 && r.bottom <= innerHeight + 1 && r.height >= 44, sideways: document.documentElement.scrollWidth - window.innerWidth }; });
  check("phone: a fear tile lands in its trial, the way in within reach, no sideways scroll", g.route === "#/spiders/exposure/0" && g.inReach && g.sideways <= 1, JSON.stringify(g));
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
  await stepIn(page);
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

// Rounds in a visit and visits over days, from planted logs: no 3D needed, a
// trial is handed to logTrial() as the room leaves it, the way "Step out" does.
async function rounds(browser, base) {
  const { ctx, page } = await newPage(browser);
  // (Its saved history is from the yard, which is horror mode's place now.)
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem("fobia.horror", "1"); } catch {} });
  let n = 0;
  // log rows: [level, peak, days ago, minutes ago, finished]; `raw` goes in as is.
  // `slice` adds to the traveler's saved slice. `rate` is a trial that has just
  // ended: rate.fear and rate.ev are what it left behind, rate.peak and rate.now
  // the two numbers tapped in there (peak null: none).
  const plant = async (log, { go = "#/", rate = null, raw = [], lang = "en", done = 1, slice = {} } = {}) => {
    await page.goto(base + "/privacy.html", { waitUntil: "load" });   // (a live game would write over what's planted)
    await page.evaluate((log, raw, lang, done, slice) => {
      const now = Date.now(), noon = new Date().setHours(12, 0, 0, 0);   // (earlier days at midday, so no hour of night shifts them)
      const c = { id: "c-r", name: "Smoke", bodyType: "man", skinTone: "tan", hairColor: "black", hairStyle: "short", topColor: "navy", topStyle: "tee", eyeColor: "brown", glasses: "none", facialHair: "none", headwear: "none", primaryPhobia: "dogs", additionalPhobias: [], createdAt: now };
      const keep = { "fobia.consent.v1": "1", "fobia.travelerMade": "1", "fobia.reducedMotion": "1", "fobia.lang": lang, "fobia.activeCharacter.v1": c.id, "fobia.characters.v2": JSON.stringify([c]) };
      const q = localStorage.getItem("fobia.quality"); if (q) keep["fobia.quality"] = q;
      localStorage.clear(); sessionStorage.clear();
      for (const k in keep) localStorage.setItem(k, keep[k]);
      const rows = log.map(([level, peak, d, m, fin = true]) => ({ phobia: "dogs", level, peak, suds: 3, predicted: 6, ts: (d ? noon - d * 864e5 : now) - m * 6e4, finished: fin }));
      localStorage.setItem("fobia.state.v1", JSON.stringify({ _charScoped: true, byCharacter: { "c-r": { progress: { dogs: { highestCompleted: done } }, courage: 40, goals: {}, log: [...raw, ...rows], story: { seen: { prologue: now, "dogs.open": now } }, care: { a: [], said: "skip" }, ...slice } } }));
    }, log, raw, lang, done, slice);
    await page.goto(`${base}/?r=${++n}${rate ? "#/dogs" : go}`, { waitUntil: "load" });
    const up = await waitFor(page, () => !!document.querySelector(".home-next, .realm-view, .page"), 5000);
    if (!rate) return up;
    await page.evaluate((r) => {
      const at = { phobia: "dogs", level: r.level }, now = r.now == null ? Math.min(3, r.peak) : r.now;
      trialOwner = activeTravelerId();
      lastRungOutcome = { ...at, heldSec: r.early ? 6 : 20, minHold: 15, finished: !r.early };
      pendingExpect = r.fear ? { ...at, fear: r.fear, ts: Date.now() } : null;
      window.__lastTrialEvidence = { ...at, ts: Date.now(), dur: 30, engagedSec: 25, felt: r.peak == null ? [] : [{ t: 5, v: r.peak }, { t: 20, v: now }], ...(r.ev || {}) };
      logTrial("dogs", r.level); goReplace("complete", at);
    }, rate);
    return waitFor(page, () => !!document.querySelector(".victory-panel .vc-cta"), 5000);
  };
  const seen = () => page.evaluate(() => {
    const gold = document.querySelectorAll(".vc-cta .btn-primary"), g = gold[0];
    return {
      row: [...document.querySelectorAll(".rd-row li > b")].map((b) => b.textContent).join(), say: (document.querySelector(".rounds p") || {}).textContent || "",
      golds: gold.length, lead: g ? g.dataset.action + (g.dataset.level ? ":" + g.dataset.level : "") : "",
      again: !!document.querySelector('.vc-cta [data-action="start-level"][data-level="1"]'), next: !!document.querySelector('.vc-cta [data-action="next-level"]'),
      paid: lastAward && lastAward.points,
    };
  });
  const one = (x, lead) => x.golds === 1 && x.lead === lead && x.again && x.next;

  await plant([], { rate: { level: 1, peak: 6 }, done: 0 });
  const first = await seen();
  check("rounds: after one loud round another leads, moving on beside it", one(first, "start-level:1") && first.row === "" && /One round is a start/.test(first.say), JSON.stringify(first));
  await plant([[1, 7, 0, 9], [1, 5, 0, 5]], { rate: { level: 1, peak: 4 } });
  const down = await seen();
  check("rounds: 7, 5, 4 side by side; after three, moving on leads", one(down, "next-level:2") && down.row === "7,5,4" && /From 7 to 4 over 3 rounds/.test(down.say) && /come back tomorrow/.test(down.say), JSON.stringify(down));
  await shot(page, "09-rounds");
  await click(page, ".vc-replay");
  check("rounds: Another round opens the same trial, and says which round", await waitFor(page, () => location.hash === "#/dogs/exposure/1" && /round 4/.test((document.querySelector("#trialIntro .ti-kicker") || {}).textContent || ""), 5000), await hash(page));
  await plant([[1, 5, 0, 9]], { rate: { level: 1, peak: 7 } });
  const up = await seen();
  check("rounds: a higher number is said plainly", up.row === "5,7" && /Higher than your first round: 5 then, 7 now/.test(up.say) && one(up, "start-level:1"), JSON.stringify(up));
  await plant([[1, 5, 0, 9]], { rate: { level: 1, peak: 1 } });
  const low = await seen();
  check("rounds: a low rating pays no more than a high one", up.paid > 0 && up.paid === low.paid, `${low.paid} / ${up.paid}`);
  await plant([[1, 6, 0, 9]], { rate: { level: 1, peak: 6 } });
  const same = await seen();
  check("rounds: the same number is called common", same.row === "6,6" && /6 at the start, 6 now\. That's common/.test(same.say), same.say);
  await plant([[1, 6, 0, 9]], { rate: { level: 1, peak: 5, early: true } });
  const early = await seen();
  check("rounds: stepping out early still counts", /stepped out\. That's allowed, and it still counts/.test(early.say) && one(early, "start-level:1"), JSON.stringify(early));
  await plant([[1, 9, 0, 9], [1, 9, 0, 5]], { rate: { level: 1, peak: 8 } });
  const hard = await seen();
  check("rounds: three hard ones lead to stopping for today", one(hard, "go-home") && hard.row === "9,9,8" && /good place to stop/.test(hard.say), JSON.stringify(hard));
  await plant([[1, 7, 3, 9], [1, 4, 3, 5]], { rate: { level: 1, peak: 5 } });
  const back = await seen();
  back.was = await page.evaluate(() => (document.querySelector(".rd-row .was .rd-seq") || { textContent: "" }).textContent);
  back.visits = await page.evaluate(() => [...document.querySelectorAll(".visits li")].map((l) => l.textContent.trim()).join(" | "));
  check("rounds: a new visit is set against the last one", back.was === "7→4" && back.row === "5" && /You finished on 4 last visit, and it was 5 this time\. Some of it coming back is normal/.test(back.say) && back.visits === "today5 | 3 days ago7→4", JSON.stringify(back));

  // When to come back, on home and on the realm's page.
  const strip = () => page.evaluate(() => {
    const c = document.querySelector(".come-back"), b = c && c.querySelector("[data-action='start-level']");
    return { say: c ? c.innerText.replace(/\s+/g, " ") : "", go: b ? b.dataset.level : null, on: !!document.querySelector(".home-next .home-btn-primary, .ladder-cta .btn-primary") };
  });
  await plant([[1, 7, 0, 9], [1, 5, 0, 5]]);
  const today = await strip();
  check("coming back: practised today → tomorrow, and carrying on is open", /come back: tomorrow/.test(today.say) && /Carrying on now is fine/.test(today.say) && today.go === null && today.on, JSON.stringify(today));
  await plant([[1, 7, 1, 60], [1, 5, 1, 55]]);
  const due = await strip();
  check("coming back: the next day it suggests a round of the last trial", /Today is a good day/.test(due.say) && /yesterday/.test(due.say) && due.go === "1" && due.on, JSON.stringify(due));
  await plant([[1, 7, 1, 60], [1, 5, 1, 55]], { go: "#/dogs" });
  const realm = await strip();
  realm.list = await page.evaluate(() => (document.querySelectorAll(".trial")[1].querySelector(".rd-seq") || {}).textContent);
  check("coming back: the realm's page says it too, with the last visit's numbers", realm.say === due.say && realm.go === "1" && realm.on && realm.list === "7→5", JSON.stringify(realm));
  await click(page, ".come-back [data-action='start-level']");
  check("coming back: its button goes straight in", await waitFor(page, () => location.hash === "#/dogs/exposure/1" && !!document.getElementById("trialIntro"), 5000), await hash(page));
  await plant([[1, 7, 30, 60]]);
  const long = await strip();
  check("coming back: after a month, one step easier and nothing lost", /normal after a break/.test(long.say) && long.go === "0" && long.on, JSON.stringify(long));
  // Rounds at ten to twelve and at five past are one visit, so one day. On a
  // clock of our own, to check it whatever the hour is here.
  await plant([]);
  const late = await page.evaluate(() => {
    const real = Date.now, log = state.log, midnight = new Date().setHours(0, 0, 0, 0);
    const at = (hour, ...mins) => {
      Date.now = () => midnight + hour * 36e5;
      state.log = mins.map((m) => ({ phobia: "dogs", level: 1, peak: 5, suds: 3, finished: true, ts: midnight + m * 6e4 }));
      const p = comeBack("dogs");
      return [daysPractised().length, p.state, p.wait, /a night to settle/.test(Story.morningNoteHTML())].join();
    };
    try { return [at(0.2, -20, -10), at(0.2, -10, 5), at(19, -10, 5)]; } finally { Date.now = real; state.log = log; }
  });
  check("coming back: an evening that runs past midnight is one day", late.join(" | ") === "1,today,1,false | 1,today,1,false | 1,due,1,true", late.join(" | "));
  await plant([[1, 7, 5, 60], [1, 5, 1, 55]], { go: "#/insights" });
  check("coming back: days are counted, not a streak", await page.evaluate(() => /days practised/.test(document.querySelector(".stat-tile .stat-lbl").textContent) && document.querySelector(".stat-tile .stat-num").textContent === "2" && !/streak/i.test(document.getElementById("app").textContent)));

  // Logs from old builds and hand-edited files: holes, text, wild numbers.
  const now = Date.now();
  const junk = [{ phobia: "dogs", level: 1, suds: 4, ts: now - 2 * 864e5 }, { phobia: "dogs", level: 1, peak: 900, suds: -4, ts: now - 2 * 864e5 + 6e4, finished: true }, { phobia: "dogs", level: 1, peak: "x", ev: { felt: "no" }, ts: now - 36e5 },
    { phobia: "dogs", level: 1, ev: { felt: [null, { t: 1, v: 6 }, { v: "a" }] }, ts: now - 35e5 }, { phobia: "dogs", level: 99, peak: 5, ts: now - 30e5 }, { phobia: "nope", level: 0, peak: 5, ts: now }, { phobia: "dogs", level: 1, peak: 5, ts: "soon" },
    { phobia: "dogs", level: 1, peak: 5, ts: 1e17 }, { phobia: "dogs", level: 1, peak: 5, ts: -5 }, null, 7];
  const ok = [];
  for (const go of ["#/", "#/dogs", "#/profiles"]) ok.push(await plant([], { raw: junk, go }));
  ok.push(await plant([], { raw: junk, rate: { level: 1, peak: 5 } }));
  const odd = await seen();
  check("old logs: damaged entries still render everywhere", ok.every(Boolean) && odd.golds === 1 && !/NaN|undefined|null/.test(await page.evaluate(() => document.getElementById("app").innerText)), JSON.stringify([ok, odd]));

  // Persian on a phone: translated, right to left, nothing off the side.
  await page.setViewport({ width: 360, height: 640, isMobile: true, hasTouch: true });
  const fa = [];
  const look = (q) => page.evaluate((q) => { const el = document.querySelector(q); return { rtl: document.documentElement.dir === "rtl", latin: !el || /[A-Za-z0-9]/.test(el.innerText), side: document.documentElement.scrollWidth - innerWidth }; }, q);
  await plant([[1, 7, 1, 60], [1, 5, 1, 55]], { lang: "fa" }); fa.push(await look(".come-back"));
  await plant([[1, 7, 1, 60], [1, 5, 1, 55]], { lang: "fa", go: "#/dogs" }); fa.push(await look(".come-back"));
  await plant([[1, 8, 0, 30], [1, 7, 0, 25], [1, 7, 0, 20], [1, 5, 0, 15], [1, 5, 0, 9], [1, 5, 0, 5]], { lang: "fa", rate: { level: 1, peak: 4 } }); fa.push(await look(".rounds"), await look(".vc-cta"));
  check("Persian phone: rounds and the way back, right to left", fa.every((x) => x.rtl && !x.latin && x.side <= 0), JSON.stringify(fa));
  await shot(page, "09-rounds-fa");
  await page.setViewport({ width: 1280, height: 720 });
  await guesses(page, plant);
  await realSteps(page, plant);
  check("rounds: no page errors", page.errors.length === 0, page.errors.slice(0, 5).join(" | "));
  await ctx.close();
}

// What the player fears will happen, and what the results page says about it.
async function guesses(page, plant) {
  // Every card in every realm: coping first, then only what this trial can show.
  for (const lang of ["en", "fa"]) {
    await plant([[0, 5, 2, 0]], { lang });
    const cards = await page.evaluate((lang) => Object.keys(CREATURE_KITS).flatMap((k) => PHOBIAS[k].levels.map((_, i) => {
      const box = document.createElement("div"); box.innerHTML = trialIntroHTML(k, i);
      const chips = [...box.querySelectorAll(".expect-chip")];
      const ok = chips.slice(0, 3).map((c) => c.dataset.fear).join() === "stay,spiral,bear" && chips.length <= 6
        && !chips.some((c) => /^(bite|fall|crash|under|someone|air|panic)$/.test(c.dataset.fear)) && chips.every((c) => /[A-Za-z]/.test(c.textContent) === (lang === "en"));
      return ok ? null : `${k}.${i}: ${chips.map((c) => c.textContent)}`;
    })), lang);
    check(`guesses (${lang}): all 45 cards lead with coping, and ask nothing the trial can't answer`, cards.length === 45 && cards.every((c) => !c), cards.filter(Boolean).join(" | "));
  }
  // The verdict, from what they did and tapped.
  await plant([]);
  const says = await page.evaluate(() => {
    const at = (key, fear, l = {}, said) => { const v = expectVerdict(key, { finished: true, peak: 5, suds: 2, ev: {}, ...l, expect: { fear, said } }); return v && [v.state, v.line, v.note].filter(Boolean).join(" / "); };
    return {
      stayed: at("dogs", "stay"), left: at("dogs", "stay", { finished: false }), stepped: at("water", "stay", { ev: { escapes: 2 } }),
      high: at("dark", "spiral", { peak: 9, suds: 9 }), eased: at("dark", "spiral", { peak: 9, suds: 4 }), slow: at("dark", "spiral", { peak: 8, suds: 8 }), low: at("dark", "spiral"), none: at("dark", "spiral", { peak: null, suds: null }),
      bearAsk: at("flying", "bear"), bearNo: at("flying", "bear", {}, "yes"), bearJust: at("flying", "bear", {}, "part"), bearYes: at("flying", "bear", {}, "no"),
      bark: at("dogs", "bark", { ev: { barks: 2, dog: "Rex" } }), noBark: at("dogs", "bark", { ev: { barks: 0, dog: "Rex" } }), dizzy: at("heights", "swim"), dizzyYes: at("heights", "swim", {}, "yes"),
      old: at("dogs", "bite"), oldPanic: at("dogs", "panic", { finished: false }), unknown: at("dogs", "zzz"), odd: at("dogs", "near", { ev: { minDist: "<b>x</b>", felt: "no" } }),
    };
  });
  const want = { stayed: /^no \/ You stayed to the end/, left: /^yes \/ You stepped out before the end.*always allowed/, stepped: /^no \/ You took a break twice, and stayed/, high: /^yes \/ You said 9.*a lot to sit through/, eased: /^part \/ You said 9.*and 4.*came down again/, slow: /^part \/ .*still high/, low: /^no \//, none: /^none \/ You didn't rate/,
    bearAsk: /^ask$/, bearNo: /^yes \/ You said it was too much/, bearJust: /^part \//, bearYes: /^no \/ You said you could stand it/, bark: /^yes \/ Rex barked twice\./, noBark: /^no \/ Rex didn't bark/, dizzy: /^ask$/, dizzyYes: /^yes \//,
    old: /^none \/ That can't happen in a game/, oldPanic: /^yes \//, odd: /^(yes|no|none)/ };
  const off = Object.keys(want).filter((k) => !want[k].test(says[k] || "")).map((k) => `${k}: ${says[k]}`);
  check("guesses: the verdict follows what they did and tapped, either way", !off.length && says.unknown === null && !/<b>/.test(says.odd), off.join(" | ") || String(says.unknown));

  // On the page itself.
  const card = () => page.evaluate(() => ({ say: (document.getElementById("expectCard") || { innerText: "" }).innerText.replace(/\s+/g, " "), chips: document.querySelectorAll("#expectCard .rc-chip").length, paid: lastAward && lastAward.points, body: document.getElementById("app").innerText }));
  await plant([], { rate: { level: 1, peak: 6, fear: "stay", early: true } });
  const left = await card();
  check("guesses: leaving early says that happened, kindly", /That happened\. You stepped out before the end\. At its worst you said 6 out of 10\. That's always allowed/.test(left.say) && !/fail|wrong|gave up/i.test(left.body), left.say);
  await plant([], { rate: { level: 1, peak: 9, now: 9, fear: "spiral" } });
  const nine = await card();
  await plant([], { rate: { level: 1, peak: 5, now: 2, fear: "spiral" } });
  const five = await card();
  check("guesses: staying at 9 says it happened, and pays the same as a guess that didn't", /That happened\. You said 9 at its worst, and 9 later on/.test(nine.say) && /That didn't happen\./.test(five.say) && nine.paid > 0 && nine.paid === five.paid, JSON.stringify([nine.say, nine.paid, five.say, five.paid]));
  await plant([], { rate: { level: 1, peak: 6, fear: "bear" } });
  const asked = await card();
  await page.evaluate(() => document.querySelectorAll("#expectCard .rc-chip")[1].click());
  const told = await card();
  await page.reload({ waitUntil: "load" }); await waitFor(page, () => !!document.getElementById("expectCard"), 5000);
  const kept = await card();
  await click(page, "#expectCard .rc-redo");
  const again = await card();
  check("guesses: only they can say if they could stand it, and can change it", /Could you stand it\?/.test(asked.say) && asked.chips === 3 && /Partly\. You said you only just could/.test(told.say) && kept.say === told.say && again.chips === 3 && !/Partly/.test(again.say), JSON.stringify([asked.say, told.say, kept.say, again.say]));
  await page.evaluate(() => document.querySelectorAll("#expectCard .rc-chip")[2].click());
  const changed = await card();
  check("guesses: the changed answer takes too", changed.say !== told.say && changed.chips === 0 && await page.evaluate(() => !!document.querySelector("#expectCard .rc-redo")), JSON.stringify([told.say, changed.say]));

  // Another round keeps the fear: no extra tap.
  const now = Date.now();
  await plant([], { raw: [{ phobia: "dogs", level: 1, peak: 6, suds: 3, predicted: 6, ts: now - 5 * 6e4, finished: true, expect: { fear: "bark", belief: 80 } }, { phobia: "dogs", level: 1, peak: 6, suds: 3, predicted: 6, ts: now - 3 * 6e4, finished: true, expect: { fear: "bear", said: "part" } }] });
  await page.evaluate(() => { location.hash = "#/dogs/exposure/1"; });
  await waitFor(page, () => !!document.querySelector("#trialIntro .ti-go"), 5000);
  const round = await page.evaluate(() => ({ says: document.querySelector("#trialIntro .ti-q").textContent.replace(/\s+/g, " "), on: [...document.querySelectorAll("#trialIntro .expect-chip.on")].map((c) => c.dataset.fear + c.getAttribute("aria-pressed")).join(), picked: pickedFear() }));
  await page.evaluate(() => document.querySelector("#trialIntro .expect-chip.on").click());
  round.off = await page.evaluate(() => !document.querySelector("#trialIntro .expect-chip.on") && !pickedFear());
  check("guesses: a new round keeps the last one's fear, and a tap lets it go", /Same as last round/.test(round.says) && round.on === "beartrue" && round.picked === "bear" && round.off, JSON.stringify(round));

  // The small in-scene tests: the scene's own behaviour is not a result.
  await plant([[1, 5, 0, 9]], { go: "#/dogs", slice: { evidence: { dogs: [{ id: "bark", ts: now, rung: 2, predIdx: 0, predicted: "A bark means a bite is next", note: "He barked. No bite came." }, { id: "watch", ts: now, rung: 1, can: "no" }, { id: "gone", ts: now }, null] } } });
  const tests = await page.evaluate(() => (document.querySelector(".evidence-block") || {}).textContent || "");
  check("small tests: what they said first is kept, scripted outcomes are not", /Stay through a bark/.test(tests) && /A bark means a bite is next/.test(tests) && /Before it, you said: I don't think so/.test(tests) && !/No bite came|undefined/.test(tests), tests.replace(/\s+/g, " "));
  // A wild snake is given room: no small test, on any of its trials, may send
  // anyone closer.
  const offered = await page.evaluate(() => [0, 1, 2, 3, 4].map((i) => {
    const box = document.createElement("div");
    PhobiaExperiments.begin("snakes", i, box); box.querySelector(".exp-head").click();
    const items = [...box.querySelectorAll(".exp-item")].map((b) => b.textContent);
    PhobiaExperiments.end();
    return items;
  }));
  check("small tests: with snakes, none asks you to go closer", offered.every((l) => l.length && !l.some((t) => /approach|closer|touch|slowly/i.test(t))) && offered[1].includes("Stand still"), JSON.stringify(offered));
}

// A step out in the world: a guess before it that waits for them, then what
// happened, side by side.
async function realSteps(page, plant) {
  const step = (sel, i = 0) => page.evaluate((sel, i) => { const el = document.querySelectorAll(sel)[i]; if (el) el.click(); return !!el; }, sel, i);
  const pick = (name, v) => step(`.ws-chips[data-name="${name}"] .rc-chip[data-v="${v}"]`);
  const rate = (id, v) => step(`.ws-modal .suds-chips[data-for="${id}"] .sc[data-v="${v}"]`);
  const type = (id, text) => page.evaluate((id, text) => { const el = document.getElementById(id); el.value = text; el.dispatchEvent(new Event("input", { bubbles: true })); }, id, text);
  const modal = () => page.evaluate(() => { const m = document.querySelector(".ws-modal"), s = document.getElementById("wsSave"); return { say: m ? m.innerText.replace(/\s+/g, " ") : "", off: !!s && s.disabled }; });
  const reload = async (go) => { await page.goto(page.url().replace(/#.*/, "") + "1" + go, { waitUntil: "load" }); return waitFor(page, () => !!document.querySelector(".home-next, .realm-view, .report-view"), 5000); };
  const slice = () => page.evaluate(() => { const c = JSON.parse(localStorage.getItem("fobia.state.v1")).byCharacter["c-r"]; return { courage: c.courage, plans: (c.stepPlans || {}).dogs || [], done: (c.worldsteps || {}).dogs || [] }; });

  await plant([[1, 5, 0, 9]], { go: "#/dogs", done: 2 });
  await step(".bridge-acts [data-action='plan-worldstep'][data-step='1']");
  const empty = await modal();
  await pick("fear", "own"); const blank = await modal();
  await type("wsOwn", `He'll <img src=x onerror="window.__bad=1"> jump`);
  await pick("cope", "no"); await rate("wpGuess", 8);
  const full = await modal();
  await shot(page, "09-step-before");
  await step("#wsSave");
  check("real step: a short guess before going, saved once a fear is named", /What do you fear will happen\? I won't be able to stay/.test(empty.say) && /Do you think you can cope\?/.test(empty.say) && empty.off && blank.off && !full.off && await page.evaluate(() => !document.querySelector(".ws-modal")), JSON.stringify([empty, blank.off, full.off]));
  await reload("#/");
  const home = await page.evaluate(() => (document.querySelector(".come-back") || { innerText: "" }).innerText.replace(/\s+/g, " "));
  check("real step: the guess is still there after closing the app, and home asks", /Your next real step/.test(home) && /You said: “He'll <img/.test(home) && !(await page.evaluate(() => window.__bad)) && (await slice()).done.length === 0, home);
  await step(".come-back [data-action='do-worldstep']");
  const after = await modal();
  await pick("happened", "part"); await pick("cope", "yes"); await rate("wsSuds", 9); await type("wsNote", "He sniffed my hand");
  await step("#wsSave");
  const both = await page.evaluate(() => [...document.querySelectorAll(".ws-modal .ws-ba > div")].map((d) => ({ t: d.innerText.replace(/\s+/g, " "), x: Math.round(d.getBoundingClientRect().x), y: Math.round(d.getBoundingClientRect().y) })));
  const line = await modal();
  await shot(page, "09-step-after");
  check("real step: before and after, side by side", /Did that happen\?/.test(after.say) && after.off && both.length === 2 && both[0].y === both[1].y && both[0].x < both[1].x && /Before “He'll .*I can't cope Fear: 8 out of 10/.test(both[0].t) && /After Partly\. “He sniffed my hand” I coped Fear: 9 out of 10/.test(both[1].t) && /You didn't think you could cope, and you did/.test(line.say), JSON.stringify([after.say, both, line.say]));
  await step(".ws-modal #wsCancel");
  const good = await slice();
  await reload("#/dogs");
  check("real step: both stay on the step, and the guess is used up", good.plans.length === 0 && good.done.length === 1 && await page.evaluate(() => document.querySelectorAll(".bridge-step.done .ws-ba > div").length === 2 && !window.__bad), JSON.stringify(good));

  // Not coping: the same courage, no word of failure, a way on.
  await plant([[1, 5, 0, 9]], { go: "#/dogs", done: 2, slice: { stepPlans: { dogs: [{ step: 1, ts: Date.now() - 864e5, fear: "stay", cope: "part", guess: 6 }] } } });
  await step("[data-action='do-worldstep'][data-step='1']");
  await pick("happened", "yes"); await pick("cope", "no"); await rate("wsSuds", 10); await step("#wsSave");
  const hard = await modal(), bad = await slice();
  check("real step: not coping is said kindly and pays the same", /That happened\. I didn't cope/.test(hard.say) && /A smaller version.*doctor or therapist can help/.test(hard.say) && !/fail|wrong/i.test(hard.say) && bad.courage === good.courage, JSON.stringify([hard.say, bad.courage, good.courage]));
  await step(".ws-modal #wsCancel");
  // No guess made: the step can still be marked, with the number alone.
  await step("[data-action='do-worldstep'][data-step='0']");
  const bare = await modal(); await rate("wsSuds", 4); await step("#wsSave");
  const went = await modal(); await step(".ws-modal #wsCancel");
  check("real step: a guess is never required", !/Did that happen/.test(bare.say) && /You went\. That's the step/.test(went.say) && (await slice()).done.length === 2, JSON.stringify([bare.say, went.say]));

  await reload("#/report");
  const report = await page.evaluate(() => document.querySelector(".report-view").innerText.replace(/\s+/g, " "));
  check("report: before and after in plain words", /Before: feared “I won't be able to stay”; expected to cope: unsure; expected peak 6/.test(report) && /After: feared outcome occurred: yes; coped: no/.test(report) && !/expectancy violation|undefined|NaN/.test(report), report.slice(0, 1500));

  // Records from old builds and edited files.
  const now = Date.now();
  const junk = { worldsteps: { dogs: [{ step: 0, suds: 4, ts: now }, { step: 1, suds: "x", before: "no", after: { cope: "<b>", note: 7, happened: "maybe" } }, null, { step: "2", before: { fear: "bite", guess: 99, text: 5, cope: "no" }, after: { note: "<i>hm</i>" } }], nope: 4 }, stepPlans: { dogs: [null, 5, { step: 3, fear: { a: 1 }, guess: "8" }, { step: 3, fear: "zzz" }, { step: 77, fear: "stay" }], heights: "x" } };
  const raw = [{ phobia: "dogs", level: 1, suds: 4, peak: 6, ts: now - 9e5, expect: { fear: "bite", belief: 90 }, ev: { minDist: "near", barks: "3" } }, { phobia: "dogs", level: 1, suds: 4, peak: 6, ts: now - 8e5, expect: "bite", ev: 5 }, { phobia: "dogs", level: 1, suds: 4, peak: 6, ts: now - 7e5, expect: { fear: 5, said: "x" } }];
  const seen = [];
  for (const go of ["#/", "#/dogs", "#/profiles", "#/report"]) seen.push(await plant([], { go, raw, done: 4, slice: junk }), await page.evaluate(() => !/NaN|undefined|\[object|null/.test(document.getElementById("app").innerText) && !document.querySelector(".bridge-list :is(i, b) b, .ws-ba i")));
  check("real steps: old and damaged records still render everywhere", seen.every(Boolean), JSON.stringify(seen));

  // Four steps were swapped for safer ones: a record from before that is never
  // shown as the new step, and one made since is.
  const older = /A step from an earlier version of the game/, words = () => page.evaluate(() => document.getElementById("app").textContent.replace(/\s+/g, " "));
  const swap = { worldsteps: { spiders: [{ step: 2, suds: 3, ts: now, v: 2 }, { step: 4, suds: 4, ts: now }] } }, spiders = [{ phobia: "spiders", level: 4, suds: 4, peak: 6, ts: now - 9e5 }];
  await plant([], { go: "#/spiders", raw: spiders, slice: swap }); const list = await words();
  await plant([], { go: "#/report", raw: spiders, slice: swap }); const rep = await words();
  check("real steps: a step done before it was swapped isn't shown as the new one", [list, rep].every((s) => older.test(s) && /Look at a spider behind glass/.test(s) && !/Stand at the glass while a spider moves/.test(s)), JSON.stringify([list.slice(-900), rep.slice(0, 900)]));

  // Persian on a phone, upright and on its side.
  const fa = [];
  const fits = () => page.evaluate(async () => { const m = document.querySelector(".ws-modal"); await Promise.all(m.getAnimations().map((x) => x.finished)); const r = m.getBoundingClientRect();   /* (the sheet slides up first) */ return { latin: (m.innerText.replace(/[“”«»]/g, "").match(/[A-Za-z0-9]+/) || [""])[0], in: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, wide: m.scrollWidth - m.clientWidth, small: [...m.querySelectorAll("button")].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 40).length, rtl: getComputedStyle(m).direction }; });
  for (const [width, height] of [[360, 640], [740, 360]]) {
    await page.setViewport({ width, height, isMobile: true, hasTouch: true });
    await plant([[1, 5, 0, 9]], { go: "#/dogs", done: 2, lang: "fa" });
    await step("[data-action='plan-worldstep'][data-step='2']"); fa.push(await fits());
    await pick("fear", "bear"); await pick("cope", "part"); await rate("wpGuess", 7); await step("#wsSave");
    await step("[data-action='do-worldstep'][data-step='2']"); fa.push(await fits());
    await pick("happened", "no"); await pick("cope", "part"); await rate("wsSuds", 5); await step("#wsSave"); fa.push(await fits());
    await shot(page, `09-step-fa-${width}`);
    fa[fa.length - 1].order = await page.evaluate(() => { const [a, b] = document.querySelectorAll(".ws-modal .ws-ba > div"); return a.getBoundingClientRect().x > b.getBoundingClientRect().x; });
    await plant([], { lang: "fa", rate: { level: 1, peak: 9, now: 9, fear: "bear" } });
    await shot(page, `09-guess-fa-${width}`);
    fa.push(await page.evaluate(() => { const c = document.getElementById("expectCard"); return { latin: (c.innerText.match(/[A-Za-z0-9]+/) || [""])[0], in: document.documentElement.scrollWidth <= innerWidth, wide: 0, small: [...c.querySelectorAll("button")].filter((b) => b.getBoundingClientRect().height < 44).length, rtl: getComputedStyle(c).direction }; }));
  }
  check("Persian phone: the guess, the step and its result, right to left", fa.every((x) => !x.latin && x.in && x.wide <= 0 && !x.small && x.rtl === "rtl" && x.order !== false), JSON.stringify(fa));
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
    await stepIn(page);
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
  await stepIn(page);
  check("VR: the card's button steps you in, headset on", await waitFor(page, () => window.__active.renderer.xr.isPresenting && !!window.__active.vr.kit, 8000));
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
  await waitFor(page, () => !document.querySelector(".dc-scale.show"), 3000); await sleep(500);
  await press("Step out");
  check("VR: Step out leaves VR and goes to the results", await waitFor(page, () => /\/done\//.test(location.hash) && !window.__XR.session, 5000), await hash(page));
  const xr = await page.evaluate(() => ({ errors: window.__XR.errors.slice(0, 2), outside: window.__XR.outside.slice(0, 3) }));
  check("VR: no errors, nothing fetched from anywhere else", !page.errors.length && !xr.errors.length && !xr.outside.length, JSON.stringify([page.errors.slice(0, 3), xr]));
  await ctx.close();
}

// The safety check (src/app/safety.js): four things a player may say once. It
// is never in the way, every answer changes something, and none leaves the
// device unless they tick a box.
const CARE = ["faint", "trauma", "panic", "seizure"];
const careTraveler = (o) => {
  if (localStorage.getItem("fobia.consent.v1")) return;
  const now = Date.now(), c = (id) => ({ id, name: "Smoke", bodyType: "woman", skinTone: "fair", hairColor: "brown", hairStyle: "long", topColor: "teal", topStyle: "tee", eyeColor: "hazel", glasses: "none", facialHair: "none", headwear: "none", primaryPhobia: "needles", additionalPhobias: [], createdAt: now });
  for (const [k, v] of [["fobia.characters.v2", JSON.stringify([c("c-s"), c("c-other")])], ["fobia.activeCharacter.v1", "c-s"], ["fobia.consent.v1", "1"], ["fobia.tutorialSeen", "1"], ["fobia.travelerMade", "1"], ["fobia.quality", "low"], ["fobia.lang", o.lang || "en"]]) localStorage.setItem(k, v);
  const slice = (care) => ({ progress: { needles: { highestCompleted: 1 }, flying: { highestCompleted: 3 } }, courage: 0, goals: {}, log: [{ phobia: "needles", level: 1, peak: 4, suds: 3, predicted: 6, ts: now - 864e5, finished: true }], story: { seen: { prologue: 1 } }, ...(care ? { care } : {}) });
  localStorage.setItem("fobia.state.v1", JSON.stringify({ _charScoped: true, byCharacter: { "c-s": slice(o.care), "c-other": slice({ a: ["seizure"], said: "some" }) } }));
};
const careNow = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("fobia.state.v1")).byCharacter["c-s"].care || null);

async function safety(browser, base) {
  // ---- a first visit: one line to pass by, and no question on the way in ----
  {
    const { ctx, page } = await newPage(browser, { mobile: true });
    await page.goto(base + "/", { waitUntil: "load" }); await sleep(600);
    await click(page, '[data-action="quick-start"]');
    await waitFor(page, () => !!document.getElementById("consentCare"), 5000);
    await page.focus("#consentCare"); await page.keyboard.press("Enter"); await sleep(200);
    const over = await page.evaluate(() => ({ top: !!document.elementFromPoint(innerWidth / 2, innerHeight / 2).closest(".care-overlay"), within: !!document.activeElement.closest(".care-overlay"), crisis: !!document.querySelector('.care-overlay a[href="https://findahelpline.com"]') }));
    await click(page, '.care-overlay [data-care="panic"]');
    await page.keyboard.press("Escape"); await sleep(200);
    const back = await page.evaluate(() => ({ care: !!document.querySelector(".care-overlay"), notice: !!document.getElementById("consentOk"), focus: document.activeElement.id }));
    check("safety: a line on the first notice opens it, and Esc comes back to the notice", over.top && over.within && over.crisis && !back.care && back.notice && back.focus === "consentCare", JSON.stringify([over, back]));
    await click(page, "#consentOk");
    const card = await waitFor(page, () => !!document.querySelector("#trialIntro .ti-go"), 15000);
    const first = await page.evaluate(() => ({ offers: !!document.querySelector(".ti-safe"), a: careOf().a, line: (document.querySelector("#trialIntro .ti-care") || {}).innerText }));
    check("safety: the first card has nothing new, and what was said on the notice comes along", card && !first.offers && first.a.join() === "panic" && /peaks and then it passes/.test(first.line), JSON.stringify(first));
    check("safety, first visit: no page errors", page.errors.length === 0, page.errors.slice(0, 5).join(" | "));
    await ctx.close();
  }
  // ---- the second trial's card ----
  const { ctx, page } = await newPage(browser);
  await page.evaluateOnNewDocument(careTraveler, {});
  const sent = [];
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    sent.push(r.url() + " " + (r.postData() || ""));
    if (/api\/feedback/.test(r.url())) r.respond({ status: 200, contentType: "application/json", body: '{"on":true}' }); else r.continue();
  });
  let n = 0;
  const go = async (hash) => { await page.goto(`${base}/?s=${++n}${hash}`, { waitUntil: "load" }); };
  const card = async () => { await go("#/needles/exposure/2"); await waitFor(page, () => !!document.querySelector("#trialIntro .ti-go"), 8000); };
  const looks = () => page.evaluate(() => { const l = document.querySelector("#trialIntro .ti-safe"), g = document.querySelector("#trialIntro .ti-go"); return { offers: l ? l.innerText : "", under: !!l && l.getBoundingClientRect().top >= g.getBoundingClientRect().bottom, go: !!g.offsetParent && !g.disabled, own: [...document.querySelectorAll("#trialIntro .expect-chip")].some((c) => c.offsetParent !== null), lines: [...document.querySelectorAll("#trialIntro .ti-care p")].map((p) => p.textContent) }; });
  await card();
  const offered = await looks();
  await page.focus("#trialIntro .ti-safe"); await page.keyboard.press("Enter"); await sleep(200);
  await click(page, ".care-overlay [data-care-none]");
  await click(page, ".care-overlay .btn-primary[data-dismiss]"); await sleep(100);
  const none = await looks();
  check("safety: the second card offers it in one line under the button, and one tap says none of these", /Safety check/.test(offered.offers) && offered.under && offered.go && offered.own && !none.offers && none.go && (await careNow(page)).said === "none" && !none.lines.length, JSON.stringify([offered, none]));
  await card();
  check("safety: once answered, it isn't offered again", !(await looks()).offers);
  // Walked past, three times: it stops offering.
  const past = await page.evaluate(() => { careSet([], ""); const out = []; for (let i = 0; i < 4; i++) { out.push(careAsks()); careIgnored(); } return out.join(); });
  check("safety: walked past three times, it goes away", past === "true,true,true,false", past);
  await page.evaluate(() => careSet([], "")); await card();
  await click(page, "#trialIntro .ti-safe");
  await click(page, '.care-overlay [data-care="faint"]'); await click(page, '.care-overlay [data-care="seizure"]');
  const picked = await page.evaluate(() => [...document.querySelectorAll('.care-overlay [data-care][aria-pressed="true"]')].map((b) => b.dataset.care).join());
  await click(page, ".care-overlay .btn-primary[data-dismiss]"); await sleep(100);
  const two = await looks();
  check("safety: answers are kept as they're tapped, and the card says what they mean here", picked === "faint,seizure" && !two.offers && two.lines.length === 2 && /Sit or lie down/.test(two.lines[0]) && /held steady/.test(two.lines[1]) && (await careNow(page)).a.join() === "faint,seizure", JSON.stringify([picked, two]));
  await shot(page, "10-safety-card");

  // ---- the places to change it, and to delete it ----
  await page.evaluate(() => careSet(["faint", "trauma", "panic", "seizure"], ""));
  await go("#/about"); await waitFor(page, () => !!document.querySelector('[data-action="open-care"]'), 5000);
  await click(page, '[data-action="open-care"]');
  const all = await page.evaluate(() => { const d = document.querySelector(".care-overlay"); return { advice: d.querySelectorAll(".care-advice > div").length, say: d.innerText.replace(/\s+/g, " ") }; });
  check("safety: each answer gets its advice, and says when to stop and who can help", all.advice === 4 && /sit or lie down/.test(all.say) && /trauma therapist/.test(all.say) && /5 to 20 minutes/.test(all.say) && /cover one eye/.test(all.say) && /When to stop/.test(all.say) && /emergency number/.test(all.say) && /findahelpline\.com/.test(all.say), all.say);
  await click(page, "#careDrop");
  const gone = await careNow(page);
  await page.keyboard.press("Escape"); await sleep(100);
  await page.evaluate(() => openSettings()); await sleep(200);
  const row = await page.evaluate(() => ({ say: document.querySelector(".settings-drawer .care-state").textContent, box: !!document.getElementById("exportCare") }));
  check("safety: deleted answers are gone, and Settings has nothing to include", JSON.stringify(gone) === '{"a":[],"said":"skip","n":0}' && /Optional/.test(row.say) && !row.box, JSON.stringify([gone, row]));
  await page.evaluate(() => careSet(["trauma", "panic"], ""));
  const live = await page.evaluate(() => document.querySelector(".settings-drawer .care-state").textContent);
  check("safety: Settings says answered, not what", /^Answered/.test(live) && !/trauma|panic/i.test(live), live);

  // ---- nothing leaves without the box ----
  // Every file, picture and note the game makes, read as it is made.
  const leaks = (s) => /"care"|safetyCheck|seizure|trauma|faint/i.test(s);
  await page.evaluate(() => {
    window.__files = []; window.__drawn = [];
    const make = URL.createObjectURL; URL.createObjectURL = (b) => { if (/json/.test(b.type)) window.__files.push(b.text()); return make.call(URL, b); };
    HTMLAnchorElement.prototype.click = function () {};
    for (const k of ["fillText", "strokeText"]) { const f = CanvasRenderingContext2D.prototype[k]; CanvasRenderingContext2D.prototype[k] = function (s) { window.__drawn.push(String(s)); return f.apply(this, arguments); }; }
  });
  const file = (i) => page.evaluate((i) => window.__files.at(i), i);
  await page.evaluate(() => { careSet(["faint", "trauma", "panic", "seizure"], ""); document.querySelector(".settings-drawer .close-btn, .settings-drawer [data-dismiss]")?.click(); openSettings(); document.querySelector(".set-data").open = true; });
  await sleep(200);
  await click(page, "#exportBtn"); await sleep(100);
  const plain = await file(-1);
  await page.evaluate(() => { openSettings(); document.querySelector(".set-data").open = true; }); await sleep(200);
  const boxOff = await page.evaluate(() => !document.getElementById("exportCare").checked);
  await click(page, "#exportCare"); await click(page, "#exportBtn"); await sleep(100);
  const full = JSON.parse(await file(-1)).state.byCharacter;
  // The copy offered when a page won't open, from whole data and from broken.
  const raw = await page.evaluate(async () => {
    const was = document.getElementById("app").innerHTML, key = "fobia.state.v1", good = localStorage.getItem(key), out = [good.includes('"faint"')];
    for (const v of [good, good.slice(0, -4), good.slice(0, good.indexOf('"trauma"') + 4), good.replace(/"care":\{[^}]*\}/g, '"care":["faint","panic"]').slice(0, -2)]) {
      localStorage.setItem(key, v); showRenderRecovery("home"); document.getElementById("recSave").click();
      out.push(await window.__files.at(-1));
    }
    localStorage.setItem(key, good); document.getElementById("app").innerHTML = was;
    return out;
  });
  check("safety: the copy offered after a crash leaves them out, even from broken data", raw[0] === true && raw.slice(1).every((f) => f.includes("fobia.state.v1") && !/faint|trauma|panic|seizure/.test(f)), JSON.stringify(raw.slice(1).map((f) => (f.match(/faint|trauma|panic|seizure/) || ["clean"])[0])));
  check("safety: a backup leaves the answers out; ticked, it takes only this traveler's", !leaks(plain) && boxOff && full["c-s"].care.a.join() === CARE.join() && !full["c-other"].care, JSON.stringify([leaks(plain), boxOff, full["c-s"].care, full["c-other"].care]));
  await page.evaluate(() => { try { generateProgressCard(); } catch {} }); await sleep(300);
  const drawn = await page.evaluate(() => window.__drawn.join(" "));
  check("safety: the progress picture says nothing about it", drawn.length > 20 && !leaks(drawn), drawn.slice(0, 200));
  await page.evaluate(() => { location.hash = "#/report"; }); await waitFor(page, () => !!document.getElementById("reportJson"), 5000);
  const report = () => page.evaluate(() => document.querySelector(".report-view").innerText);
  const quiet = await report(); await click(page, "#reportJson"); await sleep(100);
  const bare = await file(-1);
  await click(page, "#repCare");
  const told = await report(); await click(page, "#reportJson"); await sleep(100);
  const with4 = JSON.parse(await file(-1));
  check("safety: the report says it only with the box ticked, on the page and in its file", !/Safety check, answered/.test(quiet) && !leaks(bare) && /Safety check, answered by the player: Fainting/.test(told) && with4.safetyCheck.join() === CARE.join(), JSON.stringify([quiet.slice(0, 300), with4.safetyCheck]));
  await page.evaluate(() => { setTimeout(() => { throw new Error("smoke: a planted error"); }, 0); }); await sleep(200);
  await page.evaluate(() => { window.__fbTest = true; openFeedback(); }); await waitFor(page, () => !!document.getElementById("fbSend"), 4000);
  await page.evaluate(() => { document.querySelector(".fb-face").click(); document.getElementById("fbText").value = "hello"; document.getElementById("fbText").dispatchEvent(new Event("input", { bubbles: true })); }); await sleep(100);
  await click(page, "#fbSend"); await sleep(400);
  const kept = await page.evaluate(() => [localStorage.getItem("fobia.errlog.v1") || "", location.href, ...Object.keys(localStorage).filter((k) => k !== "fobia.state.v1").map((k) => localStorage.getItem(k)), ...Object.keys(sessionStorage).map((k) => sessionStorage.getItem(k))].join(" "));
  const posts = sent.filter((s) => /hello/.test(s));
  check("safety: no request, address, error note or other key holds an answer", posts.length === 1 && !sent.some((s) => leaks(s.replace(/safety\.js/g, ""))) && !leaks(kept), JSON.stringify([posts, sent.filter(leaks).slice(0, 2), kept.slice(0, 200)]));
  page.errors = page.errors.filter((e) => !/planted error/.test(e));

  // ---- old, damaged and imported saves ----
  const clean = await page.evaluate(() => {
    const at = (care) => { const s = sanitizeState({ _charScoped: true, byCharacter: { x: { progress: {}, log: [], care } } }); return JSON.stringify(s.byCharacter.x.care) || "-"; };
    const kept = keepCareOnImport({ byCharacter: { "c-s": { log: [] }, "c-new": { log: [] } } }).byCharacter;
    resetActiveProgress();
    return { bad: [at("x"), at([1]), at({ a: "faint" }), at({ a: ["<img>", "constructor", 3] }), at({ said: "<b>" }), at(7)].join(), some: at({ a: ["seizure", "zz", "faint", "faint"], said: "none", n: 1e9 }), kept: kept["c-s"].care.a.length, fresh: kept["c-new"].care, reset: careOf().a.length };
  });
  check("safety: damaged answers are dropped, an import and a fresh start keep this player's", clean.bad === "-,-,-,-,-,-" && clean.some === '{"a":["faint","seizure"],"said":"some","n":9}' && clean.kept === 4 && !clean.fresh && clean.reset === 4, JSON.stringify(clean));

  // ---- the real steps, and the results page ----
  await go("#/needles"); await waitFor(page, () => !!document.querySelector(".care-note"), 5000);
  const steps = await page.evaluate(() => { const at = (k) => { const d = document.createElement("div"); d.innerHTML = careStepsHTML(k); return d.textContent; }; return { here: document.querySelector(".care-note").textContent, water: at("water"), dogs: at("dogs"), heights: at("heights") }; });
  check("safety: the real steps say what matters for each", /tell the nurse/.test(steps.here) && /tell the lifeguard/.test(steps.water) && /solid rail/.test(steps.heights) && !/nurse|swim|rail/.test(steps.dogs) && /professional/.test(steps.dogs), JSON.stringify(steps));
  const lead = async (care, peak) => {
    // (Three rounds already today: without a trauma, moving on would lead.)
    await page.evaluate((care, peak) => {
      const now = Date.now(), at = { phobia: "needles", level: 1 };
      careSet(care, care.length ? "" : "none"); state.log.length = 0;
      state.log.push(...[9, 7, 5].map((m) => ({ ...at, peak: 6, suds: 3, predicted: 6, ts: now - m * 6e4, finished: true }))); saveState();
      trialOwner = activeTravelerId(); lastRungOutcome = { ...at, heldSec: 20, minHold: 15, finished: true };
      window.__lastTrialEvidence = { ...at, ts: now, dur: 30, felt: [{ t: 5, v: peak }, { t: 20, v: 3 }] };
      logTrial("needles", 1); goReplace("complete", at);
    }, care, peak);
    await waitFor(page, () => /\/done\//.test(location.hash) && !!document.querySelector(".vc-cta .btn-primary"), 5000);
    const out = await page.evaluate(() => ({ gold: document.querySelector(".vc-cta .btn-primary").dataset.action, next: !!document.querySelector('.vc-cta [data-action="next-level"]') }));
    await go("#/needles"); await waitFor(page, () => !!document.querySelector(".realm-view"), 5000);
    return out;
  };
  const usual = await lead([], 6), gentle = await lead(["trauma"], 6), low = await lead(["trauma"], 3);
  check("safety: with a trauma behind it, a loud trial never leads on to the next, and never locks it", usual.gold === "next-level" && gentle.gold !== "next-level" && gentle.next && low.gold === "next-level", JSON.stringify([usual, gentle, low]));

  // ---- Persian: every line has its own words ----
  const fa = await page.evaluate(() => {
    I18n.setLang("fa"); careSet(["faint", "trauma", "panic", "seizure"], "");
    const box = document.createElement("div"); openCare();
    careSet([], ""); const offer = careLineHTML(); careSet(["faint", "trauma", "panic", "seizure"], "");
    box.innerHTML = offer + ["needles", "water", "heights"].map(careStepsHTML).join("") + careCardHTML("needles", 4) + careCardHTML("dogs", 4) + PhobiaCare.lineAt(9);
    const say = document.querySelector(".care-overlay").innerText + box.innerText;
    document.querySelector(".care-overlay").remove();
    PhobiaCare.beforeVR(() => {}); const vr = document.querySelector(".care-overlay").innerText; document.querySelector(".care-overlay").remove();
    return { latin: ((say + vr).replace(/findahelpline\.com/g, "").match(/[A-Za-z]{3,}/g) || []).join(), n: say.length + vr.length };
  });
  check("safety: in Persian, no English is left", !fa.latin && fa.n > 900, JSON.stringify(fa));
  check("safety: no page errors", page.errors.length === 0, page.errors.slice(0, 5).join(" | "));
  await ctx.close();
}

// What the answers do inside a trial: lights, the tense button, Calm, a headset.
async function safetyTrials(browser, base) {
  // How much a light changes over two seconds of the room's own clock.
  const swing = (page) => page.evaluate(async () => {
    const A = window.__active, seen = new Map(), U = new Map();
    A.scene.traverse((o) => { if (o.isLight) seen.set(o, []); const u = o.material && o.material.uniforms; if (u && u.uFlash) U.set(u.uFlash, []); });
    const t0 = performance.now();
    while (performance.now() - t0 < 4000) { await new Promise((r) => requestAnimationFrame(r)); seen.forEach((v, l) => v.push(l.intensity)); U.forEach((v, u) => v.push(u.value)); }
    const range = (v) => Math.max(...v) - Math.min(...v);
    return { flash: Math.max(0, ...[...U.values()].map(range)), frames: [...seen.values()][0].length };
  });
  {
    const { ctx, page } = await newPage(browser);
    await page.evaluateOnNewDocument(careTraveler, { care: { a: [], said: "none" } });
    await page.evaluateOnNewDocument(() => localStorage.setItem("fobia.horror", "1"));   // (only the night flight has a strobe)
    await page.goto(base + "/#/flying/exposure/4", { waitUntil: "load" });
    await waitFor(page, () => !!document.querySelector("#trialIntro .ti-go"), 15000);
    await stepIn(page); await waitFor(page, inTrial, 15000);
    const usual = await swing(page);
    await page.evaluate(() => careSet(["seizure"], "")); await sleep(300);
    const held = await swing(page), still = await page.evaluate(() => document.querySelector(".stage .heart").classList.contains("still"));
    check("seizures: the wing's strobe stops at once, in the middle of a trial", usual.flash > 0.2 && held.flash < 0.02 && still, JSON.stringify([usual, held, still]));
    await page.evaluate(() => { careSet([], "none"); prefSet("fobia.reducedMotion", "1"); applyTheme(); });
    check("seizures: Reduce motion holds the lights too, with nothing said", await page.evaluate(() => PhobiaCare.steady && !careOf().a.length));
    check("safety, flying: no page errors", page.errors.length === 0, page.errors.slice(0, 5).join(" | "));
    await ctx.close();
  }
  {
    const { ctx, page } = await newPage(browser);
    await page.evaluateOnNewDocument(careTraveler, { care: { a: [], said: "skip" } });
    await page.evaluateOnNewDocument(() => { try { localStorage.setItem("fobia.vrOn", "1"); } catch {} });
    await page.evaluateOnNewDocument(HEADSET);
    await page.goto(base + "/#/needles/exposure/2", { waitUntil: "load" });
    await waitFor(page, () => !!document.querySelector("#trialIntro .ti-vr"), 15000);
    const vr = () => page.evaluate(() => document.querySelector("#trialIntro .ti-vr").getAttribute("aria-pressed") || document.querySelector("#trialIntro .ti-vr").getAttribute("aria-checked"));
    const tense = () => page.evaluate(() => { const b = document.querySelector('.cmd-btn[data-cmd="tense"]'); return !b.hidden && !b.disabled; });
    const before = [await vr(), await tense()];
    await page.evaluate(() => careSet(["faint", "panic", "seizure"], ""));
    const after = [await vr(), await tense()];
    check("fainting: Hold to tense comes out a trial early, as soon as it's said", !before[1] && after[1], JSON.stringify([before, after]));
    await click(page, "#trialIntro .ti-vr");
    const warn = await page.evaluate(() => document.querySelector(".care-overlay").innerText.replace(/\s+/g, " "));
    await click(page, ".care-overlay [data-dismiss]");
    const no = await vr();
    await click(page, "#trialIntro .ti-vr"); await click(page, "#careVrGo");
    const yes = await vr();
    check("seizures: a headset waits for a doctor's OK, and never refuses", before[0] === "true" && after[0] === "false" && /unless your doctor says it's OK/.test(warn) && /Sit down before/.test(warn) && no === "false" && yes === "true", JSON.stringify([before, after, warn, no, yes]));
    await stepIn(page);
    await waitFor(page, () => window.__active.renderer.xr.isPresenting && !!window.__active.vr.kit, 8000);
    await waitFor(page, () => window.__active.vr.kit.shade.material.uniforms.all.value === 0, 20000);
    await page.evaluate(() => TrialHud.calm());
    await waitFor(page, () => /Sit or lie/.test(window.__active.vr.kit.ui.text || ""), 6000);   // (the board turns over in its own time)
    const board = await page.evaluate(() => { const c = document.querySelector(".stage-breath .sb-care"); return { say: c && c.textContent, text: window.__active.vr.kit.ui.text || "" }; });
    check("fainting: Calm says to sit and tense, in the headset too", /Sit or lie down/.test(board.say || "") && /Sit or lie down/.test(board.text), JSON.stringify(board));
    check("safety, needles: no page errors", page.errors.length === 0, page.errors.slice(0, 5).join(" | "));
    await ctx.close();
  }
}

// ---- the people (assets/models/people): every head, outfit and pair of legs a figure can ask for ----
async function heads(browser, base) {
  const { ctx, page } = await newPage(browser);
  await page.goto(base + "/", { waitUntil: "load" });
  const bad = await page.evaluate(async () => {
    const H = await import("./src/3d/human-head.js"), B = await import("./src/3d/human-body.js"), out = [];
    const good = (g) => { g.computeBoundingBox(); const b = g.boundingBox, n = g.attributes.position.count; return n > 300 && isFinite(b.min.x + b.max.y) && g.index.array.every((i) => i < n); };
    for (const who of ["woman", "man", "boy", "girl"]) for (const lo of [true, false]) {
      const say = (what) => out.push([who, what, lo ? "lo" : "hi"].join("-"));
      await H.loadHead(who, lo).then((h) => { if (!good(h.geo) || h.geo.morphAttributes.position.length !== 12 || !(h.headPoint.radius(0, 1.4) > 0.05)) say("head"); }, () => say("head (missing)"));
      for (const [top, legs] of [["tee", "legs"], ["hoodie", "legs"], ["jacket", "legs"], ["tee", "shorts"], ["tee", "rolled"]]) await B.loadBody(who, top, lo, legs).then((m) => { if (!good(m.body)) say(top + "+" + legs); }, () => say(top + "+" + legs + " (missing)"));
    }
    return out;
  });
  check("the people load: every build, outfit and head, light and full", !bad.length, bad.join(", ") || "4 builds, 48 combinations");
  await ctx.close();
}

// ---- 0. static checks: the hand-kept lists in sw.js and index.html ----
// The everyday places (src/app/places.js): a kitchen, a park, a day clinic and
// a pool, beside the four realms' own.
const EVERYDAY = { spiders: "kitchen", dogs: "park", needles: "dayclinic", water: "pool", snakes: "reserve", heights: "daycity", dark: "bedroom", enclosed: "brightrooms", flying: "dayflight" };
const placeTraveler = (log = [], places = {}, lang = "en") => {
  if (localStorage.getItem("fobia.consent.v1")) return;
  const c = { id: "c-pl", name: "Smoke", bodyType: "woman", skinTone: "fair", hairColor: "brown", hairStyle: "long", topColor: "teal", topStyle: "tee", eyeColor: "hazel", glasses: "none", facialHair: "none", headwear: "none", primaryPhobia: "spiders", additionalPhobias: [], createdAt: Date.now() };
  for (const [k, v] of [["fobia.characters.v2", JSON.stringify([c])], ["fobia.activeCharacter.v1", c.id], ["fobia.consent.v1", "1"], ["fobia.tutorialSeen", "1"], ["fobia.travelerMade", "1"], ["fobia.quality", "low"], ["fobia.lang", lang]]) localStorage.setItem(k, v);
  const rows = log.map(([phobia, level, peak, ago, place]) => ({ phobia, level, peak, suds: 3, predicted: 6, ts: Date.now() - ago * 6e4, finished: true, ...(place ? { place } : {}) }));
  localStorage.setItem("fobia.state.v1", JSON.stringify({ _charScoped: true, byCharacter: { "c-pl": { progress: { spiders: { highestCompleted: 1 } }, courage: 0, goals: {}, log: rows, places, story: { seen: { prologue: 1 } } } } }));
};
// The valley by day: a new visitor's first tap leads there, an errand and the
// first piece of the traveler's own story can be done, it is remembered, and
// none of it counts as a trial. Then the horror switch and the trial picker.
// The Kitchen's day (kitchen-life.js): a whole job done with the one button,
// a page for the notebook, and the spider carried out by the garden door.
async function spiderKitchen(browser, base) {
  await Promise.all([["en", 4], ["fa", 3]].map(async ([lang, rung]) => {
    const { ctx, page } = await newPage(browser, { mobile: lang === "fa" });
    await page.evaluateOnNewDocument((l) => { if (localStorage.getItem("fobia.consent.v1")) return; const c = { id: "c-k", name: "Kit", bodyType: "man", skinTone: "fair", hairColor: "brown", hairStyle: "short", topColor: "teal", topStyle: "tee", primaryPhobia: "spiders", additionalPhobias: [], createdAt: 1 }; for (const [k, v] of [["fobia.characters.v2", JSON.stringify([c])], ["fobia.activeCharacter.v1", c.id], ["fobia.consent.v1", "1"], ["fobia.tutorialSeen", "1"], ["fobia.quality", "low"], ["fobia.lang", l]]) localStorage.setItem(k, v); }, lang);
    await page.goto(`${base}/#/spiders/exposure/${rung}`, { waitUntil: "load" });
    await waitFor(page, () => !!document.querySelector("#trialIntro .ti-go") && document.getElementById("stage")?.dataset.sceneReady === "1", 60000);
    await page.evaluate(() => document.querySelector("#trialIntro .ti-go").click());
    const got = await page.evaluate(async () => {
      const Z = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f, ms) => { const t = Date.now(); while (!f() && Date.now() - t < ms) await Z(50); return !!f(); };
      await until(() => window.__active.sceneResult.qa, 5000);
      const { life, spider } = window.__active.sceneResult.qa, c = window.__active.controls, doB = () => document.querySelector('.cmd-btn[data-cmd="do"]'), out = { steps: 0, covered: 0, latin: "" };
      const stand = (x, z, near) => { const fx = Math.max(-1.0, Math.min(1.9, x + (x < 0 ? 0.6 : 0))); c.position.x = fx; c.position.z = Math.max(-2.55, z + near * 0.6); c._lookTo(Math.atan2(-(x - c.position.x), -(z - c.position.z)), -0.4); };
      const press = async () => { if (!await until(() => { window.TrialHud.closeHeld(); return doB().classList.contains("live"); }, 9000)) return false; const b = doB(), r = b.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!b.contains(h)) out.covered++; if (document.documentElement.lang === "fa" && /[a-z]{3}/i.test(b.querySelector(".cmd-label").textContent)) out.latin += b.textContent; b.click(); await Z(1100); return true; };
      const n = life.job.length;
      for (let i = 0; i < n; i++) { const s = life.stepNow; stand(s.at[0], s.at[2], s.near); await Z(200); if (await press()) out.steps++; else break; }
      out.job = life.done && out.steps === n; out.hand = !life.hand;
      stand(life.find.x, life.find.z, life.find.near); await Z(200); await press();
      // the hold done, its stars in: now the glass can go outside
      window.__rungHoldComplete = true; const K = window.__coach; Object.defineProperty(K, "dareState", { get: () => "done", configurable: true }); K.goalOpen = () => false;
      stand(spider.position.x, spider.position.z, 1.3); const jar = document.querySelector('.cmd-btn[data-cmd="jar"]'), lb = () => jar.querySelector(".cmd-label").textContent, out1 = window.t("cmd.sp.jarOut", "Carry it out"), door = window.t("sk.toDoor", "To the garden door");
      for (let k = 0; k < 4 && lb() !== out1; k++) { stand(spider.position.x, spider.position.z, 1.3); jar.click(); await until(() => lb() === out1, 4000); }
      jar.click(); out.carry = await until(() => lb() === door, 6000); window.TrialHud.closeHeld();
      stand(2.04, -3.3, 1.2); c.position.x = 1.9; await until(() => life.doorK > 0.85, 4000); out.door = life.doorK > 0.85; await press();
      out.free = await until(() => spider.position.y < -10, 12000);
      out.kept = JSON.stringify(activeCharSlice().spiders); return out;
    });
    await shot(page, `23-kitchen-${lang}`);
    check(`kitchen (${lang}): the day's job can be done, one button at a time`, got.job && got.hand && !got.covered && !got.latin, JSON.stringify(got));
    check(`kitchen (${lang}): the spider can be carried out to the garden`, got.carry && got.door && got.free, JSON.stringify(got));
    await page.goto(base + "/?again=1#/spiders", { waitUntil: "load" });
    await waitFor(page, () => !!document.querySelector(".f-notes"), 15000);
    const book = await page.evaluate(() => { const f = document.querySelector(".f-notes"); f.open = true; return { on: f.querySelectorAll(".li:not(.off)").length, all: f.querySelectorAll(".li").length, wide: document.documentElement.scrollWidth > innerWidth + 1, kept: activeCharSlice().spiders }; });
    check(`kitchen (${lang}): the notebook remembers it`, book.on >= 2 && book.all === 15 && !book.wide && book.kept.jobs.includes(rung), JSON.stringify(book));
    await ctx.close();
  }));
}
async function valleyWalk(browser, base) {
  for (const lang of ["en", "fa"]) {
    const { ctx, page } = await newPage(browser, { mobile: lang === "fa" });
    await page.evaluateOnNewDocument((l) => { if (localStorage.getItem("fobia.consent.v1")) return; localStorage.setItem("fobia.consent.v1", "1"); localStorage.setItem("fobia.quality", "low"); localStorage.setItem("fobia.lang", l); }, lang);
    await page.goto(base + "/#/", { waitUntil: "load" });
    await waitFor(page, () => !!document.querySelector("[data-action=walk-valley]"), 15000);
    await page.evaluate(() => document.querySelector("[data-action=walk-valley]").click());
    const open = await waitFor(page, () => !!(window.Valley.scene && window.Story.isOpen), 60000);
    const turn = () => page.evaluate(async () => { const T = Date.now(); while (Story.isOpen && Date.now() - T < 8000) { document.querySelector(".story-ov .st-skip, .story-ov .btn-primary, .story-ov .st-opt")?.click(); await new Promise((r) => setTimeout(r, 80)); } return !Story.isOpen; });
    const read = await turn();
    check(`valley (${lang}): Home's first button opens it, and the story starts there`, open && read, JSON.stringify({ open, read }));
    const got = await page.evaluate(async () => {
      const Z = (ms) => new Promise((r) => setTimeout(r, ms)), Q = () => Valley.scene.qa, until = async (f, ms) => { const t = Date.now(); while (!f() && Date.now() - t < ms) await Z(50); return !!f(); };
      const by = async (x, z, ok) => { for (const [a, b] of [[0, 1.3], [1.3, 0], [-1.3, 0], [0, -1.3]]) { Q().goto(x + a, z + b, x, z); await Z(150); if (await until(() => Q().cur && ok(Q().cur), 1500)) return true; } return false; };
      const press = async () => { const b = document.querySelector(".vly-do"), r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!b.contains(hit)) return "covered"; for (const type of ["pointerdown", "pointerup"]) b.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, button: 0 })); await Z(150); return "ok"; };
      const out = {};
      // Mahin's four letters, by the door each is for
      Valley.scene.start("post", 5);
      for (let i = 0; i < 4 && Valley.scene.busy; i++) { const s0 = Q().errand().goal(), id = ["mira", "leyla", "red", "yellow", "white", "orange"].find((d) => Valley.text("post.to." + d) === s0), at = Q().errand().spots()[["mira", "leyla", "red", "yellow", "white", "orange"].indexOf(id)]; if (!(await by(at.x, at.z, (c) => c.label === at.label))) { out.stuck = id; break; } out.tap = await press(); await Z(150); }
      out.post = Valley.state().runs.post | 0; document.querySelector(".vly-sheet .vs-x")?.click();
      // Davud, then what is behind the forge
      Valley.talk("davud"); await Z(100); document.querySelector(".vly-sheet .vs-opt").click(); await Z(100);
      const f = Q().find; out.near = !!f && await by(f.x, f.z, (c) => c.main); if (out.near) await press(); out.page = Story.isOpen;
      return out;
    });
    await turn();
    check(`valley (${lang}): an errand can be finished and the next piece of the story found`, got.post === 1 && got.tap === "ok" && got.near && got.page, JSON.stringify(got));
    const wide = await page.evaluate(() => { document.querySelector(".vly-more").click(); const s = document.querySelector(".vly-sheet"), r = s.getBoundingClientRect(); return { n: s.querySelectorAll(".vs-row").length, inside: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= 0, latin: document.documentElement.lang === "fa" && /[A-Za-z]{3,}/.test(s.innerText), page: document.documentElement.scrollWidth <= innerWidth + 1 }; });
    await shot(page, `22-valley-${lang}`);
    check(`valley (${lang}): the list of things to do fits the screen`, wide.n === 8 && wide.inside && !wide.latin && wide.page, JSON.stringify(wide));
    await page.goto(base + "/?again=1#/", { waitUntil: "load" });
    await waitFor(page, () => !!document.querySelector("[data-horror]"), 15000);
    const kept = await page.evaluate(() => {
      const v = Valley.state(), out = { step: v.step, post: v.runs.post, log: state.log.length, day: VALLEY_KEYS.every((k) => !!everydayPlace(k)) };
      document.querySelector("[data-horror]").click(); out.grim = VALLEY_KEYS.every((k) => !everydayPlace(k)) && document.querySelector("[data-horror]").checked;
      document.querySelector("[data-horror]").click(); out.back = VALLEY_KEYS.every((k) => !!everydayPlace(k)); return out;
    });
    check(`valley (${lang}): it is remembered, is not a trial, and horror mode is a switch that starts off`, kept.step === 2 && kept.post === 1 && kept.log === 0 && kept.day && kept.grim && kept.back, JSON.stringify(kept));
    if (lang === "en") {
      await page.evaluate(() => { location.hash = "#/dogs/exposure/0"; });
      await waitFor(page, () => document.querySelectorAll("#trialIntro .tr-b").length === 5, 15000);
      await page.evaluate(() => document.querySelectorAll("#trialIntro .tr-b")[4].click());
      const last = await waitFor(page, () => location.hash === "#/dogs/exposure/4" && document.querySelector("#trialIntro .tr-b.on b")?.textContent === "5" && !!document.querySelector("#trialIntro .tr-note"), 15000);
      check("the opening card: the full trial is one tap away, for anybody", last);
    }
    await ctx.close();
  }
}
// Walk with someone: not offered until the dark path is done; then Nima asks in
// the valley, his landing can be walked to the window (in Persian on a phone,
// with the answers that don't help tried first), and it is remembered without
// being a trial.
async function walkWith(browser, base) {
  for (const lang of ["en", "fa"]) {
    const { ctx, page } = await newPage(browser, { mobile: lang === "fa" });
    await page.evaluateOnNewDocument(placeTraveler, [], {}, lang);
    await page.goto(base + "/#/walk", { waitUntil: "load" });
    const shut = await waitFor(page, () => location.hash === "#/valley" && !!(window.Valley.scene && window.Valley.scene.qa.ctl()), 60000) && await page.evaluate(() => { Valley.talk("nima"); const t = [...document.querySelectorAll(".vly-sheet .vs-opt")].length; document.querySelector(".vly-sheet .vs-x").click(); return t; });
    const asked = await page.evaluate(async () => {
      if (window.Story && Story.isOpen) { const T = Date.now(); while (Story.isOpen && Date.now() - T < 8000) { document.querySelector(".story-ov .st-skip, .story-ov .btn-primary, .story-ov .st-opt")?.click(); await new Promise((r) => setTimeout(r, 80)); } }
      state.progress.dark = { highestCompleted: 4 }; saveState(); Valley.talk("nima");
      const line = document.querySelector(".vly-sheet .vs-line").textContent; document.querySelector(".vly-sheet .vs-opt").click(); return { right: line === Walk.word("nima", "invite"), hash: location.hash };
    });
    const open = await waitFor(page, () => window.Walk.now === "start" && !!document.querySelector("#walk .vly-sheet"), 60000);
    check(`walk with Nima (${lang}): he asks once the dark path is done, not before`, shut >= 2 && asked.right && asked.hash === "#/walk" && open, JSON.stringify({ shut, asked, open }));
    if (lang === "en") { await ctx.close(); continue; }
    const got = await page.evaluate(async () => {
      const Z = (ms) => new Promise((r) => setTimeout(r, ms)), T = Date.now(), seen = [], bad = [], courage = activeCharSlice().courage || 0;
      while (Date.now() - T < 85000) {
        const sh = document.querySelector("#walk .vly-sheet"), scn = Walk.scene, q = scn && scn.qa;
        if (sh) {
          const id = Walk.now, r = sh.getBoundingClientRect(), o = [...sh.querySelectorAll(".vs-opt")]; if (sh.querySelector("h2")) return { seen, bad, end: true, courage: (activeCharSlice().courage || 0) - courage, walks: activeCharSlice().walks };
          if (/[A-Za-z]/.test(sh.textContent) || /[A-Za-z]/.test(document.querySelector(".vly-goal").textContent)) bad.push(id + ": Latin");
          if (r.left < -1 || r.right > innerWidth + 1 || r.top < 0 || document.documentElement.scrollWidth > innerWidth + 1) bad.push(id + ": off the screen");
          if (seen.includes(id)) bad.push(id + " twice"); seen.push(id); o[o.length - 1].click();
        } else if (Walk.asking) { const a = Walk.asking; Walk.press(true); await Z((a.secs || 0) * 1000 + 200); Walk.press(false); }
        else if (q.mode() === "with") { const n = q.nima; const p = q.ctl().position; q.goto(p.x + Math.max(-0.05, Math.min(0.05, (n.x > 0 ? -0.4 : 0.4) - p.x)), Math.max(-8.2, n.z + 0.8, p.z - 0.15), 0); }
        else if (q.mode() === "there") q.goto(-0.3, -7.3, 0);
        await Z(120);
      }
      return { seen, bad, stuck: Walk.scene && Walk.scene.qa.mode() };
    });
    await shot(page, "23-walk-" + lang);
    const all = ["gownNo", "gownStill", "gownIs", "run", "back", "heard", "eyesYou", "lit", "dim", "towels", "last", "window", "write"].filter((p) => !(got.seen || []).includes(p));
    check(`walk with Nima (${lang}): every answer leads on, to the window, and the words fit`, got.end && !got.bad.length && !all.length, JSON.stringify({ ...got, missing: all }));
    if (!got.end) { await ctx.close(); continue; }
    await page.evaluate(() => document.querySelector("#walk .vly-sheet [data-w=leave]").click());
    await waitFor(page, () => location.hash === "#/valley" && !!(window.Valley.scene && window.Valley.scene.qa.ctl()), 60000);
    const kept = await page.evaluate(() => { const raw = JSON.parse(localStorage.getItem("fobia.state.v1")), s = sanitizeState(raw).byCharacter["c-pl"]; Valley.talk("nima"); return { n: s.walks && s.walks.nima.n, note: s.walks && s.walks.nima.note, log: state.log.length, again: [...document.querySelectorAll(".vly-sheet .vs-opt")].length, since: document.querySelector(".vly-sheet .vs-line").textContent === Walk.since("nima") }; });
    check(`walk with Nima (${lang}): remembered, spoken of, and not a trial`, kept.n === 1 && kept.note === 3 && kept.log === 0 && kept.again === 4 && kept.since && got.courage === 15, JSON.stringify({ ...kept, courage: got.courage }));
    await ctx.close();
  }
}
// ... and with Leyla, whose spider is on the worktop: closed until the spider
// path is done, the answers that don't help first, your eyes on the spider, the
// card, the door, and out into the flowers.
async function walkLeyla(browser, base) {
  const { ctx, page } = await newPage(browser, { mobile: true });
  await page.evaluateOnNewDocument(placeTraveler, [], {}, "fa");
  await page.goto(base + "/#/walk/leyla", { waitUntil: "load" });
  const shut = await waitFor(page, () => location.hash === "#/valley" && !!(window.Valley && Valley.scene && Valley.scene.qa.ctl()), 60000);
  await page.evaluate(async () => {
    const T = Date.now(); while (window.Story && Story.isOpen && Date.now() - T < 8000) { document.querySelector(".story-ov .st-skip, .story-ov .btn-primary, .story-ov .st-opt")?.click(); await new Promise((r) => setTimeout(r, 80)); }
    state.progress.spiders = { highestCompleted: 4 }; saveState();
  });
  const asked = await page.evaluate(() => { Valley.talk("leyla"); const line = document.querySelector(".vly-sheet .vs-line").textContent; document.querySelector(".vly-sheet .vs-opt").click(); return { right: line === Walk.word("leyla", "invite"), hash: location.hash }; });
  const open = await waitFor(page, () => window.Walk.now === "start" && !!document.querySelector("#walk .vly-sheet"), 60000);
  check("walk with Leyla: she asks once the spider path is done, not before", shut && asked.right && asked.hash === "#/walk/leyla" && open, JSON.stringify({ shut, asked, open }));
  if (!open) { await ctx.close(); return; }
  const got = await page.evaluate(async () => {
    const Z = (ms) => new Promise((r) => setTimeout(r, ms)), T = Date.now(), seen = [], bad = [], courage = activeCharSlice().courage || 0; let out = 0;
    const toward = (q, x, z) => { const p = q.ctl().position, d = Math.hypot(x - p.x, z - p.z), k = Math.min(1, 0.15 / Math.max(d, 1e-3)); q.goto(p.x + (x - p.x) * k, p.z + (z - p.z) * k); };
    while (Date.now() - T < 110000) {
      const sh = document.querySelector("#walk .vly-sheet"), scn = Walk.scene, q = scn && scn.qa;
      if (sh) {
        const id = Walk.now, r = sh.getBoundingClientRect(), o = [...sh.querySelectorAll(".vs-opt")]; if (sh.querySelector("h2")) return { seen, bad, out, end: true, courage: (activeCharSlice().courage || 0) - courage };
        if (/[A-Za-z]/.test(sh.textContent) || /[A-Za-z]/.test(document.querySelector(".vly-goal").textContent)) bad.push(id + ": Latin");
        if (r.left < -1 || r.right > innerWidth + 1 || r.top < 0 || document.documentElement.scrollWidth > innerWidth + 1) bad.push(id + ": off the screen");
        if (seen.includes(id)) bad.push(id + " twice"); seen.push(id); o[o.length - 1].click();
      } else if (Walk.asking) {
        const a = Walk.asking; Walk.press(true); if (a.gaze) { const t = Date.now(); while (Walk.asking === a && Date.now() - t < 20000) await Z(120); } else await Z((a.secs || 0) * 1000 + 200); Walk.press(false);
      } else if (q) {
        const h = q.her, m = q.mode();
        if (m === "with") toward(q, h.x > 0 ? h.x - 0.5 : h.x + 0.5, h.z + 0.8); else if (m === "card") toward(q, -0.35, -2.4); else if (m === "carry") toward(q, h.x - 0.1, h.z + 0.9); else if (m === "door") toward(q, 1.95, -2.35); else if (m === "free") { toward(q, 1.3, -2.2); out = Math.min(out, q.spider.position.z); }
      }
      await Z(120);
    }
    return { seen, bad, stuck: Walk.scene && Walk.scene.qa.mode(), now: Walk.now };
  });
  await shot(page, "23-walk-leyla");
  const all = ["forYou", "want", "chair", "promise", "honest", "doing", "saw", "moved", "back", "away", "glass", "both", "share", "under", "lifted", "step", "gone", "tell"].filter((p) => !(got.seen || []).includes(p));
  check("walk with Leyla: every answer leads on, and the spider ends up in the garden", got.end && !got.bad.length && !all.length && got.out < -4.2, JSON.stringify({ ...got, missing: all }));
  if (got.end) {
    await page.evaluate(() => document.querySelector("#walk .vly-sheet [data-w=leave]").click());
    await waitFor(page, () => location.hash === "#/valley" && !!(window.Valley.scene && window.Valley.scene.qa.ctl()), 60000);
    const kept = await page.evaluate(() => { const s = sanitizeState(JSON.parse(localStorage.getItem("fobia.state.v1"))).byCharacter["c-pl"]; Valley.talk("leyla"); return { n: s.walks && s.walks.leyla && s.walks.leyla.n, note: s.walks && s.walks.leyla && s.walks.leyla.note, log: state.log.length, since: document.querySelector(".vly-sheet .vs-line").textContent === Walk.since("leyla") }; });
    check("walk with Leyla: remembered, spoken of, and not a trial", kept.n === 1 && kept.note === 3 && kept.log === 0 && kept.since && got.courage === 15, JSON.stringify({ ...kept, courage: got.courage }));
  }
  await ctx.close();
}
// The fear scale: in reach and over nothing you need, whichever way the phone
// is held; a slide answers with the number it was let go on, sliding off it says
// nothing, ✕ is fine; and the results let you put the number right.
async function fearScale(browser, base) {
  const problems = (page) => page.evaluate(() => {
    const bad = [], mid = (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const ns = [...document.querySelectorAll(".dc-scale.show .ds-n")];
    if (ns.length !== 11) bad.push(ns.length + " numbers");
    for (const b of [...ns, document.querySelector(".ds-x")]) { const [x, y] = mid(b), h = document.elementFromPoint(x, y); if (!h || (h !== b && !b.contains(h))) bad.push((b.dataset.v || "✕") + " covered by " + (h ? h.id || h.className : "the edge")); }
    for (const q of [".joystick", "#continueBtn", "#calmBtn", "#hudMore", "#hudDo"]) { const e = document.querySelector(".stage-wrap " + q); if (!e || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue; const [x, y] = mid(e), h = document.elementFromPoint(x, y); if (h && h.closest(".dc-scale")) bad.push(q + " is under it"); }
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push("scrolls sideways");
    return bad;
  });
  const asked = (page) => waitFor(page, () => window.__coach.asking && !!document.querySelector(".dc-scale.show"), 30000);
  const felt = (page) => page.evaluate(() => window.__coach.felt.join());
  for (const lang of ["en", "fa"]) {
    const { ctx, page } = await newPage(browser, { mobile: true });
    await page.evaluateOnNewDocument(placeTraveler, [["dark", 0, 7, 30]], {}, lang);
    await page.goto(base + "/#/dark/exposure/0", { waitUntil: "load" });
    await waitFor(page, () => !!document.querySelector("#trialIntro .ti-go"), 15000);
    await stepIn(page); await waitFor(page, inTrial, 15000);
    await page.keyboard.down("KeyW"); await sleep(2200); await page.keyboard.up("KeyW");
    const came = await asked(page); await sleep(450);
    const upright = await problems(page);
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await sleep(400);
    const sideways = await problems(page);
    await shot(page, `17-scale-sideways-${lang}`);
    await page.setViewport({ width: 360, height: 640, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await sleep(400);
    const small = await problems(page);
    await shot(page, `17-scale-${lang}`);
    check(`scale (${lang}): in reach and over nothing you need, upright, sideways and on a small phone`, came && ![...upright, ...sideways, ...small].length, JSON.stringify({ came, upright, sideways, small }));
    if (lang === "en") {
      const cdp = await page.createCDPSession(), touch = (type, p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
      const at = (v) => page.evaluate((v) => { const r = document.querySelector(`.ds-n[data-v="${v}"]`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, v);
      const a = await at(2), b = await at(8), yaw = () => page.evaluate(() => window.__active.controls.yaw);
      const y0 = await yaw();
      await touch("touchStart", a); for (let i = 1; i <= 6; i++) { await touch("touchMove", [a[0], a[1] + (b[1] - a[1]) * i / 6]); await sleep(25); }
      const big = await page.evaluate(() => document.querySelector(".ds-big").textContent);
      await touch("touchEnd"); await sleep(200);
      check("scale: a thumb slides to its number, sees it large, and lets go: one answer, and the view hasn't turned", big === "8" && await felt(page) === "8" && Math.abs(await yaw() - y0) < 0.01, JSON.stringify([big, await felt(page)]));
      const again = await asked(page); await sleep(450);
      const c = await at(3);
      await touch("touchStart", c); await touch("touchMove", [c[0] - 90, c[1]]); await sleep(40); await touch("touchMove", [c[0] - 170, c[1]]); await sleep(40); await touch("touchEnd"); await sleep(200);
      const off = [await felt(page), await page.evaluate(() => window.__coach.asking)];
      const x = await page.evaluate(() => { const r = document.querySelector(".ds-x").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      await page.touchscreen.tap(x[0], x[1]); await sleep(250);
      check("scale: sliding off it says nothing, and ✕ puts it away", again && off[0] === "8" && off[1] && await felt(page) === "8" && !(await page.evaluate(() => window.__coach.asking)), JSON.stringify([again, off, await felt(page)]));
      await stepOut(page);
      const line = await page.evaluate(() => { document.querySelector('#rateLine [data-action="rate-line"]').click(); const n = document.querySelectorAll('#rateLine [data-action="rate-set"]'); const on = document.querySelector("#rateLine .sc.on"); n[6].click(); const l = state.log[state.log.length - 1]; return { n: n.length, was: on && on.dataset.v, now: l.peak, says: document.getElementById("rateLine").innerText.replace(/\s+/g, " "), felt: l.ev.felt.map((f) => f.v).join() }; });
      check("results: the number can be put right in one tap", line.n === 11 && line.was === "8" && line.now === 6 && /worst 6/.test(line.says) && !/left/.test(line.says) && line.felt === "8", JSON.stringify(line));
    }
    check(`scale (${lang}): no page errors`, page.errors.length === 0, page.errors.slice(0, 5).join(" | "));
    await ctx.close();
  }
  // Typed, on a computer: 1 then 0 is ten.
  const { ctx, page } = await newPage(browser);
  await page.evaluateOnNewDocument(placeTraveler, [["dark", 0, 7, 30]]);
  await page.goto(base + "/#/dark/exposure/0", { waitUntil: "load" });
  await waitFor(page, () => !!document.querySelector("#trialIntro .ti-go"), 15000);
  await page.keyboard.press("Enter");
  check("card: Enter steps in", await waitFor(page, () => !document.getElementById("trialIntro"), 4000));
  await waitFor(page, inTrial, 15000);
  await page.keyboard.down("KeyW"); await sleep(2200); await page.keyboard.up("KeyW");
  await asked(page); await sleep(300);
  await page.keyboard.press("1"); await sleep(120); await page.keyboard.press("0"); await sleep(200);
  check("scale: 1 then 0 is ten", await felt(page) === "10", await felt(page));
  check("scale, typed: no page errors", page.errors.length === 0, page.errors.slice(0, 5).join(" | "));
  await ctx.close();
}

// Choosing one, its words in both languages, its records, and every trial's
// room on the low tier.
async function everyday(browser, base) {
  // Said for the new place in English, and in Persian too.
  let { ctx, page } = await newPage(browser);
  await page.goto(base + "/", { waitUntil: "load" });
  const words = await page.evaluate(() => PLACE_TEXT), pack = fs.readFileSync(path.join(SERVED, "src/i18n.js"), "utf8");
  const keys = Object.entries(words).flatMap(([id, m]) => Object.keys(m).map((k) => `${id}|${k}`)), noFa = keys.filter((k) => !pack.includes(`"${k}":`));
  check("places: every word said for a place has its Persian", keys.length > 100 && !noFa.length, noFa.length ? noFa.join(", ") : `${keys.length} strings`);
  const old = Object.entries(words).flatMap(([id, m]) => Object.entries(m).filter(([, v]) => ({ kitchen: /cellar|lamplight/i, park: /yard|fence/i, dayclinic: /late clinic|flicker/i, pool: /\blake|jetty|\bboat|shore|plank|weed/i, reserve: /\bdry\b|\bdead\b/i, daycity: /smog|rust|\brain/i, bedroom: /old house|\bcoat\b|broken/i, brightrooms: /\bdim\b|grimy|\bbare\b/i, dayflight: /evening|\bnight|\brain|dusk/i })[id].test(v)).map(([k]) => `${id}|${k}`));
  check("places: none of them names the old place", !old.length, old.join(", "));

  // A first-ever trial has no choice to make; the realm's page offers one.
  await click(page, ".fear-tile[data-phobia='spiders']"); await click(page, "I understand");
  check("places: nothing to choose on a first-ever card, and the usual place", await waitFor(page, () => location.hash === "#/spiders/exposure/0" && !!document.getElementById("trialIntro"), 5000)
    && await page.evaluate(() => !document.querySelector("#trialIntro .pl-row") && placeNow("spiders") === "kitchen"));
  await page.evaluate(() => { location.hash = "#/spiders"; });
  await waitFor(page, () => !!document.querySelector(".place-pick"), 5000);
  const before = await page.evaluate(() => document.querySelector(".realm-view h1, .realm-view h2, .realm-name")?.textContent);
  await click(page, ".place-pick [data-place='cellar']"); await sleep(400);
  const grim = await page.evaluate(() => placeNow("spiders") === "cellar" && document.querySelector(".pl-b.on")?.dataset.place === "cellar" && !document.getElementById("app").textContent.includes("The Kitchen"));
  await click(page, ".place-pick [data-place='kitchen']"); await sleep(400);
  const pick = await page.evaluate(() => ({ title: document.getElementById("app").textContent.includes("The Kitchen"), on: document.querySelector(".pl-b.on")?.dataset.place, art: [...document.querySelectorAll("[style*='spiders-kitchen']")].length }));
  await page.reload({ waitUntil: "load" }); await waitFor(page, () => !!document.querySelector(".place-pick"), 5000);
  check("places: one tap changes the realm's name and picture, and it's remembered", grim && /Kitchen/.test(before || "") && pick.title && pick.on === "kitchen" && pick.art >= 1 && await page.evaluate(() => placeNow("spiders") === "kitchen" && document.querySelector(".pl-b.on").dataset.place === "kitchen"), JSON.stringify({ ...pick, before }));
  check("places: choosing: no page errors", page.errors.length === 0, page.errors.slice(0, 5).join(" | "));
  await ctx.close();

  // Numbers from the two places are never set side by side. Old rows have no
  // place, and one here has a place that never was.
  ({ ctx, page } = await newPage(browser));
  await page.evaluateOnNewDocument(placeTraveler, [["spiders", 1, 7, 30], ["spiders", 1, 4, 25, "cellar"], ["spiders", 1, 8, 20, "kitchen"], ["spiders", 1, 3, 15, "castle<b>"]], { spiders: "kitchen" });
  await page.goto(base + "/#/spiders/exposure/1", { waitUntil: "load" });
  await waitFor(page, () => !!document.getElementById("trialIntro"), 5000);
  const card = await page.evaluate(() => ({ round: roundNow("spiders", 1), kicker: document.querySelector("#trialIntro .ti-kicker").textContent, pick: document.querySelector("#trialIntro .pl-b.on")?.dataset.place, here: trialVisits("spiders", 1, "kitchen").flat().length, there: trialVisits("spiders", 1, "cellar").flat().length }));
  check("places: the card says which round it is in this place", card.round === 2 && card.pick === "kitchen" && card.here === 1 && card.there === 3 && /round 2/i.test(card.kicker), JSON.stringify(card));
  await click(page, "#trialIntro [data-place='cellar']");
  check("places: the card's own switch opens the other place", await waitFor(page, () => placeNow("spiders") === "cellar" && document.querySelector("#trialIntro .pl-b.on")?.dataset.place === "cellar" && document.getElementById("stage").dataset.sceneReady === "1" && !Scene3D.currentContext().place, 15000));
  for (const go of ["#/spiders", "#/spiders/progress", "#/report", "#/profiles"]) {
    await page.goto(`${base}/?p=${go.length}${go}`, { waitUntil: "load" }); await sleep(500);
    const seen = await page.evaluate(() => document.getElementById("app").innerText);
    check(`places: ${go} renders old, new and damaged records`, seen.length > 100 && !/NaN|undefined|null|castle/.test(seen));
  }
  check("places: records: no page errors", page.errors.length === 0, page.errors.slice(0, 5).join(" | "));
  await ctx.close();

}
// Every trial's room, on the low tier (flows of their own, to run side by side).
const everydayRooms1 = (browser, base) => roomsOpen(browser, base, "en", [0, 3]), everydayRooms2 = (browser, base) => roomsOpen(browser, base, "fa", [3, 6]), everydayRooms3 = (browser, base) => roomsOpen(browser, base, "en", [6, 9]);
async function roomsOpen(browser, base, lang, part) {
  {
    const { ctx, page } = await newPage(browser, { mobile: lang === "fa" });
    await page.evaluateOnNewDocument(placeTraveler, [["spiders", 1, 7, 30]], EVERYDAY, lang);
    await page.goto(base + "/", { waitUntil: "load" });
    for (const [realm, place] of Object.entries(EVERYDAY).slice(...part)) {
      const bad = [], cost = [];
      for (let i = 0; i < 5; i++) {
        await page.evaluate((r, i) => { location.hash = `#/${r}/exposure/${i}`; }, realm, i);
        await waitFor(page, (h) => location.hash === h && !!document.getElementById("trialIntro"), 5000, `#/${realm}/exposure/${i}`);
        const ready = await waitFor(page, () => !!window.__active && document.getElementById("stage").dataset.sceneReady === "1", 20000);
        const inn = await stepIn(page); await sleep(900);
        const at = await page.evaluate(() => ({ place: Scene3D.currentContext().place, sound: PhobiaAudio.where, calls: window.__active.renderer.info.render.calls, side: document.documentElement.scrollWidth - innerWidth, outcome: lastRungOutcome && lastRungOutcome.place }));
        cost.push(at.calls);
        if (!ready || !inn || at.place !== place || at.outcome !== place || !at.sound || at.side > 1) bad.push(`${i}: ${JSON.stringify({ ready, inn, ...at })}`);
        if (i === 0) await shot(page, `15-${place}`);
      }
      check(`${place}: all five trials open there, low tier${lang === "fa" ? ", in Persian on a phone" : ""}`, !bad.length && Math.max(...cost) < 160, bad.join(" | ") || `draw calls ${cost.join(", ")}`);
    }
    check(`places: rooms (${lang}): no page errors`, page.errors.length === 0, page.errors.slice(0, 5).join(" | "));
    await ctx.close();
  }
}
// One trial in each, played to its results like a player would. (Two flows, so
// they can run side by side.)
const everydayTrials = (browser, base) => playEveryday(browser, base, [["water", 0, 4200], ["needles", 0, 4000]]);
const everydayAnimals = (browser, base) => playEveryday(browser, base, [["spiders", 1, 0, 1.2], ["dogs", 1, 0, 1.9]]);
async function playEveryday(browser, base, list) {
  const { ctx, page } = await newPage(browser);
  await page.evaluateOnNewDocument(placeTraveler, [["spiders", 0, 7, 30]], EVERYDAY);
  for (const [realm, rung, walk, stop] of list) {
    const place = EVERYDAY[realm];
    await page.goto(`${base}/?r=${Date.now()}#/${realm}/exposure/${rung}`, { waitUntil: "load" }); await sleep(800);
    await stepIn(page);
    await waitFor(page, () => !!(window.__active && window.__active.scene && window.__coach && document.querySelector(".dog-coach")), 15000);
    await sleep(2500);
    await soundsLikeThePlace(page, place);
    if (walk) { await page.keyboard.down("KeyW"); await sleep(walk); await page.keyboard.up("KeyW"); }
    const t0 = Date.now(); let met = false, d = 0;
    while (!met && Date.now() - t0 < 75000) {
      // (Towards the animal, and after it if it wanders.)
      d = stop ? await page.evaluate(() => {
        const A = window.__active; let cr = null;
        A.scene.traverse((o) => { const p = o.userData && o.userData.parts; if (!cr && p && p.model && (p.mixer || p.span) && o.position.y > -10) cr = o; });   // (a spider has no mixer)
        if (!cr) return 0;
        const c = A.controls, dx = cr.position.x - c.position.x, dz = cr.position.z - c.position.z; c.yaw = c._yawT = Math.atan2(-dx, -dz);
        return Math.hypot(dx, dz);
      }) : 0;
      if (stop && d > stop + 0.4) { await page.keyboard.down("KeyW"); await sleep(Math.min(700, (d - stop) * 600)); await page.keyboard.up("KeyW"); } else await sleep(500);
      met = await page.evaluate((realm) => { window.__answer(realm); return /ready|continue/i.test((document.getElementById("continueBtn") || {}).textContent || ""); }, realm);
    }
    check(`${place}: staying completes the trial, on the player's own ratings`, met && await page.evaluate(() => window.__coach.felt.join()) === "6,3", `${d.toFixed(2)} m, ${((Date.now() - t0) / 1000).toFixed(0)} s, ${await page.evaluate(() => window.__coach.felt.join())}`);
    await shot(page, `16-${place}`);
    await stepOut(page);
    const end = await page.evaluate(() => { const l = state.log[state.log.length - 1]; return { hash: location.hash, place: l.place, phobia: l.phobia, stayed: /That didn't happen\. (You stayed|You took a break once, and stayed) to the end\./.test((document.querySelector(".reality-card") || {}).innerText || "") }; });
    check(`${place}: the results page, and the place is saved with the trial`, /\/done\//.test(end.hash) && end.place === place && end.phobia === realm && end.stayed, JSON.stringify(end));
  }
  check(`everyday ${list.map((l) => l[0]).join(" + ")}: no page errors`, page.errors.length === 0, page.errors.slice(0, 5).join(" | "));
  await ctx.close();
}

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
  const graphOf = (entry) => {
    const seen = new Set(), stack = [entry];
    while (stack.length) {
      const f = stack.pop();
      if (seen.has(f)) continue;
      seen.add(f);
      if (!isFile(f)) continue;
      for (const m of read(f).matchAll(/^import\s(?:[^;]*?\sfrom\s*)?["']([^"']+)["']/gm)) {
        const dep = resolve(m[1], f);
        if (dep) stack.push(dep);
      }
    }
    return seen;
  };
  const want = graphOf("src/3d/main.js");
  const have = new Set([...html.matchAll(/<link rel="modulepreload" href="([^"]+)"/g)].map((m) => path.posix.normalize(m[1])));
  const unlisted = [...want].filter((f) => !have.has(f)), stale = [...have].filter((f) => !want.has(f));
  check("index.html: modulepreload matches main.js's static imports", !unlisted.length && !stale.length,
    [unlisted.length && "not preloaded: " + unlisted.join(", "), stale.length && "stale: " + stale.join(", ")].filter(Boolean).join(" · ") || `${want.size} files`);

  // The same for what is fetched on demand: the engine's and the realms' own
  // imports, which main.js asks for together with them.
  const names = (src, key) => [...((src.match(new RegExp(key + "[^\\[\\n]*?\\[([^\\]]*)\\]")) || [])[1] || "").matchAll(/["']([^"']+)["']/g)].map((m) => `src/3d/${m[1]}.js`);
  const engineGraph = graphOf("src/3d/engine.js"), late = [], extra = (graph, entry, ...known) => [...graph].filter((f) => f !== entry && !known.some((k) => k.has(f)));
  const compare = (who, real, listed) => { const a = real.filter((f) => !listed.includes(f)), b = listed.filter((f) => !real.includes(f)); if (a.length || b.length) late.push(`${who}: ${[a.length && "not listed " + a.join(", "), b.length && "stale " + b.join(", ")].filter(Boolean).join(" · ")}`); };
  compare("engine", extra(engineGraph, "src/3d/engine.js", want), names(read("src/3d/main.js"), "ENGINE_PARTS\\s*="));
  const parts = (read("src/3d/realms/index.js").match(/PARTS\s*=\s*\{([\s\S]*?)\}/) || [])[1] || "";
  const realms = [...parts.matchAll(/(\w+)\s*:/g)].map((m) => m[1]);
  for (const r of realms) compare(r, extra(graphOf(`src/3d/realms/${r}.js`), `src/3d/realms/${r}.js`, want, engineGraph), names(parts, r + "\\s*:"));
  check("main.js: what the engine and each realm import is fetched with them", realms.length >= 9 && !late.length, late.join(" | ") || `${realms.length} realms`);
  // The low tier never uses the finishing passes, so nothing a phone must wait for may pull them in.
  const passes = [...want, ...engineGraph].filter((f) => /postprocessing|postfx|post-passes/.test(f));
  check("engine.js: the finishing passes are fetched on their own", !passes.length, passes.join(", "));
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
    const flows = [opening, firstRunAndTrial, browserKeys, hardestTrial, creatures, places, newPlaces, phone, phoneTouch, fearScale, stickAndHeadset, walkWith, walkLeyla, valleyWalk, spiderKitchen, story, rounds, safety, safetyTrials, heads, everyday, everydayRooms1, everydayRooms2, everydayRooms3, everydayTrials, everydayAnimals];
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
