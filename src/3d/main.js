// ---------- Three.js 3D scenes ----------
// Each phobia gets its own immersive scene. Mounts a WebGL canvas into a
// container, runs an animation loop, and cleans up on unmount.
//
// This entry module is what the menus need up front: the vignettes behind
// them (ShellScenes), the character creator's turntable (AvatarPreview) and
// the asset prefetch. The exposure engine (engine.js) and each realm's scene
// code are fetched on demand — see mount() below.
import { DOG_MODELS, CREATURE_MODELS } from "./assets.js";
import { sceneQuality, resolveQuality } from "./renderer.js";
import { loadHeadBake } from "./human-head.js";
import { REALMS } from "./realms/index.js";
import { loadRoom, roomReady } from "./places.js";
import "./avatar.js";        // window.AvatarPreview
import "./shell-scenes.js";  // window.ShellScenes

// ---------- The engine and realms, on demand ----------
// A failed load can't be retried in place: the browser keeps a module that
// failed to fetch as failed until the page reloads, which is what the 2D
// fallback's note tells the player to do.
let engine = null;           // engine.js, once loaded
let enginePromise = null;
function loadEngine() {
  return enginePromise || (enginePromise = import("./engine.js").then((m) => (engine = m)));
}
// Code a trial is waiting on. The model prefetch holds off until it lands: on
// a slow phone link the multi-MB GLTFs would otherwise starve it.
const codeInFlight = new Set();
// The ready-made head shapes a realm's people need (human-head.js): the
// player's own, and the woman's for the realms with someone else in them.
const HAS_COMPANY = { water: 1, flying: 1, needles: 1, enclosed: 1 };
// The everyday place the player has chosen for a realm, if any (src/app/places.js).
const placeOf = (phobiaKey) => { try { return (window.everydayPlace && window.everydayPlace(phobiaKey)) || null; } catch { return null; } };
const company = (phobiaKey) => !!HAS_COMPANY[phobiaKey] || placeOf(phobiaKey) === "park";   // (the dog's owner)
const _headsHere = new Set();
function loadHeads(phobiaKey) {
  let body = "woman";
  try { const c = window.Character && window.Character.loadCharacter(); if (c && c.bodyType) body = c.bodyType; } catch {}
  const lo = resolveQuality(false) === "low";
  const want = new Set([body]);
  if (company(phobiaKey)) want.add("woman");
  return Promise.all([...want].map((b) => loadHeadBake(b, lo).then(() => _headsHere.add(b + lo))));
}
function headsHere(phobiaKey) {
  let body = "woman";
  try { const c = window.Character && window.Character.loadCharacter(); if (c && c.bodyType) body = c.bodyType; } catch {}
  const lo = resolveQuality(false) === "low";
  return _headsHere.has(body + lo) && (!company(phobiaKey) || _headsHere.has("woman" + lo));
}
loadHeads(null);   // the traveler's own: every page with a figure on it draws from it
function preload(phobiaKey) {
  // Start the realm's module now rather than after the engine: the two
  // download side by side, and loadRealm() then finds the realm already
  // in the browser's module map.
  const p = Promise.all([loadEngine(), REALMS[phobiaKey](), loadHeads(phobiaKey), loadRoom(placeOf(phobiaKey))]).then(([m]) => m.loadRealm(phobiaKey));
  const settled = p.catch(() => {});
  codeInFlight.add(settled);
  settled.then(() => codeInFlight.delete(settled));
  return p;
}

// Every mount and unmount bumps this. A mount still waiting on its code checks
// it before landing, so a player who has already moved on never gets a scene
// mounted into a page they left.
let mountSeq = 0;

// Synchronous when the engine and the realm's code are already here — the
// usual case, since render() preloads a realm from its ladder and predict
// pages. A cold first entry (a deep link straight into a trial) keeps the
// realm's picture up, mounts when the code arrives, and returns a promise that
// rejects if it can't, so the caller falls back to the 2D scene just as it
// does for a synchronous throw.
function mount(phobiaKey, container, level, levelIdx, opts) {
  if (!REALMS[phobiaKey]) throw new Error("Unknown phobia: " + phobiaKey);
  const seq = ++mountSeq;
  if (engine && engine.realmReady(phobiaKey) && roomReady(opts && opts.place) && headsHere(phobiaKey)) return engine.mount(phobiaKey, container, level, levelIdx, opts);
  const loading = window.stageLoadingEl(container, phobiaKey);
  const stale = () => seq !== mountSeq || !container.isConnected;
  return preload(phobiaKey).then(() => {
    if (!stale()) engine.mount(phobiaKey, container, level, levelIdx, opts);   // (it takes the picture down)
    else loading.remove();
  }, (err) => {
    loading.remove();
    if (!stale()) throw err;
  });
}

function unmount() {
  mountSeq++;
  if (engine) engine.unmount();
}

// ---------- Asset prefetch ----------
// Fetches the exposure engine and the scene code of the realm the traveler is
// headed for, then warms the HTTP cache with the files that realm's next
// trial will load, so its scene mounts without waiting on the network. Code
// first: the models wait until no realm's code is still on its way. Only once
// the main thread is idle, and nothing at all on a data-saver or 2G
// connection: the scene loads what it needs when it opens.
//
// Warm the selected model in the HTTP cache. The scene parses it on mount.
function warm(url) {
  try {
    fetch(url, { priority: "low" }).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => {});
  } catch { /* not critical */ }
}
function prefetch(opts = {}) {
  try {
    const c = navigator.connection;
    if (c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ""))) return;
  } catch {}
  // No realm yet (a first visit: any of the nine tiles may be tapped): only
  // what every realm needs. The tap itself fetches the rest (boot.js).
  const realm = opts.realm || null;
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 300));
  idle(() => {
    const code = REALMS[realm] ? preload(realm) : Promise.all([loadEngine(), loadHeads(realm)]);
    const settled = code.catch(() => { /* silent — the trial that needs it shows the fallback */ });
    Promise.all([settled, ...codeInFlight]).then(() => {
      if (realm === "dogs") {
        // The breed the next trial shows: rungs 1–2 are the small dog, 3–5
        // the big one (same rule as the realm's setup).
        let breed = "shiba";
        try {
          const lv = (typeof PHOBIAS !== "undefined" && PHOBIAS.dogs && PHOBIAS.dogs.levels[opts.level | 0]) || null;
          if (lv) breed = lv.breed || ((lv.size || 0) <= 0.5 ? "shiba" : "husky");
        } catch {}
        warm(DOG_MODELS[breed] || DOG_MODELS.shiba);
      }
      if (realm === "spiders") warm(CREATURE_MODELS.spider);
      if (realm === "snakes") warm(CREATURE_MODELS.snake);
    });
  }, { timeout: 4000 });
}

// ---------- Expose to the classic script ----------
window.Scene3D = {
  ready: true, mount, unmount, prefetch,
  // Fetch a realm's scene code ahead of its trial; render() calls this on
  // every realm page. Custom realms have no 3D scene, so nothing to fetch.
  preload(phobiaKey) {
    if (REALMS[phobiaKey]) preload(phobiaKey).catch(() => { /* silent — the trial shows the fallback */ });
  },
  // The graphics tier, for the audio module (it keeps fewer beds on "low").
  quality() { try { return sceneQuality(); } catch { return "high"; } },
  // Which conditions a rung was practised in. Reads the LAST MOUNTED scene, not
  // the live one: the player rates a rung from the rate view, by which point the
  // scene has already been unmounted and `active` is null. Reading `active` here
  // meant every real session logged no conditions at all — it only ever worked
  // against seeded test data. Caller passes the phobia and rung so a stale
  // context can never be attributed to a different exposure.
  currentContext(phobiaKey, levelIdx) {
    const c = engine && engine.lastSceneCtx;
    if (!c) return null;
    if (phobiaKey != null && (c.phobia !== phobiaKey || c.level !== (levelIdx | 0))) return null;
    return { hour: c.hour, weather: c.weather, label: c.label, visit: c.visit, place: c.place };
  },
};
window.dispatchEvent(new Event("scene3d-ready"));
