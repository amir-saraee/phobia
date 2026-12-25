// ---------- Three.js 3D scenes ----------
// Each phobia gets its own immersive scene. Mounts a WebGL canvas into a
// container, runs an animation loop, and cleans up on unmount.
//
// This entry module is what the menus need up front: the vignettes behind
// them (ShellScenes), the character creator's turntable (AvatarPreview) and
// the asset prefetch. The exposure engine (engine.js) and each realm's scene
// code are fetched on demand — see mount() below.
import { DOG_MODELS, CREATURE_MODELS, loadGLTF } from "./assets.js";
import { sceneQuality, resolveQuality, syncTier } from "./renderer.js";
import { warmHead } from "./human-head.js";
import { loadPerson } from "./human-rig.js";
import { loadHumanMotion } from "./human-motion.js";
import { REALMS, PARTS } from "./realms/index.js";
import { loadRoom, roomReady, roomOf } from "./places.js";
import "./avatar.js";        // window.AvatarPreview
import "./shell-scenes.js";  // window.ShellScenes

// ---------- The engine and realms, on demand ----------
// A failed load can't be retried in place: the browser keeps a module that
// failed to fetch as failed until the page reloads, which is what the 2D
// fallback's note tells the player to do.
let engine = null;           // engine.js, once loaded
let enginePromise = null;
function loadEngine() {
  if (!enginePromise) { fetchParts(ENGINE_PARTS); enginePromise = import("./engine.js").then((m) => (engine = m)); }
  return enginePromise;
}
// The browser learns what a module imports only when the module has arrived, and
// asks for it one round trip later. These are asked for together with it.
const ENGINE_PARTS = ["body", "controls", "hands", "lantern", "physics", "scene-context"];
const _asked = new Set();
function fetchParts(names) {
  for (const n of names || []) {
    if (_asked.has(n)) continue;
    _asked.add(n);
    const l = document.createElement("link");
    l.rel = "modulepreload"; l.href = new URL(`./${n}.js`, import.meta.url).href;
    document.head.appendChild(l);
  }
}
// The finishing passes (the engine's loadRealm waits for them), where the tier
// has any: worth asking only once the graphics chip has been (syncTier).
const fetchPasses = () => { if (sceneQuality() !== "low") import("./post-passes.js").catch(() => {}); };
// Code a trial is waiting on. The model prefetch holds off until it lands: on
// a slow phone link the multi-MB GLTFs would otherwise starve it.
const codeInFlight = new Set();
// The people a realm needs made ready before it opens: their head shapes
// (human-head.js) and the clothes they stand in (human-body.js). The player
// first, then whoever else is in the room with them.
const NURSE = ["woman", "tee"];
const COMPANY = { needles: [NURSE], flying: [NURSE], water: [["woman", "jacket"]] };
const PLACE_COMPANY = { park: [["man", "jacket"]], pool: [["woman", "tee"], ["woman", "tee", "shorts"]], dayclinic: [NURSE] };
// The everyday place the player has chosen for a realm, if any (src/app/places.js).
const placeOf = (phobiaKey) => { try { return (window.everydayPlace && window.everydayPlace(phobiaKey)) || null; } catch { return null; } };
function peopleOf(phobiaKey) {
  let me = {};
  try { me = (window.Character && window.Character.loadCharacter()) || {}; } catch {}
  const who = [[me.bodyType || "woman", me.topStyle || "tee"]];
  if (phobiaKey === "needles") who.push([me.bodyType || "woman", "tee"]);     // (your arm in the chair is bare)
  const place = phobiaKey && placeOf(phobiaKey);
  if (phobiaKey === "water") for (const legs of place ? ["shorts"] : ["rolled", "shorts"]) who.push([...who[0], legs]);   // (dressed for it)
  return who.concat((phobiaKey && (place ? PLACE_COMPANY[place] : COMPANY[phobiaKey])) || []);
}
const _peopleHere = new Set();
function loadPeople(phobiaKey) {
  const lo = resolveQuality(false) === "low";
  return Promise.all(peopleOf(phobiaKey).map(([body, top, legs]) =>
    loadPerson(body, top, lo, legs).then(() => _peopleHere.add([body, top, legs, lo].join()))));
}
function peopleHere(phobiaKey) {
  const lo = resolveQuality(false) === "low";
  return peopleOf(phobiaKey).every(([body, top, legs]) => _peopleHere.has([body, top, legs, lo].join()));
}
// The traveler's own: every page with a figure on it draws from it. (Home has
// none, and its pictures come first: there the prefetch below fetches it.)
if (location.hash.length > 2) loadPeople(null).catch(() => {});
function preload(phobiaKey) {
  // Start the realm's module now rather than after the engine: the two
  // download side by side, and loadRealm() then finds the realm already
  // in the browser's module map.
  fetchParts(PARTS[phobiaKey]);
  const p = Promise.all([loadEngine(), REALMS[phobiaKey](), loadPeople(phobiaKey), loadRoom(placeOf(phobiaKey))]).then(([m]) => { syncTier(); return m.loadRealm(phobiaKey); });
  const settled = p.catch(() => {});
  codeInFlight.add(settled);
  settled.then(() => codeInFlight.delete(settled));
  return p;
}

// ---------- A room made ready before it is opened ----------
// A room paints its own surfaces (stone, felt, a snake's skin) and shapes its
// own people: most of the wait, the first time it opens. All of that stays
// afterwards, so it can be done beforehand, a piece at a time: between two
// frames while the player is on a page (prefetch), or, for whoever is quicker
// than that, behind the realm's picture with the page still answering (mount).
// Each realm lists its own pieces: `setup.warm(rung, room, traveler)`.
const _ready = new Set();
const rungOf = (levelIdx) => Math.max(0, Math.min(4, levelIdx | 0));
const traveler = () => { try { return window.Character.loadCharacter() || window.Character.defaultCharacter(); } catch { return {}; } };
const readyKey = (phobiaKey, levelIdx, place, me = traveler()) =>
  [sceneQuality(), phobiaKey, place || "", rungOf(levelIdx), me.bodyType, me.hairStyle, me.facialHair, me.headwear].join("|");
async function makeReady(phobiaKey, levelIdx, place, giveWay, stopped) {
  const me = traveler(), key = readyKey(phobiaKey, levelIdx, place, me), setup = engine.setupOf(phobiaKey);
  if (_ready.has(key)) return;
  const pieces = (setup && setup.warm && setup.warm(rungOf(levelIdx), roomOf(place), me)) || [];
  for (const piece of [...pieces, () => warmHead(me)]) {
    await giveWay();
    if (stopped()) return;
    try { piece(); } catch (e) { console.warn("[ready] " + phobiaKey, e); }   // (the room does it itself, then)
  }
  _ready.add(key);
}
// Between two frames, and never while the player is doing something.
let lastTouched = 0;
for (const ev of ["pointerdown", "pointermove", "touchmove", "wheel", "scroll", "keydown"]) {
  window.addEventListener(ev, () => { lastTouched = performance.now(); }, { passive: true, capture: true });
}
const idle = window.requestIdleCallback ? (f, o) => window.requestIdleCallback(f, o) : (f) => setTimeout(() => f({ timeRemaining: () => 20 }), 200);
const whenQuiet = () => new Promise((go) => {
  const look = (d) => (performance.now() - lastTouched > 400 && d.timeRemaining() > 8 ? go() : setTimeout(() => idle(look), 90));
  idle(look);
});
// Straight through, but with a breath every few pieces: a tap or a frame that
// is waiting gets in.
const straightThrough = () => {
  let t = performance.now();
  return () => (performance.now() - t < 24 ? null : new Promise((go) => setTimeout(() => { t = performance.now(); go(); })));
};

// Every mount and unmount bumps this. A mount still waiting on its code checks
// it before landing, so a player who has already moved on never gets a scene
// mounted into a page they left.
let mountSeq = 0;
let prefetchSeq = 0;         // the same for what is being made ready: the latest wish, and none during a trial

// Synchronous when the realm's code is here and the room has been made ready —
// the usual case: render() and prefetch() see to both while the player is
// still on the page before. Otherwise (a deep link straight into a trial, a
// quick tap) the realm's picture stays up until they are, and this returns a
// promise that rejects if the code can't be had, so the caller falls back to
// the 2D scene just as it does for a synchronous throw.
function mount(phobiaKey, container, level, levelIdx, opts) {
  if (!REALMS[phobiaKey]) throw new Error("Unknown phobia: " + phobiaKey);
  const seq = ++mountSeq, place = (opts && opts.place) || null;
  prefetchSeq++;
  syncTier();
  const here = () => engine && engine.realmReady(phobiaKey) && roomReady(place) && peopleHere(phobiaKey);
  if (here() && _ready.has(readyKey(phobiaKey, levelIdx, place))) return engine.mount(phobiaKey, container, level, levelIdx, opts);
  const loading = window.stageLoadingEl(container, phobiaKey);
  const stale = () => seq !== mountSeq || !container.isConnected;
  fetchPasses();
  return (here() ? Promise.resolve() : preload(phobiaKey))
    .then(() => { if (!stale()) return makeReady(phobiaKey, levelIdx, place, straightThrough(), stale); })
    .then(() => {
      if (!stale()) engine.mount(phobiaKey, container, level, levelIdx, opts);   // (it takes the picture down)
      else loading.remove();
    }).catch((err) => {
      loading.remove();
      if (!stale()) throw err;
    });
}

function unmount() {
  mountSeq++;
  if (engine) engine.unmount();
}

// ---------- The next trial, ahead of time ----------
// Fetches the exposure engine, the scene code of the realm the traveler is
// headed for and the model its next trial shows, and then makes the room
// ready (above), so the trial opens without waiting on the network or on
// paint. Code first: the models wait until no realm's code is still on its
// way. Only once the main thread is idle, and nothing at all on a data-saver
// or 2G connection: the scene loads what it needs when it opens.
function prefetch(opts = {}) {
  try {
    const c = navigator.connection;
    if (c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ""))) return;
  } catch {}
  // No realm yet (a first visit: any of the nine tiles may be tapped): only
  // what every realm needs. The tap itself fetches the rest (boot.js).
  const realm = REALMS[opts.realm] ? opts.realm : null, level = opts.level | 0, seq = ++prefetchSeq;
  const stopped = () => seq !== prefetchSeq;
  idle(() => {
    if (stopped()) return;
    syncTier();   // (asks the graphics chip, once a week: everything below is made for its tier)
    fetchPasses();
    const code = realm ? preload(realm) : Promise.all([loadEngine(), loadPeople(null)]);
    const settled = code.catch(() => { /* silent — the trial that needs it shows the fallback */ });
    Promise.all([settled, ...codeInFlight]).then(async () => {
      if (stopped()) return;
      if (!realm) { await whenQuiet(); if (!stopped()) warmHead(traveler()); return; }
      if (!engine || !engine.realmReady(realm)) return;
      let url = null;
      if (realm === "dogs") {
        // The breed the next trial shows: rungs 1–2 are the small dog, 3–5
        // the big one (same rule as the realm's setup).
        let breed = "shiba";
        try {
          const lv = (typeof PHOBIAS !== "undefined" && PHOBIAS.dogs && PHOBIAS.dogs.levels[level]) || null;
          if (lv) breed = lv.breed || ((lv.size || 0) <= 0.5 ? "shiba" : "husky");
        } catch {}
        url = DOG_MODELS[breed] || DOG_MODELS.shiba;
      }
      if (realm === "spiders") url = CREATURE_MODELS.spider;
      if (realm === "snakes") url = CREATURE_MODELS.snake;
      if (url) loadGLTF(url).catch(() => {});
      loadHumanMotion();   // (how the traveler walks)
      await makeReady(realm, level, placeOf(realm), whenQuiet, stopped);
    }).catch((e) => console.warn("[prefetch]", e));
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
