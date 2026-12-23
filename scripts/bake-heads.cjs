#!/usr/bin/env node
// Casts the sculpted head's rays ahead of time (src/3d/human-head.js,
// "the sculpt, measured ahead of time") and writes them to
// assets/models/heads/<woman|man|other>-<lo|hi>.bin. Run it again after any
// change to makeHeadSurface, _sdfAO, the lips or a shell's grid size; a stale
// file is refused by the game (it casts the rays itself, slowly) and by the
// smoke test.
//
// Usage: node scripts/bake-heads.cjs          (needs Chrome, like smoke.cjs)
"use strict";
const fs = require("fs"), http = require("http"), path = require("path");
const puppeteer = require("puppeteer-core");
const ROOT = path.join(__dirname, ".."), OUT = path.join(ROOT, "assets", "models", "heads");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm" };
const server = http.createServer((req, res) => {
  const file = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split("?")[0]).replace(/\/$/, "/index.html")));
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => { res.writeHead(err ? 404 : 200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" }); res.end(buf); });
});
(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--mute-audio"] });
  try {
    const page = await browser.newPage();
    page.on("pageerror", (e) => { console.error(String(e)); process.exitCode = 1; });
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "load" });
    fs.mkdirSync(OUT, { recursive: true });
    for (const body of ["woman", "man", "other"]) for (const lo of [true, false]) {
      const b64 = await page.evaluate(async (body, lo) => {
        const H = await import("./src/3d/human-head.js");
        const base = { skinColor: 0xe8b794, hairColor: 0x4a2c18, shirtColor: 0x2c9d96, eyeColor: 0x3a2410, bodyType: body, lowDetail: lo, glasses: "none", topStyle: "tee" };
        H.recordHeadBake(true);
        // Every shell a figure can wear: hair, the afro, a beard, each hat.
        for (const o of [
          { hairStyle: "long" }, { hairStyle: "afro" }, { hairStyle: "short", facialHair: "beard" }, { hairStyle: "short", facialHair: "mustache" }, { hairStyle: "short", facialHair: "stubble" },
          { hairStyle: "short", headwear: "beanie" }, { hairStyle: "short", headwear: "cap" }, { hairStyle: "short", headwear: "scarf" },
        ]) H.buildHead(Object.assign({ facialHair: "none", headwear: "none" }, base, o));
        const grids = H.recordHeadBake(false), shape = H.headShapeOf(body);
        const hp = H.makeHeadSurface(shape), probe = [];
        for (const [th, ph] of [[0, 1.2], [0.3, 1.62], [0.5, 1.9], [1.57, 1.5], [3.1, 1.3], [0.05, 2.15], [5.9, 1.45]]) probe.push([th, ph, hp(th, ph).length()]);
        const chunks = [], meta = { v: 1, ear: H.earSurfaces.get(shape), probe, grids: [] };
        const pack = (u16) => {
          const n = u16.length, out = new Uint8Array(n * 2); let was = 0;
          for (let i = 0; i < n; i++) { const d = (u16[i] - was) & 65535; was = u16[i]; out[i] = d & 255; out[n + i] = d >> 8; }
          chunks.push(out);
        };
        for (const [key, g] of grids) {
          const n = g.r.length, r = new Uint16Array(n);
          for (let i = 0; i < n; i++) {
            const q = Math.round((g.r[i] - 0.02) / 0.18 * 65535);
            if (q < 0 || q > 65535) throw new Error("radius out of range: " + g.r[i]);
            r[i] = q;
          }
          meta.grids.push({ key: key.split("|")[1], n, ao: !!g.ao }); pack(r);
          if (g.ao) pack(Uint16Array.from(g.ao, (a) => Math.round(Math.max(0, Math.min(1, a)) * 65535)));
        }
        let head = new TextEncoder().encode(JSON.stringify(meta));
        const total = 4 + head.length + chunks.reduce((a, c) => a + c.length, 0), all = new Uint8Array(total);
        new DataView(all.buffer).setUint32(0, head.length, true); all.set(head, 4);
        let at = 4 + head.length; for (const c of chunks) { all.set(c, at); at += c.length; }
        let s = ""; for (let i = 0; i < total; i += 8192) s += String.fromCharCode(...all.subarray(i, i + 8192));
        return { b: btoa(s), keys: meta.grids.map((g) => g.key).join(" ") };
      }, body, lo);
      const buf = Buffer.from(b64.b, "base64"), name = `${body}-${lo ? "lo" : "hi"}.bin`;
      fs.writeFileSync(path.join(OUT, name), buf);
      console.log(name, buf.length, "bytes,", require("zlib").gzipSync(buf).length, "gzipped —", b64.keys);
    }
  } finally { await browser.close(); server.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
