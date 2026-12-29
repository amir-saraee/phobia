// TrialHud: what is on screen inside a trial, and when.
// Classic script: index.html runs src/app/*.js in order, and they share one
// global scope — a top-level name here is visible to every later file.
//
// The rule, the same in every realm and every trial:
//   1. The corners never change: Step out and Calm on one side, your lantern
//      and its three stars on the other. Nothing else is there when you walk in.
//   2. Everything else comes up in one place — the bottom of the screen — one
//      thing at a time, when it is useful, and leaves when it's done.
//   3. Anything you want sooner is one tap away: the hand by your thumb opens
//      everything you can do here, the lantern what this trial asks and the
//      view and sound settings.
//
// What a thing IS shows in how it looks (styles.css, "Inside a trial"):
//   solid gold    do this now (a small star on it: it earns one; the count
//                 beside the star is how far you are). Pale: the same, but not asked for.
//   solid blue    a question about this moment
//   dark glass    always there: corners, the hand
//   bare words    somebody is telling you something; nothing to press
//
// Who decides what: the coach (src/3d/coach.js) knows which star is open and
// whether it can be done yet, and says so with want(); the message lane
// (PhobiaFX.lane, engine.js) keeps lines from talking over each other; this
// file owns the elements and lets only one of them up.

"use strict";

const TrialHud = (() => {
  const svg = (d, extra = "") => `<svg class="hi" viewBox="0 0 24 24" aria-hidden="true"${extra}>${d}</svg>`;
  const ICON = {
    out: svg('<path d="M10 4.5H5.5v15H10M14.5 8.2L18.5 12l-4 3.8M18 12H9.5"/>'),
    do: svg('<path d="M8 12V6.2a1.4 1.4 0 0 1 2.8 0V11 4.7a1.4 1.4 0 0 1 2.8 0V11 6a1.4 1.4 0 0 1 2.8 0v8c0 4-2 6.5-5.2 6.5-2.7 0-4-1.2-5.3-3.5l-1.9-3.4c-.8-1.4 1-2.5 2-1.3z"/>'),
    star: svg('<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.6 9.7l5.8-.8z"/>'),
    calm: svg('<path d="M3 9.5h10.5a2.75 2.75 0 1 0-2.6-3.6M3 14h14.2a2.9 2.9 0 1 1-2.7 3.9M3 18.5h6"/>'),
    lamp: svg('<path d="M9.5 5.5a2.5 2.5 0 0 1 5 0M7.5 8h9M8.5 8l-1 9.5h9l-1-9.5M7 19.5h10"/><path class="hi-flame" d="M12 10.6c1.5 1.5 1.9 2.5 1.9 3.4a1.9 1.9 0 0 1-3.8 0c0-.9.4-1.9 1.9-3.4z"/>'),
    close: svg('<path d="M7 7l10 10M17 7L7 17"/>'),
    view: svg('<circle cx="12" cy="7.5" r="3"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/>'),
    mouse: svg('<rect x="7" y="3.5" width="10" height="17" rx="5"/><path d="M12 7v3.5"/>'),
    sound: svg('<path d="M4 10v4h3.5l4.5 4V6L7.5 10zM15.5 9.2a4 4 0 0 1 0 5.6M18 6.8a7.5 7.5 0 0 1 0 10.4"/>'),
    mute: svg('<path d="M4 10v4h3.5l4.5 4V6L7.5 10zM16 9.5l5 5M21 9.5l-5 5"/>'),
    vr: svg('<path d="M4 8.5h16a1.5 1.5 0 0 1 1.5 1.5v5a2.5 2.5 0 0 1-2.5 2.5h-3.2c-1.3 0-1.8-.8-2.3-1.7-.6-1-2.4-1-3 0-.5.9-1 1.7-2.3 1.7H5A2.5 2.5 0 0 1 2.5 15v-5A1.5 1.5 0 0 1 4 8.5zM6 8.5C7 5.5 17 5.5 18 8.5"/>'),
    care: svg('<path d="M12 3.8l6.8 2.6v5c0 4.2-2.8 7.2-6.8 8.8-4-1.6-6.8-4.6-6.8-8.8v-5z"/><path d="M12 9v6M9 12h6"/>'),
    phone: svg('<rect x="8" y="3.5" width="8" height="17" rx="2"/><path d="M4.5 8.5a7 7 0 0 0 0 7M19.5 8.5a7 7 0 0 1 0 7"/>'),
    // the pages'
    prev: svg('<path d="M14.5 5.5L8 12l6.5 6.5"/>'),
    edit: svg('<path d="M5 19l1-4L16.2 4.8a1.8 1.8 0 0 1 2.6 0l.4.4a1.8 1.8 0 0 1 0 2.6L9 18z"/><path d="M14.3 6.7l3 3"/>'),
    bin: svg('<path d="M5 7h14M9.5 7V4.5h5V7M6.8 7l.9 12.5h8.6L17.2 7M10.3 10.5v5.5M13.7 10.5v5.5"/>'),
    dice: svg('<rect x="4.5" y="4.5" width="15" height="15" rx="3.5"/><path d="M9 9h.01M15 15h.01M12 12h.01M15 9h.01M9 15h.01" stroke-width="2.4"/>'),
    print: svg('<path d="M7.5 9V4.5h9V9M7.5 16H5v-5.5A1.5 1.5 0 0 1 6.5 9h11a1.5 1.5 0 0 1 1.5 1.5V16h-2.5M7.5 13.5h9v6h-9z"/>'),
    save: svg('<path d="M12 4.5v10m0 0l-4-4m4 4l4-4M5 18.5h14"/>'),
    share: svg('<path d="M12 14.5V4.5m0 0L8.5 8M12 4.5L15.5 8M7 11.5H5.5v8h13v-8H17"/>'),
    lock: svg('<rect x="5.5" y="10.5" width="13" height="9" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'),
    check: svg('<path d="M5.5 12.5l4.300 4.300 8.700-9.300"/>'),
  };
  // The actions' own glyphs, one line weight, so a button reads the same in
  // every realm.
  const ACT = {
    paw: '<ellipse cx="7" cy="10" rx="1.7" ry="2.3"/><ellipse cx="17" cy="10" rx="1.7" ry="2.3"/><ellipse cx="10.2" cy="6" rx="1.6" ry="2.3"/><ellipse cx="13.8" cy="6" rx="1.6" ry="2.3"/><path d="M12 11.5c2.4 0 4.6 2.6 4.6 4.8 0 1.6-1.2 2.3-2.4 2.3-.9 0-1.4-.4-2.2-.4s-1.3.4-2.2.4c-1.2 0-2.4-.7-2.4-2.3 0-2.2 2.2-4.8 4.6-4.8z"/>',
    ball: '<circle cx="12" cy="12" r="7.5"/><path d="M6 7.5c3 2 3 7 0 9M18 7.5c-3 2-3 7 0 9"/>',
    bone: '<path d="M8.2 13.8l5.6-5.6a2.1 2.1 0 1 1 3.7-1.7 2.1 2.1 0 1 1-1.7 3.7l-5.6 5.6a2.1 2.1 0 1 1-3.7 1.7 2.1 2.1 0 1 1 1.7-3.7z"/>',
    call: '<path d="M4 10v4h3l5 4V6L7 10zM15.5 9.5a3.6 3.6 0 0 1 0 5M18.2 7a7.2 7.2 0 0 1 0 10"/>',
    edge: '<path d="M4 8h9v12M17 6v8m0 0l-3-3m3 3l3-3"/>',
    down: '<path d="M4 9.5s3-4.5 8-4.5 8 4.5 8 4.5-3 4.5-8 4.5-8-4.5-8-4.5z"/><circle cx="12" cy="9.5" r="1.8"/><path d="M12 16.5V21m0 0l-2-2m2 2l2-2"/>',
    lean: '<path d="M5 20V10M5 12h14M19 20v-8"/><circle cx="14.5" cy="4.5" r="2"/><path d="M12.5 7.5L8.5 12"/>',
    coin: '<circle cx="12" cy="7.5" r="4.5"/><path d="M12 15v6m0 0l-2.2-2.2M12 21l2.2-2.2M12 5.8v3.4"/>',
    up: '<path d="M12 19V5m0 0L6.5 10.5M12 5l5.5 5.5"/>',
    back: '<path d="M12 5v14m0 0l5.5-5.5M12 19l-5.5-5.5"/>',
    look: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
    jar: '<path d="M6 19V9a6 6 0 0 1 12 0v10M4 19h16"/>',
    still: '<circle cx="12" cy="5.5" r="2.2"/><path d="M12 9.5c-2 0-3 1.5-3.3 3.5L6 16.5M12 9.5c2 0 3 1.5 3.3 3.5l2.7 3.5M5 19.5h14c0-2-3-3-7-3s-7 1-7 3z"/>',
    hand: '<path d="M8 12V6.2a1.4 1.4 0 0 1 2.8 0V11 4.7a1.4 1.4 0 0 1 2.8 0V11 6a1.4 1.4 0 0 1 2.8 0v8c0 4-2 6.5-5.2 6.5-2.7 0-4-1.2-5.3-3.5l-1.9-3.4c-.8-1.4 1-2.5 2-1.3z"/>',
    leaf: '<path d="M5 19C4 11 9 5 19 5c0 10-6 15-12 13M5 19c2-4 5-7 9-9"/>',
    torch: '<path d="M8 4h8v4l-2 3v9h-4v-9L8 8zM8 7.5h8M12 13.5v2"/>',
    match: '<path d="M12 21V11"/><path d="M12 3c2.2 2.2 2.8 3.6 2.8 5a2.8 2.8 0 0 1-5.6 0c0-1.4.6-2.8 2.8-5z"/>',
    door: '<path d="M6 20.5V4h12v16.5M4 20.5h16"/><circle cx="14.7" cy="12.5" r=".9"/>',
    bulb: '<path d="M9 17.5h6M10 20.5h4M8.5 14.5a5.5 5.5 0 1 1 7 0c-.5.4-.7 1-.7 1.5H9.2c0-.5-.2-1.1-.7-1.5z"/>',
    lift: '<rect x="5" y="3.5" width="14" height="17" rx="1.5"/><path d="M9.5 11V7.5m0 0L8 9m1.5-1.5L11 9M14.5 13v3.5m0 0L13 15m1.5 1.5L16 15"/>',
    doors: '<path d="M12 4v16M5 4h14v16H5zM9.5 12H7m0 0l1.2-1.2M7 12l1.2 1.2M14.5 12H17m0 0l-1.2-1.2M17 12l-1.2 1.2"/>',
    slide: '<path d="M4 17h10M4 13.5h6"/><circle cx="16" cy="12" r="5.5"/><path d="M16 9.5v5"/>',
    eye: '<path d="M2.8 12S6.2 6.2 12 6.2 21.2 12 21.2 12 17.8 17.8 12 17.8 2.8 12 2.8 12z"/><circle cx="12" cy="12" r="2.7"/>',
    // the menu's
    home: '<path d="M4 11.5L12 5l8 6.5M6.5 10v9h11v-9M10 19v-5h4v5"/>',
    path: '<path d="M7 20c5-1 9-2.5 9-5s-8-2.5-8-5.5S12 5 16.5 4.5"/><circle cx="18.5" cy="4.5" r="1.7"/><circle cx="5" cy="20" r="1.2"/>',
    book: '<path d="M12 6.5C10 5 7.5 4.5 4 4.5v13c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2v-13c-3.5 0-6 .5-8 2zM12 6.5v13"/>',
    chart: '<path d="M4 19.5h16M6.5 16V11M12 16V6M17.5 16V9"/>',
    spark: '<path d="M12 4l1.9 5.6L19.5 12l-5.6 2.4L12 20l-1.9-5.6L4.5 12l5.6-2.4z"/>',
    people: '<circle cx="9" cy="8" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0M15.5 5.5a3 3 0 0 1 0 5.2M17 14.2a5.5 5.5 0 0 1 3.5 4.8"/>',
    globe: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c5 5 5 11 0 16M12 4c-5 5-5 11 0 16"/>',
    gear: '<path d="M4 7.5h9M17 7.5h3M4 16.5h3M11 16.5h9"/><circle cx="15" cy="7.5" r="2"/><circle cx="9" cy="16.5" r="2"/>',
    fist: '<path d="M6 11.5V9a1.5 1.5 0 0 1 3 0M9 9V7.5a1.5 1.5 0 0 1 3 0V9M12 9V7.5a1.5 1.5 0 0 1 3 0V9M15 9.5V9a1.5 1.5 0 0 1 3 0v5c0 3.5-2.3 6-6 6s-6-2.5-6-6v-2.5c0-1.2 1-2 2.2-2H13"/>',
    seat: '<path d="M7.5 4.5v9.5h8.5a2 2 0 0 1 2 2v3.5M7.5 14v5.5M11.5 14v-3.5H16"/>',
    cup: '<path d="M6.5 5h11l-1.4 14.5H7.9zM7.1 11h9.8"/>',
    wave: '<path d="M3 9.5c2.2-2.4 4.3-2.4 6.5 0s4.3 2.4 6.5 0 3.3-2 5-.8M3 15.5c2.2-2.4 4.3-2.4 6.5 0s4.3 2.4 6.5 0 3.3-2 5-.8"/>',
    drop: '<path d="M12 4c4 4.8 5.5 7.3 5.5 9.8a5.5 5.5 0 0 1-11 0C6.5 11.3 8 8.8 12 4z"/>',
  };
  // How long a tool picked from the lantern stays by your hand; how long the
  // star's own button is left alone before a question may take its place (you
  // may be reaching for it); the beat between one tool leaving and the next.
  const PIN_MS = 14000, VERB_FRESH_MS = 6000, SWAP_MS = 220, LIVE_MS = 340, HELD_MS = 14000;
  const reduced = () => document.documentElement.classList.contains("reduce-motion")
    || !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  let S = null;   // the mounted trial

  // ---------------- markup (viewExposure) ----------------
  function html(phobiaKey, levelIdx, bar) {
    const at = `data-phobia="${phobiaKey}" data-level="${levelIdx}"`;
    return `
      <div class="hud" id="hud">
        <div class="hud-corner">
          <button type="button" class="hud-btn hud-exit holding" id="continueBtn" data-action="step-out" ${at}>${ICON.out}<span class="hud-lbl">${t("hold.stepOut2", "Step out")}</span></button>
          <button type="button" class="hud-btn hud-calm" id="calmBtn" data-action="do-breathe" ${at} aria-keyshortcuts="Escape">${ICON.calm}<span class="hud-lbl">${t("hud.calm", "Calm")}</span></button>
        </div>
        <button type="button" class="hud-btn hud-lantern" id="hudMore" aria-expanded="false" aria-controls="hudSheet" aria-keyshortcuts="H" aria-label="${t("hud.more2", "Your lantern: this trial's stars, view and sound")}">
          <span class="hud-lamp"><svg class="hud-ring" viewBox="0 0 48 48" aria-hidden="true"><circle class="hr-off" cx="24" cy="24" r="22"/><circle class="hr-on" cx="24" cy="24" r="22" pathLength="1"/></svg>${ICON.lamp}</span><span class="hud-pips" aria-hidden="true"></span>
        </button>
        <section class="hud-sheet" id="hudSheet" hidden aria-label="${t("hud.sheet", "This trial")}">
          <header class="hs-head"><h3>${t("hud.sheet", "This trial")}</h3><button type="button" class="hs-x" aria-label="${t("hud.close", "Close")}">${ICON.close}</button></header>
          <div class="hs-coach"></div>
          <div class="hs-hold"><div class="hold-bar"><div id="holdBarFill"></div></div><span class="hold-label" id="holdLabel"></span><span class="timer" id="timer">00:00</span></div>
          <div class="hs-exp"></div>
          <div class="hud-set" role="group" aria-label="${t("hud.set", "View and sound")}"></div>
          ${keysHTML()}
        </section>
        <div class="hud-act">${bar}</div>
        ${bar ? `<button type="button" class="hud-btn hud-do" id="hudDo" aria-expanded="false" aria-controls="hudTray" aria-keyshortcuts="G" aria-label="${t("hud.do", "Things you can do")}" hidden>${ICON.do}${isCoarsePointer() ? "" : `<kbd class="cmd-key">G</kbd>`}</button>
        <section class="hud-tray" id="hudTray" hidden aria-label="${t("hud.do", "Things you can do")}">
          <header class="hs-head"><h3>${t("hud.do", "Things you can do")}</h3><button type="button" class="hs-x" aria-label="${t("hud.close", "Close")}">${ICON.close}</button></header>
          <div class="hs-acts"></div>
        </section>` : ""}
        <div class="hud-held" role="status"></div>
      </div>`;
  }

  // How to move and look, for whoever forgot the opening line.
  function keysHTML() {
    const k = (...a) => a.map((x) => `<kbd>${x}</kbd>`).join("");
    const rows = isCoarsePointer()
      ? [[t("keys.walk", "Walk"), t("keys.walk.m", "slide your left thumb, low on the screen")], [t("keys.look", "Look around"), t("keys.look.m", "drag anywhere else")], [t("keys.touch", "Touch something"), t("keys.touch.m", "tap it when it's close")]]
      : [[t("keys.walk", "Walk"), k("W", "A", "S", "D")], [t("keys.look", "Look around"), t("keys.look.d", "drag with the mouse")], [t("keys.now", "Do what's offered"), k("Enter")], [t("hud.do", "Things you can do"), k("G")], [t("hud.sheet", "This trial"), k("H")], [t("hud.calm", "Calm"), k("Esc")]];
    return `<details class="hs-keys"><summary>${t("keys.head", "How to move and look")}</summary><dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl></details>`;
  }

  // ---------------- lifecycle ----------------
  function mount(stage) {
    unmount();
    const wrap = stage && stage.closest(".stage-wrap"), hud = wrap && wrap.querySelector(".hud");
    if (!hud) return null;
    const $ = (q) => hud.querySelector(q);
    S = {
      stage, wrap, hud, lantern: $("#hudMore"), sheetEl: $("#hudSheet"), act: $(".hud-act"), heldEl: $(".hud-held"),
      bar: $(".scene-cmd-bar"), acts: $(".hs-acts"), doBtn: $("#hudDo"), trayEl: $("#hudTray"), exit: $("#continueBtn"), pips: $(".hud-pips"),
      want: { verb: null, read: null, spot: null, pin: null, pinUntil: 0, gold: false },
      up: null, upKind: null, upAt: 0, swapT: 0, liveT: 0, heldT: 0, key: null, press: null,
      sheet: false, tray: false, calm: false, asking: false, held: false, stars: "", p: -1, timer: 0, goal: null, inAt: performance.now(), handSeen: false,
    };
    const s = S;
    s.lantern.addEventListener("click", (e) => { e.stopPropagation(); sheet(!s.sheet); });
    s.sheetEl.querySelector(".hs-x").addEventListener("click", () => sheet(false));
    if (s.doBtn) {
      s.doBtn.addEventListener("click", (e) => { e.stopPropagation(); tray(!s.tray); });
      s.trayEl.querySelector(".hs-x").addEventListener("click", () => tray(false));
    }
    // Picking something to do puts the panel away and leaves that button by
    // your hand. Capture + a beat: the realms' own handlers stop the event,
    // and they must run on the button where it was pressed.
    if (s.acts) {
      s.acts.addEventListener("click", (e) => {
        const b = e.target.closest(".cmd-btn");
        if (!b || b.disabled) return;
        setTimeout(() => { if (S === s) choose(b); }, 0);
      }, true);
      // Something you hold starts under the finger right there: the panel
      // clears out of the way so you can see what you're holding it for.
      s.acts.addEventListener("pointerdown", (e) => { const b = e.target.closest(".cmd-btn[data-press]"); s.trayEl.classList.toggle("thru", !!b); if (b) b.classList.add("held"); }, true);
    }
    s.act.addEventListener("pointerdown", (e) => {
      if (s.upKind === "pin") s.want.pinUntil = performance.now() + PIN_MS;
      s.press = e.target.closest(".cmd-btn");
      if (s.press && s.press.dataset.press) s.press.classList.add("held");
    }, true);
    // A button under your finger stays there until you let go: a question
    // arriving mid-hold used to take "Look closer" away and end the look.
    s.letGo = () => { s.press = null; if (s.trayEl) s.trayEl.classList.remove("thru"); if (s.bar) s.bar.querySelectorAll(".held").forEach((b) => b.classList.remove("held")); };
    for (const ev of ["pointerup", "pointercancel", "blur"]) window.addEventListener(ev, s.letGo);
    // Back to the room: a press on the scene closes the panel.
    s.onScene = (e) => { if ((s.sheet || s.tray) && e.target && e.target.tagName === "CANVAS") { sheet(false); tray(false); } };
    stage.addEventListener("pointerdown", s.onScene, true);
    s.onKey = onKey; s.onKeyUp = onKeyUp;
    window.addEventListener("keydown", s.onKey);
    window.addEventListener("keyup", s.onKeyUp);
    window.addEventListener("blur", s.onKeyUp);
    // The view's own reference to the exit is one element for the whole trial.
    s.timer = setInterval(() => { if (!stage.isConnected) { if (S === s) unmount(); else clearInterval(s.timer); return; } pick(); hand(); }, 250);
    addSetting(soundButton());
    if (!window.__demoMode) addSetting(careRow());
    return api;
  }
  function unmount() {
    const s = S; if (!s) return;
    S = null;
    clearInterval(s.timer); clearTimeout(s.swapT); clearTimeout(s.liveT); clearTimeout(s.heldT);
    window.removeEventListener("keydown", s.onKey);
    window.removeEventListener("keyup", s.onKeyUp);
    window.removeEventListener("blur", s.onKeyUp);
    for (const ev of ["pointerup", "pointercancel", "blur"]) window.removeEventListener(ev, s.letGo);
  }
  const flag = (name, on) => { if (S) S.wrap.classList.toggle(name, !!on); };
  const btn = (cmd) => (cmd && S && S.bar ? S.bar.querySelector(`.cmd-btn[data-cmd="${cmd}"]`) : null);

  // ---------------- the one tool ----------------
  // want("verb", "treat", { gold })  the open star's button, once it can be used
  // want("read", button)             a question about this moment is waiting
  // want("spot", "door")             what the place you're standing in offers
  function want(kind, v, opts) {
    if (!S) return;
    const gold = kind === "verb" ? !!(opts && opts.gold) : S.want.gold;
    if (S.want[kind] === (v || null) && S.want.gold === gold && (kind !== "spot" || !!S.want.first === !!(v && opts && opts.first))) return;
    S.want.gold = gold;
    S.want[kind] = v || null;
    // (What you are standing at and facing, over the star's button.)
    if (kind === "spot") S.want.first = !!(v && opts && opts.first);
    pick();
  }
  function pick() {
    const s = S; if (!s) return;
    const w = s.want, now = performance.now();
    if (w.pin && now > w.pinUntil) w.pin = null;
    let el = null, kind = null;
    if (!(s.asking || s.calm || s.sheet || s.tray || s.held)) {
      if (s.press && s.press === s.up) return;
      if (w.first && btn(w.spot)) { el = btn(w.spot); kind = "spot"; }
      else if (w.read && !(s.upKind === "verb" && now - s.upAt < VERB_FRESH_MS)) { el = w.read; kind = "read"; }
      else if (w.pin && btn(w.pin)) { el = btn(w.pin); kind = w.pin === w.verb ? "verb" : "pin"; }
      else if (btn(w.verb)) { el = btn(w.verb); kind = "verb"; }
      else if (btn(w.spot)) { el = btn(w.spot); kind = "spot"; }
    }
    if (el && el.disabled) el = null;
    if (el) { el.classList.toggle("gold", kind === "verb" && w.gold); el.dataset.kind = kind; }
    if (el === s.up) { if (el) s.upKind = kind; paintGoal(); return; }
    // One leaves, a beat passes, the next comes: a button never appears under
    // a finger already on its way down to the last one.
    const old = s.up;
    s.up = el; s.upKind = kind; s.upAt = now;
    clearTimeout(s.swapT); clearTimeout(s.liveT);
    if (old) { old.classList.remove("live"); old.classList.add("out"); }
    flag("hud-tool", !!el);
    s.swapT = setTimeout(() => {
      s.act.querySelectorAll(".up, .out").forEach((b) => b.classList.remove("up", "live", "out"));
      if (S !== s || !el || s.up !== el) return;
      el.classList.add("up"); paintGoal(); hand();
      s.liveT = setTimeout(() => { if (s.up === el) el.classList.add("live"); }, LIVE_MS);
    }, old && !reduced() ? SWAP_MS : 0);
  }
  // How far along the star is, on the button that earns it: "★ 3/8" on its
  // badge and a ring that closes round its icon.
  function goal(cmd, n, need) {
    const s = S; if (!s) return;
    s.goal = cmd && need > 1 ? { cmd, n, need } : null;
    paintGoal();
  }
  function paintGoal() {
    const s = S; if (!s || !s.bar) return;
    const g = s.goal;
    for (const b of s.bar.querySelectorAll(".cmd-btn")) {
      const on = !!(g && b.dataset.cmd === g.cmd && g.n < g.need), txt = on ? `${fnum(g.n)}/${fnum(g.need)}` : "";
      if ((b.dataset.n || "") === txt) continue;
      if (on) { b.dataset.n = txt; b.style.setProperty("--k", g.n / g.need); } else { delete b.dataset.n; b.style.removeProperty("--k"); }
    }
  }
  // The hand: once the opening line has gone (or a button has already come
  // up), everything else you can do here is one tap away, by your thumb.
  function hand() {
    const s = S; if (!s || !s.doBtn) return;
    const hint = s.stage.querySelector(".controls-hint");
    // (The first moments are the room's, on a trial you know as well.)
    if (s.stage.classList.contains("pre-start")) s.inAt = performance.now();
    // (…but whoever stands still, reading that line, gets the hand too.)
    const been = performance.now() - s.inAt;
    const opening = been < 3000 || (been < 8000 && !!(hint && hint.style.opacity !== "0" && hint.textContent.trim()));
    if (!opening || s.up) s.handSeen = true;
    const others = [...s.bar.querySelectorAll(".cmd-btn")].some((b) => !b.disabled && b !== s.up);
    const show = !!s.handSeen && !(s.asking || s.calm || s.sheet || s.held) && (others || s.tray);
    if (s.doBtn.hidden === show) { s.doBtn.hidden = !show; flag("hud-can", show); }
  }
  function tray(on) {
    const s = S; if (!s || !s.trayEl || s.tray === !!on || (on && (s.calm || s.asking))) return;
    if (on) { sheet(false); if (s.held) closeHeld(); }
    const inside = s.trayEl.contains(document.activeElement);
    s.tray = !!on;
    s.trayEl.hidden = !on;
    s.trayEl.classList.remove("thru");
    s.doBtn.setAttribute("aria-expanded", on ? "true" : "false");
    clearUp(s);
    // The same buttons, in the panel while it's open and back in their place after.
    (on ? s.acts : s.act).appendChild(s.bar);
    flag("hud-open", on); flag("hud-trayed", on);
    if (on && s.keyOpen) { const f = s.trayEl.querySelector(".cmd-btn:not(:disabled)"); if (f) f.focus({ preventScroll: true }); }
    else if (!on && inside) { try { s.stage.closest(".stage-wrap").querySelector("#hudDo").focus({ preventScroll: true }); } catch {} }
    s.keyOpen = false;
    pick(); hand();
  }
  // Picked from the panel: it goes away and leaves that button by your hand.
  function choose(b) {
    const s = S; if (!s) return;
    s.want.pin = b.dataset.cmd; s.want.pinUntil = performance.now() + PIN_MS;
    tray(false);
  }
  function clearUp(s) {
    clearTimeout(s.swapT); clearTimeout(s.liveT);
    s.act.querySelectorAll(".up, .out").forEach((b) => b.classList.remove("up", "live", "out"));
    s.up = s.upKind = null;
  }
  // The star landed: its button shows a tick as it goes.
  function tick(cmd) {
    const b = btn(cmd); if (!b) return;
    b.classList.add("ticked");
    setTimeout(() => b.classList.remove("ticked"), 1200);
  }

  // ---------------- the lantern ----------------
  function progress(k, paused) {
    const s = S; if (!s) return;
    const v = Math.round(Math.max(0, Math.min(1, k || 0)) * 100) / 100;
    if (v !== s.p) { s.p = v; s.lantern.style.setProperty("--p", v); }
    s.lantern.classList.toggle("paused", !!paused);
    s.lantern.classList.toggle("lit", v >= 1);
  }
  // Beside the lantern and on the held card stars fill from the start of the row,
  // as on the results page. (Which is which is in the lantern: earned in any order,
  // "the third is lit, the first is not" only looked broken.)
  const inRow = (done) => { const n = done.filter(Boolean).length; return done.map((_, i) => i < n); };
  function stars(done, gold) {
    const s = S; if (!s) return;
    done = inRow(done);
    const sig = done.map((d) => (d ? 1 : 0)).join("") + (gold ? "g" : "");
    if (sig === s.stars) return;
    s.stars = sig;
    s.pips.innerHTML = done.map((d) => `<i class="${d ? "on" : ""}">${ICON.star}</i>`).join("");
    s.pips.classList.toggle("gold", !!gold);
  }
  function ping() {
    const s = S; if (!s) return;
    s.lantern.classList.remove("ping"); void s.lantern.offsetWidth; s.lantern.classList.add("ping");
  }
  function sheet(on) {
    const s = S; if (!s || s.sheet === !!on || (on && s.calm)) return;
    if (on) { tray(false); if (s.held) closeHeld(); }
    const inside = s.sheetEl.contains(document.activeElement);
    s.sheet = !!on;
    s.sheetEl.hidden = !on;
    s.lantern.setAttribute("aria-expanded", on ? "true" : "false");
    flag("hud-open", on);
    clearUp(s);
    if (on) {
      s.wantTip = false;
      try { localStorage.setItem("fobia.hudTip", "1"); } catch {}
      if (s.keyOpen) { const f = s.sheetEl.querySelector(".hs-x"); if (f) f.focus({ preventScroll: true }); }
      window.dispatchEvent(new CustomEvent("hud-sheet"));
    } else if (inside) { try { s.lantern.focus({ preventScroll: true }); } catch {} }
    s.keyOpen = false;
    pick(); hand();
  }

  // Settings live in the panel, one to a row: icon, name, and a switch
  // (anything with aria-pressed) or the two views side by side. `el` is a
  // button the owner already wired (the engine's view and motion switches).
  function addSetting(el) {
    const row = S && S.hud.querySelector(".hud-set");
    if (!row || !el) return false;
    el.classList.add("hs-set");
    row.appendChild(el);
    return true;
  }
  // settingHTML("sound", "Sound") · settingHTML("view", "View", ["Your own eyes", "See yourself"], 0)
  const settingHTML = (icon, label, opts, at) => `${ICON[icon] || ""}<span class="hs-l">${label}</span>${opts ? `<span class="hs-seg">${opts.map((o, i) => `<i class="${i === at ? "on" : ""}">${o}</i>`).join("")}</span>` : `<span class="hs-sw" aria-hidden="true"></span>`}`;
  function soundButton() {
    const b = document.createElement("button");
    b.type = "button"; b.id = "quickAudio";
    const paint = () => {
      const off = !!(window.PhobiaAudio && window.PhobiaAudio.isMuted());
      b.innerHTML = settingHTML(off ? "mute" : "sound", t("hud.sound", "Sound"));
      b.setAttribute("aria-pressed", off ? "false" : "true");
    };
    b.addEventListener("click", () => {
      if (!window.PhobiaAudio) return;
      window.PhobiaAudio.unlock();
      window.PhobiaAudio.setMuted(!window.PhobiaAudio.isMuted());
      paint();
    });
    paint();
    return b;
  }

  // ---------------- calm ----------------
  // One control for "this is too much": the room softens and the trial waits
  // (PhobiaFX.calm, engine.js), a breath starts at once, and naming what's
  // around you (5-4-3-2-1) is one tap further. Step out stays where it was.
  function calm() {
    const s = S; if (!s || s.calm || s.stage.classList.contains("pre-start")) return;
    sheet(false); tray(false); closeHeld();
    s.calm = true; flag("hud-resting", true); pick();
    try { window.PhobiaFX && window.PhobiaFX.calm && window.PhobiaFX.calm(true); } catch {}
    openStageBreath(s.stage, {
      senses: true,
      closeLabel: t("hud.ok", "I'm okay — carry on"),
      onClose: () => {
        try { window.PhobiaFX && window.PhobiaFX.calm && window.PhobiaFX.calm(false); } catch {}
        s.calm = false;
        if (S === s) { flag("hud-resting", false); pick(); }
      },
    });
  }
  const endCalm = () => { const b = S && S.stage.querySelector(".stage-breath .sb-close"); if (b) b.click(); };

  // ---------------- the question, the held card ----------------
  function asking(on) { if (!S || S.asking === !!on) return; if (on) tray(false); S.asking = !!on; flag("hud-asking", on); pick(); hand(); }
  // The fear scale at the edge of the room takes nothing away: the page only
  // makes room for it (styles.css).
  const scale = (on) => flag("hud-scale", on);
  // held({ stars: [bool…], text, more, onClose }) — the hold is met. The one
  // moment the trial speaks up: what you did, and the way on. Left alone it
  // folds into the corner, where Step out has turned into Continue.
  function held(o) {
    const s = S; if (!s || s.held || s.calm) return false;
    sheet(false); tray(false);
    s.held = true;
    const n = o.stars ? o.stars.filter(Boolean).length : 0;
    s.heldEl.innerHTML = `
      ${o.stars ? `<div class="hh-stars" role="img" aria-label="${escapeHtml(tf("dc.starsAria", "{n} of {m} stars", { n, m: o.stars.length }))}">${inRow(o.stars).map((d) => `<i class="${d ? "on" : ""}">★</i>`).join("")}</div>` : ""}
      <p class="hh-text">${o.text}</p>
      <div class="hh-go"><button type="button" class="hh-next">${t("hold.ready", "Continue")}</button>
      ${o.more ? `<button type="button" class="hh-stay">${ICON.star}<span><small>${o.moreLabel || ""}</small>${o.more}</span></button>` : ""}</div>`;
    s.onHeldClose = o.onClose || null;
    s.heldEl.querySelector(".hh-next").addEventListener("click", () => { if (s.exit) s.exit.click(); });
    const st = s.heldEl.querySelector(".hh-stay");
    if (st) st.addEventListener("click", () => closeHeld(true));
    s.heldEl.classList.add("show");
    flag("hud-holding", true);
    pick(); hand();
    s.heldT = setTimeout(() => closeHeld(), HELD_MS);
    return true;
  }
  function closeHeld(chosen) {
    const s = S; if (!s || !s.held) return;
    clearTimeout(s.heldT);
    s.held = false;
    s.heldEl.classList.remove("show");
    flag("hud-holding", false);
    const fn = s.onHeldClose; s.onHeldClose = null;
    if (fn) { try { fn(!!chosen); } catch {} }
    pick(); hand();
  }
  // Step out → Continue, in the same place.
  function ready(label) {
    const s = S; if (!s) return;
    exitLabel(label);
    s.exit.classList.remove("holding");
    s.exit.classList.add("ready-pulse");
  }
  function exitLabel(label) {
    const l = S && S.exit && S.exit.querySelector(".hud-lbl");
    if (l && l.textContent !== label) l.textContent = label;
  }

  // ---------------- keys ----------------
  // Esc calm · H lantern · G what you can do, then its number · Enter the tool
  // that's up (press and hold works). J and 1–3 belong to the coach's
  // question; each realm's letters still work.
  function onKey(e) {
    const s = S; if (!s || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target && e.target.closest && e.target.closest("input, textarea, select, [contenteditable='true']")) return;
    if (document.querySelector(".story-ov, .goal-modal-overlay, .settings-drawer.open, .menu-drawer.open")) return;
    if (e.key === "Escape" && !e.repeat) {
      e.preventDefault();
      if (s.sheet) sheet(false); else if (s.tray) tray(false); else if (s.calm) endCalm(); else calm();
      return;
    }
    if (e.code === "KeyH" && !e.repeat) { e.preventDefault(); s.keyOpen = !s.sheet; sheet(!s.sheet); return; }
    if (e.code === "KeyG" && !e.repeat && s.doBtn && !s.doBtn.hidden) { e.preventDefault(); s.keyOpen = !s.tray; tray(!s.tray); return; }
    if (s.tray && /^Digit[1-9]$/.test(e.code) && !e.repeat) {
      const b = s.bar.querySelectorAll(".cmd-btn:not([hidden])")[+e.code.slice(5) - 1];
      if (b && !b.disabled) { e.preventDefault(); if (b.dataset.press) choose(b); else b.click(); }
      return;
    }
    if (e.key !== "Enter" || e.repeat || s.key) return;
    if (document.activeElement && document.activeElement.closest && document.activeElement.closest("button, a, summary")) return;
    if (s.held) { e.preventDefault(); s.heldEl.querySelector(".hh-next").click(); return; }
    if (!s.up || !s.up.classList.contains("live")) return;
    e.preventDefault();
    s.key = s.up;
    fire(s.key, "pointerdown");
  }
  function onKeyUp(e) {
    const s = S; if (!s || !s.key || (e.type === "keyup" && e.key !== "Enter")) return;
    const b = s.key; s.key = null;
    fire(b, "pointerup");
    if (e.type === "keyup") b.click();
  }
  function fire(el, type) {
    try { el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 91, button: 0 })); } catch {}
  }

  const api = {
    html, mount, unmount, want, goal, tick, stars, progress, ping, sheet, tray, addSetting, settingHTML, icon: (n) => (ACT[n] ? svg(ACT[n]) : ICON[n] || ""), calm, asking, scale, held, closeHeld, ready, exitLabel,
    get on() { return !!S; },
    get el() { return S && S.hud; },
    // Is one of the tools (or a panel) up right now?
    get busy() { return !!(S && (S.up || S.sheet || S.tray || S.asking || S.held || S.calm)); },
    get open() { return !!(S && (S.sheet || S.tray)); },
    get pressing() { return !!(S && S.press && S.press === S.up); },
    get resting() { return !!(S && S.calm); },
    get asked() { return !!(S && (S.asking || S.held)); },
  };
  return api;
})();
window.TrialHud = TrialHud;
