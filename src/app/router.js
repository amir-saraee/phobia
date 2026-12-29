// The hash router and render(): parse / serialize routes, go(), and the view
// switch.
// Classic script: index.html runs src/app/*.js in order, and they share one
// global scope — a top-level name here is visible to every later file.

"use strict";

// ---------- Routing ----------
// Hash-based router. Each view has a stable URL — refresh keeps you on the
// same page, browser back/forward works, and you can deep-link friends to a
// specific phobia ladder or your insights page.
const root = document.getElementById("app");
let _suppressHashSync = false;

function serializeRoute(view, params = {}) {
  switch (view) {
    // Home is the one hub: the camp map and the threshold page it replaced
    // answer at "/" too (old links to /fears and /begin still land home).
    case "welcome":   return "/";
    case "select":    return "/";
    case "threshold": return "/";
    case "traveler":  return params.fresh ? "/traveler/new" : "/traveler";
    case "demo":      return "/try";
    case "quiz":      return "/check";
    case "about":     return "/about";
    case "journal":   return "/journal";
    case "story":     return "/story";
    case "valley":    return "/valley";
    case "walk":      return "/walk" + (params.who && params.who !== "nima" ? "/" + params.who : "");
    case "report":    return "/report";
    case "insights":  return "/insights";
    case "profiles":  return "/profiles";
    case "custom":    return "/custom" + (params.editing ? "/" + encodeURIComponent(params.editing) : "");
    case "ladder":    return "/" + encodeURIComponent(params.phobia || "");
    case "phobia-progress": return "/" + encodeURIComponent(params.phobia) + "/progress";
    case "exposure":  return "/" + encodeURIComponent(params.phobia) + "/exposure/" + (params.level ?? 0);
    case "complete":  return "/" + encodeURIComponent(params.phobia) + "/done/" + (params.level ?? 0);
    default:          return "/";
  }
}

function parseRoute(hash) {
  const path = (hash || "").replace(/^#/, "");
  const parts = path.replace(/^\//, "").split("/").filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
  if (parts.length === 0) return { view: "welcome", params: {} };
  switch (parts[0]) {
    case "fears":    return { view: "welcome",   params: {} };
    case "begin":    return { view: "welcome",   params: {} };
    case "try":      return { view: "demo",      params: {} };
    case "check":    return { view: "quiz",      params: {} };
    case "about":    return { view: "about",     params: {} };
    case "journal":  return { view: "journal",   params: {} };
    case "story":    return { view: "story",     params: {} };
    case "valley":   return { view: "valley",    params: {} };
    case "walk":     return { view: "walk",      params: { who: parts[1] === "leyla" ? "leyla" : "nima" } };
    case "report":   return { view: "report",    params: {} };
    case "insights": return { view: "insights",  params: {} };
    case "profiles": return { view: "profiles",  params: {} };
    case "traveler": return { view: "traveler",  params: parts[1] === "new" ? { fresh: true } : {} };
    case "me":       return { view: "traveler",  params: {} };   // (an old address)
    case "custom":   return { view: "custom",    params: { editing: parts[1] || null } };
  }
  // Phobia-scoped routes (built-in or custom)
  const phobia = parts[0];
  // An own key only: "constructor" or "toString" found Object's members.
  if (isPhobiaKey(phobia)) {
    // Clamp the level to the ladder's real range — an out-of-range / non-numeric
    // / negative index (bad deep link, or a custom ladder later trimmed shorter)
    // used to crash viewExposure/viewComplete on `lv.title` and blank the page.
    const rawLvl = parts[2] != null ? parseInt(parts[2], 10) : 0;
    const maxLvl = ((PHOBIAS[phobia].levels && PHOBIAS[phobia].levels.length) || 5) - 1;
    const lvl = Math.max(0, Math.min(maxLvl, Number.isFinite(rawLvl) ? rawLvl : 0));
    if (parts[1] === "progress") return { view: "phobia-progress", params: { phobia } };
    // (Pages that are part of another now: old links still land somewhere.)
    if (parts[1] === "predict")  return { view: "exposure", params: { phobia, level: lvl } };
    if (parts[1] === "rate")     return { view: "complete", params: { phobia, level: lvl } };
    if (parts[1] === "exposure") return { view: "exposure", params: { phobia, level: lvl } };
    if (parts[1] === "done")     return { view: "complete", params: { phobia, level: lvl } };
    return { view: "ladder", params: { phobia } };
  }
  return { view: "welcome", params: {} };
}

// We control scroll behaviour explicitly: every navigation (in-app click,
// hash change, initial load) starts the new page at top. The browser's
// "scroll restoration" feature would interfere — turn it off so it doesn't
// fight with our scrollToTop().
if ("scrollRestoration" in history) {
  try { history.scrollRestoration = "manual"; } catch {}
}

function go(view, params) {
  params = params || {};
  const hash = "#" + serializeRoute(view, params);
  if (location.hash !== hash) {
    // Remember how far down this page was, on its own history entry: Back
    // brings the player to the same place in the list they left.
    try { history.replaceState(Object.assign({}, history.state, { scrollY: Math.round(window.scrollY || 0) }), ""); } catch {}
    _suppressHashSync = true;
    history.pushState({ view, params }, "", hash);
    _suppressHashSync = false;
  }
  render(view, params);
  // SPA navigation should always start the new page at the top — otherwise
  // the previous page's scroll position bleeds into the next view (e.g. you
  // scroll halfway down the home grid, click a phobia, and land mid-ladder
  // unable to see its title). `instant` skips smooth-scroll so users don't
  // see a fly-by.
  scrollToTop();
}

// The same, in place of the current history entry. The trial loop — a trial, its
// results, the next trial — is one stretch of play: Back from any of it goes
// home, never into a trial that would start over.
function goReplace(view, params) {
  params = params || {};
  const hash = "#" + serializeRoute(view, params);
  try { history.replaceState({ view, params }, "", hash); } catch {}
  render(view, params);
  scrollToTop();
}

// popstate (Back / Forward) is handled separately so we DO restore the prior
// scroll position when the user uses browser navigation. Hashchange + a click
// on an in-app button always go to the top.
function scrollToTop() {
  try {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  } catch {
    window.scrollTo(0, 0);
  }
  // Some mobile browsers track scroll on document.documentElement / body
  // differently; reset both to be safe.
  if (document.documentElement) document.documentElement.scrollTop = 0;
  if (document.body) document.body.scrollTop = 0;
}

// One render per navigation. Back / Forward between hashes fires popstate AND
// hashchange, and both rendered — every page drew twice (a trial page built
// its scene twice), and the second render's scroll-to-top threw away the
// place Back was meant to restore. popstate only notes the entry it landed
// on; hashchange renders. When the URL didn't change (no hashchange follows),
// popstate renders itself.
let _lastRenderedHash = null;
let _popEntry;                // undefined: this hashchange isn't a history step
function restoreScroll(st) {
  const y = st && Number.isFinite(st.scrollY) ? st.scrollY : 0;
  if (!(y > 0)) { scrollToTop(); return; }
  const to = () => { try { window.scrollTo({ top: y, left: 0, behavior: "instant" }); } catch { window.scrollTo(0, y); } };
  to();
  requestAnimationFrame(to);   // once more after the page's first layout pass
}
// ---- Back closes what is on top, and never throws a trial away ----
// Android's Back (and the edge swipe that sits exactly where a thumb drags to
// look around) used to navigate under an open menu / story page / breathing
// panel, and walked silently out of a live trial with nothing logged. Now a
// Back press is first offered to whatever is on top: an overlay closes; a
// trial in progress steps out the proper way (to its results). The history
// step the press already took is undone with forward(), and the two
// navigations' events are swallowed so nothing re-renders.
let _backEat = 0;             // hashchange events still to swallow
let _backFwd = false;         // the undo's own popstate is still to come
let _backThen = null;         // what to run once we're back on the entry
function closeTopForBack() {
  const q = (s) => document.querySelector(s);
  let el;
  if ((el = q(".story-ov .st-skip"))) { el.click(); return true; }
  // (The last one: the safety check can open over the first notice.)
  if ((el = [...document.querySelectorAll(".goal-modal-overlay")].pop())) {
    // The first notice over a trial opened from a link: Back means "not now".
    // Taking the notice away and staying left a card whose button could never
    // start anything, so the step back is taken (or Home, if there is none).
    if (el.classList.contains("consent-overlay") && !hasConsented() && document.getElementById("stage")) {
      el.remove();
      if (location.hash === _lastRenderedHash) go("welcome");
      return false;
    }
    // Its own way out first: some have something to finish when they close.
    const out = el.querySelector("[data-dismiss], #wsCancel, #fbClose, #wsDone");
    if (out) out.click();
    if (el.isConnected) el.remove();
    return true;
  }
  if (q(".settings-drawer")) { closeSettings(); return true; }
  if (q(".menu-drawer")) { closeMenu(); return true; }
  if ((el = q(".page-breath .sb-close, .stage-breath:not(.gone) .sb-close"))) { el.click(); return true; }
  try {
    if (window.PhobiaFear && window.PhobiaFear.isGrounding && window.PhobiaFear.isGrounding()) {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
      return true;
    }
  } catch {}
  // A trial that has begun: Back is "Step out" — the stay is kept.
  const stage = q(".exposure-panel #stage");
  const out = q("#continueBtn");
  if (stage && out && !stage.classList.contains("pre-start") && !stage.classList.contains("leaving")) {
    _backThen = () => { try { out.click(); } catch {} };
    return true;
  }
  return false;
}
function backUndoDone() {
  if (_backFwd || _backEat > 0) return;
  clearTimeout(_backTimer);
  const then = _backThen; _backThen = null;
  if (then) then();
}
let _backTimer = 0;
window.addEventListener("hashchange", (e) => {
  if (_backEat > 0) { _backEat--; e.stopImmediatePropagation(); backUndoDone(); return; }
  if (_suppressHashSync) return;
  const entry = _popEntry; _popEntry = undefined;
  const route = parseRoute(location.hash);
  render(route.view, route.params);
  // A link or a typed hash starts at the top; Back / Forward returns to the
  // place on that page the player left.
  if (entry === undefined) scrollToTop(); else restoreScroll(entry);
});
window.addEventListener("popstate", (e) => {
  if (_backFwd) {             // landed back on the entry Back had left
    _backFwd = false;         // (its hashchange, if one is due, is swallowed next)
    backUndoDone();
    return;
  }
  if (!_suppressHashSync && closeTopForBack()) {
    _backEat = location.hash !== _lastRenderedHash ? 2 : 0;
    _backFwd = true;
    // Safety: if there was nothing to go forward to, don't stay deaf.
    clearTimeout(_backTimer);
    _backTimer = setTimeout(() => {
      _backFwd = false; _backEat = 0; _backThen = null;
      if (location.hash !== _lastRenderedHash) { const r = parseRoute(location.hash); render(r.view, r.params); }
    }, 900);
    try { history.forward(); } catch {}
    return;
  }
  if (location.hash !== _lastRenderedHash) { _popEntry = e.state || null; return; }
  const route = parseRoute(location.hash);
  render(route.view, route.params);
  restoreScroll(e.state);
});

// The brand's lantern glyph — header, title screen, wordmarks. Inline SVG so
// it follows the text colour and needs no request.
// The game's own mark: a glass dome with something looking back.
function brandMark() {
  return `<svg class="lw-lamp" viewBox="0 0 24 32" aria-hidden="true" focusable="false"><circle cx="12" cy="3.4" r="1.7" fill="currentColor"/><path d="M4 26V14.5a8 8 0 0 1 16 0V26z" fill="rgba(255,200,110,.13)" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M2.2 28.6h19.6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M6.6 16.6c1.4-.6 3.2.2 4 2-1.6 1.2-3.7.4-4-2zM17.4 16.6c-1.4-.6-3.2.2-4 2 1.6 1.2 3.7.4 4-2z" fill="#ffc86b"/></svg>`;
}
// The story's lantern: the trial's flame and the loading cue.
function brandLamp() {
  return `<svg class="lw-lamp" viewBox="0 0 24 32" aria-hidden="true" focusable="false"><path d="M12 1.5v3.5M7 5h10" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/><path d="M6.5 8h11l2 3v12l-2 3h-11l-2-3V11z" fill="rgba(255,200,110,.16)" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path class="lw-lamp-flame" d="M12 12.2c3 3.3 3 6.3 0 8.8c-3-2.5-3-5.5 0-8.8z" fill="#ffc86b"/></svg>`;
}

// Three lines, drawn — the "☰" character sits off-centre in half the fonts
// a phone falls back to.
function menuGlyph() {
  return `<svg class="tb-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
}

// A page that throws while drawing used to leave the screen blank with no way
// out but clearing site data (and with it, everything). Catch it, log it, and
// offer the way back: the title screen, a copy of the data, or a clean start.
// Screens that became part of another one. The URL is rewritten in place,
// so Back never returns to an address that only redirects.
const VIEW_ALIAS = { select: "welcome", threshold: "welcome" };
function render(view, params) {
  if (VIEW_ALIAS[view]) view = VIEW_ALIAS[view];
  // An old address (a bookmark to /fears, /begin, a trial's /predict/ or /rate/
  // page) is rewritten to the one it now opens.
  if (/^#\/(fears|begin)(\/|$)|^#\/[^/]+\/(predict|rate|breathe)(\/|$)/.test(location.hash || "")) {
    const h = "#" + serializeRoute(view, params || {});
    if (location.hash !== h) { try { history.replaceState(history.state, "", h); } catch {} }
  }
  _lastRenderedHash = location.hash;
  try { renderView(view, params); if (isRtl()) faDigitsIn(document.getElementById("app")); pageTitle(); }
  catch (err) {
    try { console.warn("[Phobiarium] render failed:", err); } catch {}
    try { pushErrLog({ ts: Date.now(), msg: ("render " + view + ": " + String((err && err.message) || err)).slice(0, 300), route: safeRoute() }); } catch {}
    showRenderRecovery(view);
  }
}
// Persian pages: every number a view wrote with Latin digits (counts, stars,
// "/5", seconds) is rewritten in Persian digits — text nodes only, never
// attributes, inputs or anything marked English (the report's English
// version carries lang=en).
function faDigitsIn(root) {
  if (!root || typeof document.createTreeWalker !== "function") return;
  const skip = (el) => !el || !!el.closest("script, style, textarea, input, select, code, pre, [lang='en'], .no-fa-digits");
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const todo = [];
  let n;
  while ((n = w.nextNode())) if (/[0-9·]/.test(n.nodeValue) && !skip(n.parentElement)) todo.push(n);
  // The "·" separator, set beside Persian digits, reads as a zero: «۳ · ۵»
  // looked like «۳۰۵» (Persian ۰ is a small dot or ring). A vertical bar is
  // the separator Persian pages use, and it can't be mistaken for a digit.
  for (const t of todo) t.nodeValue = fnum(t.nodeValue).replace(/ ?· ?/g, " | ");
}
function showRenderRecovery(view) {
  const root = document.getElementById("app");
  if (!root) return;
  root.innerHTML = `
    <main id="view" role="main" class="render-recovery">
      <div class="card" style="max-width:520px;margin:12vh auto;padding:24px">
        <h2 style="margin-top:0">${t("rec.title", "Something on this page didn't load")}</h2>
        <p>${t("rec.body", "Your saved data may be damaged, or this page hit a bug. Nothing has been deleted.")}</p>
        <div class="actions" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:16px">
          ${view !== "welcome" ? `<button class="btn-primary" id="recHome">${t("rec.home", "Back to the start")}</button>` : ""}
          <button class="btn-ghost" id="recSave">${t("rec.save", "Save a copy of my data")}</button>
          <button class="btn-ghost" id="recReset">${t("rec.reset", "Erase data and start over")}</button>
        </div>
      </div>
    </main>`;
  const home = document.getElementById("recHome");
  if (home) home.onclick = () => { location.hash = "#/"; };
  document.getElementById("recSave").onclick = () => {
    const dump = {};
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith("fobia.")) dump[k] = careOutOfRaw(localStorage.getItem(k)); } } catch {}
    const blob = new Blob([JSON.stringify(dump, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `phobiarium-raw-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
  };
  document.getElementById("recReset").onclick = () => {
    if (!confirm(t("rec.confirm", "Erase every traveler, session and setting on this device? This can't be undone."))) return;
    eraseAllLocalData();
    location.hash = "#/";
    location.reload();
  };
}
function renderView(view, params) {
  // Leaving a live trial any way but "Step out" (Home, a typed address) walks
  // out of it: it isn't logged. ("Step out" has logged it by now.)
  const live = !!document.querySelector(".exposure-panel #stage");
  window.__trialBegin = null;   // (the last room's own: a tap on a new card must not reach it)
  // Tear down any active 3D scene + audio + voice before swapping the DOM
  if (window.Scene3D && typeof window.Scene3D.unmount === "function") {
    window.Scene3D.unmount();
  }
  if (window.Valley) window.Valley.leave();
  if (window.Walk) window.Walk.leave();
  if (live) dropTrialInFlight();   // (after the unmount, which still reads it)
  // Shell vignettes (camp fire, realm heroes) are per-view; drop them too.
  if (window.ShellScenes && typeof window.ShellScenes.unmountAll === "function") {
    window.ShellScenes.unmountAll();
  }
  if (window.PhobiaVoice) window.PhobiaVoice.stop();
  // Leaving the traveler creator drops its unsaved draft (views-journey.js):
  // kept, it came back as the creator for whoever was active next time.
  if (view !== "traveler") { try { _travelerDraft = null; _travelerFrom = ""; } catch {} }
  if (window._landingAudio) {
    try { window._landingAudio.stop(); } catch {}
    window._landingAudio = null;
  }
  // A closed realm (see LAUNCH_OPEN) answers every one of its routes — map
  // link, deep link, old bookmark — with its "coming soon" page.
  if (params && params.phobia && isPhobiaKey(params.phobia) && !realmOpen(params.phobia) &&
      ["ladder", "phobia-progress", "exposure", "complete"].includes(view)) {
    view = "soon";
  }
  // Fetch an open realm's scene code while the player is still on its ladder
  // or its opening card, so the trial itself mounts without a wait.
  if (params && params.phobia && view !== "soon" && window.Scene3D && window.Scene3D.preload) {
    window.Scene3D.preload(params.phobia);
  }
  // Three kinds of page. Home draws its own top bar over the valley; a trial
  // is the room, full screen, with nothing of the site around it; every
  // other page wears the slim bar (the lantern goes home, ☰ holds the rest).
  const isHome = view === "welcome";
  const isTrial = view === "exposure" || view === "demo" || view === "valley" || view === "walk";
  document.body.classList.toggle("home-mode", isHome);
  document.body.classList.toggle("trial-mode", isTrial);
  document.body.classList.remove("landing-mode");
  const appEl = document.getElementById("app");
  if (appEl) appEl.classList.remove("landing-mode");
  // Immersive views draw their own full-bleed 3D stage and own the whole
  // screen, so the document behind must not scroll — on iOS a scrollable body
  // under a fixed stage means every drag fights the address bar.
  const isImmersive = view === "traveler";
  document.body.classList.toggle("mob-immersive", isImmersive);
  // Any leftover tutorial overlays from a previous mount must be removed,
  // otherwise they linger on body when the view re-renders.
  document.querySelectorAll(".tour-overlay").forEach(el => el.remove());
  // The bar used to carry a menu, the brand and its tagline, courage, the
  // traveler's badge, the language and a Camp button — six things to read on
  // every page. It carries the way home and the menu; the rest is in ☰.
  const html = `
    <a class="skip-link" href="#view">${t("a11y.skip", "Skip to main content")}</a>
    <header class="brand topbar" role="banner">
      <button type="button" class="tb-home" id="home" aria-label="${t("a11y.toHome", "Phobiarium — home")}">${brandMark()}<span class="lw-name">${t("brand.name", "Phobiarium")}</span></button>
      <nav class="nav-actions" aria-label="${t("a11y.nav", "App navigation")}">
        <button class="tb-icon" id="menuBtn" title="${t("nav.menu", "Menu")}" aria-label="${t("a11y.openMenu", "Open menu")}">${menuGlyph()}</button>
      </nav>
    </header>
    <main id="view" role="main"></main>
  `;
  root.innerHTML = html;
  const v = document.getElementById("view");
  // (A plain "#view" is an address here, and an unknown one goes Home: the
  // skip link threw a trial in progress away.)
  root.querySelector(".skip-link").addEventListener("click", (e) => { e.preventDefault(); v.focus(); v.scrollIntoView(); });
  // Set focus to main content for screen readers when navigating
  if (v && v.setAttribute) { v.setAttribute("tabindex", "-1"); }
  if (view === "welcome")     v.innerHTML = window.Opening && Opening.due() ? Opening.view() : viewArrival();
  if (view === "traveler")    v.innerHTML = viewTraveler(params.fresh);
  if (view === "ladder")      v.innerHTML = viewLadder(params.phobia);
  if (view === "soon")        v.innerHTML = viewRealmSoon(params.phobia);
  if (view === "exposure")    v.innerHTML = viewExposure(params.phobia, params.level);
  // The instant demo IS the dogs first rung — same view, same mount — with a
  // flag the exposure chrome reads: no character needed (Body falls back to
  // its defaults), the exit goes to an invitation instead of the rate flow,
  // and nothing writes ladder progress. Seven screens stood between a new
  // visitor and the first 3D moment; this is the shortcut past all of them.
  if (view === "demo")      { window.__demoMode = true; v.innerHTML = viewExposure("dogs", 0); }
  else if (window.__demoMode) window.__demoMode = false;
  if (view === "quiz")        v.innerHTML = viewQuiz();
  // A page found on your own needs no signpost: seeing insights or the report
  // retires the camp nudge that would have pointed there.
  if (view === "insights")    markNudgeDone("insights");
  if (view === "report")      markNudgeDone("report");
  if (view === "complete") {
    // No trial behind the link (a fresh profile, a guessed URL): say so,
    // instead of a "Trial faced" with nothing faced.
    v.innerHTML = lastEntryOf(params.phobia, params.level) ? viewComplete(params.phobia, params.level) : viewNoTrial(params.phobia, params.level);
  }
  if (view === "insights")    v.innerHTML = viewInsights();
  // The Story Book holds the chapters, what you've learned, and the Sparks —
  // one book instead of two. #/journal opens it on the Sparks tab.
  if (view === "journal" || view === "story") {
    v.innerHTML = window.Story
      ? window.Story.viewBook({ tab: view === "journal" ? "sparks" : "chapters", sparksHTML: sparksGridHTML() })
      : viewJournal();
  }
  if (view === "about")       v.innerHTML = viewAbout();
  if (view === "valley")      v.innerHTML = window.Valley.view();
  if (view === "walk")        v.innerHTML = window.Walk.view(params && params.who);
  if (view === "report")      v.innerHTML = viewReport();
  if (view === "profiles")    v.innerHTML = viewProfiles();
  if (view === "custom")      v.innerHTML = viewCustom(params.editing);
  if (view === "phobia-progress") v.innerHTML = viewPhobiaProgress(params.phobia);

  // Background ambient pad — runs on non-exposure views when music is enabled
  ensureAmbient(view);

  attachHandlers(view, params);
  if (view === "custom")    attachCustomHandlers(params.editing);
  if ((view === "story" || view === "journal") && window.Story) window.Story.mountBook();
  // A frame for the page (and its loading card) to paint before the scene is
  // built — then build, unless the player already left.
  if (view === "exposure" || view === "demo") {
    const key = view === "demo" ? "dogs" : params.phobia, lvl = view === "demo" ? 0 : params.level;
    const stageEl = document.getElementById("stage");
    // Enter pressed before the room is there to hear it is remembered, as a tap
    // on "Step in" is (handlers.js, ti-begin).
    const early = (e) => {
      if (e.key !== "Enter" || e.repeat || (e.target && e.target.closest && e.target.closest("button, a, input, textarea, select, summary"))) return;
      document.querySelector("#trialIntro .ti-go")?.click();
    };
    const mountNow = () => {
      window.addEventListener("keydown", early);
      requestAnimationFrame(() => setTimeout(() => {
        window.removeEventListener("keydown", early);
        if (!stageEl || !stageEl.isConnected) return;
        mountExposure(key, lvl);
      }, 0));
    };
    // A deep link into a trial used to start the scene (the barking dog,
    // the drop) running behind the first-visit notice, before anyone agreed
    // to anything. The scene waits for the notice now.
    if (typeof hasConsented === "function" && !hasConsented()) {
      window.addEventListener("consent-given", () => { if (stageEl && stageEl.isConnected) mountNow(); }, { once: true });
      showConsent(false);
    } else mountNow();
  }
  if (view === "ladder") mountShell3D(view, params);
  if (view === "valley") window.Valley.mount();
  if (view === "walk") window.Walk.mount();
  // The trial these two pages lead to is made ready while they are read.
  if ((view === "ladder" || view === "complete") && isPhobiaKey(params.phobia) && realmOpen(params.phobia)) {
    const n = PHOBIAS[params.phobia].levels.length, ct = continueTarget();
    const to = view === "ladder" ? { realm: params.phobia, level: Math.min(n - 1, (getProgress(params.phobia).highestCompleted ?? -1) + 1) }
      : params.level + 1 < n ? { realm: params.phobia, level: params.level + 1 } : { realm: ct.key, level: ct.level };
    setTimeout(() => { if (v && v.isConnected && window.Scene3D && window.Scene3D.prefetch) window.Scene3D.prefetch(to); }, 700);
  }
  // The title screen is the SVG valley now; only the creator stands in the room.
  if (view === "traveler") mountRoomStage(view);
  if (view === "traveler")  attachTravelerHandlers();
  upgradeFaces(root);

  // Move focus to the new view's heading so keyboard + screen-reader users
  // don't get stranded on the just-removed element (which drops focus to
  // <body>, forcing a full re-Tab and announcing nothing). Never focus INTO
  // the WebGL canvas on exposure — focus the container instead.
  try {
    requestAnimationFrame(() => {
      if (!v || !v.isConnected) return;
      const h = (view !== "exposure") ? v.querySelector("h1, h2") : null;
      const target = h || v;
      if (h && !h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    });
  } catch {}

  // ---- View entrance animation ----
  // Trigger the fade-up animation by toggling the .view-enter class. Strip
  // it after the animation finishes so future re-renders can re-trigger it.
  // Skipped for the exposure scene because the canvas already does its own
  // smooth scene-ready fade — stacking animations looks janky.
  if (v && view !== "exposure" && view !== "welcome" && view !== "threshold") {
    v.classList.remove("view-enter");
    // Force a reflow so removing+adding the class re-runs the animation
    void v.offsetWidth;
    v.classList.add("view-enter");
    setTimeout(() => v && v.classList.remove("view-enter"), 500);
  }
}

// The tab (and a screen reader's page announcement) names the page: its own
// heading, then the game. It used to say the same thing on every page.
function pageTitle() {
  const brand = t("brand.name", "Phobiarium");
  const app = document.getElementById("app");
  const h = app && app.querySelector("h1, h2");
  // A <br> in the heading is a space in the title («خوش برگشتی، سارا», not
  // «خوش برگشتی،سارا»): textContent drops it.
  let txt = "";
  if (h) { const c = h.cloneNode(true); c.querySelectorAll("br").forEach((b) => b.replaceWith(" ")); txt = c.textContent.replace(/\s+/g, " ").trim(); }
  if (!pageTitle.base || pageTitle.lang !== isRtl()) { pageTitle.base = document.title; pageTitle.lang = isRtl(); }
  // A heading that already names the game ("About Phobiarium") isn't
  // followed by the name again.
  document.title = !txt || txt === brand ? pageTitle.base
    : txt.includes(brand) ? txt.slice(0, 80) : `${txt.slice(0, 60)} — ${brand}`;
}
