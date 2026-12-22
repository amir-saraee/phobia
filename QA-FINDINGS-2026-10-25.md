# Lanternwalk QA sweep: 2026-10-25 (main @ 61e6f5f)

Eight testers each played one scenario in headless Chrome on `main`:
- first run
- the dog realm
- spiders and snakes
- heights, dark and enclosed
- phones
- Persian
- saved data, settings and offline
- speed, accessibility and weak devices

Items marked **[V]** were also checked by reading the code. Items marked **×N** were found independently by N testers.

Their scripts and screenshots are in the session scratchpad under `qa/<scenario>/`. That folder is temporary, so copy anything you want to keep.

Note: the unpushed branch `claude/inspiring-stonebraker-dd4d2e` (c722df1, the change that makes each realm's skill star a hotbar action) already fixes P0-4 and P0-5 and parts of P2. Merging it is the cheapest first step.

---

## P0: fix before real users

**Status 2026-10-27:** all 11 fixed and pushed to main: c722df1 (items 4 and 5) and a45b39e (the rest).

1. **[V] A blank page whenever storage is blocked.** This covers Safari or Chrome "block cookies", in-app browsers and sandboxed iframes.
   - `scheduleReminders` reads `localStorage` outside a try/catch (`src/app/data-tools.js:25`, called from `boot.js:115`).
2. **[V] Importing a malformed backup leaves every page blank for good.** Garbage in other storage keys does the same.
   - The only way out is clearing site data, which loses everything.
   - Import only checks `data.version` (`data-tools.js:57-81`). Nothing checks shapes on load: `character.js:198`, `progress.js:277/314-345/389-395/742`, `data-tools.js:106-124` (customPhobias), `boot-guards.js:52` (errlog).
   - Fix: validate on import and on load, and add a boot-error screen with "export raw data / reset".
3. **[V] The character name is shown in the header without escaping (stored XSS) ×2.**
   - The cause is `${character.name}` at `src/app/router.js:196`.
   - A crafted backup file can run script on every page. A plain name like "Sam <3" also breaks the header.
4. **[V] Spider Glass is a free pass out of the exposure.**
   - Pressing Glass within 4 m catches the spider, auto-releases it after 2 s, and counts the trial as faced.
   - The result: the next rung unlocks, +40 courage, and the text says "you rode the wave", all with no exposure.
   - Code: `spiders.js:905-919, 992-997, 1194-1216`. The HUD also keeps suggesting the jar mid-exposure (`spiders.js:1057-1066`).
5. **[V] Stars that can't be earned in the place realms.** Heights, dark and enclosed stop all in-scene events once the hold is met.
   - The "read" star and dark rung 5's "three sounds" star depend on those events, so they become impossible.
   - Code: `heights.js:1756-1759`, `dark.js:468`, `enclosed.js:942`.
   - The coach's "one star still open" hint is also hidden for place realms (`coach.js:519`).
6. **[V] Lift doors close on a player who is walking out, push them back in, and the hold completes.**
   - That teaches "trapped", the belief the realm is meant to undo.
   - The doorway check only runs in the `open` state, and the doors don't reopen while closing (`enclosed.js:929-935, 848`).
7. **[V] The "you expect it worse than it is" number compares against the after-trial rating, not the peak ×3.**
   - It overstates over-prediction, which is a clinical claim, and wrongly withholds the "Steady predictor" milestone.
   - Affected: `views-trial.js:72-74` (realm), `:713` (insights), `data-tools.js:272` (share card), `progress.js:623` (milestone).
   - The done screen already uses the peak.
8. **[V] Memory leak on every trial: about 2–6.5 MB of JS heap plus 200 DOM nodes retained per trial ×2.**
   - The old renderer, scene and canvas stay alive. That is roughly 130 MB after 20 trials, which risks the tab being killed on phones.
   - Cause (a): of the two one-time scroll listeners, `wheel` and `touchmove` (`exposure.js:517-518`), one is never removed. Desktop never fires touchmove and phones never fire wheel.
   - Cause (b): cached textures are handed out as `.clone()`s that share one Source, which keeps every old GL context alive (`human-head.js:94-128`, `textures.js:28-35`, `assets.js:126`), via the `PhobiaFX.achievement` closure (`engine.js:1946`).
9. **The "new character" sentinel sends rewards to a phantom slot.**
   - Repro: Profiles → New character → Back or reload. The active id stays `__new__`.
   - The courage badge then vanishes, and courage, sparks and real steps go to `state.byCharacter.__new__`.
   - Code: `handlers.js:944-951`; only Cancel restores it (`handlers.js:33-38`, `progress.js:351-358`).
10. **No help is offered at panic-level ratings.**
    - A rating of 10/10 just says "stay on this rung", with "Next trial" as the main button.
    - The crisis link is only in the one-time consent notice and on About (`views-trial.js:1134-1137`).
    - After stepping out early at a rating of 8, the main button is still the harder next trial (`views-trial.js:1478-1483`).
    - Add a check-in for ratings of 8 or more, or repeated early exits: grounding, take a break, help link, and suggest the easier rung.
11. **[V] The header avatar renders at 128px instead of 28px ×3.**
    - It inflates the header to 100–150px on every page and on phones squeezes the brand and badges.
    - A global `.cast-face{width:100%;height:100%}` injected by `src/story.js:1350` overrides the img attributes (`views-journey.js:1103`).
    - Fix: size `.char-badge-avatar img` explicitly.

## P1: important

**Status 2026-10-27:** b2def1f fixed the "Exposure realms" and "HUD / layout" groups, except the phone third-person spawn camera. "Dogs rung 1 stay put" no longer applies, because c722df1 replaced that goal. "Snake strike can't be triggered" was a test error: Shift is the creep key; the slow star now checks speed. f38d11e then fixed Data / life-cycle and Accessibility; the erase-all button and the fuller export landed earlier in a45b39e. 4679bd4 then fixed Persian; Vazirmatn and the feedback channel remain ideas. 12305aa fixed Load / perf, apart from moving texture baking off the main thread and splitting i18n/story by language, plus the phone spawn camera. P1 is done; P2 polish and the Ideas list remain.

### Exposure realms
- **[V] Dogs rung 4 (barking):** after the dog settles, no read prompts fire and the read star is stuck at 0/3 (`dogs.js:3570-3575, 4197`).
  - It also says "Press B / T to play", but the barking rung ignores every command except "stand" (`dogs.js:3953` vs `:2079`).
- **Dogs rung 1, "let Buddy come to you — stay put":** whether you can earn this star depends on the day's temperament. At low trust the dog parks at 2.5 m and the goal needs less than 1.9 m (`dogs.js:2958`, `realm-data.js` followRadius 2.5).
- **Snake rung 5's strike can't be triggered.** Fear-gait slows the player to an approach speed of about 0.45, under the 0.55 gate.
  - The "slowHeld" star doesn't actually check that you were slow (`snakes.js:1247, 1786` vs `controls.js:440-468`).
- **The spider pounce on rungs 4–5 runs on a timer and isn't warned about.**
  - It confirms the "it'll jump at me" prediction.
  - The game's own teaching says spiders jump to get away.
  - Gate it on the player rushing, as the snake strike is gated (`spiders.js:1405, 1446-1467`).
- **Spider "Step closer" teleports along world −z, not toward the spider.** It bypasses colliders and fear-gait (`spiders.js:868-875`).
- **The MRI call ball triggers "you didn't escape… you stayed" while you are sliding out** (`coach.js:529-533`; the MRI's `inside` check is `slideK>0.72`).
- **Heights platform:** the side ends have no railing, only an open 165 m drop held by an invisible bound (`heights.js:658-677, 1394`).
- **Heights auto-lean is forced:** holding W at the rail pitches the camera to −1.17 in 0.8 s. This is a nausea and startle risk; make it opt-in (`heights.js:1804-1826`).
- **Dark rungs 4–5 render nearly pure black**, so "name what you see" has nothing to name. Consider gradual eye adaptation.
- **The torch pauses the dark trial without saying so.** Reads still credit while you're not engaged (`dark.js:~452`).
- **Leaving after the hold is complete is lectured as avoidance**, and `escapes++` is recorded (`coach.js:547, 654-663`).
- **[V] Grounding (Esc) is interrupted by read prompts**, and the "click Koda to pet" hint stays visible during it.
  - `coach.signal()` never checks `isGrounding()`, and grounding doesn't claim the message lane.
  - The "Press Esc when ready" line sits under the command bar (`styles.css:3280`).
- **First-person view looking down shows a huge faceted teal torso ×3.** It blocks floor creatures and the "look down" goals (`body.js:406-420`). Fade it below about −0.8 pitch.

### HUD / layout
- **The read-the-dog card covers the dog it asks about ×3.** The card's vertical position is clamped to a fixed band (`coach.js:602-605`), worst on portrait phones. It needs to avoid the creature's screen position.
- **Phone, heights:** with 6 buttons open, the command bar covers its own "Hide controls" toggle (`styles.css:5286` vs `:3578`).
- **Phone:** the experiments panel overlaps the coach card (`styles.css:1084`).
- **Phone landscape:** the fear-picker sheet covers the title.
- **Phone:** after turning back to portrait mid-trial, the stage stays below the fold; there is no resize re-snap (`exposure.js:509-524`).
- **Phone:** a swipe on the 2×2 action buttons scrolls the page (`.scene-cmd-bar` needs `touch-action:none`).
- **Phone:** third-person camera at spawn shows mostly the back of your head.
- **Phone:** the 0–10 rating chips are about 25×42 px, under the 44 px guideline ×2.
- **The done screen's "You stayed 18s" and "Alarm settled by 22s" use different clocks ×3** (`coach.js:497` vs `exposure.js:694`).

### Data / life-cycle
- **Two open tabs overwrite each other's sessions.** `saveState` writes the whole state and nothing listens for the `storage` event (`progress.js:398`).
- **A rate page with no trial behind it** (a deep link, a refresh, or a phone discarding the tab) logs a "left early" session. It also turns a real completion into "left early" (`progress.js:381, 497-531`).
- **Reloading mid-trial loses the prediction** (it is held only in memory, `handlers.js:881-892`).
- **A deep link to a trial on a fresh profile mounts the barking-dog scene behind the consent notice**, and "Read more" records consent (`boot.js:83-87, 126`).
- **No "erase everything on this device".** Reset only clears the active character, and dog-trust, dog-name and errlog keys are left behind.
- **Full storage loses sessions silently** (`progress.js:398-400`). Show a "couldn't save, export now" toast.
- **Export is incomplete:** it loses dog trust, language and achievements, and the file is still named `step-up-export-…` (`data-tools.js:366-383`). The share PNG is still `mira-progress.png`.

### Accessibility
- **The Settings switches can't be used from the keyboard or a screen reader.** They are `<div class="toggle">` with no role and no tabindex. Use `<button role="switch" aria-checked>`.
- **Dialogs don't manage focus:** consent, settings, menu, primer, feedback and check-in. There is no focus move, no trap, and no Esc for consent or settings ×3 (`boot.js:50-82`, `handlers.js:309-525, 687`).
- **The OS "reduce motion" setting is ignored in trials.** Stage shake still runs and the heart vignette pulses at about 4 Hz (`exposure.js:172`, `styles.css:729`).
  - The in-app toggle barely affects menu animations.
- **You can't turn or tilt the view without a mouse**, which makes the heights "look down 5 s" star unreachable from the keyboard. Add Q/E and R/F keys, or make Look down a hold.
- **Barks and pants have no captions**, yet "stay close through a bark" needs you to hear one. The dark realm already captions its sounds.

### Persian (fa)
- **[V] Latin and Persian digits are mixed everywhere.** There's no digit localizer, so you get «آزمون 1 از 5», `0…10` on the rating buttons, «+20 شجاعت». Map the output of `tf()` and the HUD numbers.
- **[V] No auto-detection of Persian, and the language button is hidden on the first screen** (`i18n.js:2342`, `styles.css:5022`). Default to `navigator.language` and show a «فارسی» chip on the welcome screen.
- **English unit "s"** on stats and the hold pill, **Roman numerals** in realm kickers (`progress.js:9`), and **Latin dog names** "Buddy" and "Koda" inside Persian sentences.
- **Menu and step lists are left-aligned in RTL.** Change `text-align:left` to `start` (`styles.css:1439, 2753, 868, 878, 1142, 3978`).
- **Bidi problems:** "2.0+" for "+2.0"; the report header gets reordered (wrap the name in `<bdi>`); the About credits' parentheses break.
- **[V] Mistranslation in the self-check:** "freeze" became «خشک‌شدن» ("drying up"). Use «خشکت زدن» (`i18n.js:210`).
- "SUDS" is unexplained, the report page buttons are in English, `<title>` is English, and `character.js:887` has a hardcoded string. Also missing from the fa pack: `st.read` and `st.reread`.
- **The settings drawer stays English** after you pick فارسی from inside it (`handlers.js:680-685`).

### Load / perf
- **A first visit downloads about 14 MB while the player sits on the title screen.** The service worker precaches every realm's GLBs, coats and the HDR (`sw.js:22-100`), and `main.js:90-117` fetches some of them twice. Precache only the shell.
- **The network-first service worker re-checks about 80 files on every visit.** Make `/assets/**` cache-first and serve it with immutable headers.
- **Opening a trial freezes the page for 1.4–2 s at 4–6× CPU throttle.**
  - `checkShaderErrors` is left on: about 257 ms.
  - Main-thread `heightCanvasToNormal`: about 104 ms.
- **The auto tier demotes to low for 14 days after one stutter** (`engine.js:1439`). Ignore visibility and resize frames.
- **iOS install:** the apple-touch-icon is SVG only. Add 180, 192 and 512 px PNGs plus a maskable icon ×2.

## P2: polish — done (2026-10-28), except two items
All fixed and verified (headless checks + smoke), apart from:
- **Not done: the snake's always-rearing pose.** Needs a proper rig/animation pass, not a polish fix.
- **Waiting on you: `FEEDBACK_URL`** (`src/app/handlers.js`). Paste a Google Form or Tally link and the feedback box gets an "Open the form" button; until then it is copy-only.

Done in this pass:
- **First run:** reloading before the first trial still shows the fear picker (the one-tap traveler is marked `autoMade`). Dice, blank names and the name placeholder had already been fixed.
- **Tour:** "Replay onboarding tour" now replays in every realm, and adds a second card about the action bar.
- **Copy:** the prediction starts unpicked, and the first Enter without a number nudges once. The rating page shows "you predicted X, it peaked at Y" once you've rated the peak. "A few minutes" replaces "Two minutes". "Not sure which fear?" is now six everyday moments that name where to start. The Spark examples are written as hypotheticals and the avoidance card no longer mentions dogs. "(s)" plurals are handled in `tf`. The camp's "tamed" count includes Real Path steps.
- **Unearned results:** `done` with no trial shows a "no trial behind this page" panel. The low-on-high badge needs a finished trial (and uses the peak). The reality check gives a softer verdict after an early exit.
- **Visual:**
  - The collar is fitted to the measured neck after the dog is posed, with the tag at the throat.
  - Plant leaves fan around the pot (rotation order YXZ), the pot has soil, and the needles realm's leaves are real leaf shapes.
  - The cellar ceiling has its own plaster material plus joists (the stretched wall maps had rendered it black).
  - The banner's 2D art is dimmed under the 3D dog, and the banner text has a shadow.
  - The coach's "Trial stars" label shows on phones.
  - The body gradient no longer repeats (`no-repeat` + `--bg`).
- **Phone:** the hold pill wraps to two lines, pinch-zoom is allowed (the canvas keeps `touch-action:none`), crisis links are 44 px tall, and the shadow blob has eyes.
- **Text and contrast:** HUD text is 11–12 px with brighter label colours, and the five flagged elements have more contrast. A new "Larger text" setting (`fobia.bigText` → `html.big-text`) zooms page blocks and the HUD overlays.
- **Screen readers:** the page title follows each page's heading, the canvas has `role=img` and a label, the coach callout and stage prompts are live regions, and the header brand is no longer an `h1`.
- **Other:** the dog "met" record is kept per traveler. Diagnostics and feedback notes redact the fear from the route (`safeRoute`).

## Ideas & features (deduped)
- **Therapy flow:**
  - Offer an easier step when the prediction is 9 or more or the peak is 7 or more.
  - Warn before "Skip ahead" to the hardest rung.
  - Keep rung 4 alive after the settle.
  - Add more dog body-language signals (whale-eye, tail, lip-lick) and review missed reads in the field guide.
- **Bring the other realms up to the dog realm:** keyboard shortcuts on the hotbar, something to do after the hold, and a hotbar action as the skill star in every realm (all on the unpushed branch).
  - A companion or campfire arc for spiders and snakes.
  - Teach "Hold Z to look closer" before the tiny rung-1 spider.
- **Mobile:**
  - An "Add to home screen" nudge after trial 1.
  - A compact coach chip on portrait phones.
  - Dim the HUD while a read prompt is open.
  - Haptics on stars and reads.
- **Persian:**
  - Iranian crisis lines (Behzisti counselling 1480, social emergency 123).
  - A self-hosted Vazirmatn font.
  - A feedback channel reachable from Iran (Telegram, Eitaa, email).
  - Polish the awkward strings («چقدر بلند بود؟» should be «چقدر شدید بود؟», «تابش» should be «تاب», «عقب‌نشینی» should be «زودتر بیرون آمدی»).
- **Platform:**
  - A data schema version with migrations.
  - A boot-error recovery screen.
  - A "new version available, reload" prompt.
  - `navigator.share` for backups on iOS.
  - A 30 fps cap or fewer draw calls once the low tier has nothing left to shed.
  - Key remapping for AZERTY keyboards.

## Verified fine
- **Errors:** no JS errors in about 150 runs.
- **Calm play:** ★★★ is reachable on every spider and snake rung and most dog rungs.
- **Places:** no falling through floors, and the door and rail colliders hold.
- **Saved data:**
  - Progress, stars, ranks, ember and the quest card all persist.
  - Settings persist and take effect.
  - A clean export/import round trip works.
- **Offline:** play works offline after one visit, the service worker shows no stale-version trap, and there are no third-party requests.
- **Speed (fast connection):** cold first paint takes about 0.5 s and the first 3D frame about 350 ms after entering.
- **Rendering:** no flashes of 10% or more, GPU contexts are freed on unmount, and the quality tiers shed correctly.
- **Keyboard and Persian:** the keyboard-only main flow works. The Persian is otherwise idiomatic, ZWNJ renders correctly, and all six realms run in fa.
