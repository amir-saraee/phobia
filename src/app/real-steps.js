// The Real Path: the steps out in the world. Before one, a few taps on what the
// player fears will happen and whether they think they can cope; after it, what
// happened and how they coped, with the two side by side.
// Classic script: index.html runs src/app/*.js in order, and they share one
// global scope — a top-level name here is visible to every later file.

"use strict";

// What it is stored as, per character:
//   cs.stepPlans[phobia]   guesses waiting for the player to come back: { step,
//                          ts, fear, text, cope, guess }. Kept apart from
//                          cs.worldsteps, whose length is the count of steps done.
//   cs.worldsteps[phobia]  steps done: { step, suds, ts, v, before?, after? }.
//                          `before` is the plan; `after` is { happened, cope,
//                          note }. Older records have neither.
// `fear` is an id from realm-data.js, "own" (their words, in `text`) or null
// (not sure). `cope`: "yes" | "part" | "no", asked before and after.
//
// Nothing gates: a step can be marked done without a guess, any question can be
// left out, and the courage it pays is the same whatever the answers are.

// The fears the real thing can answer, by step: [id, first step, last step].
// Out there a dog can bite and a person can faint, so ones no trial can test
// are fair questions here.
const REAL_FEARS = {
  dogs: [["run", 2], ["jump", 3], ["bite", 3]],
  spiders: [["run", 2], ["lose", 2, 3], ["crawl", 3], ["bite", 4]],
  snakes: [["strike", 3]],
  heights: [["swim", 0], ["fall", 2], ["freeze", 2]],
  dark: [["noise", 1], ["someone", 1]],
  enclosed: [["tight", 0], ["stuck", 0], ["faint", 1]],
  needles: [["woozy", 1], ["faint", 3], ["pain", 4], ["rush", 4]],
  flying: [["scene", 2], ["stuck", 3], ["crash", 4]],
  water: [["tight", 1], ["touch", 2], ["under", 3]],
};
function realFears(phobiaKey, step) {
  return [...COPING_FEARS.map((f) => f.id), ...(REAL_FEARS[phobiaKey] || []).filter(([, a, b = 9]) => step >= a && step <= b).map(([id]) => id)];
}
// The feared thing in words; "" when they weren't sure. raw: English, for the report.
function planFearText(phobiaKey, b, raw) {
  if (!b || !b.fear) return "";
  return b.fear === "own" ? (b.text || "") : fearText(phobiaKey, b.fear, raw);
}

function stepPlans(phobiaKey) {
  const cs = activeCharSlice();
  if (!_isObj(cs.stepPlans)) cs.stepPlans = {};
  if (!Array.isArray(cs.stepPlans[phobiaKey])) cs.stepPlans[phobiaKey] = [];
  return cs.stepPlans[phobiaKey];
}
function stepPlan(phobiaKey, step) { return stepPlans(phobiaKey).find((p) => p.step === step) || null; }
function saveStepPlan(phobiaKey, plan) {
  dropStepPlan(phobiaKey, plan.step);
  stepPlans(phobiaKey).push(plan);
  saveState();
}
function dropStepPlan(phobiaKey, step) {
  const list = stepPlans(phobiaKey), i = list.findIndex((p) => p.step === step);
  if (i >= 0) list.splice(i, 1);
}
// The newest guess still waiting, in any realm that is open: home asks about it.
function waitingPlan() {
  const all = activeCharSlice().stepPlans;
  let best = null;
  for (const k of Object.keys(_isObj(all) ? all : {})) {
    if (!PHOBIAS[k] || !realmOpen(k) || !Array.isArray(all[k])) continue;
    for (const p of all[k]) if (bridgeOf(k)[p.step] && !worldstepDone(k, p.step) && (!best || (p.ts || 0) > (best.plan.ts || 0))) best = { phobia: k, plan: p };
  }
  return best;
}
function completeWorldstep(phobiaKey, step, suds, after) {
  const list = getWorldsteps(phobiaKey);
  if (list.some((w) => w.step === step)) return null;
  const rec = { step, suds: Number.isFinite(suds) ? suds : null, ts: Date.now(), v: 2 };   // v: see worldstepOld
  const plan = stepPlan(phobiaKey, step);
  if (plan) { const { step: _s, ...before } = plan; rec.before = before; }
  if (after) rec.after = after;
  list.push(rec);
  dropStepPlan(phobiaKey, step);
  saveState();
  awardCourage(30 + 10 * step, t("courage.real", "a real-world step"));
  return rec;
}

// ---------- words ----------
const canCopeText = (v) => v === "yes" ? t("ws.canYes", "I can cope") : v === "part" ? t("ws.canMaybe", "Maybe I can cope") : v === "no" ? t("ws.canNo", "I can't cope") : "";
const didCopeText = (v) => v === "yes" ? t("ws.didYes", "I coped") : v === "part" ? t("ws.didJust", "I only just coped") : v === "no" ? t("ws.didNo", "I didn't cope") : "";
const happenedText = (v) => v === "yes" ? t("rc.yes", "That happened.") : v === "part" ? t("rc.part", "Partly.") : v === "no" ? t("rc.no", "That didn't happen.") : "";
const fearNumber = (n) => Number.isFinite(n) ? tf("ws.fearN", "Fear: {n} out of 10", { n }) : "";
// Their own words come from a text box, so they get their own direction.
const quoted = (text) => text ? tf("camp.sayLine", "“{line}”", { line: `<bdi>${escapeHtml(text)}</bdi>` }) : "";

// Before and after, side by side. "" for a step with neither.
function beforeAfterHTML(phobiaKey, rec) {
  const b = rec.before, a = rec.after || {};
  if (!b && !rec.after) return "";
  const was = b ? [quoted(planFearText(phobiaKey, b)), canCopeText(b.cope), fearNumber(b.guess)] : [];
  const is = [b && b.fear ? happenedText(a.happened) : "", a.note ? quoted(a.note) : "", didCopeText(a.cope), fearNumber(rec.suds)];
  const col = (h, lines) => { const l = lines.filter(Boolean); return l.length ? `<div><b>${h}</b>${l.map((x) => `<span>${x}</span>`).join("")}</div>` : ""; };
  return `<div class="ws-ba">${col(t("ws.before", "Before"), was)}${col(t("ws.after", "After"), is)}</div>`;
}
// One line under them, from what they said and nothing else.
function stepSay(rec) {
  const b = rec.before || {}, a = rec.after || {};
  if (a.cope === "no") return t("ws.sayNo", "That was a hard one, and it's good to know. A smaller version, or someone you trust beside you, is a fair next try. If this fear gets in the way of your life, a doctor or therapist can help.");
  if (!a.cope) return t("ws.sayWent", "You went. That's the step.");
  if (a.happened === "yes") return a.cope === "part" ? t("ws.sayYesJust", "It happened, and you got through it.") : t("ws.sayYesCoped", "It happened, and you coped with it.");
  if (b.cope === "no") return a.cope === "part" ? t("ws.sayDoubtJust", "You didn't think you could cope. You only just did, and that still counts.") : t("ws.sayDoubt", "You didn't think you could cope, and you did.");
  if (b.cope === "part") return a.cope === "part" ? t("ws.sayUnsureJust", "You weren't sure you could cope. You only just did, and that still counts.") : t("ws.sayUnsure", "You weren't sure you could cope, and you did.");
  return a.cope === "part" ? t("ws.sayJust", "You only just coped, and that still counts.") : t("ws.sayCoped", "You went, and you coped.");
}

// ---------- on the realm's page, and home ----------
// Under a step: its guess, if one is waiting, and the two things to tap.
function stepOpenHTML(phobiaKey, step) {
  const plan = stepPlan(phobiaKey, step), at = `data-phobia="${phobiaKey}" data-step="${step}"`;
  const line = plan ? [quoted(planFearText(phobiaKey, plan)), canCopeText(plan.cope), fearNumber(plan.guess)].filter(Boolean).join(" · ") : "";
  return `
          ${plan ? `<p class="bridge-plan">${t("wp.said", "You said:")} ${line || t("ti.notSure", "Not sure")}</p>` : ""}
          <div class="bridge-acts">
            <button class="btn-ghost bridge-btn" data-action="${plan ? "do-worldstep" : "plan-worldstep"}" ${at}>${plan ? t("bridge.didThis", "I did this") : t("wp.btn", "Before I go")}</button>
            <button class="linklike" data-action="${plan ? "plan-worldstep" : "do-worldstep"}" ${at}>${plan ? t("rc.change", "Change") : t("bridge.didThis", "I did this")}</button>
          </div>`;
}
function waitingPlanHTML() {
  const w = waitingPlan();
  if (!w) return "";
  const said = quoted(planFearText(w.phobia, w.plan)), at = `data-phobia="${w.phobia}" data-step="${w.plan.step}"`;
  return `
      <section class="come-back ready" aria-label="${escapeHtml(t("wp.homeK", "Your next real step"))}">
        <div class="cb-t"><strong>${t("wp.homeK", "Your next real step")}</strong><p>${escapeHtml(bridgeOf(w.phobia)[w.plan.step].t)}${said ? `<br>${tf("wp.homeSaid", "You said: {f}", { f: said })}` : ""}</p></div>
        <button type="button" class="btn-ghost" data-action="do-worldstep" ${at}>${t("bridge.didThis", "I did this")}</button>
      </section>`;
}

// ---------- the two forms ----------
function wsQuestion(name, label, opts, cur) {
  return `
      <div class="ws-q">
        <span class="ws-l" id="wsl-${name}">${label}</span>
        <div class="ws-chips" role="radiogroup" aria-labelledby="wsl-${name}" data-name="${name}">
          ${opts.map(([v, l, quiet]) => `<button type="button" class="rc-chip${quiet ? " quiet" : ""}${v === cur ? " on" : ""}" role="radio" aria-checked="${v === cur}" data-v="${v}">${l}</button>`).join("")}
        </div>
      </div>`;
}
function wsNumber(id, label, value) {
  const has = Number.isFinite(value);
  return `
      <div class="ws-q">
        <span class="ws-l" id="lbl-${id}">${label}</span>
        ${sudsScale(id, has ? value : 5, { picked: has })}
      </div>`;
}
// Opens a form and keeps what is tapped in `pick`. `ready(pick)` says when it
// can be saved; `onClose` runs once it is put away.
function wsDialog(aria, body, pick, ready, onClose) {
  const overlay = document.createElement("div");
  overlay.className = "goal-modal-overlay";
  overlay.innerHTML = `<div class="goal-modal ws-modal" role="dialog" aria-label="${escapeHtml(aria)}">${body}</div>`;
  document.body.appendChild(overlay);
  const close = () => { overlay.remove(); if (onClose) onClose(); };
  const sync = () => { const s = overlay.isConnected && overlay.querySelector("#wsSave"); if (s) s.disabled = !ready(pick); };
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay || e.target.closest("#wsCancel")) return close();
    const chip = e.target.closest(".ws-chips .rc-chip");
    if (chip) {
      const row = chip.parentElement;
      pick[row.dataset.name] = chip.dataset.v;
      row.querySelectorAll(".rc-chip").forEach((c) => { const on = c === chip; c.classList.toggle("on", on); c.setAttribute("aria-checked", String(on)); });
      const own = overlay.querySelector("#wsOwn");
      if (own && row.dataset.name === "fear") { own.hidden = chip.dataset.v !== "own"; if (!own.hidden) own.focus(); }
    }
    const n = e.target.closest(".suds-chips .sc");
    if (n) pick[n.parentElement.dataset.for] = +n.dataset.v;
    sync();
  });
  overlay.addEventListener("input", sync);
  sync();
  return { overlay, close };
}
const wsText = (id, text, ph) => `<input type="text" id="${id}" class="ws-text" dir="auto" maxlength="140" autocomplete="off" value="${escapeHtml(text || "")}" placeholder="${escapeHtml(ph)}" aria-label="${escapeHtml(ph)}"`;
const wsHead = (s) => `
      <span class="bridge-invite-kicker">${t("ws.kicker", "🌍 The Real Path")}</span>
      <h3>${escapeHtml(s.t)}</h3>`;
function redrawBehind() {
  const r = parseRoute(location.hash);
  render(r.view, r.params);
  if (r.view === "ladder") setTimeout(() => showFold(".f-real"), 60);
}

function openStepPlanModal(phobiaKey, step) {
  const s = bridgeOf(phobiaKey)[step];
  if (!s || worldstepDone(phobiaKey, step)) return;
  const old = stepPlan(phobiaKey, step), pick = {};
  if (old) Object.assign(pick, { fear: old.fear || "none", cope: old.cope, wpGuess: old.guess == null ? undefined : old.guess });
  const { overlay, close } = wsDialog(t("wp.aria", "Before a real-world step"), `${wsHead(s)}
      ${careStepsHTML(phobiaKey)}
      ${wsQuestion("fear", t("expect.q4", "What do you fear will happen?"), [
        ...realFears(phobiaKey, step).map((id) => [id, escapeHtml(fearText(phobiaKey, id))]),
        ["own", t("wp.own", "Something else")], ["none", t("ti.notSure", "Not sure"), true]], pick.fear)}
      ${wsText("wsOwn", old && old.text, t("wp.ownPh", "In your own words"))}${pick.fear === "own" ? "" : " hidden"}/>
      ${wsQuestion("cope", t("wp.copeQ", "Do you think you can cope?"), [["yes", t("ans.yes", "Yes")], ["part", t("ans.maybe", "Maybe")], ["no", t("ans.no", "No")]], pick.cope)}
      ${wsNumber("wpGuess", t("predict.label2", "How high do you expect your fear to get?"), pick.wpGuess)}
      <p class="ws-hint">${t("wp.hint", "It's kept here. Come back when you've been.")}</p>
      <div class="actions">
        ${old ? `<button class="btn-ghost" id="wpDrop">${t("wp.drop", "Delete")}</button>` : ""}
        <button class="btn-ghost" id="wsCancel">${t("ws.notNow", "Not now")}</button>
        <button class="btn-primary" id="wsSave">${t("wp.save", "Keep it")}</button>
      </div>`, pick, (p) => !!p.fear && (p.fear !== "own" || !!document.getElementById("wsOwn").value.trim()));
  if (old) overlay.querySelector("#wpDrop").onclick = () => { dropStepPlan(phobiaKey, step); saveState(); close(); redrawBehind(); };
  overlay.querySelector("#wsSave").onclick = () => {
    saveStepPlan(phobiaKey, {
      step, ts: Date.now(), fear: pick.fear === "none" ? null : pick.fear,
      ...(pick.fear === "own" ? { text: overlay.querySelector("#wsOwn").value.trim().slice(0, 140) } : {}),
      ...(pick.cope ? { cope: pick.cope } : {}), ...(Number.isFinite(pick.wpGuess) ? { guess: pick.wpGuess } : {}),
    });
    close();
    redrawBehind();
  };
}

function openWorldstepModal(phobiaKey, step) {
  const s = bridgeOf(phobiaKey)[step];
  if (!s || worldstepDone(phobiaKey, step)) return;
  const plan = stepPlan(phobiaKey, step), feared = planFearText(phobiaKey, plan), pick = {};
  let done = false;
  const { overlay, close } = wsDialog(t("ws.aria", "Record a real-world step"), `${wsHead(s)}
      ${feared ? wsQuestion("happened", `${tf("wp.homeSaid", "You said: {f}", { f: quoted(feared) })}<br>${t("rc.didQ", "Did that happen?")}`,
        [["yes", t("ans.yes", "Yes")], ["part", t("ans.partly", "Partly")], ["no", t("ans.no", "No")]]) : ""}
      ${wsQuestion("cope", t("ws.copeQ", "Did you cope?"), [["yes", t("ans.yes", "Yes")], ["part", t("ans.just", "Only just")], ["no", t("ans.no", "No")]])}
      ${wsNumber("wsSuds", t("ws.q2", "At its worst out there, how scared were you?"))}
      ${wsText("wsNote", "", t("ws.notePh", "What happened? (optional)"))}/>
      <div class="actions">
        <button class="btn-ghost" id="wsCancel">${t("ws.notYet", "Not yet")}</button>
        <button class="btn-primary" id="wsSave">${t("ws.save2", "Save")}</button>
      </div>`, pick, (p) => Number.isFinite(p.wsSuds), () => {
    // Said once they are done reading, not over it.
    if (!done) return;
    showAchievement(t("ach.real", "A real-world step"), t("ach.realP", "You faced it out there — that's worth more than any trial in here."), "🌍");
    checkMilestones();
  });
  overlay.querySelector("#wsSave").onclick = () => {
    const note = overlay.querySelector("#wsNote").value.trim().slice(0, 140), after = {};
    if (pick.happened) after.happened = pick.happened;
    if (pick.cope) after.cope = pick.cope;
    if (note) after.note = note;
    const rec = completeWorldstep(phobiaKey, step, pick.wsSuds, Object.keys(after).length ? after : null);
    if (!rec) return close();
    done = true;
    // The page behind is redrawn now, so it is right however this closes.
    redrawBehind();
    overlay.querySelector(".ws-modal").innerHTML = `${wsHead(s)}
      ${beforeAfterHTML(phobiaKey, rec)}
      <p class="ws-say">${stepSay(rec)}</p>
      <div class="actions"><button class="btn-primary" id="wsCancel">${t("ws.done", "Done")}</button></div>`;
    setTimeout(() => { const b = overlay.querySelector("#wsCancel"); if (b) b.focus({ preventScroll: true }); }, 80);
  };
}
