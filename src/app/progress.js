// Progress and the save: state and character slices, courage and stars,
// sparks, bridges and Real Path worldsteps, companions, fear checks,
// milestones and goals.
// Classic script: index.html runs src/app/*.js in order, and they share one
// global scope — a top-level name here is visible to every later file.

"use strict";

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
// A realm's ordinal: Roman in English, a Persian numeral in Persian.
function realmNum(i) { return isRtl() ? fnum(i + 1) : (ROMAN[i] || String(i + 1)); }

// ---------- Sparks of Wisdom (collectible psychoeducation) ----------
// One card is earned per finished trial, in a deliberate teaching order —
// the psychology arrives little by little, at the exact moment it was just
// FELT in the scene. Collected cards live in the Journal (#/journal).
const INSIGHT_CARDS = [
  { id: "wave",       icon: "🌊", title: "Fear is a wave",
    text: "Anxiety rises, peaks, and falls on its own — even if you do nothing but stay. Some take longer than a trial. No wave is endless." },
  { id: "avoidance",  icon: "🍂", title: "Avoidance feeds the shadow",
    text: "Escaping a fear feels great for a minute — and teaches your brain the danger was real. Every detour makes the next one feel more necessary. Facing is the only diet a shadow can't survive." },
  { id: "brave",      icon: "🛡️", title: "Brave is not calm",
    text: "Courage isn't the absence of fear — it's your hands shaking while you stay anyway. If you felt afraid in there, you weren't doing it wrong. You were doing it exactly right." },
  { id: "habituation",icon: "🧠", title: "The body learns by staying",
    text: "Stay near a fear long enough and the alarm quiets on its own. That's habituation — no willpower required, just time in the room. Boredom is the sound of it working." },
  { id: "gap",        icon: "🎯", title: "Guess, then see",
    text: "Say how bad you expect it to be, then say how bad it was. Sometimes the two match. When they don't, that gap, felt in the body and not read in a book, is what your brain learns from." },
  { id: "exhale",     icon: "🌬️", title: "The long exhale",
    text: "A slow out-breath presses your body's brake pedal (the vagus nerve). Out longer than in — 4 in, 6 out — and the heart has no choice but to follow." },
  { id: "steps",      icon: "🪜", title: "Small steps beat big leaps",
    text: "The nervous system trusts gradual evidence, not heroic jumps. A trial that's only a little scary, repeated, rewires more than one terrifying plunge." },
  { id: "newmemory",  icon: "🌱", title: "A new memory, not a deleted one",
    text: "Exposure doesn't erase the fear memory — it grows a stronger 'this is safe' memory on top of it. That's why practice matters: you're feeding the new one." },
  { id: "attention",  icon: "👁️", title: "Look at it, not away",
    text: "Distraction feels kinder, but attention is what lets safety learning stick. Watch the thing you fear do nothing much. Looking away skips the lesson." },
  { id: "openhand",   icon: "🫱", title: "Open hand, not clenched fist",
    text: "Fighting the feeling amplifies it. Letting fear be there — in the room, unfought — while you keep doing the thing loosens its grip faster than any struggle." },
  { id: "spiral",     icon: "🌀", title: "Wobbles are part of the path",
    text: "A scared day after a brave week isn't relapse. Learning is a spiral, not a line — you pass the same spot again, but higher up." },
  { id: "bodyfirst",  icon: "⚡", title: "The body votes first",
    text: "Racing heart, then scary thought — in that order. The alarm is a reflex, not a report. You can feel danger and be perfectly safe at the same time." },
  { id: "portable",   icon: "🧭", title: "Courage travels",
    text: "Practicing in different places, moods and times of day makes the safety learning portable — so it shows up in the real yard, not just this one." },
  { id: "rest",       icon: "🌙", title: "Rest writes it down",
    text: "Your brain consolidates the day's safety learning while you sleep. The bravest thing you can do after a trial is nothing at all." },
  { id: "coach",      icon: "💬", title: "Talk like a coach, not a critic",
    text: "'This is hard and I can stay' beats 'don't panic'. The voice that gets you through a trial is kind, specific, and on your side — practice using it on yourself." }
];
function getSparks() {
  const cs = activeCharSlice();
  if (!Array.isArray(cs.sparks)) cs.sparks = [];
  return cs.sparks;
}
function awardSpark() {
  const owned = getSparks();
  const next = INSIGHT_CARDS.find(c => !owned.includes(c.id));
  if (!next) return null;
  owned.push(next.id);
  saveState();
  return next;
}

// ---------- The Real Path (real-world bridge quests) ----------
// Screen exposure is the on-ramp; the destination is real life. Each in-game
// trial, once finished, unlocks a matching tiny REAL-WORLD step. Design rules:
// real steps are never required to progress in the game (pressure backfires),
// they self-report on the same SUDS scale, and they pay MORE than game trials
// (30 + 10×step courage) because they are worth more. Stored separately from
// state.log (cs.worldsteps) so no existing session consumer double-counts.
// Nobody checks what is really out there, so a step has to be safe for anyone,
// anywhere: no spider whose kind is unknown, no walking in the dark, no closed
// car, nothing that asks for a hand off the rail.
const BRIDGES = {
  dogs: [
    { t: "Look at photos of dogs for 2 minutes", how: "Let the alarm rise and settle while you keep looking." },
    { t: "Watch a dog video with the sound ON", how: "Barking included. Notice it's loud, not dangerous." },
    { t: "Stand across the street from a dog park for 5 minutes", how: "Just watch. Distance is yours to choose." },
    { t: "Let a leashed dog walk past you", how: "Don't cross the street. Feet planted, long exhale." },
    { t: "Stand near a calm, leashed dog with someone you trust", how: "Ask the owner first. You don't have to touch." }
  ],
  spiders: [
    { t: "Look at spider photos for 2 minutes", how: "Full-screen, not thumbnails. Stay till it's boring." },
    { t: "Watch a short spider video", how: "Legs moving and all. Watch it do ordinary spider things." },
    { t: "Look at a spider behind glass, from the doorway", how: "An insect house, a zoo or a pet shop. The doorway counts. Stay 2 minutes." },
    { t: "Watch a real spider from a metre away", how: "2 minutes. Only look: don't touch it or catch it. If you don't know what kind it is, stay further back." },
    { t: "Stand at the glass while a spider moves", how: "5 minutes, close enough to see its legs. It cannot reach you, and there's nothing you have to touch." }
  ],
  snakes: [
    { t: "Look at snake photos for 2 minutes", how: "Coiled and moving ones. Breathe out longer than in." },
    { t: "Watch a snake documentary clip with sound", how: "The slide and the tongue — let your body get used to both." },
    { t: "Visit a reptile section and look from the doorway", how: "Pet shop or zoo. Doorway counts. Stay 2 minutes." },
    { t: "Stand at the glass of a snake enclosure", how: "5 minutes at the glass. It cannot reach you; teach your body that." },
    { t: "Stay at the glass while the snake moves", how: "The movement is the hard part. Watch one full glide." }
  ],
  heights: [
    { t: "Stand on the first step of a staircase for 1 minute", how: "Both feet. A hand on the rail is fine." },
    { t: "Look out of a 2nd or 3rd floor window for 2 minutes", how: "Open the curtain fully. Look out, then briefly down." },
    { t: "Stand on a balcony or bridge, one step from the rail", how: "One step back is still ON the balcony. 3 minutes." },
    { t: "Stand at the rail and look OUT for 2 minutes", how: "Horizon first. Hands resting on the rail is allowed." },
    { t: "Stand at the rail and look DOWN", how: "Three slow breaths while looking down. Then step back proud." }
  ],
  dark: [
    { t: "Sit in a dim room for 5 minutes", how: "One small lamp only. Do nothing else — just sit." },
    { t: "Sit in your room with lights off, door open", how: "2 minutes. The hallway light is your safety line — that's fine." },
    { t: "Lie in bed in the dark, door closed, before sleep", how: "5 minutes before reaching for any light. Name what you hear." },
    { t: "Sit in a dark room that isn't your bedroom", how: "Door closed, 5 minutes. Sit down beside a lamp first, then switch it off." },
    { t: "Spend 10 minutes in full dark, breathing slowly", how: "Sitting or lying. Nothing was added to the room when the light left." }
  ],
  enclosed: [
    { t: "Sit in a small room with the door closed for 5 minutes", how: "Bathroom or closet-office. Notice the air keeps arriving." },
    { t: "Ride a lift one floor with someone", how: "One floor, together. Long exhale on the ride." },
    { t: "Ride a lift three floors alone", how: "No phone in hand. Watch the numbers, breathe out slow." },
    { t: "Ride a lift to the top floor and back, alone", how: "Stand at the back, not by the doors. If it stops for someone, stay in." },
    { t: "Choose one tight space you usually avoid — and stay", how: "Crowded aisle, middle seat, small café corner. 5 minutes." }
  ],
  // Needles: nothing here asks anyone to handle a real needle alone; the last
  // two steps are ordinary care, asked for in the open.
  needles: [
    { t: "Practise tensing, five rounds", how: "Sitting down: arms, legs and middle tight for 10–15 seconds, until your face feels warm. Ease off for 20–30. This is the skill for the real chair." },
    { t: "Look at photos of injections for 5 minutes", how: "Don't scroll past. Stay on each one until it gets a little dull." },
    { t: "Watch a video of a jab, start to finish", how: "Look at the needle, not the face. If you go light-headed, tense." },
    { t: "Go to a clinic or pharmacy and ask one question", how: "“I'm nervous about needles. What can you do to help?” You don't have to have anything done." },
    { t: "Book something that's really due", how: "A blood test, a vaccine. Tell them first, ask to lie down if you've ever fainted, and say when." }
  ],
  flying: [
    { t: "Watch an hour of a live flight map", how: "Pick one plane and follow it until it lands. Then look at how many others there are." },
    { t: "Listen to cabin sounds for 10 minutes", how: "Eyes open, hands loose. Name each one: air, engines, chime." },
    { t: "Go to an airport and don't fly", how: "Have a tea by the windows. Watch ten of them leave." },
    { t: "Sit with something bumpy", how: "The back seat of a bus, or a seat on a bumpy train. Hold a cup of water and watch it, not your stomach." },
    { t: "Book the shortest flight you can", how: "Tell the crew you're nervous. Go again within a few months, before the old story settles back in." }
  ],
  // Water: safety first, always in company, never deeper than you can stand
  // unless someone qualified is with you.
  water: [
    { t: "Stand by open water for 10 minutes", how: "A river bank, a harbour, a lake path, with someone. Look at the middle, not the edge." },
    { t: "Put your face in a basin of water", how: "Lukewarm water, with someone nearby. Breathe in first, then put your face in, breathe out slowly through your nose, and lift your head for the next breath. Three times." },
    { t: "Stand in a pool up to your waist", how: "Where there's a lifeguard, with someone you trust. Stay until the cold stops being news." },
    { t: "Float, holding on", how: "Same pool, shallow end, someone beside you. Ears in the water. Loosen your legs." },
    { t: "Take one real swimming lesson", how: "Tell the teacher what you're afraid of. Deep water waits until they say you're ready. Never alone." }
  ]
};
const BRIDGE_FALLBACK = [
  { t: "Look at pictures of the thing you fear for 2 minutes", how: "Let the alarm rise and settle while you keep looking." },
  { t: "Watch a video of it with the sound on", how: "Stay until interest replaces alarm, even a little." },
  { t: "Observe the real thing from a safe distance", how: "You choose the distance. Stay 5 minutes." },
  { t: "Close half the distance, briefly", how: "One minute closer than comfortable, then step back proud." },
  { t: "Stay close on purpose", how: "Five minutes at the closest distance you can allow. That's the summit." }
];
// bridgeRaw is the English source (the clinician report reads it);
// bridgeOf is what the traveller sees, through bridge.<key>.<i>.t|how.
function bridgeRaw(key) { return BRIDGES[key] || BRIDGE_FALLBACK; }
function bridgeOf(key) {
  const ns = BRIDGES[key] ? key : "any";
  return bridgeRaw(key).map((s, i) => ({ t: t(`bridge.${ns}.${i}.t`, s.t), how: t(`bridge.${ns}.${i}.how`, s.how) }));
}
// Four steps were swapped for safer ones. A record made before that is for the
// old step, so it is never shown under the new one's words: completeWorldstep
// stamps v: 2, and a swapped step without the stamp is the old one.
const STEPS_SWAPPED = { spiders: [2, 4], dark: [3], enclosed: [3] };
function worldstepOld(phobiaKey, rec) { return rec.v !== 2 && (STEPS_SWAPPED[phobiaKey] || []).includes(rec.step); }
function getWorldsteps(phobiaKey) {
  const cs = activeCharSlice();
  if (!cs.worldsteps) cs.worldsteps = {};
  if (!Array.isArray(cs.worldsteps[phobiaKey])) cs.worldsteps[phobiaKey] = [];
  return cs.worldsteps[phobiaKey];
}
function worldstepDone(phobiaKey, step) {
  return getWorldsteps(phobiaKey).some(w => w.step === step);
}
// Where a realm actually stands, on both tracks. The valley was always the
// only one that counted: five trials done and the realm read as "tamed", even
// if the traveller had never once faced the thing outside the game. But the
// in-game ladder is the rehearsal — the real steps are what generalises, and a
// realm that calls itself finished without them is overclaiming.
//
// Nothing here gates: every trial stays playable at any time, and no real step
// is ever required to continue. It only changes what "finished" means.
function realmStatus(phobiaKey) {
  const p = PHOBIAS[phobiaKey];
  const totalTrials = (p && p.levels && p.levels.length) || 5;
  const trials = Math.min(totalTrials, getProgress(phobiaKey).highestCompleted + 1);
  const totalSteps = bridgeOf(phobiaKey).length;
  const steps = getWorldsteps(phobiaKey).length;
  const walked = trials >= totalTrials;          // every trial faced in here
  return { trials, totalTrials, steps, totalSteps, walked, tamed: walked && steps >= totalSteps };
}
// ---------- The dogs, as individuals ----------
// The scene has always known these two: a name, a temperament that changes by
// the day, and a trust value that persists per breed and per traveller. None
// of it ever reached a page the user reads, so the realm advertised "the Hound
// Shadow" while the room contained a shiba called Buddy who remembered them.
//
// Trust is the arc the whole realm is actually about — a dog you were afraid
// of becoming a dog you know — so it gets said in relationship terms rather
// than as a percentage. The bands match the thresholds the scene itself uses
// for proximity permission (see setTrust: minDistance shrinks with trust).
const DOG_COMPANIONS = [
  { breed: "shiba", species: "shiba", nameKey: "fobia.dogName",       fallback: "Buddy", rungs: "trials 1–2" },
  { breed: "husky", species: "husky", nameKey: "fobia.dogName.husky", fallback: "Koda",  rungs: "trials 3–5" },
];
function dogTrustBand(trust, met) {
  if (!met)            return { label: t("dog.band.0", "hasn't met you yet"),    tone: "none" };
  if (trust < 0.12)    return { label: t("dog.band.1", "knows your face"),       tone: "low" };
  if (trust < 0.35)    return { label: t("dog.band.2", "comes when you call"),   tone: "low" };
  if (trust < 0.60)    return { label: t("dog.band.3", "lets you stand close"),  tone: "mid" };
  if (trust < 0.85)    return { label: t("dog.band.4", "leans into your hand"),  tone: "high" };
  return { label: t("dog.band.5", "trusts you completely"), tone: "high" };
}
// The scene saves the day's temperament by its English label (the module's
// DOG_TEMPERAMENTS); the realm page reads it back through temper.<id>.
const TEMPER_IDS = { "sleepy": "sleepy", "curious": "curious", "distracted": "busy", "bright-eyed": "keen" };
function temperText(label) { return TEMPER_IDS[label] ? t(`temper.${TEMPER_IDS[label]}`, label) : label; }
function dogCompanions() {
  // loadCharacter() returns null before a traveller is created — the optional
  // chain matters, the && chain does not (it only proves the function exists).
  const charId = (window.Character?.loadCharacter?.()?.id) || "default";
  return DOG_COMPANIONS.map((c) => {
    const fb = t(c.breed === "husky" ? "dog.koda" : "dog.buddy", c.fallback);
    let name = fb, trust = 0, seen = null;
    try {
      name = localStorage.getItem(c.nameKey) || fb;
      trust = Math.max(0, Math.min(1, parseFloat(localStorage.getItem(`fobia.dogs.trust.${charId}.${c.breed}`) || "0")));
      seen = JSON.parse(localStorage.getItem(`fobia.dogs.lastSeen.${charId}.${c.breed}`) || "null");
      // The old device-wide key still belongs to someone on a one-traveller
      // device; with several, nobody can tell whose it was.
      if (!seen && (window.Character?.loadCharacters?.() || []).length <= 1) seen = JSON.parse(localStorage.getItem(`fobia.dogs.lastSeen.${c.breed}`) || "null");
    } catch {}
    // "Met" is having been in the room together, which trust alone can't say:
    // a traveller who kept their distance the whole time is still someone the
    // dog has met, and trust would read 0 for them exactly as for a stranger.
    const met = !!seen || trust > 0;
    return Object.assign({}, c, { name, trust, seen, met, band: dogTrustBand(trust, met) });
  });
}
// Who waits at the campfire: a dog joins once you've faced all of its
// trials — Buddy after trials 1–2, Koda after 3–5. The animal the realm was
// afraid of, lying by your fire, is the reward that says what changed.
const CAMP_COMPANION_AT = { shiba: 1, husky: 4 };
function campCompanions() {
  const hc = getProgress("dogs").highestCompleted ?? -1;
  return dogCompanions().filter((c) => hc >= CAMP_COMPANION_AT[c.breed]);
}
function worldstepCount() {
  const cs = activeCharSlice();
  return Object.values(cs.worldsteps || {}).reduce((s, arr) => s + arr.length, 0);
}
// ---------- The Mirror (fear-severity check-ins) ----------
// Outcome measurement, not activity measurement: a 5-item self-check rated
// about REAL LIFE (not the game), covering the dimensions standard fear
// instruments measure — avoidance, peak intensity, physiological reaction,
// interference, danger belief — in original wording. 0–4 each, total 0–20.
// Taken as a baseline when a realm is first entered, re-offered after trials
// 3 and 5. The baseline→latest delta is the number that says whether any of
// this is working, and it feeds the therapist report. Not a diagnosis.
const FEAR_CHECK_ITEMS = [
  { id: "avoid",  q: "Out in real life, how much do you go out of your way to avoid it?" },
  { id: "peak",   q: "When you do meet it, how strong is the fear at its peak?" },
  { id: "body",   q: "How strongly does your body react — heart, breath, sweat, freeze?" },
  { id: "limit",  q: "How much does this fear limit your daily life — routes, places, plans?" },
  { id: "danger", q: "Right now, how convinced are you that meeting it would end badly?" },
];
const FEAR_CHECK_SCALE = ["not at all", "a little", "somewhat", "a lot", "extremely"];
function fearCheckBand(total) {
  const idx = total <= 4 ? 0 : total <= 9 ? 1 : total <= 14 ? 2 : 3;
  const tones  = ["calm", "mild", "warm", "hot"];
  const labels = ["a whisper", "audible", "loud", "very loud"];
  return { label: t(`mirror.b${idx}`, labels[idx]), tone: tones[idx] };
}
function getChecks(phobiaKey) {
  const cs = activeCharSlice();
  if (!cs.checks) cs.checks = {};
  if (!Array.isArray(cs.checks[phobiaKey])) cs.checks[phobiaKey] = [];
  return cs.checks[phobiaKey];
}
function latestCheck(phobiaKey) {
  const c = getChecks(phobiaKey);
  return c.length ? c[c.length - 1] : null;
}
function saveCheck(phobiaKey, scores, at) {
  const total = scores.reduce((s, v) => s + v, 0);
  getChecks(phobiaKey).push({ ts: Date.now(), scores, total, at: at || "manual" });
  saveState();
  return total;
}
// A re-check is "due" on the victory screen after trials 3 and 5 (level idx
// 2 / 4) when the traveler hasn't already checked at that stage.
function fearCheckDue(phobiaKey, levelIdx) {
  if (levelIdx !== 2 && levelIdx !== 4) return false;
  const stage = levelIdx === 2 ? "mid" : "post";
  const checks = getChecks(phobiaKey);
  if (!checks.length) return false;          // no baseline — don't nag mid-flow
  return !checks.some(c => c.at === stage);
}

// A key that names one of OUR fears: an own property of PHOBIAS. A route or a
// saved fear like "constructor", "__proto__" or "toString" read the members
// every object inherits, and drew a junk page or the recovery screen.
function isPhobiaKey(k) { return typeof k === "string" && Object.prototype.hasOwnProperty.call(PHOBIAS, k); }
// The realms shown on the journey map: the nine featured fears, plus anything
// the traveler already carries (legacy progress, a non-featured primary fear,
// or a forged/custom ladder) so nothing they own ever disappears.
function journeyKeys() {
  const keys = FEATURED.filter(k => PHOBIAS[k] && realmOpen(k));
  const extra = [];
  const ch = window.Character && window.Character.loadCharacter();
  if (ch) [ch.primaryPhobia, ...(Array.isArray(ch.additionalPhobias) ? ch.additionalPhobias : [])].forEach(k => {
    if (k && isPhobiaKey(k) && realmOpen(k) && !keys.includes(k) && !extra.includes(k)) extra.push(k);
  });
  Object.keys(state.progress || {}).forEach(k => {
    if (isPhobiaKey(k) && (state.progress[k].highestCompleted ?? -1) >= 0 && !keys.includes(k) && !extra.includes(k)) extra.push(k);
  });
  Object.keys(PHOBIAS).forEach(k => {
    if (PHOBIAS[k].isCustom && !keys.includes(k) && !extra.includes(k)) extra.push(k);
  });
  return keys.concat(extra);
}
// Subset of PHOBIAS offered in pickers (character creator): featured + custom
// + whatever this character already selected, so editing never loses a fear.
function pickablePhobias(existingChar) {
  const keys = FEATURED.filter(k => PHOBIAS[k]);
  Object.keys(PHOBIAS).forEach(k => { if (PHOBIAS[k].isCustom && !keys.includes(k)) keys.push(k); });
  if (existingChar) [existingChar.primaryPhobia, ...(Array.isArray(existingChar.additionalPhobias) ? existingChar.additionalPhobias : [])].forEach(k => {
    if (k && isPhobiaKey(k) && !keys.includes(k)) keys.push(k);
  });
  const out = {};
  keys.forEach(k => { out[k] = PHOBIAS[k]; });
  return out;
}
// Where the traveler "is" on the map: the realm of their most recent session,
// else their primary fear, else the first featured realm they haven't cleared.
function currentRealmKey() {
  const keys = journeyKeys();
  const lastEntry = (state.log && state.log.length) ? state.log[state.log.length - 1] : null;
  if (lastEntry && keys.includes(lastEntry.phobia)) return lastEntry.phobia;
  const ch = window.Character && window.Character.loadCharacter();
  if (ch && ch.primaryPhobia && keys.includes(ch.primaryPhobia)) return ch.primaryPhobia;
  const firstOpen = keys.find(k => (getProgress(k).highestCompleted ?? -1) < (PHOBIAS[k].levels.length - 1));
  return firstOpen || keys[0];
}

// ---------- State ----------
const STATE_KEY = "fobia.state.v1";
let state = loadState();
// Make state per-character: each character has its own progress + log. The
// global state.progress / state.log fields are kept as references to the
// active character's data so existing code continues to work.
function activateCharacterState() {
  // Every traveler switch comes through here (the menu, the profiles page,
  // another tab): a trial in flight that was someone else's is dropped.
  try { syncTrialOwner(); } catch {}
  if (!_isObj(state.byCharacter)) state.byCharacter = {};
  const ch = window.Character && window.Character.loadCharacter();
  // An id like "constructor" or "__proto__" (a crafted import) read the
  // prototype's member as a slice and blanked every page.
  const id = (ch && _safeKey(ch.id)) ? ch.id : "default";
  if (!_ownSlice(id)) {
    // Legacy single-traveler saves kept progress/log on the root: they belong
    // to the first traveler who loads, ONCE, and as a copy. After that the
    // root fields are only aliases of the active traveler's slice — this used
    // to hand every new traveler the previous one's live progress and log, by
    // reference, so the two wrote into each other's history.
    state.byCharacter[id] = state._charScoped ? { progress: {}, log: [] } : {
      progress: _isObj(state.progress) ? JSON.parse(JSON.stringify(state.progress)) : {},
      log: Array.isArray(state.log) ? JSON.parse(JSON.stringify(state.log)) : [],
    };
    // What a visitor did before they had a traveler — the self-check's
    // answers (the Mirror baseline), the story pages read — belongs to the
    // traveler they become. The quiz promised its answers seed the Mirror;
    // they used to stay behind in the "default" slot. MOVED, not shared or
    // copied: the slot is emptied, so a second traveler made later starts
    // with nothing of it.
    const pre = id !== "default" && _ownSlice("default");
    if (pre) {
      const mine = state.byCharacter[id];
      for (const k of Object.keys(pre)) {
        const v = pre[k];
        const empty = v == null || (Array.isArray(v) ? !v.length : (_isObj(v) && !Object.keys(v).length));
        if (!empty) mine[k] = v;
      }
      delete state.byCharacter.default;
    }
  }
  state.progress = state.byCharacter[id].progress;
  state.log      = state.byCharacter[id].log;
  // Courage + goals are per-character too (they used to live on the root state
  // and leaked across characters). Migrate any legacy global values into the
  // FIRST character that loads, once, then clear the globals so switching
  // characters can't re-inherit them.
  const _slice = state.byCharacter[id];
  if (_slice.courage == null) _slice.courage = state._charScoped ? 0 : (state.courage || 0);
  if (_slice.goals == null)   _slice.goals   = state._charScoped ? {} : (state.goals || {});
  state._charScoped = true;
  delete state.courage; delete state.goals;
  careRefresh();   // (safety.js: whose answers they are has changed)
}
// The active character's mutable slice (progress/log/courage/goals/milestones).
// Ensures the slice + its courage/goals fields exist so gameplay writes land on
// the right character instead of a shared global.
function activeCharSlice() {
  if (!_isObj(state.byCharacter)) state.byCharacter = {};
  let id = (window.Character && window.Character.activeCharacterId && window.Character.activeCharacterId()) || "default";
  if (!_safeKey(id)) id = "default";
  if (!_ownSlice(id)) state.byCharacter[id] = { progress: {}, log: [] };
  const s = state.byCharacter[id];
  if (s.courage == null) s.courage = 0;
  if (s.goals == null) s.goals = {};
  return s;
}
// Reset ONLY the active character's data — the old handlers reassigned the whole
// root state, silently wiping every OTHER character's progress, log, courage and
// goals too.
function resetActiveProgress() {
  if (!_isObj(state.byCharacter)) state.byCharacter = {};
  let id = (window.Character && window.Character.activeCharacterId && window.Character.activeCharacterId()) || "default";
  if (!_safeKey(id)) id = "default";
  // The safety check's answers are about the player, not their progress: a
  // fresh start must not quietly switch the flashing lights back on.
  const care = _ownSlice(id) && _ownSlice(id).care;
  state.byCharacter[id] = { progress: {}, log: [], courage: 0, goals: {}, milestones: [], ...(care ? { care } : {}) };
  state.progress = state.byCharacter[id].progress;
  state.log = state.byCharacter[id].log;
  saveState();
}
// Refresh state when the user switches/creates/deletes a character
window.addEventListener("character-changed", () => { activateCharacterState(); });  // (activateCharacterState checks the trial in flight's owner)
// Outcome of the most recent hold — written EVERY tick by the hold timer so
// leaving at any moment captures the honest state: how long they held, what
// the target was, whether they finished. Makes "finished the hold" and
// "stepped out early" distinguishable in the log (both are always allowed).
let lastRungOutcome = null;   // { heldSec, minHold, finished, phobia, level }
// Active background pad handle, if music is enabled.
let ambientPad = null;

// Whose trial it is: switch traveler in another tab with a trial still open in
// this one, and it would be logged to the wrong person.
let trialOwner = null;
function activeTravelerId() {
  try {
    const id = window.Character && window.Character.activeCharacterId && window.Character.activeCharacterId();
    if (id) return String(id);
  } catch {}
  try { return localStorage.getItem("fobia.activeCharacter.v1") || "default"; } catch { return "default"; }
}
// Forget the trial in flight: its outcome, the fear they named, what the scene
// saw. For a trial walked out of (Back, Home), one that has just been logged,
// and one that belongs to another traveler.
function dropTrialInFlight() {
  lastRungOutcome = null; pendingExpect = null;
  window.__pendingExpect = null; window.__lastTrialEvidence = null;
}
// A traveler switch (in this tab, or the active id changed in another while
// this one held a trial) drops a trial that was someone else's.
function syncTrialOwner() {
  const id = activeTravelerId();
  if (trialOwner && trialOwner !== id && (lastRungOutcome || pendingExpect)) dropTrialInFlight();
  trialOwner = id;
}
// ---- The player's own numbers for one session ----
// Any of them may be missing: rating is a tap in the room, and optional. `null`
// means they gave none, and every average or chart leaves that session out.
//   feltFor   the fear at its worst in there (older sessions without one fall
//             back on the number a page used to ask for afterwards)
//   endFear   the last number: that same page's, or the last one tapped inside
function feltFor(l) {
  const n = l && (Number.isFinite(l.peak) ? l.peak : l.suds);
  return Number.isFinite(n) ? n : null;
}
function endFear(l) {
  if (l && Number.isFinite(l.suds)) return l.suds;
  const felt = (l && l.ev && Array.isArray(l.ev.felt) ? l.ev.felt : []).map((f) => f && f.v).filter(Number.isFinite);
  if (!felt.length) return null;
  const n = Math.max(0, Math.min(10, Math.round(felt[felt.length - 1])));
  return Number.isFinite(l.peak) ? Math.min(n, l.peak) : n;   // (the worst may have been corrected since)
}
function lastEntryOf(phobiaKey, levelIdx) { return [...(state.log || [])].reverse().find((l) => l.phobia === phobiaKey && l.level === levelIdx) || null; }
function ratedOnly(list) { return list.filter((l) => feltFor(l) != null); }
function meanFelt(list) { const r = ratedOnly(list); return r.length ? r.reduce((s, l) => s + feltFor(l), 0) / r.length : null; }
function loadState() {
  try {
    return sanitizeState(JSON.parse(localStorage.getItem(STATE_KEY)));
  } catch { return { progress: {}, log: [], courage: 0 }; }
}
// Saved state comes from storage or an imported file, so it's whatever shape
// someone (or an old build) left there. Coerce every part the app reads to
// the type it expects, dropping what can't be repaired, instead of letting a
// stray null blank every page.
// (Function declarations, not consts: loadState() runs at the top of this
// file, before any const below it exists.)
function _isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
// A key the app can index a plain object with: not empty, and not a name
// every object inherits ("__proto__", "constructor", "toString"…) — those
// read Object.prototype's members instead of saved data.
function _safeKey(k) { return typeof k === "string" && k !== "" && !(k in Object.prototype); }
// A fear's key as the app writes them ("dogs", "custom-1730…"): it lands in
// attributes and routes, so nothing but word characters and dashes.
function _fearKey(k) { return _safeKey(k) && /^[\w-]+$/.test(k); }
// The saved slice for a traveler id — an own property only, never inherited.
function _ownSlice(id) {
  return (_isObj(state.byCharacter) && _safeKey(id) && Object.prototype.hasOwnProperty.call(state.byCharacter, id))
    ? state.byCharacter[id] : null;
}
// A number field read from storage or an import ("3", "ten", null): the
// number it says, or undefined when it says none.
function _num(v) { if (v == null || v === "") return undefined; const n = +v; return Number.isFinite(n) ? n : undefined; }
function _cleanProgress(p) {
  if (!_isObj(p)) return {};
  for (const k of Object.keys(p)) {
    if (!_fearKey(k) || !_isObj(p[k])) { delete p[k]; continue; }
    const hc = _num(p[k].highestCompleted);
    p[k].highestCompleted = hc == null ? -1 : hc;
  }
  return p;
}
// Lists of records (worldsteps, checks) per fear: only objects survive — a
// null inside one used to throw on every page that read it.
function _cleanArrMap(m, each) {
  if (!_isObj(m)) return {};
  for (const k of Object.keys(m)) {
    if (!_fearKey(k) || !Array.isArray(m[k])) { delete m[k]; continue; }
    m[k] = m[k].filter(_isObj);
    if (each) m[k] = m[k].filter(each);
  }
  return m;
}
// (Functions, not consts: the saved state is read while this file is still loading.)
function _wordId(v) { return typeof v === "string" && /^[A-Za-z]{1,20}$/.test(v); }
function _said(v) { return v === "yes" || v === "part" || v === "no"; }
// One session in the log, its numbers coerced: a string "suds" drew NaN into
// every chart. An entry with no usable trial or time is dropped; one with no
// fear rating is an ordinary session nobody rated.
function _cleanEntry(l) {
  if (!_isObj(l) || !_fearKey(l.phobia)) return false;
  for (const f of ["level", "ts"]) { const n = _num(l[f]); if (n == null) return false; l[f] = n; }
  // (A null is the app's own "none" — kept as it is.)
  for (const f of ["suds", "peak", "heldSec", "minHold", "stars"]) { if (l[f] == null) continue; const n = _num(l[f]); if (n == null) delete l[f]; else l[f] = n; }
  if (l.dare != null) {
    if (_isObj(l.dare) && typeof l.dare.text === "string") l.dare = { id: String(l.dare.id || "").slice(0, 40), text: l.dare.text.slice(0, 90) };
    else delete l.dare;
  }
  if (l.predicted != null) { const n = _num(l.predicted); l.predicted = n == null ? null : n; }
  // What they feared, and what they said came of it: an id and one of three
  // answers. (Older entries also carry a belief rating nothing asks for now.)
  if (l.expect != null) {
    if (_isObj(l.expect) && _wordId(l.expect.fear)) { if (!_said(l.expect.said)) delete l.expect.said; }
    else delete l.expect;
  }
  if (l.ev != null && !_isObj(l.ev)) delete l.ev;
  if (l.ev) {
    // Numbers are printed as they are, and the lists are walked.
    for (const f of ["reads", "readsRight", "escapes", "barks", "dur", "minDist", "stareSec", "engagedSec"]) { if (l.ev[f] == null) continue; const n = _num(l.ev[f]); if (n == null) delete l.ev[f]; else l.ev[f] = n; }
    for (const f of ["felt", "marks"]) if (l.ev[f] != null) l.ev[f] = Array.isArray(l.ev[f]) ? l.ev[f].filter((m) => _isObj(m) && _num(m.t) != null && (f !== "felt" || _num(m.v) != null)).map((m) => ({ ...m, t: _num(m.t), ...(f === "felt" ? { v: _num(m.v) } : {}) })) : [];
  }
  if (l.goals != null) l.goals = Array.isArray(l.goals) ? l.goals.filter(_isObj) : [];
  // The place it was in (places.js); older entries have none.
  if (l.place != null && !_wordId(l.place)) delete l.place;
  return true;
}
// One side of a real step, or a plan still waiting: ids, three-way answers, a
// 0–10 number and the player's own short words. Anything else is dropped.
function _cleanSaid(p) {
  if (!_isObj(p)) return null;
  const out = {};
  if (p.fear === null || _wordId(p.fear)) out.fear = p.fear;
  for (const f of ["cope", "happened"]) if (_said(p[f])) out[f] = p[f];
  for (const f of ["text", "note"]) if (typeof p[f] === "string" && p[f].trim()) out[f] = p[f].trim().slice(0, 140);
  const g = _num(p.guess), ts = _num(p.ts);
  if (g != null) out.guess = Math.max(0, Math.min(10, Math.round(g)));
  if (ts != null) out.ts = ts;
  return Object.keys(out).length ? out : null;
}
function _cleanPlans(list) {
  const by = new Map();
  for (const p of list) { const step = _num(p && p.step), said = _cleanSaid(p); if (step != null && said) by.set(step, { step, ...said }); }
  return [...by.values()];
}
function _cleanWorldstep(w) {
  const step = _num(w.step);
  if (step == null) return false;
  w.step = step;
  // What was said before and after (real-steps.js); older records have neither.
  if (w.before != null && !(w.before = _cleanSaid(w.before))) delete w.before;
  if (w.after != null && !(w.after = _cleanSaid(w.after))) delete w.after;
  if (w.suds != null) { const n = _num(w.suds); if (n == null) delete w.suds; else w.suds = n; }
  if (w.ts != null) { const n = _num(w.ts); if (n == null) delete w.ts; else w.ts = n; }
  return true;
}
function _cleanCheck(c) {
  c.scores = Array.isArray(c.scores) ? c.scores.map(_num).filter((n) => n != null) : [];
  const total = _num(c.total);
  c.total = total == null ? c.scores.reduce((s, v) => s + v, 0) : total;
  if (c.ts != null) { const n = _num(c.ts); if (n == null) delete c.ts; else c.ts = n; }
  return true;
}
// The safety check's answers (safety.js): known ones only, each once, and how
// it was left. Anything else, and an answer to nothing, is dropped.
function _cleanCare(c) {
  if (!_isObj(c)) return null;
  const a = Array.isArray(c.a) ? ["faint", "trauma", "panic", "seizure"].filter((id) => c.a.includes(id)) : [];
  const said = a.length ? "some" : c.said === "none" || c.said === "skip" ? c.said : "";
  const n = Math.max(0, Math.min(9, Math.round(_num(c.n) || 0)));
  return said || n ? { a, said, n } : null;
}
function _cleanSlice(s) {
  if (!_isObj(s)) return null;
  s.progress = _cleanProgress(s.progress);
  s.log = Array.isArray(s.log) ? s.log.filter(_cleanEntry) : [];
  // A number, not a numeric string: "50" + 10 used to make 5010 courage.
  if (s.courage != null) s.courage = _num(s.courage) || 0;
  if (s.goals != null && !_isObj(s.goals)) s.goals = {};
  for (const k of Object.keys(s.goals || {})) {
    const g = s.goals[k], rung = _isObj(g) ? _num(g.targetRung) : null, week = _isObj(g) ? _num(g.perWeek) : null;
    if (!_fearKey(k) || rung == null || week == null) { delete s.goals[k]; continue; }
    g.targetRung = Math.max(0, Math.min(99, Math.round(rung))); g.perWeek = Math.max(1, Math.min(7, Math.round(week)));
  }
  // Ids are strings; a null in either list drew as a blank card.
  if (s.sparks != null) s.sparks = Array.isArray(s.sparks) ? s.sparks.filter((x) => typeof x === "string") : [];
  if (s.milestones != null) s.milestones = Array.isArray(s.milestones) ? s.milestones.filter((x) => typeof x === "string") : [];
  if (s.worldsteps != null) s.worldsteps = _cleanArrMap(s.worldsteps, _cleanWorldstep);
  if (s.evidence != null) s.evidence = _cleanArrMap(s.evidence);
  if (s.stepPlans != null) { s.stepPlans = _cleanArrMap(s.stepPlans); for (const k of Object.keys(s.stepPlans)) s.stepPlans[k] = _cleanPlans(s.stepPlans[k]); }
  if (s.checks != null) s.checks = _cleanArrMap(s.checks, _cleanCheck);
  if (s.story != null && !_isObj(s.story)) delete s.story;
  if (s.primer != null && !_isObj(s.primer)) delete s.primer;
  // The valley (valley.js): counts, today's lists and how far the story is.
  if (s.valley != null) {
    const v = _isObj(s.valley) ? s.valley : {}, int = (x, m) => Math.max(0, Math.min(m, Math.floor(_num(x) || 0))), r = {};
    for (const id of ["water", "post", "lamps", "bells", "tins", "tea", "sheep", "photos"]) if (_isObj(v.runs) && int(v.runs[id], 1e6)) r[id] = int(v.runs[id], 1e6);
    s.valley = { runs: r, day: int(v.day, 1e8), did: Array.isArray(v.did) ? v.did.filter((x) => typeof x === "string").slice(0, 8) : [], got: Array.isArray(v.got) ? v.got.filter((x) => typeof x === "number").slice(0, 3) : [],
      step: int(v.step, 12), at: int(v.at, 1e7), on: int(v.on, 1e8), ask: v.ask ? 1 : 0, marbles: int(v.marbles, 1e6) };
  }
  // Walks with somebody from the valley (walk.js).
  if (s.walks != null) {
    const int = (x, m) => Math.max(0, Math.min(m, Math.floor(_num(x) || 0))), w = {};
    for (const who of ["nima", "leyla"]) { const v = _isObj(s.walks) && _isObj(s.walks[who]) ? s.walks[who] : null; if (v && int(v.n, 1e6)) w[who] = { n: int(v.n, 1e6), day: int(v.day, 1e8), note: int(v.note, 3) }; }
    if (Object.keys(w).length) s.walks = w; else delete s.walks;
  }
  // The spider notebook (spider-notes.js).
  if (s.spiders != null) {
    const v = _isObj(s.spiders) ? s.spiders : {}, uniq = (a) => [...new Set(a)];
    s.spiders = { notes: Array.isArray(v.notes) ? uniq(v.notes.filter((x) => typeof x === "string" && /^[a-z]{2,8}$/.test(x))).slice(0, 10) : [], jobs: Array.isArray(v.jobs) ? uniq(v.jobs.filter((x) => Number.isInteger(x) && x >= 0 && x < 5)) : [] };
  }
  if (s.care != null && !(s.care = _cleanCare(s.care))) delete s.care;
  if (s.places != null) { if (!_isObj(s.places)) delete s.places; else for (const k of Object.keys(s.places)) if (!_wordId(s.places[k])) delete s.places[k]; }
  return s;
}
function sanitizeState(raw) {
  const s = _cleanSlice(_isObj(raw) ? raw : {}) || {};
  for (const k of Object.keys(s)) if (!_safeKey(k)) delete s[k];
  if (s.courage == null) s.courage = 0;
  if (s.byCharacter != null) {
    if (!_isObj(s.byCharacter)) s.byCharacter = {};
    for (const id of Object.keys(s.byCharacter)) {
      // A traveler id that names an inherited member ("__proto__",
      // "constructor") can't be looked up as data: drop it.
      if (!_safeKey(id)) { delete s.byCharacter[id]; continue; }
      const c = _cleanSlice(s.byCharacter[id]);
      if (c) s.byCharacter[id] = c; else delete s.byCharacter[id];
    }
  }
  return s;
}
// saveState swallows storage errors (Safari Private Mode rejects writes
// past a tiny quota — without the catch, the whole render thread can throw
// when persisting after a session).
function saveState() {
  try { localStorage.setItem(STATE_KEY, JSON.stringify(persistableState())); }
  catch { warnSaveFailed(); }
}
// What goes to storage (and into a backup, less the safety answers: safety.js,
// stateForExport). Once state is per-traveler the root
// progress/log are only aliases of the active traveler's slice: writing them
// out kept a second copy of one traveler's history at the root (the copy a new
// traveler used to start from) and doubled the save.
function persistableState() {
  return state._charScoped ? Object.assign({}, state, { progress: {}, log: [] }) : state;
}
// A full or blocked store used to drop sessions without a word. Say so once
// per page-load, with the way out (a backup file keeps what's in memory).
let _saveWarned = false;
function warnSaveFailed() {
  if (_saveWarned || typeof document === "undefined" || !document.body) return;
  _saveWarned = true;
  const el = document.createElement("div");
  el.className = "save-warn";
  el.setAttribute("role", "alert");
  el.innerHTML = `<span>${t("save.fail", "This device didn't save your last change — its storage is full or blocked. Save a backup now so nothing is lost.")}</span>
    <button class="btn-primary" type="button">${t("save.backup", "Save a backup")}</button>
    <button class="btn-ghost" type="button" aria-label="${t("save.dismiss", "Dismiss")}">✕</button>`;
  const [b1, b2] = el.querySelectorAll("button");
  b1.onclick = () => { try { exportData(); } catch {} el.remove(); };
  b2.onclick = () => el.remove();
  document.body.appendChild(el);
}
// Another tab of the game wrote: take its data as ours, or the next save
// here would write this tab's stale copy over it (two tabs used to erase
// each other's sessions). Pages with nothing typed into them redraw.
window.addEventListener("storage", (e) => {
  if (e.storageArea !== localStorage) return;
  if (e.key !== null && e.key !== STATE_KEY && e.key !== "fobia.characters.v2" && e.key !== "fobia.activeCharacter.v1") return;
  state = loadState();
  try { activateCharacterState(); } catch {}
  try {
    const r = parseRoute(location.hash);
    if (["select", "ladder", "insights", "report", "profiles", "phobia-progress", "journal", "story", "threshold"].includes(r.view)) render(r.view, r.params);
  } catch {}
});

function getProgress(phobiaKey) {
  return state.progress[phobiaKey] || { highestCompleted: -1 };
}
// ---------- Courage Points ----------
// A simple gamification XP value: each rung completion grants points scaled
// by difficulty (10 + 5 × levelIdx), with a 2× bonus the FIRST time the
// user clears a particular rung. Total displays in the header so the user
// has a tangible "I'm growing" number.
function awardCourage(points, reason) {
  if (!Number.isFinite(points) || points <= 0) return;
  const cs = activeCharSlice();
  const before = cs.courage || 0;
  cs.courage = before + Math.round(points);
  saveState();
  // Rank-up: crossing a threshold is a named moment, not just a bigger number.
  try {
    const rBefore = courageRank(before), rAfter = courageRank(cs.courage);
    if (rAfter.idx > rBefore.idx) {
      const show = () => showAchievement(tf("ach.rankUp", "Rank up — {title}", { title: rAfter.title }), tf("ach.rankUpP", "The valley knows your name now. ({n} courage)", { n: cs.courage }), rAfter.icon, "rank");
      if (window.__achSink) show(); else setTimeout(show, 900);
    }
  } catch {}
  // Re-render the header courage badge if visible
  try {
    const badge = document.getElementById("courageBadge");
    if (badge) {
      badge.textContent = `⚡ ${fnum(cs.courage)}`;
      badge.classList.add("pop");
      setTimeout(() => badge.classList.remove("pop"), 600);
    }
  } catch {}
  if (reason && window.PhobiaFX && window.PhobiaFX.contextPrompt) {
    // Light, non-intrusive notification — only when the courage gain is
    // big enough to celebrate, and never over a live trial (the header badge
    // above already popped; the Complete screen totals it).
    if (points >= 20 && !document.querySelector(".exposure-panel #stage")) {
      try { window.PhobiaFX.contextPrompt(tf("courage.gain", "+{n} courage · {why}", { n: Math.round(points), why: reason }), 2800); } catch {}
    }
  }
}
function getCourage() { return activeCharSlice().courage || 0; }

// ---------- Trial stars ----------
// Three per trial (the coach's three goals). A trial's stars are its best
// attempt; sessions from before stars existed count a finished hold as the
// one star it would have been.
function entryStars(l) {
  if (typeof l.stars === "number") return l.stars;
  return l.finished ? 1 : 0;
}
function bestStars(phobiaKey, levelIdx) {
  let b = -1;   // -1: never played
  for (const l of state.log) if (l.phobia === phobiaKey && l.level === levelIdx) b = Math.max(b, entryStars(l));
  return b;
}
// "One step further" (the coach's dare): taken at least once on this trial.
// It turns the trial's flame gold and is never needed for anything.
function hasDare(phobiaKey, levelIdx) {
  return state.log.some((l) => l.phobia === phobiaKey && l.level === levelIdx && l.dare);
}
// The goals of the best attempt — so "replay for ★★★" can name what's left.
function bestStarGoals(phobiaKey, levelIdx) {
  let best = null, bs = -1;
  for (const l of state.log) {
    if (l.phobia !== phobiaKey || l.level !== levelIdx || !Array.isArray(l.goals)) continue;
    const s = entryStars(l);
    if (s >= bs) { bs = s; best = l.goals; }
  }
  return best;
}
// Whether this very trial has been finished (highestCompleted only says how
// far up somebody has been).
function hasFinished(phobiaKey, levelIdx) { return state.log.some((l) => l.phobia === phobiaKey && l.level === levelIdx && l.finished !== false); }
// Which trials were really done, and how many: somebody may start at the last
// one, and the easier ones then stay open. (A save with progress but no log
// at all is taken at its word.)
function trialDone(phobiaKey, i) {
  return hasFinished(phobiaKey, i) || (i <= getProgress(phobiaKey).highestCompleted && !state.log.some((l) => l.phobia === phobiaKey));
}
function trialsDone(phobiaKey) { return PHOBIAS[phobiaKey].levels.filter((_, i) => trialDone(phobiaKey, i)).length; }
function realmStars(phobiaKey) {
  const n = (PHOBIAS[phobiaKey] && PHOBIAS[phobiaKey].levels.length) || 5;
  let s = 0;
  for (let i = 0; i < n; i++) s += Math.max(0, bestStars(phobiaKey, i));
  return { stars: s, total: n * 3 };
}
function starsHTML(n, total = 3, cls = "") {
  return `<span class="stars ${cls}" aria-label="${escapeHtml(tf("stars.aria", "{n} of {m} stars", { n: Math.max(0, n), m: total }))}">${
    Array.from({ length: total }, (_, i) => `<i class="${i < n ? "on" : ""}">★</i>`).join("")}</span>`;
}

// ---------- Rounds, visits and coming back ----------
// One go at a trial is a round. Rounds close together are one visit, by the
// clock and not the calendar: a late evening doesn't split in two at midnight.
// Fears ease with repeats, a few close together and then again on other days.
// All of this only reads the log and suggests. It locks nothing, takes nothing
// away, and pays the same whatever the ratings were.
const VISIT_GAP_MS = 3 * 36e5;
const ROUNDS_ENOUGH = 3;   // finished rounds of one trial that make a good visit
function sittings() {
  const out = [];
  let prev = null;
  for (const l of state.log) {
    if (prev == null || Math.abs(l.ts - prev) > VISIT_GAP_MS) out.push([]);
    out[out.length - 1].push(l);
    prev = l.ts;
  }
  return out;
}
// A trial's rounds, grouped by visit, oldest first. A number from one place is
// not set against a number from another: a new place often brings some fear
// back, and that says nothing about the practice. So anything that compares
// rounds or visits asks for one place (places.js); without `place`, all of it.
function trialVisits(phobiaKey, levelIdx, place) {
  return sittings().map((s) => s.filter((l) => l.phobia === phobiaKey && l.level === levelIdx && (!place || placeOfEntry(l) === place))).filter((s) => s.length);
}
// The last visit's rounds, in the place the last of them was in.
function lastRounds(phobiaKey, levelIdx) {
  const v = trialVisits(phobiaKey, levelIdx).pop() || [], end = v[v.length - 1];
  return end ? v.filter((l) => placeOfEntry(l) === placeOfEntry(end)) : [];
}
// The round about to start in the chosen place: 1 on a new visit.
function roundNow(phobiaKey, levelIdx) {
  const s = sittings().pop(), here = placeNow(phobiaKey);
  if (!s || Math.abs(Date.now() - s[s.length - 1].ts) > VISIT_GAP_MS) return 1;
  return s.filter((l) => l.phobia === phobiaKey && l.level === levelIdx && placeOfEntry(l) === here).length + 1;
}
// What the player said a round was at its worst, or null. Older sessions may
// hold only the "right now" number a page asked for afterwards: that answers
// another question, so it is not used here (feltFor falls back on it).
function roundFear(l) {
  const whole = (n) => Math.max(0, Math.min(10, Math.round(n)));
  if (Number.isFinite(l.peak)) return whole(l.peak);
  const felt = (l.ev && Array.isArray(l.ev.felt) ? l.ev.felt : []).map((f) => f && f.v).filter(Number.isFinite);
  return felt.length ? whole(Math.max(...felt)) : null;
}

// When to come back to a realm: the next day at first, then a little longer
// each time, as the days add up. A break of three weeks starts it over.
const BACK_GAPS = [1, 2, 3, 5, 7, 14];
function dayStart(ts) { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }
function daysBetween(a, b) { return Math.round((b - a) / 864e5); }   // of two day starts (a clock change is an hour, not a day)
// The days of practice, oldest first. A visit belongs to the day it began: a
// late evening that runs past midnight is one day, not two.
function daysPractised(phobiaKey) {
  const today = dayStart(Date.now());
  const days = new Set();
  for (const s of sittings()) {
    if (phobiaKey && !s.some((l) => l.phobia === phobiaKey)) continue;
    const l = s.find((l) => { const d = dayStart(l.ts); return d > 0 && d <= today; });   // (an impossible date is NaN, and fails both)
    if (l) days.add(dayStart(l.ts));
  }
  return [...days].sort((a, b) => a - b);
}
// Days since the last of them: 0 while that visit is still going, even just
// past midnight; null before the first.
function daysSince(phobiaKey) {
  const last = daysPractised(phobiaKey).pop();
  if (last == null) return null;
  const going = state.log.some((l) => (!phobiaKey || l.phobia === phobiaKey) && Math.abs(Date.now() - l.ts) <= VISIT_GAP_MS);
  return going ? 0 : daysBetween(last, dayStart(Date.now()));
}
// { state, since, wait, level }: practised "today"; "early" (a longer gap would
// do more, in `wait` days); "due"; or "long" ago. `level` is a trial they have
// already finished, to start with: the last one, or a step below after a break.
function comeBack(phobiaKey) {
  const days = daysPractised(phobiaKey), p = PHOBIAS[phobiaKey];
  if (!days.length || !p) return null;
  let run = 1;
  for (let i = days.length - 1; i > 0 && daysBetween(days[i - 1], days[i]) <= 21; i--) run++;
  const gap = BACK_GAPS[Math.min(run, BACK_GAPS.length) - 1];
  const since = daysSince(phobiaKey);
  const state_ = since < 1 ? "today" : since < gap ? "early" : since < gap + 10 ? "due" : "long";
  const last = [...state.log].reverse().find((l) => l.phobia === phobiaKey && l.finished !== false && p.levels[l.level]);
  const level = !last ? null : state_ === "long" ? Math.max(0, last.level - 1) : last.level;
  return { state: state_, since, wait: Math.max(1, gap - since), level };
}
// The one realm home speaks about: where they were last, unless that one is
// resting and another they've walked is ready.
function comeBackKey() {
  const seen = [];
  for (let i = state.log.length - 1; i >= 0; i--) {
    const k = state.log[i].phobia;
    if (!seen.includes(k) && isPhobiaKey(k) && realmOpen(k) && comeBack(k)) seen.push(k);
  }
  const here = seen[0];
  if (!here || comeBack(here).state !== "early") return here || null;
  return seen.find((k) => comeBack(k).state === "due") || here;
}
function inDaysText(n) {
  return n <= 1 ? t("when.1", "tomorrow") : n < 7 ? tf("when.n", "in {n} days", { n })
    : n < 14 ? t("when.week", "in about a week") : t("when.weeks", "in about two weeks");
}
function agoText(n) {
  return n < 1 ? t("ago.0", "today") : n === 1 ? t("ago.1", "yesterday") : n < 14 ? tf("ago.n", "{n} days ago", { n })
    : n < 60 ? tf("ago.w", "{n} weeks ago", { n: Math.round(n / 7) }) : tf("ago.m", "{n} months ago", { n: Math.round(n / 30) });
}

let lastAward = null;   // {points, milestones[], badges[], key, ts} — surfaced on the Complete screen
// Finishing a trial used to fire its achievements as toasts — "First rung
// climbed", the milestone, a rank-up, "Held the line" — stacked over the
// Complete screen, covering its buttons, saying what the screen already
// says. While a trial is being recorded they collect here instead, and the
// Complete screen shows them in its own reward row.
function markCompleted(...args) {
  const sink = [];
  window.__achSink = sink;
  try { return recordCompletion(...args); }
  finally {
    window.__achSink = null;
    // Milestones the scene itself noticed ("First pet") were held back during
    // the trial — and so were page toasts (experiment rank-ups): both join here.
    const held = (window.__stageMilestones || []).concat((window.__trialToasts || []).map((b) => `${b.icon} ${b.title}`));
    window.__stageMilestones = null; window.__trialToasts = null;
    if (lastAward) lastAward.badges = sink.filter((b) => b.kind === "trial").map((b) => `${b.icon} ${b.title}`).concat(held);
  }
}
function recordCompletion(phobiaKey, levelIdx, peak, outcome, extra) {
  const p = getProgress(phobiaKey);
  // Ladder honesty: the marker only advances on a real finish. An early exit
  // is logged (and still earns), but doesn't tick the ladder — otherwise
  // "clicked continue at second two" and "held the full time" read the same.
  const outcomeOk = !!(outcome && outcome.phobia === phobiaKey && outcome.level === levelIdx);
  const finished = outcomeOk && outcome.finished !== false;
  const wasNew = finished && levelIdx > p.highestCompleted;
  // Daily ember: the FIRST finished trial each day earns a small bonus —
  // a daily-quest loop that rewards showing up, checked BEFORE this session
  // is pushed to the log.
  const newDare = !!(extra && extra.dare) && !hasDare(phobiaKey, levelIdx);
  const firstToday = finished && !state.log.some(l => l.finished !== false && isSameLocalDay(l.ts));
  // The trial's best stars BEFORE this attempt — new stars pay a bonus.
  const prevBest = Math.max(0, bestStars(phobiaKey, levelIdx));
  if (finished) p.highestCompleted = Math.max(p.highestCompleted, levelIdx);
  state.progress[phobiaKey] = p;
  // The conditions this rung was practised in. Varied-context practice is what
  // generalises, so it belongs in the record next to the numbers.
  let ctxLabel = null, ctxKey = null;
  try {
    const c = window.Scene3D && window.Scene3D.currentContext
      && window.Scene3D.currentContext(phobiaKey, levelIdx);
    if (c) { ctxLabel = c.label; ctxKey = c.hour + "/" + c.weather; }
  } catch {}
  const entry = Object.assign({
    phobia: phobiaKey, level: levelIdx, peak, ts: Date.now(),
    heldSec: outcomeOk ? outcome.heldSec : null,
    minHold: outcomeOk ? outcome.minHold : null,
    finished: outcomeOk ? !!outcome.finished : false,
    ctx: ctxKey, ctxLabel,
  }, extra || {});
  // Where it happened: the place the trial opened in, not one picked since.
  const where = (outcomeOk && outcome.place) || placeNow(phobiaKey);
  if (where) entry.place = where;
  state.log.push(entry);
  saveState();
  // ---- Courage Points award ----
  // Base 10 + 5 per difficulty rung. 2× bonus for first-time clears; early
  // exits earn half — leaving is allowed and never punished, just distinct.
  const basePoints = 10 + 5 * levelIdx;
  const isFirstTime = wasNew;
  const points = Math.round((isFirstTime ? basePoints * 2 : basePoints) * (finished ? 1 : 0.5));
  const courageBefore = getCourage();
  awardCourage(points, finished ? (isFirstTime ? t("courage.first", "first time") : t("courage.well", "well done")) : t("courage.showed", "you showed up"));
  if (firstToday) awardCourage(15, t("courage.ember", "daily ember"));
  // Stars beyond this trial's old best: +5 each. A replay that earns the
  // star you missed pays — coming back is the point.
  const stars = entryStars(entry);
  const newStars = Math.max(0, stars - prevBest);
  if (newStars) awardCourage(5 * newStars, t("courage.stars", "new stars"));
  if (newDare) awardCourage(10, t("courage.dare", "one step further"));
  // Check for newly-unlocked milestones (after the log push so they see this entry)
  const newMilestones = checkMilestones() || [];
  // Stash the concrete reward so the Complete screen can surface it at the peak
  // motivation moment (the +courage prompt only shows in-scene and only >=20).
  lastAward = {
    points,
    milestones: newMilestones.map(m => m.title),
    key: `${phobiaKey}.${levelIdx}`,
    ts: Date.now(),
    // Spark of Wisdom: one psychoeducation card per FINISHED trial, dealt in
    // teaching order. Early exits still earn courage but not a card — the
    // card celebrates a completed hold, and the deck is finite.
    spark: finished ? (awardSpark()?.id || null) : null,
    daily: firstToday,
    advanced: wasNew,
    stars, prevBest, starBonus: 5 * newStars,
    dareBonus: newDare ? 10 : 0,
    courageBefore, courageAfter: getCourage(),
  };
  // Award an achievement toast for first-time completions
  if (wasNew) {
    const phobia = PHOBIAS[phobiaKey];
    const isLast = levelIdx === phobia.levels.length - 1;
    if (isLast && !phobia.levels.every((_, i) => hasFinished(phobiaKey, i))) {
      // (Somebody who went straight to it did one trial, not five.)
      showAchievement(t("ach.straight", "The full simulation"), tf("ach.straightP", "You went straight to the hardest trial of {fear}, and stayed.", { fear: phLabel(phobiaKey) }), "🪜", "trial");
    } else if (isLast) {
      showAchievement(t("ach.ladder", "All five trials"), tf("ach.ladderP", "You walked all 5 trials of {fear}.", { fear: phLabel(phobiaKey) }), "🪜", "trial");
    } else if (levelIdx === 0) {
      showAchievement(t("ach.first", "First trial done"), tf("ach.firstP", "You started {fear}.", { fear: phLabel(phobiaKey) }), "🌱", "trial");
    } else if (levelIdx === Math.floor(phobia.levels.length / 2)) {
      showAchievement(t("ach.half", "Halfway there"), tf("ach.halfP", "Trial {n} on {fear}.", { n: levelIdx + 1, fear: phLabel(phobiaKey) }), "🚩", "trial");
    }
  }
  // Award a brave-face if anxiety was high but you stayed (a full hold —
  // the badge would ring false on an early exit)
  const end = endFear(entry);
  if (finished && end >= 7) showAchievement(t("ach.held", "Held the line"), tf("ach.heldP", "Anxiety {n}/10 and you stayed.", { n: end }), "🫁", "trial");
}

// ---------- Progress milestones ----------
// Auto-detected achievements that unlock as the user makes progress. Each one
// fires once. Stored in state.byCharacter[id].milestones so they're per-character.
const MILESTONES = [
  { id: "first_session",  title: "First session",      icon: "🌱",
    desc: "You started. That is the hardest part of all.",
    check: () => state.log.length >= 1 },
  { id: "rung_3",         title: "Halfway up",          icon: "🚩",
    desc: "Reached the third trial of a fear.",
    check: () => Object.values(state.progress).some(p => p.highestCompleted >= 2) },
  // Retired: it paid for a low rating, and a rating is only useful while
  // nothing hangs on it. Whoever has it keeps it; nobody else is shown it.
  { id: "low_on_high",    title: "Low fear in a hard trial", icon: "🧘", retired: true,
    desc: "Felt 4 or less in trial 4 or 5.",
    check: () => false },
  { id: "three_rounds",   title: "Three rounds",         icon: "🔁",
    desc: "Went into the same trial three times in one visit.",
    check: () => sittings().some((s) => { const n = {}; return s.some((l) => l.finished !== false && (n[`${l.phobia}.${l.level}`] = (n[`${l.phobia}.${l.level}`] || 0) + 1) >= ROUNDS_ENOUGH); }) },
  { id: "first_journal",  title: "Reflective journaler", icon: "📓",
    desc: "Wrote a journal note on a session.",
    check: () => state.log.some(l => l.note) },
  { id: "ladder_complete",title: "All five trials",     icon: "🪜",
    desc: "Walked every trial of a fear.",
    check: () => Object.entries(PHOBIAS).some(([k, p]) =>
      state.progress[k] && state.progress[k].highestCompleted >= p.levels.length - 1) },
  { id: "custom_ladder",  title: "Architect",            icon: "🛠",
    desc: "Built your own custom ladder.",
    check: () => Object.keys(loadCustomPhobias()).length > 0 },
  { id: "three_phobias",  title: "Multi-fear practice",  icon: "🌐",
    desc: "Worked on three different fears.",
    check: () => Object.keys(state.progress).filter(k => state.progress[k].highestCompleted >= 0).length >= 3 },
  { id: "first_worldstep", title: "Out of the valley",   icon: "🌍",
    desc: "Took your first real-world step. The game was practice — this was the point.",
    check: () => worldstepCount() >= 1 },
  { id: "five_worldsteps", title: "Walking the real path", icon: "🥾",
    desc: "Five real-world steps faced outside the game.",
    check: () => worldstepCount() >= 5 },
  // Days, not a run of them: the gaps between visits are part of the practice.
  { id: "streak_7",       title: "Seven days of practice", icon: "🔥",
    desc: "Practised on seven different days.",
    check: () => daysPractised().length >= 7 },
  // Retired too: it paid for guessing right.
  { id: "good_predictor", title: "Steady predictor",     icon: "🎯", retired: true,
    desc: "Average over-prediction below 1 — you read your body well.",
    check: () => false },
];
// Titles and descriptions read through ms.<id>.title|desc at use time, so
// every consumer (toast, complete page, insights) follows the language.
MILESTONES.forEach((m) => {
  const title = m.title, desc = m.desc;
  Object.defineProperty(m, "title", { get: () => t(`ms.${m.id}.title`, title) });
  Object.defineProperty(m, "desc", { get: () => t(`ms.${m.id}.desc`, desc) });
});
// The ones to draw: a retired one only for whoever earned it.
function shownMilestones() { const got = unlockedMilestones(); return MILESTONES.filter((m) => !m.retired || got.includes(m.id)); }
function unlockedMilestones() {
  const cs = state.byCharacter || {};
  const id = (window.Character && window.Character.activeCharacterId()) || "default";
  cs[id] = cs[id] || { progress: {}, log: [] };
  if (!Array.isArray(cs[id].milestones)) cs[id].milestones = [];
  return cs[id].milestones;
}
function setUnlockedMilestones(arr) {
  const cs = state.byCharacter || {};
  const id = (window.Character && window.Character.activeCharacterId()) || "default";
  cs[id].milestones = arr;
}
function checkMilestones() {
  const already = unlockedMilestones();
  const newlyUnlocked = [];
  for (const m of MILESTONES) {
    if (already.includes(m.id)) continue;
    try {
      if (m.check()) {
        already.push(m.id);
        newlyUnlocked.push(m);
      }
    } catch {}
  }
  if (newlyUnlocked.length) {
    setUnlockedMilestones(already);
    saveState();
    // Show toasts for each
    newlyUnlocked.forEach((m) => showAchievement(m.title, m.desc, m.icon, "milestone"));
  }
  return newlyUnlocked;
}

// The Mirror modal: five 0–4 items answered about real life. On submit it
// shows the score + band + delta vs baseline inline, then re-renders the
// current view so chips update. `at` tags the stage: baseline | mid | post |
// manual — the report charts these over time.
// ---------- Self-check quiz (the topic-interested visitor's front door) ----
// A 60-second screener that needs no character and no commitment: pick the
// fear, answer the Mirror's five questions about real life, get a severity
// band plus the matching realm and its first real-world steps. The answers
// seed that realm's Mirror baseline, so a visitor who later becomes a
// traveler starts with their history already begun.
function viewQuiz() {
  // "Not sure which fear?" used to open with … a fear picker. It opens with
  // nine everyday moments instead; the loudest one names the realm to start
  // in, and the five-question Mirror for it is one tap from there.
  const moments = {
    dogs: t("quiz.m.dogs", "A dog off its lead trots toward you on the pavement"),
    spiders: t("quiz.m.spiders", "A big spider is on the wall above your bed"),
    snakes: t("quiz.m.snakes", "Someone says there's a snake in the long grass ahead"),
    heights: t("quiz.m.heights", "You're on a glass-sided balcony, ten floors up"),
    dark: t("quiz.m.dark", "The power cuts out and the house goes pitch black"),
    enclosed: t("quiz.m.enclosed", "A crowded lift stops between floors"),
    needles: t("quiz.m.needles", "A nurse says, “We'll just take a little blood”"),
    flying: t("quiz.m.flying", "The plane drops, and the belt sign comes on"),
    water: t("quiz.m.water", "You're swimming, and you can't see the bottom any more"),
  };
  const lv = [t("quiz.l0", "Fine"), t("quiz.l1", "Uneasy"), t("quiz.l2", "I'd avoid it"), t("quiz.l3", "I couldn't")];
  const rows = FEATURED.filter((k) => PHOBIAS[k] && moments[k]).map((k) => `
      <div class="quiz-moment" data-phobia="${k}">
        <p id="qm-${k}">${escapeHtml(moments[k])}</p>
        <div class="quiz-lv" role="radiogroup" aria-labelledby="qm-${k}">
          ${lv.map((x, i) => `<button type="button" class="quiz-lv-b" role="radio" aria-checked="false" data-action="quiz-rate" data-phobia="${k}" data-v="${i}">${escapeHtml(x)}</button>`).join("")}
        </div>
      </div>`).join("");
  return `
    <div class="page quiz-panel">
      ${pageHeadHTML(t("quiz.h2b", "How would each of these feel?"), t("quiz.p4", "Nine everyday moments, one tap each. The one that hits hardest is a good place to start. It isn't a diagnosis, and nothing leaves this device."))}
      <div class="quiz-moments">${rows}</div>
      <div class="quiz-result" id="quizResult" hidden></div>
      <button type="button" class="page-skip" data-action="go-home">${t("quiz.skip2", "Skip this")}</button>
    </div>`;
}
// One answer per moment; once all are in, name the loudest (ties: the first
// in the valley's order) and offer its first trial and its Mirror.
function quizRate(btn) {
  const row = btn && btn.closest(".quiz-moment");
  if (!row) return;
  row.querySelectorAll(".quiz-lv-b").forEach((b) => {
    const on = b === btn;
    b.classList.toggle("on", on);
    b.setAttribute("aria-checked", on ? "true" : "false");
  });
  row.dataset.v = btn.dataset.v;
  const all = [...document.querySelectorAll(".quiz-moment")];
  const out = document.getElementById("quizResult");
  if (!out || all.some((r) => r.dataset.v == null)) return;
  let best = null;
  all.forEach((r) => { if (!best || +r.dataset.v > +best.dataset.v) best = r; });
  const k = best.dataset.phobia;
  const realm = realmOf(k);
  out.innerHTML = +best.dataset.v === 0
    ? `<p>${t("quiz.none2", "None of these bothers you much. Every realm is open if you'd like to look around.")}</p>
       <div class="actions"><button class="btn-primary" data-action="go-home">${t("quiz.valley2", "See the whole valley")}</button></div>`
    : `<p>${tf("quiz.start2", "Start with <strong>{fear}</strong>, in {realm}.", { fear: escapeHtml(t(`phobia.${k}.label`, PHOBIAS[k].label)), realm: escapeHtml(realm.realmName) })}</p>
       <div class="actions">
         <button class="btn-primary" data-action="quick-start" data-phobia="${k}">${tf("quiz.enter", "Step into {realm}", { realm: escapeHtml(realm.realmName) })}</button>
         <button class="btn-ghost" data-action="quiz-pick" data-phobia="${k}">${t("quiz.mirror2", "Five questions about it first")}</button>
       </div>`;
  // Written after the page's buttons were wired: wire these (they were dead).
  try { wireActions(out, {}); } catch {}
  out.hidden = false;
  try { out.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch {}
}

// ---------- One-per-session discovery nudges ----------
// The features that keep people are the ones they never find: the fear curve,
// the evidence file, the printable report. One quiet signpost per page-load,
// each retiring forever once acted on, dismissed, or found unaided.
function nudgesDone() {
  try { const d = JSON.parse(localStorage.getItem("fobia.nudges.v1") || "[]"); return Array.isArray(d) ? d : []; } catch { return []; }
}
function markNudgeDone(id) {
  try {
    const d = nudgesDone();
    if (!d.includes(id)) { d.push(id); localStorage.setItem("fobia.nudges.v1", JSON.stringify(d)); }
  } catch {}
}

function openFearCheckModal(phobiaKey, at, mOpts = {}) {
  const p = PHOBIAS[phobiaKey];
  if (!p) return;
  const realm = realmOf(phobiaKey);
  const overlay = document.createElement("div");
  overlay.className = "goal-modal-overlay";
  // Numbers go through fnum: the modal is appended to <body>, outside the
  // #app that the Persian-digit pass rewrites.
  const items = FEAR_CHECK_ITEMS.map((it, i) => `
    <div class="fc-item" data-item="${i}">
      <p class="fc-q">${fnum(i + 1)}. ${escapeHtml(t(`mirror.q${i + 1}`, it.q))}</p>
      <div class="fc-scale" role="radiogroup" aria-label="${escapeHtml(t(`mirror.q${i + 1}`, it.q))}">
        ${FEAR_CHECK_SCALE.map((lab, v) => `
          <button type="button" class="fc-opt" data-v="${v}" role="radio" aria-checked="false" title="${t(`mirror.s${v}`, lab)}">
            <span class="fc-n">${fnum(v)}</span><span class="fc-lab">${t(`mirror.s${v}`, lab)}</span>
          </button>`).join("")}
      </div>
    </div>`).join("");
  overlay.innerHTML = `
    <div class="goal-modal fc-modal" role="dialog" aria-label="${t("fc.aria", "Fear check-in")}">
      <span class="bridge-invite-kicker">${escapeHtml(phLabel(phobiaKey))}</span>
      <h3>${t("mirror.modalTitle", "How is this fear in real life?")}</h3>
      <p>${t("mirror.modalP", "Five questions about your days, not the game. It's a self-check, not a diagnosis.")}</p>
      <div class="fc-items">${items}</div>
      <div class="fc-result" id="fcResult" hidden></div>
      <div class="actions">
        <button class="btn-ghost" id="fcCancel">${t("mirror.notNow", "Not now")}</button>
        <button class="btn-primary" id="fcSave" disabled>${t("mirror.save", "See my result")}</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const answers = new Array(FEAR_CHECK_ITEMS.length).fill(null);
  const saveBtn = overlay.querySelector("#fcSave");
  overlay.querySelectorAll(".fc-item").forEach((itemEl, i) => {
    itemEl.querySelectorAll(".fc-opt").forEach(btn => {
      btn.addEventListener("click", () => {
        answers[i] = parseInt(btn.dataset.v, 10);
        itemEl.querySelectorAll(".fc-opt").forEach(b => {
          b.classList.toggle("sel", b === btn);
          b.setAttribute("aria-checked", b === btn ? "true" : "false");
        });
        saveBtn.disabled = answers.some(v => v == null);
      });
    });
  });
  const close = () => overlay.remove();
  overlay.querySelector("#fcCancel").onclick = close;
  overlay.onclick = (e) => { if (e.target === overlay) close(); };
  saveBtn.onclick = () => {
    if (answers.some(v => v == null)) return;
    const baseline = getChecks(phobiaKey)[0] || null;
    const total = saveCheck(phobiaKey, answers.slice(), at);
    const band = fearCheckBand(total);
    const res = overlay.querySelector("#fcResult");
    let deltaLine = "";
    if (baseline && baseline.total !== total) {
      const d = total - baseline.total;
      deltaLine = d < 0
        ? `<p class="fc-delta down">${tf("mirror.gotQuieter", "{d} lower than the first time ({a} → {b}). That change happened in your life, not in the game.", { d: Math.abs(d), a: baseline.total, b: total })}</p>`
        : `<p class="fc-delta up">${tf("mirror.gotLouder", "{d} higher than the first time ({a} → {b}). Fear goes up and down. It isn't a failure.", { d, a: baseline.total, b: total })}</p>`;
    } else if (!baseline) {
      deltaLine = `<p class="fc-delta">${t("mirror.first", "This is your starting point. Take it again later to see what has changed.")}</p>`;
    }
    // Quiz mode: the score alone answers nothing — pair it with where to go.
    // The matching realm, the first real-world steps people actually use, and
    // (only when the fear reads loud) the see-a-clinician line.
    let quizNext = "";
    if (mOpts.quiz) {
      // In Persian the steps are numbered ۱. ۲. ۳. from the right edge
      // (.quiz-steps pads only the left, and list markers default to 1. 2.).
      const steps = bridgeOf(phobiaKey).slice(0, 3).map((s) =>
        `<li>${escapeHtml(s.t)}</li>`).join("");
      const clinLine = band.tone === "hot"
        ? `<p class="fc-clin">${t("quiz.clin", "A fear this loud deserves real support: a trained clinician can pace exposure safely with you — and this self-check is a good conversation starter.")}</p>`
        : "";
      quizNext = `
        <div class="quiz-next">
          <p class="quiz-next-head">${tf("quiz.realm", "This fear lives in <strong>{realm}</strong> — {epithet}.", { realm: escapeHtml(realm.realmName), epithet: escapeHtml(realm.epithet) })}</p>
          <p class="quiz-next-sub">${t("quiz.steps", "The first real-world steps people use to face it:")}</p>
          <ol class="quiz-steps"${isRtl() ? ' style="list-style-type:persian;padding-inline:20px 0"' : ""}>${steps}</ol>
          ${clinLine}
          <div class="actions">
            <button class="btn-primary" id="quizEnter">${realmOpen(phobiaKey)
              ? tf("quiz.enter", "Step into {realm}", { realm: escapeHtml(realm.realmName) })
              : tf("quiz.enterSoon", "{realm} — opening soon", { realm: escapeHtml(realm.realmName) })}</button>
            <button class="btn-ghost" id="quizValley">${t("quiz.valley", "See all the realms")}</button>
          </div>
        </div>`;
    }
    res.innerHTML = `
      <div class="fc-score band-${band.tone}"><strong>${fnum(total)}</strong><span>${tf("mirror.outOf", "/ {max} — {band}", { max: 20, band: band.label })}</span></div>
      ${deltaLine}
      ${quizNext}`;
    res.hidden = false;
    if (mOpts.quiz) {
      const enter = res.querySelector("#quizEnter");
      // Straight to the realm's next trial gate (making a traveler if there
      // isn't one) — the same one-tap door the title screen's lanterns use.
      if (enter) enter.addEventListener("click", () => { close(); if (realmOpen(phobiaKey)) handleAction({ action: "quick-start", phobia: phobiaKey }, {}); else go("ladder", { phobia: phobiaKey }); });
      const valley = res.querySelector("#quizValley");
      if (valley) valley.addEventListener("click", () => { close(); go("select"); });
      // hide the questions so the result reads as its own page
      const itemsEl = overlay.querySelector(".fc-items");
      if (itemsEl) itemsEl.style.display = "none";
    }
    saveBtn.textContent = t("mirror.done", "Done");
    // The realm button above is the way on; Done only closes.
    if (mOpts.quiz) saveBtn.className = "btn-ghost";
    const card = overlay.querySelector(".fc-modal");
    if (card) card.scrollTop = mOpts.quiz ? 0 : card.scrollHeight;
    saveBtn.onclick = () => {
      close();
      const route = parseRoute(location.hash);
      render(route.view, route.params);
    };
    overlay.querySelector("#fcCancel").style.display = "none";
  };
}

// Modal dialog for setting / editing a per-phobia goal
function openGoalEditor(phobiaKey) {
  const p = PHOBIAS[phobiaKey]; if (!p) return;
  const existing = getGoal(phobiaKey) || { targetRung: Math.min(p.levels.length - 1, 2), perWeek: 3 };
  const overlay = document.createElement("div");
  overlay.className = "goal-modal-overlay";
  overlay.innerHTML = `
    <div class="goal-modal" role="dialog" aria-label="${escapeHtml(t("oath.aria", "Set a goal"))}">
      <h3>${tf("oath.h", "A goal for {realm}", { realm: escapeHtml(phLabel(phobiaKey)) })}</h3>
      <p class="small">${t("oath.private", "Only you see it. It shows on this realm's page.")}</p>
      <label>${t("oath.rung", "Reach trial")}
        <select id="goalRung">
          ${p.levels.map((lv, i) => `<option value="${i}" ${i === existing.targetRung ? "selected" : ""}>${tf("oath.rungOpt", "Trial {n} — {title}", { n: i + 1, title: escapeHtml(lvTitle(phobiaKey, i)) })}</option>`).join("")}
        </select>
      </label>
      <label>${t("oath.perWeekL", "Sessions per week")}
        <select id="goalPerWeek">
          ${[1,2,3,4,5,6,7].map(n => `<option value="${n}" ${n === existing.perWeek ? "selected" : ""}>${fnum(n)}</option>`).join("")}
        </select>
      </label>
      <div class="actions">
        ${getGoal(phobiaKey) ? `<button class="btn-warn" id="goalDelete">${t("oath.remove", "Remove the goal")}</button>` : ""}
        <button class="btn-ghost" id="goalCancel">${t("oath.cancel", "Cancel")}</button>
        <button class="btn-primary" id="goalSave">${t("oath.save", "Set the goal")}</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  function close() { overlay.remove(); }
  overlay.addEventListener("click", e => { if (e.target === overlay) close(); });
  overlay.querySelector("#goalCancel").onclick = close;
  overlay.querySelector("#goalSave").onclick = () => {
    setGoal(phobiaKey, {
      targetRung: parseInt(overlay.querySelector("#goalRung").value, 10),
      perWeek: parseInt(overlay.querySelector("#goalPerWeek").value, 10),
    });
    close();
    go("ladder", { phobia: phobiaKey });
  };
  const del = overlay.querySelector("#goalDelete");
  if (del) del.onclick = () => {
    setGoal(phobiaKey, null);
    close();
    go("ladder", { phobia: phobiaKey });
  };
}

// ---------- Per-phobia goals ----------
// Stored as state.goals[phobiaKey] = { targetRung: 0..4, perWeek: 1..7 }
function getGoals() {
  return activeCharSlice().goals;
}
function getGoal(phobiaKey) { return getGoals()[phobiaKey] || null; }
function setGoal(phobiaKey, goal) {
  const g = activeCharSlice().goals;
  if (goal == null) delete g[phobiaKey];
  else g[phobiaKey] = goal;
  saveState();
}
function thisWeekSessions(phobiaKey) {
  const now = new Date();
  const sevenDaysAgo = now.getTime() - 7 * 86400000;
  return state.log.filter(l => l.phobia === phobiaKey && l.ts >= sevenDaysAgo).length;
}

// ---------- Achievement toast (game feel) ----------
// One at a time, never stacked. While a trial is being recorded they go to
// window.__achSink instead (see markCompleted) — the Complete screen shows
// them itself.
const _achQueue = [];
let _achShowing = false;
function showAchievement(title, desc, icon = "🏆", kind = "") {
  if (window.__achSink) { window.__achSink.push({ title, desc, icon, kind }); return; }
  // Mid-trial (an experiment's courage tipping a rank): hold it for the
  // Complete screen rather than sliding a toast over the scene.
  if (document.querySelector(".exposure-panel #stage")) { (window.__trialToasts = window.__trialToasts || []).push({ title, icon }); return; }
  _achQueue.push({ title, desc, icon });
  if (!_achShowing) nextAchievement();
}
function nextAchievement() {
  const a = _achQueue.shift();
  if (!a) { _achShowing = false; return; }
  _achShowing = true;
  const el = document.createElement("div");
  el.className = "achievement-toast";
  el.setAttribute("role", "status");
  el.innerHTML = `
    <span class="ach-icon">${a.icon}</span>
    <div class="ach-text">
      <strong>${a.title}</strong>
      <span>${a.desc}</span>
    </div>
  `;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add("show"));
  setTimeout(() => {
    el.classList.remove("show");
    setTimeout(() => { el.remove(); nextAchievement(); }, 350);
  }, 3600);
}
