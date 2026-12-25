// The coach every realm runs on: the player's own fear ratings, read-the-moment
// questions and trial stars (makeDogCoach / makeCreatureCoach). It decides WHAT
// is worth saying or offering now; src/app/hud.js decides how one thing at a
// time is shown. The goals and the ratings are in the lantern panel, a goal's
// button comes up when it can be done, a question about the moment waits behind
// one small button, and lines share the message lane. Only the fear scale ("how
// scared are you right now?") opens itself, at the edge of the room: twice a
// trial, now and then once more.

import { active } from "./live.js";

// =============================================================================
// ---------- The coach: the fear scale, the trial card, reading the moment -----
// =============================================================================
//   • how scared the player is comes from ONE place: what they tap, 0 to 10.
//     The game can't see it. This file used to model an "alarm" from distance
//     and time, draw it as "your alarm" and say it had settled: a number the
//     player never gave, praised as theirs. What they rate now finishes the
//     trial, draws the chart and writes every line about how it went;
//   • no number is the right one. A star is for staying and saying it twice,
//     whatever was tapped, and a high last number never holds anyone back for
//     long (see holdPolicy);
//   • the scene's INTENSITY — closeness, size, sudden events, wearing off as
//     time passes — is still modelled here. It drives the light, the sound, the
//     traveler's body and the animal through PhobiaFear. It is about the scene:
//     never show it, log it or speak of it as what the player feels;
//   • the trial card — what this trial asks, ticked off as it happens;
//   • reading the moment — the scene reports real body language as it plays and
//     the player names it (relaxed / alert / uneasy). Telling "alert" from
//     "attack" is a core part of treating this fear, and it turns time near
//     the dog into attention ON the dog instead of waiting it out;
//   • the evidence — what the dog actually did, for the reality check against
//     the player's own prediction once the trial is over.
// The same coach runs every realm; what differs is the KIT (see creatureKit in
// the classic script): the body-language catalogue and read classes, the feared
// outcomes, and the teaching lines that name the animal. `dogName` is the name
// used in sentences ("the spider" for creatures with no name); `title`
// (optional) is what the card's footer shows.
function makeDogCoach(opts) { return makeCreatureCoach(Object.assign({ kit: creatureKit("dogs") }, opts)); }
function makeCreatureCoach(opts) {
  // Eleven numbers, one tap: in the lantern panel, and on the scale (openAsk).
  const fearNums = (cls) => Array.from({ length: 11 }, (_, v) =>
    `<button type="button" class="${cls}" data-v="${v}" style="--c:${window.sudsColor(v)}">${window.fnum(v)}</button>`).join("");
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
  // only the moments that matter now (an escape, a rating that moved) speak.
  const replay = (() => {
    try {
      const m = /#\/(\w+)\/exposure\/(\d+)/.exec(location.hash || "");
      return !!(m && typeof getProgress === "function" && (getProgress(m[1]).highestCompleted ?? -1) >= +m[2]);
    } catch { return false; }
  })();

  // ---------------- the scene's intensity (never the player's fear) ----------------
  let h = 1;                 // 1 = fresh, wears down toward hFloor while you stay
  let maxTonic = 0;          // the closest/most intense ground reached so far
  let tonic = 0, phasic = 0; // standing trigger vs decaying spikes
  const evN = {};            // per-kind event counts (barks land softer each time)
  let alarm = 0;             // what we hand PhobiaFear (0..100 target)
  let clock = 0;
  let engaged = false, everEngaged = false, engagedSec = 0;
  const distHist = [];       // [t, x, z, dist] for escape detection
  let lastEscapeT = -99;
  // Grounding (Esc) drains PhobiaFear toward 0 — the panic stop — and the
  // trial stands still around it.
  let wasGrounding = false, groundEndT = -99;

  // ---------------- the player's ratings ----------------
  // felt: { t: scene seconds, v: 0..10, c: clock, esc: step-backs so far }.
  const felt = [];
  const topFelt = () => felt.reduce((a, f) => (a && a.v >= f.v ? a : f), null);
  const lastFelt = () => felt[felt.length - 1] || null;
  const checkedIn = () => felt.length >= 2;
  // Quiet enough, by their own numbers, to finish on time: low, or half of
  // the highest they gave.
  const eased = () => checkedIn() && lastFelt().v <= Math.max(3, topFelt().v * 0.5);

  // ---------------- evidence ----------------
  const ev = {
    level: o.levelIdx, dog: o.dogName, barks: 0, ranAtYou: 0, cameClose: 0, minDist: Infinity,
    jumped: 0, bit: 0, stareSec: 0, escapes: 0, reads: 0, readsRight: 0,
    signals: [], engagedSec: 0, newGround: 0, marks: [], kinds: {}, notes: {},
  };

  // ---------------- DOM ----------------
  const stage = o.stage;
  const HUD = window.TrialHud;
  const hudEl = HUD && HUD.el;
  const root = document.createElement("div");
  root.className = "dog-coach";
  root.innerHTML = `
    <ul class="dc-goals" aria-label="${esc(t("dc.goalsAria", "This trial"))}"></ul>
    <div class="dc-felt">
      <div class="dc-head"><span class="dc-title">${t("dc.felt", "Your fear, as you rate it")}</span><b class="dc-word"></b></div>
      <div class="dc-chart"></div>
      <div class="fear-chips" role="group" aria-label="${esc(t("dc.askQ", "How scared are you right now?"))}">${fearNums("fear-chip fc")}</div>
      <div class="fc-ends"><span>${t("scale.calm", "0 calm")}</span><span>${t("scale.panic", "10 panic")}</span></div>
      <div class="dc-foot"><span class="dc-dog">${esc(o.title || o.dogName)}</span><span class="dc-trust" title="${esc(t("dc.trustTip", "How well you two know each other"))}"></span></div>
    </div>`;
  const wordEl = root.querySelector(".dc-word");
  const chartEl = root.querySelector(".dc-chart");
  const goalsEl = root.querySelector(".dc-goals");
  const trustEl = root.querySelector(".dc-trust");
  root.querySelectorAll(".fear-chip").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); rate(+b.dataset.v); }));
  const callout = document.createElement("div");
  callout.className = "dc-callout";
  callout.setAttribute("role", "status"); callout.setAttribute("aria-live", "polite");
  const readBox = document.createElement("div");
  readBox.className = "dc-read";
  // A question about the moment never opens itself: this button comes up in the
  // action spot, stays a while, and goes. (The fear scale does: see openAsk.)
  const readButton = document.createElement("button");
  readButton.type = "button";
  readButton.className = "dc-read-offer";
  readButton.innerHTML = `<span class="cmd-icon">${HUD ? HUD.icon("eye") : "👁"}</span><span>${esc(K.place ? t("dc.askPlace", "What was that?") : tf("dc.askDog", "What is {dog} doing?", { dog: o.dogName }))}</span>${o.coarse ? "" : ` <kbd class="cmd-key">J</kbd>`}`;
  if (!o.coarse) readButton.setAttribute("aria-keyshortcuts", "J");
  readButton.hidden = true;
  readButton.addEventListener("click", (e) => { e.stopPropagation(); openRead(); });
  const scale = document.createElement("div");
  scale.className = "dc-scale";
  scale.innerHTML = `
    <div class="ds-head"><p class="ds-q" role="status"></p><button type="button" class="ds-x" aria-label="${esc(t("dc.readSkip", "Skip"))}">✕</button></div>
    <div class="ds-row" role="group" aria-label="${esc(t("dc.askQ", "How scared are you right now?"))}">${fearNums("ds-n")}<span class="ds-end top" aria-hidden="true">${t("scale.panicW", "panic")}</span><span class="ds-end low" aria-hidden="true">${t("scale.calmW", "calm")}</span><b class="ds-big" aria-hidden="true"></b></div>`;
  if (hudEl) {
    hudEl.querySelector(".hs-coach").appendChild(root);
    hudEl.querySelector(".hud-act").appendChild(readButton);
    hudEl.appendChild(readBox);
    hudEl.appendChild(scale);
  }
  if (stage) stage.appendChild(callout);
  const onSheet = () => drawFelt();
  window.addEventListener("hud-sheet", onSheet);

  // ---------------- goals = the trial's stars ----------------
  // Every trial asks three things — this rung's skill, reading the moment,
  // staying and saying twice how scared you are — and each one met is a star.
  // Stars only ever reward approach and attention (never speed, never a low
  // rating: a 9 and a 9 earn the same star as a 9 and a 2), and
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
  let upGoal = null, readyT = 0, awayT = 0, shownFor = null, stuckT = 0, reminded = 0, beginT = 0, begun = 0, wasX = 0, wasZ = 0;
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
    if (!due || (HUD && (HUD.open || HUD.resting)) || asking() || readOpen || readResultT > 0) return;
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
  // What the held card says is what they told us, never a guess.
  function heldLine() {
    const top = topFelt(), last = lastFelt();
    if (last && top.v - last.v >= 2 && ev.escapes === top.esc) return tf("hud.cameDown", "<b>You said {a}, then {b}.</b> It came down while you stayed.", { a: window.fnum(top.v), b: window.fnum(last.v) });
    if (last && last.v >= 5) return t("hud.stayedLoud", "<b>It was still loud, and you stayed.</b> That counts just as much.");
    return t("hud.stayed", "<b>You stayed.</b> That is the whole of it.");
  }
  function raiseHeld() {
    const L = lane();
    if (L && !L.claim("read", 20000, null)) return;
    const star = goals.find((g) => !g.done && isSkill(g)) || goals.find((g) => !g.done);
    const more = star || dare;
    const ok = HUD.held({
      stars: goals.map((g) => g.done),
      text: heldLine(),
      moreLabel: star ? (goals.filter((g) => !g.done).length > 1 ? t("hud.starsOpen", "Stay for another star") : t("hud.starOpen", "Stay for the last star")) : t("dc.dare", "One step further"),
      more: more ? esc(more.text) : "",
      onClose: (chosen) => {
        const L2 = lane(); if (L2) L2.release("read");
        shownFor = null;                    // the goal's line and button come up again
        if (chosen && more && more.id === "settle") askForced = true;
        else if (chosen && !(more && more.verb)) nudge("goal", goalLine(more), 5200);
      },
    });
    if (!ok) { if (L) L.release("read"); return; }
    heldShown = true;
    retireStale();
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
  // `urgent` beats (you just escaped; you rated it lower) are about THIS
  // moment — they jump the queue and cut the current tip short rather
  // than landing fifteen seconds late behind it.
  // A later beat makes earlier ones stale: "you said 7, now 4" retires a
  // still-queued "that's your alarm…".
  const SUPERSEDES = { fall: ["rise"], loud: ["rise"] };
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
      // that only just went up (two lines of praise, the first lost). It
      // goes next.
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
  // The hold is met: the lessons on the way there are old news.
  function retireStale() {
    for (const k of ["rise", "fall", "loud", "newGround", "tip"]) retire(k);
  }
  // An escape (stepping back, the door, the ball) makes pending praise for
  // staying wrong, and being urgent it jumped ahead of the escape lesson
  // itself. Drop a queued one and cut one short that's on screen.
  function retireStayPraise() {
    const stay = ["fall", "loud"];
    calloutQueue = calloutQueue.filter((c) => !stay.includes(c.key));
    if (calloutCur && stay.includes(calloutCur.key) && calloutT > 0.4) calloutT = 0.4;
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
    if (!calloutQueue.length || asking() || readOpen || readResultT > 0) return;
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
      teach("prediction", tf("dc.tExpect", "You said: <b>“{f}”</b>. See what happens.",
        { f: esc(K.fearText(o.expect.fear)) }), 6500);
    } catch {}
  }
  if (o.expect && o.expect.fear) nameThePrediction(o.expect);

  // ---------------- reading the dog ----------------
  let readOpen = null;       // { id, until }
  let readOffer = null;      // { id, until }
  let readWanted = false;    // tapped while a safety line was up: it opens when that clears
  // seconds before the first prompt may appear. A traveler's first trial
  // ever gets room to look around and take a step before the quiz starts.
  let readCooldown = (o.novice != null ? o.novice : window.__lwNovice) ? 16 : 6;
  let readResultT = 0;
  const readStarDone = () => { const g = goals.find((x) => x.id === "read"); return !g || g.done; };
  function signal(id, s = {}) {
    // (A fear question that is due goes first: reads kept coming in ahead of it.)
    if (!K.signals[id] || readStarDone() || readOffer || readOpen || asking() || askDueAt || readResultT > 0 || readCooldown > 0) return false;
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
    readOffer = null; readWanted = false; readButton.classList.remove("busy");
    readButton.hidden = true;
    if (HUD) HUD.want("read", null);
  }
  function hideRead() { readBox.classList.remove("show", "result"); if (HUD) HUD.asking(false); }
  const warning = (L) => !!L && L.busy("safety") && L.kind === "safety" && L.upFor < 1500;
  function openRead() {
    if (!readOffer || readStarDone()) return;
    if (asking()) closeAsk(true);          // (one question at a time: the one they tapped)
    if (stage?.classList.contains("breathing") || window.PhobiaFear?.isGrounding?.()) return;
    const L = lane();
    // A tap is never lost, and never seems to be: a safety line that has only
    // just come up gets a second and a half to be read, then makes way.
    if (warning(L)) { readWanted = true; readButton.classList.add("busy"); readOffer.until = Math.max(readOffer.until, clock + 12); return; }
    const openFor = o.coarse ? 14 : 12;
    if (L && !L.claim("read", (openFor + 4) * 1000, null)) return;
    const { id } = readOffer;
    clearReadOffer();
    readOpen = { id, until: clock + openFor };
    readBox.innerHTML = `
      <div class="dc-read-q">${tf(K.readQKey || "dc.readQ", K.readQ || "<b>{dog}</b>: {look}. How is it feeling?", { dog: esc(o.title || o.dogName), look: esc(K.place ? (() => { const l = K.signalText(id, "look"); return l.charAt(0).toUpperCase() + l.slice(1); })() : K.signalText(id, "look")) })}</div>
      <div class="dc-read-opts">${Object.keys(K.classes).map((c) =>
        `<button type="button" class="dc-opt dc-${K.classes[c].tone || c}" data-c="${c}"><span class="dc-dot">${K.classes[c].dot}</span><span>${esc(K.classLabel(c))}</span>${o.coarse ? "" : ` <kbd>${K.classes[c].key}</kbd>`}</button>`).join("")}</div>
      <button type="button" class="dc-read-skip" aria-label="${esc(t("dc.readSkip", "Skip"))}">✕</button>`;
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
    // Reading it right takes the edge off the scene: a "give space" signal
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
    // The answer is a line of words, like any other: the walking and the tools
    // are back at once. It stays long enough to read.
    readBox.classList.add("result");
    if (HUD) HUD.asking(false);
    readResultT = Math.max(3, Math.min(6, 1.4 + readBox.textContent.trim().split(/\s+/).length * 0.2));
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
    if (askOpen && /^[0-9]$/.test(e.key)) {
      e.preventDefault();
      // 1 then 0 is ten: a 1 waits a moment for it.
      if (e.key === "1") { askOne = 0.6; return; }
      rate(e.key === "0" && askOne > 0 ? 10 : +e.key);
      return;
    }
    if (!readOpen) return;
    const k = e.key;
    const cls = Object.keys(K.classes).find((c) => K.classes[c].key === k);
    if (cls) { e.preventDefault(); answer(cls); }
  }
  window.addEventListener("keydown", onKey);

  function mark(kind) {
    ev.marks.push({ t: +clock.toFixed(1), kind });
    if (ev.marks.length > 200) ev.marks.shift();
  }

  // ---------------- the fear scale ----------------
  // "How scared are you right now?": 0 to 10 in a slim column at the edge of
  // the room, above the hand. One tap answers it. Nothing stops for it: you can
  // walk, look, and use what is offered beside it. It comes once just after the
  // exposure begins, once when the time asked for is up, and now and then while
  // the player says it is still loud. It folds itself away if nobody answers,
  // and after two of those it stops asking: the numbers are always in the
  // lantern panel.
  let askOpen = null;        // { until }
  let askFlashT = 0;         // the tapped number stays lit a moment
  let askOne = 0;            // a "1" typed, waiting to be 10
  let asked = false, askedAtHold = false, askForced = false;
  // The gap to the next question and the wait for a good moment are told in
  // real seconds, like the hold: `clock` runs slow when frames do, and on a
  // slow phone the hold used to be over before the second question came.
  let ignored = 0, askDueAt = 0, lastAskEnd = -99;
  const real = () => performance.now() / 1000;
  let moveV = 0, lastPX = null, lastPZ = 0;
  let fell = false;          // they rated it lower than before, without leaving
  let lastHoldSec = 0;       // the hold timer's own credited seconds (wall clock)
  const asking = () => !!askOpen || askFlashT > 0;
  const canRate = () => engaged || (everEngaged && !!window.__rungHoldComplete);
  const nums = [...scale.querySelectorAll(".ds-n")], numRow = scale.querySelector(".ds-row"), bigNum = scale.querySelector(".ds-big");
  const lightNum = (cls, v) => nums.forEach((b) => b.classList.toggle(cls, +b.dataset.v === v));
  function openAsk() {
    // (One thing to read at a time: it takes its turn among the lines.)
    const L = lane();
    if (L && !L.claim("scale", 90000, () => { if (askOpen) closeAsk(true); })) return false;
    asked = true; askForced = false; askDueAt = 0; askOne = 0;
    // (A first question that comes late is still the first: the second is owed.)
    if (lastHoldSec >= o.minHold && felt.length) askedAtHold = true;
    askOpen = { until: clock + 15 };
    scale.querySelector(".ds-q").innerHTML = `<b>${t("dc.askQ", "How scared are you right now?")}</b>${felt.length ? "" : ` <small>${t("dc.askAny", "Any number is right.")}</small>`}`;
    lightNum("on", null);
    scale.classList.add("show");
    if (HUD) HUD.scale(true);
    try { if (window.PhobiaFX && window.PhobiaFX.haptic) window.PhobiaFX.haptic(8); } catch {}
    return true;
  }
  // `again`: the moment took it away (the grounding exercise, a step out), not
  // the player. It counts as never asked.
  function closeAsk(again = false) {
    if (!asking()) return false;
    if (again && askOpen) { if (askedAtHold) askedAtHold = false; else if (!felt.length) asked = false; }
    askOpen = null; askFlashT = 0; askOne = 0; lastAskEnd = real();
    const L = lane(); if (L) L.release("scale");
    endSlide();
    scale.classList.remove("show");
    if (HUD) HUD.scale(false);
    readCooldown = Math.max(readCooldown, 3);
    return true;
  }
  // A thumb is wider than a number. Press anywhere on the column and the number
  // under it shows large beside the thumb; slide to the one you mean and let
  // go. Slide right off it, and nothing is said.
  let slide = null, slidAt = -1e9;
  function numAt(e) {
    const a = nums[0].getBoundingClientRect(), b = nums[10].getBoundingClientRect();
    const ax = a.left + a.width / 2, ay = a.top + a.height / 2, dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay;
    const L2 = dx * dx + dy * dy; if (!L2) return null;
    const px = e.clientX - ax, py = e.clientY - ay;
    if (Math.abs(px * dy - py * dx) / Math.sqrt(L2) > 96) return null;
    return Math.max(0, Math.min(10, Math.round((px * dx + py * dy) / L2 * 10)));
  }
  function slideTo(v) {
    if (!slide || slide.v === v) return;
    slide.v = v;
    lightNum("at", v);
    bigNum.textContent = v == null ? "" : window.fnum(v);
    if (v != null) { bigNum.style.setProperty("--v", v); bigNum.style.setProperty("--c", window.sudsColor(v)); }
    try { if (v != null && window.PhobiaFX && window.PhobiaFX.haptic) window.PhobiaFX.haptic(4); } catch {}
  }
  function endSlide() { if (slide) slideTo(null); slide = null; }
  numRow.addEventListener("pointerdown", (e) => {
    // (A headset's press has no place on the page: its click answers, below.)
    if (!askOpen || slide || e.button > 0 || !e.isTrusted) return;
    e.stopPropagation(); e.preventDefault();
    slide = { id: e.pointerId, v: undefined };
    try { numRow.setPointerCapture(e.pointerId); } catch {}
    slideTo(numAt(e));
  });
  numRow.addEventListener("pointermove", (e) => { if (slide && slide.id === e.pointerId) slideTo(numAt(e)); });
  numRow.addEventListener("pointerup", (e) => {
    if (!slide || slide.id !== e.pointerId) return;
    slidAt = performance.now();
    const v = numAt(e);
    endSlide();
    if (askOpen && v != null) rate(v);
  });
  numRow.addEventListener("pointercancel", endSlide);
  // Enter or Space on a number, and a headset's board. (The click that follows
  // a finger has been answered already.)
  numRow.addEventListener("click", (e) => {
    const b = e.target.closest(".ds-n");
    e.stopPropagation();
    if (b && askOpen && performance.now() - slidAt > 500) rate(+b.dataset.v);
  });
  scale.querySelector(".ds-x").addEventListener("click", (e) => { e.stopPropagation(); ignored++; closeAsk(); });
  function rate(v) {
    v = Math.max(0, Math.min(10, Math.round(+v)));
    if (!canRate() || !Number.isFinite(v)) return false;
    const prev = lastFelt();
    // Another tap straight after, unasked, is a correction, not a second
    // reading. (An answer to a question is always a reading of its own.)
    const fix = !askOpen && !!prev && clock - prev.c < 5;
    if (fix) prev.v = v; else felt.push({ t: +clock.toFixed(1), v, c: clock, esc: ev.escapes });
    ignored = 0; askForced = false; lastAskEnd = real();
    if (askOpen) {
      askOpen = null; askOne = 0; askFlashT = 0.45;
      const L = lane(); if (L) L.release("scale");      // (what is said back can come at once)
      lightNum("on", v);
    }
    drawFelt();
    const g = goals.find((x) => x.id === "settle");
    if (g && !g.done) { g.n = Math.min(g.need, felt.length); renderGoals(); }
    try { if (window.PhobiaFX && window.PhobiaFX.haptic) window.PhobiaFX.haptic(8); } catch {}
    // What we say back is about the numbers they gave. (When this one finishes
    // the trial, the held card says it.)
    if (window.__rungHoldComplete || (lastHoldSec >= o.minHold && eased())) return true;
    const top = topFelt();
    // Very high, and the safety check says why that may matter: that first.
    const care = window.PhobiaCare ? window.PhobiaCare.lineAt(v) : "";
    if (care && teach("care", care, 6500, true)) return true;
    if (felt.length === 1) {
      if (v >= 4 || K.key === "needles") riseLesson();
    } else if (top.v - v >= 2 && ev.escapes === top.esc) {
      fell = true;
      teach("fall", tf("dc.tFell", "You said <b>{a}</b>, now <b>{b}</b>. You didn't escape. You stayed.", { a: window.fnum(top.v), b: window.fnum(v) }), 5500, true);
    } else if (v >= 4 && !fix) teach("loud", t("dc.tLoud", "Still loud, and you're still here. <b>That counts too.</b>"), 5000, true);
    return true;
  }
  const riseLesson = () => teach("rise", K.texts.rise ? K.texts.rise() : t("dc.tRise2",
    "That's your alarm doing its job: <b>loud, not necessarily right</b>. Just stay."), 6000);
  // Is it time to ask, and is this a moment anyone could answer in?
  function offerAsk(dt, s, grounding) {
    if (askOne > 0) { askOne -= dt; if (askOne <= 0 && askOpen) rate(1); }
    if (askFlashT > 0) { askFlashT -= dt; if (askFlashT <= 0) { askFlashT = 0.001; closeAsk(); } return; }
    const resting = !!(stage && stage.classList.contains("breathing"));
    if (askOpen) {
      // It waits under anything that covers it, and for a thumb still choosing.
      if (resting || slide || (HUD && (HUD.open || HUD.resting || HUD.asked))) askOpen.until += dt;
      if (clock > askOpen.until) { ignored++; closeAsk(); }
      return;
    }
    const due = askForced ? canRate()
      : window.__rungHoldComplete || !engaged || ignored >= 2 ? false
      : !asked && !felt.length ? engagedSec > 3
      : lastHoldSec >= o.minHold && !eased() && real() - lastAskEnd > (askedAtHold ? 20 : felt.length || ignored ? 8 : 4);
    if (!due) { askDueAt = 0; return; }
    if (!askDueAt) askDueAt = real();
    const L = lane();
    if (!HUD || HUD.open || HUD.resting || HUD.pressing || grounding || resting || groundQuietT > 0
        || readOpen || readResultT > 0 || s.exposureBlocked || (L && L.busy("safety"))
        || document.querySelector(".hud-held.show, .tour-overlay:not(.dismiss), .countdown")) return;
    // Better between things than on top of them: while a line is up, while
    // you're walking or choosing, or the creature is about to spring, it
    // waits — a little.
    const waited = real() - askDueAt;
    if (waited < 6.5 && L && L.busy("prompt")) return;
    if (waited < 4) {
      let calmBeat = true;
      try { calmBeat = !window.__holdCelebrationGate || !!window.__holdCelebrationGate(); } catch {}
      if (!calmBeat || readOffer || moveV > 0.35) return;
    }
    openAsk();
  }
  // The lantern panel's half: the last number, all of them on a line, and the
  // same row to tap at any time.
  function drawFelt() {
    const last = lastFelt();
    wordEl.textContent = last ? tf("dc.feltOf", "{n} of 10", { n: window.fnum(last.v) }) : t("dc.feltNone", "not rated yet");
    root.querySelectorAll(".fear-chip").forEach((b) => {
      b.classList.toggle("on", !!last && +b.dataset.v === last.v);
      b.disabled = !canRate();
    });
    chartEl.innerHTML = felt.length > 1 ? window.feltChart(felt, { W: Math.max(220, chartEl.clientWidth || 300), H: 74, dur: clock }) : "";
  }

  // ---------------- hold policy ----------------
  // Time does most of it, the player's own numbers the rest. Two ratings and
  // the last one low, or half of the highest: done on time. Still loud: stay a
  // little longer, and done anyway. Not rating at all only takes a little
  // longer too (rated once, it waits for the second question). Nobody is told
  // that a low number ends it: it isn't a password.
  const LIMIT = () => (checkedIn() || (felt.length && !askedAtHold && ignored < 2) ? 2.4 : 1.6);
  let shown = 0;
  const holdPolicy = {
    engaged: () => engaged,
    ready: (sec, minHold) => {
      lastHoldSec = sec;
      if (sec < minHold) return false;
      if (eased()) return true;
      return sec >= minHold * LIMIT() && (!askOpen || sec >= minHold * 2.4);
    },
    label: (sec, minHold, eng, ready) => {
      const zone = o.inZoneDist.toFixed(1).replace(/\.0$/, "");
      const HT = o.holdText || K.holdText;   // place realms word it by place (a rung may word its own)
      if (!everEngaged) return { label: HT ? HT.begin() : tf("dc.hBegin", "Walk within {m} m of {dog} to begin, at your pace", { m: zone, dog: o.dogName }), pill: t("dc.pWalk", "walk in") };
      if (!eng) return { label: HT ? HT.back() : tf("dc.hBack", "Paused — come back within {m} m of {dog} to carry on", { m: zone, dog: o.dogName }), pill: t("dc.pPaused", "paused") };
      if (sec < minHold) return { label: HT ? tf("dc.hStayPlace", "{s} / {n}s · just stay", { s: sec, n: minHold }) : tf("dc.hStay", "{s} / {n}s with {dog} · just stay", { s: sec, n: minHold, dog: o.dogName }), pill: `${window.fnum(sec)}/${window.fsecs(minHold)}` };
      if (!ready) return { label: t("dc.hLonger", "Stay a little longer. It's fine if it's still loud."), pill: t("dc.pLonger", "a little longer") };
      return null;
    },
    progress: (sec, minHold) => {
      const tp = Math.min(1, sec / minHold) * 0.72;
      if (sec < minHold) return tp;
      const top = topFelt(), over = (sec - minHold) / (minHold * (LIMIT() - 1));
      const down = checkedIn() && top.v > 0 ? (top.v - lastFelt().v) / (top.v * 0.5) : 0;
      // (The lantern never empties: a second, higher number adds time.)
      return shown = Math.max(shown, 0.72 + 0.28 * (eased() ? 1 : Math.max(0, Math.min(1, Math.max(over, down)))));
    },
  };

  // ---------------- per-frame ----------------
  // s: { dist, gaze (0..1), dogToward (m/s the dog closes on you), playerSpeed,
  //      onScreen, dogGazing, trust, exposureBlocked }
  function update(dt, s) {
    const d = Math.min(0.1, dt || 0.016);
    clock += d;
    if (readCooldown > 0) readCooldown -= d;
    if (readWanted && readOffer && !warning(lane())) openRead();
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
        if (fell) teach("newGround", K.texts.newGround ? K.texts.newGround() : t("dc.tNewGround2",
          "Closer can set it off again. That isn't going backwards, it's new ground."), 6000);
      }
      h = Math.min(1, h + jump);
      maxTonic = base;
    }
    const exposed = tonic > 0.1;
    if (exposed) h -= (h - o.hFloor) * (d / o.tau);          // the scene eases while you stay
    else h += (1 - h) * (d / 120);                         // slow drift back while away
    phasic -= phasic * d * 0.42;                           // spikes decay (~2.4 s)
    alarm = Math.max(0, Math.min(100, (tonic * h + phasic) * 100));

    // engagement (the hold's definition of being IN the exposure)
    // Hysteresis: in at the zone line, out only a step past it, so a dog
    // pacing at the edge doesn't flicker the hold between "paused" and not.
    // A dog sent after a ball or a treat is away on YOUR errand: you were
    // told to stay put, so the hold doesn't pause ("come back within 3 m")
    // while it runs it back.
    engaged = !s.exposureBlocked && (engaged ? (dist < o.inZoneDist + 0.6 || !!s.dogAway) : dist < o.inZoneDist);
    if (engaged) {
      engagedSec += d;
      // (Read by the engine's "walk closer" hint: once the exposure has
      // begun — you walked in, or the creature came to you — it retires.)
      if (!everEngaged && stage) { try { stage.dataset.engaged = "1"; } catch {} }
      everEngaged = true;
    }
    // The scene's intensity as it plays now, eased by PhobiaFear.
    const cur = window.PhobiaFear ? window.PhobiaFear.get() : alarm;
    const grounding = !!(window.PhobiaFear && window.PhobiaFear.isGrounding && window.PhobiaFear.isGrounding());
    // A question under the exercise is hidden by CSS but still answerable
    // by key: close it quietly — the next one comes after.
    if (grounding && !wasGrounding) { closeRead(); closeAsk(true); }
    if (!grounding && wasGrounding) {
      groundEndT = clock;
      // A breath before the next question, too (not a quiz the instant the
      // exercise ends).
      readCooldown = Math.max(readCooldown, 3);
      lastAskEnd = real();
    }
    wasGrounding = grounding;
    const rested = !grounding && clock - groundEndT > 3;
    ev.engagedSec = Math.round(engagedSec);
    if (dist < ev.minDist) ev.minDist = dist;
    if (s.dogGazing && dist < 5) ev.stareSec += d;

    // Your own movement over the last moments (+ = away from the animal):
    // the escape test below. How fast you're moving at all: the scale waits
    // until you stand still.
    if (s.px != null) {
      if (lastPX != null) moveV += (Math.min(6, Math.hypot(s.px - lastPX, s.pz - lastPZ) / Math.max(d, 1e-3)) - moveV) * Math.min(1, d * 5);
      lastPX = s.px; lastPZ = s.pz;
    }
    if (s.px != null) distHist.push([clock, s.px, s.pz, dist]);
    while (distHist.length && clock - distHist[0][0] > 1.6) distHist.shift();
    let backed = 0, d0 = dist;
    if (distHist.length && s.px != null && s.dogX != null) {
      const h0 = distHist[0];
      d0 = h0[3];
      const ux = s.px - s.dogX, uz = s.pz - s.dogZ, ul = Math.hypot(ux, uz) || 1;
      backed = ((s.px - h0[1]) * ux + (s.pz - h0[2]) * uz) / ul;   // + = moved away from the dog
    }

    // Stayed, and said twice how it was: the star, whatever the numbers.
    if (window.__rungHoldComplete && checkedIn()) goalDone("settle");

    // The hold is met: the one moment the trial speaks up (TrialHud.held) —
    // the stars, the way on, and what is still open if you'd like to stay: a
    // star first, else the dare. A breath after it lands, never over a
    // question or a creature mid-spring (the scene's own gate), and it folds
    // itself away.
    if (window.__rungHoldComplete && !heldShown && HUD) {
      heldWait += d;
      let calmBeat = true;
      try { calmBeat = !window.__holdCelebrationGate || !!window.__holdCelebrationGate(); } catch {}
      if (heldWait > 0.7 && rested && !asking() && !readOpen && readResultT <= 0 && !HUD.open && !HUD.pressing && (calmBeat || heldWait > 7)) raiseHeld();
    }

    // (The needle room's lesson is what to do if you go faint: it doesn't
    // wait for a number nobody tapped.)
    if (K.key === "needles" && engagedSec > 14 && !felt.length) riseLesson();

    // Escape: YOU backing off fast out of the zone while it was intense in
    // there — measured from your own movement (`backed`, above), so a dog
    // trotting away is not you escaping. Someone who just said 0, 1 or 2 is
    // only walking off.
    // (Once the hold is met, leaving is finishing — not an escape to teach.)
    if (everEngaged && !engaged && backed > 1.1 && d0 < o.inZoneDist + 0.8 && cur > 30 && !(lastFelt() && lastFelt().v <= 2) && clock - lastEscapeT > 6
        && !window.__rungHoldComplete) {
      lastEscapeT = clock;
      ev.escapes++;
      h = Math.min(1, h + 0.14);          // relief without learning: it'll be back
      closeRead(); closeAsk(true);        // a question about the moment you just left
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

    // read prompt lifetime
    if (readOpen) {
      if (stage && stage.classList.contains("breathing")) readOpen.until += d;   // the question waits out a breath
      if (clock > readOpen.until) closeRead();
    }
    if (readResultT > 0) { readResultT -= d; if (readResultT <= 0) { hideRead(); const L = lane(); if (L) L.release("read"); } }
    offerAsk(d, s, grounding);
    if (HUD && HUD.open && root.querySelector(".fear-chip").disabled === canRate()) drawFelt();
    offerGoal(d, grounding);
    // They have stopped before going in, and the opening line left with their
    // first step: how to begin, with the place in it. Stopping half-way is what
    // fear does, so it comes soon (it used to take 42 s), then twice more,
    // further apart.
    if (!everEngaged && !grounding && begun < 3) {
      const p = active && active.controls && active.controls.position, x = p ? p.x : 0, z = p ? p.z : 0;
      const walked = Math.hypot(x - wasX, z - wasZ) > 0.25 * d;
      wasX = x; wasZ = z;
      if (walked || introHintUp()) beginT = 0; else beginT += d;
      if (beginT > [10, 25, 45][begun]) { begun++; beginT = 0; const L = holdPolicy.label(0, o.minHold, false, false); if (L) nudge("goal", esc(L.label), 6000); }
    }
    // Once per device: what the lantern in the corner is.
    if (tipDue && engagedSec > 9 && !asking() && !readOpen && readResultT <= 0) {
      tipDue = false;
      try { if (localStorage.getItem("fobia.hudTip") !== "1") { teach("tip", t("hud.tip2", "Your lantern fills while you stay. Tap it to see what each star asks."), 6000); if (HUD) HUD.ping(); localStorage.setItem("fobia.hudTip", "1"); } } catch {}
    }
    pumpCallout(d, grounding, s.exposureBlocked);
    if (s.trust != null) setTrust(s.trust);
  }
  // Discrete spikes in the scene, softer per kind: the fifth bark lands at
  // about a third of the first. Scaled by distance so a bark across the room is less
  // than one at arm's length.
  function pulse(strength = 0.3, kind = "event", dist = null) {
    const n = evN[kind] = (evN[kind] || 0) + 1;
    const hab = 1 / (1 + 0.42 * (n - 1));
    const near = dist == null ? 1 : Math.max(0.35, Math.min(1, 1 - (dist - 1) / 7));
    phasic = Math.min(0.85, phasic + strength * 0.95 * hab * near);
    ev.kinds[kind] = (ev.kinds[kind] || 0) + 1;
    if (kind === "bark") ev.barks++;
    // The kit's repeating trigger (a bark, a dart, a hiss) is marked on the
    // chart, and the third one says out loud that it was the same one again.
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
    closeRead(); closeAsk(true);          // stale: the door/light/ball changed the moment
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
    out.felt = felt.map((f) => ({ t: f.t, v: f.v }));
    out.dur = Math.round(clock);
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
    if (HUD) { HUD.want("verb", null); HUD.want("read", null); HUD.asking(false); HUD.scale(false); }
    try { root.remove(); callout.remove(); readBox.remove(); readButton.remove(); scale.remove(); } catch {}
  }
  return {
    update, pulse, signal, answer, note, teach, retire, goalDone, goalCount, setVerb, setTrust, setFoot, safety,
    dareCount, dareDone, get dareOpen() { return dareOpen(); },
    // "waiting" covers the couple of seconds between the hold and the offer:
    // a realm must not let the thing the dare needs be used up in them.
    get dareState() { return !dare ? "none" : dare.done ? "done" : dareOpen() ? "open" : "waiting"; },
    cancelRead: () => { const a = closeAsk(true); return closeRead() || a; }, endReadResult, setExpect: nameThePrediction,
    goalOpen: (id) => { const g = goals.find((x) => x.id === id); return !!g && !g.done; },
    target: () => alarm, holdPolicy, evidence, dispose, rate,
    // `alarm` is the scene's intensity (0–100); `felt` is what the player said.
    get engaged() { return engaged; }, get alarm() { return alarm; },
    get felt() { return felt.map((f) => f.v); },
    get asking() { return !!askOpen; },
    // `reading`: a question or its answer is on screen. `readOpen`: one is
    // waiting for the player, the fear scale included (a realm keeps its next
    // readable moment for after it).
    get reading() { return !!readOpen || readResultT > 0; },
    get readOpen() { return !!readOpen || asking(); },
    get readId() { return readOpen ? readOpen.id : null; },
    get stars() { return starsDone(); }, get starsTotal() { return goals.length; },
  };
}

export { makeDogCoach, makeCreatureCoach };
