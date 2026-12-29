#!/usr/bin/env node
// The share cards (og:image / twitter:image), 1200×630, one per language:
//   og-lanternwalk.jpg      English, for the game and /landing/
//   og-lanternwalk-fa.jpg   Persian, for /landing/fa/
// JPEG because the picture has film grain: the same card is 900 KB as a PNG.
// The picture is a real scene from the game: docs/store/card-photo.jpg, taken by
//   node scripts/render-store.cjs scene <dir> yard-dog
// The lantern glyph is lifted out of the app's own source (brandLamp in
// src/app/router.js).
//
// Usage:  node scripts/render-og.cjs [outDir]     (default: the project folder)
//         PHOTO=/path/to/picture.jpg tries another 16:9 picture.
// Needs Google Chrome (override with CHROME=/path/to/chrome) and
// `npm install` in scripts/ (puppeteer-core).
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const puppeteer = require("puppeteer-core");

const ROOT = path.join(__dirname, "..");
const OUT = path.resolve(process.argv[2] || ROOT);
const PHOTO = path.resolve(process.env.PHOTO || path.join(ROOT, "docs/store/card-photo.jpg"));
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const W = 1200, H = 630;


function lift(file, start) {
  const src = fs.readFileSync(path.join(ROOT, file), "utf8");
  const a = src.indexOf(start), b = a < 0 ? -1 : src.indexOf("\n}\n", a);
  if (b < 0) throw new Error(`render-og: "${start}" not found in ${file} — did it move?`);
  return src.slice(a, b + 2);
}
const { brandLamp } = vm.runInNewContext(`${lift("src/app/router.js", "function brandLamp()")} ({ brandLamp })`);
const data = (f, type) => `data:${type};base64,${fs.readFileSync(f).toString("base64")}`;

const CARDS = {
  "og-lanternwalk.jpg": { lang: "en", dir: "ltr", name: "The Tenth Lantern",
    line: "The places are frightening.<br>You decide how close you get.",
    foot: "A free 3D game about nine fears. Plays in your browser." },
  "og-lanternwalk-fa.jpg": { lang: "fa", dir: "rtl", name: "فانوس دهم",
    line: "این‌جاها ترسناک‌اند.<br>چقدر نزدیک شوی، با خودت.",
    foot: "بازیِ سه‌بعدیِ رایگان دربارهٔ نُه ترس، در مرورگر" },
};
const SERIF = `"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`;
const SANS = `system-ui, -apple-system, "Segoe UI", Inter, sans-serif`;
// The subject stands on the right of the picture. Persian reads from the
// right, so there the picture is mirrored and the words keep their side.
const html = (c) => {
  const fa = c.lang === "fa", from = fa ? "to left" : "to right";
  return `<!doctype html><html lang="${c.lang}"><head><meta charset="utf-8"><style>
  @font-face { font-family: Vazirmatn; font-weight: 100 900; src: url("${data(path.join(ROOT, "assets/fonts/vazirmatn-arabic-wght-normal.woff2"), "font/woff2")}") format("woff2"); }
  * { box-sizing: border-box; margin: 0; }
  body { width: ${W}px; height: ${H}px; overflow: hidden; background: #050816; position: relative; }
  .photo { position: absolute; inset: 0; background: url("${data(PHOTO, "image/jpeg")}") 100% 60% / cover; filter: brightness(1.55) saturate(1.1); ${fa ? "transform: scaleX(-1);" : ""} }
  .scrim { position: absolute; inset: 0; background:
    linear-gradient(${from}, rgba(5,8,22,.94) 0%, rgba(5,8,22,.86) 40%, rgba(5,8,22,0) 68%),
    linear-gradient(to top, rgba(5,8,22,.6) 0%, rgba(5,8,22,0) 26%); }
  .copy { position: absolute; inset-inline-start: 64px; top: 0; bottom: 0; width: 720px; display: flex; flex-direction: column; justify-content: center; }
  .mark { display: flex; align-items: center; gap: 14px; color: #fbf1dc; font: ${fa ? `800 86px/1.3 Vazirmatn` : `700 88px/1 ${SERIF}`}; letter-spacing: ${fa ? "0" : "-.01em"}; }
  .lw-lamp { width: 58px; height: 77px; flex: 0 0 auto; color: #ffc56b; }
  .line { margin-top: 30px; color: #fff; font: ${fa ? `700 47px/1.5 Vazirmatn` : `650 46px/1.2 ${SANS}`}; }
  .foot { margin-top: 26px; color: #ffd79a; font: ${fa ? `500 29px/1.5 Vazirmatn` : `500 27px/1.3 ${SANS}`}; }
</style></head><body><div class="photo"></div><div class="scrim"></div><div class="copy" dir="${c.dir}">
  <div class="mark">${brandLamp()}<span>${c.name}</span></div>
  <p class="line">${c.line}</p><p class="foot">${c.foot}</p>
</div></body></html>`;
};

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new" });
  try {
    for (const [file, c] of Object.entries(CARDS)) {
      const page = await browser.newPage(), out = path.join(OUT, file);
      await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
      await page.setContent(html(c), { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: out, type: "jpeg", quality: 86 });
      await page.close();
      console.log(`render-og: ${file}, ${W}×${H}, ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
    }
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
