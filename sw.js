// The Tenth Lantern — service worker ("lanternwalk", the game's first name, stays in the cache names)
//
// Strategy:
//   - The page and the code (HTML / JS / CSS): NETWORK-FIRST. Try the server,
//     refresh the cache copy, fall back to the cache when offline or when the
//     line takes the question and never answers — so an update always shows on
//     reload, and a bad connection never leaves a blank page.
//   - /assets/ (models, textures, sky, sounds): CACHE-FIRST with a background
//     refresh — they're large and rarely change, and a phone shouldn't make a
//     round trip for each before a trial.
//   - Cross-origin (CDN) requests: network-first with cache fallback.

const VERSION = "lanternwalk-v52";
// Installed on the first visit, in the background — so it holds only what the
// nine open realms need to boot and play offline: their code, plus the models
// and textures of the creature realms (dogs, spiders, snakes; the place realms
// are procedural). Everything else (other creature models, anim clips, voice,
// the three.js addons) is cached at runtime the first time it is fetched.
// Keep this list lean: every byte here is paid by every first-time visitor,
// on phone data too.
const SHELL = [
  "./",                 // the page (manifest.json's start_url; manifest.fa.json's ?source=twa start falls back to it offline)
  "./manifest.json",
  "./manifest.fa.json",
  "./privacy.html",     // the privacy policy reads offline too (linked from the game)
  "./icon.svg",
  "./src/character.js",
  "./src/phobia-info.js",
  "./src/i18n.js",
  "./src/story.js",
  // The game's code: the stylesheet, the app shell (classic scripts, in load
  // order) and the 3D modules — the engine and the nine open realms. Legacy
  // realms (?all=1) are cached the first time they are played.
  "./src/styles.css",
  "./src/app/boot-guards.js",
  "./src/app/acoustics.js",
  "./src/app/audio.js",
  "./src/app/fear-voice.js",
  "./src/app/scene-art.js",
  "./src/app/realm-data.js",
  "./src/app/progress.js",
  "./src/app/places.js",
  "./src/app/real-steps.js",
  "./src/app/safety.js",
  "./src/app/router.js",
  "./src/app/handlers.js",
  "./src/app/hud.js",
  "./src/app/views-journey.js",
  "./src/app/opening.js",
  "./src/app/views-trial.js",
  "./src/app/experiments.js",
  "./src/app/exposure.js",
  "./src/app/valley.js",
  "./src/app/walk.js",
  "./src/app/walk-nima.js",
  "./src/app/walk-leyla.js",
  "./src/app/spider-notes.js",
  "./src/app/data-tools.js",
  "./src/app/boot.js",
  "./src/3d/main.js",
  "./src/3d/assets.js",
  "./src/3d/avatar.js",
  "./src/3d/body.js",
  "./src/3d/coach.js",
  "./src/3d/controls.js",
  "./src/3d/creature-kit.js",
  "./src/3d/dog-controller.js",
  "./src/3d/dog-model.js",
  "./src/3d/dog-rig.js",
  "./src/3d/engine.js",
  "./src/3d/hands.js",
  "./src/3d/human-base.js",
  "./src/3d/human-body.js",
  "./src/3d/human-face.js",
  "./src/3d/human-hair.js",
  "./src/3d/human-head.js",
  "./src/3d/human-rig.js",
  "./src/3d/grip.js",
  "./src/3d/lantern.js",
  "./src/3d/valley-land.js",
  "./src/3d/cabin.js",
  "./src/3d/cellar.js",
  "./src/3d/clinic.js",
  "./src/3d/yard.js",
  "./src/3d/city.js",
  "./src/3d/lake.js",
  "./src/3d/places.js",
  "./src/3d/room-kit.js",
  "./src/3d/kitchen.js",
  "./src/3d/kitchen-life.js",
  "./src/3d/park.js",
  "./src/3d/dayclinic.js",
  "./src/3d/pool.js",
  "./src/3d/live.js",
  "./src/3d/physics.js",
  "./src/3d/postfx.js",
  "./src/3d/post-passes.js",
  "./src/3d/renderer.js",
  "./src/3d/scene-context.js",
  "./src/3d/shell-scenes.js",
  "./src/3d/textures.js",
  "./src/3d/therapist.js",
  "./src/3d/vr.js",
  "./src/3d/vr-board.js",
  "./src/3d/realms/dark.js",
  "./src/3d/realms/dogs.js",
  "./src/3d/realms/enclosed.js",
  "./src/3d/realms/flying.js",
  "./src/3d/realms/heights.js",
  "./src/3d/realms/index.js",
  "./src/3d/realms/needles.js",
  "./src/3d/realms/snakes.js",
  "./src/3d/realms/spiders.js",
  "./src/3d/realms/valley.js",
  "./src/3d/realms/walk.js",
  "./src/3d/realms/kitchenwalk.js",
  "./src/3d/companion.js",
  "./src/3d/realms/water.js",
  // The realms' pictures on Home, small size: Home is the first thing an
  // offline start shows.
  "./assets/art/dogs-s.webp", "./assets/art/spiders-s.webp", "./assets/art/snakes-s.webp",
  "./assets/art/heights-s.webp", "./assets/art/dark-s.webp", "./assets/art/enclosed-s.webp",
  "./assets/art/needles-s.webp", "./assets/art/flying-s.webp", "./assets/art/water-s.webp",
  // The story's faces (3–4 KB each; an offline page shouldn't show broken pictures).
  "./assets/art/cast/mira.webp", "./assets/art/cast/aram.webp", "./assets/art/cast/leyla.webp",
  "./assets/art/cast/bahman.webp", "./assets/art/cast/sahar.webp", "./assets/art/cast/nima.webp",
  "./assets/art/cast/shirin.webp", "./assets/art/cast/davud.webp", "./assets/art/cast/mahin.webp",
  // Self-hosted three.js (0.160.0). The addons it pulls are runtime-cached.
  "./assets/vendor/three/three.module.min.js",
  // Manifests only: the dog vocal bank and ambient beds list what to fetch.
  "./assets/audio/ambient/manifest.json",
  "./assets/audio/dog/manifest.json",
  "./assets/audio/env/manifest.json",
  // Models, coats, the HDR sky and recordings are NOT precached any more —
  // they were ~9 MB downloaded behind the title screen on every first visit,
  // most of it for realms the visitor never opens. Each is cached the first
  // time its realm loads it (see ASSET below) and plays offline from then on.
];

// Every model by its contents, as src/3d/assets.js asks for it. Filled in by
// scripts/build.cjs.
const MODELS = {};

// What the player already has (pictures, coats, recordings, unchanged models)
// comes along to the new version. It used to be thrown away with the old one,
// so every update cost a phone the lot again, and a trial that had worked on a
// plane yesterday didn't today. Never the code: that must all be of one age.
async function carryOver(cache) {
  for (const key of await caches.keys()) {
    if (key === VERSION || !/^lanternwalk-/.test(key)) continue;
    const old = await caches.open(key);
    for (const req of await old.keys()) {
      const url = new URL(req.url), at = url.pathname.indexOf("/assets/");
      if (url.origin !== self.location.origin || at < 0 || /\.m?js$/.test(url.pathname)) continue;
      if (/\.glb$/.test(url.pathname) && url.search !== "?v=" + MODELS[url.pathname.slice(at + 1)]) continue;
      if (await cache.match(req)) continue;
      const res = await old.match(req);
      if (res) await cache.put(req, res);
    }
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(SHELL).then(() => carryOver(cache).catch(() => { /* no room: fetched when needed */ })))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// ---------- The page and the code ----------
// A page that had to come from the cache takes its scripts from there too:
// half from a line that comes and goes would be two versions in one page.
const PAGE_WAIT = 4000, FILE_WAIT = 8000;
const stored = new Set();
function newestOrKept(event) {
  const req = event.request, page = req.mode === "navigate";
  // Offline page loads by any path (/, /index.html, an old installed
  // start_url) fall back to the one cached copy of the page.
  const kept = () => caches.match(req).then((hit) => hit || (page ? caches.match("./") : undefined));
  const net = fetch(req).then((res) => {
    if (res && res.status === 200 && res.type !== "opaque") {
      const copy = res.clone();
      caches.open(VERSION).then((cache) => cache.put(req, copy)).catch(() => {});
    }
    return res;
  });
  event.waitUntil(net.catch(() => {}));
  if (!page && stored.has(event.clientId)) return kept().then((hit) => hit || net);
  return new Promise((resolve, reject) => {
    const useKept = (orElse) => kept().then((hit) => {
      if (!hit) return orElse();
      if (page && event.resultingClientId) { if (stored.size > 20) stored.clear(); stored.add(event.resultingClientId); }
      resolve(hit);
    }).catch(orElse);
    // (Nothing kept: go on waiting, there is nothing better to show.)
    const timer = setTimeout(() => useKept(() => {}), page ? PAGE_WAIT : FILE_WAIT);
    net.then((res) => {
      clearTimeout(timer);
      if (page && res.status >= 500) useKept(() => resolve(res)); else resolve(res);
    }, (err) => { clearTimeout(timer); useKept(() => reject(err)); });
  });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  const isSameOrigin = url.origin === self.location.origin;
  const isCDN = /unpkg\.com|cdn\.jsdelivr\.net|threejs\.org/.test(url.hostname);

  // Bypass everything else (chrome-extension://, blob://, etc.)
  if (!isSameOrigin && !isCDN) return;

  // The feedback box's server: always live, never kept.
  if (isSameOrigin && /\/api\//.test(url.pathname)) return;

  // Models, textures, sky and sounds under /assets/: answer from the cache at
  // once and refresh the copy in the background. Network-first re-checked
  // ~80 of them on every visit — 80 round trips on a phone before a trial.
  if (isSameOrigin && /\/assets\//.test(url.pathname)) {
    event.respondWith(caches.open(VERSION).then((cache) => cache.match(req).then((hit) => {
      if (hit && /^\?v=/.test(url.search)) return hit;   // (named by its contents: it can't be out of date)
      const net = fetch(req).then((res) => {
        if (res && res.status === 200 && res.type !== "opaque") cache.put(req, res.clone()).catch(() => {});
        return res;
      });
      if (hit) { event.waitUntil(net.catch(() => {})); return hit; }
      return net;
    })));
    return;
  }

  event.respondWith(newestOrKept(event));
});

// The daily nudge (Settings → Reminders) is posted through this worker —
// Android allows no other way. A tap on it brings the game to the front, or
// opens it — in the language the nudge was written in: the Android app's
// Persian default is never saved, so a bare "./" opened it in English on an
// English-language phone. ?source=twa still yields to a saved English choice.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.lang === "fa" ? "./?source=twa" : "./";
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if ("focus" in c) return c.focus();
    return self.clients.openWindow ? self.clients.openWindow(url) : undefined;
  }));
});
