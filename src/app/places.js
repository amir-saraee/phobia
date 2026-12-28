// ---------- Where a realm's trials happen ----------
// Every realm can be practised in two versions of its place. The second of
// each pair is ordinary life: a kitchen, a park, a tidy bedroom. It is what
// opens unless the player asks otherwise. The first is the grim one the game
// began with, now "horror mode": a switch for people who want it (Settings,
// Home, a realm's page), never the way in. (An old log entry with no place
// means the first one.) Same five trials, same rules, same stars.
//
// Four everyday places are rooms of their own, src/3d/<id>.js, fetched when
// chosen (src/3d/places.js). The other five are the realm's own scene built
// another way (`ctx.place` in the realm's file). Their pictures are
// assets/art/<realm>-<id>.webp; their words are PLACE_TEXT below.
const REALM_PLACES = {
  spiders: ["cellar", "kitchen"],
  dogs: ["yard", "park"],
  needles: ["clinic", "dayclinic"],
  water: ["lake", "pool"],
  snakes: ["trail", "reserve"],
  heights: ["highcity", "daycity"],
  dark: ["oldhouse", "bedroom"],
  enclosed: ["tightrooms", "brightrooms"],
  flying: ["nightflight", "dayflight"],
};
// Horror mode: off unless the player turned it on, on this device.
function horrorOn() { return prefGet("fobia.horror") === "1"; }
// Turning it either way moves every fear to that side at once; the places
// picked one by one before belong to the old setting.
function setHorror(on) {
  prefSet("fobia.horror", on ? "1" : "0");
  try { const s = activeCharSlice(); if (_isObj(s.places)) { s.places = {}; saveState(); } } catch {}
}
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
  return all.includes(id) ? id : all[horrorOn() ? 0 : 1];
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
  trail: "Dry trail", reserve: "Nature reserve", highcity: "Old high city", daycity: "City, clear day", oldhouse: "Old dark house", bedroom: "Tidy bedroom",
  tightrooms: "Bare little rooms", brightrooms: "Bright, modern rooms", nightflight: "Night flight", dayflight: "Day flight",
};
function placeName(id, en) { const n = PLACE_NAMES[id] || ""; return en ? n : t(`place.${id}`, n); }
// "in the kitchen", inside a sentence (its own string: grammar differs).
function placeIn(id) {
  return t(`place.in.${id}`, ({
    cellar: "in the cellar", kitchen: "in the kitchen", yard: "in the yard", park: "in the park",
    clinic: "in the late clinic", dayclinic: "in the day clinic", lake: "at the lake", pool: "at the pool",
    trail: "on the dry trail", reserve: "in the nature reserve", highcity: "in the old high city", daycity: "in the city, on a clear day",
    oldhouse: "in the old house", bedroom: "in a tidy bedroom", tightrooms: "in the bare little rooms", brightrooms: "in bright, modern rooms",
    nightflight: "on the night flight", dayflight: "on a day flight",
  })[id] || "");
}
function placeLine(id) {
  return t(`place.line.${id}`, ({
    cellar: "Dark and old", kitchen: "Lived in, by day", yard: "Fenced in and overgrown", park: "Open grass, by day",
    clinic: "Small, late in the day", dayclinic: "Bright and modern", lake: "Black water, getting dark", pool: "Clear water, with a lifeguard",
    trail: "Dead grass, dust and haze", reserve: "Green, sunny, a marked path", highcity: "Smog, rust and wind", daycity: "Blue sky and solid railings",
    oldhouse: "Creaks, and a coat on a hook", bedroom: "Clean, warm, your own things", tightrooms: "Dim, worn and airless", brightrooms: "Clean, lit, somewhere you'd really go",
    nightflight: "Rain, and tired lights", dayflight: "Sun through the windows",
  })[id] || "");
}
// Has this traveler practised a realm in more than one place? Then a row or a
// number needs to say which one it came from.
function placesMixed(entries) { return new Set((entries || []).map(placeOfEntry).filter(Boolean)).size > 1; }

// The choice. On the realm's page: two pictures. On the opening card of a
// trial: one line of two small buttons, and never on the very first card.
function placePickerHTML(phobiaKey, small) {
  const all = placesOf(phobiaKey), now = placeNow(phobiaKey);
  // The everyday one stands first: it is the one meant for everybody.
  const shown = all.slice().reverse();
  if (all.length < 2) return "";
  const label = escapeHtml(t("place.q", "Where do you want to practise?"));
  const btn = (id) => `
        <button type="button" class="pl-b${id === now ? " on" : ""}" role="radio" aria-checked="${id === now}" data-action="set-place" data-phobia="${phobiaKey}" data-place="${id}">
          ${small ? "" : `<span class="pl-pic" aria-hidden="true" style='${placeArt(phobiaKey, id)}'></span>`}
          <span class="pl-t"><b>${escapeHtml(placeName(id))}</b>${id === all[0] ? `<em class="pl-h">${t("place.horror", "Horror")}</em>` : ""}${small ? "" : `<i>${escapeHtml(placeLine(id))}</i>`}</span>
        </button>`;
  return small
    ? `<div class="pl-row small" role="radiogroup" aria-label="${label}">${shown.map(btn).join("")}</div>`
    : `<section class="place-pick" aria-labelledby="plQ">
        <h3 class="pl-q" id="plQ">${label}</h3>
        <div class="pl-row" role="radiogroup" aria-labelledby="plQ">${shown.map(btn).join("")}</div>
        <p class="pl-note">${t("place.note2", "The five trials are the same in both. Horror looks and sounds grimmer; it doesn't teach you more.")}</p>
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
  dayflight: {
    "realm.flying.name": "The Day Flight",
    "realm.flying.epithet": "a window seat on a clear morning",
    "realm.flying.whisper.0": "Watch one leave. Then another. It happens all morning, and nobody at the window looks up.",
    "level.flying.0.desc": "A sunny morning at gate 14. Planes push back and take off while you watch.",
    "level.flying.1.desc": "Through the aircraft door, into a long, bright cabin, to your seat.",
    "level.flying.4.desc": "High up, in and out of white cloud. The cabin drops and shakes, and the belt sign chimes.",
    "vl.flying.0.0": "The gate, on a clear morning. They leave one after another.",
    "vl.flying.0.1": "Pick one, and follow it until it's a dot.",
    "vl.flying.4.0": "Blue sky and white cloud. It drops and it shakes.",
    "dc.f.foot.0": "gate 14, a clear morning",
    "dc.f.foot.2": "doors shut, rolling in the sun",
    "dc.f.foot.4": "above the clouds, a bumpy stretch",
    "dare.f.down": "Look straight down at the ground for 5 seconds",
    "story.flying.open.next": "Trial 1: the gate window, on a clear morning. Watch them leave.",
    "story.flying.a3.next": "The last trial: high up, white cloud, and rough air.",
  },
  brightrooms: {
    "realm.enclosed.name": "Small, Bright Rooms",
    "realm.enclosed.epithet": "ordinary rooms, only smaller",
    "realm.enclosed.line": "Lifts, little rooms, a scanner: my chest decides before I do. I'm taking the decision back.",
    "level.enclosed.0.desc": "A bright little meeting room. Close the door behind you. Plenty of air.",
    "level.enclosed.1.desc": "A glass door, walls within reach, and colleagues at work outside.",
    "level.enclosed.2.desc": "A clean, modern lift. The doors close. Two floors, then out.",
    "level.enclosed.3.desc": "Tidy shelves at your shoulders. The light is yours.",
    "level.enclosed.4.desc": "Lying still in a bright scanner. Loud, safe, and someone is watching over you.",
    "vl.enclosed.0.0": "A small, bright meeting room. Close the door behind you.",
    "vl.enclosed.1.0": "A phone booth in a bright, busy office.",
    "vl.enclosed.3.0": "A storage closet. Tidy shelves at your shoulders.",
    "primer.e.kicker": "One minute before the small room",
    "story.enclosed.open.next": "Trial 1: a small, bright room. You close the door behind you.",
    "story.enclosed.close.recap": "The small rooms' lantern is lit. There were two people in the lift.",
  },
  bedroom: {
    "realm.dark.name": "The Bedroom",
    "realm.dark.epithet": "your own room, with the lights going down",
    "realm.dark.cleared": "The dark is just your room with the lights off. Goodnight.",
    "realm.dark.whisper.1": "A long shadow is only a lamp and a chair. Watch one until it's boring.",
    "realm.dark.whisper.2": "In low light your mind fills the gaps with guesses. Notice it guessing. That's the trick.",
    "level.dark.0.title": "Bedside lamp on",
    "level.dark.0.desc": "Your own tidy bedroom, in the evening. The bedside lamp is on.",
    "level.dark.1.desc": "Only a night-light by the wall. The same room, softer.",
    "level.dark.3.title": "The hallway at night",
    "level.dark.3.desc": "The hallway outside your room, with the lights off. A streetlight outside.",
    "level.dark.4.desc": "Every light off. Give your eyes a minute, and they find the outlines.",
    "vl.dark.0.0": "Your bedroom, in the evening. The lamp is on.",
    "vl.dark.3.0": "The hallway, with the lights off.",
    "vl.dark.3.1": "The same hallway you walk every day. Take it slowly.",
    "dc.d.n.coat": "a dressing gown on a hook",
    "dc.d.namedCoat": "A dressing gown on a hook. That was the tall shape.",
    "dsig.figure.look": "a tall shape hanging by the wall",
    "dsig.figure.means": "In the dark your brain fills the gaps with the shapes it's ready to fear. With a little light: a dressing gown on a hook.",
    "dsig.tap.means": "A leafy branch from the tree outside, touching the glass. By day you'd never notice it.",
    "primer.d.kicker": "One minute before lights out",
    "story.dark.open.next": "Trial 1: your own bedroom in the evening, the lamp still on.",
    "story.dark.a0.next": "Next: curtains drawn. Only a night-light.",
    "story.dark.a2.next": "Next: the hallway outside your room, lights off.",
    "story.dark.a3.next": "The last trial: every light off. Only the sounds of the house.",
    "story.dark.close.recap": "The bedroom's lantern is lit, and Nima's window is dark.",
  },
  daycity: {
    "realm.heights.name": "The City, on a Clear Day",
    "realm.heights.epithet": "a bright city, seen from higher and higher",
    "realm.heights.line": "Everyone else goes up for the view. I'd like to stand there and just look, too.",
    "realm.heights.cleared": "It's as high as it ever was. Now you get to enjoy the view.",
    "realm.heights.whisper.3": "A breeze is just a breeze. The railing is solid, and the city is still there below, going about its day.",
    "level.heights.0.desc": "A café terrace, knee-high over a sunny square. Step up and look down.",
    "level.heights.1.desc": "About 3 metres up, with flowers on the balcony and a solid railing in front of you.",
    "level.heights.2.desc": "A sunny terrace, 30 metres up. The street is below, and some of the floor is glass.",
    "level.heights.3.desc": "Top of a tall building, 90 metres up. Clear sky, a breeze, and a very long view.",
    "level.heights.4.desc": "Out past the edge of the tallest tower, on glass, on a clear day. 165 metres.",
    "vl.heights.0.0": "A café terrace over a sunny square. The edge is only knee-high.",
    "vl.heights.3.0": "A rooftop, 90 metres up. Clear sky, and a breeze.",
    "vl.heights.3.1": "You'll feel the breeze, and the rail holds. Stay and let the alarm crest.",
    "vl.heights.4.0": "Glass underfoot, 165 metres up, the whole city in the sun.",
    "narb.heights.arrival.0": "You're up here, and it's a clear day. Take a moment. There's no rush.",
    "narb.heights.arrival.1": "You made it up. Notice the sun and the air on your skin.",
    "primer.h.kicker": "One minute before you go up",
    "story.heights.open.next": "Trial 1: a café terrace, knee-high over a sunny square.",
    "story.heights.a2.next": "Next: a rooftop edge, ninety metres up, under a clear sky.",
    "story.heights.a3.next": "The last trial: the glass skywalk, 165 metres up, on a clear day.",
    "story.heights.close.recap": "The city's lantern is lit, and the whole valley heard the bell.",
  },
  reserve: {
    "realm.snakes.name": "The Nature Reserve",
    "realm.snakes.epithet": "a sunny path through the wildflowers",
    "realm.snakes.line": "A stick on a path once stopped my heart. I'd like to enjoy a walk again.",
    "realm.snakes.cleared": "The reserve is somewhere to walk again. Sometimes a snake is out enjoying the sun too.",
    "level.snakes.0.desc": "On a warm rock beside a marked path. Coiled, still, sunning itself.",
    "level.snakes.2.desc": "It slides across the path in front of you, tongue flicking, then reads the air.",
    "vl.snakes.0.0": "A nature reserve on a sunny day. A snake is basking, a good way down the path.",
    "vl.snakes.0.1": "Just watch from here. Notice the sun, and your feet on the path.",
    "narb.snakes.arrival.1": "Take the reserve in first. Green grass, wildflowers, one snake somewhere ahead.",
    "primer.sn.kicker": "One minute before the walk",
    "keep.sn.kicker": "Keep going for walks",
    "story.snakes.open.next": "Trial 1: a snake basking on a rock, a good way down the reserve's path.",
    "story.snakes.close.recap": "The reserve's lantern is lit, and Bahman has a new story.",
  },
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
    "primer.sp.kicker": "One minute before the kitchen",
    "keep.sp.kicker": "Keep the kitchen yours",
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
    "dog.head": "Who's in the park",
    "primer.kicker": "One minute before the park",
    "keep.kicker": "Keep going to the park",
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
    "primer.w.kicker": "One minute before the pool",
    "primer.w.t1": "Water deeper than you are tall",
    "primer.w.t4": "You stay on the side, or never go at all",
    "primer.w.o1": "Cool water, and you choose how deep",
    "primer.w.o6": "New memory: “deep, and I floated.” The next water hits softer.",
    "primer.w.leaveNote": "Relief every time, and every next one hits <b>harder</b>. Staying on the side works for a day and costs you the next pool.",
    "primer.w.pract": "🥶 Letting the gasp pass before you decide anything.<br>👁 Looking down into deep water.<br>🧪 Saying how you expect to cope, then seeing how you did.",
    "keep.w.kicker": "Keep going to the pool",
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
