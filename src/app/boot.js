// Streaks, voice presets, the consent gate — and boot().
// Classic script: index.html runs src/app/*.js in order, and they share one
// global scope — a top-level name here is visible to every later file.

"use strict";

// Daily streak: count distinct day-strings in the active character's log,
// counting backwards from today, stopping at the first gap.
function computeStreak() {
  if (!state.log || !state.log.length) return 0;
  const dayKey = (ts) => {
    const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime();
  };
  const days = new Set(state.log.map(l => dayKey(l.ts)));
  let n = 0;
  // Step by CALENDAR day (re-normalising to local midnight each time), not a
  // fixed 86.4M ms — a DST day is 23 or 25 hours, so the old fixed step landed
  // an hour off midnight and broke the streak across the transition.
  const cursor = new Date(dayKey(Date.now()));
  // Today isn't over: with no trial yet today, the streak still stands from
  // yesterday back (it read 0 every morning until the day's first trial).
  if (!days.has(cursor.getTime())) cursor.setDate(cursor.getDate() - 1);
  while (days.has(dayKey(cursor.getTime()))) {
    n++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return n;
}

// Apply the character's saved voice preset to PhobiaVoice on every render
// so the spoken cues match the user's chosen tone (calm / encouraging / brief).
function applyVoicePreset() {
  const c = window.Character && window.Character.loadCharacter();
  if (!c || !window.PhobiaVoice || !window.PhobiaVoice.setRate) return;
  const rate = c.voicePreset === "calm" ? 0.78
             : c.voicePreset === "brief" ? 1.04
             : c.voicePreset === "encouraging" ? 0.90
             : 0.85;
  window.PhobiaVoice.setRate(rate);
}

// ---------- First-run notice (consent) ----------
// Shown once before anything else: what this is (a practice game, not
// therapy), that data never leaves the device, that the user is always in
// control, and where real help lives. Re-readable from the About page.
const CONSENT_KEY = "fobia.consent.v1";
// prefGet / prefSet (boot-guards.js) keep the answer in memory when storage
// is blocked — it was asked again before every scene.
function hasConsented() {
  return prefGet(CONSENT_KEY) === "1";
}
// Three short lines and a phone number (about 40 words — it was 95, and it
// stands between the first tap and the first room): what this is (and
// isn't), that progress stays on the device, that every scene can be left. The
// long form lives on the About page ("Read more").
function showConsent(rereading, onOk) {
  if (document.querySelector(".consent-overlay")) return;
  const touch = isCoarsePointer();
  const overlay = document.createElement("div");
  overlay.className = "goal-modal-overlay consent-overlay";
  overlay.innerHTML = `
    <div class="goal-modal consent-modal" role="dialog" aria-modal="true" aria-label="${t("consent.title", "Before you begin")}">
      <h3 class="consent-h">${brandLamp()} ${t("consent.title", "Before you begin")}</h3>
      <ul class="consent-list">
        <li><span>🎮</span><span>${t("consent.game3", "A practice game about how fear works — not therapy, and no substitute for a professional.")}</span></li>
        <li><span>🔒</span><span>${t("consent.privacy4", "Your progress stays on this device.")} <a href="${PRIVACY_URL}" target="_blank" rel="noopener">${t("legal.privacy", "Privacy policy")}</a></span></li>
        <li><span>🚪</span><span>${touch
          ? t("consent.control3m", "Leave any scene, any time. “Calm” gives you a breath.")
          : t("consent.control3d", "Leave any scene, any time — Esc grounds you.")}</span></li>
      </ul>
      <p class="consent-crisis">☎️ ${t("consent.crisis2", "In crisis right now?")} <a href="https://findahelpline.com" target="_blank" rel="noopener">findahelpline.com</a>${isRtl() ? /* «|» — a «·» beside Persian digits reads as a zero (see faDigitsIn) */ " | اورژانس اجتماعی <b>۱۲۳</b> | صدای مشاور بهزیستی <b>۱۴۸۰</b>" : ""}</p>
      <div class="actions" style="margin-top:14px">
        ${rereading ? "" : `<button class="btn-ghost" id="consentAbout">${t("consent.more", "Read more")}</button>`}
        <button class="btn-primary" id="consentOk">${rereading ? t("consent.close", "Close") : t("consent.ok", "I understand — begin")}</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.querySelector("#consentOk").onclick = () => {
    prefSet(CONSENT_KEY, "1");
    overlay.remove();
    try { window.dispatchEvent(new Event("consent-given")); } catch {}
    if (typeof onOk === "function") { try { onOk(); } catch (e) { console.warn("[consent]", e); } }
  };
  const aboutBtn = overlay.querySelector("#consentAbout");
  // Reading more isn't agreeing: the notice comes back with the next trial.
  if (aboutBtn) aboutBtn.onclick = () => {
    overlay.remove();
    go("about");
  };
}

// The title screen is read before the notice is: the first visit lands on
// the valley and the name, and the notice comes with the first tap on any of
// its buttons — which then carries on to where that tap was going. Every
// other route (a deep link, a shared trial) still shows it at boot.
function gateTitleScreenOnConsent() {
  const v = document.getElementById("view");
  if (!v || hasConsented()) return;
  const onTap = (e) => {
    if (hasConsented()) { v.removeEventListener("click", onTap, true); return; }
    const btn = e.target && e.target.closest && e.target.closest("button[data-action]");
    if (!btn || ["open-settings", "open-menu", "toggle-lang"].includes(btn.dataset.action)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    // Whoever taps a fear is on the way to it: its room starts loading while
    // the notice is read.
    fetchAhead(btn.dataset.phobia);
    showConsent(false, () => { v.removeEventListener("click", onTap, true); btn.click(); });
  };
  v.addEventListener("click", onTap, true);
}

function fetchAhead(k) {
  if (!isPhobiaKey(k) || !realmOpen(k) || !window.Scene3D || !window.Scene3D.preload) return;
  try { window.Scene3D.preload(k); window.Scene3D.prefetch({ realm: k, level: 0 }); } catch {}
}

// ---------- Boot ----------
// Wait for the deferred src/character.js + src/phobia-info.js to load before
// the first render — that way the welcome page can use the avatar SVG and
// phobia info from the start.
function boot() {
  // Scope state to the active character (must run after character.js loads)
  activateCharacterState();
  // Merge any user-defined custom phobias into PHOBIAS
  mergeCustomPhobias();
  applyTheme();
  applyVoicePreset();
  scheduleReminders();
  // Warm caches for heavy assets (the next realm's code and models) in the
  // background. The 3D entry loads async — the title screen no longer waits
  // for three.js — so it may land after boot; prefetch once it has.
  const warm = () => setTimeout(() => {
    let realm = null, level = 0;
    // A link straight into a trial or a realm page loads that realm itself.
    if (route.params && route.params.phobia) return;
    try { if (window.Character && window.Character.loadCharacter()) { const ct = continueTarget(); realm = ct.key; level = ct.level; } } catch {}
    try { window.Scene3D.prefetch({ realm, level }); } catch {}
  }, 1500);
  if (window.Scene3D && window.Scene3D.prefetch) warm();
  else window.addEventListener("scene3d-ready", warm, { once: true });
  // Which link brought them (?ref=reddit): kept for the feedback note, if they
  // write one; sent nowhere by itself.
  try {
    const ref = (new URLSearchParams(location.search).get("ref") || "").replace(/[^\w.-]/g, "").slice(0, 32);
    if (ref && !prefGet("fobia.ref")) prefSet("fobia.ref", ref);
  } catch {}
  // Honor the URL on first load so refreshes / shared links land correctly
  const route = location.hash ? parseRoute(location.hash) : { view: "welcome", params: {} };
  render(route.view, route.params);
  // First visit: the honest-welcome notice comes before anything is played —
  // on the title screen, with the first tap (gateTitleScreenOnConsent, wired
  // in attachHandlers); anywhere else, right away.
  if (!hasConsented() && route.view !== "welcome") showConsent(false);
  // Make sure the URL bar matches what we rendered
  const expected = "#" + serializeRoute(route.view, route.params);
  if (location.hash !== expected) {
    _suppressHashSync = true;
    history.replaceState({ view: route.view, params: route.params }, "", expected);
    _suppressHashSync = false;
  }
  // Initial load also starts at the top — covers the case where the browser
  // restored a scroll position from a previous visit and our SPA route is
  // about to land them on a different view.
  if (typeof scrollToTop === "function") scrollToTop();
}
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
