// The live trial: what mount() built, or null between trials. Read it
// anywhere; only the engine sets it, through setActive().

let active = null;
function setActive(v) { active = v; }

// Must no light flash or flicker for this player? The safety check's seizure
// answer or "Reduce motion" (src/app/safety.js). Asked on every frame, so an
// answer given in the middle of a trial takes hold at once.
const steadyLight = () => !!(window.PhobiaCare && window.PhobiaCare.steady);

export { active, setActive, steadyLight };
