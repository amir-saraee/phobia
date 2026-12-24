// The everyday places (src/app/places.js): a second room for four of the
// realms, each its own module, fetched only when a player has chosen it. The
// realm's own file keeps the rules, the animal and the stars, and builds
// whichever room it is handed (`ctx.room`; null is the realm's own).

const ROOMS = {
  kitchen:   () => import("./kitchen.js"),
  park:      () => import("./park.js"),
  dayclinic: () => import("./dayclinic.js"),
  pool:      () => import("./pool.js"),
};
const here = {};
export const isRoom = (id) => !!id && Object.prototype.hasOwnProperty.call(ROOMS, id);
export const roomReady = (id) => !isRoom(id) || !!here[id];
export const roomOf = (id) => (isRoom(id) ? here[id] : null) || null;
export function loadRoom(id) {
  if (roomReady(id)) return Promise.resolve();
  return ROOMS[id]().then((m) => { here[id] = m; });
}
