# Lanternwalk QA sweep: 2026-11-07 (main @ eb10742)

Eight testers played one scenario each in headless Chrome:
- first run
- dogs
- spiders and snakes
- heights, dark and enclosed
- phones
- Persian and store pages
- data, settings and accessibility
- chaos and performance

Every finding was reproduced at least twice and traced to code. About 70 findings went to seven fixers, each working on its own files in its own worktree. Three independent verifiers then re-ran the testers' own repro scripts on the merged tree.

**Result:** every finding fixed, apart from the items under "Left open". The fixes are uncommitted on main. The smoke test passes 70/70. A calm player earns ★★★ on every rung the verifiers checked.

## The worst findings, now fixed
- **A new traveler shared the previous traveler's progress and log by reference.** Each traveler's trials were written into the other's history.
  - Cause: the legacy migration in `activateCharacterState`.
- **Keeping the spider glass down counted as facing the spider.** The hold, settle and next rung all completed while the spider was contained, wall rung included.
- **Stored XSS from an imported backup.** Custom fear labels and character ids reached innerHTML.
- **Grounding (Esc) drained the fear meter to 0.** The coach read that as "nothing to settle", so the hold and the settle star completed with the alarm never measured.
- **The hold kept counting in a hidden tab and behind "Setting the scene…".**
- **Every context prompt was dropped for the first 90 s after page load.** The cause was `performance.now()` minus 0. Lessons also cut the rest off the screen within 0.1 s.
- **Dead buttons:** the self-check result buttons; the "Edit your traveler" draft that silently overwrote another traveler; deleting a profile that switched the active one.
- **Clinical logic:**
  - "Settled… you stayed" on walking out of the MRI or closet.
  - The fall praise when the dog ran off for the ball.
  - The "stay put" star for backing off.
  - The spider pouncing during grounding.
  - The husky run-over and its star during grounding.
  - The dark read star earned with the torch held.
- **Phones:**
  - Swipes on the trial HUD and step bar scrolled the trial off screen.
  - In landscape the hotbar covered the coach card.
  - Drawers let the page scroll behind them.
  - The settings rows could not be tapped.
- **Persian:**
  - Latin digits in overlays, modals and the share card.
  - Report scores read in reverse order.
  - Chart labels clipped.
  - The TWA's Persian setting was lost on the privacy-page and notification paths.
  - «درمان» used as a claim.
  - Latin names from the creator's dice.
- **Runtime:**
  - After a WebGL context restore, the scene came back dark: the PMREM env map is now re-baked.
  - A context that never comes back now shows a message.
  - The pixel ratio never climbed back (60 Hz and 30 Hz).
  - devicePixelRatio changes were ignored.
  - `#/__proto__` routes are fixed.

## New contracts (see the code comments)
- `PhobiaFX.contextPrompt(text, ms, {urgent, ttl})`:
  - returns true when the line is shown or queued, false when suppressed;
  - a queued line waits up to `ttl` (15 s by default);
  - `urgent` uses the lane rank `safety` (3.5);
  - a waiting prompt gets a free lane before a lesson does;
  - a lesson can't knock a prompt off in its first 3 s;
  - nothing shows while grounding.
- `#stage[data-scene-ready="1"]` and the `scene-ready` event fire on the first drawn frame. The hold gives no credit before that, while hidden, or while grounding.
- The coach:
  - `screenBox(obj, camera, w, h)` returns a box that realms pass as `anchorBox`; the read card avoids the creature's projected body.
  - Also exposed: `cancelRead`, `endReadResult`, `retire`.
  - `safety()` closes an open read question.
- `prefGet`/`prefSet` (boot-guards) fall back to memory when storage is blocked.
- `persistableState()` saves the root `progress`/`log` empty. Imports snapshot and restore on failure.
- `isPhobiaKey()` does own-property route lookups.

## Left open (small, or the owner's decision)
- `og:image` on the landing page is still the English Vercel card. A Persian 1200×630 card doesn't exist yet.
- The average-fear stats (`pp.avg`, `ins.sum`, `card.avg`) use the end rating, while the charts now plot the peak.
- At 360×640 the read card can overlap the coach card. This is the trade-off for clearing Ground me.
- The dark realm's "Look at the spikes…" lesson can play while the torch has the trial paused.
- In Persian, the settings link row still uses « · » separators.
- The SUDS chips at 360 px are a 41 px box, though their `::before` hit area is 46×50.
- Not done in this pass: real-device touch (iOS Safari `:has()`/`zoom`), and a notification tap on Android.

Scripts, logs and screenshots are in the session scratchpad under `qa/`, `qa/fix/` and `qa/verify/`. That folder is temporary, so copy anything you want to keep.
