// mountExposure(): the trial around the 3D scene — opening card, countdown,
// hold timer, captions, scene audio. What is on screen over the scene, and
// when, is src/app/hud.js.
// Classic script: index.html runs src/app/*.js in order, and they share one
// global scope — a top-level name here is visible to every later file.

"use strict";

// The demo's exit: not a rating screen (a visitor rated nothing) but an
// invitation. Overlaid on the stage so the room stays visible behind it —
// the point is "this is real, and it can be yours", not a modal wall.
function showDemoEnd() {
  const stage = document.getElementById("stage");
  if (!stage || stage.querySelector(".demo-end")) return;
  const d = document.createElement("div");
  d.className = "demo-end";
  d.innerHTML = `
    <div class="demo-end-card">
      <span class="bridge-invite-kicker">${t("demo.kicker", "that was a minute of the valley")}</span>
      <h3>${t("demo.h", "The valley is real — and it can remember you.")}</h3>
      <p>${t("demo.p", "Make a traveler and every step counts: the trust you build with the dog stays built, your fear curve starts drawing itself, and five more fears are waiting with their own rooms.")}</p>
      <div class="actions">
        <button class="btn-primary" data-action="begin">✨ ${t("demo.create", "Create your traveler")}</button>
        <button class="btn-ghost" data-action="open-select">${t("demo.valley", "🗺 See the whole valley")}</button>
      </div>
      <button class="demo-stay">${t("demo.stay", "keep exploring this room")}</button>
    </div>`;
  d.querySelector(".demo-stay").addEventListener("click", () => d.remove());
  // Buttons appended after render() miss the per-render [data-action] bind
  // pass (it's querySelectorAll-at-render, not delegation) — wire directly.
  d.querySelectorAll("[data-action]").forEach((el) => {
    el.addEventListener("click", () => { try { handleAction(el.dataset, {}); } catch {} });
  });
  stage.appendChild(d);
}

function mountExposure(phobiaKey, levelIdx) {
  const p = PHOBIAS[phobiaKey];
  const lv = p.levels[levelIdx];
  const stage = document.getElementById("stage");
  const minHold = parseInt(stage.dataset.minHold, 10) || 6;
  const place = placeNow(phobiaKey);   // where this trial is: it stays so if another is picked later (places.js)
  TrialHud.mount(stage);
  // The opening card (views-trial.js trialIntroHTML): the scene mounts behind
  // it and holds still (engine.js, .pre-start); nothing about the trial —
  // its clock, its hold, its sound, its keys — starts until the player steps
  // in by making their guess.
  const intro = document.getElementById("trialIntro");
  let begunAt = 0;
  let unblockKeys = () => {};
  if (intro) {
    // The scene's own keys (E settle, T treat, W walk…) must not act on a
    // room that is holding still behind the card. Capture phase on window:
    // this runs before any listener the scene adds.
    // Key-down only: a key-up for a key the room never saw go down is
    // harmless, and passing them all means no key can stick "held" into the
    // trial. A story page, a menu or a field typed into keeps its keys.
    const blockKeys = (e) => {
      if (!stage.isConnected) { window.removeEventListener("keydown", blockKeys, true); return; }
      if (!stage.classList.contains("pre-start")) return;
      // (Esc too: under the card it started the grounding exercise behind
      // it. A story page or a menu over the card still gets its Esc below.)
      if (e.key === "Tab" || e.key === "Enter" || e.key === " ") return;
      const tg = e.target;
      if (tg && tg.closest && tg.closest("input, textarea, select, [contenteditable='true']")) return;
      if (document.querySelector(".story-ov, .goal-modal-overlay, .settings-drawer, .menu-drawer")) return;
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", blockKeys, true);
    unblockKeys = () => { window.removeEventListener("keydown", blockKeys, true); };
  }
  // The experiment deck for this realm/rung (renders nothing when the realm
  // has no deck). Torn down by unmount() via PhobiaExperiments.end().
  // Not on a realm's very first trial: that one is for meeting the room and
  // the alarm. From the second visit on, it's in the lantern panel.
  const firstVisitHere = (() => { try { return (getProgress(phobiaKey).highestCompleted ?? -1) < 0 && !state.log.some((l) => l.phobia === phobiaKey); } catch { return false; } })();
  if (!firstVisitHere || window.__demoMode) {
    try { PhobiaExperiments.begin(phobiaKey, levelIdx, document.querySelector(".hs-exp") || stage); } catch {}
  }
  // ---- Instant-demo chrome ----
  // Same scene, different exits: the Continue button leads to the invitation
  // instead of the rate flow (no ladder writes for a visitor with no
  // traveler), and after ~75 s the invitation offers itself once. Everything else — the hold, the dog, the
  // experiments — is the real product, deliberately.
  if (window.__demoMode) {
    const cont = document.getElementById("continueBtn");
    if (cont) {
      cont.dataset.action = "demo-end";
      cont.classList.remove("holding");
    }
    setTimeout(() => {
      if (window.__demoMode && location.hash.replace(/^#/, "") === "/try" && !document.querySelector(".demo-end")) {
        try { showDemoEnd(); } catch {}
      }
    }, 75000);
  }

  // The trial is exactly one screen. A phone's address bar, or a page that
  // was scrolled when the trial opened, can leave it part-way down: seat it
  // once the router's own scroll has run.
  const seat = () => { try { if (stage.isConnected && Math.abs(stage.getBoundingClientRect().top) > 4) stage.scrollIntoView({ block: "start" }); } catch {} };
  setTimeout(seat, 180);

  // Read user preferences
  const heartEnabled = (() => {
    try { return localStorage.getItem("fobia.heart") !== "0"; } catch { return true; }
  })();
  // The app's own toggle OR the system setting (the trial used to read only
  // the toggle, so "reduce motion" in the OS still got a shaking stage and a
  // 4 Hz pulsing vignette).
  const motionReduced = (() => {
    let app = false;
    try { app = localStorage.getItem("fobia.reducedMotion") === "1"; } catch {}
    return app || !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  })();

  // Heart rate ramps up with the rung: rung 1 ≈ 70 bpm, rung 5 ≈ 132 bpm
  const bpm = 68 + levelIdx * 16;
  // Vignette opacity: only really visible on the harder rungs, and even then
  // capped at ~0.55 so it never feels like an alarm. Lower rungs get nothing.
  // The dog realm draws its intensity itself (the coach + the fear grade);
  // a second, fixed-tempo pulse on top beat out of step with it.
  const heartIntensity = (heartEnabled && phobiaKey !== "dogs") ? Math.max(0, (levelIdx - 2) / 3) * 0.55 : 0;

  // Heart-rate vignette overlay (sits over the scene)
  const heart = document.createElement("div");
  heart.className = "heart";
  heart.style.setProperty("--bpm-dur", (60 / bpm) + "s");
  heart.style.setProperty("--heart-opacity", "0");
  // No pulse on this rung (or switched off): no element animating unseen.
  if (!heartIntensity) heart.hidden = true;
  // Reduced motion: a still glow, no pulse.
  if (motionReduced || PhobiaCare.steady) heart.classList.add("still");
  stage.appendChild(heart);

  // Continuous shake only on the very top rung (unless reduce-motion is on).
  // Anything more felt like a panic-trigger rather than a stress cue.
  // (Not for the dogs' top rung: that dog is loud and friendly now, and a
  // screen that never stops shaking says "danger" over every calm moment.)
  if (levelIdx >= 4 && !motionReduced && phobiaKey !== "dogs") stage.classList.add("shake");

  // Closed captions for voice (respect user's preference)
  let captions = null;
  let captionsTimer = null;
  const shownCaptions = new Set();
  const captionsEnabled = (() => {
    try { return localStorage.getItem("fobia.captions") !== "0"; } catch { return true; }
  })();
  if (captionsEnabled) {
    captions = document.createElement("div");
    captions.className = "captions";
    // Live region so screen readers announce the guidance even when the app's
    // own TTS voice is muted (a legitimate choice) or fails to load.
    captions.setAttribute("role", "status");
    captions.setAttribute("aria-live", "polite");
    captions.setAttribute("aria-atomic", "true");
    stage.appendChild(captions);
  }
  const hideCaption = () => {
    if (captionsTimer) { clearTimeout(captionsTimer); captionsTimer = null; }
    if (captions) captions.classList.remove("show");
  };
  function onVoiceLine(e) {
    if (!captions || !captions.isConnected) return;
    // The player's own commands ("You: Go fetch.") were echoed back as
    // captions on every press — they did the thing; they don't need to read
    // it. Nor while the player is resting (Calm) or reading the panel.
    if (e.detail.speaker === "you" || !e.detail.text || shownCaptions.has(e.detail.text)) return;
    if (TrialHud.resting || TrialHud.open) return;
    // One message at a time: a caption waits its turn behind a lesson, a
    // question or a beat already on screen (and is simply dropped — it was
    // about this moment).
    const ms = Math.min(6500, e.detail.durationMs || 3000);
    const L = window.PhobiaFX && window.PhobiaFX.lane;
    if (L?.busy()) return;
    if (L && !L.claim("caption", ms, hideCaption)) return;
    shownCaptions.add(e.detail.text);
    captions.textContent = e.detail.text;
    captions.classList.remove("you");
    captions.classList.add("show");
    if (captionsTimer) clearTimeout(captionsTimer);
    captionsTimer = setTimeout(() => {
      captions.classList.remove("show");
      captionsTimer = null;
      if (L) L.release("caption");
    }, ms);
  }
  window.addEventListener("voice-line", onVoiceLine);

  // ---- Is the scene on screen? (contract 3) ----
  // The hold and the room's sound wait for the scene to actually be drawn. On
  // a slow link the hold used to start counting — and the room tone to start
  // — behind "Setting the scene…", so a player could be a third of the way
  // through a hold they had not seen yet. The engine marks the stage
  // (data-scene-ready="1" + a "scene-ready" event) after its first real
  // frame, and takes the mark back while the GPU context is lost; the 2D
  // stand-in counts as shown the moment it is drawn.
  let svgShown = false;
  let sceneShown = false, sceneShownAt = 0;
  let sceneWaiters = [];
  const sceneOnScreen = () => svgShown || stage.dataset.sceneReady === "1";
  function markSceneShown() {
    if (sceneShown) return;
    sceneShown = true; sceneShownAt = Date.now();
    window.removeEventListener("scene-ready", onSceneReady);
    const w = sceneWaiters; sceneWaiters = [];
    w.forEach((fn) => { try { fn(); } catch {} });
  }
  function onSceneReady(e) {
    if (e && e.detail && e.detail.container && e.detail.container !== stage) return;
    if (sceneOnScreen()) markSceneShown();
  }
  window.addEventListener("scene-ready", onSceneReady);

  // Try 3D first; fall back to SVG if not available or it fails
  function mountSVGFallback() {
    const sc = document.createElement("div");
    sc.className = "scene";
    stage.insertBefore(sc, stage.firstChild);
    p.render(sc, lv, levelIdx);
    // The stand-in is the scene now: nothing is still being set.
    stage.querySelectorAll(".loading").forEach((n) => n.remove());
    svgShown = true;
    markSceneShown();
  }
  function show3DFailure(err) {
    console.warn("3D scene failed, using SVG fallback:", err);
    console.error(err);
    // Make the failure VISIBLE. The silent fallback has already masked two
    // real scene crashes (heights, needles) — the flat SVG looked like a
    // deliberate art choice and nobody noticed for days.
    try {
      const note = document.createElement("div");
      note.className = "scene-fallback-note";
      note.textContent = t("stage.3dFail", "3D scene couldn't load — showing the simple version. Reloading the page usually fixes it.");
      stage.appendChild(note);
      stage.querySelectorAll(".loading").forEach((n) => n.remove());
      setTimeout(() => { note.style.opacity = "0"; setTimeout(() => note.remove(), 600); }, 9000);
    } catch {}
  }
  function mount3DIfPossible() {
    if (!window.Scene3D || !window.Scene3D.ready) return false;
    try {
      // Preserve the heart overlay; only remove canvases/scene divs
      // (The realm's picture stays: the scene dissolves out of it.)
      [...stage.querySelectorAll("canvas, .scene, .vignette, .mode-badge, .controls-hint, .reach-hint")].forEach(el => el.remove());
      // If a character profile exists, propagate its full appearance (skin /
      // shirt / hair / eyes / glasses / facial hair) through to the first-person
      // hands and visible body so the user really sees themselves — both in
      // first-person (their own hands and chest) and third-person (full head
      // with hair, eyes that match, optional glasses + beard).
      const character = window.Character && window.Character.loadCharacter();
      const opts = {};
      // Demo visitors have no character yet — give them the same warm default
      // traveler the landing shows (woman, long brown hair, teal), not the
      // Body class's bare fallbacks. The bald default read as a mannequin.
      if (!character && window.__demoMode && window.Character) {
        const C = window.Character;
        const demoChar = { skinTone: "fair", hairColor: "brown", hairStyle: "long", topColor: "teal", eyeColor: "hazel", bodyType: "woman" };
        opts.skinColor  = C.hexToInt(C.skinHex(demoChar));
        opts.shirtColor = C.hexToInt(C.topHex(demoChar));
        opts.hairColor  = C.hexToInt(C.hairHex(demoChar));
        opts.eyeColor   = C.hexToInt(C.eyeHex(demoChar));
        opts.bodyType = "woman"; opts.hairStyle = "long";
        opts.glasses = "none"; opts.facialHair = "none"; opts.headwear = "none"; opts.topStyle = "tee";
      }
      if (character) {
        // Only forward colours that actually resolved. A legacy character
        // saved before a palette existed yields undefined here, and an
        // `undefined` value still OVERRIDES Body's defaults through
        // Object.assign — which is how every material went grey + THREE
        // warned "parameter 'color' has value of undefined" 14× per mount.
        const C = window.Character;
        const setIf = (key, v) => {
          if (v !== undefined && v !== null && !Number.isNaN(v)) opts[key] = v;
        };
        setIf("skinColor",  C.hexToInt(C.skinHex(character)));
        setIf("shirtColor", C.hexToInt(C.topHex(character)));
        setIf("hairColor",  C.hexToInt(C.hairHex(character)));
        setIf("eyeColor",   C.hexToInt(C.eyeHex(character)));
        opts.bodyType  = character.bodyType || "man";
        opts.hairStyle = character.hairStyle || "short";
        opts.glasses   = character.glasses || "none";
        opts.facialHair = character.facialHair || "none";
        opts.headwear  = character.headwear || "none";
        opts.topStyle  = character.topStyle || "tee";
      }
      opts.place = everydayPlace(phobiaKey);
      const pending = window.Scene3D.mount(phobiaKey, stage, lv, levelIdx, opts);
      // A realm's first trial mounts once its scene code has loaded; a failed
      // load or mount then falls back exactly like a synchronous one.
      if (pending && typeof pending.then === "function") {
        pending.catch((err) => {
          if (!stage.isConnected) return;
          show3DFailure(err);
          mountSVGFallback();
        });
      }
      return true;
    } catch (err) {
      show3DFailure(err);
      return false;
    }
  }

  // A traveler's own forged ladder has no 3D room (the engine knows only the
  // built-in realms): mounting one threw "Unknown phobia" and the trial opened
  // on "3D scene couldn't load… Reloading usually fixes it", which it never
  // would. Custom ladders are the simple 2D scene, on purpose.
  if (p.isCustom) {
    [...stage.querySelectorAll("canvas, .scene")].forEach(el => el.remove());
    mountSVGFallback();
  } else if (!mount3DIfPossible()) {
    if (!window.Scene3D || !window.Scene3D.ready) {
      // The 3D layer loads async and simply hasn't arrived yet (a cold deep
      // link into a trial): keep "Setting the scene…" up rather than flashing
      // the flat stand-in for a second. Only if it never arrives does the
      // stand-in take over.
      let waited = false;
      const late = setTimeout(() => { waited = true; if (stage.isConnected && !stage.querySelector("canvas")) mountSVGFallback(); }, 15000);
      window.addEventListener("scene3d-ready", () => {
        clearTimeout(late);
        if (!stage.isConnected) return;
        if (waited) { [...stage.querySelectorAll(".scene")].forEach(el => el.remove()); svgShown = false; }
        if (!mount3DIfPossible()) mountSVGFallback();
      }, { once: true });
    } else {
      mountSVGFallback();
    }
  }

  // ---- First-time tutorial — only shown once per device ----
  // Three steps with animated arrows pointing at the relevant UI element.
  const seenTutorial = (() => { try { return localStorage.getItem("fobia.tutorialSeen") === "1"; } catch { return false; } })();
  // Not in coach realms (all nine open ones): the tour's one card said what
  // the intro hint, the hold label and the coach card already say, in the
  // same second the room appeared. The intro hint is the one onboarding line.
  // Settings → "Replay onboarding tour" asks for it back, in any realm.
  const tourAsked = (() => { try { return localStorage.getItem("fobia.tourReplay") === "1"; } catch { return false; } })();
  if (!seenTutorial && (tourAsked || !hasCreatureKit(phobiaKey))) {
    try { localStorage.removeItem("fobia.tourReplay"); } catch {}
    runTutorialTour(stage, phobiaKey);
  }

  // ---- Pre-stage countdown ("Get ready · 3 · 2 · 1 · go") ----
  // Off unless the player turns it on (Settings → "Pre-scene countdown").
  // Every trial is already player-paced — the creature starts far away and
  // nothing happens until you walk — so a count before it was a gate in
  // front of a gate, and on a first trial it stacked with the tour.
  const countdownOff = (() => { try { return localStorage.getItem("fobia.countdown") !== "1"; } catch { return true; } })();
  const countdown = document.createElement("div");
  if (!countdownOff) {
    countdown.className = "countdown";
    countdown.innerHTML = `
      <div class="label">${t("cd.ready", "Get ready — there's no rush")}</div>
      <div class="num" id="cdNum">3</div>
      <div class="hint">${t("cd.breath", "Notice your breath. Soften your shoulders.<br>Take a moment.")}</div>
      <button class="btn-ghost" id="cdStartNow" style="margin-top:14px;font-size:13px;padding:6px 14px;">${t("cd.startNow", "Start when you're ready")}</button>
      <div class="hint" style="margin-top:8px;font-size:11px;opacity:.55">${t("cd.skipNote", "Starting early skips this countdown from now on")}</div>
    `;
    stage.appendChild(countdown);
  }

  let started = false;
  let stageAudio = []; // collection of audio handles to stop on unmount
  let voiceTimers = [];  // timeouts for scripted voice cues
  // Inactivity reminder — fires once if the user is completely still for 30s
  // after the scene starts. The cue is gentle ("you're still with it — keep
  // breathing") and never repeats during the same rung.
  let lastActivity = Date.now();
  let inactivityFired = false;
  let inactivityInterval = null;
  const onAnyActivity = () => { lastActivity = Date.now(); };
  const INACTIVITY_EVENTS = ["mousemove", "mousedown", "wheel", "keydown", "touchstart", "touchmove", "pointerdown"];
  const startScene = () => {
    if (started) return;
    // The room's sound and the scripted cues begin with the room itself, not
    // behind the loading card (every caller — countdown, its skip button, the
    // no-countdown start — comes through here).
    if (!sceneShown) { if (!sceneWaiters.includes(startScene)) sceneWaiters.push(startScene); return; }
    started = true;
    begunAt = Date.now();
    // Reveal heart-rate vignette gradually
    setTimeout(() => {
      heart.style.setProperty("--heart-opacity", String(heartIntensity));
    }, 250);
    // Start audio appropriate to this scene
    PhobiaAudio.unlock();
    stageAudio = startSceneAudio(phobiaKey, levelIdx);
    // (The fixed-rate rung heartbeat was retired: the global body-feel rig in
    // mount() now drives ONE heartbeat from the live fear value — it speeds up
    // because the user is actually afraid, not because the level number is big.)
    // Schedule scripted voice cues — about every 14 seconds (slower cadence
    // so the user has time to actually sit with the previous instruction).
    // Quiet on replays: a rung the user has already completed doesn't need
    // the same guidance read out again — repetition turns coaching into
    // nagging. Event-driven cues and the grounding exit still speak.
    const rungReplay = (() => { try { return getProgress(phobiaKey).highestCompleted >= levelIdx; } catch { return false; } })();
    const lines = rungReplay ? [] : ((VOICE_LINES[phobiaKey] || [])[levelIdx] || []);
    lines.forEach((line0, i) => {
      const line = t(`vl.${phobiaKey}.${levelIdx}.${i}`, line0);
      // Jittered cadence — a fixed 14 s metronome reads as scripted tape.
      // Only the FIRST cue (the rung's framing line) is spoken aloud; the
      // follow-ups stay caption-only so the voice keeps its scarcity.
      const delay = 1400 + i * (12000 + Math.random() * 6000);
      voiceTimers.push(setTimeout(() => {
        if (!(timer && timer.isConnected)) return;
        // A realm with a live coach narrates from what actually happens; a
        // timed follow-up ("Walk in at your own pace…") landing after the
        // player has already walked in reads as the game not watching.
        if (i > 0 && (window.__coach || window.__dogCoach)) return;
        // A coach realm's framing line repeats the opening card and the
        // intro hint landing in the same second.
        if (i === 0 && hasCreatureKit(phobiaKey)) return;
        PhobiaVoice.speak(line, { audible: i === 0 });
      }, delay));
    });
    // The room fills the screen: seat it again as the page settles (the
    // canvas and fonts arrive in the first second) and when a phone turns.
    [700, 1500, 3000].forEach((ms) => setTimeout(seat, ms));
    stage._orientSnap = () => setTimeout(seat, 450);
    window.addEventListener("orientationchange", stage._orientSnap);
    // Inactivity watcher — start once the scene is live.
    lastActivity = Date.now();
    INACTIVITY_EVENTS.forEach(ev => window.addEventListener(ev, onAnyActivity, { passive: true }));
    inactivityInterval = setInterval(() => {
      if (inactivityFired) return;
      if (!timer || !timer.isConnected) return;
      const stillFor = (Date.now() - lastActivity) / 1000;
      if (stillFor >= 30) {
        inactivityFired = true;
        try {
          // A scene with a live coach (the dog realm) already narrates what
          // is happening — a canned "your body is learning this is safe" to
          // someone at their peak was simply false.
          if (window.PhobiaVoice && !window.__dogCoach) {
            window.PhobiaVoice.speak(t("vo.still", "Still with it. Look around if you like — your body is learning that this is safe."));
          }
        } catch {}
      }
    }, 1000);
  };

  // Slower 4-second countdown (3 → 2 → 1 → go) so the user has time to
  // actually settle their breath before the scene begins. Holding the
  // count-numbers for ~1100 ms each instead of 800 ms feels noticeably
  // less rushed without dragging.
  const cdNum = countdown.querySelector("#cdNum");
  let cdTimers = [];
  let cdDone = false;
  const kickoff = () => {
  if (countdownOff) {
    // User opted out of the countdown — start right away (one tick later so
    // the scene mount settles before audio/voice kick in).
    cdDone = true;
    cdTimers.push(setTimeout(startScene, 250));
  } else {
    // Faster count — 800 ms per number for a snappier "ready, set, go" feel.
    // Total wait drops from ~3.3 s to ~2.4 s. Users can still skip via the
    // "Start when you're ready" button below.
    cdTimers.push(setTimeout(() => { if (cdNum) cdNum.textContent = "2"; }, 800));
    cdTimers.push(setTimeout(() => { if (cdNum) cdNum.textContent = "1"; }, 1600));
    cdTimers.push(setTimeout(() => {
      if (cdDone || !countdown.isConnected) return;
      cdDone = true;
      countdown.style.opacity = "0";
      startScene();
      setTimeout(() => countdown.remove(), 600);
    }, 2400));
  }
  };
  if (intro) armTrialIntro(kickoff); else kickoff();
  // Manual override: skip the rest of the count if the user is ready early.
  // Doing so remembers the preference — future scenes start instantly
  // (Settings → "Pre-scene countdown" turns it back on).
  const startNowBtn = countdown.querySelector("#cdStartNow");
  if (startNowBtn) {
    startNowBtn.onclick = () => {
      if (cdDone || !countdown.isConnected) return;
      cdDone = true;
      try { localStorage.setItem("fobia.countdown", "0"); } catch {}
      cdTimers.forEach(id => clearTimeout(id));
      cdTimers = [];
      countdown.style.opacity = "0";
      startScene();
      setTimeout(() => countdown.remove(), 600);
    };
  }

  // ---- The opening card ----
  // A number tapped is the guess, and stepping in. "Step in without a guess"
  // goes in with none. What the gate page's Enter used to record is recorded
  // here: the guess, what they fear will happen (if they picked one), the
  // chapter's opening page as read.
  function armTrialIntro(kick) {
    let begun = false;
    const begin = (predicted) => {
      if (begun || !intro.isConnected) return;
      begun = true;
      window.__trialBegin = null;
      unblockKeys();
      pendingPrediction = { phobia: phobiaKey, level: levelIdx, predicted: Number.isFinite(predicted) ? predicted : null, ts: Date.now() };
      const chip = intro.querySelector(".expect-chip.on");
      pendingExpect = (chip && chip.dataset.fear && chip.dataset.fear !== "none")
        ? { phobia: phobiaKey, level: levelIdx, fear: chip.dataset.fear, ts: Date.now() } : null;
      window.__pendingExpect = pendingExpect;
      try { if (pendingExpect && window.__coach && window.__coach.setExpect) window.__coach.setExpect(pendingExpect); } catch {}
      lastRungOutcome = { heldSec: 0, minHold, finished: false, phobia: phobiaKey, level: levelIdx, place };
      saveTrialSnap();
      // The chapter's opening counts as read only if it was on the card to be
      // seen (a short landscape screen may not have room for it).
      try {
        const st = intro.querySelector(".ti-story");
        if (st && st.offsetParent !== null && window.Story && !window.Story.isSeen(`${phobiaKey}.open`)) window.Story.markSeen(`${phobiaKey}.open`);
      } catch {}
      try { PhobiaAudio.unlock(); } catch {}
      if (intro.querySelector(".ti-careq") && !careOf().said) careIgnored();
      intro.classList.add("gone");
      stage.classList.remove("pre-start");
      const panel = stage.closest(".exposure-panel");
      if (panel) panel.classList.remove("pre-start");
      try { window.dispatchEvent(new CustomEvent("trial-begin", { detail: { phobia: phobiaKey, level: levelIdx } })); } catch {}
      setTimeout(() => { try { intro.remove(); } catch {} }, 450);
      try { stage.focus({ preventScroll: true }); } catch {}
      kick();
    };
    window.__trialBegin = begin;
    // A returning player's card asks two things, one after the other: what
    // they fear will happen, then how high. The first answer folds to a line
    // (tap it to change it) and the numbers take its place.
    const expect = intro.querySelector(".ti-expect"), ask = intro.querySelector(".ti-ask");
    intro.addEventListener("click", (e) => {
      const chip = e.target && e.target.closest && e.target.closest(".expect-chip");
      const back = e.target && e.target.closest && e.target.closest(".ti-picked");
      if (!expect || (!chip && !back)) return;
      const line = expect.querySelector(".ti-picked");
      if (chip) line.firstElementChild.textContent = chip.dataset.fear === "none" ? chip.textContent : tf("camp.sayLine", "“{line}”", { line: chip.textContent });
      line.hidden = !!back;
      ask.classList.toggle("answered", !!chip);
      const to = chip ? intro.querySelector(".suds-chips .sc") : expect.querySelector(".expect-chip.on, .expect-chip");
      try { if (to && e.detail === 0) to.focus({ preventScroll: true }); } catch {}   // the keyboard follows along
    });
    intro.addEventListener("click", (e) => {
      const sc = e.target && e.target.closest && e.target.closest('.suds-chips[data-for="predictedSuds"] .sc');
      // A beat for the number to light before the card goes.
      if (sc) setTimeout(() => begin(parseInt(sc.dataset.v, 10)), 180);
    });
    // Keyboard: the first number chip gets focus, so Tab/arrows/Enter work.
    setTimeout(() => {
      if (!intro.isConnected) return;
      const first = intro.querySelector('.suds-chips .sc');
      try { (intro.querySelector(".ti-title") || first).focus({ preventScroll: true }); } catch {}
    }, 60);
  }

  // ---- Hold timer ----
  // The rung COMPLETES when the user has spent `minHold` seconds actually
  // FACING the fear — not just sitting in the scene. We weight time by the
  // PhobiaFear value, which scenes drive from proximity / gaze:
  //   fear > 30  → 1.0× time credit (genuinely facing it)
  //   fear > 10  → 0.4× credit  (in scene, not yet engaged)
  //   fear ≤ 10  → 0×           (back at safety, not earning credit)
  // Look-only scenes (driving, flying, speaking, needles, enclosed, storms,
  // dark) don't have an approach mechanic — the user just sits and lets the
  // scene happen. For these we detect "fear never climbed > 25 in the first
  // 5 s" → switch to wall-clock crediting so the rung still completes.
  const t0 = Date.now();
  let facingTimeMs = 0;
  let lastTickAt = Date.now();
  let isLookOnlyScene = false;
  let peakFearSoFar = 0;
  // Celebration is decoupled from the button flip: the button unlocks the
  // moment the hold completes (agency is immediate), but the fanfare waits
  // for a scene-provided "safe beat" gate — congratulating the user mid-snap
  // undercut both the praise and the fear.
  let celebrationDue = 0;
  let celebrationFired = false;
  // Once the hold is met it stays met — a scene's "settled" test can flip
  // back when the alarm spikes again after completion, and the exit must
  // never re-lock.
  let holdMet = false;
  let outMs = 0, pausedSaidAt = -1e9;   // out of the exposure for how long; last time we said so
  // From the first moment, so leaving before the first tick still rates
  // this trial (as an early step-out) rather than "no trial to rate".
  // (Under the opening card there is no trial yet: leaving from the card
  // rates nothing. armTrialIntro writes it when the player steps in.)
  if (!intro) {
    lastRungOutcome = { heldSec: 0, minHold, finished: false, phobia: phobiaKey, level: levelIdx, place };
    saveTrialSnap();
  } else {
    // …and in the reload snapshot: one left by a trial reloaded mid-way
    // brought its outcome back on the next load, rateable as a phantom.
    lastRungOutcome = null;
    saveTrialSnap();
  }
  window.__rungHoldComplete = false;
  window.__holdProgress = 0;   // 0..1, read by the scene's lantern
  const timer = document.getElementById("timer");
  const continueBtn = document.getElementById("continueBtn");
  const holdBar = document.getElementById("holdBarFill");
  const holdLabel = document.getElementById("holdLabel");
  continueBtn && (continueBtn.title = t("hold.stopTip", "You can stop at any time. Stopping early is logged as an early exit — never a failure."));
  // Approach scenes require physically closing the distance to the feared
  // thing. For these, standing at safety must earn ZERO credit and the
  // look-only wall-clock fallback never applies — otherwise a frightened user
  // "completes" the rung by waiting in the far corner, rehearsing the very
  // avoidance that exposure therapy exists to break.
  const isApproachScene = ["heights", "water", "dogs", "spiders", "snakes"].includes(phobiaKey);

  // Visual state: hold-bar dims when user isn't in fear zone, brightens
  // when they are. Communicates "you're earning credit right now".
  const interval = setInterval(() => {
    if (!timer || !timer.isConnected) {
      clearInterval(interval); stopAllAudio(); unblockKeys();
      return;
    }
    // Before the player steps in there is no trial to time or credit (the
    // scene's first frame is still noticed, or the start would wait on it).
    if (!started) { if (!sceneShown && sceneOnScreen()) markSceneShown(); lastTickAt = Date.now(); return; }
    const wallElapsed = Math.floor((Date.now() - (begunAt || t0)) / 1000);
    timer.textContent = fnum(String(Math.floor(wallElapsed / 60)).padStart(2, "0") + ":" + String(wallElapsed % 60).padStart(2, "0"));

    // Compute credit based on current fear value
    const now = Date.now();
    const dtMs = Math.max(0, Math.min(500, now - lastTickAt));
    lastTickAt = now;
    // Contract 3: time counts only while the player can see the scene. A
    // hidden tab stops drawing but this interval keeps running, so a hold
    // credited from the last frame's state completed trials nobody watched
    // (45 s in another tab → "held — well done"). Before the first frame —
    // or while the GPU context is lost — there is nothing to be in yet.
    // Skipped ticks still move lastTickAt, so coming back adds no catch-up.
    if (!sceneShown && sceneOnScreen()) markSceneShown();
    if (document.hidden || !sceneShown || !sceneOnScreen()) return;
    const fear = (window.PhobiaFear && window.PhobiaFear.get) ? window.PhobiaFear.get() : 0;
    peakFearSoFar = Math.max(peakFearSoFar, fear);
    // After 5 seconds, if fear never climbed > 25, this is a look-only scene
    // (driving, flying, speaking, needles, enclosed, storms, dark). Switch
    // to wall-clock crediting so the user can still complete the rung by
    // simply staying present. (Five seconds of the scene, not of the
    // loading card in front of it.)
    if (!isApproachScene && !isLookOnlyScene && now - sceneShownAt > 5000 && peakFearSoFar < 25) {
      isLookOnlyScene = true;
    }
    // Credit thresholds come from the fear model — scenes with gentler fear
    // ceilings (a calm dog rung) lower them via setCreditThresholds so
    // "full credit" is genuinely reachable. Defaults: 30/10.
    const th = (window.PhobiaFear && window.PhobiaFear.getCreditThresholds)
      ? window.PhobiaFear.getCreditThresholds() : { full: 30, partial: 10 };
    let creditFactor;
    if (isLookOnlyScene) {
      creditFactor = 1.0;
    } else if (fear > th.full) {
      creditFactor = 1.0;          // facing the fear → full credit
    } else if (fear > th.partial) {
      creditFactor = 0.5;          // approaching → partial credit
    } else {
      // At safety. Approach scenes earn NOTHING — you must engage to progress.
      // Other graded scenes keep a small floor so no one is hard-stuck.
      creditFactor = isApproachScene ? 0 : 0.25;
    }
    // Ungrounded scenes (no PhobiaFear set up at all) also fall back to wall-clock.
    const sceneKey = window.PhobiaFear && window.PhobiaFear.getScene && window.PhobiaFear.getScene();
    const hasFearInputs = !!sceneKey;
    if (!hasFearInputs) creditFactor = 1.0;
    // Scene-owned hold policy (every open realm). A policy scene says what
    // being IN the exposure means (engaged: close enough, really there) and
    // what finishing means (ready: long enough, and the player has said how
    // it is; see holdPolicy in coach.js), and
    // may supply its own label and progress. Everything else — the honest
    // outcome, the celebration gate, the always-live exit — is unchanged.
    const pol = window.__holdPolicy || null;
    let polEngaged = null;
    if (pol && typeof pol.engaged === "function") {
      try { polEngaged = !!pol.engaged(); } catch { polEngaged = false; }
      creditFactor = polEngaged ? 1 : 0;
    }
    // Grounding (Esc / Ground me) is a pause, not progress: it drains the fear
    // value on purpose, and the hold must not bank time — or let a policy
    // read that drained value as "settled" — while the player is looking
    // after themselves. The label says so (below).
    const grounding = !!(window.PhobiaFear && window.PhobiaFear.isGrounding && window.PhobiaFear.isGrounding());
    if (grounding) creditFactor = 0;
    facingTimeMs += dtMs * creditFactor;
    const facingSec = Math.floor(facingTimeMs / 1000);
    let polReady = true;
    if (pol && typeof pol.ready === "function") { try { polReady = !!pol.ready(facingSec, minHold); } catch { polReady = true; } }
    if (!holdMet && !grounding && facingSec >= minHold && polReady) holdMet = true;
    // Honest outcome, written every tick: leaving at ANY moment (the
    // continue button is always live) captures held time + finished state.
    const _o = lastRungOutcome;
    lastRungOutcome = { heldSec: facingSec, minHold, finished: holdMet, phobia: phobiaKey, level: levelIdx, place };
    if (!_o || _o.heldSec !== facingSec || _o.finished !== holdMet) saveTrialSnap();

    if (continueBtn && holdBar && holdLabel) {
      let pct = Math.min(100, (facingTimeMs / 1000 / minHold) * 100);
      if (pol && typeof pol.progress === "function") {
        try { const pr = pol.progress(facingTimeMs / 1000, minHold); if (pr != null && isFinite(pr)) pct = Math.max(0, Math.min(100, pr * 100)); } catch {}
      }
      if (holdMet) pct = 100;
      window.__holdProgress = pct / 100;
      holdBar.style.width = pct + "%";
      // Mark the hold-bar "active" when credit is being earned, "idle" otherwise
      const inZone = creditFactor > 0.5;
      holdBar.parentElement.classList.toggle("in-zone", inZone);
      holdBar.parentElement.classList.toggle("idle", !inZone && hasFearInputs);
      let polLabel = null;
      if (pol && typeof pol.label === "function") {
        try { const L = pol.label(facingSec, minHold, polEngaged, polReady); if (L) polLabel = L.label || null; } catch {}
      }
      TrialHud.progress(pct / 100, started && !holdMet && facingTimeMs > 400 && !inZone);
      // The hold has stopped counting and the player may not know why: say
      // so once, in the message line, after they've been out for a moment.
      if (pol && facingTimeMs > 400 && !holdMet && !grounding && !polEngaged) {
        outMs += dtMs;
        if (outMs > 2600 && now - pausedSaidAt > 30000 && polLabel && window.PhobiaFX && window.PhobiaFX.contextPrompt && !TrialHud.busy) {
          if (window.PhobiaFX.contextPrompt(polLabel, 3600, { ttl: 1500, reply: true })) pausedSaidAt = now;
        }
      } else outMs = 0;

      if (!holdMet) {
        if (grounding) {
          holdLabel.textContent = tf("hold.groundPause", "{a} / {b}s · paused while you rest", { a: Math.min(facingSec, minHold), b: minHold });
        } else if (polLabel) {
          holdLabel.textContent = polLabel;
        } else if (isLookOnlyScene || !hasFearInputs) {
          holdLabel.textContent = tf("hold.stay", "{a} / {b}s · stay with it", { a: facingSec, b: minHold });
        } else if (inZone) {
          holdLabel.textContent = tf("hold.full", "{a} / {b}s · holding · full credit", { a: facingSec, b: minHold });
        } else if (fear > 5 && creditFactor > 0) {
          holdLabel.textContent = tf("hold.closerFull", "{a} / {b}s · walk closer for full credit", { a: facingSec, b: minHold });
        } else if (isApproachScene) {
          holdLabel.textContent = tf("hold.closerBegin", "{a} / {b}s · walk closer to begin", { a: facingSec, b: minHold });
        } else {
          holdLabel.textContent = tf("hold.takeTime", "{a} / {b}s · take your time", { a: facingSec, b: minHold });
        }
      } else if (continueBtn.classList.contains("holding")) {
        // The BUTTON flips immediately — the user's exit is never gated.
        // Same place, new word: Step out has become Continue.
        TrialHud.ready(window.__demoMode ? t("demo.stepOut2", "I've had a taste") : t("hold.ready", "Continue"));
        holdLabel.textContent = tf("hold.held", "held {n}s — well done", { n: facingSec });
        window.__rungHoldComplete = true;   // scenes read this for a diegetic beat
        // The held-it moment, made physical: a tiny double pulse in the palm.
        try { if (window.PhobiaFX && window.PhobiaFX.haptic) window.PhobiaFX.haptic([16, 90, 16]); } catch {}
        celebrationDue = Date.now();
      }
      // ---- Completion celebration (deferred) ----
      // Fires when the scene says it's a safe beat (gate function), or after
      // 6 s regardless — praise mid-lunge would undercut both the praise and
      // the fear.
      if (celebrationDue && !celebrationFired) {
        const gate = window.__holdCelebrationGate;
        let gateOpen = true;
        try { gateOpen = !gate || !!gate(); } catch {}
        if (gateOpen || Date.now() - celebrationDue > 6000) {
          celebrationFired = true;
          // Warm full-screen bloom + reward haptic land WITH the voice line, so
          // the resolution has the same physical weight the fear did.
          if (window.PhobiaFX && window.PhobiaFX.celebrate) window.PhobiaFX.celebrate();
          // Not in a policy scene: its coach says it in its own words
          // and the star lands — the same praise as a caption was a third
          // message on the same second.
          if (window.PhobiaVoice && !window.__holdPolicy) {
            try {
              // Spoken, in the warm register — the emotional payoff beat.
              window.PhobiaVoice.speak(t("vo.didIt", "You did it. You stayed with it. That is real progress."), { audible: true, praise: true });
            } catch {}
          }
          // The avatar's face relaxes with the praise (brows past neutral,
          // soft lower-lid raise) — Body listens for this event.
          try { window.dispatchEvent(new CustomEvent("mira-relief")); } catch {}
          // Not in a policy scene: its coach raises the held card.
          if (window.PhobiaFX && window.PhobiaFX.achievement && !window.__holdPolicy) {
            window.PhobiaFX.achievement(
              `${phobiaKey}.rungHeld.${levelIdx}`,
              "✨",
              t("hold.toastH", "Rung held"),
              tf("hold.toastP", "You faced rung {n} for {s}s. Real exposure.", { n: levelIdx + 1, s: Math.floor(facingTimeMs / 1000) })
            );
          }
          // A policy scene's coach has just said what happened, in its own
          // words — a third line on top of the caption and the
          // toast only buried it.
          if (!window.__holdPolicy && window.PhobiaFX && window.PhobiaFX.contextPrompt) {
            window.PhobiaFX.contextPrompt(
              t("vo.didIt2", "You did it. You stayed with the fear and it didn't break you."),
              5000
            );
          }
          if (holdBar && holdBar.parentElement) {
            holdBar.parentElement.classList.add("complete");
            setTimeout(() => {
              if (holdBar.parentElement) holdBar.parentElement.classList.remove("complete");
            }, 2000);
          }
        }
      }
    }
  }, 250);

  function stopAllAudio() {
    stageAudio.forEach(a => { try { a.stop && a.stop(); } catch {} });
    stageAudio = [];
    window.PhobiaAudio?.stopFoley?.();
    voiceTimers.forEach(id => clearTimeout(id));
    voiceTimers = [];
    if (window.PhobiaVoice) window.PhobiaVoice.stop();
    window.removeEventListener("voice-line", onVoiceLine);
    // A trial left before its scene ever drew: nothing may start later, and
    // the listener must not keep this scope alive.
    window.removeEventListener("scene-ready", onSceneReady);
    sceneWaiters = [];
    if (captionsTimer) clearTimeout(captionsTimer);
    // Tear down the inactivity watcher
    if (inactivityInterval) { clearInterval(inactivityInterval); inactivityInterval = null; }
    INACTIVITY_EVENTS.forEach(ev => window.removeEventListener(ev, onAnyActivity));
    if (window.__stopTrialAudio === stopAllAudio) window.__stopTrialAudio = null;
    if (stage && stage._orientSnap) { window.removeEventListener("orientationchange", stage._orientSnap); stage._orientSnap = null; }
  }
  // Also stop audio when the page goes away. One listener for the page's
  // life, calling whichever trial is current — this used to add a new one
  // (a new closure) every time a trial opened.
  window.__stopTrialAudio = stopAllAudio;
  if (!window.__trialUnloadWired) {
    window.__trialUnloadWired = true;
    // A closure made here would hold this first trial's whole scope (stage,
    // scene, renderer) for the rest of the session; the handler lives outside.
    window.addEventListener("beforeunload", stopCurrentTrialAudio);
  }

  // SUDS slider live update. The readout starts blank ("—") and Save stays
  // disabled until the user actually moves the slider, so the rating is a
  // self-generated reading, not a confirmed low default that skews the whole
  // learning loop (predicted-vs-actual gap, habituation, insights).
  // Both sliders must be moved before the rating can be saved: the peak is
  // what the prediction is scored against, so an untouched default there
  // would quietly fabricate the expectancy-violation result.
  const suds = document.getElementById("suds");
  const sudsPeak = document.getElementById("sudsPeak");
  if (suds) {
    const submit = document.getElementById("rateSubmit");
    const touched = { now: false, peak: false };
    const refresh = () => {
      if (submit) submit.disabled = !(touched.now && touched.peak);
    };
    const wire = (el, outId, hintId, key) => {
      if (!el) { touched[key] = true; return; }
      const out = document.getElementById(outId);
      const hint = document.getElementById(hintId);
      const onFirst = () => {
        if (out) out.textContent = el.value;
        touched[key] = true;
        if (hint) hint.style.display = "none";
        refresh();
      };
      el.addEventListener("input", onFirst);
      el.addEventListener("change", onFirst);
    };
    wire(sudsPeak, "sudsPeakValue", "sudsPeakHint", "peak");
    wire(suds, "sudsValue", "sudsHint", "now");
    refresh();
  }
}

// ---------- Per-scene audio mixes ----------
// What a realm sounds like lives in ONE place: PhobiaAudio.startEnvironment
// (src/app/audio.js, envBeds). This passes it what only the app knows — the
// rung's data and the hour/weather this visit was given — and owns the handles.
function startSceneAudio(phobiaKey, levelIdx) {
  const A = window.PhobiaAudio; if (!A || !A.startEnvironment) return [];
  const lv = (PHOBIAS[phobiaKey] && PHOBIAS[phobiaKey].levels && PHOBIAS[phobiaKey].levels[levelIdx]) || {};
  let ctx = null;
  try { ctx = window.Scene3D && window.Scene3D.currentContext && window.Scene3D.currentContext(phobiaKey, levelIdx); } catch {}
  try {
    return A.startEnvironment(phobiaKey, levelIdx, { lv, hour: ctx && ctx.hour, weather: ctx && ctx.weather, place: everydayPlace(phobiaKey) }) || [];
  } catch (e) { console.warn("scene audio:", e); return []; }
}

// SUDS slider live update (also used on rate + predict views)
document.addEventListener("input", (e) => {
  if (!e.target) return;
  if (e.target.classList && e.target.classList.contains("suds-range")) syncSudsChips(e.target);
  if (e.target.id === "suds" || e.target.id === "sudsPeak") {
    // First move records the reading: reveal it, hide its hint. Save waits
    // for BOTH readings — the peak is what the prediction is scored against,
    // and the old handler only watched "right now", so an untouched peak
    // slider silently submitted its default 5 (the rate view never ran the
    // two-slider wiring that lives in mountExposure).
    const isPeak = e.target.id === "sudsPeak";
    const out = document.getElementById(isPeak ? "sudsPeakValue" : "sudsValue");
    if (out) out.textContent = e.target.value;
    const hint = document.getElementById(isPeak ? "sudsPeakHint" : "sudsHint");
    if (hint) hint.style.display = "none";
    // Once the peak is in (never before — it would anchor the rating), set
    // it beside the guess made at the gate.
    const echo = isPeak && document.getElementById("predEcho");
    if (echo) {
      echo.textContent = tf("rate.guessed", "You guessed {p}.", { p: +echo.dataset.p });
      echo.hidden = false;
    }
    // The second question steps in once the first is answered (views-trial
    // viewRate), and scrolls into reach on a short screen.
    const step2 = isPeak && document.getElementById("dbStep2");
    if (step2) {
      const was = document.querySelector(".db-was"), step1 = document.getElementById("dbStep1");
      step2.hidden = false;
      if (was && step1) {
        was.innerHTML = `<span>${t("rate.worst", "At its worst")}</span><b>${fnum(+e.target.value)}</b>`;
        was.setAttribute("aria-label", `${t("rate.worst", "At its worst")} ${fnum(+e.target.value)}. ${t("rate.change", "Change")}`);
        was.hidden = false; step1.hidden = true;
      }
    }
    const submit = document.getElementById("rateSubmit");
    if (submit) {
      submit.dataset[isPeak ? "peakTouched" : "nowTouched"] = "1";
      const needPeak = !!document.getElementById("sudsPeak");
      submit.disabled = !(submit.dataset.nowTouched && (!needPeak || submit.dataset.peakTouched));
    }
  } else if (e.target.id === "predictedSuds") {
    e.target.dataset.touched = "1";
    const out = document.getElementById("predictedValue");
    if (out) out.textContent = e.target.value;
  }
});

// ---------- Breathing animation ----------
function runBreathing() {
  const c = document.getElementById("breathCircle");
  if (!c) return;
  // In 4, out 6 — the same rhythm as the in-scene breath and the Spark card
  // (this page used to count 4-hold-4-hold, contradicting both).
  const phases = [
    { cls: "inhale", text: t("breath.in", "Inhale…"), ms: 4000 },
    { cls: "exhale", text: t("breath.out", "Exhale…"), ms: 6000 },
  ];
  let i = 0;
  function step() {
    if (!c.isConnected) return;
    c.classList.remove("inhale", "exhale");
    const phase = phases[i % phases.length];
    c.style.transitionDuration = phase.ms + "ms";
    if (phase.cls) c.classList.add(phase.cls);
    c.textContent = phase.text;
    i++;
    setTimeout(step, phase.ms);
  }
  step();
}

// The page-lifetime unload hook for whichever trial is current (see
// mountExposure). Top-level so it captures no trial's scope.
function stopCurrentTrialAudio() {
  try { window.__stopTrialAudio && window.__stopTrialAudio(); } catch {}
}

// ---- Second-finger taps ----
// A browser only turns a touch into a `click` when it is the ONLY finger on
// the screen. In a trial one thumb lives on the joystick, so every button the
// other thumb tapped — a read answer, a verb, Step out, even Ground me — got
// its pointerdown and pointerup and then nothing. For a touch that is not the
// primary pointer, a short tap that starts and ends on the same control is
// delivered as the click it was meant to be.
(function secondFingerTaps() {
  const downs = new Map();   // pointerId → { el, x, y, t }
  const control = (n) => n && n.closest && n.closest("button, [role=button], a[href], [data-action], .cmd-btn, .dc-opt");
  const inTrial = (el) => !!el.closest(".stage-wrap, .exposure-panel");
  document.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch" || e.isPrimary) return;
    const el = control(e.target);
    if (!el || el.disabled || !inTrial(el)) return;
    downs.set(e.pointerId, { el, x: e.clientX, y: e.clientY, t: performance.now() });
  }, true);
  document.addEventListener("pointerup", (e) => {
    const d = downs.get(e.pointerId);
    if (!d) return;
    downs.delete(e.pointerId);
    if (performance.now() - d.t > 700 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 22) return;
    const at = control(document.elementFromPoint(e.clientX, e.clientY));
    if (at !== d.el || !d.el.isConnected || d.el.disabled) return;
    try { d.el.click(); } catch {}
  }, true);
  document.addEventListener("pointercancel", (e) => downs.delete(e.pointerId), true);
})();
