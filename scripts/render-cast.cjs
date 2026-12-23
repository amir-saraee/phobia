#!/usr/bin/env node
// The story's cast, head and shoulders (assets/art/cast/<who>.webp, 192×192,
// see-through background), drawn by the game's own figure builder
// (ShellScenes.portrait). They never change, so they are pictures: building a
// whole figure per face cost a slow phone a second or two each, on the very
// card a first trial loads behind. Run it again after changing a cast
// member's look (src/story.js, CAST) or the figure's head.
//
// Usage: node scripts/render-cast.cjs [who …]     (needs Chrome and cwebp)
"use strict";
const fs = require("fs"), http = require("http"), os = require("os"), path = require("path");
const { execFileSync } = require("child_process");
const puppeteer = require("puppeteer-core");
const ROOT = path.join(__dirname, ".."), OUT = path.join(ROOT, "assets", "art", "cast");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  const file = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split("?")[0]).replace(/\/$/, "/index.html")));
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => { res.writeHead(err ? 404 : 200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" }); res.end(buf); });
});
(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist", "--mute-audio"] });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cast-"));
  try {
    const page = await browser.newPage();
    await page.evaluateOnNewDocument(() => localStorage.setItem("fobia.quality", "high"));
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "load" });
    await page.waitForFunction(() => window.ShellScenes && window.ShellScenes.ready && window.Story, { timeout: 20000 });
    fs.mkdirSync(OUT, { recursive: true });
    const only = process.argv.slice(2);
    const who = await page.evaluate(() => Object.keys(window.Story.CAST).filter((k) => window.Story.CAST[k].look));
    for (const w of who) {
      if (only.length && !only.includes(w)) continue;
      const url = await page.evaluate((w) => window.ShellScenes.portrait(window.charHexes(Object.assign(window.Character.defaultCharacter(), window.Story.CAST[w].look)), 384), w);
      if (!url) throw new Error("no portrait for " + w);
      const png = path.join(tmp, w + ".png");
      fs.writeFileSync(png, Buffer.from(url.split(",")[1], "base64"));
      execFileSync("cwebp", ["-quiet", "-q", "84", "-alpha_q", "90", "-resize", "192", "192", png, "-o", path.join(OUT, w + ".webp")]);
      console.log(w, fs.statSync(path.join(OUT, w + ".webp")).size, "bytes");
    }
  } finally { await browser.close(); server.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
})().catch((e) => { console.error(e); process.exit(1); });
