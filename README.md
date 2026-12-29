# Phobiarium

*Every fear is a path you stopped walking. Light it again — one small step at a time.*

(فوبیاریوم · *Nine fears. You set the distance.* · formerly “The Tenth Lantern” and “Lanternwalk”, and before that “Mira — The Courage Journey”; Mira is now the lantern-keeper who walks beside you.)

**A tiny game about big fears.** Free, in your browser, English + فارسی.

**Play it:** https://phobia-kappa.vercel.app/

## What's in it now

**The first minute.** There's a dark shape at the end of a hall. You step closer, and closer again, until you can see it's your grandmother's coat; that is the whole game in four taps. Behind the coat is a lantern she made and never lit, number ten. The other nine hang in the valley she left (`src/app/opening.js`).

**A story you walk, one trial at a time — *The Lanterns of the Valley*.** Every path nobody walks goes dark; Mira, the valley's lantern-keeper, walks beside you while you relight them. Nine lanterns once lit the paths down to the lake for the Long Night, and they've been dark for eleven years. Each realm is a chapter with a resident who needs something on the far side of their fear, and whose fear began a *different* way — Hugo was bitten at seven, Lena learned it from her mother's face, Victor from his grandmother's stories, Clara from a body she misread, Leo from a lamp that never went off, Sofia from one stuck lift, David the blacksmith from a faint, Rosa from a plane she couldn't steer, and Mira herself from the lake — so the causes of phobias arrive as people. Every finished trial turns a page, and every page carries one idea about how fears unwind (the ladder, the wave, testing the prediction, lowering shields, naming it, spacing, sensations, lapses…): 56 lessons across the valley, none repeated, collected in the Story Book under *What you've learned*. The trial before a page shows its idea as **today's practice** — something you do in the scene, then read about. Between the realms there are evenings at Mira's hut, where you're asked a few things and she remembers what you said, and when all nine lanterns burn there is the Long Night itself. Returning travelers get a note from Mira about last time (in their own numbers) and why coming back today is part of the method.

Nine realms, five 3D trials each. Three have animals that read how you move; the other six are places that never come after you — which is the point:

| Realm | Fear | The ladder |
|---|---|---|
| 🐕 The Meadow Yard | Dogs (cynophobia) | a small dog busy across the yard → a big, loud, excited one that bounds over |
| 🕷 The Old Cellar | Spiders (arachnophobia) | a house spider far off → a huntsman on the wall at eye level (real sizes, 8–26 cm; hold **Z** to look closer) |
| 🐍 The Dry Trail | Snakes (ophidiophobia) | a grass snake basking far off → close, coiled and alert on the path |
| 🏙 The Summit | Heights (acrophobia) | a knee-high ledge over a square → a glass skywalk 165 m up at night |
| 🌙 The House at Night | The dark (nyctophobia) | your bedroom with the lamp on → total dark, only the house's sounds (hold **F** for a flashlight — the coach counts what it does) |
| 🚪 The Narrow Passage | Tight spaces (claustrophobia) | a small room, door closed behind you → a phone booth → a lift → a storage closet → lying in an MRI scanner |
| 💉 The Late Clinic | Needles (trypanophobia) | a sealed syringe across the room → an injection that waits until you say so (you learn applied tension, the skill against fainting) |
| ✈️ The Evening Flight | Flying (aviophobia) | watching planes leave from the gate → a night flight through rough air, a cup of water on the tray |
| 🌊 The Still Lake | Deep water (aquaphobia) | lake water over your feet → the middle of the lake at night, beside Mira's boat |

Every trial has **three stars** — its skill (let the dog come to you, stand on the glass…), reading the moment, and staying while you rate your own fear, twice — earned live in the scene and kept as your best on the map, so there's always a reason to go back (repetition is the part of exposure that does the work). Stars only ever reward approach and attention, never speed or a low rating. Face all of a dog's trials and it comes to rest by your campfire.

Your custom character walks every scene. In the place realms the coach reads your body and the room instead of an animal: name a tight breath, a creak or a gust as *body*, *place* or *danger*. Nothing in them ever moves toward you — the walls stay put and the door always opens (opening it counts as relief, not learning). The older prototype realms (speaking, driving, storms) are still behind `LAUNCH_OPEN` in `src/app/realm-data.js`; add `?all=1` to the URL to play them for QA.

## Built on real psychology

Phobiarium is a game shell around genuine CBT graded-exposure mechanics:

- **Your fear, in your own numbers** — twice in a trial a slim 0–10 scale comes up at the edge of the room. One tap answers it, nothing stops while it's there, and it goes by itself if you leave it. The game never guesses the number for you: the chart on the results page, the finish rule and the log use only what you tapped. A trial ends once your number has come down, or, if it stays high, after a longer stay — staying is the skill either way
- **Name it → face it → see** — say what you fear will happen ("I won't be able to stay", "I won't be able to stand it"), then see how it went. The verdict uses only what you did and what you tapped, and it can say "that happened". A real-life step gets the same two questions, before and after, side by side
- **Reading the moment** — a dog relaxed / alert / asking for space; a spider resting / going somewhere / startled; a snake at ease / curious / defensive; and in the place realms, telling a body alarm from the building's ordinary noise from a real danger — collected in a field guide per realm
- **🌍 The Real Path** — every in-game trial unlocks a matching tiny *real-world* step (worth more than any game trial)
- **🪞 The Mirror** — a 5-item fear-severity self-check (rated about real life) that shows your baseline → now change in numbers
- **📄 Progress report** — a printable, clinician-readable record you can hand a therapist
- **📖 The Story Book** — why fears start (one frightening moment, learning by watching, stories and a brain primed for some fears, a misread body, a normal childhood fear that never got tested, a panic that spread, temperament and genes) and how they unwind (graded exposure, staying until it falls, expectancy violation, safety behaviours, attention, affect labelling, cognitive restructuring, interoceptive exposure, spacing and sleep, acceptance, relapse prevention, when to get help) — earned page by page

> **A practice game, not therapy.** Real exposure work for phobias belongs with a trained clinician. Use Phobiarium for curiosity, education, or as a conversation starter — not treatment.

## Tech

Vanilla JS + Three.js (runs from source; publishing only minifies), Rapier physics, procedural + recorded audio, rigged CC0 creature models (Quaternius), installable PWA, offline-capable, English/Persian with full RTL (Persian set in the self-hosted Vazirmatn, SIL OFL). Three.js and Rapier are self-hosted under `assets/vendor/` — no runtime CDN.

Where things live:

| Path | What |
|---|---|
| `index.html` | the page: meta, import map, and the script tags in load order |
| `src/styles.css` | every style |
| `src/app/*.js` | the app shell — router, views, trials, progress, audio. Classic scripts that run in `index.html` order and share one global scope (a file can only use what an earlier file defines while it loads) |
| `src/story.js` | the story: its pages, Persian, the page player and the book (DOM + SVG only, no WebGL) |
| `src/3d/main.js` | the 3D entry: menu vignettes, the creator turntable, and `window.Scene3D` |
| `src/3d/engine.js` | the exposure engine (`mount` / `unmount`) plus the body, hands, controls and physics it imports — fetched when the first trial needs it |
| `src/3d/post-passes.js` | the finishing passes (bloom, contact shadows, edge smoothing, the grade), fetched only above the low graphics tier |
| `src/3d/realms/*.js` | one module per realm's scene, fetched the first time that realm is entered (`realms/index.js` is the registry) |

## Run locally

```bash
npx serve .
```

Then open http://localhost:3000.

## Before you push

```bash
cd scripts && npm install      # once
npm run smoke                  # ~4.5 min (2.5 in the pre-push hook, which runs two halves side by side): the SW precache + modulepreload lists, then first run + dog trials + one trial in each other realm, headless
```

The same smoke test runs as a git `pre-push` hook (`git config core.hooksPath .githooks`, already set in this clone). Skip it once with `SKIP_SMOKE=1 git push`. `SMOKE_SHOTS=1` keeps screenshots in `.smoke-shots/`.

Dog modeling check: `node scripts/dog-diagnostic.cjs` renders both breeds from three angles into `/tmp/fobia-dogs` and checks skin weights and posed vertices through idle, walking, trotting, and galloping. Set `CHROME` to override the browser path. The runtime sculpts the original [Quaternius rigs](https://quaternius.com/packs/ultimateanimatedanimals.html) and adds one curved subdivision pass on medium and high. The breed markings are generated in bind space and follow the skinned mesh. Both breeds use the same model builder in trials, the realm preview, and camp.

The traveler's skull profile uses radial measurements from the [MakeHuman hm08 base mesh](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/3dobjs/base.obj) ([CC0 asset license](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/LICENSE.ASSETS.md)). The in-game sculpt blends those measurements into its crown, temples, and cheeks around the existing facial animation landmarks.

Character modeling check: `node scripts/face-diagnostic.cjs` writes full-body and expression previews to `/tmp/fobia-face`, exercises all four body types with varied skin tones, and checks animated vertices and skin weights. `node scripts/shoot-scenes.cjs /tmp/fobia-character` captures the creator and in-game walking poses.

The dogs ship as binary `.glb`. To swap in a re-exported `.gltf` (one embedded base64 buffer), `node scripts/pack-glb.cjs path/to/Model.gltf` writes the `.glb` beside it — same JSON and bytes, ~40% smaller, round trip checked.

Realm ambience uses crossfaded recordings from `assets/audio/field/`, mixed by weather, time of day and location in `PhobiaAudio.envBeds`. Synthesized beds in `assets/audio/env/` cover additional sounds and serve as fallbacks. Run `node scripts/render-ambience.cjs` with ffmpeg to rebuild those synthesized beds. Pass layer names to render only those layers. `src/app/acoustics.js` describes each place (size, materials, echoes) and builds its reverberation from that; `PhobiaAudio.place("lift")` switches between them, `wall(k)` muffles what is beyond a closed door, and beds are played from several fixed directions so they stay put when the player turns. The clips in `assets/audio/foley/` contain isolated takes at the offsets described by the `FOLEY` table in `src/app/audio.js`. [Recording credits](assets/audio/RECORDING-CREDITS.md).

The traveler moves without any recorded animation. `src/3d/body.js` works the pose out every frame: feet stay planted on the floor while the body travels over them, arms swing against the legs, and small steps are taken when standing still turns into turning or side-stepping. `src/3d/grip.js` decides how a hand lies on a thing (a rail, a ball, a jar, a flat wall, a coat of fur), and `Hands.setReachTarget(point, { grip, radius, normal, axis, … })` asks for it; the arm, back, knees and feet follow. The animation library in `assets/anim/` and `scripts/strip-anim.cjs`, which used to drive the arms, are no longer used by the game.

On Linux the smoke test finds Chromium itself (Playwright's, or `CHROME=/path`), adds `--no-sandbox` when running as root, and — since software WebGL crawls at the high tier — plays on the low graphics tier (`SMOKE_QUALITY=high` to override).

## VR

Trials can be played in a headset through the browser (WebXR), or on an Android phone in a cardboard viewer. There is no button over the scene: "Play in your headset" is a row in the trial's lantern, and with a real headset the opening card has a switch too. `src/3d/vr.js` joins the headset to the ordinary player controls (left stick walks, right stick turns in steps, the trigger presses; without controllers, a short press picks what you look at and a long one walks), and `src/3d/vr-board.js` paints the trial's own buttons and messages on a panel inside the scene. Both load only on a device that reports VR. `scripts/fake-headset.js` is a pretend headset, so the smoke test can play a trial in VR.

## Feedback

Players can write feedback from the menu, Settings, About and the results page (five faces after the 3rd and the 10th trial, until they send one). Nothing is sent automatically. "Send" posts the rating, the words, the trial, the `?ref=` link they came from and (if the box stays ticked) technical details to `api/feedback.mjs`, a Vercel function that keeps each note as a private text file under `feedback/<day>/` in Vercel Blob.

It works once a **private** Blob store is connected to the Vercel project (Storage → Create → Blob → Private → connect, then redeploy). Until then `GET /api/feedback` answers `{"on":false}` and the box offers "Email it" (to `SUPPORT_EMAIL` in `src/app/boot-guards.js`) and "Copy note" instead. Use links such as `/?ref=reddit` when sharing, so notes say where the player came from.

## Publishing

- `npm run build` (root) — `scripts/build.cjs` copies what the site needs into `dist/`, minified file for file, and stamps the service worker with a fingerprint of the content. It also names every model by its contents (`dog.glb?v=…`), so an update never downloads an unchanged one again, writes out where `three` lives so the game runs in browsers without import maps, and leaves out what nothing loads (`assets/anim`, `assets/voice`, the old heads). Vercel runs it on every push to `main` (`vercel.json`); the pre-push hook builds and tests the same copy.
- `landing/` — the landing page (static; English at `/landing/`, Persian at `/landing/fa/`). Its pictures and the store screenshots come from `scripts/render-store.cjs`, the share cards from `scripts/render-og.cjs`.
- `scripts/people/` — the people. Bodies, clothes, hands and faces are sculpted by these scripts and saved in `assets/models/people/` as glTF models on one named skeleton. `scripts/people/build.sh` rebuilds all of them (about ten minutes), or only `outfits`, `swim`, `heads` or `hand`; run `heads` after changing `src/3d/human-face.js`. `RAW=1 OUT=some/folder scripts/people/build.sh` writes uncompressed copies, for looking at or working on in Blender. Hair, hats and glasses are made in the game (`src/3d/human-hair.js`, `src/3d/human-head.js`). `scripts/render-cast.cjs` redraws the story portraits.
- `scripts/bake-heads.cjs` and `assets/models/heads/` belong to the figures before these. Nothing loads them any more, and the build leaves them out.
- `privacy.html` — the privacy policy (static, Persian and English, cached for offline; linked from the first-run notice, Settings and About).
- `docs/BAZAAR.md` — Cafe Bazaar: how the Android app works, trying it, signing it, and the listing text ready to paste. Store screenshots and the icon are in `docs/store/`.
- `npm run android` — the Android app with the whole game inside (`android/`, `scripts/android.cjs`); `npm run android:check` plays what is in the APK with the internet cut off.
- `?lang=fa` / `?lang=en` open the game in that language (and save it); `?source=twa`, the Android app's start URL, opens it in Persian unless the player chose English.
