#!/usr/bin/env node
// The published copy: dist/ — what Vercel serves (vercel.json, `npm run build`).
//
// The game has no build step to work on it: open the repo with any static
// server and it runs. Publishing does five things to a copy of it:
//   1. only the files a player can need go in (no docs, reference pictures,
//      scripts or QA notes);
//   2. comments and spacing come out of the code, which is about half of it.
//      File for file, so every address, the service worker's list and the
//      import graph stay the same;
//   3. every model is asked for by its contents (?v=…), so new code never meets
//      an old model kept in the browser;
//   4. "three" is written out as an address. From source, index.html's import
//      map does that; Safari only reads those since 16.4, and without one no
//      room opened at all on an older iPhone;
//   5. the service worker's version gets a fingerprint of the files it holds,
//      so returning players get an update without anyone bumping a number.
//
// Usage:  node scripts/build.cjs [outDir]      (default: dist)
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const esbuild = require("esbuild");

const ROOT = path.join(__dirname, ".."), OUT = path.resolve(process.argv[2] || path.join(ROOT, "dist"));
const SHIP = ["index.html", "privacy.html", "sw.js", "manifest.json", "manifest.fa.json", "icon.svg", "robots.txt", "landing", "src", "assets"];
// (anim and voice: the recorded walk and the spoken guide, both retired. The
// page never asks for either.)
const SKIP = [/^assets\/(refs|anim|voice)(\/|$)/, /^assets\/models\/heads(\/|$)/, /(^|\/)\.[^/]+$/, /\.md$/];
const ship = (rel) => !SKIP.some((r) => r.test(rel));

const files = [];
function walk(rel) {
  if (!ship(rel)) return;
  const full = path.join(ROOT, rel);
  if (fs.statSync(full).isDirectory()) for (const f of fs.readdirSync(full).sort()) walk(rel + "/" + f);
  else files.push(rel);
}
SHIP.forEach(walk);
for (const f of fs.readdirSync(ROOT)) if (/^og-.*\.(png|jpe?g|webp)$/.test(f)) files.push(f);

if (OUT === ROOT || ROOT.startsWith(OUT + path.sep)) throw new Error("refusing to write over the repo: " + OUT);
fs.rmSync(OUT, { recursive: true, force: true });

const revs = {};
for (const rel of files) if (/\.glb$/.test(rel)) revs[rel] = crypto.createHash("sha256").update(fs.readFileSync(path.join(ROOT, rel))).digest("hex").slice(0, 8);
function withRevs(rel, code) {
  const name = { "sw.js": "MODELS", "src/3d/assets.js": "REV" }[rel];
  if (!name) return code;
  const out = code.replace(`const ${name} = {};`, () => `const ${name} = ${JSON.stringify(revs)};`);
  if (out === code) throw new Error(rel + ": " + name + " not found");
  return out;
}
const THREE_AT = "assets/vendor/three/";
function writtenOut(rel, code) {
  const up = path.posix.relative(path.posix.dirname(rel), THREE_AT) || ".";
  const to = (up.startsWith(".") ? up : "./" + up) + "/";
  return code.replace(/\b(from|import)(\s*\(?\s*)(["'])three(?:\/(addons\/[^"']+))?\3/g, (_, w, gap, q, addon) => `${w}${gap}${q}${to}${addon || "three.module.min.js"}${q}`);
}

(async () => {
  let before = 0, after = 0;
  const built = new Map();
  await Promise.all(files.map(async (rel) => {
    const src = fs.readFileSync(path.join(ROOT, rel));
    let out = src;
    const ext = path.extname(rel);
    // (*.min.js is as small as it gets.)
    if ((ext === ".js" || ext === ".css" || ext === ".mjs") && !/\.min\.js$/.test(rel)) {
      // The app shell is classic scripts sharing one global scope. With no
      // `format`, esbuild leaves a script's top-level names alone, and an ES
      // module's own names are free to shorten.
      const r = await esbuild.transform(withRevs(rel, src.toString("utf8")), { loader: ext === ".css" ? "css" : "js", minify: true, legalComments: "inline", charset: "utf8", sourcefile: rel });
      out = Buffer.from(/^(src\/3d|assets\/vendor\/three)\//.test(rel) ? writtenOut(rel, r.code) : r.code);
      before += src.length; after += out.length;
    }
    built.set(rel, out);
  }));

  const sw = built.get("sw.js").toString("utf8");
  const listed = [...sw.matchAll(/"\.\/([^"]*)"/g)].map((m) => m[1] || "index.html").filter((f) => built.has(f));
  const hash = crypto.createHash("sha256");
  for (const f of [...new Set(listed)].sort()) hash.update(f).update(built.get(f));
  const stamped = sw.replace(/"(lanternwalk-v\d+)"/, (_, v) => `"${v}-${hash.digest("hex").slice(0, 8)}"`);
  if (stamped === sw) throw new Error("sw.js: VERSION not found");
  built.set("sw.js", Buffer.from(stamped));

  for (const [rel, buf] of built) {
    const to = path.join(OUT, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, buf);
  }
  const mb = (n) => (n / 1048576).toFixed(2) + " MB";
  console.log(`${built.size} files, ${mb([...built.values()].reduce((a, b) => a + b.length, 0))} → ${path.relative(process.cwd(), OUT) || OUT}; code ${mb(before)} → ${mb(after)}`);
})().catch((e) => { console.error(e); process.exit(1); });
