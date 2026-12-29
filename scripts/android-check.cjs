#!/usr/bin/env node
// Plays what is inside a built APK, as the app would: the same address, the
// app's own files and nothing else (any other request is refused and counted),
// with a stand-in for the phone's half of android/web/shell.js.
// It can't stand in for a real phone: the Java side only runs there.
//
//   npm run android && npm run android:check [file.apk]
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const puppeteer = require("puppeteer-core");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const apk = path.resolve(process.argv[2] || path.join(__dirname, "../android/out/lanternwalk-test.apk"));
const HOST = "https://appassets.androidplatform.net", START = HOST + "/?source=twa";
const MIME = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", json: "application/json", wasm: "application/wasm", svg: "image/svg+xml", webp: "image/webp", png: "image/png", jpg: "image/jpeg", m4a: "audio/mp4", mp3: "audio/mpeg", woff2: "font/woff2", glb: "model/gltf-binary" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (what, ok, more = "") => { if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${more ? " — " + more : ""}`); };

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lanternwalk-apk-"));
  execFileSync("unzip", ["-q", apk, "assets/web/*", "-d", dir]);
  const web = path.join(dir, "assets/web");
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--enable-webgl", "--ignore-gpu-blocklist", "--mute-audio", "--autoplay-policy=no-user-gesture-required", ...(process.platform === "darwin" ? ["--use-angle=metal"] : [])] });
  const giveUp = setTimeout(async () => { console.error("FAIL took too long"); await browser.close(); process.exit(1); }, 240000);
  try {
    const page = await browser.newPage(), foreign = [], missing = [], errors = [];
    await page.setViewport({ width: 390, height: 780, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    await page.setRequestInterception(true);
    page.on("request", (r) => {
      const u = new URL(r.url());
      if (u.protocol === "blob:" || u.protocol === "data:") return r.continue();
      if (u.origin !== HOST) { foreign.push(r.url()); return r.abort(); }
      const at = decodeURIComponent(u.pathname) === "/" ? "/index.html" : decodeURIComponent(u.pathname);
      fs.readFile(path.join(web, at), (e, body) => {
        if (e) { missing.push(at); return r.respond({ status: 404, body: "" }); }
        r.respond({ status: 200, contentType: MIME[path.extname(at).slice(1)] || "application/octet-stream", body });
      });
    });
    await page.evaluateOnNewDocument(() => {
      if (location.protocol !== "https:") return;
      const calls = JSON.parse(sessionStorage.getItem("calls") || "[]"), note = (...a) => { calls.push(a); sessionStorage.setItem("calls", JSON.stringify(calls)); };
      window.__calls = calls;
      window.LanternShell = {
        save: (n, type, b) => note("save", n, type, b), share: (type, b, text) => note("share", type, b.length, text), print: () => note("print"),
        awake: (on) => note("awake", on), mayNotify: () => !!window.__may, remind: (on, title, body) => note("remind", on, title, body),
        askNotify: () => setTimeout(() => { window.__may = true; window.__shellMayNotify(true); }, 50),
      };
    });
    const calls = (name) => page.evaluate((n) => window.__calls.filter((c) => c[0] === n), name);

    await page.goto(START, { waitUntil: "load" });
    await sleep(1500);
    check("opens in Persian", await page.evaluate(() => document.documentElement.lang === "fa" && document.documentElement.dir === "rtl"));
    check("no reminder until it's asked for", (await calls("remind")).every((c) => c[1] === false));

    // Someone who has played before.
    await page.evaluate(() => {
      const c = { id: "c-app", name: "سارا", bodyType: "woman", skinTone: "fair", hairColor: "brown", hairStyle: "long", topColor: "teal", topStyle: "tee", eyeColor: "hazel", glasses: "none", facialHair: "none", headwear: "none", primaryPhobia: "dogs", additionalPhobias: [], createdAt: Date.now() };
      for (const [k, v] of [["fobia.characters.v2", JSON.stringify([c])], ["fobia.activeCharacter.v1", c.id], ["fobia.consent.v1", "1"], ["fobia.tutorialSeen", "1"]]) localStorage.setItem(k, v);
    });
    for (const [realm, rung] of [["dogs", 1], ["spiders", 0], ["water", 1]]) {
      await page.goto("about:blank");
      await page.goto(`${START}#/${realm}/exposure/${rung}`, { waitUntil: "load" });
      const up = await page.waitForFunction(() => { const s = document.getElementById("stage"); return s && s.dataset.sceneReady === "1"; }, { timeout: 45000 }).then(() => true, () => false);
      check(`${realm}: the place opens`, up);
    }
    check("the screen is kept on in a trial", (await calls("awake")).some((c) => c[1] === true));
    await page.goto("about:blank");
    await page.goto(START + "#/valley", { waitUntil: "load" });
    check("the valley opens", await page.waitForFunction(() => { const s = document.getElementById("vlyStage"); return s && s.querySelector("canvas") && !document.querySelector(".vly-hud").hidden; }, { timeout: 45000 }).then(() => true, () => false));

    await page.goto("about:blank");
    await page.goto(START, { waitUntil: "load" });
    await sleep(800);
    await page.evaluate(() => exportData());
    await sleep(400);
    const saved = (await calls("save")).pop();
    let backup = null; try { backup = JSON.parse(Buffer.from(saved[3], "base64").toString("utf8")); } catch {}
    check("a backup is handed to the phone, whole", !!(backup && backup.characters[0].name === "سارا"), saved && saved[1]);
    await page.evaluate(async () => { const f = new File([new Uint8Array(9)], "x.png", { type: "image/png" }); if (navigator.canShare({ files: [f] })) await navigator.share({ files: [f], text: "hi" }); window.print(); });
    check("sharing and printing go to the phone", (await calls("share")).length === 1 && (await calls("print")).length === 1);

    const opened = await page.evaluate(() => { openSettings(); return !!document.querySelector(".settings-drawer"); });
    await sleep(700);
    const pressed = opened && await page.evaluate(() => { const b = document.querySelector("#toggleReminders"); if (b) b.click(); return !!b; });
    await sleep(500);
    const on = (await calls("remind")).pop();
    check("the reminder switch sets the phone's alarm", !!(pressed && on && on[1] === true && /سارا/.test(on[3])), on && on[3]);
    await page.evaluate(() => { const b = document.querySelector("#toggleReminders"); if (b) b.click(); });
    await sleep(200);
    check("…and clears it", (await calls("remind")).pop()[1] === false);

    check("nothing asked of the internet", !foreign.length, foreign.slice(0, 3).join(", "));
    const gone = [...new Set(missing)].filter((m) => m !== "/api/feedback");
    check("no file missing from the app", !gone.length, gone.slice(0, 5).join(", "));
    check("no errors on the page", !errors.length, errors.slice(0, 3).join(" | "));
  } finally { clearTimeout(giveUp); await browser.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  console.log(failed ? `\n${failed} FAILED` : "\napp check ok");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
