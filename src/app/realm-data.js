// The realms: PHOBIAS and their trial ladders, LAUNCH_OPEN, REALMS, and each
// realm's body-language signals, feared outcomes and reality checks
// (CREATURE_KITS).
// Classic script: index.html runs src/app/*.js in order, and they share one
// global scope — a top-level name here is visible to every later file.

"use strict";

// ---------- Data: phobias and exposure ladders ----------
const PHOBIAS = {
  heights: {
    name: "Acrophobia",
    label: "Heights",
    icon: heightsIcon(),
    blurb: "Fear of high places — looking down, edges, balconies.",
    levels: [
      { title: "A low ledge",          desc: "A knee-high terrace over a city square. Step up and look down.", height: 0.05, minHold: 12 },
      { title: "A first-floor balcony",desc: "About 3 metres up. A railing in front of you.", height: 0.20, minHold: 15 },
      { title: "Tenth-floor terrace",  desc: "30 metres up. The street is below — and some of the floor is glass.", height: 0.45, minHold: 18 },
      { title: "Rooftop edge",         desc: "Top of a tall building, 90 metres up. The wind is real.", height: 0.75, minHold: 22 },
      { title: "The glass skywalk",    desc: "Out past the edge of the tallest tower, on glass, at night. 165 metres.", height: 1.00, minHold: 26 }
    ],
    sceneClass: "scene-heights",
    render: renderHeights
  },
  water: {
    name: "Aquaphobia",
    label: "Deep water",
    icon: waterIcon(),
    blurb: "Fear of deep water — the cold, the dark below, no floor under you.",
    levels: [
      { title: "The edge of the lake",   desc: "Black water on grey shingle. Stand where it runs over your feet.",       level: 0.10, minHold: 12 },
      { title: "The end of the jetty",   desc: "Old planks over deep water. Walk to the last one and look down.",        level: 0.30, minHold: 15 },
      { title: "Waist-deep",             desc: "Wade in from the shore. It gets cold, then it gets dark below your knees.", level: 0.55, minHold: 18 },
      { title: "Out of your depth",      desc: "The bottom drops away. You float, one hand on the jetty ladder.",         level: 0.80, minHold: 22 },
      { title: "The middle of the lake", desc: "Night. Mira's boat beside you, and nothing below that you can see.",      level: 1.00, minHold: 26 }
    ],
    sceneClass: "scene-water",
    render: renderWater
  },
  dogs: {
    name: "Cynophobia",
    label: "Dogs",
    icon: dogIcon(),
    blurb: "Fear of dogs — barking, sudden movement, proximity.",
    // A clear, standard small→large ramp: a small Shiba Inu, far and calm, that
    // grows closer and then becomes a large Husky — alert, and finally barking
    // head-on. `breed` picks the model, `dogHeight` its real-world size (metres,
    // feet→ears), `size` drives distance + fear intensity, `intensity` the mood.
    // `behavior` makes each rung a DISTINCT encounter (the five used to blur
    // into three: everything followed the player after 6 s):
    //   follow/followRadius/followDelay — whether + how closely the dog trails you
    //   homeRadius   — the dog putters inside this zone instead of roaming
    //   autoApproachTrust — trust needed before the dog invites itself over
    //   startPose/standAt/standDist — rung-3 arc: lying → stands up
    //   firstBarkAt/barkDist/barkEvery — spontaneous-bark schedule
    //   settleAfter  — rung-4 within-hold habituation beat
    //   inZoneDist   — engagement radius that feeds the fear 'duration' credit
    //   personalSpace / homeRadius — rung-5 stays behind a safety line (no charge)
    levels: [
      { title: "Small dog, far away", desc: "A small dog across the yard, busy with its own thing.", breed: "shiba", dogHeight: 0.48, size: 0.20, intensity: "calm", minHold: 12,
        behavior: { follow: false, homeRadius: 1.3, autoApproachTrust: 0.65, inZoneDist: 2.6 } },
      { title: "Small dog, near",     desc: "The same small dog. This time it wanders over to see you.", breed: "shiba", dogHeight: 0.56, size: 0.40, intensity: "calm", minHold: 15,
        behavior: { follow: true, followRadius: 2.5, followDelay: 8, autoApproachTrust: 0.5, inZoneDist: 2.6 } },
      { title: "Bigger dog, alert",   desc: "A bigger dog, lying down. When it gets up, it's ears up and watching.", breed: "husky", dogHeight: 0.82, size: 0.62, intensity: "alert", minHold: 18,
        behavior: { follow: false, homeRadius: 0.7, startPose: "lay", standAt: 20, standDist: 3.0, firstBarkAt: 16, barkDist: 2.2, barkEvery: [14, 24], inZoneDist: 3.0 } },
      { title: "Large dog, close",    desc: "A large dog that follows you closely — and barks now and then.", breed: "husky", dogHeight: 1.00, size: 0.82, intensity: "alert", minHold: 22,
        behavior: { follow: true, followRadius: 1.2, followDelay: 3, firstBarkAt: 12, barkEvery: [8, 14], settleAfter: 35, inZoneDist: 3.0 } },
      // personalSpace is the line the dog refuses to let you cross — it backs
      // away rather than charge. At 3.0 m that line sat further out than the
      // 4.2 m spawn minus the room, so the climax rung was a dog you could
      // never reach: walk at it and it retreated, permanently. And inZoneDist
      // 4.5 was wider than the spawn distance, so the whole hold could be
      // earned standing still on the spawn point. The rung asked for nothing.
      // 1.5 m keeps the promise (it never charges, you still control the
      // distance) while making the approach an actual approach.
      { title: "Large dog, barking",  desc: "A big, loud, excited dog. It barks, it bounds — and you choose the distance.", breed: "husky", dogHeight: 1.18, size: 1.00, intensity: "barking", minHold: 26,
        behavior: { homeRadius: 1.1, personalSpace: 1.5, inZoneDist: 4.0 } }
    ],
    sceneClass: "scene-approach",
    render: renderDog
  },
  spiders: {
    name: "Arachnophobia",
    label: "Spiders",
    icon: spiderIcon(),
    blurb: "Fear of spiders — the legs, the sudden movement.",
    // `intensity` (calm/alert/apex) mirrors the dog taxonomy and drives credit
    // thresholds + the narrator threat gate. `behavior` makes each rung a
    // distinct encounter (skitter cadence, whether it approaches/pounces,
    // the on-wall apex) instead of differing by `size` alone.
    levels: [
      { title: "A tiny dot, far",     desc: "An old cellar, daylight through a dirty window. Something small on the floor.", size: 0.15, intensity: "calm", minHold: 12,
        behavior: { skitter: false, approach: false, pounce: false, homeRadius: 0.25, inZoneDist: 2.4, fearMul: 0.35, firstSkitterAt: Infinity, still: true } },
      { title: "Small spider, near",  desc: "A small spider on the flagstones. It shifts, then stills.", size: 0.35, intensity: "calm", minHold: 15,
        behavior: { skitter: true, approach: false, pounce: false, homeRadius: 0.35, inZoneDist: 1.7, fearMul: 0.55, firstSkitterAt: 6, skitterEvery: [3.0, 5.5], skitterSpeed: 0.34, jagAmt: 0.6, approachBias: 0.0, guardDist: 0.35 } },
      { title: "Medium spider, darts",desc: "Closer now — and it darts when it moves.", size: 0.55, intensity: "alert", minHold: 18,
        behavior: { skitter: true, approach: true, pounce: false, homeRadius: 0.7, inZoneDist: 1.5, fearMul: 0.72, firstSkitterAt: 5, skitterEvery: [2.5, 4.5], skitterSpeed: 0.5, jagAmt: 1.0, approachBias: 0.5, guardDist: 0.4, escalate: true, settleAfter: 40 } },
      { title: "Large spider, close", desc: "A big one, near your feet. You can see the legs work. Now and then it crouches and hops — a short jump, never onto you; step back and it settles.", size: 0.80, intensity: "alert", minHold: 22,
        behavior: { skitter: true, approach: true, pounce: true, homeRadius: 0.9, inZoneDist: 1.3, fearMul: 0.88, firstSkitterAt: 4, skitterEvery: [1.8, 3.5], skitterSpeed: 0.62, jagAmt: 1.2, approachBias: 0.8, guardDist: 0.34, firstPounceAt: 12, pounceEvery: [10, 16], coilDur: [0.7, 1.1], escalate: true, settleAfter: 50 } },
      { title: "On the wall by you",  desc: "On the wall, right at eye level. Legs twitching. It may crouch and jump down — it lands short of you, and stepping back calms it.", size: 1.00, intensity: "apex", minHold: 26,
        behavior: { skitter: true, approach: false, pounce: true, onWall: true, wallZ: -2.6, wallEyeY: 0.5, homeRadius: 0.2, inZoneDist: 1.4, fearMul: 1.0, firstSkitterAt: 2, skitterEvery: [1.4, 2.8], skitterSpeed: 0.42, jagAmt: 0.5, twitch: true, guardDist: 0.5, firstPounceAt: 9, pounceEvery: [8, 13], coilDur: [0.6, 0.9], escalate: true } }
    ],
    sceneClass: "scene-approach",
    render: renderSpider
  },
  enclosed: {
    name: "Claustrophobia",
    label: "Enclosed Spaces",
    icon: roomIcon(),
    blurb: "Fear of confined spaces — small rooms, tight passages.",
    levels: [
      { title: "A small room",          desc: "Close the door behind you. Plenty of air.",   size: 1.00, minHold: 12 },
      { title: "An office phone booth", desc: "A glass door, walls within reach.",           size: 0.75, minHold: 15 },
      { title: "A small lift",          desc: "The doors close. Two floors, then out.",      size: 0.50, minHold: 18 },
      { title: "A storage closet",      desc: "Shelves at your shoulders. The light is yours.", size: 0.30, minHold: 22 },
      { title: "An MRI scanner",        desc: "Lying still in the bore. Loud, and safe.",    size: 0.15, minHold: 26 }
    ],
    sceneClass: "scene-enclosed",
    render: renderEnclosed
  },
  flying: {
    name: "Aviophobia",
    label: "Flying",
    icon: planeIcon(),
    blurb: "Fear of flying — the doors closing, the noises, the drops.",
    levels: [
      { title: "The gate window",  desc: "Dusk, rain on the glass. Planes push back and take off while you watch.",     stage: 0.10, minHold: 12 },
      { title: "Down the aisle",   desc: "Through the aircraft door, into the long narrow cabin, to your seat.",        stage: 0.30, minHold: 15 },
      { title: "Doors closed",     desc: "Belt on. The door thumps shut, the engines wind up, the plane starts to roll.", stage: 0.55, minHold: 18 },
      { title: "Take-off",         desc: "Full power. It pushes you back, the nose lifts, and the ground drops away.",  stage: 0.80, minHold: 22 },
      { title: "Rough air",        desc: "Night, inside cloud. The cabin drops and shakes, and the belt sign chimes.",  stage: 1.00, minHold: 26 }
    ],
    sceneClass: "scene-flying",
    render: renderFlying
  },
  needles: {
    name: "Trypanophobia",
    label: "Needles",
    icon: syringeIcon(),
    blurb: "Fear of needles — injections, blood tests, the moment before.",
    levels: [
      { title: "A tray across the room", desc: "A small clinic room, late in the day. One syringe on a steel tray, still sealed.", proximity: 0.15, minHold: 12 },
      { title: "In your own hand",       desc: "The same syringe, still in its wrapper. Pick it up and turn it over.",             proximity: 0.35, minHold: 15 },
      { title: "The dose is drawn",      desc: "You take the chair. The nurse uncaps it and fills it from the vial.",              proximity: 0.55, minHold: 18 },
      { title: "Strap and swab",         desc: "Sleeve up, strap tight, cold alcohol on the skin. No needle yet.",                 proximity: 0.80, minHold: 22 },
      { title: "The injection",          desc: "The needle, your arm, two seconds. Nothing happens until you say so.",             proximity: 1.00, minHold: 26 }
    ],
    sceneClass: "scene-needles",
    render: renderNeedles
  },
  snakes: {
    name: "Ophidiophobia",
    label: "Snakes",
    icon: snakeIcon(),
    blurb: "Fear of snakes — sudden movement, the way they slide.",
    // One dry trail through long grass for all rungs, later in the day each time; the snake gets closer + bolder.
    // `intensity` (calm/alert/apex) drives credit thresholds + the narrator threat
    // gate; `behavior` re-parameterizes the (preserved) snakeCtl brain per rung so
    // rungs differ by behavior, not raw size. The therapeutic core is kept: calm/
    // stillness makes the snake LEAVE; rushing the apex snake makes it strike short.
    levels: [
      { title: "A snake, basking far off", desc: "On a warm rock beside the trail. Coiled, still, sunning itself.", size: 0.20, intensity: "calm", minHold: 12,
        behavior: { still: true, wander: false, cross: false, rear: false, strike: false, homeRadius: 0.6, baskDur: [5.0, 9.0], watchDist: 2.4, retreatStill: 0.35, inZoneDist: 5.0, fearMul: 0.42, tongueEvery: [4.0, 7.0] } },
      { title: "It shifts in its patch",   desc: "A little closer. Now and then it slides a short way, then settles again.", size: 0.40, intensity: "calm", minHold: 15,
        behavior: { still: false, wander: true, cross: false, rear: false, strike: false, homeRadius: 1.4, baskDur: [3.5, 7.0], wanderSpeed: 0.40, watchDist: 2.8, retreatStill: 0.30, inZoneDist: 4.2, fearMul: 0.58, tongueEvery: [3.0, 5.5] } },
      { title: "It crosses the path ahead",desc: "It slides across the trail in front of you, tongue flicking, then reads the air.", size: 0.60, intensity: "alert", minHold: 18,
        behavior: { still: false, wander: true, cross: true, crossChance: 0.55, rear: false, strike: false, homeRadius: 2.2, baskDur: [2.5, 5.5], wanderSpeed: 0.52, watchDist: 3.0, retreatStill: 0.30, inZoneDist: 3.6, fearMul: 0.72, warnHissDist: 1.7, warnHissEvery: 9, tongueEvery: [2.0, 4.0] } },
      { title: "It rears and watches you", desc: "A few metres away. When you come close it lifts its head, holds your eye, and hisses low.", size: 0.85, intensity: "alert", minHold: 22,
        behavior: { still: false, wander: true, cross: true, crossChance: 0.40, rear: true, strike: false, homeRadius: 1.6, baskDur: [2.5, 5.0], wanderSpeed: 0.48, watchDist: 3.4, rearDist: 2.6, retreatStill: 0.28, inZoneDist: 3.2, fearMul: 0.86, warnHissDist: 2.0, warnHissEvery: 8, tongueEvery: [1.6, 3.2] } },
      { title: "Close, coiled, alert",     desc: "Right there on the path. Rush it and it coils to strike; stay slow and it settles.", size: 1.00, intensity: "apex", minHold: 26,
        behavior: { still: false, wander: true, cross: true, crossChance: 0.30, rear: true, strike: true, homeRadius: 1.2, baskDur: [2.0, 4.0], wanderSpeed: 0.42, watchDist: 3.6, rearDist: 3.0, retreatStill: 0.26, inZoneDist: 3.0, fearMul: 1.0, warnHissDist: 2.2, warnHissEvery: 6, strikeDist: 1.45, strikeApproach: 0.55, strikeCooldown: 12, tongueEvery: [1.2, 2.6] } }
    ],
    sceneClass: "scene-approach",
    render: renderSnake
  },
  speaking: {
    name: "Glossophobia",
    label: "Public speaking",
    icon: micIcon(),
    blurb: "Fear of speaking in front of others — eyes on you, blanking out.",
    levels: [
      { title: "Empty room",          desc: "Practicing alone. Your voice in the space.", crowd: 0.0 },
      { title: "Small group of friends", desc: "Five faces. Encouraging.",            crowd: 0.20 },
      { title: "Class of twenty",     desc: "Familiar faces. A slide deck behind you.", crowd: 0.45 },
      { title: "Conference room",     desc: "Strangers. Silent attention.",           crowd: 0.75 },
      { title: "Packed auditorium",   desc: "Hundreds of eyes. Spotlight on you.",    crowd: 1.00 }
    ],
    sceneClass: "scene-speaking",
    render: renderSpeaking
  },
  driving: {
    name: "Vehophobia",
    label: "Driving",
    icon: carIcon(),
    blurb: "Fear of driving — losing control, the speed, the other cars.",
    levels: [
      { title: "Parked, engine on",  desc: "Sat behind the wheel. Foot on the brake.", traffic: 0.0,  speed: 0.0 },
      { title: "Quiet residential",  desc: "Empty side street. 30 km/h.",              traffic: 0.20, speed: 0.30 },
      { title: "City avenue",        desc: "Cars in front and behind. Traffic lights.",traffic: 0.55, speed: 0.55 },
      { title: "Highway lane",       desc: "Sustained speed. Lorries to your left.",   traffic: 0.75, speed: 0.85 },
      { title: "Motorway in rain",   desc: "Spray on the windshield. Reduced visibility.", traffic: 0.85, speed: 1.00 }
    ],
    sceneClass: "scene-driving",
    render: renderDriving
  },
  storms: {
    name: "Astraphobia",
    label: "Thunderstorms",
    icon: stormIcon(),
    blurb: "Fear of thunder and lightning — the bright flash, the boom that follows.",
    levels: [
      { title: "Distant rumble",     desc: "A grumble far away. Soft rain.",          intensity: 0.15 },
      { title: "Approaching front",  desc: "Wind picks up. Flashes visible.",         intensity: 0.35 },
      { title: "Storm overhead",     desc: "Flash and thunder seconds apart.",        intensity: 0.65 },
      { title: "Strikes nearby",     desc: "Loud, sudden. The room briefly lights up.", intensity: 0.85 },
      { title: "Directly overhead",  desc: "Flash and crack at the same moment.",     intensity: 1.00 }
    ],
    sceneClass: "scene-storms",
    render: renderStorms
  },
  dark: {
    name: "Nyctophobia",
    label: "The dark",
    icon: moonIcon(),
    blurb: "Fear of the dark — what might be in the room you can't see.",
    levels: [
      { title: "A dim room",           desc: "Your bedroom at night. The bedside lamp is on.",             dimness: 0.20, minHold: 12 },
      { title: "Curtains drawn",       desc: "Only a night-light by the wall. Long shadows.",             dimness: 0.45, minHold: 15 },
      { title: "Lights off",           desc: "Moonlight through the window, and your eyes adjusting.",    dimness: 0.70, minHold: 18 },
      { title: "The landing at night", desc: "The dark hallway outside your room. A streetlight far off.", dimness: 0.88, minHold: 22 },
      { title: "Total dark",           desc: "No light at all, until your eyes find the outlines.",                  dimness: 1.00, minHold: 26 }
    ],
    sceneClass: "scene-dark",
    render: renderDark
  }
};

// ---------- The Journey: game-world data ----------
// The whole app is framed as ONE game: your character travels the Valley of
// Fears, where nine well-known phobias live as "realms" along a winding
// path. A realm's ladder is its five "trials"; each finished trial shrinks
// that realm's shadow guardian and earns a collectible Spark of Wisdom — the
// psychoeducation, dripped one card at a time instead of dumped as a wall of
// text. Non-featured phobias keep working via deep links / old progress, but
// the journey map and pickers only surface these nine (+ user-forged ladders).
// Water comes last: it is Mira's own fear, and the story ends there.
const FEATURED = ["dogs", "spiders", "snakes", "heights", "dark", "enclosed", "needles", "flying", "water"];

// Launch scope. A realm opens once it has the full learning loop (an alarm
// that falls while you stay, reading the moment, trials that end on learning,
// not a timer) and the art pass to match: dogs, then spiders and snakes, then
// heights, the dark and tight spaces, then needles, flying and deep water. The
// legacy realms (speaking, driving, storms) still
// run a bare hold timer, so a deep link to one shows "coming soon".
// QA / dev: `?all=1` in the URL, or localStorage fobia.allRealms = "1".
const LAUNCH_OPEN = ["dogs", "spiders", "snakes", "heights", "dark", "enclosed", "needles", "flying", "water"];
function allRealmsUnlocked() {
  try { return /[?&]all=1\b/.test(location.search) || localStorage.getItem("fobia.allRealms") === "1"; } catch { return false; }
}
function realmOpen(k) {
  if (LAUNCH_OPEN.includes(k) || allRealmsUnlocked()) return true;
  if (PHOBIAS[k] && PHOBIAS[k].isCustom) return true;   // the traveler's own forged ladder
  // A traveler who already walked a realm keeps it — nothing they own vanishes.
  try { const pr = state.progress && state.progress[k]; if (pr && (pr.highestCompleted ?? -1) >= 0) return true; } catch {}
  return false;
}

// Per-realm flavour. `whispers` is the per-trial psychology drip: one short
// principle per rung, phrased for THIS fear, revealed as the traveler reaches
// that trial (future trials stay misty — curiosity is part of the pull).
const REALMS = {
  dogs: {
    realmName: "The Meadow Yard",
    epithet: "where the barking lives",
    line: "Every yard I crossed the street to avoid made the barking louder in my head.",
    clearedLine: "The yard is just a yard now. The dog is just a dog.",
    whispers: [
      "Close enough to watch properly, then let the alarm rise and fall. Your body is collecting evidence.",
      "When it comes over, let it. Standing still while a dog sniffs you is the whole rep.",
      "Ears up doesn't mean danger. Let your body learn to tell 'alert' from 'attack'.",
      "Close is loud. Stay until loud gets boring — boredom is the sound of learning.",
      "Big, loud, and running at you — and it stops. Watch where it stops, and let it run out of steam."
    ]
  },
  spiders: {
    realmName: "The Old Cellar",
    epithet: "where small things skitter",
    line: "It's not the size. It's the legs. But I'm done checking every corner of every room.",
    clearedLine: "The cellar is quiet. It was always mostly quiet.",
    whispers: [
      "A dot in the corner. Your alarm fires anyway — alarms are cheap, danger is rare.",
      "It moved, then stilled. Notice your prediction ('it will run at me') failing.",
      "Darting looks like intent. It isn't — it's how small things stay alive.",
      "Near your feet and… nothing happens. Let 'nothing happens' sink all the way in.",
      "Eye level, on the wall. You've seen the whole truth of it now — and stayed."
    ]
  },
  snakes: {
    realmName: "The Dry Trail",
    epithet: "where the grass moves",
    line: "A rope on a path once stopped my heart. I want my heart back.",
    clearedLine: "The grass moves. Sometimes it's just the wind. You can tell now.",
    whispers: [
      "It's basking, not hunting. Most of a snake's day is spent doing nothing at all.",
      "It slides, it settles. Stillness — yours — is a language it understands.",
      "It crossed your path and kept going. You were never the destination.",
      "It rose to look. Being seen and standing slow-and-still is your power here.",
      "Rush it and it warns; move gently and it settles. Calm is a skill you now own."
    ]
  },
  heights: {
    realmName: "The Summit",
    epithet: "where the ground looks up at you",
    line: "It's not the falling. It's the pull of the edge. I want to stand there and just… look.",
    clearedLine: "The drop is still deep. Your legs just no longer vote against you.",
    whispers: [
      "One step of height, same legs. The wobble is a guess your body makes, not a fact.",
      "Hold the rail if you need it — then loosen one finger. That's how trust starts.",
      "Looking down is allowed. The swoop in your stomach rises, peaks, and passes.",
      "Wind is information, not threat. The building held everyone before you.",
      "The edge, respected — not feared. That difference is the whole climb."
    ]
  },
  dark: {
    realmName: "The House at Night",
    epithet: "where shapes grow eyes",
    line: "I know there's nothing there. I just want my body to know it too.",
    clearedLine: "The dark is just the room with the lights off. It always was.",
    whispers: [
      "Dim is a good teacher. Your eyes adjust faster than your fear predicts.",
      "Long shadows are geometry, not creatures. Watch one until it's boring.",
      "In low light the mind fills gaps with monsters. Notice it doing it — that's the trick.",
      "Your own breath is the loudest thing here. That's how safe this room is.",
      "Total dark, and you're still you. Nothing was added when the light left."
    ]
  },
  enclosed: {
    realmName: "The Narrow Passage",
    epithet: "where the walls stay put",
    line: "Elevators, tunnels, tight rooms — my chest decides before I do. I'm taking the decision back.",
    clearedLine: "Small rooms are just rooms. Your breath fits in all of them.",
    whispers: [
      "A roomy space to start. Map the exits once, then stop checking — that's the rep.",
      "Walls in reach ≠ walls closing in. Touch one. It's just standing there.",
      "Doors close. Air keeps arriving. The chest-squeeze is a false fuel gauge.",
      "Shoulder-width walls, full-size breaths. Prove it slowly, on purpose.",
      "Stillness in the narrowest place. You didn't need the room — you needed the calm."
    ]
  },
  needles: {
    realmName: "The Late Clinic",
    epithet: "where the small sharp things wait",
    line: "Two seconds of sting, and I've lost years to it. Skipped the jab, skipped the blood test, lied about both.",
    clearedLine: "The tray is a tray. You hold out your arm, and you say when.",
    whispers: [
      "It's sealed, it's across the room, and your body has already decided. Look at it anyway, until it's an object.",
      "In your hand it weighs almost nothing. Fear had made it heavier.",
      "Watching is the brave part. Looking away keeps the picture in your head, and the one in your head is worse.",
      "Light-headed? Tense everything: arms, legs, middle. This is the one fear where clenching is the skill.",
      "You said when. It was two seconds long. Now your body knows the real length of it."
    ]
  },
  flying: {
    realmName: "The Evening Flight",
    epithet: "where the door closes behind you",
    line: "Everyone I love lives one flight away. I've been sending parcels.",
    clearedLine: "The plane bumps along the sky the way a car bumps along a road. You read your book.",
    whispers: [
      "Watch one leave. Then another. The thing you dread happens all evening, and nobody at the window looks up.",
      "The aisle is long and the seat is small. You chose both. Keep walking.",
      "Every noise has a name. Unnamed, it's a disaster. Named, it's a wheel or a pump.",
      "It pushes you back because it's working. Open your hands; the armrest isn't holding the plane up.",
      "Watch the water in the cup. Your stomach says you fell a mile. The water says a hand's width."
    ]
  },
  water: {
    realmName: "The Still Lake",
    epithet: "where the floor goes away",
    line: "It isn't the water I can see. It's the water under that.",
    clearedLine: "The lake is as deep as it ever was. It holds you up all the same.",
    whispers: [
      "Cold over your feet, and nothing else. Let the lake be only as deep as it is where you're standing.",
      "Look down, not away. Black water isn't hiding something. It's just deep.",
      "The gasp is the cold, not the danger. It fades in about a minute if you let it.",
      "Lie back. You don't hold yourself up in water. You stop pushing yourself down.",
      "Nothing under you, and you're floating on it. Respect it, stay near the boat, and look."
    ]
  }
};
// Fallback realm flavour for custom / legacy phobias so every ladder still
// renders as a realm even if it isn't one of the nine featured fears.
// Trial names/descriptions through the content layer (level.<key>.<i>.title /
// .desc in the fa pack). English falls straight through to the data.
function lvTitle(key, i) { const lv = PHOBIAS[key] && PHOBIAS[key].levels[i]; return lv ? t(`level.${key}.${i}.title`, lv.title) : ""; }
function lvDesc(key, i)  { const lv = PHOBIAS[key] && PHOBIAS[key].levels[i]; return lv && lv.desc ? t(`level.${key}.${i}.desc`, lv.desc) : ""; }
// Fear names through the same layer: "Dogs" (phobia.<key>.label) and the
// clinical "Cynophobia" (phobia.<key>.name).
function phLabel(key) { const p = PHOBIAS[key]; return p ? t(`phobia.${key}.label`, p.label) : key; }
function phName(key)  { const p = PHOBIAS[key]; return p ? t(`phobia.${key}.name`, p.name || "") : ""; }

function realmOf(key) {
  const p = PHOBIAS[key];
  const base = REALMS[key] || {
    realmName: p ? `The Realm of ${p.label}` : "An Unmapped Realm",
    epithet: "a fear you carry",
    line: "I named this fear myself. That's already half the map.",
    clearedLine: "You walked the whole path you drew.",
    whispers: [
      "Starting small isn't cheating — it's how the nervous system actually learns.",
      "Stay until the alarm gets bored. Boredom is progress wearing a disguise.",
      "Notice what you predicted, and what actually happened. Mind the gap.",
      "The urge to leave will crest and pass. Watch it like weather.",
      "The last step is just the first step, repeated by someone braver — you."
    ]
  };
  // Content-layer localization: structured keys ("realm.dogs.name") resolve
  // through t(); English mode returns `base` untouched since the en pack
  // omits content keys and t() falls back to the string passed here.
  if (window.I18n && window.I18n.currentLanguage() !== "en") {
    return Object.assign({}, base, {
      realmName:    t(`realm.${key}.name`,     base.realmName),
      epithet:      t(`realm.${key}.epithet`,  base.epithet),
      line:         t(`realm.${key}.line`,     base.line),
      clearedLine:  t(`realm.${key}.cleared`,  base.clearedLine),
      whispers:     (base.whispers || []).map((w, i) => t(`realm.${key}.whisper.${i}`, w)),
    });
  }
  return base;
}
// ---------- Reading the dog: the body-language catalogue ----------
// Shared by the dog scene's coach (module scope, which reads these globals)
// and the realm page's field guide. Every entry is something the scene
// really animates; `look` is what a prompt describes (so the player learns
// WHAT to look at), `means` is the reading shown after they answer.
const DOG_READ_CLASSES = {
  calm:  { dot: "🟢", key: "1", label: "Relaxed" },
  alert: { dot: "🟡", key: "2", label: "Alert / excited" },
  space: { dot: "🔴", key: "3", label: "Uneasy — give space" },
};
// Every entry is something the scene really animates. `look` is what the
// prompt describes (so the player learns WHAT to look at); `means` is the
// reading, shown after they answer.
const DOG_SIGNALS = {
  sniff:       { cls: "calm",  icon: "👃", name: "Nose to the ground",  look: "nose down, tail loose, busy with the ground",
                 means: "Sniffing is a dog reading its news. Relaxed — and not about you." },
  drink:       { cls: "calm",  icon: "💧", name: "Drinking",            look: "head in the bowl, lapping",
                 means: "A dog that drinks with you nearby is at ease. Nobody stops for water mid-attack." },
  sit:         { cls: "calm",  icon: "🐕", name: "Settles into a sit",  look: "weight back on its haunches, still",
                 means: "Sitting is a calm, low-energy pose. A dog about to charge doesn't sit down first." },
  lie:         { cls: "calm",  icon: "💤", name: "Lies down",           look: "belly on the ground, chin low",
                 means: "Lying down is about as relaxed as a dog gets." },
  headTilt:    { cls: "calm",  icon: "❔", name: "Head tilt",           look: "head cocked to one side, ears forward",
                 means: "Curiosity — it's trying to place a sound or a word." },
  playBow:     { cls: "calm",  icon: "🙇", name: "Play bow",            look: "chest down, rump up, tail going",
                 means: "A play bow means \"this is a game\". It's the opposite of a threat." },
  shake:       { cls: "calm",  icon: "💦", name: "Shake-off",           look: "a full-body shake, like after a bath",
                 means: "Dogs shake off to reset after a moment of excitement or tension. Something just ended." },
  lookAway:    { cls: "calm",  icon: "↪️", name: "Looks away",          look: "it turns its head away from your stare",
                 means: "A calming signal: \"no trouble here\". To a dog a long stare is rude — softening your eyes answers it." },
  greet:       { cls: "calm",  icon: "👋", name: "Wiggly hello",        look: "loose, wiggly body, tail sweeping",
                 means: "A friendly greeting. Loose and wiggly is exactly the body language you want to see." },
  alertWatch:  { cls: "alert", icon: "👀", name: "Ears up, watching",   look: "standing still, ears up, eyes on you",
                 means: "Alert means paying attention — not planning an attack. Most dogs look, decide, and relax." },
  soundGlance: { cls: "alert", icon: "👂", name: "Heard something",     look: "head snaps round to a sound",
                 means: "Something past the fence caught its ear. Alert — and not about you at all." },
  alertBark:   { cls: "alert", icon: "🔊", name: "A bark or two",       look: "a bark, then back to watching",
                 means: "A bark is a dog's voice: \"hey — something's up\". Loud is not the same as dangerous." },
  excitedBark: { cls: "alert", icon: "🎉", name: "Excited barking",     look: "tail high and wagging hard, bouncing, barking",
                 means: "Excited, not angry — the loose body and the wagging tail give it away. Big noise, friendly engine." },
  runOver:     { cls: "alert", icon: "💨", name: "Bounds over",         look: "running at you, tail up, loose and bouncy",
                 means: "A bouncy run with a wagging tail is an excited greeting. Watch where it stops: it always stops." },
  startled:    { cls: "space", icon: "😟", name: "Startled",            look: "a flinch, tail tucked, ears back",
                 means: "This dog got a fright — from you. Slow down and give it room. A scared dog needs space, not a stare." },
  warning:     { cls: "space", icon: "✋", name: "A warning",           look: "body stiff, hard stare, a low growl",
                 means: "A warning — dogs growl so they DON'T have to bite. Pause, soften your eyes, give it a step. That's reading it right, not running away." },
};
const DOG_SIGNAL_ORDER = Object.keys(DOG_SIGNALS);
function dogSignalText(id, field) {
  const s = DOG_SIGNALS[id];
  return s ? t(`dogsig.${id}.${field}`, s[field]) : "";
}
function dogClassLabel(cls) {
  const c = DOG_READ_CLASSES[cls];
  return c ? t(`dogcls.${cls}`, c.label) : cls;
}
// The field guide — which signals this traveler has met and named. Lives in
// the character's slice so it follows the traveler, not the device.
function dogFieldGuide() {
  try { const cs = activeCharSlice(); return cs.dogReads || (cs.dogReads = {}); } catch { return {}; }
}
function recordDogRead(id, right) {
  try {
    const g = dogFieldGuide();
    const e = g[id] || (g[id] = { seen: 0, right: 0, first: Date.now() });
    e.seen++; if (right) e.right++;
    saveState();
    return e.seen === 1;
  } catch { return false; }
}

// ---------- What the alarm predicts (the feared OUTCOME, not the feeling) ----
// The predict screen used to ask only "how anxious will you feel?" — useful,
// but it never names the catastrophe the phobia is actually built on. Naming
// it ("it'll run at me"), rating how sure you are, then checking it against
// what the dog really did — and re-rating — is the core of modern exposure
// work (expectancy violation). `check(ev)` reads the scene's evidence.
const DOG_FEARS = [
  { id: "run",   text: "It'll run at me" },
  { id: "jump",  text: "It'll jump up on me" },
  { id: "bite",  text: "It'll bite or snap at me" },
  { id: "bark",  text: "It'll bark at me" },
  { id: "stare", text: "It'll stare me down" },
  { id: "panic", text: "I'll panic and have to leave" },
];
function dogFearText(id) {
  const f = DOG_FEARS.find((x) => x.id === id);
  return f ? t(`dogfear.${id}`, f.text) : "";
}
let pendingExpect = null;   // { phobia, level, fear, belief, ts } — set at the gate
// What actually happened, in plain words, for one feared outcome. Returns
// { happened, line }. `name` is the dog's name.
function dogRealityFor(fear, ev, name, early) {
  const n = escapeHtml(name || "the dog");
  const md = ev && ev.minDist != null ? ev.minDist : null;
  switch (fear) {
    case "run":
      return ev.ranAtYou > 0
        ? { happened: true, line: tf("rc.runYes", "{dog} did run over — {k} time(s). It stopped short every time{md}. Then it did dog things.", { dog: n, k: ev.ranAtYou, md: md != null ? tf("rc.closest", " (closest: {m} m)", { m: md }) : "" }) }
        : { happened: false, line: tf("rc.runNo", "{dog} never ran at you.{md}", { dog: n, md: md != null ? " " + tf("rc.closestS", "The closest it came was {m} m.", { m: md }) : "" }) };
    case "jump":
      return ev.jumped > 0
        ? { happened: true, line: tf("rc.jumpYes", "{dog} jumped up — and got down again.", { dog: n }) }
        : { happened: false, line: tf("rc.jumpNo", "{dog} never jumped up. Not once.", { dog: n }) };
    case "bite":
      return { happened: false, line: tf("rc.biteNo", "No bite, no snap, no teeth. {extra}", { extra: md != null ? tf("rc.closestS", "The closest it came was {m} m.", { m: md }) : "" }) };
    case "bark":
      return ev.barks > 0
        ? { happened: true, line: tf("rc.barkYes", "It barked — {k} time(s). Loud, and only loud: after every bark you were still standing, and nothing followed it.", { k: ev.barks }) }
        : { happened: false, line: t("rc.barkNo", "It didn't bark at all.") };
    case "stare":
      return ev.stareSec > 6
        ? { happened: true, line: tf("rc.stareYes", "It looked at you for about {s}s in all — and every time, it looked away again or went back to its business. Watching is how dogs keep track, not a plan.", { s: ev.stareSec }) }
        : { happened: false, line: t("rc.stareNo", "It barely looked at you. You were not that interesting — which is most encounters with dogs.") };
    case "panic":
      return early
        ? { happened: true, line: tf("rc.panicYes", "You stepped out — always allowed. Your alarm had reached {p}; next time, see if you can stay one breath past the top.", { p: ev.peak }) }
        : { happened: false, line: tf("rc.panicNo", "Your alarm peaked at {p} and came down to {e} — and you were still in the room when it did.", { p: ev.peak, e: ev.end }) };
    default:
      return { happened: false, line: "" };
  }
}

// ---------- Spiders: reading the spider, what the alarm predicts ----------
// Same shape as the dog catalogue: every signal is something the cellar
// scene really animates; `look` is the prompt, `means` the reading. The
// appraisal that matters for spider fear is where it's GOING and why:
// most spider movement is relocating or fleeing, not approaching.
const SPIDER_READ_CLASSES = {
  calm:  { dot: "🟢", key: "1", label: "Resting — busy with itself" },
  move:  { dot: "🟡", key: "2", label: "Going somewhere", tone: "alert" },
  space: { dot: "🔴", key: "3", label: "Startled — give it room" },
};
const SPIDER_SIGNALS = {
  still:    { cls: "calm",  icon: "🕷", name: "Perfectly still",      look: "legs folded in, not a twitch",
              means: "Spiders spend most of their lives exactly like this — waiting, not plotting. Still means still." },
  feel:     { cls: "calm",  icon: "〰", name: "Tapping the air",       look: "front legs lifting and tapping, body still",
              means: "Spiders feel their way through the world. The tapping is it reading vibrations — curiosity, not a target lock." },
  flick:    { cls: "calm",  icon: "🦵", name: "Flicks a leg",          look: "one leg lifts, shakes, settles",
              means: "Shaking off dust or a thread. A spider tidying itself is busy with itself — you aren't in its plans." },
  wander:   { cls: "move",  icon: "🧭", name: "Wanders a few steps",   look: "a slow walk, a stop, a few more steps",
              means: "Exploring the floor. It can barely see you — 'toward you' is just where the floor happens to go." },
  dart:     { cls: "move",  icon: "💨", name: "A sudden dash",         look: "a fast burst across open floor, then a dead stop",
              means: "Open floor is dangerous for small things, so they cross it fast. A dash is it getting to cover — not a charge." },
  turnAway: { cls: "move",  icon: "↪️", name: "Turns off",             look: "it changes course, away from you",
              means: "Given the choice, a spider moves away from big warm things. You are a big warm thing." },
  stilt:    { cls: "space", icon: "⬆️", name: "Rises up on its legs",  look: "body lifted high, legs straight, very still",
              means: "A startled spider rises to run. It's getting ready to leave — give it a moment and it will." },
  crouch:   { cls: "space", icon: "⤵️", name: "Crouches low",          look: "body pressed down, legs bunched under it",
              means: "A crouch means you came fast and it's startled. If it jumps, it jumps to get away — and it stops short." },
};
const SPIDER_FEARS = [
  { id: "run",   text: "It'll run at me" },
  { id: "jump",  text: "It'll jump at me" },
  { id: "crawl", text: "It'll crawl on me" },
  { id: "bite",  text: "It'll bite me" },
  { id: "lose",  text: "It'll dart off and I won't know where it is" },
  { id: "panic", text: "I'll panic and have to leave" },
];
function spiderRealityFor(fear, ev, name, early) {
  const md = ev && ev.minDist != null ? ev.minDist : null;
  const closest = md != null ? " " + tf("rc.closestS", "The closest it came was {m} m.", { m: md }) : "";
  const darts = (ev.kinds && ev.kinds.dart) || 0;
  switch (fear) {
    case "run":
      return ev.ranAtYou > 0
        ? { happened: true, line: tf("rc.sp.runYes", "It came your way {k} time(s) — and stopped, or turned off, every time.{c}", { k: ev.ranAtYou, c: closest }) }
        : { happened: false, line: tf("rc.sp.runNo", "It never ran at you. When it moved, it moved somewhere else.{c}", { c: closest }) };
    case "jump":
      return ev.jumped > 0
        ? { happened: true, line: tf("rc.sp.jumpYes", "It jumped {k} time(s) — and landed short of you every time. A startled jump is an escape that points the wrong way, not an attack.", { k: ev.jumped }) }
        : { happened: false, line: t("rc.sp.jumpNo", "It never jumped. Not once.") };
    case "crawl":
      return { happened: false, line: tf("rc.sp.crawlNo", "It never touched you.{c} Spiders avoid big warm bodies — climbing onto one is the last thing it wants.", { c: closest }) };
    case "bite":
      return { happened: false, line: tf("rc.sp.biteNo", "No bite.{c} House spiders almost never bite people, and when cornered their first choice is always to run.", { c: closest }) };
    case "lose":
      return darts > 0
        ? { happened: true, line: tf("rc.sp.loseYes", "It dashed {k} time(s) — and every time it stopped again a few steps on. Fast is not the same as gone.", { k: darts }) }
        : { happened: false, line: t("rc.sp.loseNo", "It never vanished. It stayed where you could see it the whole time.") };
    case "panic":
      return early
        ? { happened: true, line: tf("rc.panicYes", "You stepped out — always allowed. Your alarm had reached {p}; next time, see if you can stay one breath past the top.", { p: ev.peak }) }
        : { happened: false, line: tf("rc.sp.panicNo", "Your alarm peaked at {p} and came down to {e} — and you were still in the cellar when it did.", { p: ev.peak, e: ev.end }) };
    default:
      return { happened: false, line: "" };
  }
}

// ---------- Snakes ----------
// The appraisal for snake fear: at ease vs curious vs defensive. Tongue
// flicks read as menace to a frightened eye; they are smell.
const SNAKE_READ_CLASSES = {
  calm:    { dot: "🟢", key: "1", label: "At ease" },
  curious: { dot: "🟡", key: "2", label: "Curious — tasting the air", tone: "alert" },
  space:   { dot: "🔴", key: "3", label: "Defensive — give it room" },
};
const SNAKE_SIGNALS = {
  bask:     { cls: "calm",    icon: "☀️", name: "Basking",               look: "loosely coiled in the sun, barely moving",
              means: "Warming up. A snake in the sun is charging its batteries, not waiting for you." },
  glide:    { cls: "calm",    icon: "〰", name: "Glides along",           look: "stretched out, a slow side-to-side slide",
              means: "Stretched out and gliding is a relaxed snake going about its day. You're terrain, not a target." },
  leave:    { cls: "calm",    icon: "↪️", name: "Slides away",            look: "it turns and glides off, away from you",
              means: "Given a choice, a snake chooses away. Most real encounters end exactly like this." },
  flick:    { cls: "curious", icon: "👅", name: "Tongue flicking",        look: "the tongue flicks out, in, out",
              means: "The tongue is its nose — it collects smells from the air. Curiosity, not a threat." },
  sniff:    { cls: "curious", icon: "👃", name: "Fast flicks, facing you", look: "quick tongue flicks, head turned your way",
              means: "It's smelling YOU. Interested and unsure. Staying still lets it decide you're not a problem." },
  lookUp:   { cls: "curious", icon: "👀", name: "Lifts its head",         look: "the front of the body raised a little, head steady",
              means: "Having a look around — snakes lift their heads to see further. Not a strike posture." },
  rear:     { cls: "space",   icon: "⬆️", name: "Rears up",               look: "neck raised high, head facing you",
              means: "A defensive display: it's trying to look big so you'll leave it alone. Pause and give it room — that's reading it right, not running away." },
  sCoil:    { cls: "space",   icon: "🌀", name: "Pulls into an S",        look: "neck drawn back into an S, head level and still",
              means: "An S is a warning: \"too close\". A step back and it relaxes. A strike from here is a warning shot that stops short." },
};
const SNAKE_FEARS = [
  { id: "come",   text: "It'll come at me" },
  { id: "strike", text: "It'll strike at me" },
  { id: "bite",   text: "It'll bite me" },
  { id: "chase",  text: "It'll chase me if I move" },
  { id: "rear",   text: "It'll rear up at me" },
  { id: "panic",  text: "I'll panic and have to leave" },
];
function snakeRealityFor(fear, ev, name, early) {
  const md = ev && ev.minDist != null ? ev.minDist : null;
  const closest = md != null ? " " + tf("rc.closestS", "The closest it came was {m} m.", { m: md }) : "";
  const K = ev.kinds || {}, N = ev.notes || {};
  const strikes = N.strike || 0, rears = (N.rear || 0), leaves = N.leave || 0;
  switch (fear) {
    case "come":
      return ev.ranAtYou > 0
        ? { happened: true, line: tf("rc.sn.comeYes", "It moved your way {k} time(s) — crossing, not hunting — and turned off again.{c}", { k: ev.ranAtYou, c: closest }) }
        : { happened: false, line: tf("rc.sn.comeNo", "It never came at you.{c}{l}", { c: closest, l: leaves ? " " + t("rc.sn.left", "When it moved, it moved away.") : "" }) };
    case "strike":
      return strikes > 0
        ? { happened: true, line: tf("rc.sn.strikeYes", "It struck {k} time(s) — at the air, stopping well short of you, and then pulled back. A strike like that is a warning shot: \"that's close enough\".", { k: strikes }) }
        : { happened: false, line: tf("rc.sn.strikeNo", "It never struck.{c}", { c: closest }) };
    case "bite":
      return { happened: false, line: tf("rc.sn.biteNo", "No bite.{c} Snakes bite people almost only when they're stepped on or grabbed.", { c: closest }) };
    case "chase":
      return { happened: false, line: ev.escapes > 0
        ? tf("rc.sn.chaseEsc", "You stepped back {k} time(s). It never followed — not once.", { k: ev.escapes })
        : t("rc.sn.chaseNo", "It never followed you. Snakes don't chase people — they can't see much point in us.") };
    case "rear":
      return rears > 0
        ? { happened: true, line: tf("rc.sn.rearYes", "It reared {k} time(s) — and you were still standing after every one. Looking big is how it asks for room.", { k: rears }) }
        : { happened: false, line: t("rc.sn.rearNo", "It never reared up at you.") };
    case "panic":
      return early
        ? { happened: true, line: tf("rc.panicYes", "You stepped out — always allowed. Your alarm had reached {p}; next time, see if you can stay one breath past the top.", { p: ev.peak }) }
        : { happened: false, line: tf("rc.sn.panicNo", "Your alarm peaked at {p} and came down to {e} — and you were still on the trail when it did.", { p: ev.peak, e: ev.end }) };
    default:
      return { happened: false, line: "" };
  }
}

// ---------- Place realms: heights, the dark, tight spaces ----------
// No animal to read here, so the prompts are about what you notice: a
// sensation in your own body, the place doing what places do, or (the answer
// fear always gives) real danger. Learning to tell a loud alarm from a real
// problem IS the skill — interoceptive exposure and threat appraisal.
const HEIGHTS_READ_CLASSES = {
  body:   { dot: "💓", key: "1", label: "My body's alarm", tone: "calm" },
  place:  { dot: "🏗", key: "2", label: "Just how high places are", tone: "alert" },
  danger: { dot: "⚠️", key: "3", label: "Actually unsafe", tone: "space" },
};
const HEIGHTS_SIGNALS = {
  legs:   { cls: "body",  icon: "🦵", name: "Jelly legs",            look: "your knees feel soft, like they might not hold",
            means: "Adrenaline sends blood to the big muscles and makes them tremble. Your legs are fine — they're just ready to run. You're standing on them right now." },
  pull:   { cls: "body",  icon: "🌀", name: "The pull",              look: "a tug, as if the drop were drawing you toward it",
            means: "Most people feel it at an edge — the 'high place phenomenon'. It's your balance system double-checking, not a wish or a warning. It passes." },
  swim:   { cls: "body",  icon: "〰", name: "The view swims",        look: "the horizon seems to tilt and swim",
            means: "Up high your eyes lose close reference points, so balance leans on your inner ear — and the scene seems to move. It's a known height effect, not you falling." },
  sway:   { cls: "place", icon: "🌉", name: "It flexes",             look: "the walkway moves a tiny bit under your feet",
            means: "Towers and bridges are built to flex. A structure that gives a little under load is doing exactly what it was designed to do." },
  gust:   { cls: "place", icon: "💨", name: "A gust",                look: "a gust of wind pushes at your jacket",
            means: "Wind is stronger up high, and it feels like more than it is. A gust that tugs your sleeve can't move a standing adult off their feet." },
  rattle: { cls: "place", icon: "🔩", name: "The railing rattles",   look: "the railing rattles when you shake it",
            means: "Railings are loose-fitted and rated to hold a crowd leaning on them. Rattle is noise, not weakness." },
  coin:   { cls: "place", icon: "🪙", name: "A long fall",           look: "the coin takes a long time to land",
            means: "That's just how far down it is — the drop is real, and so is the rail between you and it. Height isn't danger; falling is, and nothing here is making you fall." },
};
const HEIGHTS_FEARS = [
  { id: "fall",   text: "I'll fall" },
  { id: "rail",   text: "The railing will give way" },
  { id: "pull",   text: "I'll feel pulled over the edge" },
  { id: "dizzy",  text: "I'll get so dizzy I lose my balance" },
  { id: "freeze", text: "I'll freeze and won't be able to move" },
  { id: "panic",  text: "I'll panic and have to leave" },
];
function heightsRealityFor(fear, ev, name, early) {
  const N = ev.notes || {};
  const edgeS = ev.engagedSec || 0;
  switch (fear) {
    case "fall":
      return { happened: false, line: tf("rc.h.fall", "You were at the edge for about {s}s. Your feet stayed exactly where you put them.", { s: edgeS }) };
    case "rail":
      return N.shake
        ? { happened: false, line: tf("rc.h.railShook", "You shook it {k} time(s). It rattled, and it held every time — railings are rated for a crowd leaning on them.", { k: N.shake }) }
        : { happened: false, line: t("rc.h.railHeld", "It held. You didn't test it this time — next time, give it a shake and watch it hold.") };
    case "pull":
      return N.lean
        ? { happened: true, line: t("rc.h.pullYes", "You felt the edge, and you leaned — and your body kept you exactly where you chose to be. The pull is a sensation, not an instruction.") }
        : { happened: false, line: t("rc.h.pullNo", "Nothing pulled you anywhere. You stood where you chose to stand.") };
    case "dizzy":
      return (N.swim || 0) > 0
        ? { happened: true, line: t("rc.h.dizzyYes", "The view swam — and you stayed standing through it. Dizzy and unbalanced turned out to be two different things.") }
        : { happened: false, line: t("rc.h.dizzyNo", "You stayed steady on your feet the whole time.") };
    case "freeze":
      return (N.moved || 0) > 0.4
        ? { happened: false, line: tf("rc.h.freezeNo", "You moved about {m} m while you were near the edge. Your legs worked the whole time.", { m: (+N.moved).toFixed(1) }) }
        : { happened: false, line: t("rc.h.freezeStill", "You stood still — by choice. When you wanted to move, you could.") };
    case "panic":
      return early
        ? { happened: true, line: tf("rc.panicYes", "You stepped out — always allowed. Your alarm had reached {p}; next time, see if you can stay one breath past the top.", { p: ev.peak }) }
        : { happened: false, line: tf("rc.h.panicNo", "Your alarm peaked at {p} and came down to {e} — and you were still up there when it did.", { p: ev.peak, e: ev.end }) };
    default: return { happened: false, line: "" };
  }
}

const DARK_READ_CLASSES = {
  house:  { dot: "🏠", key: "1", label: "The house being a house", tone: "calm" },
  mind:   { dot: "🌫", key: "2", label: "My mind filling in the dark", tone: "alert" },
  threat: { dot: "👤", key: "3", label: "Something is there", tone: "space" },
};
const DARK_SIGNALS = {
  creak:   { cls: "house", icon: "🪵", name: "A creak",              look: "a creak from somewhere in the floor",
             means: "Wood shrinks as a house cools at night. Every house creaks after dark — it's the building, settling." },
  tap:     { cls: "house", icon: "🌿", name: "Tapping at the window", look: "tap… tap… on the window glass",
             means: "A branch moving in the wind, touching the glass. In daylight you'd never notice it." },
  hum:     { cls: "house", icon: "🔌", name: "A hum, then a click",   look: "a low hum from downstairs, then a click, then quiet",
             means: "The fridge compressor switching off. Houses have a whole night-time soundtrack you only hear when it's quiet." },
  curtain: { cls: "house", icon: "🪟", name: "The curtain stirs",     look: "the curtain moves, just slightly",
             means: "A draft through the window frame. Air moves in a room even when nothing else does." },
  figure:  { cls: "mind",  icon: "🧥", name: "A tall shape",          look: "a tall, dark shape standing against the wall",
             means: "In the dark your brain fills gaps with the shapes it's primed to fear. With a little light: a coat on a hook." },
  eyes:    { cls: "mind",  icon: "✨", name: "Two points of light",   look: "two small points of light low in the corner",
             means: "The standby light on a charger, doubled in the mirror. Eyes are one of the first things a frightened brain looks for." },
  shadow:  { cls: "mind",  icon: "🌑", name: "Something moved",       look: "at the edge of your vision, something seemed to move",
             means: "Your side vision is built to catch motion and is poor at detail — in low light it 'sees' movement that isn't there. Look straight at it: nothing." },
};
const DARK_FEARS = [
  { id: "someone", text: "Something is in the room with me" },
  { id: "sound",   text: "I'll hear something I can't explain" },
  { id: "shape",   text: "I'll see something I can't explain" },
  { id: "touch",   text: "Something will touch me" },
  { id: "lost",    text: "I won't be able to find my way out" },
  { id: "panic",   text: "I'll panic and have to leave" },
];
function darkRealityFor(fear, ev, name, early) {
  const K = ev.kinds || {}, N = ev.notes || {};
  const sounds = (N.creak || 0) + (N.tap || 0) + (N.hum || 0);
  const shapes = (N.figure || 0) + (N.eyes || 0) + (N.shadow || 0) + (N.curtain || 0);
  switch (fear) {
    case "someone":
      return { happened: false, line: N.hall
        ? t("rc.d.someoneHall", "The landing held three doors, a radiator, a coat on a hook — and you. Nothing else, at any point.")
        : t("rc.d.someone", "The room held a bed, a wardrobe, a chair, a coat on a hook — and you. Nothing else, at any point.") };
    case "sound":
      return sounds
        ? { happened: true, line: tf("rc.d.soundYes", "You heard {k} sound(s) in the dark — and every one had an ordinary cause: the floor, the branch, the fridge.", { k: sounds }) }
        : { happened: false, line: t("rc.d.soundNo", "The house stayed quiet the whole time.") };
    case "shape":
      return shapes
        ? { happened: true, line: tf("rc.d.shapeYes", "You saw {k} thing(s) your mind didn't like — and each was the room: a coat, a charger light, a curtain, a trick of side vision.", { k: shapes }) }
        : { happened: false, line: t("rc.d.shapeNo", "Nothing in the dark turned into anything.") };
    case "touch":
      return { happened: false, line: t("rc.d.touch", "Nothing touched you. The only thing that moved in that room was you.") };
    case "lost":
      return (N.moved || 0) > 1
        ? { happened: false, line: tf("rc.d.lostNo", "You walked about {m} m in the dark, and the door was right where you left it the whole time.", { m: (+N.moved).toFixed(0) }) }
        : { happened: false, line: t("rc.d.lostStill", "The door stayed exactly where it was — a few steps behind you the whole time.") };
    case "panic":
      return early
        ? { happened: true, line: tf("rc.panicYes", "You stepped out — always allowed. Your alarm had reached {p}; next time, see if you can stay one breath past the top.", { p: ev.peak }) }
        : { happened: false, line: tf("rc.d.panicNo", "Your alarm peaked at {p} and came down to {e} — and you were still in the dark when it did.", { p: ev.peak, e: ev.end }) };
    default: return { happened: false, line: "" };
  }
}

const ENCLOSED_READ_CLASSES = {
  body:   { dot: "💓", key: "1", label: "My body's alarm", tone: "calm" },
  place:  { dot: "🔧", key: "2", label: "The space doing its thing", tone: "alert" },
  danger: { dot: "⚠️", key: "3", label: "Something's actually wrong", tone: "space" },
};
const ENCLOSED_SIGNALS = {
  breath: { cls: "body",  icon: "🫁", name: "Tight breath",         look: "each breath feels like it isn't quite enough",
            means: "Anxiety makes breathing feel shallow even when there's plenty of air. The air in here is fine — a small room holds hours of it." },
  heat:   { cls: "body",  icon: "🔥", name: "Hot face",             look: "your face and neck feel hot",
            means: "Adrenaline flushes blood to the skin. You're not overheating — the room hasn't changed temperature." },
  closer: { cls: "body",  icon: "↔️", name: "The walls feel closer", look: "the walls seem closer than they were",
            means: "Fear narrows your attention, and the space looks smaller. Measure it: same size as when you walked in." },
  exit:   { cls: "body",  icon: "🚪", name: "The urge to get out",  look: "a strong pull to get out, right now",
            means: "The urge peaks and passes like any wave. You can get out any time — and you don't have to, to be safe." },
  hum:    { cls: "place", icon: "〰", name: "A hum",                look: "a steady hum and a faint vibration",
            means: "Fans, motors and lights hum. It's the building's machinery working, and it means air is moving." },
  knock:  { cls: "place", icon: "🥁", name: "Loud knocking",        look: "a loud, rhythmic knocking starts up",
            means: "That's the scanner's coils switching — loud, harmless, and the sign it's working. Every MRI sounds like this." },
  vent:   { cls: "place", icon: "🌬️", name: "A breath of air",      look: "cool air brushes your face",
            means: "The ventilation. Fresh air, moving through the space the whole time." },
  latch:  { cls: "place", icon: "🔒", name: "The latch clicks",     look: "the door clicks shut behind you",
            means: "A latch, not a lock. It opens from the inside with one push, the same as it did a minute ago." },
};
const ENCLOSED_FEARS = [
  { id: "air",     text: "I'll run out of air" },
  { id: "walls",   text: "The walls will close in on me" },
  { id: "trapped", text: "I'll be trapped and can't get out" },
  { id: "faint",   text: "I'll faint" },
  { id: "control", text: "I'll lose control" },
  { id: "panic",   text: "I'll panic and have to leave" },
];
function enclosedRealityFor(fear, ev, name, early) {
  const N = ev.notes || {};
  const mins = Math.max(1, Math.round((ev.engagedSec || 0) / 6) / 10);
  switch (fear) {
    case "air":
      return { happened: false, line: tf("rc.e.air", "You breathed the whole time — about {s}s in there, in a space that holds hours of air. The air never ran low; the feeling did.", { s: ev.engagedSec || 0 }) };
    case "walls":
      return { happened: false, line: N.mri
        ? t("rc.e.wallsMri", "The bore never moved. If it seemed closer, that was fear narrowing your view — it kept its size every second.")
        : t("rc.e.walls", "The walls never moved. If they seemed to, that was fear narrowing your view — the room kept its size every second.") };
    case "trapped":
      if (N.mri) return (N.out || 0) > 0
        ? { happened: false, line: tf("rc.e.trappedMriOut", "You asked to come out {k} time(s) — the table slid out every time.", { k: N.out }) }
        : { happened: false, line: t("rc.e.trappedMriNo", "You stayed in. One squeeze of the ball would have brought you out, any second.") };
      if (N.lift && (N.floors || 0) > 0) return { happened: false, line: tf("rc.e.trappedLift", "The doors stayed shut between floors, then opened — {f} floor(s), every one.", { f: N.floors }) };
      return (N.door || 0) > 0
        ? { happened: false, line: tf("rc.e.trappedOpened", "You opened the door {k} time(s) — it opened every time, first push.", { k: N.door }) }
        : { happened: false, line: t("rc.e.trappedNo", "The door stayed shut because you left it shut. It would have opened with one push at any moment.") };
    case "faint":
      return { happened: false, line: t("rc.e.faint", "You stayed upright and awake. Anxiety pushes blood pressure up, not down — fainting from panic is rare.") };
    case "control":
      return { happened: false, line: t("rc.e.control", "You felt the alarm — and you still chose what to do, second by second. That's what control looks like.") };
    case "panic":
      return early
        ? { happened: true, line: tf("rc.panicYes", "You stepped out — always allowed. Your alarm had reached {p}; next time, see if you can stay one breath past the top.", { p: ev.peak }) }
        : { happened: false, line: tf("rc.e.panicNo", "Your alarm peaked at {p} and came down to {e} — and you were still inside when it did.", { p: ev.peak, e: ev.end }) };
    default: return { happened: false, line: "" };
  }
}

// Needles: the one common fear where fainting really happens (blood pressure
// rises, then drops), so the skill taught here is applied tension.
const NEEDLES_READ_CLASSES = {
  body:   { dot: "💓", key: "1", label: "My body's alarm", tone: "calm" },
  place:  { dot: "🩺", key: "2", label: "Just how it's done", tone: "alert" },
  danger: { dot: "⚠️", key: "3", label: "Something's actually wrong", tone: "space" },
};
const NEEDLES_SIGNALS = {
  faint:  { cls: "body",  icon: "🌫", name: "Going grey",            look: "you feel light-headed, and the edges of the room go grey",
            means: "Your blood pressure is dipping. It happens to many people with this fear, and to very few with any other. Tense your arms, legs and middle: it lifts the pressure back up." },
  queasy: { cls: "body",  icon: "🤢", name: "Stomach turning",       look: "your stomach turns over",
            means: "Disgust and fear arrive together with needles and blood. It's an unpleasant wave, not a sign that something is wrong, and it fades if you stay." },
  pull:   { cls: "body",  icon: "💪", name: "Arm pulling back",      look: "your arm wants to pull away on its own",
            means: "A withdrawal reflex, firing early. Your arm is guarding itself from something that hasn't happened." },
  palms:  { cls: "body",  icon: "💧", name: "Cold palms",            look: "your palms are cold and wet",
            means: "Adrenaline moves blood away from the skin. Cold hands are the alarm, not an illness." },
  snap:   { cls: "place", icon: "🧤", name: "The snap of gloves",    look: "a snap of rubber gloves",
            means: "Clean gloves for every patient. The sound you dread is the sound of someone being careful." },
  strap:  { cls: "place", icon: "🎗", name: "The strap tightens",    look: "the strap squeezes your upper arm",
            means: "It fills the vein so it's easy to find. It comes off within a minute." },
  swab:   { cls: "place", icon: "🧊", name: "Something cold",        look: "something cold and wet on your skin",
            means: "Alcohol, drying. It feels colder than it is because it evaporates." },
  bead:   { cls: "place", icon: "💉", name: "A bead at the tip",     look: "a bead of liquid at the tip of the needle",
            means: "The nurse pushes the air out so only the dose goes in. One drop at the tip means it was done right." },
};
const NEEDLES_FEARS = [
  { id: "pain",  text: "It'll hurt more than I can bear" },
  { id: "faint", text: "I'll faint" },
  { id: "slip",  text: "It'll slip, or go wrong" },
  { id: "move",  text: "I'll jerk my arm away" },
  { id: "rush",  text: "They won't stop if I ask" },
  { id: "panic", text: "I'll panic and have to leave" },
];
function needlesRealityFor(fear, ev, name, early) {
  const N = ev.notes || {};
  switch (fear) {
    case "pain":
      return { happened: false, line: N.jab
        ? t("rc.n.painJab", "The needle was in for about two seconds. A screen can't sting; the real one does, sharply and briefly. You stayed in the chair for the part that takes courage: the wait.")
        : t("rc.n.painNo", "Nothing touched you this time, and your body still sounded the alarm. That's worth knowing: most of this fear happens before the needle.") };
    case "faint":
      return { happened: false, line: N.tense
        ? tf("rc.n.faintTense", "You stayed awake, and you tensed {k} time(s). That's the real skill: it holds your blood pressure up. Use it in the real chair too.", { k: N.tense })
        : t("rc.n.faintNo", "You stayed awake. If you ever do go grey, tense your arms, legs and middle until your face feels warm. It works because it lifts your blood pressure.") };
    case "slip":
      return { happened: false, line: N.jab
        ? t("rc.n.slipJab", "It went in, it came out, and there was a small round plaster at the end of it. That's how it goes, thousands of times a day in every city.")
        : t("rc.n.slipNo", "Nothing slipped. Every step was slow, clean and in the same order it always is.") };
    case "move":
      return { happened: false, line: N.jab
        ? t("rc.n.moveJab", "Your arm wanted to pull back, and it stayed where you put it. Wanting to move and moving turned out to be two different things.")
        : t("rc.n.moveNo", "Your hands did what you asked them to do, the whole time.") };
    case "rush":
      return { happened: false, line: (N.stop || 0) > 0
        ? tf("rc.n.rushStop", "You asked the nurse to wait {k} time(s). The nurse stopped every time.", { k: N.stop })
        : t("rc.n.rushNo", "Nothing moved until you said so. Asking for a minute works in a real clinic as well.") };
    case "panic":
      return early
        ? { happened: true, line: tf("rc.panicYes", "You stepped out — always allowed. Your alarm had reached {p}; next time, see if you can stay one breath past the top.", { p: ev.peak }) }
        : { happened: false, line: tf("rc.n.panicNo", "Your alarm peaked at {p} and came down to {e}, and you were still in the room when it did.", { p: ev.peak, e: ev.end }) };
    default: return { happened: false, line: "" };
  }
}

const FLYING_READ_CLASSES = {
  body:   { dot: "💓", key: "1", label: "My body's alarm", tone: "calm" },
  place:  { dot: "✈️", key: "2", label: "The plane doing its job", tone: "alert" },
  danger: { dot: "⚠️", key: "3", label: "Something's actually wrong", tone: "space" },
};
const FLYING_SIGNALS = {
  drop:   { cls: "body",  icon: "🎢", name: "Your stomach drops",    look: "your stomach drops, as if the floor fell away",
            means: "Your inner ear notices changes in speed, and it exaggerates them. The plane moved about as much as a lift does when it starts down." },
  press:  { cls: "body",  icon: "💺", name: "Pushed into the seat",  look: "a weight pushes you back into the seat",
            means: "Acceleration. A car pulling away from the lights does the same thing, for less time." },
  hands:  { cls: "body",  icon: "✊", name: "Locked hands",          look: "your hands have locked onto the armrests",
            means: "Your body is bracing. The armrest isn't holding the plane up, so you can let it go." },
  ears:   { cls: "body",  icon: "👂", name: "Full ears",             look: "your ears feel full, and then they pop",
            means: "The cabin pressure changes slowly as you climb. Swallow, and your ears catch up." },
  thump:  { cls: "place", icon: "🛞", name: "A thump underneath",    look: "a heavy thump and a grinding under the floor",
            means: "The wheels folding away and their doors closing. You hear it on every flight, a few seconds after take-off." },
  whine:  { cls: "place", icon: "🔩", name: "A long whine",          look: "a long mechanical whine from the wing",
            means: "The flaps moving. The wing changes shape for take-off and landing, and motors do the work." },
  quiet:  { cls: "place", icon: "🔉", name: "The engines go quieter", look: "the engines suddenly get quieter",
            means: "Full power is for leaving the ground. Once it's climbing, the pilot turns the engines down on purpose." },
  bump:   { cls: "place", icon: "☁️", name: "A run of bumps",        look: "the whole cabin shudders and rattles",
            means: "Uneven air, like a rough road. Planes are tested far past anything the sky does, and the belt is for the bumps." },
  wing:   { cls: "place", icon: "🪶", name: "The wing bends",        look: "the wing tip bends up and down",
            means: "It's built to bend. A stiff wing would crack; a springy one rides the bumps." },
  chime:  { cls: "place", icon: "🔔", name: "A chime",               look: "a chime, and the belt sign lights up",
            means: "The crew asking everyone to sit down. It's housekeeping, not a warning about the plane." },
};
const FLYING_FEARS = [
  { id: "crash",   text: "The plane will fall out of the sky" },
  { id: "noise",   text: "I'll hear something break" },
  { id: "trapped", text: "I'll be trapped and can't get out" },
  { id: "shake",   text: "The shaking will tear it apart" },
  { id: "scene",   text: "I'll lose control in front of everyone" },
  { id: "panic",   text: "I'll panic and have to leave" },
];
function flyingRealityFor(fear, ev, name, early) {
  const N = ev.notes || {}, bumps = N.bumps || 0, noises = N.noises || 0;
  switch (fear) {
    case "crash":
      return { happened: false, line: N.air
        ? tf("rc.f.crashAir", "It flew. For the {s}s you sat with it, the wings did the same quiet job they do on about a hundred thousand flights a day.", { s: ev.engagedSec || 0 })
        : t("rc.f.crashGround", "Every plane you watched did the ordinary thing. That's about a hundred thousand times a day, everywhere.") };
    case "noise":
      return noises
        ? { happened: true, line: tf("rc.f.noiseYes", "You heard {k} odd noise(s), and every one was the plane working: wheels, flaps, pumps, a chime.", { k: noises }) }
        : { happened: false, line: t("rc.f.noiseNo", "Nothing broke. The hum you heard was the air supply.") };
    case "trapped":
      return { happened: false, line: N.air
        ? t("rc.f.trappedAir", "True: you couldn't get off. And you noticed the wave rise and fall anyway, without a door. It never needed one.")
        : t("rc.f.trappedNo", "You could have turned round at any moment, and you didn't. Staying was your choice.") };
    case "shake":
      return bumps
        ? { happened: false, line: tf("rc.f.shakeYes", "It shook {k} time(s) and held together every time. The wings bend so that nothing breaks.", { k: bumps }) }
        : { happened: false, line: t("rc.f.shakeNo", "It barely shook this time. Rough air waits in the last trial, and the plane is built for it.") };
    case "scene":
      return { happened: false, line: t("rc.f.scene", "Nobody turned round. From the outside, a person with a loud alarm looks like a person sitting down.") };
    case "panic":
      return early
        ? { happened: true, line: tf("rc.panicYes", "You stepped out — always allowed. Your alarm had reached {p}; next time, see if you can stay one breath past the top.", { p: ev.peak }) }
        : { happened: false, line: tf("rc.f.panicNo", "Your alarm peaked at {p} and came down to {e}, and you were still in your place when it did.", { p: ev.peak, e: ev.end }) };
    default: return { happened: false, line: "" };
  }
}

// Water: the one realm where some of the fear is right. Nothing here may teach
// that deep water is safe alone or without swimming; respect stays.
const WATER_READ_CLASSES = {
  body:   { dot: "💓", key: "1", label: "My body's alarm", tone: "calm" },
  place:  { dot: "🌊", key: "2", label: "The lake being a lake", tone: "alert" },
  danger: { dot: "⚠️", key: "3", label: "Actually in trouble", tone: "space" },
};
const WATER_SIGNALS = {
  gasp:   { cls: "body",  icon: "🥶", name: "The gasp",              look: "the cold makes you gasp",
            means: "Cold water on skin forces a breath in. It's a reflex, it happens to swimmers too, and it eases within a minute or so. Stay still and let it." },
  heavy:  { cls: "body",  icon: "🦵", name: "Heavy legs",            look: "your legs feel heavy, as if they were being drawn down",
            means: "Tense muscles sink a little; loose ones float. Nothing is holding your legs. Let them go soft and they rise." },
  chest:  { cls: "body",  icon: "🫁", name: "A tight chest",         look: "the water presses on your chest",
            means: "Water does press, gently, from every side. Your lungs push back without any help. It feels strange and it's harmless." },
  dark:   { cls: "place", icon: "⬛", name: "No bottom",             look: "below you it's black, and you can't see the bottom",
            means: "Light fades fast in lake water. A few metres down looks the same as a hundred. Black is what deep looks like, not what's in it." },
  weed:   { cls: "place", icon: "🌿", name: "Something on your leg", look: "something soft slides across your leg",
            means: "Lake weed. It grows towards the light, moves with the water, and lets go when you do." },
  ring:   { cls: "place", icon: "⭕", name: "A ring on the water",   look: "a ring opens on the water, with nothing in the middle",
            means: "A fish, taking a fly. It's a hand long and it wants nothing to do with you." },
  creak:  { cls: "place", icon: "🪵", name: "The jetty groans",      look: "the jetty groans and shifts under you",
            means: "Wood on old posts, moving with the water. It gives a little so that it doesn't break." },
  swell:  { cls: "place", icon: "🌊", name: "A lift and a drop",     look: "the water lifts you, then sets you down",
            means: "A slow swell from wind on the far side. It passes under you. You go up, you come down, you're still on top." },
};
const WATER_FEARS = [
  { id: "under",  text: "I'll go under and not come up" },
  { id: "thing",  text: "Something is down there" },
  { id: "pull",   text: "The water will pull me down" },
  { id: "breath", text: "I won't be able to breathe" },
  { id: "floor",  text: "There'll be nothing under my feet" },
  { id: "panic",  text: "I'll panic and have to leave" },
];
function waterRealityFor(fear, ev, name, early) {
  const N = ev.notes || {};
  const seen = (N.weed || 0) + (N.ring || 0);
  switch (fear) {
    case "under":
      return N.under
        ? { happened: false, line: tf("rc.w.underYes", "You put your face under {k} time(s), on purpose, and came up each time you chose to.", { k: N.under }) }
        : { happened: false, line: N.afloat ? t("rc.w.underFloat", "The water held you up the whole time. A resting body with air in its lungs floats.")
          : t("rc.w.underNo", "You stayed above the water the whole time, on your own two feet.") };
    case "thing":
      return seen
        ? { happened: true, line: tf("rc.w.thingYes", "There was something, {k} time(s): weed, or a fish about as long as your hand. That's what lives in a lake.", { k: seen }) }
        : { happened: false, line: t("rc.w.thingNo", "Nothing came. The dark below you was only depth.") };
    case "pull":
      return { happened: false, line: N.afloat
        ? t("rc.w.pullFloat", "Nothing pulled. Still water has no hands; it pushed you up the whole time.")
        : t("rc.w.pullNo", "Nothing pulled. The lake stayed level and you stayed where you stood.") };
    case "breath":
      return { happened: false, line: t("rc.w.breath", "You breathed the whole time. The first cold breath was a gasp; the ones after it were just breaths.") };
    case "floor":
      return N.afloat
        ? { happened: true, line: t("rc.w.floorYes", "It happened: nothing under your feet. And you floated on it. The floor was never what held you up.") }
        : { happened: false, line: t("rc.w.floorNo", "You had something solid under you the whole time. Later trials take it away, slowly.") };
    case "panic":
      return early
        ? { happened: true, line: tf("rc.panicYes", "You stepped out — always allowed. Your alarm had reached {p}; next time, see if you can stay one breath past the top.", { p: ev.peak }) }
        : { happened: false, line: tf("rc.w.panicNo", "Your alarm peaked at {p} and came down to {e}, and you were still at the lake when it did.", { p: ev.peak, e: ev.end }) };
    default: return { happened: false, line: "" };
  }
}

// ---------- Creature kits ----------
// One object per creature realm that the coach, the predict page, the field
// guide and the reality check all read. Dogs keep their original keys
// (dogsig.*, dogcls.*, dogfear.*, cs.dogReads) so nothing already earned or
// translated moves.
const CREATURE_KITS = {
  dogs:    { signals: DOG_SIGNALS, classes: DOG_READ_CLASSES, fears: DOG_FEARS, reality: dogRealityFor,
             sig: "dogsig", cls: "dogcls", fear: "dogfear", guide: "dogReads",
             noun: "dog", nounPl: "dogs", habKinds: ["bark"], lungeKinds: [] },
  spiders: { signals: SPIDER_SIGNALS, classes: SPIDER_READ_CLASSES, fears: SPIDER_FEARS, reality: spiderRealityFor,
             sig: "spsig", cls: "spcls", fear: "spfear", guide: "spiderReads",
             noun: "spider", nounPl: "spiders", habKinds: ["dart"], lungeKinds: ["pounce"] },
  snakes:  { signals: SNAKE_SIGNALS, classes: SNAKE_READ_CLASSES, fears: SNAKE_FEARS, reality: snakeRealityFor,
             sig: "snsig", cls: "sncls", fear: "snfear", guide: "snakeReads",
             noun: "snake", nounPl: "snakes", habKinds: ["rear", "hiss"], lungeKinds: ["strike"] },
  // Place realms: `place` switches the shell's wording from "the animal".
  heights: { signals: HEIGHTS_SIGNALS, classes: HEIGHTS_READ_CLASSES, fears: HEIGHTS_FEARS, reality: heightsRealityFor,
             sig: "hsig", cls: "hcls", fear: "hfear", guide: "heightsReads", place: true,
             noun: "height", nounPl: "heights", habKinds: ["gust", "look"], lungeKinds: [] },
  dark:    { signals: DARK_SIGNALS, classes: DARK_READ_CLASSES, fears: DARK_FEARS, reality: darkRealityFor,
             sig: "dsig", cls: "dcls", fear: "dfear", guide: "darkReads", place: true,
             noun: "dark", nounPl: "the dark", habKinds: ["sound"], lungeKinds: [] },
  enclosed:{ signals: ENCLOSED_SIGNALS, classes: ENCLOSED_READ_CLASSES, fears: ENCLOSED_FEARS, reality: enclosedRealityFor,
             sig: "esig", cls: "ecls", fear: "efear", guide: "enclosedReads", place: true,
             noun: "space", nounPl: "tight spaces", habKinds: ["noise"], lungeKinds: [] },
  needles: { signals: NEEDLES_SIGNALS, classes: NEEDLES_READ_CLASSES, fears: NEEDLES_FEARS, reality: needlesRealityFor,
             sig: "nsig", cls: "ncls", fear: "nfear", guide: "needlesReads", place: true,
             noun: "needle", nounPl: "needles", habKinds: ["sight"], lungeKinds: [] },
  flying:  { signals: FLYING_SIGNALS, classes: FLYING_READ_CLASSES, fears: FLYING_FEARS, reality: flyingRealityFor,
             sig: "fsig", cls: "fcls", fear: "ffear", guide: "flyingReads", place: true,
             noun: "flight", nounPl: "flights", habKinds: ["bump"], lungeKinds: [] },
  water:   { signals: WATER_SIGNALS, classes: WATER_READ_CLASSES, fears: WATER_FEARS, reality: waterRealityFor,
             sig: "wsig", cls: "wcls", fear: "wfear", guide: "waterReads", place: true,
             noun: "water", nounPl: "deep water", habKinds: ["swell"], lungeKinds: [] },
};
function hasCreatureKit(key) { return !!CREATURE_KITS[key]; }
function kitNoun(key, plural) {
  const K = CREATURE_KITS[key];
  if (!K) return "";
  return plural ? t(`noun.${key}.pl`, K.nounPl) : t(`noun.${key}`, K.noun);
}
function isPlaceKit(key) { return !!(CREATURE_KITS[key] && CREATURE_KITS[key].place); }
function expectQ(key) {
  if (isPlaceKit(key)) return t("expect.q3", "What is your alarm predicting will happen?");
  return key === "dogs" ? t("expect.q", "What is your alarm predicting the dog will do?")
    : tf("expect.q2", "What is your alarm predicting the {noun} will do?", { noun: kitNoun(key) });
}
function kitSignalText(key, id, field) {
  const K = CREATURE_KITS[key], s = K && K.signals[id];
  return s ? t(`${K.sig}.${id}.${field}`, s[field]) : "";
}
function kitClassLabel(key, cls) {
  const K = CREATURE_KITS[key], c = K && K.classes[cls];
  return c ? t(`${K.cls}.${cls}`, c.label) : cls;
}
function kitFearText(key, id) {
  const K = CREATURE_KITS[key], f = K && K.fears.find((x) => x.id === id);
  return f ? t(`${K.fear}.${id}`, f.text) : "";
}
function kitFieldGuide(key) {
  const K = CREATURE_KITS[key];
  try { const cs = activeCharSlice(); return cs[K.guide] || (cs[K.guide] = {}); } catch { return {}; }
}
function kitRecordRead(key, id, right) {
  try {
    const g = kitFieldGuide(key);
    const e = g[id] || (g[id] = { seen: 0, right: 0, first: Date.now() });
    e.seen++; if (right) e.right++;
    saveState();
    return e.seen === 1;
  } catch { return false; }
}
// The coach's view of a kit (the coach lives in the module scope and only
// ever sees this object).
function creatureKit(key) {
  const K = CREATURE_KITS[key] || CREATURE_KITS.dogs;
  const k = CREATURE_KITS[key] ? key : "dogs";
  // One lesson a trial: short enough to read without looking away.
  const T = {
    dogs: {
      firstRead: () => t("dc.tFirstRead", "Fear reads every dog signal as <b>danger</b>. Most of them say <b>relaxed</b> or <b>curious</b>."),
      escape: () => t("dc.tEscape", "Backing off quiets the alarm fast, but it learns nothing. Step back in when you're ready."),
      hab: () => t("dc.tBarkHab", "Same bark, and each one lands a little softer. Your alarm is learning."),
    },
    spiders: {
      firstRead: () => t("dc.sp.tFirstRead", "Fear reads every twitch as <b>coming for you</b>. Mostly it is <b>resting</b>, or <b>going somewhere else</b>."),
      escape: () => t("dc.sp.tEscape", "Backing off quiets the alarm fast, but it learns nothing. Step back in when you're ready."),
      hab: () => t("dc.sp.tHab", "Same dash, and each one lands a little softer. Fast doesn't mean toward you."),
    },
    snakes: {
      firstRead: () => t("dc.sn.tFirstRead", "Fear reads every flick as <b>a strike coming</b>. Mostly it is <b>at ease</b> or <b>curious</b>."),
      escape: () => t("dc.sn.tEscape", "Backing off quiets the alarm fast, but it learns nothing. Step back in when you're ready."),
      hab: () => t("dc.sn.tHab", "Same hiss, and each one lands a little softer. It is asking for room."),
    },
    heights: {
      firstRead: () => t("dc.h.tFirstRead", "Jelly legs, a gust, a long drop: fear calls all of it <b>falling</b>. You are standing still."),
      escape: () => t("dc.h.tEscape", "Stepping back quiets the alarm fast, but it learns nothing. Come back to the edge when you're ready."),
      hab: () => t("dc.h.tHab", "Same gust, and each one lands a little softer. High is only high."),
      rise: () => t("dc.h.tRise", "Legs, stomach, the tingle: all of it is your alarm, <b>loud, not necessarily right</b>. Just stay."),
    },
    dark: {
      firstRead: () => t("dc.d.tFirstRead", "Fear fills the dark with <b>someone</b>. What is there is the house."),
      escape: () => t("dc.d.tEscape", "Light quiets the alarm fast, but it learns nothing. Switch it off again when you're ready."),
      hab: () => t("dc.d.tHab", "Same house, and each noise lands a little softer. Your alarm is learning its sounds."),
      newGround: () => t("dc.d.tNewGround", "Deeper in means a fresh wave, smaller than the first. Up, then down again."),
    },
    enclosed: {
      firstRead: () => t("dc.e.tFirstRead", "A tight breath, a hum, a closed door: fear calls all of it <b>trapped</b>. It is a feeling, in a room."),
      escape: () => t("dc.e.tEscape", "Opening up quiets the alarm fast, but it learns nothing. Close it again when you're ready."),
      hab: () => t("dc.e.tHab", "Same knock, and each one lands a little softer. It is only noise."),
      newGround: () => t("dc.e.tNewGround", "Tighter means a fresh wave, smaller than the first. Up, then down again."),
    },
    needles: {
      firstRead: () => t("dc.n.tFirstRead", "A cold palm, a glove, a strap: fear calls all of it <b>the needle</b>. Most of it is only the wait."),
      escape: () => t("dc.n.tEscape", "Turning away quiets the alarm fast, but it learns nothing. Look back when you're ready."),
      hab: () => t("dc.n.tHab", "Same needle, and each look lands a little softer. It is getting smaller."),
      rise: () => t("dc.n.tRise", "If you go light-headed, <b>tense</b> your arms, legs and middle. It lifts your blood pressure."),
      newGround: () => t("dc.n.tNewGround", "Closer means a fresh wave, smaller than the first. Up, then down again."),
    },
    flying: {
      firstRead: () => t("dc.f.tFirstRead", "A thump, a whine, a drop: fear calls all of it <b>falling</b>. It is a machine at work."),
      escape: () => t("dc.f.tEscape", "Shutting it out quiets the alarm fast, but it learns nothing. Open up again when you're ready."),
      hab: () => t("dc.f.tHab", "Same bump, and each one lands a little softer. It is only a rough road."),
      newGround: () => t("dc.f.tNewGround", "Each stage is a fresh wave, smaller than the first. Up, then down again."),
    },
    water: {
      firstRead: () => t("dc.w.tFirstRead", "Cold, dark, a touch on your leg: fear calls all of it <b>drowning</b>. It is a lake."),
      escape: () => t("dc.w.tEscape", "Backing out quiets the alarm fast, but it learns nothing. Come back in when you're ready."),
      hab: () => t("dc.w.tHab", "Same swell, and each one lands a little softer. It lifts you and sets you down."),
      newGround: () => t("dc.w.tNewGround", "Deeper means a fresh wave, smaller than the first. Up, then down again."),
    },
  }[k];
  return {
    key: k, place: !!K.place, signals: K.signals, classes: K.classes, habKinds: K.habKinds, lungeKinds: K.lungeKinds,
    // Place realms ask about a moment, not an animal's feelings.
    readQ: K.place ? "{look}. What is it?" : null, readQKey: K.place ? "dc.readQPlace" : null,
    holdText: ({
      heights: { begin: () => t("dc.h.hBegin", "Walk up to the railing to begin — at your pace"), back: () => t("dc.h.hBack", "Paused — come back to the railing to carry on") },
      dark: { begin: () => t("dc.d.hBegin", "Walk into the dark to begin — at your pace"), back: () => t("dc.d.hBack", "Paused — step back into the dark to carry on") },
      enclosed: { begin: () => t("dc.e.hBegin", "Step inside and close the door to begin — at your pace"), back: () => t("dc.e.hBack", "Paused — close the door again to carry on") },
      needles: { begin: () => t("dc.n.hBegin", "Walk up to the tray to begin — at your pace"), back: () => t("dc.n.hBack", "Paused — look back at it to carry on") },
      flying: { begin: () => t("dc.f.hBegin", "Walk up to the window to begin — at your pace"), back: () => t("dc.f.hBack", "Paused — come back to carry on") },
      water: { begin: () => t("dc.w.hBegin", "Walk down to the water to begin — at your pace"), back: () => t("dc.w.hBack", "Paused — come back to the water to carry on") },
    })[k] || null,
    signalText: (id, field) => kitSignalText(k, id, field),
    classLabel: (cls) => kitClassLabel(k, cls),
    fearText: (id) => kitFearText(k, id),
    recordRead: (id, right) => k === "dogs" ? recordDogRead(id, right) : kitRecordRead(k, id, right),
    texts: T,
  };
}
