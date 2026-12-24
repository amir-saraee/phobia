// ---------- Where a realm's trials happen ----------
// Four realms can be practised in two places: the one their story is told in
// (the first of each pair: the default, and what a log entry with no place
// means) and an everyday one, where the player may really meet the thing next.
// Same five trials, same rules, same stars. Only the room is another room.
//
// The rooms are src/3d/<id>.js, fetched when chosen (src/3d/places.js); their
// pictures are assets/art/<realm>-<id>.webp; their words are PLACE_TEXT below.
const REALM_PLACES = {
  spiders: ["cellar", "kitchen"],
  dogs: ["yard", "park"],
  needles: ["clinic", "dayclinic"],
  water: ["lake", "pool"],
};
// (Functions, not consts, where the saved state is read while files still load.)
function placesOf(phobiaKey) { return _ownKey(REALM_PLACES, phobiaKey) ? REALM_PLACES[phobiaKey] : []; }
function _ownKey(o, k) { return typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k); }
// The place the player has chosen for a realm: its id, or null where there is
// only one. Remembered with the traveler, and carried by their backup.
function placeNow(phobiaKey) {
  const all = placesOf(phobiaKey);
  if (!all.length) return null;
  let id = null;
  try { const p = activeCharSlice().places; id = p && _ownKey(p, phobiaKey) ? p[phobiaKey] : null; } catch {}
  return all.includes(id) ? id : all[0];
}
// Just the everyday one, or null: what the 3D side and the word table ask.
function everydayPlace(phobiaKey) {
  const id = placeNow(phobiaKey);
  return id && id !== placesOf(phobiaKey)[0] ? id : null;
}
function setPlace(phobiaKey, id) {
  if (!placesOf(phobiaKey).includes(id)) return false;
  const s = activeCharSlice();
  if (!_isObj(s.places)) s.places = {};
  s.places[phobiaKey] = id;
  saveState();
  return true;
}
// The place a logged trial was in. Sessions from before places existed have
// none, and were all in the realm's first.
function placeOfEntry(l) {
  const all = placesOf(l && l.phobia);
  return !all.length ? null : all.includes(l.place) ? l.place : all[0];
}
// "Old cellar", "Kitchen": the short name, for buttons, rows and the report.
// (`en`: in English whatever the page is in, for a report in English.)
const PLACE_NAMES = {
  cellar: "Old cellar", kitchen: "Kitchen", yard: "Meadow yard", park: "Park",
  clinic: "Late clinic", dayclinic: "Day clinic", lake: "Still lake", pool: "Swimming pool",
};
function placeName(id, en) { const n = PLACE_NAMES[id] || ""; return en ? n : t(`place.${id}`, n); }
// "in the kitchen", inside a sentence (its own string: grammar differs).
function placeIn(id) {
  return t(`place.in.${id}`, ({
    cellar: "in the cellar", kitchen: "in the kitchen", yard: "in the yard", park: "in the park",
    clinic: "in the late clinic", dayclinic: "in the day clinic", lake: "at the lake", pool: "at the pool",
  })[id] || "");
}
function placeLine(id) {
  return t(`place.line.${id}`, ({
    cellar: "Dark and old", kitchen: "Lived in, by day", yard: "Fenced in and overgrown", park: "Open grass, by day",
    clinic: "Small, late in the day", dayclinic: "Bright and modern", lake: "Black water, getting dark", pool: "Clear water, with a lifeguard",
  })[id] || "");
}
// Has this traveler practised a realm in more than one place? Then a row or a
// number needs to say which one it came from.
function placesMixed(entries) { return new Set((entries || []).map(placeOfEntry).filter(Boolean)).size > 1; }

// The choice. On the realm's page: two pictures. On the opening card of a
// trial: one line of two small buttons, and never on the very first card.
function placePickerHTML(phobiaKey, small) {
  const all = placesOf(phobiaKey), now = placeNow(phobiaKey);
  if (all.length < 2) return "";
  const label = escapeHtml(t("place.q", "Where do you want to practise?"));
  const btn = (id) => `
        <button type="button" class="pl-b${id === now ? " on" : ""}" role="radio" aria-checked="${id === now}" data-action="set-place" data-phobia="${phobiaKey}" data-place="${id}">
          ${small ? "" : `<span class="pl-pic" aria-hidden="true" style='${placeArt(phobiaKey, id)}'></span>`}
          <span class="pl-t"><b>${escapeHtml(placeName(id))}</b>${small ? "" : `<i>${escapeHtml(placeLine(id))}</i>`}</span>
        </button>`;
  return small
    ? `<div class="pl-row small" role="radiogroup" aria-label="${label}">${all.map(btn).join("")}</div>`
    : `<section class="place-pick" aria-labelledby="plQ">
        <h3 class="pl-q" id="plQ">${label}</h3>
        <div class="pl-row" role="radiogroup" aria-labelledby="plQ">${all.map(btn).join("")}</div>
        <p class="pl-note">${t("place.note", "The five trials are the same in both. Practising in more than one place can help it carry over.")}</p>
      </section>`;
}
function placeArt(phobiaKey, id, big) {
  const file = id && id !== placesOf(phobiaKey)[0] ? `${phobiaKey}-${id}` : phobiaKey;
  return `background-image:url("assets/art/${file}${big ? "" : "-s"}.webp")`;
}

// ---------- The words that name the place ----------
// Every string that would put the player in the old place, said for the new
// one. t() (i18n.js) asks here first, so no page or scene has to know about
// places. The Persian of `key` in place `id` is "<id>|<key>" in the fa pack;
// the smoke test checks that each of these has one.
// The little picture beside a sign that means something else here.
const PLACE_ICONS = { pool: { dark: "🔵", weed: "♨️", creak: "🫧" } };
function placeIcon(realm, id, icon) { const m = PLACE_ICONS[everydayPlace(realm)]; return (m && _ownKey(m, id) && m[id]) || icon; }
const PLACE_TEXT = {
  kitchen: {
    "realm.spiders.name": "The Kitchen",
    "realm.spiders.epithet": "a lived-in kitchen, by day",
    "realm.spiders.cleared": "The kitchen is just a kitchen again. Sometimes there's a spider in it.",
    "level.spiders.0.desc": "A kitchen by day. Something small on the floor, over by the cupboards.",
    "level.spiders.1.desc": "A small spider on the kitchen tiles. It shifts, then stills.",
    "vl.spiders.0.0": "A kitchen by day. Something small on the floor, over by the cupboards.",
    "vl.spiders.0.1": "Just look from here. Notice your feet on the floor.",
    "vl.spiders.1.0": "A small spider on the kitchen tiles. It shifts, then stills.",
    "narb.spiders.arrival.1": "Take the room in first. Daylight, breakfast on the table, one small creature.",
    "dc.sp.hGone": "{s} / {n}s — it's outside now. Stay a moment in the kitchen.",
    "primer.sp.kicker": "🧭 One minute before the kitchen",
    "keep.sp.kicker": "🌿 Keep the kitchen yours",
    "story.spiders.open.next": "Trial 1: a tiny dot on the far side of the kitchen.",
    "story.spiders.close.recap": "Leyla's lantern is lit, and the samovar is back upstairs.",
  },
  park: {
    "realm.dogs.name": "The Park",
    "realm.dogs.epithet": "a town park, by day",
    "realm.dogs.line": "Every park I walked round instead of through made the barking louder in my head.",
    "realm.dogs.cleared": "The park is just a park now. The dog is just a dog.",
    "level.dogs.0.desc": "A small dog on the park lawn, busy with its own thing. Its owner is close by.",
    "vl.dogs.0.0": "A small dog on the lawn. You asked, and its owner is happy for you to say hello.",
    "narb.dogs.arrival.0": "You're in the park. The dog is here with its owner, doing its own thing.",
    "narb.dogs.arrival.1": "Take a moment. Notice the trees and the path before you walk in.",
    "narb.dogs.close.0": "You're close. The dog is calm. Notice the grass under your feet.",
    "narb.dogs.close.1": "The dog sees you. Its owner said you can pet it. Or you can just stand here.",
    "exp.dogs.watch.how": "Stay anywhere on the lawn. Just keep him in view.",
    "dc.dStroll": "Take {dog} for a stroll round the lawn",
    "dog.head": "🐾 Who's in the park",
    "primer.kicker": "🧭 One minute before the park",
    "keep.kicker": "🌿 Keep going to the park",
    "story.dogs.open.next": "Trial 1: a small dog, far across the lawn. Its owner will be there too.",
    "story.dogs.a0.recap": "You walked into the park, and Aram heard all about it.",
    "story.dogs.a3.next": "The last trial: a big, loud, excited dog. Its owner is there the whole time.",
    "story.dogs.close.recap": "The park's lantern is lit. Aram picked the pomegranates.",
  },
  dayclinic: {
    "realm.needles.name": "The Day Clinic",
    "realm.needles.epithet": "a bright clinic, by day",
    "level.needles.0.desc": "A bright clinic room, by day. One syringe on a steel tray, still sealed.",
    "vl.needles.0.0": "A bright clinic room. One syringe on a tray, still sealed.",
  },
  pool: {
    "realm.water.name": "The Swimming Pool",
    "realm.water.epithet": "a public pool by day, with a lifeguard",
    "realm.water.cleared": "The pool is as deep as it ever was. It holds you up all the same.",
    "realm.water.whisper.0": "Water over your feet, and nothing else. Let the pool be only as deep as it is where you're standing.",
    "realm.water.whisper.1": "Look down, not away. Deep blue isn't hiding something. It's just deep.",
    "realm.water.whisper.4": "Nothing under your feet, and you're floating. Respect it, stay by the rope, and look.",
    "level.water.0.title": "The shallow end",
    "level.water.0.desc": "A bright pool with a lifeguard on duty. Stand where the water runs over your feet.",
    "level.water.1.title": "The edge of the deep end",
    "level.water.1.desc": "Clear water, 3.8 metres deep. Walk up to the edge and look down.",
    "level.water.2.desc": "Walk down the slope. It gets cool, then it gets hard to hurry.",
    "level.water.3.desc": "The floor drops away. You float, one hand on the pool ladder.",
    "level.water.4.title": "The middle of the deep end",
    "level.water.4.desc": "Deep water all round, and a lane rope in your hand. The lifeguard can see you.",
    "vl.water.0.0": "A swimming pool, by day. The floor slopes down into the water.",
    "vl.water.0.1": "Let it run over your feet. Cool, and only that deep.",
    "vl.water.1.0": "The deep end. Clear water, all the way down.",
    "vl.water.1.1": "Walk up to the edge. Then look straight down.",
    "vl.water.2.0": "Walking in. It gets cool before it gets deep.",
    "vl.water.2.1": "The gasp is the cool water. Stand still and give it a minute.",
    "vl.water.4.0": "The middle of the deep end. The lane rope is in your hand.",
    "narb.water.arrival.0": "You're at the pool. The water is here. You can walk in or not.",
    "narb.water.arrival.1": "Tiles under your feet. The water starts where you decide it does.",
    "narb.water.arrival.2": "The pool is quiet today. Walk in whenever you're ready.",
    "narb.water.panic.0": "You're safe. You can step back to the side any time.",
    "narb.water.panic.1": "Your feet still reach the bottom. The side is right behind you.",
    "narb.water.avoidance.1": "Back on the tiles. That counts too. In again when you're ready.",
    "wcls.place": "The pool being a pool",
    "wsig.gasp.look": "the cool water makes you gasp",
    "wsig.gasp.means": "Cool water on warm skin forces a breath in. It's a reflex, it happens to swimmers too, and it eases within a minute or so. Stay still and let it.",
    "wsig.dark.name": "The deep blue",
    "wsig.dark.look": "the water turns a darker blue where the floor drops away",
    "wsig.dark.means": "Clean water soaks up red light first, so deep water looks blue. It's the same tiles all the way down, and nothing else is there.",
    "wsig.weed.look": "something soft and warm slides across your leg",
    "wsig.weed.means": "An inlet, sending clean, warm water back into the pool. It's only water moving.",
    "wsig.ring.means": "A drop from the roof. Warm, damp air turns back to water up there, and now and then a drop falls.",
    "wsig.creak.name": "A gurgle at the edge",
    "wsig.creak.look": "the edge of the pool gurgles beside you",
    "wsig.creak.means": "That's the channel under the grating. Water runs over the lip and down a pipe, to be cleaned and sent back.",
    "wsig.swell.means": "Somebody jumped in at the far end, and this is what's left of the splash. It passes under you. You go up, you come down, you're still on top.",
    "rc.w.stirYes": "A drop fell from the roof {k} time(s).",
    "rc.w.touchYes": "A warm current slid past your leg {k} time(s).",
    "dc.w.tFirstRead": "The cold, the depth, the thing on your leg: fear calls all of it <b>drowning</b>. It is a swimming pool.",
    "dc.w.gLook": "Look straight down from the edge",
    "dc.w.hBeginJetty": "Walk up to the edge to begin, at your pace",
    "dc.w.hBackJetty": "Paused. Come back to the edge to carry on",
    "dc.w.toEnd": "Go up to the edge first.",
    "dc.w.foot.1": "at the edge",
    "dc.w.foot.4": "by the lane rope",
    "dare.w.dark": "Let go of the lane rope and lie back",
    "cmd.w.boat": "Hold the rope",
    "intro.w.jetty": "Walk up to the edge with {move}, whenever you're ready.",
    "intro.w.boat": "You're in the water, holding the lane rope. Let go whenever you're ready.",
    "fg.sub.water": "{n} of {m} moments named. Fear turns every touch and every shadow into \"something down there\"; it's your body's alarm, and a pool being a pool.",
    "exp.water.cycles.title": "Far wall, then down, three times",
    "exp.water.cycles.how": "Look across the pool, then straight down into it. Three round trips.",
    "exp.water.under.p1": "It'll be blue and quiet",
    "primer.w.kicker": "🧭 One minute before the pool",
    "primer.w.t1": "Water deeper than you are tall",
    "primer.w.t4": "You stay on the side, or never go at all",
    "primer.w.o1": "Cool water, and you choose how deep",
    "primer.w.o6": "New memory: “deep, and I floated.” The next water hits softer.",
    "primer.w.leaveNote": "Relief every time, and every next one hits <b>harder</b>. Staying on the side works for a day and costs you the next pool.",
    "primer.w.pract": "🥶 Letting the gasp pass before you decide anything.<br>👁 Looking down into deep water.<br>🧪 Saying how you expect to cope, then seeing how you did.",
    "keep.w.kicker": "🌿 Keep going to the pool",
    "story.water.open.next": "Trial 1: the shallow end of the pool. The water runs over your feet.",
    "story.water.a0.next": "Next: the edge of the deep end, and a look straight down.",
    "story.water.a3.next": "The last trial: the middle of the deep end, holding a lane rope.",
  },
};
const _realmOfPlace = {};
for (const k of Object.keys(REALM_PLACES)) _realmOfPlace[REALM_PLACES[k][1]] = k;
function placeText(key) {
  for (const id in PLACE_TEXT) {
    if (_ownKey(PLACE_TEXT[id], key) && everydayPlace(_realmOfPlace[id]) === id) return { key: `${id}|${key}`, en: PLACE_TEXT[id][key] };
  }
  return null;
}
