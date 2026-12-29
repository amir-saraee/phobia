#!/usr/bin/env node
// The Android app for Cafe Bazaar: the whole published game (scripts/build.cjs)
// inside one APK, so it needs no server and no connection. See docs/BAZAAR.md.
//
//   npm run android              a test build: its own package id (….test) and
//                                a throwaway key, so it installs beside the
//                                real one and can't be mistaken for it
//   npm run android -- --release the one for the store, signed with your key:
//                                ANDROID_KEYSTORE (default
//                                ~/keys/lanternwalk.keystore), alias `android`
//                                or ANDROID_KEY_ALIAS. apksigner asks for the
//                                password itself; it is never read here.
//
// Uses only the Android SDK's own tools and a JDK 17: no Gradle, no downloads.
// JAVA_HOME and ANDROID_HOME win over the places below.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const ROOT = path.join(__dirname, ".."), A = path.join(ROOT, "android"), B = path.join(A, "build"), OUT = path.join(A, "out");
const RELEASE = process.argv.includes("--release");
const die = (m) => { console.error("android: " + m); process.exit(1); };
const run = (cmd, args, opt = {}) => execFileSync(cmd, args, { stdio: "inherit", ...opt });

// ---------- Tools ----------
const app = JSON.parse(fs.readFileSync(path.join(A, "app.json"), "utf8"));
const jdks = path.join(os.homedir(), ".bubblewrap/jdk");
const java = process.env.JAVA_HOME || (fs.existsSync(jdks) && fs.readdirSync(jdks).filter((d) => /^jdk/.test(d)).map((d) => path.join(jdks, d, "Contents/Home"))[0]);
if (!java || !fs.existsSync(path.join(java, "bin/javac"))) die("no JDK found; set JAVA_HOME to a JDK 17");
const sdk = process.env.ANDROID_HOME || path.join(os.homedir(), "Library/Android/sdk");
const jar = path.join(sdk, `platforms/android-${app.targetSdk}/android.jar`);
if (!fs.existsSync(jar)) die("no " + jar);
const num = (v) => v.split(".").reduce((a, n) => a * 1000 + (+n || 0), 0);
const tools = path.join(sdk, "build-tools", fs.readdirSync(path.join(sdk, "build-tools")).sort((a, b) => num(a) - num(b)).pop());
const T = (n) => path.join(tools, n), J = (n) => path.join(java, "bin", n);
const env = { ...process.env, JAVA_HOME: java, PATH: path.join(java, "bin") + path.delimiter + process.env.PATH };

const version = (/APP_VERSION = "([^"]+)"/.exec(fs.readFileSync(path.join(ROOT, "src/app/boot-guards.js"), "utf8")) || die("APP_VERSION not found"))[1];
const id = app.id + (RELEASE ? "" : ".test");
let store = process.env.ANDROID_KEYSTORE || path.join(os.homedir(), "keys/lanternwalk.keystore");
if (RELEASE && !fs.existsSync(store)) die(`no signing key at ${store}. Make it once, as docs/BAZAAR.md says, and back it up.`);

// ---------- The game ----------
fs.rmSync(B, { recursive: true, force: true });
for (const d of ["assets", "res", "gen", "classes", "dex"]) fs.mkdirSync(path.join(B, d), { recursive: true });
fs.mkdirSync(OUT, { recursive: true });
const web = path.join(B, "assets/web");
run(process.execPath, [path.join(__dirname, "build.cjs"), web]);
// Only a website needs these.
for (const f of fs.readdirSync(web)) if (/^(landing|sw\.js|robots\.txt|manifest(\.fa)?\.json|og-.*)$/.test(f)) fs.rmSync(path.join(web, f), { recursive: true });
fs.copyFileSync(path.join(A, "web/shell.js"), path.join(web, "shell.js"));
const edit = (f, changes) => {
  let s = fs.readFileSync(path.join(web, f), "utf8");
  for (const [from, to] of changes) { if (!from.test(s)) die(`${f}: ${from} not found`); s = s.replace(from, to); }
  fs.writeFileSync(path.join(web, f), s);
};
edit("index.html", [
  [/<meta charset="utf-8" \/>/, '$&\n<script src="shell.js"></script>'],
  [/<link rel="manifest"[^>]*>\n/, ""],
  [/<link rel="canonical"[^>]*>\n/, ""],
  [/<meta (?:property="og:|name="twitter:)[^>]*>\n/g, ""],
  [/<script type="application\/ld\+json">[\s\S]*?<\/script>\n/, ""],
]);
edit("privacy.html", [[/ · <a href="landing\/[^"]*">[^<]*<\/a>/g, ""]]);

// ---------- The app ----------
const icon = path.join(ROOT, "assets/icons");
fs.cpSync(path.join(A, "res"), path.join(B, "res"), { recursive: true });
for (const d of ["mipmap-xxxhdpi", "drawable-nodpi", "mipmap-anydpi-v26"]) fs.mkdirSync(path.join(B, "res", d), { recursive: true });
fs.copyFileSync(path.join(icon, "icon-192.png"), path.join(B, "res/mipmap-xxxhdpi/icon.png"));
fs.copyFileSync(path.join(icon, "icon-maskable-512.png"), path.join(B, "res/drawable-nodpi/icon_front.png"));
fs.writeFileSync(path.join(B, "res/mipmap-anydpi-v26/icon.xml"), `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/night"/><foreground android:drawable="@drawable/icon_front"/></adaptive-icon>
`);
fs.writeFileSync(path.join(B, "AndroidManifest.xml"), fs.readFileSync(path.join(A, "AndroidManifest.xml"), "utf8").replace(/\$\{applicationId\}/g, id));

run(T("aapt2"), ["compile", "--dir", path.join(B, "res"), "-o", path.join(B, "res.zip")]);
run(T("aapt2"), ["link", "-o", path.join(B, "raw.apk"), "-I", jar, "--manifest", path.join(B, "AndroidManifest.xml"),
  "--rename-manifest-package", id, "--min-sdk-version", String(app.minSdk), "--target-sdk-version", String(app.targetSdk),
  "--version-code", String(app.versionCode), "--version-name", version, "--java", path.join(B, "gen"),
  ...(RELEASE ? [] : ["--debug-mode"]), "-A", path.join(B, "assets"), path.join(B, "res.zip")]);
const javas = (d) => fs.readdirSync(d, { recursive: true }).filter((f) => f.endsWith(".java")).map((f) => path.join(d, f));
run(J("javac"), ["-nowarn", "-Xlint:-options", "-encoding", "UTF-8", "-source", "8", "-target", "8", "-bootclasspath", jar + path.delimiter + T("core-lambda-stubs.jar"), "-d", path.join(B, "classes"), ...javas(path.join(A, "src")), ...javas(path.join(B, "gen"))]);
const classes = fs.readdirSync(path.join(B, "classes"), { recursive: true }).filter((f) => f.endsWith(".class")).map((f) => path.join(B, "classes", f));
run(T("d8"), ["--release", "--lib", jar, "--min-api", String(app.minSdk), "--output", path.join(B, "dex"), ...classes], { env });
run("zip", ["-q", "-j", path.join(B, "raw.apk"), path.join(B, "dex/classes.dex")]);
run(T("zipalign"), ["-f", "-P", "16", "4", path.join(B, "raw.apk"), path.join(B, "aligned.apk")]);

const apk = path.join(OUT, RELEASE ? `lanternwalk-${version}-${app.versionCode}.apk` : "lanternwalk-test.apk");
let key = ["--ks", store, "--ks-key-alias", process.env.ANDROID_KEY_ALIAS || "android"];
if (!RELEASE) {
  // Good for nothing but trying the app on your own phone.
  store = path.join(A, "test.keystore");
  if (!fs.existsSync(store)) run(J("keytool"), ["-genkeypair", "-keystore", store, "-storepass", "android", "-keypass", "android", "-alias", "test", "-keyalg", "RSA", "-keysize", "2048", "-validity", "10000", "-dname", "CN=Lanternwalk test"], { stdio: "ignore" });
  key = ["--ks", store, "--ks-key-alias", "test", "--ks-pass", "pass:android"];
}
run(T("apksigner"), ["sign", ...key, "--out", apk, path.join(B, "aligned.apk")], { env });
run(T("apksigner"), ["verify", "--min-sdk-version", String(app.minSdk), apk], { env });
fs.rmSync(apk + ".idsig", { force: true });
fs.rmSync(B, { recursive: true, force: true });
console.log(`${id} ${version} (${app.versionCode}) → ${path.relative(process.cwd(), apk)}, ${(fs.statSync(apk).size / 1048576).toFixed(1)} MB`);
