#!/usr/bin/env node
// The app icons, drawn from icon.svg. Run it again whenever that changes.
//   node scripts/render-icons.cjs     (needs Chrome and `npm install` in scripts/)
"use strict";
const fs = require("fs"), path = require("path"), puppeteer = require("puppeteer-core");
const ROOT = path.join(__dirname, ".."), svg = fs.readFileSync(path.join(ROOT, "icon.svg"), "utf8");
const square = svg.replace(' rx="116"', "");   // the phone cuts its own corners
const ICONS = [["assets/icons/icon-180.png", 180, square], ["assets/icons/icon-192.png", 192, svg], ["assets/icons/icon-512.png", 512, svg],
  ["assets/icons/icon-maskable-512.png", 512, square], ["docs/store/bazaar-icon-512.png", 512, square]];
(async () => {
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: "new" });
  try {
    const page = await browser.newPage();
    for (const [file, n, art] of ICONS) {
      await page.setViewport({ width: n, height: n });
      await page.setContent(`<style>*{margin:0}svg{display:block;width:${n}px;height:${n}px}</style>${art}`);
      await page.screenshot({ path: path.join(ROOT, file), omitBackground: art === svg });
      console.log(file);
    }
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
