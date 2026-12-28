// The everyday places (src/app/places.js): a room of its own for four of the
// realms, each its own module, fetched only when a player has chosen it. The
// realm's own file keeps the rules, the animal and the stars, and builds
// whichever room it is handed (`ctx.room`; null is the realm's own).

const ROOMS = {
  kitchen:   () => import("./kitchen.js"),
  park:      () => import("./park.js"),
  dayclinic: () => import("./dayclinic.js"),
  pool:      () => import("./pool.js"),
};
// The everyday places that are the realm's own scene, built another way: no
// module to fetch; the realm asks `ctx.place` (and is told it in `.warm`).
const LOOKS = new Set(["reserve", "daycity", "bedroom", "brightrooms", "dayflight"]);
export const isPlace = (id) => !!id && (isRoom(id) || LOOKS.has(id));
const here = {};
export const isRoom = (id) => !!id && Object.prototype.hasOwnProperty.call(ROOMS, id);
export const roomReady = (id) => !isRoom(id) || !!here[id];
export const roomOf = (id) => (isRoom(id) ? here[id] : null) || null;
export function loadRoom(id) {
  if (roomReady(id)) return Promise.resolve();
  return ROOMS[id]().then((m) => { here[id] = m; });
}
