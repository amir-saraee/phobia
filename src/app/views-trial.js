// Trial views: coming-soon, the realm ladder, progress / profiles / insights,
// predict → exposure → rate → breathe → complete.
// Classic script: index.html runs src/app/*.js in order, and they share one
// global scope — a top-level name here is visible to every later file.

"use strict";

// A realm's page: the fear's five rungs drawn as a trial path beneath the
// realm's shadow guardian, which visibly shrinks as trials are faced. The
// deep psychoeducation is kept, tucked behind "The Guide's notes"; the
// per-trial psychology drips out as one whisper per reached trial instead.
// A realm outside the launch scope (LAUNCH_OPEN). Honest about why it's
// closed, and points at the realm that IS ready rather than a dead end.
function viewRealmSoon(phobiaKey) {
  const p = PHOBIAS[phobiaKey];
  const realm = realmOf(phobiaKey);
  return `
    <div class="panel soon-panel">
      <span class="badge">${t("soon.badge", "Coming soon")} · ${escapeHtml(t(`phobia.${phobiaKey}.label`, p.label))}</span>
      <h2 style="margin-top:10px">${escapeHtml(realm.realmName)}</h2>
      <p class="realm-epithet">${escapeHtml(realm.epithet)}</p>
      <p>${t("soon.p1c", "This realm is closed while it's rebuilt to the standard of the open ones: a scene that reads how you move, a trial that asks how scared you are and believes you, and trials that end when you've learned something — not when a timer runs out.")}</p>
      <p>${t("soon.p2d", "It opens here when it's ready. Until then, the nine open realms hold the whole method — and what you learn there about staying with an alarm works on every fear.")}</p>
      <div class="actions">
        <button class="btn-primary" data-action="go-dogs">${t("soon.toDogs", "To the Meadow Yard →")}</button>
        <button class="btn-ghost" data-action="open-quiz">${t("soon.mirror", "🪞 Take the 60-second self-check")}</button>
      </div>
    </div>`;
}

// The Guide's notes (src/phobia-info.js) through info.<key>.<field>[.<i>].
function infoOf(key) {
  const src = window.PhobiaInfo && window.PhobiaInfo[key];
  if (!src) return null;
  const out = {};
  for (const [f, v] of Object.entries(src)) {
    out[f] = Array.isArray(v) ? v.map((s, i) => t(`info.${key}.${f}.${i}`, s)) : t(`info.${key}.${f}`, v);
  }
  return out;
}

// One line that opens: the title, a word on where it stands, and the rest
// only for whoever wants it. Every folded part of every page is one of these.
function foldHTML(cls, title, note, body, open) {
  return `
      <details class="fold ${cls}"${open ? " open" : ""}>
        <summary><span class="fold-t">${title}</span>${note ? `<span class="fold-n">${note}</span>` : ""}</summary>
        <div class="fold-b">${body}</div>
      </details>`;
}

// One finished in-scene test: what it was, and what they had said first.
function testLineHTML(phobiaKey, l, dated) {
  const x = PhobiaExperiments.lineText(phobiaKey, l), said = escapeHtml(x.said);
  const was = !said ? "" : x.old ? tf("exp.vs2", "You expected: “{p}”", { p: said }) : tf("exp.canSaid", "Before it, you said: {a}", { a: said });
  return `
          <div class="evidence-line">
            <strong>${escapeHtml(x.title) || t("exp.did", "You did it.")}</strong>
            <span class="ev-vs">${[was, dated && l.ts ? new Date(l.ts).toLocaleDateString() : ""].filter(Boolean).join(" · ")}</span>
          </div>`;
}

function viewLadder(phobiaKey) {
  const p = PHOBIAS[phobiaKey];
  const realm = realmOf(phobiaKey);
  const prog = getProgress(phobiaKey);
  const previous = state.log.filter(l => l.phobia === phobiaKey);
  const info = infoOf(phobiaKey);
  const total = p.levels.length;
  const done = Math.min(total, prog.highestCompleted + 1);
  const cleared = done >= total;

  // ---- Your ground ----
  // This used to be a shadow with a strength meter you drained. That framing
  // fought the therapy: exposure works by DISCONFIRMING the threat, and a bar
  // labelled "the Hound Shadow · strength 5/5" teaches the opposite — that it
  // really is a monster, and that you got better by beating it. Gains
  // attributed to a ritual don't generalise. The meter was also simply untrue:
  // the dog never weakened, you just stood closer.
  //
  // So measure the only thing that actually changes — the traveller. Every
  // number here is one they produced, from state.log: how far up the ladder
  // they've gone, how long they stayed, what they rated it, and what they
  // PREDICTED they'd rate it. That last pair is the whole mechanism made
  // visible ("you expected 8, it was 4"), and it was already being collected.
  const held = previous.map(l => l.heldSec).filter(n => typeof n === "number" && n > 0);
  // First and last fear are only set side by side within one place.
  const rated = previous.filter(l => typeof l.suds === "number" && placeOfEntry(l) === placeOfEntry(previous[previous.length - 1]));
  const longest = held.length ? Math.max(...held) : null;
  const firstFear = rated.length ? rated[0].suds : null;
  const lastFear = rated.length ? rated[rated.length - 1].suds : null;
  const guessPairs = previous.filter(l => typeof l.predicted === "number" && typeof l.suds === "number");
  const overGuess = guessPairs.length
    ? guessPairs.reduce((s, l) => s + (l.predicted - feltFor(l)), 0) / guessPairs.length
    : null;
  const realSteps = getWorldsteps(phobiaKey).length;
  const rstat = realmStatus(phobiaKey);
  const groundStat = (label, value) =>
    `<div class="ground-stat"><span class="gs-v">${value}</span><span class="gs-l">${label}</span></div>`;
  const rStars = realmStars(phobiaKey);
  const groundStats = [
    groundStat(t("ground.trials", "trials faced"), `${done}<i>/${total}</i>`),
    groundStat(t("ground.stars", "stars"), `<span class="gs-star">★</span>${rStars.stars}<i>/${rStars.total}</i>`),
    longest != null ? groundStat(t("ground.longest", "longest stay"), `${fnum(Math.round(longest))}<i>${isRtl() ? " ث" : "s"}</i>`) : "",
    // Only worth showing once there are two readings to compare.
    (firstFear != null && lastFear != null && rated.length > 1)
      ? groundStat(t("ground.fear", "fear, first → last"), `${fnum(firstFear)}<i>${isRtl() ? "←" : "→"}</i>${fnum(lastFear)}`) : "",
    // Always shown, even at zero: the real steps are the half of the ladder
    // that transfers, and a stat that only appears once you've earned it is a
    // stat nobody discovers.
    groundStat(t("ground.real", "real steps"), `${realSteps}<i>/${rstat.totalSteps}</i>`),
  ].filter(Boolean).join("");
  const guardian = `
      <div class="ground-stats">${groundStats}</div>
      ${overGuess != null && overGuess >= 1
        ? `<p class="ground-note">${tf("ground.overguess", "Your guesses averaged {n} points above your peak ratings.", { n: overGuess.toFixed(1) })}</p>`
        : ""}`;

  // The Guide's notes — the full clinical background, kept intact but tucked
  // behind a flap so the page leads with the game, not the syllabus.
  const infoBlock = info ? `
    <details class="phobia-info">
      <summary>${t("guide.notes", "🧭 The Guide's notes — what this fear is, and why facing it works")}</summary>
      <div class="info-body">
        <p class="info-summary">${info.summary}</p>
        <div class="info-grid">
          <div class="info-card">
            <h4>${t("guide.shows", "How it shows up")}</h4>
            <p class="info-sub">${t("guide.body", "In the body")}</p>
            <ul>${info.physical.map(s => `<li>${s}</li>`).join("")}</ul>
            <p class="info-sub">${t("guide.thoughts", "In your thoughts")}</p>
            <ul>${info.cognitive.map(s => `<li>${s}</li>`).join("")}</ul>
          </div>
          ${Array.isArray(info.behaviour) && info.behaviour.length ? `
          <div class="info-card">
            <h4>${t("guide.keeps", "What keeps it going")}</h4>
            <ul>${info.behaviour.map(s => `<li>${s}</li>`).join("")}</ul>
            <p class="info-sub">${t("guide.keepsNote", "Each of these brings relief — and each one quietly tells your brain the danger was real. They're what the trials slowly replace.")}</p>
          </div>` : ""}
          <div class="info-card">
            <h4>${t("guide.why", "Why facing it works")}</h4>
            <p>${info.science}</p>
            <p class="info-prevalence">${info.prevalence}</p>
          </div>
          <div class="info-card">
            <h4>${t("guide.tips", "Tips for the trials")}</h4>
            <ul>${info.tips.map(tip => `<li>${tip}</li>`).join("")}</ul>
          </div>
        </div>
        <div class="info-warning">
          <strong>${t("guide.stepBack", "When to step back:")}</strong> ${info.warning}
        </div>
      </div>
    </details>
  ` : "";

  // Every trial is ALWAYS playable — done / current / future are indicators
  // of your progress, not gates. Your adventure, your pace.
  const items = p.levels.map((lv, i) => {
    const doneT = i <= prog.highestCompleted;
    const current = i === prog.highestCompleted + 1;
    const future = !doneT && !current;
    // The last visit's rounds, in the player's own numbers.
    const lastIn = lastRounds(phobiaKey, i), lastVisit = fearSeqHTML(lastIn);
    const lastWhere = lastVisit && placesMixed(previous) ? placeName(placeOfEntry(lastIn[0])) : "";
    const whisper = (doneT || current) && realm.whispers && realm.whispers[i]
      ? `<p class="trial-whisper">${escapeHtml(realm.whispers[i])}</p>` : "";
    // Best stars so far; a played trial with a star still open says which.
    const bs = bestStars(phobiaKey, i);
    const openGoal = (bs >= 0 && bs < 3) ? (bestStarGoals(phobiaKey, i) || []).find((g) => !g.done) : null;
    const btn = (doneT && bs >= 0 && bs < 3) ? t("trial.replayStars", "Replay for ★★★")
      : doneT ? t("trial.again", "Face it again") : t("trial.face", "Face this trial");
    // A row is one line — number, name, stars — and opens where it stands.
    return `
      <li class="trial ${doneT ? "done" : ""} ${current ? "current" : ""} ${future ? "future" : ""}">
        <details class="trial-card" name="trials">
          <summary class="trial-head">
            <span class="trial-marker" aria-hidden="true">${doneT ? "✓" : fnum(i + 1)}</span>
            <strong>${escapeHtml(lvTitle(phobiaKey, i))}</strong>
            ${bs >= 0 ? starsHTML(bs, 3, `trial-stars${hasDare(phobiaKey, i) ? " gold" : ""}`) : current ? `<span class="trial-next">${t("trial.next", "Next")}</span>` : ""}
          </summary>
          <div class="trial-b">
            <p class="trial-desc">${escapeHtml(lvDesc(phobiaKey, i))}</p>
            ${whisper}
            ${openGoal ? `<p class="trial-open">${tf("trial.openStar", "☆ Still open: {g}", { g: escapeHtml(openGoal.text) })}</p>` : ""}
            <div class="trial-foot">
              <button class="btn-ghost" data-action="start-level" data-phobia="${phobiaKey}" data-level="${i}">${btn}</button>
              ${lastVisit ? `<span class="trial-stats">${tf("trial.lastVisit", "Last visit, at its worst: {list}", { list: lastVisit })}${lastWhere ? ` <span class="pl-tag">${escapeHtml(lastWhere)}</span>` : ""}</span>` : ""}
            </div>
          </div>
        </details>
      </li>`;
  }).join("");

  const sessionsOnThisPhobia = previous.length;
  const progressLink = sessionsOnThisPhobia > 0
    ? `<a href="#${serializeRoute("phobia-progress", { phobia: phobiaKey })}" class="ladder-progress-link">${tf("progress.link", `📜 {n} session${sessionsOnThisPhobia === 1 ? "" : "s"} in this realm · view your record`, { n: sessionsOnThisPhobia })}</a>`
    : "";

  // The oath (goal) block — progress toward the traveler's pledge here.
  const goal = getGoal(phobiaKey);
  const wkSessions = thisWeekSessions(phobiaKey);
  const goalBlock = `
    <div class="goal-block">
      ${goal ? `
        <div class="goal-row">
          <div class="goal-meter">
            <div class="goal-meter-label">
              <span>${t("oath.reach", "Oath: reach trial")}</span>
              <strong>${tf("oath.of", "{n} of {m}", { n: goal.targetRung + 1, m: total })}</strong>
            </div>
            <div class="goal-meter-track">
              <div class="goal-meter-fill" style="width:${Math.min(100, ((prog.highestCompleted + 1) / (goal.targetRung + 1)) * 100)}%"></div>
            </div>
          </div>
          <div class="goal-meter">
            <div class="goal-meter-label">
              <span>${t("oath.week", "This week")}</span>
              <strong>${tf("oath.weekOf", "{n} of {m} session(s)", { n: wkSessions, m: goal.perWeek })}</strong>
            </div>
            <div class="goal-meter-track">
              <div class="goal-meter-fill" style="width:${Math.min(100, (wkSessions / goal.perWeek) * 100)}%"></div>
            </div>
          </div>
          <button class="btn-ghost" data-action="edit-goal" data-phobia="${phobiaKey}" style="font-size:11px;padding:5px 10px;">${t("oath.edit", "Edit oath")}</button>
        </div>
      ` : `
        <button class="btn-ghost" data-action="edit-goal" data-phobia="${phobiaKey}">${t("oath.set", "🎯 Swear an oath for this realm")}</button>
      `}
    </div>
  `;

  // One obvious primary action above the fold: continue (or start) the trials.
  const nextIdx = Math.min(total - 1, prog.highestCompleted + 1);
  const ctaLabel = prog.highestCompleted < 0
    ? t("ladder.begin2", "Begin trial 1")
    : cleared
      ? tf("ladder.again2", "Walk trial {n} again", { n: total })
      : tf("ladder.continue2", "Continue to trial {n}", { n: nextIdx + 1 });
  const heroCta = `
    <div class="ladder-cta">
      <button class="btn-primary" data-action="start-level" data-phobia="${phobiaKey}" data-level="${nextIdx}">
        ${escapeHtml(ctaLabel)} <span class="arr">→</span>
      </button>
    </div>`;

  const bridgeBlock = bridgeBlockFor(phobiaKey);
  const nextStep = bridgeOf(phobiaKey).findIndex((s, i) => i <= prog.highestCompleted && !worldstepDone(phobiaKey, i));

  // Who actually lives here. Only the dog realm has named individuals with a
  // remembered relationship — the spider and the snake are creatures, not
  // companions — so this renders for dogs alone rather than being faked for
  // every realm. It is the realm's real arc, stated: the animal you were
  // afraid of is one that increasingly knows you.
  let companionBlock = "";
  if (phobiaKey === "dogs") {
    const rows = dogCompanions().map((c) => {
      const pct = Math.round(c.trust * 100);
      // Three states, not two: a traveller can have earned trust before this
      // build started recording encounters, and telling them "you haven't been
      // in the room together" directly under "knows your face" reads as a bug.
      const when = c.seen && c.seen.temper
        ? tf("dog.lastSeen", "last time it seemed {t}", { t: escapeHtml(temperText(c.seen.temper)) })
        : c.met
          ? t("dog.metBefore", "you've met before")
          : "";   // the band above already says so
      return `
        <li class="dog-row ${c.band.tone}">
          <div class="dog-id">
            <strong>${escapeHtml(c.name)}</strong>
            <span class="dog-species">${t("dog." + c.species, c.species)} · ${t("dog.rungs." + c.breed, c.rungs)}</span>
          </div>
          <div class="dog-bond">
            <span class="dog-band">${c.band.label}</span>
            <span class="dog-track"><i style="width:${pct}%"></i></span>
            <span class="dog-when">${when}</span>
          </div>
        </li>`;
    }).join("");
    companionBlock = `
      <section class="companion-block">
        <div class="bridge-head">
          <h3>${t("dog.head", "🐾 Who's in the yard")}</h3>
          <span class="bridge-sub">${t("dog.sub", "Two dogs live in this realm, and they remember you between visits. Time near them — not just time in here — is what moves this.")}</span>
        </div>
        <ul class="dog-list">${rows}</ul>
      </section>`;
  }

  // ---- The way out: the treatment path, made visible ----
  // Every piece of the method already lived somewhere on this page (the
  // Mirror, the trials, the Real Path) but nothing said they were ONE path,
  // in an order, with a start and a keep-it-up. Five steps, each a button
  // that goes to its part, the current one lit.
  let pathStrip = "";
  let fieldGuideBlock = "";
  if (hasCreatureKit(phobiaKey)) {
    const checksN = getChecks(phobiaKey).length;
    const stepsP = [
      { n: 1, title: t("tp.s1", "Understand it"), done: primerSeen(phobiaKey),
        sub: primerSeen(phobiaKey) ? t("tp.s1done", "the trap & the way out") : t("tp.s1sub", "one-minute primer"),
        act: `data-action="open-primer" data-phobia="${phobiaKey}"` },
      { n: 2, title: t("tp.s2", "Measure it"), done: checksN > 0,
        sub: checksN > 0 ? tf("tp.s2done", "{n} mirror{s}", { n: checksN, s: checksN === 1 ? "" : "s" }) : t("tp.s2sub", "60-second mirror"),
        act: `data-action="fear-check" data-phobia="${phobiaKey}" data-at="${checksN ? "manual" : "baseline"}"` },
      { n: 3, title: t("tp.s3", "Face it here"), done: done >= total,
        sub: tf("tp.s3sub", "{a} of {b} trials", { a: done, b: total }),
        act: `data-action="start-level" data-phobia="${phobiaKey}" data-level="${nextIdx}"` },
      { n: 4, title: t("tp.s4", "Take it outside"), done: realSteps >= rstat.totalSteps && rstat.totalSteps > 0,
        sub: tf("tp.s4sub", "{a} of {b} real steps", { a: realSteps, b: rstat.totalSteps }),
        act: `data-action="scroll-to" data-target=".bridge-block"` },
      { n: 5, title: t("tp.s5", "Keep it"), done: false,
        sub: (rstat.tamed || done >= total) ? t("tp.s5open", "your keep-it plan") : t("tp.s5sub", "once you're through"),
        act: `data-action="open-keep" data-phobia="${phobiaKey}"` },
    ];
    const nowIdx = stepsP.findIndex((x) => !x.done);
    pathStrip = `
      <section class="treat-path" aria-label="${escapeHtml(t("tp.aria", "Your way out of this fear"))}">
        <div class="bridge-head">
          <h3>${t("tp.head", "🧭 Your way out")}</h3>
          <span class="bridge-sub">${t("tp.sub", "The same path a therapist would walk with you — in order, at your pace.")}</span>
        </div>
        <ol class="tp-steps">
          ${stepsP.map((x, i) => `
            <li class="tp-step ${x.done ? "done" : i === nowIdx ? "now" : "later"}">
              <button type="button" ${x.act}>
                <span class="tp-n">${x.done ? "✓" : x.n}</span>
                <span class="tp-t">${x.title}</span>
                <span class="tp-s">${x.sub}</span>
              </button>
            </li>`).join("")}
        </ol>
      </section>`;
    // The field guide: the body language this traveller has met and named.
    const KIT = CREATURE_KITS[phobiaKey];
    const order = Object.keys(KIT.signals);
    const fg = phobiaKey === "dogs" ? dogFieldGuide() : kitFieldGuide(phobiaKey);
    const seenIds = order.filter((id) => fg[id] && fg[id].seen > 0);
    const cards = order.map((id) => {
      const S = KIT.signals[id], e = fg[id];
      if (!e || !e.seen) return "";   // what's still to meet is in the count above
      const cl = KIT.classes[S.cls];
      return `<li class="fg-card seen cls-${cl.tone || S.cls}" title="${escapeHtml(kitSignalText(phobiaKey, id, "means"))}">
          <span class="fg-ic">${placeIcon(phobiaKey, id, S.icon)}</span><b>${escapeHtml(kitSignalText(phobiaKey, id, "name"))}</b>
          <i>${cl.dot} ${escapeHtml(kitClassLabel(phobiaKey, S.cls))}</i>
          <p>${escapeHtml(kitSignalText(phobiaKey, id, "means"))}</p>
        </li>`;
    }).join("");
    const fgHead = phobiaKey === "dogs" ? t("fg.head", "👁 Reading dogs — your field guide")
      : isPlaceKit(phobiaKey) ? t("fg.head3", "👁 Alarm or not? — your field guide")
      : tf("fg.head2", "👁 Reading {nouns} — your field guide", { nouns: kitNoun(phobiaKey, true) });
    const fgSub = seenIds.length
      ? (phobiaKey === "dogs"
        ? tf("fg.sub", "{n} of {m} signals read. Fear hears every dog signal as danger; most of them are saying relaxed, curious, or \"give me a moment\".", { n: seenIds.length, m: order.length })
        : tf(`fg.sub.${phobiaKey}`, ({
            spiders: "{n} of {m} signals read. Fear sees every spider movement as coming for you; most of it is resting, or going somewhere else.",
            snakes: "{n} of {m} signals read. Fear reads every flick and every movement as a strike coming; most of it is at ease, or curious.",
            heights: "{n} of {m} moments named. Fear hears every sensation up high as \"you're about to fall\"; they're your body's alarm, and a high place being high.",
            dark: "{n} of {m} moments named. Fear fills the dark with someone; it's the house, and your mind filling in the gaps.",
            enclosed: "{n} of {m} moments named. Fear hears every sensation in a small space as \"trapped\"; they're your body's alarm, and a room being a room.",
            needles: "{n} of {m} moments named. Fear hears every step in a clinic as \"the needle\"; most of it is the wait, and people being careful.",
            flying: "{n} of {m} moments named. Fear hears every noise in a plane as \"we're falling\"; it's your body's alarm, and a machine doing its job.",
            water: "{n} of {m} moments named. Fear turns every touch and every shadow into \"something down there\"; it's your body's alarm, and a lake being a lake.",
          })[phobiaKey] || "{n} of {m} signals read.", { n: seenIds.length, m: order.length }))
      : (phobiaKey === "dogs"
        ? t("fg.subEmpty", "In the trials, the dogs show real body language — and you'll be asked what it means. Everything you read lands here.")
        : isPlaceKit(phobiaKey)
        ? t("fg.subEmpty3", "In the trials, things happen — in the place and in your body — and you'll be asked what each one is. Everything you name lands here.")
        : tf("fg.subEmpty2", "In the trials, the {noun} shows real body language — and you'll be asked what it means. Everything you read lands here.", { noun: kitNoun(phobiaKey) }));
    fieldGuideBlock = `
      <section class="fieldguide-block">
        <div class="bridge-head">
          <h3>${fgHead}</h3>
          <span class="bridge-sub">${fgSub}</span>
        </div>
        ${seenIds.length ? `<ul class="fg-grid">${cards}</ul>` : ""}
      </section>`;
  }

  // The Mirror: baseline invite on first visit, then a quiet chip with the
  // latest score + delta and a re-check link. Rated about real life — this
  // is the realm's outcome measure, not another game stat.
  const checks = getChecks(phobiaKey);
  const lastC = latestCheck(phobiaKey);
  const baseC = checks[0] || null;
  let mirrorBlock = "";
  if (!checks.length) {
    mirrorBlock = `
      <div class="mirror-invite">
        <span class="bridge-invite-kicker">${(getProgress(phobiaKey).highestCompleted ?? -1) < 0
          ? t("mirror.before", "🪞 Before your first trial")
          : t("mirror.measure", "🪞 Measure it — about real life")}</span>
        <strong>${t("mirror.title", "Hold up the Mirror — 60 seconds")}</strong>
        <p>${t("mirror.p", "Answer five questions about this fear in daily life. You can repeat the check later to compare your answers.")}</p>
        <button class="btn-primary" data-action="fear-check" data-phobia="${phobiaKey}" data-at="baseline">${t("mirror.btn", "Look in the mirror")}</button>
      </div>`;
  } else {
    const band = fearCheckBand(lastC.total);
    const delta = baseC && lastC !== baseC ? lastC.total - baseC.total : null;
    mirrorBlock = `
      <div class="mirror-chip">
        <span>${tf("mirror.chip", "🪞 The fear out there: {n}/20 — {band}", { n: `<strong>${lastC.total}</strong>`, band: band.label })}${delta != null ? (delta < 0 ? ` · ${tf("mirror.down", "▼{n} since your first mirror", { n: Math.abs(delta) })}` : delta > 0 ? ` · ${tf("mirror.up", "▲{n} since your first mirror", { n: delta })}` : "") : ""}</span>
        <button class="btn-ghost mirror-recheck" data-action="fear-check" data-phobia="${phobiaKey}" data-at="manual">${t("mirror.recheck", "Re-check")}</button>
      </div>`;
  }

  // This realm's chapter of the story. A page waiting here — before the
  // first trial, the resident's own account of how their fear began — is
  // offered in full; otherwise one line says how far the chapter is.
  const storyBlock = (() => {
    const S = window.Story, chap = S && S.chapterOfRealm(phobiaKey);
    if (!chap) return "";
    const ids = chap.beats.map((b) => b.id);
    const waiting = ids.find((id) => S.isUnlocked(id) && !S.isSeen(id));
    if (waiting) return S.cardHTML(waiting, { kicker: `📖 ${escapeHtml(S.chapterLabel(chap))}` });
    const read = ids.filter((id) => S.isSeen(id)).length;
    return `<p class="realm-story-line">📖 ${escapeHtml(S.chapterLabel(chap))} · ${tf("rs.read", "{a} of {b} pages read", { a: read, b: ids.length })} · <button type="button" class="linklike" data-action="open-story">${t("rs.open", "open the story")}</button></p>`;
  })();
  // The small tests finished in this realm, newest first.
  const evidenceBlock = (() => {
    const ev = window.PhobiaExperiments ? PhobiaExperiments.evidenceOf(phobiaKey) : [];
    if (!ev.length) return "";
    return `
          <section class="evidence-block">
            <h3>${tf("exp.doneH", "🧪 Small tests you finished here: {n}", { n: ev.length })}</h3>
            ${ev.slice(-6).reverse().map((l) => testLineHTML(phobiaKey, l, true)).join("")}
          </section>`;
  })();

  return `
    <div class="realm-view">
      <header class="realm-hero">
        <div class="realm-hero-art" aria-hidden="true">${VALLEY_KEYS.includes(phobiaKey) ? `<span class="realm-hero-pic" style='${realmArt(phobiaKey, true)}'></span>` : phobiaThumbnail(phobiaKey)}</div>
        <div class="realm-hero-grad" aria-hidden="true"></div>
        ${VALLEY_KEYS.includes(phobiaKey) ? "" : `<div class="realm-3d" id="realmHero3d" title="${t("realm.drag", "Drag to look around")}"></div>`}
        <div class="realm-hero-text">
          <span class="realm-kicker">${escapeHtml(phLabel(phobiaKey))}</span>
          <h2>${escapeHtml(realm.realmName)}</h2>
          <p class="realm-epithet">${done || rStars.stars
            ? `${tf("tp.s3sub", "{a} of {b} trials", { a: done, b: total })}<span class="rh-stars">★ ${fnum(rStars.stars)}/${fnum(rStars.total)}</span>`
            : escapeHtml(realm.epithet)}</p>
        </div>
      </header>
      ${heroCta}
      ${comeBackHTML(phobiaKey)}
      ${placePickerHTML(phobiaKey)}
      <section class="path-block" aria-label="${escapeHtml(t("realm.trials", "The five trials"))}">
        <ol class="trial-path">${items}</ol>
      </section>
      <div class="folds">
      ${foldHTML("f-real", t("fold.real", "Real steps, outside the game"),
        nextStep >= 0 ? escapeHtml(bridgeOf(phobiaKey)[nextStep].t) : `${fnum(realSteps)}/${fnum(rstat.totalSteps)}`,
        bridgeBlock)}
      ${foldHTML("f-you", t("fold.you", "Your progress here"), "", `
        ${guardian}
        ${mirrorBlock}
        ${evidenceBlock}
        ${goalBlock}
        ${progressLink}`)}
      ${foldHTML("f-about", t("fold.about", "About this fear"), "", `
        ${pathStrip}
        ${storyBlock}
        ${companionBlock}
        ${fieldGuideBlock}
        ${infoBlock}`)}
      </div>
    </div>
  `;
}

// "The Real Path" — the realm's real-world bridge quests. Each finished
// in-game trial unlocks the matching real step; steps are invitations, never
// gates (nothing in the game requires them). What is asked before and after
// one, and what it keeps, is in real-steps.js; it pays more than a trial does.
function bridgeBlockFor(phobiaKey) {
  const prog = getProgress(phobiaKey);
  const steps = bridgeOf(phobiaKey);
  const rows = steps.map((s, i) => {
    const unlocked = i <= prog.highestCompleted;
    const done = worldstepDone(phobiaKey, i);
    const rec = done ? getWorldsteps(phobiaKey).find(w => w.step === i) : null;
    return `
      <li class="bridge-step ${done ? "done" : unlocked ? "open" : "locked"}">
        <span class="bridge-mark" aria-hidden="true">${done ? "🌍" : unlocked ? "☐" : "🔒"}</span>
        <div class="bridge-text">
          <strong>${escapeHtml(rec && worldstepOld(phobiaKey, rec) ? t("bridge.older", "A step from an earlier version of the game") : s.t)}</strong>
          ${unlocked && !done ? `<p>${escapeHtml(s.how)}</p>` : ""}
          ${done ? `<p class="bridge-done-note">${t("bridge.faced", "Faced")}${rec && rec.suds != null && !rec.before && !rec.after ? ` · ${tf("bridge.fear", "fear {n}/10", { n: rec.suds })}` : ""}${rec && rec.ts ? ` · ${new Date(rec.ts).toLocaleDateString()}` : ""}</p>${rec ? beforeAfterHTML(phobiaKey, rec) : ""}` : ""}
          ${unlocked && !done ? stepOpenHTML(phobiaKey, i) : ""}
          ${!unlocked ? `<p class="bridge-locked-note">${tf("bridge.locked", "Face trial {n} in the valley to unlock this step.", { n: i + 1 })}</p>` : ""}
        </div>
      </li>`;
  }).join("");
  return `
    <section class="bridge-block">
      <p class="bridge-sub">${t("bridge.sub2", "The valley is practice; these are the point. Always optional, always your pace.")}</p>
      ${careStepsHTML(phobiaKey)}
      <ol class="bridge-list">${rows}</ol>
    </section>`;
}

// Tiny SVG line+dot chart for SUDS history. Returns an inline-SVG string.
// english: labels in English whatever the UI language (the report's English
// version inside a Persian UI).
function drawSudsChart(sessions, w = 320, h = 100, english = false) {
  const t = english ? (k, fb) => fb : window.t;
  if (!sessions || sessions.length === 0) {
    return `<svg viewBox="0 0 ${w} ${h}" class="insight-chart"><text x="${w/2}" y="${h/2}" text-anchor="middle" fill="#94a3b8" font-size="12">${t("chart.none", "No sessions yet")}</text></svg>`;
  }
  const padX = 10, padY = 12;
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;
  // X-axis: session index. Y-axis: SUDS 0..10 (top is calm, bottom is panic — invert so high = up)
  // "Actual" is the peak the player felt (feltFor, as the over-prediction
  // stat beside the chart uses), set against the predicted peak — plotting
  // the end-of-trial rating made every prediction look wildly pessimistic.
  const points = sessions.map((s, i) => {
    const x = padX + (sessions.length === 1 ? innerW / 2 : (i / (sessions.length - 1)) * innerW);
    const y = padY + (1 - (feltFor(s) / 10)) * innerH;
    return [x, y, s];
  });
  // The chart fills its box in both directions (preserveAspectRatio none: a
  // card is 300 px wide on a phone and 1000 on a desk, always 90 tall), so
  // nothing drawn in it may carry the stretch: strokes are non-scaling, the
  // dots are zero-length round-capped strokes (circles turned into ellipses),
  // and the axis labels are HTML on top (SVG text was stretched, and in
  // Persian it ran off the left edge).
  const NS = 'vector-effect="non-scaling-stroke"';
  const dot = (x, y, d, col, op) => `<path d="M${x.toFixed(1)} ${y.toFixed(1)}h0" stroke="${col}" stroke-width="${d}" stroke-linecap="round"${op ? ` opacity="${op}"` : ""} ${NS}/>`;
  // Predicted dots (lighter)
  const predictedDots = sessions.map((s, i) => {
    if (s.predicted == null) return "";
    const x = padX + (sessions.length === 1 ? innerW / 2 : (i / (sessions.length - 1)) * innerW);
    const y = padY + (1 - (s.predicted / 10)) * innerH;
    return dot(x, y, 5, "#94a3b8", "0.6");
  }).join("");
  // Connect actual SUDS with a smooth line
  const linePts = points.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const dots = points.map(p => dot(p[0], p[1], 7, "#7cd1c5")).join("");
  // Reference grid lines at 3 and 7 (low/high SUDS thresholds)
  const grid = [3, 7].map(v => {
    const y = padY + (1 - v / 10) * innerH;
    return `<line x1="${padX}" y1="${y}" x2="${w - padX}" y2="${y}" stroke="#25324f" stroke-width="1" stroke-dasharray="2,3" ${NS}/>`;
  }).join("");
  // Labels at the reading edge (right in Persian), clear of the box's
  // margin (6px above, 4px below — .insight-chart).
  const lab = (pos, txt) => `<span class="sc-lab" style="position:absolute;inset-inline-start:6px;${pos};font-size:10px;line-height:1;color:#64748b;pointer-events:none">${txt}</span>`;
  return `
    <div class="sc-wrap" style="position:relative;display:flow-root">
    <svg viewBox="0 0 ${w} ${h}" class="insight-chart" preserveAspectRatio="none" width="100%" height="${h}" aria-hidden="true">
      ${grid}
      <polyline points="${linePts}" fill="none" stroke="#7cd1c5" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" ${NS}/>
      ${predictedDots}
      ${dots}
    </svg>
    ${lab("top:9px", t("scale.panic", "10 panic"))}
    ${lab("bottom:7px", t("scale.calm", "0 calm"))}
    </div>
  `;
}

function viewPhobiaProgress(phobiaKey) {
  const p = PHOBIAS[phobiaKey];
  if (!p) return `<div class="panel"><h2>${t("nf.h", "Not found")}</h2><p>${t("nf.p", "That phobia doesn't exist on this device.")}</p></div>`;
  const sessions = state.log.filter(l => l.phobia === phobiaKey);
  const prog = state.progress[phobiaKey];
  const highest = prog ? prog.highestCompleted + 1 : 0;
  const total = p.levels.length;

  // Per-rung stats — average SUDS + attempts per rung
  // (one line for each place it was practised in: places.js)
  const mixed = placesMixed(sessions), inPlace = (id) => sessions.filter((l) => placeOfEntry(l) === id);
  const rungStats = p.levels.map((lv, i) => {
    const of = (ss, where) => (!ss.length ? "" : `<span class="small">${where ? `<span class="pl-tag">${escapeHtml(placeName(where))}</span> ` : ""}${tf(ss.length === 1 ? "pp.attempts1" : "pp.attempts", `{n} attempt${ss.length === 1 ? "" : "s"} · average {a} · lowest {b}`, { n: ss.length, a: (ss.reduce((s, l) => s + feltFor(l), 0) / ss.length).toFixed(1), b: Math.min(...ss.map(feltFor)) })}</span>`);
    return {
      title: lvTitle(phobiaKey, i),
      stats: mixed ? placesOf(phobiaKey).map((id) => of(inPlace(id).filter((s) => s.level === i), id)).join("") : of(sessions.filter((s) => s.level === i)),
    };
  });

  // How many distinct sets of conditions this fear has been met in. Facing the
  // same thing in ONE unchanging room is the weakest form of practice; this is
  // the number that says the calm is likely to travel.
  const condCount = new Set(sessions.filter(l => l.ctx).map(l => `${placeOfEntry(l) || ""}|${l.ctx}`)).size;

  // Journal notes timeline (most recent first)
  const notes = sessions.filter(s => s.note).slice().reverse();

  return `
    <div class="panel">
      <a href="#${serializeRoute("ladder", { phobia: phobiaKey })}" class="back-link">${tf("pp.back", "← Back to {fear} ladder", { fear: escapeHtml(phLabel(phobiaKey)) })}</a>
      <h2>${escapeHtml(phLabel(phobiaKey))} <span class="small" style="color:var(--accent)">— ${escapeHtml(phName(phobiaKey))}</span></h2>
      <p>${tf(sessions.length === 1 ? "pp.sum1" : "pp.sum", `{a}/{b} rungs · {n} session${sessions.length === 1 ? "" : "s"}`, { a: highest, b: total, n: sessions.length })}</p>

      <div class="stats-row">
        <div class="stat"><div class="stat-num">${highest}</div><div class="stat-lbl">${t("pp.highest", "highest rung")}</div></div>
        <div class="stat"><div class="stat-num">${sessions.length}</div><div class="stat-lbl">${t("pp.sessions", "sessions")}</div></div>
        <div class="stat"><div class="stat-num">${sessions.length ? (sessions.reduce((s, l) => s + feltFor(l), 0) / sessions.length).toFixed(1) : "—"}</div><div class="stat-lbl">${t("pp.avg", "average peak rating")}</div></div>
        <div class="stat" title="${t("prog.condTip", "Each visit puts you in a different time of day and weather. Facing the same thing in changing conditions is what makes the calm carry into real life.")}"><div class="stat-num">${condCount || "—"}</div><div class="stat-lbl">${t("prog.conditions", "conditions faced")}</div></div>
      </div>

      <div class="insight-card">
        <h3>${t("pp.chart", "Fear ratings over time")}</h3>
        ${drawSudsChart(sessions, 600, 120)}
        ${mixed ? `<p class="hint insight-places">${tf("pp.places", "Practised in: {list}. A new place can feel stronger at first, so a rise there is normal.", { list: placesOf(phobiaKey).map((id) => `${escapeHtml(placeName(id))} (${fnum(inPlace(id).length)})`).join(document.documentElement.dir === "rtl" ? "، " : ", ") })}</p>` : ""}
        <div class="insight-legend">
          <span><span class="dotmark" style="background:var(--accent)"></span>${t("pp.actual", "peak rating")}</span>
          <span><span class="dotmark" style="background:#94a3b8;opacity:.6"></span>${t("pp.predicted", "predicted")}</span>
        </div>
      </div>

      <h3 style="margin-top:18px">${t("pp.perRung", "Peak ratings by trial")}</h3>
      <div class="rung-stats">
        ${rungStats.map((r, i) => `
          <div class="rung-stat ${r.stats ? "" : "untouched"}">
            <div class="rung-stat-num">${i + 1}</div>
            <div class="rung-stat-text">
              <strong>${escapeHtml(r.title)}</strong>
              ${r.stats || `<span class="small">${t("pp.notYet", "Not yet attempted")}</span>`}
            </div>
          </div>
        `).join("")}
      </div>

      ${notes.length ? `
        <h3 style="margin-top:18px">${t("pp.journal", "Journal")}</h3>
        <div class="journal-list">
          ${notes.map(n => `
            <div class="journal-entry">
              <div class="journal-meta">
                <span class="journal-rung">${tf("pp.rung", "Rung {n}", { n: n.level + 1 })}</span>
                ${mixed ? `<span class="small">${escapeHtml(placeName(placeOfEntry(n)))}</span>` : ""}
                <span class="small">${new Date(n.ts).toLocaleString()}</span>
                <span class="small">${tf("pp.suds", "SUDS {n}/10", { n: n.suds })}</span>
              </div>
              <p>${escapeHtml(n.note)}</p>
            </div>
          `).join("")}
        </div>
      ` : ""}
    </div>
  `;
}

function viewProfiles() {
  if (!window.Character) return `<div class="panel"><p>${t("loading", "Loading…")}</p></div>`;
  const all = window.Character.loadCharacters();
  const activeId = window.Character.activeCharacterId();
  const cards = all.map((c, i) => {
    const isActive = c.id === activeId;
    const own = state.byCharacter && Object.prototype.hasOwnProperty.call(state.byCharacter, c.id) ? state.byCharacter[c.id] : null;
    const sessions = (own && Array.isArray(own.log) && own.log) || [];
    const phobiaCount = c.primaryPhobia ? 1 + (c.additionalPhobias || []).length : 0;
    // The id is stored text (an imported file can carry anything): escaped
    // into the attribute. The card still switches on a click anywhere, but
    // the keyboard and screen readers get a real button saying whose card it
    // is — the card was a click-only div, and Edit/Delete didn't say whose.
    const id = escapeHtml(c.id), nm = travelerDisplayName(c);
    return `
      <div class="profile-card ${isActive ? "active" : ""}" data-action="select-character" data-id="${id}" style="--i:${i}">
        <div class="profile-avatar">${window.Character.avatarSVG(c, 70)}</div>
        <div class="profile-text">
          <strong>${escapeHtml(nm)}</strong>
          <span class="small">${tf("pr.counts", `{f} fear${phobiaCount === 1 ? "" : "s"} · {s} session${sessions.length === 1 ? "" : "s"}`, { f: phobiaCount, s: sessions.length })}</span>
          ${isActive ? `<span class="profile-badge">${t("pr.active", "active")}</span>` : ""}
        </div>
        <div class="profile-actions">
          <button class="btn-primary profile-card-play" data-action="select-character" data-id="${id}" data-stop="1">${escapeHtml(tf("pr.playAs", "Play as {name}", { name: nm }))}</button>
          <button class="btn-ghost" data-action="edit-character-id" data-id="${id}" data-stop="1" aria-label="${escapeHtml(tf("pr.editAria", "Edit {name}", { name: nm }))}">${t("set.edit", "Edit")}</button>
          ${all.length > 1 ? `<button class="btn-warn" data-action="delete-character" data-id="${id}" data-stop="1" aria-label="${escapeHtml(tf("pr.deleteAria", "Delete {name}", { name: nm }))}">${t("pr.delete", "Delete")}</button>` : ""}
        </div>
      </div>
    `;
  }).join("");
  // "Your journey" — a quick, rewarding summary of the ACTIVE character's
  // progress (state.log / state.progress track the active character).
  const days = daysPractised().length;
  const totalSessions = state.log.length;
  const rungsClimbed = Object.values(state.progress).reduce((s, p) => s + Math.max(0, (p.highestCompleted ?? -1) + 1), 0);
  // Two different achievements, and calling both "ladders done" hid the one
  // that matters. Walking the five trials is the rehearsal; a realm is only
  // behind you once the real steps are walked too (see realmStatus). The
  // profile said "1 ladder done" while the map still showed the realm unfinished.
  const statuses = Object.keys(PHOBIAS).map((k) => realmStatus(k));
  const valleysWalked = statuses.filter((s) => s.walked).length;
  const realmsDone = statuses.filter((s) => s.tamed).length;
  const stepsTaken = worldstepCount();
  const statStrip = `
    <div class="stat-strip">
      <div class="stat-tile" style="--i:0"><span class="stat-num">${days}</span><span class="stat-lbl">${t("profile.days", `day${days === 1 ? "" : "s"} practised`)}</span></div>
      <div class="stat-tile" style="--i:1"><span class="stat-num">${totalSessions}</span><span class="stat-lbl">${t("profile.sessions", `session${totalSessions === 1 ? "" : "s"}`)}</span></div>
      <div class="stat-tile" style="--i:2"><span class="stat-num">${rungsClimbed}</span><span class="stat-lbl">${t("profile.rungs", "rungs climbed")}</span></div>
      <div class="stat-tile" style="--i:3"><span class="stat-num">${stepsTaken}</span><span class="stat-lbl">${t("profile.realSteps", `🌍 real step${stepsTaken === 1 ? "" : "s"}`)}</span></div>
      <div class="stat-tile" style="--i:4"><span class="stat-num">${valleysWalked}</span><span class="stat-lbl">${t("profile.valleys", `valley${valleysWalked === 1 ? "" : "s"} walked`)}</span></div>
      <div class="stat-tile" style="--i:5"><span class="stat-num">${realmsDone}</span><span class="stat-lbl">${t("profile.realms", `realm${realmsDone === 1 ? "" : "s"} behind you`)}</span></div>
    </div>`;
  // Trophy case — the active character's earned milestones (the full data
  // model already exists; Insights shows it too, but the profile is the natural
  // home for "what I've achieved").
  const unlocked = unlockedMilestones();
  const milestonesSection = `
    <h3 style="margin-top:26px">${t("ms.h", "Milestones")}</h3>
    <p class="small">${tf("ms.earnedP", "{a} of {b} earned — they unlock as you make progress.", { a: unlocked.length, b: shownMilestones().length })}</p>
    <div class="milestones-grid">
      ${shownMilestones().map((m, i) => {
        const got = unlocked.includes(m.id);
        return `<div class="milestone ${got ? "earned" : "locked"}" style="--i:${i}">
          <div class="milestone-icon">${got ? m.icon : "🔒"}</div>
          <div class="milestone-text"><strong>${m.title}</strong><span class="small">${m.desc}</span></div>
        </div>`;
      }).join("")}
    </div>`;
  return `
    <div class="panel">
      <h2>${t("pr.h", "Your characters")}</h2>
      <p>${t("pr.p", "Each character keeps its own ladder progress, SUDS log, and phobia list. Switch between them any time.")}</p>
      ${statStrip}
      <div class="profiles-grid">${cards}</div>
      <div class="actions">
        <button class="btn-primary" data-action="new-character">${t("pr.new", "+ New character")}</button>
      </div>
      ${milestonesSection}
    </div>
  `;
}

function viewInsights() {
  const character = window.Character && window.Character.loadCharacter();
  const myPhobias = character
    ? [character.primaryPhobia, ...(character.additionalPhobias || [])].filter(Boolean)
    : Object.keys(state.progress);
  // Always include any phobias in the log even if not in profile
  for (const k of Object.keys(state.progress)) if (!myPhobias.includes(k)) myPhobias.push(k);

  const totalSessions = state.log.length;
  const completedRungs = Object.values(state.progress).reduce((sum, p) => sum + (p.highestCompleted + 1), 0);
  // Average prediction-vs-actual gap (only sessions that recorded a prediction)
  const predicted = state.log.filter(l => l.predicted != null);
  const avgGap = predicted.length
    ? predicted.reduce((s, l) => s + (l.predicted - feltFor(l)), 0) / predicted.length
    : null;

  if (myPhobias.length === 0) {
    return `<div class="panel">
      <h2>${t("nav.progress", "Your progress")}</h2>
      <p>${t("ins.empty", "Once you've completed a rung, this is where the data lives. SUDS scores, prediction-vs-actual gaps, and your highest rung per phobia.")}</p>
    </div>`;
  }

  const cards = myPhobias.map(key => {
    const p = PHOBIAS[key];
    if (!p) return "";
    const sessions = state.log.filter(l => l.phobia === key);
    const prog = state.progress[key];
    const highest = prog ? prog.highestCompleted + 1 : 0;
    const total = p.levels.length;
    const avg = sessions.length
      ? (sessions.reduce((s, l) => s + feltFor(l), 0) / sessions.length).toFixed(1)
      : "—";
    return `
      <div class="insight-card">
        <div class="insight-head">
          <div class="insight-icon">${p.icon}</div>
          <div>
            <h3>${escapeHtml(phLabel(key))}</h3>
            <div class="small">${tf(sessions.length === 1 ? "ins.sum1" : "ins.sum", `{a}/{b} rungs · {n} session${sessions.length === 1 ? "" : "s"} · average peak {avg}`, { a: highest, b: total, n: sessions.length, avg })}</div>
          </div>
        </div>
        ${drawSudsChart(sessions, 320, 90)}
        <div class="insight-legend">
          <span><span class="dotmark" style="background:#7cd1c5"></span>${t("pp.actual", "peak rating")}</span>
          <span><span class="dotmark" style="background:#94a3b8;opacity:.6"></span>${t("pp.predicted", "predicted")}</span>
        </div>
        <div class="actions" style="margin-top:8px">
          <button class="btn-ghost" data-action="select-phobia" data-phobia="${key}">${t("ins.open", "Open ladder")}</button>
        </div>
      </div>
    `;
  }).join("");

  return `
    <div class="panel">
      <h2>${t("nav.progress", "Your progress")}</h2>
      <p>${t("ins.p", "Each chart shows your recorded peak fear ratings and any predictions you made before entering.")}</p>
      <div class="stats-row">
        <div class="stat"><div class="stat-num">${totalSessions}</div><div class="stat-lbl">${t("ins.total", "total sessions")}</div></div>
        <div class="stat"><div class="stat-num">${completedRungs}</div><div class="stat-lbl">${t("profile.rungs", "rungs climbed")}</div></div>
        <div class="stat"><div class="stat-num"><bdi dir="ltr">${avgGap == null ? "—" : (avgGap >= 0 ? "+" : "") + fnum(avgGap.toFixed(1))}</bdi></div><div class="stat-lbl">${t("ins.over", "guess minus peak, on average")}</div></div>
      </div>
      ${(avgGap != null && predicted.length >= 2) ? `<p class="hint" style="margin-top:-4px;margin-bottom:16px">${
        avgGap >= 0.8 ? tf("ins.lower", `Your recorded peak ratings averaged <strong>{n} point${avgGap >= 1.5 ? "s" : ""} below</strong> your predictions.`, { n: avgGap.toFixed(1) })
        : avgGap <= -0.8 ? t("ins.worse", "On average, your recorded peak ratings were higher than your predictions.")
        : t("ins.close", "On average, your predictions were close to your recorded peak ratings.")
      }</p>` : ""}
      <div class="insights-grid">${cards}</div>

      ${(() => {
        const unlocked = unlockedMilestones();
        return `
          <h3 style="margin-top:24px">${t("ms.h", "Milestones")}</h3>
          <p class="small">${tf("ms.autoP", "Auto-unlocked as you make progress. {a} of {b} earned.", { a: unlocked.length, b: shownMilestones().length })}</p>
          <div class="milestones-grid">
            ${shownMilestones().map((m, i) => {
              const got = unlocked.includes(m.id);
              return `<div class="milestone ${got ? "earned" : "locked"}">
                <div class="milestone-icon">${got ? m.icon : "🔒"}</div>
                <div class="milestone-text">
                  <strong>${m.title}</strong>
                  <span class="small">${m.desc}</span>
                </div>
              </div>`;
            }).join("")}
          </div>
        `;
      })()}

      <div class="actions" style="margin-top:18px">
        <button class="btn-primary" id="shareCardBtn">${t("ins.share", "Share progress card")}</button>
        <button class="btn-ghost" data-action="open-report">${t("ins.report", "📄 Full report for a therapist")}</button>
      </div>
    </div>
  `;
}


// The trial's opening card. It replaces the "gate" page that stood between
// the realm and the room: the story's beat (when a page belongs here), the
// trial, and one question — how scared do you expect to be? Tapping a number
// is stepping in. Creature and place realms also ask, optionally, what the
// player fears will happen; the results say whether it did (expectVerdict).
// The trial's three beats as one small indicator — the guess, the room, the
// look back — on the opening card, the rating and the results alike, so the
// player always knows which of the three they're on and how many are left.
// `cur` is 1–3; anything past 3 draws every step as done.
function flowStepsHTML(cur) {
  const steps = [t("flow.in", "Step in"), t("flow.face", "Face it"), t("flow.back", "Look back")];
  const n = Math.min(cur, 3);
  return `<div class="flow-steps" role="img" aria-label="${escapeHtml(`${tf("flow.aria", "Step {n} of {m}", { n, m: 3 })}: ${steps[n - 1]}`)}">${steps.map((s, i) => `<i class="${i + 1 < cur ? "done" : i + 1 === cur ? "cur" : ""}"></i>`).join("")}</div>`;
}

// The head of the rating and results pages: the place the trial happened in,
// with its lantern as bright as the trial left it — a third per star, gold
// where the player went one step further.
function debriefSceneHTML(phobiaKey, { kicker, title, stars = 0, gold = false }) {
  return `
      <div class="db-scene${gold ? " gold" : ""}" style='--lv:${(Math.max(0, Math.min(3, stars)) / 3).toFixed(2)}'>
        <span class="db-scene-art" aria-hidden="true" style='${realmArt(phobiaKey, true)}'></span>
        <span class="db-lamp" aria-hidden="true">${brandLamp()}</span>
        <span class="db-kicker">${kicker}</span>
        <h2 class="db-title">${title}</h2>
      </div>`;
}

function trialIntroHTML(phobiaKey, levelIdx) {
  const p = PHOBIAS[phobiaKey];
  if (!p) return "";
  // The very first card a traveler ever sees asks ONE thing: the story, the
  // room, a number. The "what will it do?" chips and the practice line join
  // from the second trial on, once the loop itself is familiar.
  const novice = !(state.log && state.log.length);
  const round = roundNow(phobiaKey, levelIdx);
  const kit = hasCreatureKit(phobiaKey) && !novice;
  // The safety check (safety.js), once, from the second trial on. It takes the
  // questions' place until it is answered or skipped; the way in stays below.
  const careQn = !novice && careAsks();
  // Another round of the same trial keeps the last round's fear, already folded
  // to its line: one tap to change it, none to go on.
  const offered = kit ? fearsFor(phobiaKey, levelIdx) : [];
  const lastRound = kit && round > 1 ? (trialVisits(phobiaKey, levelIdx, placeNow(phobiaKey)).pop() || []).slice(-1)[0] : null;
  const kept = lastRound && lastRound.expect && offered.some((f) => f.id === lastRound.expect.fear) ? lastRound.expect.fear : "";
  const chip = (id, label, cls = "") => `<button type="button" class="expect-chip${cls}${id === kept ? " on" : ""}" role="radio" aria-checked="${id === kept}" data-action="pick-fear" data-fear="${id}">${label}</button>`;
  const askFear = t("expect.q4", "What do you fear will happen?");
  const firstTime = (getProgress(phobiaKey).highestCompleted ?? -1) < levelIdx;
  const focus = window.Story && firstTime && !novice ? window.Story.focusFor(phobiaKey, levelIdx) : null;
  const story = window.Story ? window.Story.gateHTML(phobiaKey, levelIdx) : "";
  // The number is what the card is for: it is stepping in. The chapter and
  // today's practice fold to one line under it, and a returning player is
  // asked one thing at a time — what they fear will happen, then how high
  // (exposure.js, armTrialIntro, moves from the first to the second).
  const S = window.Story;
  const chap = S && S.chapterOfRealm ? S.chapterOfRealm(phobiaKey) : null;
  const foldLabel = chap && S.chapterLabel ? S.chapterLabel(chap) : t("ti.storyFold", "The chapter's opening");
  const practice = focus && focus.text ? `<p class="ti-focus">${tf("gate.focus", "🎯 Today's practice: {t}", { t: escapeHtml(focus.text) })}</p>` : "";
  const before = story || practice
    ? foldHTML("ti-story", story ? escapeHtml(foldLabel) : t("ti.practice", "Today's practice"), "", `${practice}${story}`) : "";
  return `
    <div class="trial-intro" id="trialIntro" role="dialog" aria-labelledby="tiTitle">
      <div class="ti-card">
        <div class="ti-head">
          <span class="ti-kicker">${escapeHtml(realmOf(phobiaKey).realmName)} · ${tf("ti.trialOf", "trial {n} of {m}", { n: levelIdx + 1, m: p.levels.length })}${round > 1 ? ` · <span class="nb">${tf("rounds.nLow", "round {n}", { n: round })}</span>` : ""}</span>
          <button type="button" class="ti-x" data-action="go-home" aria-label="${t("ti.leave", "Not now — back home")}">✕</button>
        </div>
        <div class="ti-main">
        <h2 class="ti-title" id="tiTitle" tabindex="-1">${escapeHtml(lvTitle(phobiaKey, levelIdx))}</h2>
        ${p.levels[levelIdx] && p.levels[levelIdx].desc ? `<p class="ti-desc">${escapeHtml(lvDesc(phobiaKey, levelIdx))}</p>` : ""}
        ${novice ? "" : placePickerHTML(phobiaKey, true)}
        <div class="ti-care" role="note" data-phobia="${phobiaKey}" data-level="${levelIdx}">${careCardHTML(phobiaKey, levelIdx)}</div>
        </div>
        <div class="ti-ask${kit ? " two" : ""}${kept ? " answered" : ""}${careQn ? " caring" : ""}">
        ${careQn ? careAskHTML() : ""}
        ${kit ? `
        <div class="ti-block ti-expect">
          <div class="ti-q">${askFear}</div>
          <div class="expect-chips ti-chips" role="radiogroup" aria-label="${escapeHtml(askFear)}">
            ${offered.map((f) => chip(f.id, escapeHtml(fearText(phobiaKey, f.id)))).join("")}
            ${chip("none", t("ti.notSure", "Not sure"), " quiet")}
          </div>
          <button type="button" class="ti-picked" data-action="repick-fear"${kept ? "" : " hidden"}><span>${kept ? tf("ti.same", "Same as last round: “{f}”", { f: escapeHtml(fearText(phobiaKey, kept)) }) : ""}</span></button>
        </div>` : ""}
        <div class="ti-block ti-guess">
          <div class="ti-q" id="lbl-predictedSuds">${t("predict.label2", "How high do you expect your fear to get?")}</div>
          ${sudsScale("predictedSuds", Math.min(8, 4 + levelIdx), { valueId: "predictedValue" })}
        </div>
        </div>
        ${before}
        <button type="button" class="ti-skip" data-action="ti-begin">${t("ti.noGuess", "Step in without a guess")}</button>
      </div>
    </div>`;
}

function viewExposure(phobiaKey, levelIdx) {
  const p = PHOBIAS[phobiaKey];
  const lv = p.levels[levelIdx];
  // Read by the 3D coach: a first trial ever holds its first quiz back.
  window.__lwNovice = !(state.log && state.log.length);
  // Recommended hold time scales with the rung — harder rungs ask you to sit
  // with the feeling longer, the way real exposure does.
  const minHold = lv.minHold || (6 + levelIdx * 4); // default 6, 10, 14, 18, 22 s; a rung may set its own
  const intensity = lv.intensity || "";
  // The realm's actions. One of them at a time comes to hand at the bottom of
  // the screen, when it is the thing to do; all of them are behind the hand
  // button beside it (src/app/hud.js).
  // (label strings may still carry their key letter, "Give treat (T)")
  const act = (cmd, icon, label, key, more = "") => `<button type="button" class="cmd-btn" data-cmd="${cmd}"${more}><span class="cmd-icon">${TrialHud.icon(icon)}</span><span class="cmd-label">${label.replace(/ \((?:E|B|T|C|S|Space)\)$/, "")}</span>${isCoarsePointer() ? "" : `<kbd class="cmd-key">${key || "Enter"}</kbd>`}</button>`;
  const PRESS = ' data-press="true"';
  // Dogs' top rung has none: the dog is the stimulus and your feet are the
  // only lever. Heights has no "step back" either: retreat isn't the skill.
  const acts = {
    dogs: () => intensity === "barking" ? "" :
      act("sit", "paw", t("cmd.settle", "Settle (E)"), "E") + act("ball", "ball", t("cmd.ball", "Throw ball (B)"), "B")
      + act("treat", "bone", t("cmd.treat", "Give treat (T)"), "T") + act("call", "call", t("cmd.call", "Call (C)"), "C"),
    heights: () =>
      act("edge", "edge", t("cmd.h.edge", "Walk to edge")) + act("lookdown", "down", t("cmd.h.look", "Look down"))
      + act("lean", "lean", t("cmd.h.lean", "Lean over")) + act("coin", "coin", t("cmd.h.coin", "Drop a coin")),
    // "Glass" is the real-life humane catch: the spider goes under it, a card
    // slides beneath, and it can be let go outside.
    spiders: () =>
      act("closer", "up", t("cmd.sp.closer", "Step closer")) + act("back", "back", t("cmd.sp.back", "Step back"))
      + act("focus", "look", t("cmd.sp.look2", "Hold to look closer"), "Z", PRESS) + act("jar", "jar", t("cmd.sp.jar2", "Lower the glass")),
    snakes: () =>
      act("still", "still", t("cmd.sn.still2", "Hold still"), "", PRESS)
      + act("back-step", "back", t("cmd.sn.back", "Step back")) + act("leaf", "leaf", t("cmd.sn.leaf", "Drop a leaf")),
    dark: () =>
      act("flashlight", "torch", t("cmd.d.torch", "Hold flashlight"), "F", PRESS) + act("name", "look", t("cmd.d.name", "Name what you see"))
      + act("match", "match", t("cmd.d.match", "Light a match")),
    // One door, always working. The lift rides; the scanner slides you in.
    enclosed: () => levelIdx === 4 ? act("slide", "slide", t("cmd.e.slideIn", "Slide in"), "E")
      : levelIdx === 2 ? act("ride", "lift", t("cmd.e.ride", "Ride two floors"), "E") + act("open", "doors", t("cmd.e.openDoors", "Open the doors")) + act("touch", "hand", t("cmd.e.touch", "Touch the wall"))
        : act("door", "door", t("cmd.e.close", "Close the door"), "E") + act("light", "bulb", t("cmd.e.light", "Light switch")) + act("touch", "hand", t("cmd.e.touch", "Touch the wall")),
    // Nothing happens to your arm until you say so, and it stops when you ask.
    needles: () => (levelIdx === 1 ? act("pick", "hand", t("cmd.n.pick", "Pick it up"), "E") : levelIdx >= 2 ? act("ready", "still", t("cmd.n.ready", "Say go ahead"), "E") : "")
      + (levelIdx >= 2 ? act("tense", "fist", t("cmd.n.tense", "Hold to tense"), "T", PRESS + (levelIdx > 2 ? "" : ` data-care-for="faint"${careHas("faint") ? "" : " hidden disabled"}`)) : "")
      + act("look", "look", t("cmd.n.look", "Hold to look at it"), "Z", PRESS)
      + (levelIdx >= 2 ? act("wait", "back", t("cmd.n.wait", "Ask for a minute")) : ""),
    flying: () => levelIdx === 0 ? act("watch", "look", t("cmd.f.watch", "Watch one leave"), "E")
      : levelIdx === 1 ? act("sit", "seat", t("cmd.f.sit", "Take your seat"), "E")
        : (levelIdx === 4 ? act("cup", "cup", t("cmd.f.cup", "Watch your cup"), "E") : act("name", "call", t("cmd.f.name", "Name that sound"), "E"))
          + (levelIdx >= 3 ? act("loose", "hand", t("cmd.f.loose", "Hold to let go"), "T", PRESS) : "") + act("window", "look", t("cmd.f.window", "Look outside")),
    water: () => levelIdx === 1 ? act("look", "down", t("cmd.w.look", "Look straight down"), "E")
      : levelIdx <= 2 ? act("touch", "hand", levelIdx === 0 ? t("cmd.w.touch", "Hand in the water") : t("cmd.w.hands", "Hands on the water"), "E")
        : (levelIdx === 4 ? act("under", "drop", t("cmd.w.under", "Hold: face under"), "E", PRESS) : "") + act("float", "wave", t("cmd.w.float", "Hold to lie back"), "T", PRESS)
          + act("hold", "hand", levelIdx === 4 ? t("cmd.w.boat", "Hold the boat") : t("cmd.w.ladder", "Hold the ladder")),
    // Closed realms (?all=1): their actions are behind the hand button.
    speaking: () => act("speak", "call", "Hold to speak", "Space", PRESS) + act("pause", "still", "Pause & breathe") + act("sip", "drop", "Sip water") + act("notes", "look", "Glance at notes"),
    driving: () => act("mirror", "look", "Check mirror") + act("indicator", "back", "Indicator") + act("brake", "still", "Light brake"),
    storms: () => act("count", "look", "Count seconds") + act("step-in", "door", "Step inside") + act("candle", "match", "Light a candle"),
  };
  const actions = acts[phobiaKey] ? acts[phobiaKey]() : "";
  const cmdBar = actions ? `<div class="scene-cmd-bar" data-scene="${phobiaKey}">${actions}</div>` : "";
  // The opening card: the story's beat, what's in the room, and the guess —
  // over the room itself, which loads behind it and holds still until the
  // player steps in (engine.js, .pre-start). Not in the demo.
  const intro = window.__demoMode ? "" : trialIntroHTML(phobiaKey, levelIdx);
  return `
    <div class="panel exposure-panel${intro ? " pre-start" : ""}">
      <h2 class="sr-only">${escapeHtml(t(`phobia.${phobiaKey}.label`, p.label))}: ${escapeHtml(lvTitle(phobiaKey, levelIdx))}</h2>
      <div class="stage-wrap">
        <div class="stage ${p.sceneClass}${intro ? " pre-start" : ""}" id="stage" data-min-hold="${minHold}" data-level="${levelIdx}">${stageLoadingHTML(phobiaKey)}${intro}</div>
        ${TrialHud.html(phobiaKey, levelIdx, cmdBar)}
      </div>
    </div>
  `;
}

// "How is it so far?", asked on a few early results pages until it's answered.
function feedbackAskHTML(where) {
  if (prefGet("fobia.fbSent") || ![1, 3, 6, 10].includes((state.log || []).length)) return "";
  return `<div class="fb-ask"><p>${t("fb.ask", "Lanternwalk is new. How is it so far?")}</p>${fbFacesHTML(0, where)}</div>`;
}

// While the room is being built: the realm's own picture, out of focus, with a
// lantern burning in front of it. Behind the opening card only the picture
// shows; the lantern joins it when the player steps in before the room is
// ready. engine.js (reveal) dissolves it into the first drawn frame.
function stageLoadingHTML(phobiaKey) {
  const art = VALLEY_KEYS.includes(phobiaKey)
    ? `<span class="ld-art" style='${realmArt(phobiaKey)}'></span>` : "";
  return `<div class="loading" role="status">${art}<span class="ld-cue">${brandLamp()}<span>${t("stage.loading", "Setting the scene…")}</span><span class="ld-slow">${t("stage.loadingSlow", "The first visit takes the longest.")}</span></span></div>`;
}
// The one already on the stage, or a new one (Scene3D and engine.js use it).
function stageLoadingEl(container, phobiaKey) {
  const here = container.querySelector(".loading:not(.done)");
  if (here) return here;
  container.insertAdjacentHTML("beforeend", stageLoadingHTML(phobiaKey));
  return container.lastElementChild;
}

// A 0–10 reading as eleven tappable numbers — one tap, no dragging a thumb
// to a spot. The range input stays (hidden) as the value's home, so every
// reader of #suds / #sudsPeak / #predictedSuds and the document-level input
// listener work unchanged; a chip just sets it and fires "input".
function sudsColor(v) {
  const a = Math.max(0, Math.min(1, v / 10));
  const lerp = (x, y, k) => Math.round(x + (y - x) * k);
  const [r, g, b] = a < 0.5
    ? [lerp(124, 245, a / 0.5), lerp(209, 176, a / 0.5), lerp(197, 75, a / 0.5)]
    : [lerp(245, 239, (a - 0.5) / 0.5), lerp(176, 107, (a - 0.5) / 0.5), lerp(75, 91, (a - 0.5) / 0.5)];
  return `rgb(${r},${g},${b})`;
}
function sudsScale(id, value, { picked = false, aria = "", valueId = "" } = {}) {
  return `
    <input type="range" id="${id}" class="suds-range" min="0" max="10" value="${value}" tabindex="-1" aria-hidden="true"/>
    <div class="suds-chips" role="radiogroup" data-for="${id}" ${aria ? `aria-label="${escapeHtml(aria)}"` : `aria-labelledby="lbl-${id}"`}>
      ${Array.from({ length: 11 }, (_, v) => {
        const on = picked && v === +value;
        return `<button type="button" class="sc${on ? " on" : ""}" role="radio" aria-checked="${on}" data-v="${v}" style="--c:${sudsColor(v)}">${fnum(v)}</button>`;
      }).join("")}
    </div>
    <div class="suds-ends"><span>${t("scale.calm", "0 calm")}</span><span>${t("scale.panic", "10 panic")}</span></div>
    ${valueId ? `<span id="${valueId}" hidden>${picked ? value : "—"}</span>` : ""}`;
}
// The player's own check-ins over a trial, joined up: a dot for every number
// they tapped, with the number on it. The lantern panel draws it live and the
// results draw it whole. `felt` may come out of an imported file.
function feltChart(felt, { W = 320, H = 104, dur = 0, marks = [], cls = "felt-svg", label = "" } = {}) {
  const pts = (Array.isArray(felt) ? felt : []).map((f) => ({ t: Math.max(0, +(f && f.t) || 0), v: Math.max(0, Math.min(10, Math.round(+(f && f.v) || 0))) }));
  if (!pts.length) return "";
  const end = Math.max(1, +dur || 0, pts[pts.length - 1].t), top = 20, bot = H - 10, L = 14, R = W - 14;
  const x = (s) => +(L + Math.min(1, s / end) * (R - L)).toFixed(1), y = (v) => +(bot - (v / 10) * (bot - top)).toFixed(1);
  const mk = marks.map((m) => {
    const g = m.kind === "spike" ? "•" : m.kind === "escape" ? "↩" : (m.kind === "run" || m.kind === "lunge") ? "»" : "";
    return g ? `<text x="${x(+m.t || 0)}" y="${H - 1}" text-anchor="middle" font-size="10" fill="${m.kind === "escape" ? "#ef6b5b" : "#cbd5e1"}">${g}</text>` : "";
  }).join("");
  return `<svg viewBox="0 0 ${W} ${H}" class="${cls}" direction="ltr" ${label ? `role="img" aria-label="${escapeHtml(label)}"` : `aria-hidden="true"`}>
    <path d="M${L} ${y(0)}H${R}M${L} ${y(5)}H${R}M${L} ${y(10)}H${R}" fill="none" stroke="currentColor" stroke-opacity=".16" stroke-width="1"/>
    ${pts.length > 1 ? `<polyline points="${pts.map((p) => `${x(p.t)},${y(p.v)}`).join(" ")}" fill="none" stroke="currentColor" stroke-opacity=".5" stroke-width="2" stroke-linejoin="round"/>` : ""}
    ${mk}
    ${pts.map((p) => `<circle cx="${x(p.t)}" cy="${y(p.v)}" r="5" fill="${sudsColor(p.v)}"/><text x="${x(p.t)}" y="${y(p.v) - 9}" text-anchor="middle" font-size="13" font-weight="700" fill="currentColor">${fnum(p.v)}</text>`).join("")}
  </svg>`;
}
document.addEventListener("click", (e) => {
  const b = e.target && e.target.closest && e.target.closest(".suds-chips .sc");
  if (!b) return;
  const inp = document.getElementById(b.parentElement.dataset.for);
  if (!inp) return;
  inp.value = b.dataset.v;
  inp.dispatchEvent(new Event("input", { bubbles: true }));
  inp.dispatchEvent(new Event("change", { bubbles: true }));
  try { if (window.PhobiaFX && window.PhobiaFX.haptic) window.PhobiaFX.haptic(8); } catch {}
});
function syncSudsChips(inp) {
  const row = inp && inp.id && document.querySelector(`.suds-chips[data-for="${inp.id}"]`);
  if (!row) return;
  row.querySelectorAll(".sc").forEach((x) => {
    const on = x.dataset.v === String(inp.value);
    x.classList.toggle("on", on);
    x.setAttribute("aria-checked", on ? "true" : "false");
  });
}

// A results or rating page with no trial behind it.
function viewNoTrial(phobiaKey, levelIdx) {
  return `
    <div class="panel">
      <h2>${t("rate.noneH2", "There's no trial behind this page yet")}</h2>
      <p>${tf("rate.noneP2", "Ratings and results follow a trial you've just walked. Trial {n} is ready whenever you are.", { n: levelIdx + 1 })}</p>
      <div class="actions">
        <button class="btn-primary" data-action="start-level" data-phobia="${phobiaKey}" data-level="${levelIdx}">${tf("rate.noneGo", "Start trial {n}", { n: levelIdx + 1 })}</button>
        <button class="btn-ghost" data-action="back-ladder" data-phobia="${phobiaKey}">${t("rate.noneBack", "Back to the realm")}</button>
      </div>
    </div>`;
}

function viewRate(phobiaKey, levelIdx) {
  // A rating page with no trial behind it (a deep link, an old bookmark, a
  // second tab) used to log a "left early" session to the clinical report.
  // Offer the trial instead.
  const hasTrial = !!(lastRungOutcome && lastRungOutcome.phobia === phobiaKey && lastRungOutcome.level === levelIdx);
  if (!hasTrial) return viewNoTrial(phobiaKey, levelIdx);
  // The scene's evidence is written as it unmounts — keep it with the rest
  // of the trial, in case this page is reloaded before it's saved.
  saveTrialSnap();
  const early = lastRungOutcome && lastRungOutcome.finished === false;
  // How bright the trial left its lantern; the stars themselves are the
  // results' to give.
  const ev = window.__lastTrialEvidence;
  const hasStars = !!(ev && ev.phobia === phobiaKey && ev.level === levelIdx && Array.isArray(ev.goals) && ev.goals.length);
  const n = hasStars ? Math.max(0, Math.min(3, ev.stars | 0)) : 0;
  const guessed = pendingPrediction && pendingPrediction.phobia === phobiaKey && pendingPrediction.level === levelIdx && typeof pendingPrediction.predicted === "number";
  return `
    <div class="debrief">
      ${flowStepsHTML(3)}
      ${debriefSceneHTML(phobiaKey, {
        kicker: `${escapeHtml(realmOf(phobiaKey).realmName)} · ${tf("ti.trialOf", "trial {n} of {m}", { n: levelIdx + 1, m: PHOBIAS[phobiaKey].levels.length })}`,
        title: early ? t("db.earlyH", "You stepped out early") : t("db.doneH", "Trial complete"),
        stars: n, gold: !!(hasStars && ev.dare && ev.dare.done),
      })}
      <div class="db-card suds">
        <button type="button" class="db-was" data-action="redo-peak" hidden></button>
        <div class="db-step1" id="dbStep1">
        <label class="db-q" id="lbl-sudsPeak">${t("db.peakQ", "At its worst in there, how scared did you feel?")}</label>
        ${sudsScale("sudsPeak", 5, { aria: t("rate.peakAria", "Anxiety level at its worst during the trial, 0 calm to 10 panic"), valueId: "sudsPeakValue" })}
        </div>
        ${guessed ? `<div class="hint pred-echo" id="predEcho" data-p="${pendingPrediction.predicted}" hidden></div>` : ""}
        <!-- One question at a time: the first answer folds to a line and
             "right now" takes its place (exposure.js). -->
        <div class="db-step2" id="dbStep2" hidden>
          <label class="db-q" id="lbl-suds">${t("db.nowQ", "How scared do you feel now?")}</label>
          ${sudsScale("suds", 5, { aria: t("rate.nowAria", "Anxiety level right now, 0 calm to 10 panic"), valueId: "sudsValue" })}
        </div>
        <span id="sudsPeakHint" hidden></span><span id="sudsHint" hidden></span>
      </div>
      <button class="db-primary" id="rateSubmit" data-action="submit-rate" data-phobia="${phobiaKey}" data-level="${levelIdx}" disabled>${t("db.see", "See how it went")} <span aria-hidden="true">${isRtl() ? "←" : "→"}</span></button>
      <button class="db-link" data-action="do-breathe" data-phobia="${phobiaKey}" data-level="${levelIdx}">${window.TrialHud ? window.TrialHud.icon("calm") : ""}${t("db.breathe2", "Take a breath first")}</button>
    </div>
  `;
}

function viewBreathe(phobiaKey, levelIdx) {
  return `
    <div class="panel">
      <h2>${t("breathe.h2", "The campfire breath")}</h2>
      <p>${t("breathe.p", "A traveler's tool: follow the circle. In for 4, out for 6 — the long exhale presses your body's brake pedal. Stay as long as you like; the fire isn't going anywhere.")}</p>
      <div class="breath-wrap">
        <div class="breath-circle" id="breathCircle">${t("breath.go", "Breathe")}</div>
      </div>
      <div class="actions" style="justify-content: center;">
        <button class="btn-primary" data-action="after-breathe" data-phobia="${phobiaKey}" data-level="${levelIdx}">${t("breathe.btn", "I'm calmer — continue")}</button>
      </div>
    </div>
  `;
}

// The player's own ratings, one per round, as "7 → 5 → 4". Rounds they never
// rated are left out; "" when there is nothing to show.
function fearSeqHTML(rounds) {
  const v = rounds.map(roundFear).filter((n) => n != null);
  if (!v.length) return "";
  const list = v.length > 6 ? [v[0], "…", ...v.slice(-4)] : v;
  return `<span class="rd-seq" role="img" aria-label="${escapeHtml(v.map((n) => fnum(n)).join(t("list.sep", ", ")))}">${list.map((n) => `<b>${n === "…" ? n : fnum(n)}</b>`).join(`<i>${isRtl() ? "←" : "→"}</i>`)}</span>`;
}
// Round against round, on the results page: this visit's numbers, or, on its
// first round, the last visit's beside today's. Said the same way whether the
// number fell, stayed or rose: which way it goes in one visit is not a mark.
// `visits` are the ones in the place this round was in, `at`; rounds of this
// trial in the `other` place are named, never compared.
function roundsHTML(visits, sug, other, at) {
  const rated = (v) => (v || []).map((l, i) => ({ l, n: i + 1, v: roundFear(l) })).filter((r) => r.v != null);
  const now = rated(visits[visits.length - 1]), before = rated(visits[visits.length - 2]);
  const last = now[now.length - 1];
  let row = "", say = "";
  const big = (r, label) => `<li${r.l.finished === false ? ' class="out"' : ""}><b style="--c:${sudsColor(r.v)}">${fnum(r.v)}</b><span>${label}</span></li>`;
  const card = (kicker, items) => `<span class="rd-k">${kicker}</span><ol class="rd-row">${items}</ol>`;
  if (now.length > 1) {
    const a = now[0].v, b = last.v, n = visits[visits.length - 1].length;
    const list = now.length > 5 ? [now[0], ...now.slice(-4)] : now;
    row = card(t("rounds.k", "Your fear at its worst, round by round"), list.map((r) => big(r, r.l.finished === false ? t("rounds.left", "Left early") : tf("rounds.n", "Round {n}", { n: r.n }))).join(""));
    say = last.l.finished === false ? tf("rounds.out", "You rated this round {b} and stepped out. That's allowed, and it still counts as practice.", { b })
      : now.every((r) => r.v <= 2) ? t("rounds.quiet", "It stayed low in every round.")
      : b < a ? tf("rounds.down", "From {a} to {b} over {n} rounds.", { a, b, n })
      : b === a ? tf("rounds.same", "{a} at the start, {b} now. That's common: it can take more rounds, or another day.", { a, b })
      : tf("rounds.up", "Higher than your first round: {a} then, {b} now. That happens, and it doesn't undo anything.", { a, b });
  } else if (last && before.length) {
    const a = before[before.length - 1].v, b = last.v;
    const ago = daysBetween(dayStart(before[before.length - 1].l.ts), dayStart(last.l.ts));
    row = card(t("rounds.kBack", "Your fear at its worst, last visit and this one"),
      `<li class="was">${fearSeqHTML(before.map((r) => r.l))}<span>${escapeHtml(ago < 1 ? t("rounds.earlier", "Earlier today") : agoText(ago))}</span></li>${big(last, t("rounds.now", "Now"))}`);
    say = b > a ? tf("rounds.backUp", "You finished on {a} last visit, and it was {b} this time. Some of it coming back is normal.", { a, b })
      : tf("rounds.back", "You finished on {a} last visit, and it was {b} this time.", { a, b });
  }
  if (other && last && !row && visits.length === 1) say = tf("rounds.newPlace", "This was your first round of it {here}. A new place can feel stronger at first, even after a lot of practice. That's normal.", { here: escapeHtml(placeIn(at)) });
  else if (other && row) say += (say ? " " : "") + tf("rounds.elsewhere", "Your rounds {there} are kept apart from these.", { there: escapeHtml(placeIn(other)) });
  if (!row && !sug) return "";
  return `<div class="rounds">${row}<p>${[say, sug].filter(Boolean).join(" ")}</p></div>`;
}
// Every visit to this trial that was rated, newest first: the long view, kept
// with the rest of "How it went in there".
// Practised in two places, a visit has one row for each of them, by name.
function visitsHTML(phobiaKey, levelIdx) {
  const all = trialVisits(phobiaKey, levelIdx), mixed = placesMixed(all.flat());
  const rows = (mixed ? all.flatMap((v) => [...new Set(v.map(placeOfEntry))].map((p) => v.filter((l) => placeOfEntry(l) === p))) : all)
    .filter((v) => fearSeqHTML(v)).slice(-5).reverse();
  if (rows.length < 2) return "";
  const today = dayStart(Date.now());
  return `
      <div class="visits">
        <span class="rd-k">${t("visits.k", "This trial, visit by visit")}</span>
        <ul>${rows.map((v) => `<li><span>${escapeHtml(agoText(daysBetween(dayStart(v[v.length - 1].ts), today)))}${mixed ? `<span class="pl-tag">${escapeHtml(placeName(placeOfEntry(v[0])))}</span>` : ""}</span>${fearSeqHTML(v)}</li>`).join("")}</ul>
      </div>`;
}
// When to come back, and what to start with. Home and the realm's page show it
// to anyone who has practised. A suggestion: nothing waits on it or is lost.
function comeBackHTML(phobiaKey) {
  const plan = phobiaKey && comeBack(phobiaKey);
  if (!plan) return "";
  const realm = escapeHtml(realmOf(phobiaKey).realmName), ago = escapeHtml(agoText(plan.since));
  const trial = plan.level == null ? "" : escapeHtml(lvTitle(phobiaKey, plan.level));
  const rest = plan.state === "today" || plan.state === "early";
  const head = rest ? tf("back.next", "A good time to come back: {when}", { when: escapeHtml(inDaysText(plan.wait)) })
    : plan.state === "due" ? t("back.due", "Today is a good day for another visit")
    : t("back.long", "Ready when you are");
  const body = plan.state === "today" ? tf("back.todayP", "You've practised in {realm} today, and a night's sleep helps it stick. Carrying on now is fine too.", { realm })
    : plan.state === "early" ? tf("back.earlyP", "You were in {realm} {ago}. A longer gap helps it last. Today is fine too.", { realm, ago })
    : !trial ? tf("back.plainP", "You were last in {realm} {ago}. Everything you did is still here.", { realm, ago })
    : plan.state === "due" ? tf("back.dueP", "You were last in {realm} {ago}. Start with a round of “{t}”, then go on if you like.", { realm, ago, t: trial })
    : tf("back.longP", "You were last in {realm} {ago}. If it feels louder now, that's normal after a break. “{t}” is a good way back in.", { realm, ago, t: trial });
  return `
      <section class="come-back${rest ? "" : " ready"}" aria-label="${escapeHtml(t("back.aria", "When to come back"))}">
        <div class="cb-t"><strong>${head}</strong><p>${body}</p></div>
        ${rest || !trial ? "" : `<button type="button" class="btn-ghost" data-action="start-level" data-phobia="${phobiaKey}" data-level="${plan.level}">${t("back.go", "↻ Go back in")}</button>`}
      </section>`;
}

// What the player feared on the way in, beside what came of it (expectVerdict,
// realm-data.js). A feeling only they can judge is asked here, in one tap, and
// can be changed; it is optional, and nothing waits on it.
function expectCardHTML(entry) {
  const v = entry && expectVerdict(entry.phobia, entry);
  if (!v) return "";
  const at = `data-phobia="${escapeHtml(entry.phobia)}" data-ts="${+entry.ts}"`;
  const said = tf("exp.vs2", "You expected: “{p}”", { p: escapeHtml(v.text) });
  if (v.state === "ask") {
    const q = v.ask === "bear" ? t("rc.bearQ", "Could you stand it?") : t("rc.didQ", "Did that happen?");
    // For "I won't be able to stand it", yes-I-could means it did not happen.
    const opts = v.ask === "bear"
      ? [["no", t("ans.yes", "Yes")], ["part", t("ans.just", "Only just")], ["yes", t("ans.no", "No")]]
      : [["yes", t("ans.yes", "Yes")], ["part", t("ans.bit", "A bit")], ["no", t("ans.no", "No")]];
    return `
      <div class="reality-card" id="expectCard">
        <p class="rc-said">${said}</p>
        <p class="rc-was" id="rcQ">${q}</p>
        <div class="rc-ans" role="group" aria-labelledby="rcQ">${opts.map(([k, l]) => `<button type="button" class="rc-chip" data-action="expect-said" data-v="${k}" ${at}>${l}</button>`).join("")}</div>
      </div>`;
  }
  const head = v.state === "yes" ? t("rc.yes", "That happened.") : v.state === "part" ? t("rc.part", "Partly.") : v.state === "no" ? t("rc.no", "That didn't happen.") : "";
  return `
      <div class="reality-card" id="expectCard">
        <p class="rc-said">${said}${v.ask ? ` <button type="button" class="rc-redo" data-action="expect-said" data-v="" ${at}>${t("rc.change", "Change")}</button>` : ""}</p>
        <p class="rc-was">${[head, v.line].filter(Boolean).join(" ")}</p>
        ${v.note ? `<p class="rc-verdict">${v.note}</p>` : ""}
      </div>`;
}
// The tap. It belongs to that one session, so it is written on its log entry.
function saveExpectSaid(phobiaKey, ts, v) {
  const entry = state.log.find((l) => l.phobia === phobiaKey && l.ts === ts && l.expect);
  const card = document.getElementById("expectCard");
  if (!entry || !card) return;
  if (_said(v)) entry.expect.said = v; else delete entry.expect.said;
  saveState();
  card.outerHTML = expectCardHTML(entry);
  if (isRtl()) faDigitsIn(document.getElementById("expectCard"));
  const next = document.querySelector("#expectCard button");
  if (next) try { next.focus({ preventScroll: true }); } catch {}
}

function viewComplete(phobiaKey, levelIdx, suds, predicted, peak) {
  const p = PHOBIAS[phobiaKey];
  const isLast = levelIdx === p.levels.length - 1;
  const next = levelIdx + 1;
  const last = [...state.log].reverse().find((entry) => entry.phobia === phobiaKey && entry.level === levelIdx);
  const early = last && last.finished === false;
  // Prediction comparison block.
  // Scored against the PEAK, not the end-of-trial reading — the prediction
  // asked how loud it would get while you were in there, so that is the only
  // number that can answer it honestly. See handleRateSubmit for why the old
  // predicted-vs-now comparison was systematically flattering.
  let predictionLesson = "";
  const peakForPrediction = (peak == null || Number.isNaN(+peak)) ? suds : +peak;
  if (predicted != null && !Number.isNaN(predicted)) {
    // Both numbers, said the same way whichever is bigger: a guess that was
    // right, or too low, is not a worse result.
    predictionLesson = tf("lesson.both", "You guessed your fear would reach <strong>{a}</strong>. It reached <strong>{b}</strong>.", { a: predicted, b: peakForPrediction });
  }

  // ---- What they feared, and whether it happened ----
  const realityBlock = expectCardHTML(last);
  let waveBlock = "";
  const ev = last && last.ev;
  // What they said it was, while they were in there. Only their own taps: older
  // entries hold a curve the game made up (`wave`), and it is not shown.
  if (ev && Array.isArray(ev.felt)) {
    const felt = ev.felt.map((f) => Math.max(0, Math.min(10, Math.round(+(f && f.v) || 0))));
    const a = felt.length ? Math.max(...felt) : 0, b = felt[felt.length - 1];
    const feltNote = !felt.length ? t("felt.none", "You didn't rate your fear in there. Next time, one tap when it asks shows you how it moves.")
      : felt.length === 1 ? tf("felt.one", "You rated it <b>{a}</b> while you were in there.", { a })
      : a - b >= 2 ? (ev.escapes > 0 ? tf("felt.downOut", "You went from <b>{a}</b> to <b>{b}</b>, with a step back on the way.", { a, b }) : tf("felt.down", "You went from <b>{a}</b> to <b>{b}</b> while you stayed.", { a, b }))
      : b >= 4 ? tf("felt.loud", "You ended on <b>{b}</b>, and you stayed anyway. It doesn't have to come down for this to work.", { b })
      : tf("felt.low", "It stayed low the whole way: around <b>{b}</b>.", { b });
    const extras = [];
    const habN = phobiaKey === "dogs" ? ev.barks : ((CREATURE_KITS[phobiaKey] || {}).habKinds || []).reduce((a, k) => a + ((ev.kinds || {})[k] || 0), 0);
    if (habN >= 3 && felt.length > 1) extras.push(phobiaKey === "dogs" ? t("wave.barks", "Each • marks a bark.")
      : t(`wave.hab.${phobiaKey}`, ({
          spiders: "Each • is a sudden dash your way.",
          snakes: "Each • is a rear-up or a hiss.",
          heights: "Each • is a gust or a look straight down.",
          dark: "Each • is a sound in the dark.",
          enclosed: "Each • is a knock, a hum or the door clicking shut.",
          needles: "Each • is the needle coming into view.",
          flying: "Each • is a bump or a drop.",
          water: "Each • is a swell lifting you and setting you down.",
        })[phobiaKey] || "Each • is a spike."));
    if (ev.escapes > 0 && felt.length > 1) extras.push(tf("wave.escapes", "↩ marks when you backed off ({n} times).", { n: ev.escapes }));
    if (ev.reads > 0) extras.push(phobiaKey === "dogs" ? tf("wave.reads", "You read the dog {r} of {n} times right.", { r: ev.readsRight, n: ev.reads })
      : isPlaceKit(phobiaKey) ? tf("wave.reads3", "You named {r} of {n} moments right.", { r: ev.readsRight, n: ev.reads })
      : tf("wave.reads2", "You read the {noun} {r} of {n} times right.", { noun: kitNoun(phobiaKey), r: ev.readsRight, n: ev.reads }));
    if (felt.length || extras.length || !early) waveBlock = `
      <div class="wave-card">
        <span class="bridge-invite-kicker">${t("felt.kicker", "〰 Your fear, as you rated it")}</span>
        ${felt.length > 1 ? feltChart(ev.felt, { cls: "wave-svg", dur: ev.dur, marks: ev.marks || [], label: tf("felt.aria", "Your ratings in order: {list}", { list: felt.map((v) => fnum(v)).join(", ") }) }) : ""}
        <p class="wave-note">${feltNote}</p>
        ${extras.length ? `<p class="wave-extra small">${extras.join(" ")}</p>` : ""}
      </div>`;
  }

  // Concrete reward at the peak-motivation moment — courage earned, any
  // milestone. Gated to THIS session (key + fresh ts) so a hash re-nav
  // doesn't replay a stale "+15". Calm strip, not confetti.
  let shadowStrip = "";
  let celebration = "";
  let bridgeInvite = "";
  let mirrorPrompt = "";
  if (lastAward && lastAward.key === `${phobiaKey}.${levelIdx}` && last && Math.abs((last.ts || 0) - lastAward.ts) < 5000) {
    // Progress feedback at the peak moment. This used to show a blob with
    // eyes shrinking beside "the Hound Shadow weakened — strength 3/5", which
    // is the boss framing at the loudest point in the whole flow. The traveller
    // moved; the dog did not. Report the move.
    if (!early && lastAward.advanced) {
      const rs = realmStatus(phobiaKey);
      shadowStrip = `
        <div class="ground-gain" aria-label="${tf("gain.aria", "Trials faced: {a} of {b}", { a: rs.trials, b: rs.totalTrials })}">
          <span class="gg-line">
            🏮 ${tf("gain.flames", "{realm}'s lantern: {n} of {m} flames lit", { realm: escapeHtml(realmOf(phobiaKey).realmName), n: `<strong>${rs.trials}</strong>`, m: rs.totalTrials })}
          </span>
          <span class="gg-meter"><i style="width:${((rs.trials / rs.totalTrials) * 100).toFixed(0)}%"></i></span>
          ${rs.walked
            ? `<span class="gg-note">${rs.tamed
                ? t("gain.tamed", "🕊 Every trial and every real step — this realm is behind you.")
                : tf("gain.stepsLeft", "All five trials here are faced. {n} of {s} real steps taken — those are the ones that follow you home.", { n: rs.steps, s: rs.totalSteps })}</span>`
            : ""}
        </div>`;
    }
    // The bridge invitation: this finish just unlocked the matching
    // real-world step. Shown at the motivation peak, framed as an
    // invitation — the game never requires it.
    if (!early && lastAward.advanced && !worldstepDone(phobiaKey, levelIdx)) {
      const bs = bridgeOf(phobiaKey)[levelIdx];
      if (bs) {
        bridgeInvite = foldHTML("f-step", t("bridge.inviteKicker2", "Real step unlocked"), escapeHtml(bs.t), `
            <p>${escapeHtml(bs.how)}</p>
            <button class="btn-ghost" data-action="back-ladder" data-open="f-real" data-phobia="${phobiaKey}">${t("bridge.see2", "See the real steps")}</button>`);
      }
    }
    // Mirror re-check after trials 3 and 5 — the stages worth measuring.
    // Only offered if a baseline exists; measurement should never nag.
    if (!early && fearCheckDue(phobiaKey, levelIdx)) {
      const stage = levelIdx === 2 ? "mid" : "post";
      mirrorPrompt = `
        <div class="mirror-invite compact">
          <span class="bridge-invite-kicker">${t("mirror.promptKicker", "🪞 A good moment to look")}</span>
          <p>${stage === "mid" ? t("mirror.promptMid", "You're halfway up this realm. Sixty seconds with the Mirror will show what's changed <em>out there</em> since you started.") : t("mirror.promptPost", "You're at the top of this realm. Sixty seconds with the Mirror will show what's changed <em>out there</em> since you started.")}</p>
          <button class="btn-ghost" data-action="fear-check" data-phobia="${phobiaKey}" data-at="${stage}">${t("mirror.hold", "Hold up the Mirror")}</button>
        </div>`;
    }
    // A calm ember rise (not confetti): fire-coloured motes float up once.
    if (!early) {
      let motes = "";
      for (let i = 0; i < 16; i++) {
        motes += `<i style="--x:${(Math.random() * 100).toFixed(1)}%;--d:${(Math.random() * 1.4).toFixed(2)}s;--s:${(0.5 + Math.random() * 0.8).toFixed(2)}"></i>`;
      }
      celebration = `<div class="ember-burst" aria-hidden="true">${motes}</div>`;
    }
  }

  // Spark of Wisdom — the psychoeducation card earned by THIS finish, dealt
  // face-down and flipped by tap (or on a short timer). Same freshness gate
  // as the reward strip so a hash re-nav doesn't replay the reveal.
  let sparkBlock = "";
  if (lastAward && lastAward.spark && lastAward.key === `${phobiaKey}.${levelIdx}` && last && Math.abs((last.ts || 0) - lastAward.ts) < 5000) {
    const card = INSIGHT_CARDS.find(c => c.id === lastAward.spark);
    if (card) {
      const ownedN = getSparks().length;
      sparkBlock = `
        <div class="spark-reveal">
          <div class="spark-card" id="sparkCard" role="button" tabindex="0" aria-label="${escapeHtml(tf("spark.revealAria", "Reveal your Spark of Wisdom: {t}", { t: t(`card.${card.id}.title`, card.title) }))}">
            <div class="spark-face spark-back"><span>✦</span><em>${t("spark.earned", "You earned a Spark of Wisdom")}</em><span class="spark-tap">${t("spark.tap", "tap to turn it over")}</span></div>
            <div class="spark-face spark-front"><span class="spark-icon">${card.icon}</span><strong>${escapeHtml(t(`card.${card.id}.title`, card.title))}</strong><p>${escapeHtml(t(`card.${card.id}.text`, card.text))}</p></div>
          </div>
          <p class="spark-count small">${tf("spark.count", "Spark {a} of {b} · kept in your {link}", { a: ownedN, b: INSIGHT_CARDS.length, link: `<a href="#/journal">${t("spark.book", "Book of Sparks")}</a>` })}</p>
        </div>`;
    }
  }

  // ---- The level-complete card ----
  // What a game says at the end of a level, up top and above the fold: the
  // stars, the few numbers that were yours, what it paid, and the next step.
  // The long-form lessons stay — folded underneath, for whoever wants them.
  const fresh = !!(lastAward && lastAward.key === `${phobiaKey}.${levelIdx}` && last && Math.abs((last.ts || 0) - lastAward.ts) < 5000);
  const hasStars = !!(last && typeof last.stars === "number");
  const nStars = hasStars ? last.stars : 0;
  let starHero = "", goalList = "";
  if (hasStars) {
    const gl = Array.isArray(last.goals) ? last.goals : [];
    const openG = gl.find((g) => !g.done);
    goalList = gl.length ? `<ul class="vc-goals">${gl.map((g) => `<li class="${g.done ? "done" : ""}"><b aria-hidden="true">${g.done ? "★" : "☆"}</b><span>${escapeHtml(g.text)}${!g.done && g.need > 1 ? ` <span class="vc-gn">${fnum(Math.min(g.n | 0, g.need))}/${fnum(g.need)}</span>` : ""}</span></li>`).join("")}</ul>` : "";
    const newBest = fresh && lastAward.prevBest > 0 && nStars > lastAward.prevBest;
    const head = nStars >= 3 ? t("vc.s3", "All three stars")
      : nStars === 2 ? t("vc.s2", "Two stars")
      : nStars === 1 ? t("vc.s1", "One star")
      : t("vc.s0b", "No stars this time");
    starHero = `
      <div class="vc-stars-wrap${nStars >= 3 ? " all" : ""}">
        <div class="vc-stars" role="img" aria-label="${escapeHtml(tf("stars.aria", "{n} of {m} stars", { n: nStars, m: 3 }))}">
          ${[0, 1, 2].map((i) => `<i class="${i < nStars ? "on" : ""}" style="--i:${i}">★</i>`).join("")}
        </div>
        <div class="vc-stars-head">${head}${newBest ? ` <span class="vc-best">${t("vc.newBest", "new best")}</span>` : ""}</div>
        ${openG ? `<p class="vc-open">${tf("trial.openStar", "☆ Still open: {g}", { g: escapeHtml(openG.text) })}</p>` : ""}
        ${last.dare && last.dare.text ? `<div class="vc-dare"><b>${t("dc.dare", "One step further")}</b><span>${escapeHtml(last.dare.text)}</span></div>` : ""}
      </div>`;
  }
  const stat = (value, label) => `<div class="vc-stat"><span class="vc-sv">${value}</span><span class="vc-sl">${label}</span></div>`;
  const statBits = [
    Number.isFinite(peak) ? stat(`${fnum(peak)}/${fnum(10)}`, t("vc.peakRating", "Peak fear in the trial")) : "",
    stat(`${fnum(suds)}/${fnum(10)}`, t("meter.end", "After stepping out")),
    last && last.heldSec ? stat(fsecs(last.heldSec), t("vc.stayed", "Time stayed")) : "",
  ];
  const statsRow = `<div class="vc-statrow">${statBits.join("")}</div>`;
  // Courage, counted up, and the rank bar filling toward the next title.
  let rankRow = "", chipRow = "";
  if (fresh) {
    const before = lastAward.courageBefore || 0, after = lastAward.courageAfter || getCourage();
    const rA = courageRank(after), rB = courageRank(before);
    const span = (r, c) => r.next ? Math.max(0, Math.min(100, ((c - RANKS[r.idx].min) / (r.next.min - RANKS[r.idx].min)) * 100)) : 100;
    const from = rB.idx === rA.idx ? span(rA, before) : 0;
    // One number for what the trial paid. It was three chips side by side
    // (+20 courage · +5 for new stars · 🔥 daily ember +15) — three things to
    // read and add up at the moment the next button matters. The parts stay
    // in the chip's title for whoever wants them.
    const parts = [tf("reward.courage", "+{n} courage", { n: lastAward.points })];
    if (lastAward.starBonus) parts.push(tf("vc.starBonus", "+{n} for new stars", { n: lastAward.starBonus }));
    if (lastAward.daily) parts.push(t("reward.ember", "🔥 daily ember +15"));
    if (lastAward.dareBonus) parts.push(tf("vc.dareBonus", "+{n} for one step further", { n: lastAward.dareBonus }));
    const total = (lastAward.points || 0) + (lastAward.starBonus || 0) + (lastAward.dareBonus || 0) + (lastAward.daily ? 15 : 0);
    const chips = [`<span class="vc-chip${lastAward.daily ? " ember" : ""}" title="${escapeHtml(parts.join(" · "))}">${lastAward.daily ? "🔥" : "⚡"} ${tf("reward.courage", "+{n} courage", { n: total })}</span>`];
    if (rA.idx > rB.idx) chips.push(`<span class="vc-chip gold">${rA.icon} ${escapeHtml(rA.title)}</span>`);
    if (lastAward.milestones.length) chips.push(`<span class="vc-chip gold" title="${escapeHtml(lastAward.milestones.join(t("list.sep", ", ")))}">🏅 ${escapeHtml(lastAward.milestones[lastAward.milestones.length - 1])}${lastAward.milestones.length > 1 ? ` +${fnum(lastAward.milestones.length - 1)}` : ""}</span>`);
    // A badge says what a milestone just said ("Ladder conquered", "Ladder
    // complete"): one of the two is enough here.
    if (!lastAward.milestones.length) (lastAward.badges || []).slice(0, 1).forEach((b) => chips.push(`<span class="vc-chip gold">${escapeHtml(b)}</span>`));
    chipRow = `<div class="vc-chips">${chips.join("")}</div>`;
    rankRow = `
      <div class="vc-rank" data-to="${span(rA, after).toFixed(1)}" data-c0="${before}" data-c1="${after}">
        <span class="vc-rank-title">${rA.icon} ${escapeHtml(rA.title)}</span>
        <div class="rank-bar"><div class="rank-fill" style="width:${from.toFixed(1)}%"></div></div>
        <span class="vc-rank-n">⚡ <b class="vc-courage">${fnum(before)}</b>${rA.next ? ` / ${fnum(rA.next.min)} ${tf("vc.toRank", "to {title}", { title: escapeHtml(rA.next.title) })}` : ""}</span>
      </div>`;
  }
  // The next step, where the thumb already is: another round of this trial and
  // the way on, side by side. Both are always there; only which one is filled
  // changes. Another round leads while the fear is still loud, up to three
  // rounds (ROUNDS_ENOUGH); after that the way on does. A trial that ran near
  // the top of the scale never points at a harder one: it leads with staying
  // here, and after three rounds of that, with stopping for today.
  const peakNum = (peak == null || Number.isNaN(+peak)) ? null : +peak;
  const heavy = suds >= 8 || (peakNum != null && peakNum >= 8) || (early && peakNum != null && peakNum >= 7);
  // Numbers are set beside numbers from the same place only (places.js); how
  // many rounds make a good visit counts them all.
  const all = trialVisits(phobiaKey, levelIdx), at = last && placeOfEntry(last), visits = trialVisits(phobiaKey, levelIdx, at);
  const live = !!last && Math.abs(Date.now() - last.ts) <= VISIT_GAP_MS;   // not an old results page opened again
  const nDone = live ? all[all.length - 1].filter((l) => l.finished !== false).length : 0;
  const otherPlace = at ? placesOf(phobiaKey).find((p) => p !== at && all.flat().some((l) => placeOfEntry(l) === p)) : null;
  const plenty = nDone >= ROUNDS_ENOUGH;
  const loud = (peakNum == null ? suds : peakNum) >= 5;
  // A trauma behind the fear: a loud trial never leads on to a harder one.
  const gentle = loud && careHas("trauma");
  const lead = early ? "again" : heavy || gentle ? (plenty ? "stop" : "again") : live && loud && !plenty ? "again" : "next";
  const plan = comeBack(phobiaKey), when = inDaysText(plan ? plan.wait : 1);
  const sug = early ? t("advice.early", "You can try this trial again whenever you’re ready.")
    : lead === "stop" ? tf("rounds.hard", "You've gone into a hard one several times. This is a good place to stop, and to come back {when}.", { when })
    : heavy ? t("advice.high", "You can repeat this trial, take an easier step or stop here for today.")
    : plenty ? tf("rounds.enough", "That's a good amount for one visit. Move on, or stop here and come back {when}.", { when })
    : lead === "next" ? ""
    : nDone === 1 ? t("rounds.one", "One round is a start. A few more while it's fresh teach you more.")
    : t("rounds.two", "One more round, or move on. Both are good.");
  const storyCards = (() => {
    // The page this trial turned — the story moving on is part of the reward.
    const S = window.Story;
    if (!S || early) return "";
    const id = S.pendingAfter(phobiaKey, levelIdx);
    const out = id ? [S.cardHTML(id)] : [];
    // The last lantern opens the end of the book; otherwise a page at Mira's
    // waits for the way home, so two pages never ask for the same tap.
    const side = S.sideWaiting();
    if (side && (!id || S.finaleNext())) out.push(S.cardHTML(side));
    return out.join("");
  })();
  // The fifth trial ends on the story, not on a list page: the chapter's
  // closing page moves up into the hero and becomes the filled button.
  const finale = isLast && !early && storyCards.includes("story-card closes");
  const cta = (who, cls, attrs, label) => `<button class="${who === lead && !finale ? "btn-primary" : "btn-ghost"}${cls}" ${attrs}>${label}</button>`;
  const here = `data-action="start-level" data-phobia="${phobiaKey}"`;
  const againBtn = cta("again", " vc-replay", `${here} data-level="${levelIdx}"`, early ? t("vc.tryAgain", "↻ Try it again") : t("vc.again", "↻ Another round"));
  const nextBtn = !isLast
    ? cta("next", "", `data-action="next-level" data-phobia="${phobiaKey}" data-level="${next}"`, tf("complete.next", "Next trial: {t}", { t: escapeHtml(lvTitle(phobiaKey, next)) }))
    : cta("next", "", `data-action="back-ladder" data-open="f-real" data-phobia="${phobiaKey}"`, realmStatus(phobiaKey).tamed
        ? t("complete.tamed", "🕊 The realm is behind you — see it")
        : t("complete.walked2", "All five faced — see the real steps"));
  const easierBtn = heavy && levelIdx > 0
    ? cta("easier", "", `${here} data-level="${levelIdx - 1}"`, tf("vc.easier", "↓ A step easier: {t}", { t: escapeHtml(lvTitle(phobiaKey, levelIdx - 1)) })) : "";
  const stopBtn = lead === "stop" ? cta("stop", "", `data-action="go-home"`, t("vc.doneToday", "Done for today")) : "";
  const heroCta = `<div class="actions vc-cta">${(lead === "next" ? [nextBtn, againBtn] : [stopBtn, againBtn, easierBtn, nextBtn]).join("")}</div>`;
  const checkInBlock = heavy ? `
    <div class="mirror-invite vc-checkin" role="note">
      <span class="bridge-invite-kicker">${t("ci.kicker", "🫶 A check-in")}</span>
      <strong>${t("ci.title", "That one ran high. How are you right now?")}</strong>
      <p>${t("ci.p", "Nothing needs to happen next. Slow your breathing for a minute, stay at this trial for a few more passes, or take a step down. Any of those is progress. If the fear is still very strong now that you're out, please reach someone who can help.")}</p>
      ${careHas("trauma") ? `<p>${t("care.ci.trauma", "With a trauma behind it, this is safer with a professional beside you. A doctor can point you to one.")}</p>` : ""}
      <div class="actions" style="margin-top:8px">
        <button class="btn-ghost" data-action="do-breathe" data-after="ladder" data-phobia="${phobiaKey}" data-level="${levelIdx}">${t("ci.breathe", "🌬️ Breathe for a minute")}</button>
        <a class="btn-ghost" href="https://findahelpline.com" target="_blank" rel="noopener">${t("ci.help", "☎️ Talk to someone — findahelpline.com")}</a>
      </div>
    </div>` : "";
  // One short page: what happened (stars, the numbers, the lantern), the
  // next step, then — only if you want them — the longer lessons. It used to
  // run to fourteen blocks with the same "Next trial" button twice.
  const firstNext = (() => {
    // After the FIRST trial in a creature or place realm: the primer, the
    // Mirror baseline and the traveler's look, offered now that the player
    // has an alarm of their own to refer to. All optional.
    if (early || !hasCreatureKit(phobiaKey) || levelIdx !== 0) return "";
    const needPrimer = !primerSeen(phobiaKey), needMirror = !getChecks(phobiaKey).length;
    const needLook = (() => { try { return localStorage.getItem("fobia.travelerMade") !== "1"; } catch { return false; } })();
    if (!needPrimer && !needMirror && !needLook) return "";
    return `
      ${foldHTML("first-next", t("first.kicker2", "A few minutes, whenever you like"), "", `
          <div class="fold-acts">
          ${needPrimer ? `<button class="btn-ghost" data-action="open-primer" data-phobia="${phobiaKey}">${t("first.primer", "🧭 The one-minute primer")}</button>` : ""}
          ${needMirror ? `<button class="btn-ghost" data-action="fear-check" data-phobia="${phobiaKey}" data-at="baseline">${t("first.mirror", "🪞 Hold up the Mirror")}</button>` : ""}
          ${needLook ? `<button class="btn-ghost" data-action="edit-character">${t("first.look", "🎨 Make the traveler yours")}</button>` : ""}
          </div>`)}`;
  })();
  const experiments = (() => {
    const ses = window.PhobiaExperiments && PhobiaExperiments.lastSessionFor(phobiaKey, levelIdx);
    if (!ses || !ses.results.length) return "";
    return `
      <div class="evidence-block">
        <h3>${t("exp.sessionH2", "🧪 Small tests you finished")}</h3>
        ${ses.results.map((r) => testLineHTML(phobiaKey, r)).join("")}
      </div>`;
  })();
  return `
    <div class="debrief victory-panel">
      ${flowStepsHTML(4)}
      <div class="vc-hero">
        ${debriefSceneHTML(phobiaKey, {
          kicker: `${escapeHtml(realmOf(phobiaKey).realmName)} · ${tf("complete.early", "Trial {n}", { n: levelIdx + 1 })}`,
          title: early ? t("complete.h2early", "You stepped out early")
            : isLast ? tf("complete.h2lit", "{realm}: the lantern is lit.", { realm: escapeHtml(realmOf(phobiaKey).realmName) })
            : t("complete.h2", "Trial complete"),
          stars: isLast && !early ? 3 : nStars, gold: !!(last && last.dare),
        })}
        ${celebration}
        ${starHero}
        ${chipRow}
        ${realityBlock || (predictionLesson ? `<p class="db-lesson">${predictionLesson}</p>` : "")}
        ${roundsHTML(visits, sug, otherPlace, at)}
        ${finale ? `<div class="vc-finale">${storyCards}</div>` : ""}
        ${heroCta}
      </div>
      ${checkInBlock}
      ${finale ? "" : storyCards}
      <div class="folds">
      ${foldHTML("vc-more", t("vc.inside", "How it went in there"), "", `
        ${statsRow}
        ${realityBlock && predictionLesson ? `<p class="db-lesson">${predictionLesson}</p>` : ""}
        ${goalList}
        ${waveBlock}
        ${visitsHTML(phobiaKey, levelIdx)}
        ${experiments}
        ${shadowStrip}
        ${rankRow}
        ${mirrorPrompt}
        ${sparkBlock}`)}
      ${foldHTML("vc-note", t("vc.note", "Write yourself a note"), "", `
        <div class="journal-row">
          <label for="journalNote">${t("journal.q", "Anything to remember?")} <span class="small">${t("journal.qSub", "(optional — what helped, what surprised you)")}</span></label>
          <textarea id="journalNote" rows="2" maxlength="500" placeholder="${phobiaKey === "dogs"
            ? escapeHtml(t("journal.phDogs", "It barked and I didn't step back. My alarm went 7 → 4 in about half a minute."))
            : escapeHtml(t("journal.ph", "What helped? What surprised you? e.g. my SUDS dropped from 7 to 4 after about 30 seconds."))}"></textarea>
          <button class="btn-ghost" id="saveJournal">${t("journal.save", "Save note")}</button>
          <span class="small" id="journalSaved" style="opacity:0; transition:opacity .25s; color:var(--ok)">${t("journal.saved", "saved")}</span>
        </div>`)}
      ${bridgeInvite}
      ${firstNext}
      </div>
      ${feedbackAskHTML(`${phobiaKey} trial ${levelIdx + 1}`)}
      <div class="db-foot">
        <button class="db-link" data-action="go-home">${t("db.home2", "Home")}</button>
        <button class="db-link" data-action="back-ladder" data-phobia="${phobiaKey}">${t("db.allTrials2", "All trials")}</button>
        <span class="fb-after"><button type="button" class="db-link" data-action="open-feedback" data-context="${escapeHtml(`${phobiaKey} trial ${levelIdx + 1}${early ? " (stepped out)" : ""}`)}">${t("fb.menu2", "Feedback")}</button></span>
      </div>
    </div>
  `;
}
