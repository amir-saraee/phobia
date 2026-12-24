// PhobiaExperiments — the in-scene experiments engine (small optional tests,
// their detectors, and the record of the ones finished).
// Classic script: index.html runs src/app/*.js in order, and they share one
// global scope — a top-level name here is visible to every later file.

"use strict";

// ---------- Exposure scene mount ----------
// ---------- Behavioral experiments ----------
// The gameplay was "stand near it while a timer fills" — waiting, not play.
// The clinical literature's answer and the game-design answer turn out to be
// the same feature: BEHAVIOURAL EXPERIMENTS. Pick a small test ("call him
// over", "look straight down for three breaths"), say whether you think you
// can do it, and try. It is also what gives a scene verbs and goals.
//
// Contract:
//  - Experiments are OPTIONAL bonus content. Rung completion stays the hold;
//    nothing here gates progress, and retreat never fails an experiment — the
//    run just quietly pauses until conditions resume.
//  - The question comes FIRST: a run arms once the traveller has said whether
//    they think they can. Doing it is the answer, and the only one: what the
//    animal or the place does in here is scripted, so it proves nothing about
//    the real one and is never written down as an outcome.
//  - Detection is passive, from signals the scenes already publish. The
//    module lives in the classic-script scope (needs t/awardCourage/state);
//    the 3D module scope feeds it plain numbers via window hooks:
//    begin()/frame()/signal()/end().
const PhobiaExperiments = (() => {
  // per-frame context assembled in frame(); detectors are tiny closures that
  // accumulate their own state and return progress 0..1.
  const near = (dist, sec) => (ctx, st, dt) => {
    if (ctx.dist != null && ctx.dist < dist) st.a = (st.a || 0) + dt;
    return (st.a || 0) / sec;
  };
  const gaze = (dist, sec) => (ctx, st, dt) => {
    if (ctx.dist != null && ctx.dist < dist && ctx.gazeDot > 0.72) st.a = (st.a || 0) + dt;
    return (st.a || 0) / sec;
  };
  const facingAway = (dist, sec) => (ctx, st, dt) => {
    if (ctx.dist != null && ctx.dist < dist && ctx.gazeDot < -0.25) st.a = (st.a || 0) + dt;
    return (st.a || 0) / sec;
  };
  const still = (sec) => (ctx, st, dt) => {
    st.a = ctx.speed < 0.12 ? (st.a || 0) + dt : 0;   // a step resets the stillness
    return (st.a || 0) / sec;
  };
  const endure = (sec) => (ctx, st, dt) => { st.a = (st.a || 0) + dt; return st.a / sec; };
  const traverse = (m) => (ctx, st, dt) => {
    st.a = (st.a || 0) + ctx.speed * dt;
    return st.a / m;
  };
  const pitchBelow = (rad, sec) => (ctx, st, dt) => {
    if (ctx.pitch < rad) st.a = (st.a || 0) + dt;
    return (st.a || 0) / sec;
  };
  const pitchCycles = (n) => (ctx, st, dt) => {
    st.phase = st.phase || "up";
    if (st.phase === "up" && ctx.pitch < -0.75) { st.phase = "down"; }
    else if (st.phase === "down" && ctx.pitch > -0.15) { st.phase = "up"; st.c = (st.c || 0) + 1; }
    return (st.c || 0) / n;
  };
  const onEvent = (name, n = 1) => (ctx, st) => {
    if (ctx.events.has(name)) st.c = (st.c || 0) + 1;
    return (st.c || 0) / n;
  };
  // event, then get the creature close within a window (the "he answered" test)
  const eventThenNear = (name, dist, windowSec) => (ctx, st, dt) => {
    if (ctx.events.has(name)) st.armedAt = ctx.elapsed;
    if (st.armedAt != null && ctx.elapsed - st.armedAt < windowSec
        && ctx.dist != null && ctx.dist < dist) return 1;
    return st.armedAt != null ? 0.35 : 0;
  };
  const contact = (sec) => (ctx, st, dt) => {
    if (ctx.landed > 0.55) st.a = (st.a || 0) + dt;
    return (st.a || 0) / sec;
  };
  const endureThreat = (sec, dist) => (ctx, st, dt) => {
    if (ctx.threat && ctx.dist != null && ctx.dist < dist) st.a = (st.a || 0) + dt;
    return (st.a || 0) / sec;
  };
  // Place realms have no creature to measure against: a run only advances
  // while the coach counts you IN the exposure (at the edge, in the dark,
  // door shut) — looking down from the middle of the roof doesn't count.
  const inZone = (f) => (ctx, st, dt) => {
    if (ctx.engaged) st.p = f(ctx, st, dt);
    return st.p || 0;
  };
  // The decks. minRung gates availability. Content stays English-with-keys like
  // the whispers; the chrome strings are t()'d at render. `predictions` are what
  // these tests used to ask (exp.<phobia>.<id>.p0–2): not offered any more, kept
  // so records made then still read in the player's language.
  const DECKS = {
    dogs: [
      { id: "watch", minRung: 0, title: "Watch him for 20 seconds", how: "Stay anywhere in the yard. Just keep him in view.",
        predictions: ["He'll come at me", "He'll mostly ignore me", "I won't manage 20s"],
        make: () => gaze(8, 20) },
      { id: "call", minRung: 1, maxRung: 3, title: "Call him over", how: "Press C (or the Call button), then hold your ground.",
        predictions: ["He'll rush and jump on me", "He'll trot over, easy", "He won't listen"],
        make: () => eventThenNear("dog.call", 2.6, 12) },
      { id: "bark", minRung: 2, title: "Stay through a bark", how: "When he barks, plant your feet and breathe out slow.",
        predictions: ["A bark means a bite is next", "It'll be loud but end", "I'll have to run"],
        make: () => onEvent("dog.barkEndured") },
      { id: "sniff", minRung: 2, maxRung: 3, title: "Let him sniff your fist", how: "Walk close, click him to offer your hand, then hold still a moment.",
        predictions: ["He'll snap at it", "He'll sniff and move on", "I'll pull back first"],
        make: () => contact(0.8) },
      { id: "back", minRung: 3, title: "Turn your back on him", how: "Within a few metres, face away and count five slow seconds.",
        predictions: ["He'll lunge the moment I turn", "Nothing will happen", "I won't be able to"],
        make: () => facingAway(4.5, 5) },
      { id: "toss", minRung: 1, title: "Make a sudden noise near him", how: "Take something off the side table and throw it — not at him.",
        predictions: ["The clatter will set him off", "He'll startle, then settle", "He won't even care"],
        make: () => onEvent("prop.landed") },
    ],
    spiders: [
      { id: "sight", minRung: 0, title: "Keep it in sight for 15 seconds", how: "Any distance. Watching IS the work.",
        predictions: ["It'll dart at me", "It'll mostly hold still", "I'll look away first"],
        make: () => gaze(6, 15) },
      { id: "close", minRung: 1, title: "Stand a step away", how: "Close the distance slowly. Ten seconds there.",
        predictions: ["It'll run up at me", "It'll freeze or retreat", "I'll step back first"],
        make: () => near(1.0, 10) },
      { id: "stillMove", minRung: 2, title: "Hold still while it moves", how: "When it stirs, don't step back. Six seconds.",
        predictions: ["Movement means it's coming for me", "It's just relocating", "I'll flinch away"],
        make: () => endureThreat(4, 2.5) },
      { id: "reach", minRung: 3, title: "Half a metre, six seconds", how: "The closest you've ever chosen to stand.",
        predictions: ["It'll jump the gap", "Nothing will change", "My nerve will break"],
        make: () => near(0.6, 6) },
    ],
    snakes: [
      { id: "tongue", minRung: 0, title: "Watch the tongue work", how: "Fifteen seconds. The flicker is smell, not threat.",
        predictions: ["Tongue out means a strike", "It's just tasting the air", "I'll back off first"],
        make: () => gaze(4.5, 15) },
      // Retired: it asked for steps towards a wild snake. Never offered; kept so
      // records made then still have their name.
      { id: "slow", retired: true, title: "Approach slowly",
        predictions: ["Any approach triggers it", "Slow reads as calm", "I'll rush and spook it"] },
      { id: "freeze", minRung: 1, title: "Stand still", how: "Twelve seconds, feet still, right where you are. Let the snake do any moving.",
        make: () => still(12) },
      { id: "rear", minRung: 2, title: "Stay through the rear-up", how: "If it rises, hold your distance — don't close, don't bolt.",
        predictions: ["Rearing means it will strike", "It's a warning that passes", "I'll run"],
        make: () => endureThreat(2.5, 4.5) },
      { id: "room", minRung: 3, title: "Two or three metres, and stay", how: "Ten seconds, eyes on it. Near enough to watch, far enough for you both.",
        predictions: ["It will cross the gap", "It will mind its own business", "I won't last ten"],
        make: () => gaze(3.2, 10) },
    ],
    heights: [
      { id: "down3", minRung: 0, title: "Look straight down, three breaths", how: "At the edge, tip your gaze all the way down and breathe.",
        predictions: ["I'll get pulled toward it", "It'll surge then settle", "I can't look down"],
        make: () => inZone(pitchBelow(-0.8, 8)) },
      { id: "cycles", minRung: 1, title: "Horizon, then down — three times", how: "Look far out, then straight down. Three round trips.",
        predictions: ["Each look down gets worse", "Each one gets easier", "I'll stop at one"],
        make: () => inZone(pitchCycles(3)) },
      { id: "stand", minRung: 2, title: "Stand still at the drop", how: "Twelve seconds, feet planted, no stepping back.",
        predictions: ["My legs will give", "Standing is just standing", "I'll retreat"],
        make: () => inZone(still(12)) },
    ],
    dark: [
      { id: "still20", minRung: 0, title: "Stand still in it", how: "Twenty seconds, no walking, hands down.",
        predictions: ["Something will use the dark", "It's the same room, unlit", "I'll bolt for the switch"],
        make: () => inZone(still(20)) },
      { id: "cross", minRung: 1, title: "Cross the dark without stopping", how: "Pick the far side and walk to it.",
        predictions: ["I'll walk into something", "I know this room", "I'll freeze halfway"],
        make: () => traverse(8) },
      { id: "stay", minRung: 2, title: "Give it a full minute", how: "Sixty seconds in the dark, spent however you like.",
        predictions: ["A minute is too long", "A minute is just a minute", "I'll count every second"],
        make: () => inZone(endure(60)) },
    ],
    enclosed: [
      { id: "still20", minRung: 0, title: "Be still in the small space", how: "Door shut, twenty seconds without moving. Notice the air keeps arriving.",
        predictions: ["The air will run short", "Air doesn't care about walls", "I'll need the door"],
        make: () => inZone(still(20)) },
      { id: "walk", minRung: 0, maxRung: 2, title: "Walk its full length", how: "Door shut, pace the space end to end, unhurried.",
        predictions: ["Moving will make it tighter", "It's bigger than it feels", "I'll cut it short"],
        make: () => inZone(traverse(6)) },
      { id: "rideTwice", minRung: 2, maxRung: 2, title: "Ride it twice", how: "Two rides, doors shut, one after the other.",
        predictions: ["It'll get stuck", "A lift is a lift", "Once will be enough"],
        make: () => onEvent("lift.arrive", 2) },
      { id: "stay", minRung: 1, title: "Give it a full minute", how: "Sixty seconds inside, door shut, at your own pace.",
        predictions: ["I'll be counting the walls", "It'll fade into background", "I'll leave early"],
        make: () => inZone(endure(60)) },
      { id: "scans", minRung: 4, title: "Stay in through two scans", how: "Lie still while the scanner knocks — twice, start to finish.",
        predictions: ["The noise will be too much", "It's loud, not dangerous", "I'll squeeze the ball"],
        make: () => onEvent("mri.scan", 2) },
    ],
    needles: [
      { id: "tense3", minRung: 0, title: "Tense it three times", how: "Use “Tense”: arms, legs and middle, until your face feels warm. Then ease off, and again.",
        predictions: ["It'll make me feel worse", "I'll feel warmer and steadier", "I'll feel nothing"],
        make: () => onEvent("needle.tense", 3) },
      { id: "watch", minRung: 2, title: "Watch instead of looking away", how: "Look straight at the needle, three separate times.",
        predictions: ["Each look will be worse", "Each look will be duller", "I'll look away"],
        make: () => onEvent("needle.look", 3) },
      { id: "stay", minRung: 0, title: "Give it a full minute", how: "Sixty seconds with it in the room, spent however you like.",
        predictions: ["I'll feel sick the whole time", "It'll come and go", "I'll leave early"],
        make: () => inZone(endure(60)) },
    ],
    flying: [
      { id: "takeoffs", minRung: 0, maxRung: 0, title: "See two of them off", how: "Stay at the window until two planes have left the ground.",
        predictions: ["One of them will do something wrong", "They'll just go", "I'll look away"],
        make: () => onEvent("plane.up", 2) },
      { id: "aisle", minRung: 1, maxRung: 1, title: "Walk the whole cabin", how: "Up the aisle and back, unhurried.",
        predictions: ["It'll close in on me", "It's a long room with seats", "I'll stop at row three"],
        make: () => inZone(traverse(14)) },
      { id: "sounds", minRung: 2, maxRung: 3, title: "Name three noises", how: "When you hear something odd, use “Name it”.",
        predictions: ["One of them will be bad news", "They'll all be ordinary", "I won't be able to tell"],
        make: () => onEvent("plane.sound", 3) },
      { id: "loose", minRung: 3, title: "Let go three times", how: "Open your hands on the armrest. Three separate times.",
        predictions: ["It'll feel like falling", "Nothing will change", "My hands won't open"],
        make: () => onEvent("plane.loose", 3) },
      { id: "minute", minRung: 1, title: "Give it a full minute", how: "Sixty seconds in the cabin, at your own pace.",
        predictions: ["The minute won't end", "A minute is just a minute", "I'll want the door"],
        make: () => inZone(endure(60)) },
    ],
    water: [
      { id: "still20", minRung: 0, maxRung: 2, title: "Stand still in it", how: "Twenty seconds in the water without moving your feet.",
        predictions: ["Something will touch me", "It's cold, and that's all", "I'll step out"],
        make: () => inZone(still(20)) },
      { id: "cycles", minRung: 1, maxRung: 2, title: "Far shore, then down — three times", how: "Look across the lake, then straight down into it. Three round trips.",
        predictions: ["Each look down gets worse", "Each one gets easier", "I'll stop at one"],
        make: () => inZone(pitchCycles(3)) },
      { id: "float", minRung: 3, title: "Let the water hold you, three times", how: "Lie back and let go. Three separate times.",
        predictions: ["I'll sink", "It'll hold me", "I won't let go"],
        make: () => onEvent("water.float", 3) },
      { id: "under", minRung: 4, title: "Put your face under, twice", how: "One breath out, under the surface, eyes open if you can.",
        predictions: ["I'll swallow water", "It'll be dark and quiet", "I'll come straight up"],
        make: () => onEvent("water.under", 2) },
      { id: "minute", minRung: 2, title: "Give it a full minute", how: "Sixty seconds in the water, spent however you like.",
        predictions: ["The cold will win", "The cold will fade", "I'll get out early"],
        make: () => inZone(endure(60)) },
    ],
  };

  // ---- evidence storage (per character, like worldsteps) ----
  function evidenceOf(phobiaKey) {
    const cs = activeCharSlice();
    if (!cs.evidence) cs.evidence = {};
    if (!Array.isArray(cs.evidence[phobiaKey])) cs.evidence[phobiaKey] = [];
    return cs.evidence[phobiaKey];
  }
  function evidenceCount() {
    const cs = activeCharSlice();
    return Object.values(cs.evidence || {}).reduce((s, a) => s + a.length, 0);
  }
  function addEvidence(phobiaKey, line) {
    const list = evidenceOf(phobiaKey);
    list.push(line);
    if (list.length > 120) list.splice(0, list.length - 120);
    saveState();
  }
  function doneBefore(phobiaKey, id) {
    return evidenceOf(phobiaKey).some((l) => l.id === id);
  }

  // ---- live session ----
  let S = null;          // { phobiaKey, levelIdx, panel, deck, run, els, elapsed, events, lastPos, shownAt }
  let lastSession = null; // summary viewComplete reads after unmount

  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }

  function begin(phobiaKey, levelIdx, stage) {
    end();
    // maxRung keeps out tests the rung makes impossible (no calling or
    // hand-offering the excited dog on the dogs' top rung).
    const deck = (DECKS[phobiaKey] || []).filter((x) => !x.retired && levelIdx >= x.minRung && (x.maxRung == null || levelIdx <= x.maxRung));
    if (!deck.length || !stage) return;
    // It lives in the lantern panel (src/app/hud.js): optional, so it's there
    // to be found and never in front of the scene.
    const panel = el("div", "exp-panel collapsed");
    panel.setAttribute("role", "group");
    panel.setAttribute("aria-label", t("exp.aria", "Optional experiments"));
    S = { phobiaKey, levelIdx, stage, panel, deck, run: null, elapsed: 0,
          events: new Set(), lastPos: null, results: [], startTs: Date.now() };
    lastSession = null;
    renderList();
    stage.appendChild(panel);
  }

  // Localized field lookup. Content keys follow the whisper convention —
  // exp.<phobia>.<id>.<title|how|p0|p1|p2> with the English inline as
  // fallback — so the decks read Persian in fa without forking the data.
  function xt(phobiaKey, x, field, fallback) {
    return t(`exp.${phobiaKey}.${x.id}.${field}`, fallback);
  }

  function renderList() {
    if (!S) return;
    const open = !S.panel.classList.contains("collapsed");
    S.panel.innerHTML = "";
    const head = el("button", "exp-head",
      `<span class="exp-t">${t("exp.head", "Experiments")}</span> <span class="exp-n">${open ? t("exp.optional", "optional · pick one") : S.deck.length}</span>`);
    head.type = "button";
    head.setAttribute("aria-expanded", open ? "true" : "false");
    head.addEventListener("click", () => { S.panel.classList.toggle("collapsed"); renderList(); const h = S && S.panel.querySelector(".exp-head"); if (h) h.focus({ preventScroll: true }); });
    S.panel.appendChild(head);
    if (!open) return;
    const list = el("div", "exp-list");
    S.deck.forEach((x) => {
      const done = doneBefore(S.phobiaKey, x.id) || S.results.some((r) => r.id === x.id);
      const b = el("button", "exp-item" + (done ? " done" : ""),
        `${done ? `<span class="exp-check">✓</span>` : ""}${escapeHtml(xt(S.phobiaKey, x, "title", x.title))}`);
      b.addEventListener("click", () => renderPick(x));
      list.appendChild(b);
    });
    S.panel.appendChild(list);
  }

  function renderPick(x) {
    if (!S) return;
    S.panel.classList.remove("collapsed");
    S.panel.innerHTML = "";
    const head = el("div", "exp-head", `<span class="exp-t">${escapeHtml(xt(S.phobiaKey, x, "title", x.title))}</span>`);
    S.panel.appendChild(head);
    const pick = el("div", "exp-pick",
      `<p class="exp-how">${escapeHtml(xt(S.phobiaKey, x, "how", x.how))}</p><p class="exp-q">${t("exp.canQ", "Do you think you can do it?")}</p>`);
    for (const can of ["yes", "part", "no"]) {
      const c = el("button", "exp-chip", canText(can));
      c.addEventListener("click", () => arm(x, can));
      pick.appendChild(c);
    }
    const back = el("button", "exp-cancel", t("exp.back", "back"));
    back.addEventListener("click", renderList);
    pick.appendChild(back);
    S.panel.appendChild(pick);
  }

  const canText = (v) => v === "yes" ? t("ans.yes", "Yes") : v === "no" ? t("exp.canNo", "I don't think so") : t("ti.notSure", "Not sure");
  function arm(x, can) {
    if (!S) return;
    S.run = { x, can, st: {}, tick: x.make(), progress: 0 };
    S.panel.innerHTML = "";
    S.panel.appendChild(el("div", "exp-head", `<span class="exp-t">${escapeHtml(xt(S.phobiaKey, x, "title", x.title))}</span>`));
    const run = el("div", "exp-run",
      `<p class="exp-how">${escapeHtml(xt(S.phobiaKey, x, "how", x.how))}</p><div class="exp-bar"><i></i></div>`);
    const cancel = el("button", "exp-cancel", t("exp.cancel", "stop this experiment"));
    cancel.addEventListener("click", () => { S.run = null; renderList(); });
    run.appendChild(cancel);
    S.panel.appendChild(run);
    S.barEl = S.panel.querySelector(".exp-bar i");
    // Back to the room to try it, with what to do in the message line.
    TrialHud.sheet(false);
    say(xt(S.phobiaKey, x, "how", x.how), 6500);
  }

  const say = (text, ms) => { try { window.PhobiaFX && window.PhobiaFX.contextPrompt && window.PhobiaFX.contextPrompt(text, ms, { urgent: true, ttl: 9000 }); } catch {} };

  function complete() {
    const { x, can } = S.run;
    S.run = null;
    const first = !doneBefore(S.phobiaKey, x.id);
    const pts = first ? 18 + 4 * S.levelIdx : 6;   // the same whatever they guessed
    addEvidence(S.phobiaKey, { id: x.id, ts: Date.now(), rung: S.levelIdx, can });
    const title = escapeHtml(xt(S.phobiaKey, x, "title", x.title));
    S.results.push({ id: x.id, can, pts });
    try { awardCourage(pts, "experiment"); } catch {}
    try { PhobiaAudio.ui("spark"); } catch {}
    S.panel.innerHTML = "";
    S.panel.appendChild(el("div", "exp-head", `<span class="exp-t">✓ ${title}</span>`));
    S.panel.appendChild(el("div", "exp-result",
      `<p class="exp-out">${t("exp.did", "You did it.")}</p>
       <p class="exp-vs">${tf("exp.vsCan", "Could you do it? You said: {a} · +{n} courage", { a: canText(can), n: pts })}</p>`));
    if (!TrialHud.open) say(`✓ ${title}`, 5000);
    setTimeout(() => { if (S && !S.run) renderList(); }, 9000);
  }

  // A finished test in words: what it was, and what they had said first. `raw`
  // is English, for the report. Older records hold one of the three guesses the
  // deck used to offer, and a canned line about how the scene behaved, which is
  // not shown.
  function lineText(phobiaKey, l, raw) {
    const x = (DECKS[phobiaKey] || []).find((d) => d.id === l.id);
    const tr = (field, en) => !x || raw ? en : xt(phobiaKey, x, field, en);
    const title = x ? tr("title", x.title) : "";
    if (l.can) return { title, said: raw ? ({ yes: "Yes", part: "Not sure", no: "I don't think so" })[l.can] || "" : _said(l.can) ? canText(l.can) : "", old: false };
    const p = x && l.predIdx != null && (x.predictions || [])[l.predIdx];
    return { title, said: p ? tr("p" + l.predIdx, p) : String(l.predicted || ""), old: true };
  }

  // Called every frame from the 3D module scope with plain numbers.
  function frame(d) {
    if (!S) return;
    S.elapsed += d.dt;
    // player speed from position deltas — the module keeps its own last-pos
    let speed = 0;
    if (S.lastPos && d.px != null) {
      speed = Math.hypot(d.px - S.lastPos.x, d.pz - S.lastPos.z) / Math.max(0.001, d.dt);
      if (speed > 30) speed = 0;   // teleport (scene swap, respawn) — not walking
    }
    if (d.px != null) S.lastPos = { x: d.px, z: d.pz };
    if (!S.run) { S.events.clear(); return; }
    let dist = null, gazeDot = 0;
    if (d.hasFocus) {
      const dx = d.cx - d.px, dz = d.cz - d.pz;
      dist = Math.hypot(dx, dz);
      const len = Math.max(0.001, Math.hypot(d.fx, d.fz) * Math.hypot(dx, dz));
      gazeDot = (d.fx * dx + d.fz * dz) / len;
    }
    const ctx = {
      dist, gazeDot, speed,
      pitch: Math.asin(Math.max(-1, Math.min(1, d.fy || 0))),
      fear: d.fear || 0, threat: !!d.threat, landed: d.landed || 0,
      engaged: !!(window.__coach && window.__coach.engaged),
      events: S.events, elapsed: S.elapsed,
    };
    let p = 0;
    try { p = S.run.tick(ctx, S.run.st, Math.min(0.1, d.dt)); } catch { p = 0; }
    S.events.clear();
    S.run.progress = Math.max(S.run.progress, Math.min(1, p));
    if (S.barEl) S.barEl.style.width = (S.run.progress * 100).toFixed(0) + "%";
    if (p >= 1) complete();
  }

  function signal(name) { if (S) S.events.add(name); }

  function end() {
    if (!S) return;
    if (S.results.length) {
      lastSession = { phobiaKey: S.phobiaKey, levelIdx: S.levelIdx, ts: Date.now(), results: S.results };
    }
    if (S.panel && S.panel.parentNode) S.panel.parentNode.removeChild(S.panel);
    S = null;
  }

  return { begin, frame, signal, end, evidenceOf, evidenceCount, lineText,
    lastSessionFor(phobiaKey, levelIdx) {
      if (!lastSession) return null;
      if (lastSession.phobiaKey !== phobiaKey || lastSession.levelIdx !== levelIdx) return null;
      if (Date.now() - lastSession.ts > 10 * 60 * 1000) return null;
      return lastSession;
    },
  };
})();
window.PhobiaExperiments = PhobiaExperiments;
