// The safety check: one optional question (fainting, a trauma, panic attacks,
// seizures), and what each answer changes.
// Classic script: index.html runs src/app/*.js in order, and they share one
// global scope — a top-level name here is visible to every later file.

"use strict";

// The answers are health information, so they live in one place only:
//   cs.care = { a: ["faint", "trauma", "panic", "seizure"],
//               said: "some" | "none" | "skip" | "",
//               n: opening cards that asked and got no answer }
// kept with the traveler and cleaned on load (progress.js, _cleanCare). Never
// a preference key (every one of those goes into a backup), never in the
// address, a log entry, the feedback note or the error journal. Backups and
// the report leave them out unless the player ticks a box (stateForExport), and
// the copy offered after a crash always does (careOutOfRaw).
//
// Asked once, on the opening card, from the second trial on; until then, and
// ever after, it is a line on the first notice, a row in Settings and in the
// lantern panel, and a button on the About page. Nothing waits for an answer.
//
// What an answer changes (search for careHas, PhobiaCare and steadyLight):
//   faint    needles: sit or lie down, on the card and on the real steps; "Hold
//            to tense" from trial 3 (it comes at 4); sit down before a headset
//   trauma   a line about going gently, with a professional; the results page
//            doesn't fill in "Next trial" while the peak was 5 or more
//   panic    what a rise does, on the card, in Calm, and after an 8 or more
//   seizure  every flashing or flickering light is held steady (so it is for
//            "Reduce motion"); a headset asks for a doctor's OK first
const CARE_CARDS = 3;      // cards that may ask before it gives up

function careOf() {
  const s = _ownSlice(activeTravelerId());
  return (s && _isObj(s.care) && s.care) || { a: [], said: "", n: 0 };
}
function careHas(id) { return careOf().a.includes(id); }
function careSet(a, said) {
  const c = _cleanCare({ a, said, n: 0 }), s = activeCharSlice();
  if (c) s.care = c; else delete s.care;
  saveState();
  careRefresh();
}
function careToggle(id) {
  const a = careOf().a;
  careSet(a.includes(id) ? a.filter((x) => x !== id) : [...a, id], "");
}

// What the 3D side reads. `steady` is asked for on every frame, so it is kept
// ready here; careRefresh runs whenever a traveler, an answer or "Reduce
// motion" changes.
let _careVrOk = false;     // "my doctor says it's OK": for this visit only
const PhobiaCare = window.PhobiaCare = {
  steady: false,
  has: (id) => careHas(id),
  // In a trial, after the player rated their fear this high.
  lineAt(v) {
    if (v < 8) return "";
    if (careHas("panic")) return t("care.hi.panic", "This may be the top of the wave. <b>It passes.</b> Calm and Step out are at the top.");
    if (careHas("trauma")) return t("care.hi.trauma", "That's very high. <b>You don't have to push through.</b> Calm and Step out are at the top.");
    return "";
  },
  get vrAsks() { return !_careVrOk && (careHas("seizure") || careHas("faint")); },
  // Before a headset goes on: what to know first. It never says no; "Not now"
  // is only the easier button.
  beforeVR(go) {
    if (!this.vrAsks) return go();
    const seizure = careHas("seizure"), faint = careHas("faint");
    const { overlay, close } = careDialog(t("care.vrT", "Before the headset"), `
      ${seizure ? `<p class="ws-say">${t("care.vrSeizure", "A headset fills your whole view, so flashing light can hit harder. Please don't use one unless your doctor says it's OK.")}</p>` : ""}
      ${faint ? `<p class="ws-say">${t("care.vrFaint", "Sit down before you put the headset on, and stay sitting.")}</p>` : ""}
      <div class="actions">
        <button type="button" class="btn-ghost" id="careVrGo">${seizure ? t("care.vrDoctor", "My doctor says it's OK") : t("care.vrSat", "I'm sitting down")}</button>
        <button type="button" class="btn-primary" data-dismiss>${t("ws.notNow", "Not now")}</button>
      </div>`);
    overlay.querySelector("#careVrGo").onclick = () => { _careVrOk = true; close(); go(); };
  },
};
function careRefresh() {
  const still = prefGet("fobia.reducedMotion") === "1" || !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  PhobiaCare.steady = still || careHas("seizure");
  document.querySelectorAll(".care-state").forEach((el) => { el.textContent = careStateText(); });
  document.querySelectorAll(".stage .heart").forEach((el) => el.classList.toggle("still", PhobiaCare.steady));
  // A tool only this answer brings out (views-trial.js, needles trial 3).
  document.querySelectorAll(".cmd-btn[data-care-for]").forEach((b) => { b.hidden = b.disabled = !careHas(b.dataset.careFor); });
  const card = document.querySelector("#trialIntro .ti-care");
  if (card) card.innerHTML = careCardHTML(card.dataset.phobia, +card.dataset.level);
  try { window.dispatchEvent(new Event("care-changed")); } catch {}
}
try { window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", () => careRefresh()); } catch {}

// ---------- words ----------
const CARE_NAMES = { faint: "Fainting", trauma: "A trauma behind a fear", panic: "Panic attacks", seizure: "Seizures" };
const careName = (id) => t(`care.${id}`, CARE_NAMES[id]);
const careQ = () => t("care.q", "Has any of this happened to you?");
// Said without naming the answer: a settings page can be read over a shoulder.
const careStateText = () => careOf().said && careOf().said !== "skip" ? t("care.state1", "Answered. You can change or delete it here.") : t("care.state0", "Four things that can make practice safer for you. Optional.");
const careAdvice = (id) => ({
  faint: () => t("care.a.faint", "Needle trials remind you to sit or lie down, and the “Hold to tense” button comes one trial earlier. Tensing your arms, legs and middle for 10 to 15 seconds can help stop a faint. Ask a doctor first if you're pregnant or have a health problem, or if nobody has checked why you faint."),
  trauma: () => t("care.a.trauma", "Start with the first trials and stop whenever you like. The results page won't push the next trial while your fear is still high. A fear like this is best faced with a professional beside you: a doctor can point you to a trauma therapist."),
  panic: () => t("care.a.panic", "Fear can shoot up, and it passes: most panic attacks last 5 to 20 minutes. Stay where you are if you can, and breathe slowly. Calm and Step out are at the top of every trial."),
  seizure: () => t("care.a.seizure", "Flashing and flickering lights are now held steady. Some light still moves, like a flame or a passing lamp. Play in a lit room, sit back and take breaks. Don't use a VR headset unless your doctor says it's OK. If a light feels wrong, cover one eye with your hand, look away and stop."),
})[id]();

// On the opening card: at most two lines, the ones that matter in this room.
// Trauma and panic are said until a trial has been faced once; where to sit,
// and what the lights do, every time.
const CARE_LIGHT = ["needles", "flying", "dark", "storms"];
function careCardHTML(phobiaKey, levelIdx) {
  const fresh = (getProgress(phobiaKey).highestCompleted ?? -1) < levelIdx;
  return [
    phobiaKey === "needles" && careHas("faint") && t("care.c.faint", "Sit or lie down for this one. If you feel faint, tense your arms, legs and middle."),
    CARE_LIGHT.includes(phobiaKey) && careHas("seizure") && t("care.c.seizure", "Flashing lights are held steady. If a light feels wrong, cover one eye, look away and stop."),
    fresh && careHas("trauma") && t("care.c.trauma", "Go gently, and stop whenever you like. This is best done with a professional beside you."),
    fresh && careHas("panic") && t("care.c.panic", "If fear shoots up, it peaks and then it passes. Calm and Step out are at the top."),
  ].filter(Boolean).slice(0, 2).map((l) => `<p>${l}</p>`).join("");
}
// Over the real-life steps, and in the form before one.
function careStepsHTML(phobiaKey) {
  const lines = [
    phobiaKey === "needles" && careHas("faint") && t("care.s.needles", "Feeling faint? Sit or lie down, and tense your arms, legs and middle. With a real needle, tell the nurse you've fainted before and ask to lie down."),
    phobiaKey === "water" && careHas("seizure") && t("care.s.waterSeizure", "Ask your doctor before you swim. Never go in alone, and tell the lifeguard about your seizures."),
    phobiaKey === "water" && careHas("faint") && !careHas("seizure") && t("care.s.waterFaint", "Ask a doctor about your fainting before you swim, and never go in alone."),
    phobiaKey === "heights" && (careHas("seizure") || careHas("faint")) && t("care.s.heights", "Stay behind a solid rail or a closed window, and take someone with you."),
    careHas("trauma") && t("care.s.trauma", "With a trauma behind this fear, plan these with a professional. A doctor can point you to one."),
    careHas("panic") && t("care.s.panic", "If panic comes, stay where you are if it's safe, breathe slowly and let it pass. Most attacks last 5 to 20 minutes."),
  ].filter(Boolean);
  return lines.length ? `<div class="care-note" role="note">${lines.map((l) => `<p>${l}</p>`).join("")}</div>` : "";
}
// In the Calm panel, under the breath.
function careCalmLine() {
  const at = parseRoute(location.hash).params || {};
  if (at.phobia === "needles" && careHas("faint")) return t("care.calm.faint", "Feeling faint? Sit or lie down, and tense your arms, legs and middle.");
  if (careHas("panic")) return t("care.calm.panic", "A panic attack feels awful, and it passes. You can stay, or step out.");
  if (careHas("trauma")) return t("care.calm.trauma", "You don't have to finish this. Stepping out is always fine.");
  return "";
}

// ---------- asking, on the opening card ----------
function careAsks() { const c = careOf(); return !c.said && c.n < CARE_CARDS; }
const careChips = () => Object.keys(CARE_NAMES).map((id) => `<button type="button" class="rc-chip care-chip${careHas(id) ? " on" : ""}" aria-pressed="${careHas(id)}" data-care="${id}">${careName(id)}</button>`).join("");
function careAskHTML() {
  return `
        <div class="ti-block ti-careq" role="group" aria-labelledby="careQ">
          <div class="ti-q" id="careQ">${careQ()}</div>
          <p class="care-why">${t("care.why", "Optional. It changes a few things to suit you, and stays on this device.")}</p>
          <div class="care-chips">${careChips()}</div>
          <div class="care-acts">
            <button type="button" class="rc-chip quiet" data-care-end="none">${t("care.none", "None of these")}</button>
            <button type="button" class="rc-chip quiet" data-care-end="skip">${t("care.skip", "Skip")}</button>
            <button type="button" class="rc-chip care-done" data-care-end="done" hidden>${t("ws.done", "Done")}</button>
          </div>
        </div>`;
}
function paintCareChips(root) {
  root.querySelectorAll("[data-care]").forEach((b) => { const on = careHas(b.dataset.care); b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
}
// The question stands where the card's own come next, and gives way to them.
// Heard on the document: the card is up before the room behind it has loaded,
// and a tap in that moment must count.
document.addEventListener("click", (e) => {
  const box = e.target.closest && e.target.closest(".ti-careq"), ask = box && box.closest(".ti-ask");
  if (!ask) return;
  const chip = e.target.closest("[data-care]"), end = e.target.closest("[data-care-end]");
  if (chip) {
    careToggle(chip.dataset.care);
    paintCareChips(box);
    const some = careOf().a.length > 0;
    box.querySelectorAll("[data-care-end]").forEach((b) => { b.hidden = (b.dataset.careEnd === "done") !== some; });
  }
  if (!end) return;
  if (end.dataset.careEnd !== "done") careSet([], end.dataset.careEnd);
  ask.classList.remove("caring");
  box.remove();
  const to = ask.querySelector(ask.classList.contains("answered") ? ".suds-chips .sc" : ".expect-chip, .suds-chips .sc");
  try { if (to && e.detail === 0) to.focus({ preventScroll: true }); } catch {}   // the keyboard follows along
}, true);
// Stepped in past the question: it asks again next time, a few times at most.
function careIgnored() {
  const c = careOf(), s = activeCharSlice();
  s.care = { a: c.a, said: c.said, n: c.n + 1 };
  saveState();
}

// ---------- the whole of it, whenever they like ----------
function careDialog(title, body) {
  const overlay = document.createElement("div");
  overlay.className = "goal-modal-overlay care-overlay";
  overlay.innerHTML = `<div class="goal-modal ws-modal care-modal" role="dialog" aria-label="${escapeHtml(title)}"><h3>${title}</h3>${body}</div>`;
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.addEventListener("click", (e) => { if (e.target === overlay || e.target.closest("[data-dismiss]")) close(); });
  return { overlay, close };
}
function openCare() {
  if (document.querySelector(".care-overlay")) return;
  const { overlay } = careDialog(t("care.title", "Safety check"), `
      <div class="ws-q">
        <span class="ws-l" id="careQd">${careQ()}</span>
        <div class="care-chips" role="group" aria-labelledby="careQd">${careChips()}<button type="button" class="rc-chip quiet" data-care-none>${t("care.none", "None of these")}</button></div>
      </div>
      <div class="care-advice" aria-live="polite"></div>
      <div class="care-stop">
        <b>${t("care.stopH", "When to stop")}</b>
        <p>${t("care.stop", "Stop if you feel faint, unwell, or more scared than you can bear. Stepping out is never a failure.")}</p>
        <p>${t("care.help", "Call your emergency number for a seizure, chest pain, or trouble breathing that doesn't ease. See a doctor or therapist if the fear stays worse for days, or gets in the way of your life.")}</p>
        <p class="care-crisis">${crisisLineHTML()}</p>
      </div>
      <p class="ws-hint">🔒 ${t("care.kept", "Your answers stay on this device and are never sent. Backups and reports leave them out, unless you tick the box there.")}</p>
      <div class="actions">
        <button type="button" class="btn-ghost" id="careDrop">${t("care.drop", "Delete my answers")}</button>
        <button type="button" class="btn-primary" data-dismiss>${t("ws.done", "Done")}</button>
      </div>`);
  const none = overlay.querySelector("[data-care-none]"), drop = overlay.querySelector("#careDrop"), advice = overlay.querySelector(".care-advice");
  const paint = () => {
    const c = careOf();
    paintCareChips(overlay);
    none.classList.toggle("on", c.said === "none"); none.setAttribute("aria-pressed", String(c.said === "none"));
    drop.hidden = !c.a.length && c.said !== "none";
    advice.innerHTML = c.a.map((id) => `<div><b>${careName(id)}</b><p>${careAdvice(id)}</p></div>`).join("");
  };
  overlay.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-care]");
    if (chip) careToggle(chip.dataset.care);
    else if (e.target.closest("[data-care-none]")) careSet([], careOf().said === "none" ? "" : "none");
    // Deleted means gone; what is left says only "don't ask again".
    else if (e.target.closest("#careDrop")) { careSet([], "skip"); overlay.querySelector("[data-care]").focus({ preventScroll: true }); }
    else return;
    paint();
  });
  paint();
}
// The row in the lantern panel (exposure.js puts it there once the trial is on).
function careRow() {
  const b = document.createElement("button");
  b.type = "button"; b.id = "hudCare";
  b.innerHTML = TrialHud.settingHTML("care", t("care.title", "Safety check"), [t("care.open", "Open")], -1);
  b.addEventListener("click", (e) => { e.stopPropagation(); openCare(); });
  return b;
}

// ---------- backups and the report ----------
// The saved state for a file. Safety answers are taken out of it; `mine` puts
// back the active traveler's, and only theirs: the others didn't tick the box.
function stateForExport(mine) {
  const s = persistableState();
  if (!_isObj(s.byCharacter)) return s;
  const by = {}, me = activeTravelerId();
  for (const id of Object.keys(s.byCharacter)) {
    const { care, ...rest } = s.byCharacter[id];
    by[id] = mine && id === me && care && care.said ? { ...rest, care: { a: care.a, said: care.said } } : rest;
  }
  return Object.assign({}, s, { byCharacter: by });
}
// The same for one saved value as text: the copy offered when a page won't open
// (router.js, showRenderRecovery). Damaged text can't be read as data, so there
// anything that looks like the answers is cut, to the end if it breaks off.
function careOutOfRaw(text) {
  if (typeof text !== "string" || !text.includes('"care"')) return text;
  try {
    const s = JSON.parse(text);
    if (_isObj(s)) for (const o of [s, ...Object.values(_isObj(s.byCharacter) ? s.byCharacter : {})]) if (_isObj(o)) delete o.care;
    return JSON.stringify(s);
  } catch {
    return text.replace(/"care"\s*:\s*(\{[^{}]*(\}|$)|\[[^[\]]*(\]|$)|"[^"]*("|$)|[^,{}[\]"]*)/g, '"care":null');
  }
}
// An import replaces everything, but a file without safety answers says
// nothing about them: a traveler who is on this device already keeps theirs.
function keepCareOnImport(st) {
  if (!st || !_isObj(st.byCharacter)) return st;
  for (const id of Object.keys(st.byCharacter)) {
    const here = _ownSlice(id);
    if (!st.byCharacter[id].care && here && here.care) st.byCharacter[id].care = here.care;
  }
  return st;
}
// The box to tick. Nothing to include, no box; off again every time.
const careIncludeHTML = (id, label) => careOf().a.length ? `<label class="care-inc"><input type="checkbox" id="${id}"> <span>${label || t("care.include", "Include my safety check answers")}</span></label>` : "";
