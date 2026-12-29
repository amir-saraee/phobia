// Every 3D realm, keyed like PHOBIAS in the app shell. Each realm's scene code
// is its own module, fetched the first time the realm is entered — a visit
// only pays for the realms it actually plays.

// What a realm's module imports that nothing before it has: fetched along with
// it (main.js). smoke.cjs checks the lists.
export const PARTS = {
  heights: ["coach", "city"], water: ["coach", "lake"], dogs: ["coach", "dog-controller", "yard"], spiders: ["coach", "cellar"],
  valley: ["park", "valley-land", "room-kit", "yard"], walk: ["room-kit", "companion"], kitchenwalk: ["room-kit", "companion", "kitchen", "kitchen-life", "coach", "cellar", "realms/spiders"], enclosed: ["coach", "room-kit"], flying: ["coach", "cabin"], needles: ["coach", "clinic"], snakes: ["coach"], dark: ["coach"],
};
export const REALMS = {
  heights:  () => import("./heights.js").then((m) => m.setupHeights),
  water:    () => import("./water.js").then((m) => m.setupWater),
  dogs:     () => import("./dogs.js").then((m) => m.setupDogs),
  spiders:  () => import("./spiders.js").then((m) => m.setupSpiders),
  enclosed: () => import("./enclosed.js").then((m) => m.setupEnclosed),
  flying:   () => import("./flying.js").then((m) => m.setupFlying),
  needles:  () => import("./needles.js").then((m) => m.setupNeedles),
  snakes:   () => import("./snakes.js").then((m) => m.setupSnakes),
  speaking: () => import("./speaking.js").then((m) => m.setupSpeaking),
  driving:  () => import("./driving.js").then((m) => m.setupDriving),
  valley:   () => import("./valley.js").then((m) => m.setupValley),
  walk:     () => import("./walk.js").then((m) => m.setupWalk),
  kitchenwalk: () => import("./kitchenwalk.js").then((m) => m.setupKitchenWalk),
  storms:   () => import("./storms.js").then((m) => m.setupStorms),
  dark:     () => import("./dark.js").then((m) => m.setupDark),
};
