// The coach every realm runs on: the live alarm wave, read-the-moment questions
// and trial stars (makeDogCoach / makeCreatureCoach). It decides WHAT is worth
// saying or offering now; src/app/hud.js decides how one thing at a time is
// shown. Nothing here is on screen by default: the goals and the wave are in
// the lantern panel, a goal's button comes up when it can be done, a question
// waits behind one small button, and lines share the message lane.

// =============================================================================
// ---------- The dog coach: the alarm wave, the trial card, reading the dog ----
// =============================================================================
// The dog realm used to ask one thing of the player — stand near the dog for
// 6–22 s — while it modelled their fear as a number that only ever CLIMBED
// the longer they stayed. Exposure teaches the opposite, and the game was
// saying the right thing in text ("fear is a wave") while showing the wrong
// thing on screen. The coach owns that loop for the dog scene:
//   • an honest alarm: it rises as you close the distance, then falls on its
//     own while you stay (habituation); a step onto new ground brings a fresh,
//     smaller wave; repeated barks spike less each time; escaping drops it
//     fast but teaches nothing, so it comes straight back when you return;
//   • the wave, drawn live, so the player can watch the lesson happen;
//   • the trial card — what this trial asks, ticked off as it happens;
//   • reading the dog — the scene reports real body language as it plays and
//     the player names it (relaxed / alert / uneasy). Telling "alert" from
//     "attack" is a core part of treating this fear, and it turns time near
//     the dog into attention ON the dog instead of waiting it out;
//   • the evidence — what the dog actually did, for the reality check against
//     the player's own prediction once the trial is over.
// The same coach runs every creature realm; what differs is the KIT (see
// creatureKit in the classic script): the body-language catalogue and read
// classes, the feared outcomes, and the teaching lines that name the animal.
// `dogName` is the name used in sentences ("the spider" for creatures with
// no name); `title` (optional) is what the card's footer shows.
function makeDogCoach(opts) { return makeCreatureCoach(Object.assign({ kit: creatureKit("dogs") }, opts)); }
function makeCreatureCoach(opts) {
  const o = Object.assign({
    stage: null, levelIdx: 0, intensity: "calm", dogName: "the dog", title: null,
    inZoneDist: 3.0, sizeMul: 0.6, tau: 16, hFloor: 0.35, minHold: 12,
    coarse: false, goals: [], fears: null, kit: null,
    dare: null,                        // { id, icon, text, need, verb }: offered once the hold is met
    nearD: 0.8, farSpan: 5.5,          // closeness ramps from full at nearD to none at nearD+farSpan

  }, opts || {});
  const K = o.kit || creatureKit("dogs");
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nameH = esc(o.dogName);
  // The lane (engine.js): one transient line on screen at a time.
  const lane = () => (window.PhobiaFX && window.PhobiaFX.lane) || null;
  // A trial the player has already held: the lessons were read last time —
  // only the moments that matter now (escape, settled) speak.
  const replay = (() => {
    try {
      const m = /#\/(\w+)\/exposure\/(\d+)/.exec(location.hash || "");
      return !!(m && typeof getProgress === "function" && (getProgress(m[1]).highestCompleted ?? -1) >= +m[2]);
    } catch { return false; }
  })();

  // ---------------- alarm model ----------------
  let h = 1;                 // sensitivity: 1 = fresh, falls toward hFloor while you stay
  let maxTonic = 0;          // the closest/most intense ground reached so far
  let tonic = 0, phasic = 0; // standing trigger vs decaying spikes
  const evN = {};            // per-kind event counts (barks habituate)
  let alarm = 0;             // what we hand PhobiaFear (0..100 target)
  let lastPulseT = -99, clock = 0;
  let fell = false;          // the alarm has come down at least once
  let peakSinceFall = 0;
  let baseAtPeak = 0, distAtPeak = 99, fallT = 0;   // closeness + distance at that peak; how long the fall has held
  // engagement + settle
  let engaged = false, everEngaged = false, engagedSec = 0, engagedPeak = 0;
  let settledNow = false;
  const distHist = [];       // [t, dist] for escape detection
  let lastEscapeT = -99;
  let lastAwayT = -99;       // the creature last off on the player's errand (fetch)
  // Grounding (Esc) drains PhobiaFear toward 0 — the panic stop. That number
  // is not a reading of the alarm: the peak, the settle, the fall beat and
  // "nothing to settle" must never come from it, or a player who walked in
  // mid-exercise got the settle star with the alarm never measured. A
  // reading counts again once the value has climbed back to the model's.
  let wasGrounding = false, groundEndT = -99;
  let measuredSec = 0;       // engaged seconds with a trusted reading
  const CALM_SEC = Math.min(6, o.minHold * 0.5);
  // Measured and low (not just never measured): the trial had nothing to settle.
  const calmMeasured = () => engagedPeak < 12 && measuredSec >= CALM_SEC;

  // ---------------- evidence ----------------
  const ev = {
    level: o.levelIdx, dog: o.dogName, barks: 0, ranAtYou: 0, cameClose: 0, minDist: Infinity,
    jumped: 0, bit: 0, stareSec: 0, escapes: 0, reads: 0, readsRight: 0,
    signals: [], peak: 0, end: 0, settledAt: null, engagedSec: 0, newGround: 0,
    wave: [], marks: [], kinds: {}, notes: {},
  };
  let waveAcc = 0;

  // ---------------- DOM ----------------
  const stage = o.stage;
  const HUD = window.TrialHud;
  const hudEl = HUD && HUD.el;
  const root = document.createElement("div");
  root.className = "dog-coach";
  root.innerHTML = `
    <ul class="dc-goals" aria-label="${esc(t("dc.goalsAria", "This trial"))}"></ul>
    <div class="dc-alarm">
      <div class="dc-head"><span class="dc-title">${t("dc.alarm", "Your alarm")}</span><span class="dc-level"><b class="dc-word">${t("dc.calm", "calm")}</b></span></div>
      <canvas class="dc-wave" aria-hidden="true"></canvas>
      <div class="dc-foot"><span class="dc-legend">${t("dc.settleLine", "settle line")}</span><span class="dc-dog">${esc(o.title || o.dogName)}</span><span class="dc-trust" title="${esc(t("dc.trustTip", "How well you two know each other"))}"></span></div>
    </div>`;
  const canvas = root.querySelector(".dc-wave");
  const wordEl = root.querySelector(".dc-word");
  const goalsEl = root.querySelector(".dc-goals");
  const trustEl = root.querySelector(".dc-trust");
  const legendEl = root.querySelector(".dc-legend");
  const callout = document.createElement("div");
  callout.className = "dc-callout";
  callout.setAttribute("role", "status"); callout.setAttribute("aria-live", "polite");
  const readBox = document.createElement("div");
  readBox.className = "dc-read";
  readBox.addEventListener("click", () => { if (readResultT > 0) readResultT = Math.min(readResultT, 0.05); });
  // The question never opens itself: this button comes up in the action spot,
  // stays a while, and goes.
  const readButton = document.createElement("button");
  readButton.type = "button";
  readButton.className = "dc-read-offer";
  readButton.innerHTML = `<span class="cmd-icon">${HUD ? HUD.icon("eye") : "👁"}</span><span>${esc(K.place ? t("dc.askPlace", "What was that?") : tf("dc.askDog", "What is {dog} doing?", { dog: o.dogName }))}</span>${o.coarse ? "" : ` <kbd class="cmd-key">J</kbd>`}`;
  if (!o.coarse) readButton.setAttribute("aria-keyshortcuts", "J");
  readButton.hidden = true;
  readButton.addEventListener("click", (e) => { e.stopPropagation(); openRead(); });
  if (hudEl) {
    hudEl.querySelector(".hs-coach").appendChild(root);
    hudEl.querySelector(".hud-act").appendChild(readButton);
    hudEl.appendChild(readBox);
  }
  if (stage) stage.appendChild(callout);
  const onSheet = () => draw();
  window.addEventListener("hud-sheet", onSheet);

  // ---------------- goals = the trial's stars ----------------
  // Every trial asks three things — this rung's skill, reading the moment,
  // staying until the alarm settles — and each one met is a star. Stars only
  // ever reward approach and attention (never speed, never a low rating), and
  // a trial with a star still open is a reason to come back: repetition is
  // the part of exposure that does the work.
  const goals = (o.goals || []).map((g) => Object.assign({ n: 0, need: 1, done: false }, g));
  const starsDone = () => goals.filter((g) => g.done).length;
  // A skill goal that names an action (`verb: "treat"`) brings that button to
  // the player's hand while the goal is open AND can be done from where they
  // stand: by default once they are in the exposure (engaged), or when the
  // goal's own `when()` says so. A two-step goal moves on with setVerb().
  const verbBtn = (cmd) => cmd ? document.querySelector(`.scene-cmd-bar .cmd-btn[data-cmd="${cmd}"]`) : null;
  let litVerb = null;
  // What the trial is asking for right now: the open skill star, then (once
  // the hold is met and every star is in) the dare. Reading and staying are
  // not here: the question brings its own button and the lantern shows the
  // staying.
  const isSkill = (g) => g.id !== "read" && g.id !== "settle";
  const nextUp = () => goals.find((x) => !x.done && isSkill(x)) || (dareOpen() && goals.every((x) => x.done || !isSkill(x)) ? dare : null);
  const doable = (g) => { if (!g) return false; if (typeof g.when === "function") { try { return !!g.when(); } catch { return false; } } return engaged; };
  function syncVerb() {
    const g = nextUp();
    const want = (g && g.verb) || null;
    if (want === litVerb && (!want || (verbBtn(want) || {}).classList?.contains("cmd-goal"))) return;
    const old = verbBtn(litVerb); if (old) old.classList.remove("cmd-goal");
    litVerb = want;
    const b = verbBtn(want); if (b) b.classList.add("cmd-goal");
  }
  function setVerb(id, cmd) {
    const g = goals.find((x) => x.id === id) || (dare && dare.id === id ? dare : null);
    if (!g || g.done || g.verb === cmd) return;
    g.verb = cmd; stuckT = 0; syncVerb();
    if (HUD && g === nextUp()) HUD.goal(cmd, Math.min(g.n, g.need), g.need);
  }
  // One goal at a time comes up: its button in the action spot, and once, as
  // it does, what it asks in the message line. Ready for a moment before it
  // shows and gone a moment after it isn't, so pacing at the edge of reach
  // doesn't blink it. Nobody getting anywhere gets the line again, twice at
  // most, with a nudge from the lantern (where it is always written).
  let upGoal = null, readyT = 0, awayT = 0, shownFor = null, stuckT = 0, reminded = 0, beginT = 0;
  let entryT = 0, inT = 0;      // seconds since you walked in / since the exposure began
  const goalLine = (g) => `<span class="dc-star" aria-hidden="true">${g === dare ? "🔥" : "☆"}</span> ${esc(g.text)}`;
  function offerGoal(dt, blocked) {
    const g = nextUp();
    if (g !== upGoal) { upGoal = g; readyT = 0; awayT = 0; stuckT = 0; reminded = 0; }
    // The first moments are the room's: nothing comes up until the opening
    // line has gone (you moved, or it came to you).
    entryT += dt;
    if (engaged) inT += dt;
    const settling = entryT < 2.5 || (!engaged && introHintUp());
    const can = !!g && !blocked && !settling && doable(g);
    if (can) { readyT += dt; awayT = 0; } else { awayT += dt; if (awayT > 1.5) readyT = 0; }
    const show = !!g && readyT > 0.9;
    if (HUD) HUD.want("verb", show ? g.verb || null : null, { gold: g === dare });
    // (Its line also comes when you are in and the thing itself is still a few
    // steps away: "on the glass, look down" is how you learn to step on it.)
    const due = show || (!!g && !blocked && engaged && inT > 4);
    if (due && shownFor !== g) { shownFor = g; nudge("goal", goalLine(g), 5200); }
    if (!due || (HUD && (HUD.open || HUD.resting)) || readOpen || readResultT > 0) return;
    stuckT += dt;
    if (reminded < 2 && stuckT > (reminded ? 45 : 24)) { reminded++; stuckT = 0; nudge("goal", goalLine(g), 5200); if (HUD) HUD.ping(); }
  }
  // ---- the dare: one step further ----
  // Once the hold is met the player may walk out, or take one more small step
  // past what the trial asked. It never costs a star; it lights a gold flame
  // for the trial and gives the free time after a hold something to be for.
  const dare = o.dare ? Object.assign({ n: 0, need: 1, done: false }, o.dare) : null;
  // Open only once it has been offered: a dare that completes itself before
  // the player has read it was nobody's choice.
  let dareShown = false, heldShown = false, heldWait = 0;
  const dareOpen = () => !!(dare && !dare.done && dareShown && window.__rungHoldComplete);
  function renderGoals() {
    const next = goals.find((g) => !g.done);
    goalsEl.innerHTML = goals.map((g) => {
      const cnt = g.need > 1 ? ` <span class="dc-n">${window.fnum(Math.min(g.n, g.need))}/${window.fnum(g.need)}</span>` : "";
      return `<li class="dc-goal${g.done ? " done" : ""}${g === next ? " next" : ""}"><b class="dc-gs" aria-hidden="true">${g.done ? "★" : "☆"}</b><span>${esc(g.text)}${cnt}</span></li>`;
    }).join("") + dareRow();
    if (HUD) {
      HUD.stars(goals.map((g) => g.done), !!(dare && dare.done));
      const g = nextUp();
      HUD.goal(g && g.verb, g ? Math.min(g.n, g.need) : 0, g ? g.need : 0);
    }
    syncVerb();
  }
  function dareRow() {
    if (!dare || !dareShown) return "";
    const cnt = dare.need > 1 && !dare.done ? ` <span class="dc-n">${window.fnum(Math.min(dare.n, dare.need))}/${window.fnum(dare.need)}</span>` : "";
    return `<li class="dc-dare${dare.done ? " done" : ""}"><b class="dc-gs" aria-hidden="true">🔥</b><span><b class="dc-dare-l">${t("dc.dare", "One step further")}</b>${esc(dare.text)}${cnt}</span></li>`;
  }
  function dareCount(n) {
    if (!dareOpen()) return;
    const v = Math.max(dare.n, Math.min(dare.need, Math.floor(n)));
    if (v >= dare.need) { dareDone(); return; }
    if (v !== dare.n) { dare.n = v; stuckT = 0; renderGoals(); }
  }
  function dareDone() {
    if (!dareOpen()) return;
    dare.n = dare.need; dare.done = true; dareShown = true;
    if (HUD && dare.verb) HUD.tick(dare.verb);
    renderGoals();
    root.classList.add("dc-gold");
    if (HUD) HUD.ping();
    try { if (window.PhobiaFX && window.PhobiaFX.haptic) window.PhobiaFX.haptic([14, 50, 14, 50, 26]); } catch {}
    retire("dare");
    teach("dareDone", t("dc.tDareDone", "<b>One step further than you had to.</b> Your flame burns gold."), 5000, true);
  }
  function raiseHeld() {
    const L = lane();
    if (L && !L.claim("read", 20000, null)) return;
    const star = goals.find((g) => !g.done && isSkill(g)) || goals.find((g) => !g.done && g.id === "read");
    const more = star || dare;
    const ok = HUD.held({
      stars: goals.map((g) => g.done),
      text: everSettled ? t("hud.settled", "<b>It settled.</b> You stayed, and the alarm came down on its own.")
        : t("hud.stayed", "<b>You stayed.</b> That is the whole of it."),
      moreLabel: star ? (goals.filter((g) => !g.done).length > 1 ? t("hud.starsOpen", "Stay for another star") : t("hud.starOpen", "Stay for the last star")) : t("dc.dare", "One step further"),
      more: more ? esc(more.text) : "",
      onClose: (chosen) => {
        const L2 = lane(); if (L2) L2.release("read");
        shownFor = null;                    // the goal's line and button come up again
        if (chosen && !(more && more.verb)) nudge("goal", goalLine(more), 5200);
      },
    });
    if (!ok) { if (L) L.release("read"); return; }
    heldShown = true;
    if (dare) { dareShown = true; renderGoals(); }
  }
  renderGoals();
  function goalDone(id) {
    const g = goals.find((x) => x.id === id);
    if (!g || g.done) return;
    g.n = g.need; g.done = true;
    // The button ticks as its star lands (a brief check, then it leaves).
    if (HUD && g.verb) HUD.tick(g.verb);
    renderGoals();
    // No chime: exposure scenes carry world sound only. A tick in the palm
    // and a star rising off the lantern say it instead.
    try { if (window.PhobiaFX && window.PhobiaFX.haptic) window.PhobiaFX.haptic(12); } catch {}
    if (HUD) HUD.ping();
  }
  function goalCount(id, n) {
    const g = goals.find((x) => x.id === id);
    if (!g || g.done) return;
    if (n > g.n) stuckT = 0;
    g.n = n;
    if (g.n >= g.need) goalDone(id); else renderGoals();
  }

  // ---------------- callouts (teaching moments, each once per trial) ----------------
  const said = new Set();
  let calloutT = 0, calloutQueue = [], calloutKey = null;
  // A tip about a moment that has passed is worse than none: drop it from
  // the queue, and cut it short if it's the one on screen.
  function retire(key) {
    said.add(key);
    calloutQueue = calloutQueue.filter((c) => c.key !== key);
    if (calloutKey === key && calloutT > 0.4) calloutT = 0.4;
  }
  // `urgent` beats (you just escaped; it's falling; it settled) are about
  // THIS moment — they jump the queue and cut the current tip short rather
  // than landing fifteen seconds late behind it.
  // A later beat makes earlier ones stale: "it's coming down" retires a
  // still-queued "that rise…".
  const SUPERSEDES = { fall: ["rise"] };
  // One lesson a trial, none on a replay: the rest is in what you do and in
  // the results afterwards. The urgent beats (you just stepped back, it's
  // coming down) always get through.
  const LESSON_CAP = replay ? 0 : 1;
  let lessons = 0;
  function teach(key, html, ms = 7000, urgent = false) {
    if (said.has(key)) return false;
    const counted = !urgent && key !== "play" && key !== "dare" && key !== "tip";
    if (counted && lessons >= LESSON_CAP) { said.add(key); return false; }
    said.add(key);
    if (counted) lessons++;
    const stale = SUPERSEDES[key];
    if (stale) {
      for (const k of stale) said.add(k);
      calloutQueue = calloutQueue.filter((c) => !stale.includes(c.key));
    }
    if (urgent) {
      calloutQueue.unshift({ key, html, ms, urgent: true });
      // Cut the lesson on screen short — unless it is itself an urgent one
      // that only just went up: "Settled" cut "See it coming down?" after
      // under a second (two praise lines, the first lost). It goes next.
      if (calloutT > 0.4 && !(calloutCur && calloutCur.urgent && clock - calloutShownAt < 3)) calloutT = 0.4;
      // ...and a read's answer card steps aside for it (it held "sliding
      // you out now" ~4.5 s). An open question still goes first.
      if (readResultT > 0) {
        readResultT = 0; hideRead();
        const L = lane(); if (L) L.release("read");
      }
    } else {
      calloutQueue.push({ key, html, ms });
    }
    return true;
  }
  // What to do now (a goal, the way to begin): goes up next, without the
  // breath a lesson waits for.
  function nudge(key, html, ms) {
    calloutQueue = calloutQueue.filter((c) => c.key !== key);
    calloutQueue.unshift({ key, html, ms, now: true });
  }
  // It settled: "that rise…" and "see it coming down?" are old news.
  function retireStale() {
    for (const k of ["rise", "fall", "newGround", "tip"]) retire(k);
  }
  // An escape (stepping back, the door, the ball) makes a pending "fall"
  // wrong: it praises staying for a drop that came from leaving, and being
  // urgent it jumped ahead of the escape lesson itself. Drop a queued one —
  // unshown, it may still come later — and cut one short that's on screen.
  function retireStayPraise() {
    if (calloutQueue.some((c) => c.key === "fall")) {
      calloutQueue = calloutQueue.filter((c) => c.key !== "fall");
      said.delete("fall");
      fell = false; peakSinceFall = 0; fallT = 0;
    }
    if (calloutCur && calloutCur.key === "fall" && calloutT > 0.4) calloutT = 0.4;
  }
  // Room to breathe between lessons: back-to-back they kept a text box on
  // screen for most of a trial. The urgent beats skip the wait.
  let calloutGap = 0, calloutCur = null, calloutShownAt = 0;
  const dropCallout = () => {
    callout.classList.remove("show");
    // Pushed off by a question in its first seconds: it comes back after.
    if (calloutCur && clock - calloutShownAt < 2) calloutQueue.unshift(calloutCur);
    calloutCur = null; calloutT = 0;
  };
  let groundQuietT = 0, tipDue = true;
  const introHintUp = () => {
    const hi = stage && stage.querySelector(".controls-hint");
    return !!hi && hi.style.opacity !== "0" && !!hi.textContent.trim();
  };
  function pumpCallout(dt, grounding, exposureBlocked) {
    // Never over the grounding exercise: the 5-4-3-2-1 is the one thing on
    // screen. A lesson showing steps back into the queue (if it hadn't been
    // read yet) and the queue waits until a beat after the exercise ends.
    if (grounding) {
      if (calloutCur) {
        callout.classList.remove("show");
        if (calloutT > 2) calloutQueue.unshift(calloutCur);
        calloutCur = null; calloutT = 0;
        const L = lane(); if (L) L.release("callout");
      }
      groundQuietT = 1.5;
      return;
    }
    if (exposureBlocked && calloutCur && !calloutCur.urgent) {
      dropCallout();
      const L = lane(); if (L) L.release("callout");
    }
    if (groundQuietT > 0) { groundQuietT -= dt; return; }
    if (calloutGap > 0) calloutGap -= dt;
    if (calloutT > 0) {
      calloutT -= dt;
      if (calloutT <= 0) {
        callout.classList.remove("show"); calloutCur = null; calloutGap = 8;
        const L = lane(); if (L) L.release("callout");
      }
      return;
    }
    if (!calloutQueue.length || readOpen || readResultT > 0) return;
    if ((exposureBlocked || calloutGap > 0) && !calloutQueue[0].urgent && !calloutQueue[0].now) return;
    if (HUD && HUD.open) return;
    if (document.querySelector(".tour-overlay:not(.dismiss), .countdown")) return;
    // The trial's opening line (the engine's .controls-hint) stays up until
    // the player first moves; everything but an urgent beat waits for it.
    if (!calloutQueue[0].urgent && introHintUp()) return;
    // Wait for the lane: a question or another beat on screen goes first;
    // a lesson outranks a caption or a context beat and takes the slot.
    const L = lane();
    const ms = Math.min(7000, calloutQueue[0].ms);
    // The lesson runs on scene time (slower than the wall clock when frames
    // drop), so it holds the slot with a margin and releases it itself.
    if (L && !L.claim("callout", ms + 4000, dropCallout)) return;
    const c = calloutQueue.shift();
    calloutCur = c; calloutShownAt = clock;
    calloutKey = c.key;
    callout.innerHTML = c.html;
    callout.classList.add("show");
    calloutT = ms / 1000;
  }

  // The player's own prediction, named back to them as the trial opens —
  // the trial is the test of it. The trial's opening card asks for it while
  // the scene is already mounted behind the card, so it can also arrive
  // later, through setExpect(), the moment the player steps in.
  let expectNamed = false;
  function nameThePrediction(e) {
    if (expectNamed || !e || !e.fear) return;
    expectNamed = true;
    o.expect = e;
    try {
      if (K.place) teach("prediction", tf("dc.tPredictPlace",
        "Your alarm says: <b>“{f}”</b>. Notice what actually happens.",
        { f: esc(K.fearText(o.expect.fear)) }), 6500);
      else teach("prediction", tf("dc.tPredict",
        "Your alarm says: <b>“{f}”</b>. Watch what {dog} actually does.",
        { f: esc(K.fearText(o.expect.fear)), dog: nameH }), 6500);
    } catch {}
  }
  if (o.expect && o.expect.fear) nameThePrediction(o.expect);

  // ---------------- reading the dog ----------------
  let readOpen = null;       // { id, t0, until }
  let readOffer = null;      // { id, until }
  let readWanted = false;    // tapped while a safety line was up: it opens when that clears
  // seconds before the first prompt may appear. A traveler's first trial
  // ever gets room to look around and take a step before the quiz starts.
  let readCooldown = (o.novice != null ? o.novice : window.__lwNovice) ? 16 : 6;
  let readResultT = 0;
  const readStarDone = () => { const g = goals.find((x) => x.id === "read"); return !g || g.done; };
  function signal(id, s = {}) {
    if (!K.signals[id] || readStarDone() || readOffer || readOpen || readResultT > 0 || readCooldown > 0) return false;
    if (window.PhobiaFear && window.PhobiaFear.isGrounding && window.PhobiaFear.isGrounding()) return false;
    if (stage && stage.classList.contains("breathing")) return false;
    if (s.onScreen === false) return false;
    if (s.dist != null && s.dist > 9.5) return false;
    if (!engaged && introHintUp()) return false;
    readOffer = { id, until: clock + 16 };
    readButton.hidden = false;
    if (HUD) HUD.want("read", readButton);
    return true;
  }
  function clearReadOffer() {
    readOffer = null; readWanted = false;
    readButton.hidden = true;
    if (HUD) HUD.want("read", null);
  }
  function hideRead() { readBox.classList.remove("show", "result"); if (HUD) HUD.asking(false); }
  function openRead() {
    if (!readOffer || readStarDone()) return;
    if (stage?.classList.contains("breathing") || window.PhobiaFear?.isGrounding?.()) return;
    const L = lane();
    // (A tap is never lost: the question waits its turn behind a safety line.)
    if (L && L.busy("safety")) { readWanted = true; readOffer.until = Math.max(readOffer.until, clock + 12); return; }
    const openFor = o.coarse ? 14 : 12;
    if (L && !L.claim("read", (openFor + 4) * 1000, null)) return;
    const { id } = readOffer;
    clearReadOffer();
    readOpen = { id, t0: clock, until: clock + openFor };
    readBox.innerHTML = `
      <div class="dc-read-q">${tf(K.readQKey || "dc.readQ", K.readQ || "<b>{dog}</b>: {look}. How is it feeling?", { dog: esc(o.title || o.dogName), look: esc(K.place ? (() => { const l = K.signalText(id, "look"); return l.charAt(0).toUpperCase() + l.slice(1); })() : K.signalText(id, "look")) })}</div>
      <div class="dc-read-opts">${Object.keys(K.classes).map((c) =>
        `<button type="button" class="dc-opt dc-${K.classes[c].tone || c}" data-c="${c}"><span class="dc-dot">${K.classes[c].dot}</span><span>${esc(K.classLabel(c))}</span>${o.coarse ? "" : ` <kbd>${K.classes[c].key}</kbd>`}</button>`).join("")}</div>
      <button type="button" class="dc-read-skip" aria-label="${esc(t("dc.readSkip", "Skip"))}">✕</button>
      <div class="dc-read-timer"><i></i></div>`;
    readBox.querySelectorAll(".dc-opt").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); answer(b.dataset.c); }));
    readBox.querySelector(".dc-read-skip").addEventListener("click", (e) => {
      e.stopPropagation();
      closeRead();
      readCooldown = 20;
    });
    readBox.classList.remove("result");
    readBox.classList.add("show");
    if (HUD) HUD.asking(true);
    try { if (window.PhobiaFX && window.PhobiaFX.haptic) window.PhobiaFX.haptic(8); } catch {}
    return true;
  }
  function answer(cls) {
    if (!readOpen) return;
    const id = readOpen.id, S = K.signals[id];
    readOpen = null;
    const right = cls === S.cls;
    ev.reads++; if (right) ev.readsRight++;
    if (!ev.signals.includes(id)) ev.signals.push(id);
    const isNew = K.recordRead(id, right);
    mark("read");
    // Reading it right takes the edge off: an accurate appraisal is exactly
    // how the alarm recalibrates. A "give space" signal read right relieves
    // too — knowing what to do IS the safety, not the distance itself.
    if (right) {
      h = Math.max(o.hFloor, h - 0.05);
      phasic *= 0.6;
      goalCount("read", ev.readsRight);
    }
    const cl = K.classes[S.cls];
    readBox.innerHTML = `
      <div class="dc-read-res ${right ? "ok" : "no"}">
        <div class="dc-res-top">${right ? "✓" : "↺"} <b>${esc(K.signalText(id, "name"))}</b> · ${cl.dot} ${esc(K.classLabel(S.cls))}${isNew ? ` <span class="dc-new">${t("dc.newSignal", "new in your field guide")}</span>` : ""}</div>
        <div class="dc-res-means">${esc(K.signalText(id, "means"))}</div>
      </div>`;
    readBox.classList.add("result");
    // Long enough to read (a longer line stays longer); a tap puts it away.
    readResultT = Math.max(4, Math.min(8, 2 + readBox.textContent.trim().split(/\s+/).length * 0.24));
    { const L = lane(); if (L) L.claim("read", (readResultT + 4) * 1000, null); }
    readCooldown = 10;
    if (right && ev.readsRight === 1) teach("firstRead", K.texts.firstRead(), 6500);
  }
  // Close an open question quietly, without credit: the moment it asked
  // about has passed (grounding began, you stepped out, the torch came on —
  // answered then, it still counted).
  // Let a read's answer card step aside (as an urgent lesson already makes
  // it): the spider's crouch warning sat 4.5 s behind "✓ A sudden dash" and
  // the jump came unannounced. An open question is left alone.
  function endReadResult() {
    if (!(readResultT > 0)) return false;
    readResultT = 0; hideRead();
    const L = lane(); if (L) L.release("read");
    return true;
  }
  function closeRead() {
    clearReadOffer();
    if (!readOpen) return false;
    readOpen = null;
    hideRead();
    readCooldown = Math.max(readCooldown, 8);
    const L = lane(); if (L) L.release("read");
    return true;
  }
  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (e.target?.closest?.("input, textarea, select, [contenteditable]")) return;
    if (readOffer && e.code === "KeyJ") { e.preventDefault(); openRead(); return; }
    if (!readOpen) return;
    const k = e.key;
    const cls = Object.keys(K.classes).find((c) => K.classes[c].key === k);
    if (cls) { e.preventDefault(); answer(cls); }
  }
  window.addEventListener("keydown", onKey);

  // ---------------- wave drawing ----------------
  const live = [];           // last ~60 s @ 4 Hz
  const liveMarks = [];      // {i, kind}
  let liveAcc = 0, liveIdx = 0;
  function mark(kind) {
    liveMarks.push({ i: liveIdx, kind });
    ev.marks.push({ t: +clock.toFixed(1), kind });
    if (ev.marks.length > 200) ev.marks.shift();
  }
  function colorFor(v) {
    // teal → amber → coral
    const a = Math.max(0, Math.min(1, v / 100));
    const lerp = (x, y, k) => Math.round(x + (y - x) * k);
    let r, g, b;
    if (a < 0.5) { const k = a / 0.5; r = lerp(124, 245, k); g = lerp(209, 176, k); b = lerp(197, 75, k); }
    else { const k = (a - 0.5) / 0.5; r = lerp(245, 239, k); g = lerp(176, 107, k); b = lerp(75, 91, k); }
    return `rgb(${r},${g},${b})`;
  }
  function draw() {
    const W = canvas.clientWidth || 200, H = canvas.clientHeight || 50;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    }
    const g = canvas.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    // The window grows with the trial (20 s → 60 s), so the first wave fills
    // the chart instead of sitting in a sliver at the right edge.
    const N = Math.max(80, Math.min(240, live.length)), pad = 3;
    const y = (v) => H - pad - (Math.max(0, Math.min(100, v)) / 100) * (H - pad * 2);
    const x0 = W - (live.length / N) * W;
    // settle line
    if (engagedPeak >= 12 && !settledLatched) {
      const sy = y(settleLine());
      g.strokeStyle = "rgba(124,209,197,.55)"; g.setLineDash([3, 3]); g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, sy); g.lineTo(W, sy); g.stroke(); g.setLineDash([]);
    }
    if (live.length > 1) {
      // fill
      const grad = g.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "rgba(239,107,91,.28)"); grad.addColorStop(0.5, "rgba(245,176,75,.18)"); grad.addColorStop(1, "rgba(124,209,197,.10)");
      g.beginPath(); g.moveTo(x0, H);
      for (let i = 0; i < live.length; i++) g.lineTo(x0 + (i / N) * W, y(live[i]));
      g.lineTo(x0 + ((live.length - 1) / N) * W, H); g.closePath();
      g.fillStyle = grad; g.fill();
      // line, coloured by value
      g.lineWidth = 2; g.lineJoin = "round"; g.lineCap = "round";
      for (let i = 1; i < live.length; i++) {
        g.strokeStyle = colorFor(live[i]);
        g.beginPath(); g.moveTo(x0 + ((i - 1) / N) * W, y(live[i - 1])); g.lineTo(x0 + (i / N) * W, y(live[i])); g.stroke();
      }
      // head dot
      const hx = x0 + ((live.length - 1) / N) * W, hy = y(live[live.length - 1]);
      g.fillStyle = colorFor(live[live.length - 1]);
      g.beginPath(); g.arc(hx, hy, 3, 0, Math.PI * 2); g.fill();
    }
    // markers
    const first = liveIdx - live.length;
    g.font = "9px system-ui, sans-serif"; g.textAlign = "center";
    for (const m of liveMarks) {
      const i = m.i - first; if (i < 0) continue;
      const mx = x0 + (i / N) * W;
      const glyph = m.kind === "escape" ? "↩" : m.kind === "read" ? "◆" : (m.kind === "run" || m.kind === "lunge") ? "»" : m.kind === "settle" ? "✓" : m.kind === "spike" ? "•" : "·";
      g.fillStyle = m.kind === "escape" ? "rgba(239,107,91,.95)" : m.kind === "read" ? "rgba(165,180,252,.95)" : m.kind === "settle" ? "rgba(52,211,153,.95)" : "rgba(255,255,255,.75)";
      g.fillText(glyph, mx, 10);
    }
  }

  const hudCache = { word: null, col: null, legend: null, sig: null };
  // ---------------- settle / hold policy ----------------
  let settledLatched = false, everSettled = false, heldSeen = false;
  let lastHoldSec = 0;       // the hold timer's own credited seconds (wall clock)
  function settleLine() { return Math.max(10, engagedPeak * 0.5); }
  function word(v) {
    return v < 15 ? t("dc.calm", "calm") : v < 35 ? t("dc.uneasy", "uneasy") : v < 55 ? t("dc.alarmed", "alarmed") : v < 75 ? t("dc.high", "high") : t("dc.peak", "peak");
  }
  const holdPolicy = {
    engaged: () => engaged,
    ready: (sec, minHold) => {
      lastHoldSec = sec;
      // Nothing to settle — measured low, not merely unmeasured (a walk-in
      // under grounding had a "peak" of 0 from the drained value).
      if (calmMeasured()) return true;
      if (sec >= minHold * 2.4) return true;       // never hostage to a stubborn wave
      return settledNow;
    },
    label: (sec, minHold, eng, ready) => {
      const zone = o.inZoneDist.toFixed(1).replace(/\.0$/, "");
      const HT = o.holdText || K.holdText;   // place realms word it by place (a rung may word its own)
      if (!everEngaged) return { label: HT ? HT.begin() : tf("dc.hBegin", "Walk within {m} m of {dog} to begin, at your pace", { m: zone, dog: o.dogName }), pill: t("dc.pWalk", "walk in") };
      if (!eng) return { label: HT ? HT.back() : tf("dc.hBack", "Paused — come back within {m} m of {dog} to carry on", { m: zone, dog: o.dogName }), pill: t("dc.pPaused", "paused") };
      if (sec < minHold) return { label: HT ? tf("dc.hStayPlace", "{s} / {n}s · just stay", { s: sec, n: minHold }) : tf("dc.hStay", "{s} / {n}s with {dog} · just stay", { s: sec, n: minHold, dog: o.dogName }), pill: `${window.fnum(sec)}/${window.fsecs(minHold)}` };
      if (!ready) return { label: t("dc.hSettle", "Stay — let the alarm come down to the line on its own"), pill: t("dc.pSettle", "settling…") };
      return null;
    },
    progress: (sec, minHold) => {
      const tp = Math.min(1, sec / minHold) * 0.72;
      if (sec < minHold || engagedPeak < 12) return tp + (sec >= minHold && calmMeasured() ? 0.28 : 0);
      const line = settleLine();
      const k = Math.max(0, Math.min(1, (engagedPeak - alarm) / Math.max(1, engagedPeak - line)));
      return 0.72 + 0.28 * k;
    },
  };

  // ---------------- per-frame ----------------
  // s: { dist, gaze (0..1), dogToward (m/s the dog closes on you), playerSpeed,
  //      onScreen, dogGazing, trust, exposureBlocked }
  function update(dt, s) {
    const d = Math.min(0.1, dt || 0.016);
    clock += d;
    if (readCooldown > 0) readCooldown -= d;
    if (readWanted && readOffer) { const L = lane(); if (!L || !L.busy("safety")) openRead(); }
    if (readOffer && clock > readOffer.until) {
      clearReadOffer();
      readCooldown = 12;
    }
    // Tonic trigger: closeness scaled by how big/intense this rung's dog is,
    // plus a little for facing it (looking straight at the fear is harder).
    const dist = s.dist != null ? s.dist : 99;
    const close = Math.max(0, Math.min(1, 1 - (dist - o.nearD) / o.farSpan));
    const closeK = Math.pow(close, 1.15);
    const base = o.sizeMul * closeK * (0.86 + 0.14 * (s.gaze || 0));
    // A dog closing on you is its own trigger (bigger when it's quick). It
    // rides on top and does not count as "new ground".
    const toward = Math.max(0, s.dogToward || 0);
    const rushR = o.nearD + o.farSpan * 0.8;
    const rush = (toward > 0.35 * (o.farSpan / 5.5) && dist < rushR) ? Math.min(0.22, toward * 0.09 * (5.5 / o.farSpan)) * (1 - dist / (rushR * 1.2)) : 0;
    tonic = base + rush;
    // New ground → a fresh wave, sized by how much further in it is.
    if (base > maxTonic + 0.035) {
      const jump = (base - maxTonic) * 1.5;
      if (maxTonic > 0.08 && jump > 0.05 && toward < 0.3) {
        ev.newGround++;
        if (fell) teach("newGround", K.texts.newGround ? K.texts.newGround() : t("dc.tNewGround",
          "Closer means a fresh wave, smaller than the first. Up, then down again."), 6000);
      }
      h = Math.min(1, h + jump);
      maxTonic = base;
    }
    const exposed = tonic > 0.1;
    if (exposed) h -= (h - o.hFloor) * (d / o.tau);          // habituation while you stay
    else h += (1 - h) * (d / 120);                         // slow drift back while away
    phasic -= phasic * d * 0.42;                           // spikes decay (~2.4 s)
    alarm = Math.max(0, Math.min(100, (tonic * h + phasic) * 100));

    // engagement (the hold's definition of being IN the exposure)
    // Hysteresis: in at the zone line, out only a step past it, so a dog
    // pacing at the edge doesn't flicker the hold between "paused" and not.
    const wasEngaged = engaged;
    // A dog sent after a ball or a treat is away on YOUR errand: you were
    // told to stay put, so the hold doesn't pause ("come back within 3 m")
    // while it runs it back.
    if (s.dogAway) lastAwayT = clock;
    engaged = !s.exposureBlocked && (engaged ? (dist < o.inZoneDist + 0.6 || !!s.dogAway) : dist < o.inZoneDist);
    if (engaged) {
      engagedSec += d;
      // (Read by the engine's "walk closer" hint: once the exposure has
      // begun — you walked in, or the creature came to you — it retires.)
      if (!everEngaged && stage) { try { stage.dataset.engaged = "1"; } catch {} }
      everEngaged = true;
    }
    // Back in the zone (from outside, or the spider's glass lifted): the fall
    // beat measures from this stretch only — a peak from out there (the
    // glass-drop startle) read as "you stayed, it came down" on re-entry.
    if (engaged && !wasEngaged) { peakSinceFall = 0; fallT = 0; }
    const cur = window.PhobiaFear ? window.PhobiaFear.get() : alarm;
    // Grounding: the drained value is not a reading (see wasGrounding). After
    // the exercise PhobiaFear climbs back to the model fast (rise rate 4/s);
    // until it has caught up — or 3 s on — nothing is read from it.
    const grounding = !!(window.PhobiaFear && window.PhobiaFear.isGrounding && window.PhobiaFear.isGrounding());
    // A question under the exercise is hidden by CSS but still answerable
    // by key: close it quietly — the next one comes after.
    if (grounding && !wasGrounding) closeRead();
    if (!grounding && wasGrounding) {
      groundEndT = clock;
      // The fall beat starts over: a drop measured across the exercise is
      // the exercise's, and "you didn't distract yourself" would be untrue.
      peakSinceFall = 0; fallT = 0;
      // A breath before the next question, too (not a quiz the instant the
      // exercise ends).
      readCooldown = Math.max(readCooldown, 3);
    }
    wasGrounding = grounding;
    const trusted = !grounding && (clock - groundEndT > 3 || cur >= alarm - 2);
    if (engaged && trusted) { engagedPeak = Math.max(engagedPeak, cur); measuredSec += d; }
    ev.peak = Math.max(ev.peak, Math.round(cur));
    ev.end = Math.round(cur);
    ev.engagedSec = Math.round(engagedSec);
    if (dist < ev.minDist) ev.minDist = dist;
    if (s.dogGazing && dist < 5) ev.stareSec += d;

    // Your own movement over the last moments (+ = away from the animal):
    // the escape test below, and the settle guard — the zone's hysteresis
    // keeps you "engaged" a step past the line, so walking out could read
    // as settling on the way (the alarm drops with every step back).
    if (s.px != null) distHist.push([clock, s.px, s.pz, dist]);
    while (distHist.length && clock - distHist[0][0] > 1.6) distHist.shift();
    let backed = 0, d0 = dist;
    if (distHist.length && s.px != null && s.dogX != null) {
      const h0 = distHist[0];
      d0 = h0[3];
      const ux = s.px - s.dogX, uz = s.pz - s.dogZ, ul = Math.hypot(ux, uz) || 1;
      backed = ((s.px - h0[1]) * ux + (s.pz - h0[2]) * uz) / ul;   // + = moved away from the dog
    }

    // Settled: well under the in-zone peak, and no spike in the last moments.
    // Not from a grounding-drained value, and — like the fall beat — not on
    // the way out (an escape or safety step in the last 8 s, or backing off
    // right now): that drop is relief, and "You stayed" said the opposite.
    const line = settleLine();
    settledNow = engaged && trusted && engagedPeak >= 12 && cur <= line && (clock - lastPulseT) > 2.5
      && clock - lastSafetyT > 8 && clock - lastEscapeT > 8 && backed < 0.5
      // ...nor because the dog ran off after the ball: that fall isn't
      // "same dog, same distance — a quieter alarm".
      && clock - lastAwayT > 5;
    if (settledNow && !settledLatched && engagedSec > 5) {
      settledLatched = true; everSettled = true;
      // In seconds of staying, the same clock as "You stayed" on the done
      // screen — scene time (walk-in included) read as settling after you'd left.
      ev.settledAt = Math.round(engagedSec);
      if (window.__rungHoldComplete) goalDone("settle");   // settled after a long-stay finish
      mark("settle");
      root.classList.add("dc-settled");
      retireStale();
    }
    if (settledLatched && cur > line + 12) { settledLatched = false; root.classList.remove("dc-settled"); }
    // The hold can also finish on the long-stay fallback (a stubborn alarm).
    // Staying that long is exactly the thing the star is for — so it lands,
    // and the goal says honestly how it was earned.
    if (window.__rungHoldComplete && !heldSeen) {
      heldSeen = true;
      const sg = goals.find((x) => x.id === "settle");
      if (sg && !sg.done && !everSettled && engagedPeak >= 12 && lastHoldSec >= o.minHold * 2.4) {
        sg.text = t("dc.gStayedLong", "Stayed the long way — a stubborn alarm today");
        goalDone("settle");
      }
    }

    // The hold is met: the one moment the trial speaks up (TrialHud.held) —
    // the stars, the way on, and what is still open if you'd like to stay: a
    // star first, else the dare. A breath after it lands, never over a
    // question or a creature mid-spring (the scene's own gate), and it folds
    // itself away.
    if (window.__rungHoldComplete && !heldShown && HUD) {
      heldWait += d;
      let calmBeat = true;
      try { calmBeat = !window.__holdCelebrationGate || !!window.__holdCelebrationGate(); } catch {}
      if (heldWait > 1.4 && trusted && !readOpen && readResultT <= 0 && !HUD.open && !HUD.pressing && (calmBeat || heldWait > 7)) raiseHeld();
    }

    // Rise / fall teaching beats
    if (engaged && cur > 22) teach("rise", K.texts.rise ? K.texts.rise() : t("dc.tRise",
      "That rise is your alarm doing its job: <b>loud, not necessarily right</b>. Just stay."), 6000);
    if (engaged && trusted && cur > peakSinceFall) { peakSinceFall = cur; baseAtPeak = base; distAtPeak = dist; }
    // Not while they're on the way out: a fall that comes with stepping
    // back (the MRI ball, the door) is relief, and praising it as "you
    // stayed" told the player the opposite of what just happened.
    // And only a fall that is habituation: the closeness that raised the
    // peak is still there (the dog trotting off after the ball dropped the
    // alarm too — that's distance, not learning). The model's own target
    // must agree (the smoothed value lags it on the way back up), and the
    // drop has to hold for a second.
    const fallNow = !fell && trusted && engaged && peakSinceFall >= 20
      && Math.max(cur, alarm) < peakSinceFall * 0.7 && base >= baseAtPeak * 0.85
      // …and in metres too: closeness carries the gaze term, so 85% of it still
      // passed with the dog ~1.9 m off, galloping after the ball (verify pass).
      && dist <= distAtPeak + 0.35
      && clock - lastSafetyT > 8 && clock - lastEscapeT > 8;
    fallT = fallNow ? fallT + d : 0;
    if (fallT > 1) {
      fell = true;
      if (!replay) teach("fall", t("dc.tFall", "Feel it coming down? You didn't escape. You <b>stayed</b>."), 5500, true);
    }

    // Escape: YOU backing off fast out of the zone while the alarm is up —
    // measured from your own movement (`backed`, above), so a dog trotting
    // away is not you escaping.
    // (Once the hold is met, leaving is finishing — not an escape to teach.)
    if (everEngaged && !engaged && backed > 1.1 && d0 < o.inZoneDist + 0.8 && cur > 30 && clock - lastEscapeT > 6
        && !window.__rungHoldComplete) {
      lastEscapeT = clock;
      ev.escapes++;
      h = Math.min(1, h + 0.14);          // relief without learning: it'll be back
      closeRead();                        // a question about the moment you just left
      mark("escape");
      teach("escape", (o.escapeText || K.texts.escape)(), 7000, true);
      retireStayPraise();
    }

    // evidence: the dog running at you — a fast approach that started a
    // real distance out and arrived close. (A follower's small catch-up
    // steps are not "running at you".)
    if (!ev._explicitRuns && !ev._running && toward > 1.5 && dist > 2.6 && dist < 7) { ev._running = true; ev._runFrom = dist; }
    if (ev._running) {
      if (dist < 2.5 && clock - (ev._lastRunT || -99) > 3) { ev.ranAtYou++; ev._lastRunT = clock; ev._running = false; mark("run"); }
      else if (toward < 0.2 || dist > ev._runFrom + 0.5) ev._running = false;
    }
    const cc = o.nearD + o.farSpan * 0.07;
    if (dist < cc + 0.4) { if (!ev._close) { ev.cameClose++; ev._close = true; } } else if (dist > cc + 1.0) ev._close = false;

    // waves
    liveAcc += d;
    while (liveAcc >= 0.25) {
      liveAcc -= 0.25; live.push(cur); liveIdx++;
      if (live.length > 240) live.shift();
      while (liveMarks.length && liveMarks[0].i < liveIdx - 240) liveMarks.shift();
    }
    waveAcc += d;
    if (waveAcc >= 0.5) { waveAcc -= 0.5; ev.wave.push(Math.round(cur)); if (ev.wave.length > 720) ev.wave.splice(0, 2); }

    // HUD — only what changed. The wave gains a sample every 0.25 s, yet it
    // was cleared and re-stroked (240 segments) every frame, and the word,
    // colour and legend were rewritten into the DOM 60 times a second.
    const hw = word(cur), hc = colorFor(Math.round(cur));
    if (hw !== hudCache.word) { hudCache.word = hw; wordEl.textContent = hw; }
    if (hc !== hudCache.col) { hudCache.col = hc; root.style.setProperty("--dc-c", hc); }
    const legendOn = engagedPeak >= 12 && !settledLatched;
    if (legendOn !== hudCache.legend) { hudCache.legend = legendOn; legendEl.classList.toggle("on", legendOn); }
    const sig = liveIdx + "|" + liveMarks.length + "|" + (legendOn ? Math.round(settleLine()) : -1);
    if (HUD && HUD.open && sig !== hudCache.sig) { hudCache.sig = sig; draw(); }

    // read prompt lifetime
    if (readOpen) {
      const k = Math.max(0, (readOpen.until - clock) / (readOpen.until - readOpen.t0));
      const bar = readBox._bar && readBox._bar.isConnected ? readBox._bar : (readBox._bar = readBox.querySelector(".dc-read-timer i"));
      if (bar) bar.style.transform = `scaleX(${k.toFixed(3)})`;
      if (stage && stage.classList.contains("breathing")) readOpen.until += d;   // the question waits out a breath
      if (clock > readOpen.until) closeRead();
    }
    if (readResultT > 0) { readResultT -= d; if (readResultT <= 0) { hideRead(); const L = lane(); if (L) L.release("read"); } }
    offerGoal(d, grounding);
    // Nobody has gone in yet and the opening line is long gone: how to begin,
    // once more, with the zone in it.
    if (!everEngaged && !grounding && beginT >= 0 && (beginT += d) > 42) { beginT = -1; const L = holdPolicy.label(0, o.minHold, false, false); if (L) nudge("goal", esc(L.label), 6000); }
    // Once per device: what the lantern in the corner is.
    if (tipDue && engagedSec > 9 && !readOpen && readResultT <= 0) {
      tipDue = false;
      try { if (localStorage.getItem("fobia.hudTip") !== "1") { teach("tip", t("hud.tip2", "Your lantern fills while you stay. Tap it to see what each star asks."), 6000); if (HUD) HUD.ping(); localStorage.setItem("fobia.hudTip", "1"); } } catch {}
    }
    pumpCallout(d, grounding, s.exposureBlocked);
    if (s.trust != null) setTrust(s.trust);
  }
  // Discrete spikes, habituated per kind: the fifth bark lands at about a
  // third of the first. Scaled by distance so a bark across the room is less
  // than one at arm's length.
  function pulse(strength = 0.3, kind = "event", dist = null) {
    const n = evN[kind] = (evN[kind] || 0) + 1;
    const hab = 1 / (1 + 0.42 * (n - 1));
    const near = dist == null ? 1 : Math.max(0.35, Math.min(1, 1 - (dist - 1) / 7));
    phasic = Math.min(0.85, phasic + strength * 0.95 * hab * near);
    lastPulseT = clock;
    ev.kinds[kind] = (ev.kinds[kind] || 0) + 1;
    if (kind === "bark") ev.barks++;
    // The kit's repeating trigger (a bark, a dart, a hiss) is marked on the
    // wave, and the third one names habituation out loud.
    if (K.habKinds && K.habKinds.includes(kind)) {
      mark(K.lungeKinds && K.lungeKinds.includes(kind) ? "lunge" : "spike");
      const all = K.habKinds.reduce((a, k2) => a + (evN[k2] || 0), 0);
      if (all === 3) teach("barkHab", K.texts.hab(), 6000);
    } else if (K.lungeKinds && K.lungeKinds.includes(kind)) {
      mark("lunge");
    }
  }
  // A safety behaviour the scene can see (light on in the dark, door opened
  // in a tight space): the same relief-without-learning as backing off.
  let lastSafetyT = -99;
  function safety(kind) {
    if (!everEngaged || clock - lastSafetyT < 4 || window.__rungHoldComplete) return;
    lastSafetyT = clock;
    closeRead();                          // stale: the door/light/ball changed the moment
    const cur = window.PhobiaFear ? window.PhobiaFear.get() : alarm;
    ev.notes["safety_" + kind] = (ev.notes["safety_" + kind] || 0) + 1;
    if (cur < 18) return;
    ev.escapes++;
    h = Math.min(1, h + 0.12);
    mark("escape");
    teach("escape", (o.escapeText || K.texts.escape)(), 7000, true);
    retireStayPraise();
  }
  // A creature with no bond to track (spider, snake) shows its mood instead.
  function setFoot(txt) { trustEl.textContent = txt || ""; trustEl.classList.add("dc-note"); lastTrustN = -2; }
  let lastTrustN = -1;
  function setTrust(v) {
    const n = Math.round(Math.max(0, Math.min(1, v)) * 5);
    if (n === lastTrustN) return;
    lastTrustN = n;
    trustEl.textContent = "♥".repeat(n) + "♡".repeat(5 - n);
  }
  // Discrete facts the scene knows better than any heuristic. A reported run
  // also switches the velocity guess off, so it is never double-counted.
  function note(kind) {
    ev.notes[kind] = (ev.notes[kind] || 0) + 1;
    if (kind === "jump") ev.jumped++;
    if (kind === "run") { ev.ranAtYou++; ev._explicitRuns = true; ev._running = false; mark("run"); }
  }
  function evidence() {
    const out = Object.assign({}, ev);
    delete out._running; delete out._close; delete out._runFrom; delete out._lastRunT; delete out._explicitRuns;
    out.minDist = isFinite(ev.minDist) ? +ev.minDist.toFixed(1) : null;
    out.stareSec = Math.round(ev.stareSec);
    // n/need ride along so the results page can say "1/2" beside a goal
    // that counts — "1/1 read right" next to an unearned read star read as a bug.
    out.goals = goals.map((g) => ({ id: g.id, done: !!g.done, text: g.text, n: g.need > 1 ? Math.min(g.n | 0, g.need) : undefined, need: g.need > 1 ? g.need : undefined }));
    out.stars = starsDone();
    if (dare && dareShown) out.dare = { id: dare.id, text: dare.text, done: dare.done };
    return out;
  }
  function dispose() {
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("hud-sheet", onSheet);
    { const b = verbBtn(litVerb); if (b) b.classList.remove("cmd-goal"); litVerb = null; }
    { const L = lane(); if (L) { L.release("read"); L.release("callout"); } }
    if (HUD) { HUD.want("verb", null); HUD.want("read", null); HUD.asking(false); }
    try { root.remove(); callout.remove(); readBox.remove(); readButton.remove(); } catch {}
  }
  return {
    update, pulse, signal, answer, note, teach, retire, goalDone, goalCount, setVerb, setTrust, setFoot, safety,
    dareCount, dareDone, get dareOpen() { return dareOpen(); },
    // "waiting" covers the couple of seconds between the hold and the offer:
    // a realm must not let the thing the dare needs be used up in them.
    get dareState() { return !dare ? "none" : dare.done ? "done" : dareOpen() ? "open" : "waiting"; },
    cancelRead: closeRead, endReadResult, setExpect: nameThePrediction,
    goalOpen: (id) => { const g = goals.find((x) => x.id === id); return !!g && !g.done; },
    target: () => alarm, holdPolicy, evidence, dispose,
    get engaged() { return engaged; }, get alarm() { return alarm; },
    get reading() { return !!readOpen || readResultT > 0; },
    get readOpen() { return !!readOpen; }, get settled() { return settledLatched; },
    get readId() { return readOpen ? readOpen.id : null; },
    get stars() { return starsDone(); }, get starsTotal() { return goals.length; },
    // Did the alarm genuinely come down (or, measured, never rise far enough
    // to need to)? A peak of 0 read off a grounding-drained value is neither.
    get everSettled() { return everSettled || calmMeasured(); },
  };
}

export { makeDogCoach, makeCreatureCoach };
