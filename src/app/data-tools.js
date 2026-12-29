// Theme, reminders, import / export, custom phobias, the progress card and the
// first-trial tutorial tour.
// Classic script: index.html runs src/app/*.js in order, and they share one
// global scope — a top-level name here is visible to every later file.

"use strict";

// Apply the saved theme (light or dark) by toggling a body class. CSS uses
// :root vs body.light-mode overrides for the major colour variables.
function applyTheme() {
  // (prefGet: with storage blocked, the choice made this visit still applies.)
  const pref = prefGet("fobia.theme") || "dark";
  document.body.classList.toggle("light-mode", pref === "light");
  // The in-app "Reduce motion" switch reaches the menus too, not only the
  // camera: the same class the system setting's rules key on.
  const rm = prefGet("fobia.reducedMotion") === "1";
  document.documentElement.classList.toggle("reduce-motion", rm);
  const big = prefGet("fobia.bigText") === "1";
  document.documentElement.classList.toggle("big-text", big);
  // Also keep the theme-color meta in sync so installed PWAs match
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", pref === "light" ? "#f0f4f9" : "#0f1724");
  careRefresh();   // "Reduce motion" holds the lights steady too (safety.js)
}

// A notification from the game itself. Android's Chrome (and so the Bazaar
// app) refuses `new Notification()` — "Illegal constructor" — and shows only
// what the service worker posts, so go through the worker when one runs and
// keep the constructor for desktop browsers without one. PNG icon: Android
// can't draw an SVG in the shade.
function showLocalNotification(body) {
  const title = t("brand.name", "The Tenth Lantern");
  const opts = {
    body, icon: "assets/icons/icon-192.png", badge: "assets/icons/icon-192.png",
    tag: "lanternwalk-nudge", lang: isRtl() ? "fa" : "en", dir: isRtl() ? "rtl" : "ltr",
  };
  const direct = () => { try { new Notification(title, opts); } catch {} };
  try {
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready.then((reg) => reg.showNotification(title, opts)).catch(direct);
      return;
    }
  } catch {}
  direct();
}

// Daily reminder scheduler — checks every hour while the app is open. We can't
// schedule across closed-tab time without a push server, but if the user opens
// the app any time after 22h since the last reminder, we'll fire one.
let reminderInterval = null;
function scheduleReminders(hello) {
  if (reminderInterval) clearInterval(reminderInterval);
  // The Android app keeps its own alarm, which works with the game closed: a
  // day after this visit (android/src/app/lanternwalk/Reminder.java).
  if (window.LanternShell) {
    const on = prefGet("fobia.reminders") === "1", ch = on && window.Character && window.Character.loadCharacter();
    const body = !on ? "" : ch && ch.name ? tf("remind.bodyName", "A small step today, {name}? It doesn't have to be far.", { name: ch.name }) : t("remind.body", "A small step today? It doesn't have to be far.");
    try { window.LanternShell.remind(on, on ? t("brand.name", "The Tenth Lantern") : "", body); } catch {}
    return;
  }
  // Storage can be blocked outright (cookies off, some in-app browsers):
  // getItem then throws, and at boot that blanked the whole page.
  try { if (localStorage.getItem("fobia.reminders") !== "1") return; } catch { return; }
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const tick = () => {
    if (document.querySelector(".exposure-panel #stage")) return;
    let last = 0;
    try { last = parseInt(localStorage.getItem("fobia.lastReminder") || "0", 10) || 0; } catch { return; }
    const now = Date.now();
    if (now - last > 1000 * 60 * 60 * 22) {
      try {
        const ch = window.Character && window.Character.loadCharacter();
        const name = ch?.name ? `, ${ch.name}` : "";
        showLocalNotification(ch?.name ? tf("remind.bodyName", "A small step today, {name}? It doesn't have to be far.", { name: ch.name }) : t("remind.body", "A small step today? It doesn't have to be far."));
        localStorage.setItem("fobia.lastReminder", String(now));
      } catch {}
    }
  };
  // Just switched on: say so, and let the first nudge wait for tomorrow (both
  // share one slot, so a nudge now would wipe the message at once).
  if (hello) { try { localStorage.setItem("fobia.lastReminder", String(Date.now())); } catch {} showLocalNotification(hello); }
  // Run an initial check on app load (foreground reminder for users returning)
  tick();
  reminderInterval = setInterval(tick, 1000 * 60 * 60);   // every hour
}

// Remove every saved key on this device (characters, sessions, dog
// trust, settings, diagnostics). Used by the recovery screen and Settings.
function eraseAllLocalData() {
  try {
    const ks = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith("fobia.")) ks.push(k); }
    ks.forEach(k => localStorage.removeItem(k));
  } catch {}
  // …and anything an older version left in this tab.
  try {
    const ks = [];
    for (let i = 0; i < sessionStorage.length; i++) { const k = sessionStorage.key(i); if (k && k.startsWith("fobia.")) ks.push(k); }
    ks.forEach(k => sessionStorage.removeItem(k));
  } catch {}
}
// Every saved key as it stands — what an import puts back if it can't
// finish.
function snapshotLocalData() {
  const snap = Object.create(null);
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith("fobia.")) snap[k] = localStorage.getItem(k); }
  return snap;
}
// Back to the snapshot: what changed or was added goes first (that frees the
// room), then the old values return — they fitted before. False if it can't.
function restoreLocalData(snap) {
  try {
    const cur = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith("fobia.")) cur.push(k); }
    cur.forEach((k) => { if (!(k in snap) || localStorage.getItem(k) !== snap[k]) localStorage.removeItem(k); });
    for (const k of Object.keys(snap)) if (localStorage.getItem(k) !== snap[k]) localStorage.setItem(k, snap[k]);
    return true;
  } catch { return false; }
}

// Keys export/import carry as their own sections (or never carry: the error
// log is this device's diagnostics, not the player's data).
const EXPORT_SKIP = new Set(["characters.v2", "activeCharacter.v1", "state.v1", "customPhobias.v1", "errlog.v1", "character.v1"]);
function exportedSettings() {
  const out = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith("fobia.")) continue;
      const short = k.slice(6);
      if (!EXPORT_SKIP.has(short)) out[short] = localStorage.getItem(k);
    }
  } catch {}
  return out;
}

// Import a previously-exported JSON file. Restores characters, state and
// settings into localStorage and reloads the app so all caches refresh.
function importData() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "application/json,.json";
  input.onchange = async () => {
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data || typeof data !== "object" || data.version == null) {
        alert(t("imp.bad", "This doesn't look like an export from The Tenth Lantern. Nothing was changed."));
        return;
      }
      // Check every section's shape BEFORE writing anything: a file that is
      // half right used to be written as-is and blank the app for good.
      const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
      // Ids and fear keys end up in attributes, routes and object lookups:
      // word characters and dashes only, and never a name every object
      // inherits ("__proto__", "constructor" read the prototype).
      const okId = (k) => typeof k === "string" && /^[\w-]+$/.test(k) && !(k in Object.prototype);
      const chars = data.characters == null ? null
        : (Array.isArray(data.characters) ? data.characters.filter(c => isObj(c) && okId(c.id)) : []);
      if ((data.characters != null && (!chars || !chars.length)) ||
          (data.state != null && !isObj(data.state)) ||
          (data.settings != null && !isObj(data.settings)) ||
          (data.customPhobias != null && !isObj(data.customPhobias))) {
        alert(t("imp.bad", "This doesn't look like an export from The Tenth Lantern. Nothing was changed."));
        return;
      }
      if (!confirm(t("imp.confirm", "Import this file? It will replace every traveler, session, note and setting on this device."))) return;
      if (chars) chars.forEach(c => {
        if (typeof c.name !== "string") c.name = "";
        c.name = c.name.slice(0, 24);
        if (c.primaryPhobia != null && !okId(c.primaryPhobia)) c.primaryPhobia = null;
        c.additionalPhobias = Array.isArray(c.additionalPhobias) ? c.additionalPhobias.filter(okId) : [];
      });
      if (data.state && isObj(data.state.byCharacter)) {
        for (const id of Object.keys(data.state.byCharacter)) if (!okId(id)) delete data.state.byCharacter[id];
      }
      // All or nothing: a full (or blocked) store failing halfway used to
      // leave the file's travelers next to this device's sessions. Every
      // saved key is copied first and put back if any write fails.
      let snap = null;
      try {
        snap = snapshotLocalData();
        if (chars) localStorage.setItem("fobia.characters.v2", JSON.stringify(chars));
        if (typeof data.activeCharacterId === "string" && chars && chars.some(c => c.id === data.activeCharacterId)) {
          localStorage.setItem("fobia.activeCharacter.v1", data.activeCharacterId);
        } else if (chars) {
          localStorage.setItem("fobia.activeCharacter.v1", chars[0].id);
        }
        if (data.state) {
          const st = sanitizeState(data.state);
          // An older backup carries the root aliases of one traveler's data.
          if (st._charScoped) { st.progress = {}; st.log = []; }
          keepCareOnImport(st);
          localStorage.setItem("fobia.state.v1", JSON.stringify(st));
        }
        if (data.settings) {
          for (const [k, v] of Object.entries(data.settings)) {
            // Settings are flat strings; anything else would be stored as "[object Object]".
            if (v != null && typeof v !== "object" && /^[\w.-]+$/.test(k) && !EXPORT_SKIP.has(k)) localStorage.setItem("fobia." + k, String(v));
          }
        }
        if (data.customPhobias) {
          localStorage.setItem("fobia.customPhobias.v1", JSON.stringify(cleanCustomPhobias(data.customPhobias)));
        }
      } catch (werr) {
        const back = !!snap && restoreLocalData(snap);
        alert(back
          ? t("imp.full", "This device couldn't finish storing the import — its storage is full or blocked — so it was undone: everything here is as it was.")
          : t("imp.fullLost", "This device couldn't finish storing the import — its storage is full or blocked — and not everything that was here could be put back. Your backup file still holds it all: free some space and import it again."));
        return;
      }
      alert(t("imp.done", "Imported. Reloading…"));
      location.reload();
    } catch (err) {
      alert(t("imp.err", "Couldn't read that file. Make sure it's an export from The Tenth Lantern.") + "\n\n" + err.message);
    }
  };
  input.click();
}

// ---------- Custom phobia ladders ----------
// Users can build their own phobia + ladder. We store these in localStorage and
// merge them into PHOBIAS at boot. The scene falls back to a calm narrative
// "imagined exposure" — voice + hold timer + ambient pad.
const CUSTOM_PHOBIAS_KEY = "fobia.customPhobias.v1";
function loadCustomPhobias() {
  try { return cleanCustomPhobias(JSON.parse(localStorage.getItem(CUSTOM_PHOBIAS_KEY))); }
  catch { return {}; }
}
// Keep only ladders the app can draw: an object per key with a rungs list.
// The key becomes a route and an attribute, so it's a plain word-and-dash
// key that isn't an inherited member ("__proto__", "constructor") or one of
// the built-in fears (an imported "dogs" ladder replaced the dogs). Text
// fields are strings, and a ladder needs at least one rung to be drawn.
function cleanCustomPhobias(obj) {
  const out = {};
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return out;
  const str = (v) => (typeof v === "string" ? v : v == null ? "" : String(v));
  for (const [k, c] of Object.entries(obj)) {
    if (!_fearKey(k) || (isPhobiaKey(k) && !PHOBIAS[k].isCustom)) continue;
    if (c && typeof c === "object" && Array.isArray(c.rungs)) {
      c.rungs = c.rungs.filter(r => r && typeof r === "object").map((r) => Object.assign(r, { title: str(r.title), desc: str(r.desc) }));
      if (!c.rungs.length) continue;
      for (const f of ["label", "clinicalName", "blurb"]) if (c[f] != null) c[f] = str(c[f]);
      c.id = k;
      out[k] = c;
    }
  }
  return out;
}
function saveCustomPhobias(obj) {
  try { localStorage.setItem(CUSTOM_PHOBIAS_KEY, JSON.stringify(obj)); } catch {}
}
function customPhobiaIcon() {
  return `<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#7cd1c5" stroke-width="2" stroke-linecap="round"><path d="M12 3 L4 7 V13 a8 8 0 0 0 8 8 a8 8 0 0 0 8 -8 V7 Z"/><path d="M9 12 L11 14 L15 10"/></svg>`;
}
function buildCustomPhobiaEntry(custom) {
  return {
    name: custom.clinicalName || "Custom",
    label: custom.label,
    icon: customPhobiaIcon(),
    blurb: custom.blurb || "Your own ladder.",
    levels: custom.rungs.map(r => ({ title: r.title, desc: r.desc })),
    sceneClass: "scene-custom",
    render: renderEnclosed, // 2D fallback if 3D fails
    isCustom: true,
    customId: custom.id,
  };
}
function mergeCustomPhobias() {
  const custom = loadCustomPhobias();
  for (const [key, c] of Object.entries(custom)) {
    PHOBIAS[key] = buildCustomPhobiaEntry(c);
  }
}

function viewCustom(editingKey) {
  const all = loadCustomPhobias();
  // An own key only: "custom/__proto__" opened Object.prototype as a ladder.
  const c = editingKey && Object.prototype.hasOwnProperty.call(all, editingKey) ? all[editingKey] : {
    id: "custom-" + Date.now(),
    label: "",
    clinicalName: "",
    blurb: "",
    rungs: [
      { title: "", desc: "" },
      { title: "", desc: "" },
      { title: "", desc: "" },
      { title: "", desc: "" },
      { title: "", desc: "" },
    ],
  };
  const existing = Object.entries(all);
  const list = existing.length ? `
      <section>
        <h2>${t("cu.listH2", "The ones you made")}</h2>
        <ul class="lines">
        ${existing.map(([k, c]) => {
          const nm = escapeHtml(c.label || t("cu.untitled", "Untitled")), at = `data-key="${escapeHtml(k)}"`;
          return `
          <li class="li"><span class="li-t"><strong>${nm}</strong><span class="li-s">${tf("cu.trials", "{n} trials", { n: (c.rungs || []).length })}</span></span>
            <button type="button" class="ic-btn" data-action="custom-edit" ${at} aria-label="${tf("pr.editAria", "Edit {name}", { name: nm })}" title="${t("set.edit", "Edit")}">${pageIcon("edit")}</button>
            <button type="button" class="ic-btn" data-action="custom-delete" ${at} aria-label="${tf("pr.deleteAria", "Delete {name}", { name: nm })}" title="${t("pr.delete", "Delete")}">${pageIcon("bin")}</button></li>`;
        }).join("")}
        </ul>
      </section>` : "";

  return `
    <div class="page">
      ${pageHeadHTML(t("cu.h2", "Build your own fear"), t("cu.p2", "For a fear that isn't here. Name it, then write five trials, the easiest first. They run as a guided practice, without a 3D room."))}
      <div class="custom-form">
        <label>${t("cu.name2", "What do you call it?")}
          <input id="custLabel" type="text" maxlength="40" value="${escapeHtml(c.label)}" placeholder="${t("cu.namePh", "e.g. Driving alone at night")}"/>
        </label>
        <label>${t("cu.blurb2", "Say it in one line")}
          <input id="custBlurb" type="text" maxlength="120" value="${escapeHtml(c.blurb)}" placeholder="${t("cu.blurbPh", "Fear of …")}"/>
        </label>
        <label>${t("cu.clin2", "Its clinical name, if you know it")}
          <input id="custClinical" type="text" maxlength="40" value="${escapeHtml(c.clinicalName)}" placeholder="${t("cu.optional", "optional")}"/>
        </label>
        <ol class="rung-editors">
          ${c.rungs.map((r, i) => `
            <li class="rung-editor"><span class="li-n">${i+1}</span>
              <input type="text" maxlength="40" data-rung="${i}" data-field="title" value="${escapeHtml(r.title)}" aria-label="${escapeHtml(tf("pp.rung", "Trial {n}", { n: i + 1 }))}" placeholder="${escapeHtml(i ? tf("pp.rung", "Trial {n}", { n: i + 1 }) : t("cu.first", "Trial 1: the easiest step"))}"/>
              <input type="text" maxlength="120" data-rung="${i}" data-field="desc" value="${escapeHtml(r.desc)}" aria-label="${escapeHtml(t("cu.what", "What happens in it"))}" placeholder="${escapeHtml(t("cu.what", "What happens in it"))}"/>
            </li>`).join("")}
        </ol>
        <div class="actions">
          <button class="btn-primary" id="custSaveBtn">${t("tw.keep", "Save")}</button>
          <button class="btn-ghost" data-action="open-select">${t("creator.cancel", "Cancel")}</button>
        </div>
      </div>
      ${list}
    </div>
  `;
}

function escapeHtml(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function attachCustomHandlers(editingKey) {
  const saveBtn = document.getElementById("custSaveBtn");
  if (saveBtn) saveBtn.onclick = () => {
    const label = document.getElementById("custLabel")?.value.trim();
    const clinicalName = document.getElementById("custClinical")?.value.trim();
    const blurb = document.getElementById("custBlurb")?.value.trim();
    const rungs = [...document.querySelectorAll(".rung-editor")].map(el => ({
      title: el.querySelector('[data-field="title"]').value.trim(),
      desc:  el.querySelector('[data-field="desc"]').value.trim(),
    }));
    if (!label || rungs.some(r => !r.title)) {
      alert(t("cu.need2", "Give the fear a name, and each of the five trials a title."));
      return;
    }
    const all = loadCustomPhobias();
    const id = (editingKey && Object.prototype.hasOwnProperty.call(all, editingKey)) ? editingKey : ("custom-" + Date.now());
    all[id] = { id, label, clinicalName, blurb, rungs };
    saveCustomPhobias(all);
    mergeCustomPhobias();
    go("ladder", { phobia: id });
  };
}

// ---------- Shareable progress card ----------
// Renders the user's progress as a 1080×1080 PNG via Canvas. Uses Web Share
// API when available (mobile), falls back to download.
function generateProgressCard() {
  const W = 1080, H = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  // Background gradient (matches the app's brand)
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#1f2a44");
  bg.addColorStop(1, "#0f1724");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // Subtle background spotlight
  const spot = ctx.createRadialGradient(W * 0.85, H * 0.05, 50, W * 0.85, H * 0.05, W * 0.6);
  spot.addColorStop(0, "rgba(124,209,197,.15)");
  spot.addColorStop(1, "rgba(124,209,197,0)");
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, W, H);

  // Persian mirrors the text columns to the right edge (the mini charts keep
  // time running left to right). X() maps a left-edge x to its mirror.
  const RTL = !!(window.I18n && window.I18n.isRTL());
  const X = (x) => (RTL ? W - x : x);
  ctx.direction = RTL ? "rtl" : "ltr";
  ctx.textAlign = RTL ? "right" : "left";
  // Vazirmatn when it has loaded (any Persian page loads it); else the system's.
  const FONT = (RTL ? "Vazirmatn, " : "") + "-apple-system, BlinkMacSystemFont, 'Segoe UI', Tahoma, 'Noto Sans Arabic', sans-serif";

  // Brand
  ctx.fillStyle = "#7cd1c5";
  ctx.font = `600 30px ${FONT}`;
  ctx.fillText(t("card.brand", "● THE TENTH LANTERN"), X(80), 90);
  ctx.fillStyle = "#94a3b8";
  ctx.font = `20px ${FONT}`;
  ctx.fillText(t("card.tag", "The Tenth Lantern · small steps, brave paths"), X(80), 122);

  // Character name + avatar (rendered through SVG → image)
  const ch = window.Character && window.Character.loadCharacter();
  const name = ch?.name || t("card.anon", "Anonymous");
  ctx.fillStyle = "#fff";
  ctx.font = `700 64px ${FONT}`;
  ctx.fillText(name, X(80), 220);

  // Stats
  const totalSessions = state.log.length;
  const completedRungs = Object.values(state.progress || {}).reduce((s, p) => s + (p.highestCompleted + 1), 0);
  // The shareable card is the one artefact that leaves the app, so it should
  // not claim a realm is complete on rehearsals alone.
  const ladders = Object.keys(PHOBIAS).filter((k) => realmStatus(k).walked).length;
  const realSteps = Object.keys(PHOBIAS).reduce((s, k) => s + getWorldsteps(k).length, 0);
  const days = daysPractised().length;

  function drawStat(x, y, val, label) {
    ctx.fillStyle = "#7cd1c5";
    ctx.font = `700 96px ${FONT}`;
    ctx.fillText(val, X(x), y);
    ctx.fillStyle = "#94a3b8";
    ctx.font = `500 22px ${FONT}`;
    ctx.fillText(label, X(x), y + 36);
  }
  // The card is drawn, not rendered into #app, so the Persian-digit pass
  // never sees it: every number goes through fnum here.
  drawStat( 80, 380, fnum(totalSessions),  t("card.sessions", "TOTAL SESSIONS"));
  drawStat(380, 380, fnum(completedRungs), t("card.rungs", "TRIALS FACED"));
  drawStat(680, 380, days >= 1 ? fnum(days) : "—", t("card.days", "DAYS PRACTISED"));
  drawStat( 80, 540, ladders > 0 ? fnum(ladders) : "—", t("card.valleys", "REALMS WALKED"));
  drawStat(380, 540, realSteps > 0 ? fnum(realSteps) : "—", t("card.steps", "REAL STEPS TAKEN"));

  // Per-phobia mini chart
  const myPhobias = ch
    ? [ch.primaryPhobia, ...(ch.additionalPhobias || [])].filter(Boolean)
    : Object.keys(state.progress || {});
  // Four fear rows fit above the footer: the block starts higher and the rows
  // sit closer (at 800 + 60/row the fourth row's "avg" ran into the footer).
  const lineY = 680;
  ctx.strokeStyle = "#243049";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(80, lineY); ctx.lineTo(W - 80, lineY); ctx.stroke();

  ctx.fillStyle = "#fff";
  ctx.font = `600 28px ${FONT}`;
  ctx.fillText(t("card.motion", "Your fears in motion"), X(80), 740);

  let row = 0;
  for (const key of myPhobias.slice(0, 4)) {
    const p = PHOBIAS[key]; if (!p) continue;
    const sessions = ratedOnly(state.log.filter(l => l.phobia === key));
    if (sessions.length === 0) continue;
    const baseY = 784 + row * 58;
    // Phobia label
    ctx.fillStyle = "#cbd5e1";
    ctx.font = `500 22px ${FONT}`;
    ctx.fillText(phLabel(key), X(80), baseY);
    // Mini SUDS line for this phobia (on the side away from the label)
    const chartX = RTL ? 80 : 380, chartW = W - 80 - 380, chartH = 30;
    ctx.strokeStyle = "rgba(124,209,197,.5)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    sessions.forEach((s, i) => {
      const x = chartX + (sessions.length === 1 ? chartW / 2 : (i / (sessions.length - 1)) * chartW);
      const y = baseY - (feltFor(s) / 10) * chartH;   // the peak, as the in-app chart
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    // Average of the ratings plotted above
    const avg = meanFelt(sessions).toFixed(1);
    ctx.fillStyle = "#94a3b8";
    ctx.font = `500 20px ${FONT}`;
    ctx.fillText(tf("card.avg", "average peak {n}", { n: avg }), X(80), baseY + 24);
    row++;
  }

  // Footer
  ctx.fillStyle = "#5a6478";
  ctx.font = `500 20px ${FONT}`;
  ctx.fillText(t("card.footer", "The Tenth Lantern · a practice game, not therapy"), X(80), H - 44);

  // Output
  canvas.toBlob((blob) => {
    if (!blob) return;
    const file = new File([blob], "lanternwalk-progress.png", { type: "image/png" });
    if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({
        files: [file],
        title: t("card.shareTitle", "My progress in The Tenth Lantern"),
        text: tf("card.shareText", "{s} sessions, {r} trials faced.", { s: totalSessions, r: completedRungs }),
      }).catch(() => {/* user cancelled */});
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "lanternwalk-progress.png";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  }, "image/png");
}

// Export all data as a JSON file the user can save / re-import later. The
// safety check's answers go in only when the player ticked the box for it.
function exportData({ care = false } = {}) {
  const data = {
    version: 2,
    exportedAt: new Date().toISOString(),
    characters: window.Character ? window.Character.loadCharacters() : [],
    activeCharacterId: window.Character ? window.Character.activeCharacterId() : null,
    // Without the root aliases of the active traveler's slice (they're
    // rebuilt on load): the data is all in byCharacter.
    state: stateForExport(care),
    customPhobias: loadCustomPhobias(),
    // Every other fobia.* key: settings, language, dog trust and names,
    // achievements — so a backup brings back the whole game, not just the log.
    settings: exportedSettings(),
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `lanternwalk-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // (An iPhone asks before it downloads; taken back after a second, there was
  // nothing left to save by the time someone said yes.)
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ---------- First-run tutorial tour ----------
// Steps the new user through: 1) looking and walking, 2) what this place
// offers, 3) the lantern (progress, and everything you can do), 4) Calm and
// Step out. Each step shows a card with an arrow at the thing it names.
function runTutorialTour(stage, phobiaKey) {
  // Strip any orphan tour overlays from previous mounts. The tour is appended
  // to document.body, so if the user navigates between scenes before finishing
  // the tour, the old overlay sticks around and a fresh one gets stacked on
  // top — which used to render as duplicate "1 OF 4" cards on screen.
  document.querySelectorAll(".tour-overlay").forEach(el => el.remove());
  // Mark the tour as seen on first show, not on dismiss. This means if the
  // user re-enters a scene without finishing, they don't see it again — the
  // tour is a one-time orientation, not a per-scene popup.
  try { localStorage.setItem("fobia.tutorialSeen", "1"); } catch {}
  // isCoarsePointer() is this (classic) script's helper. IS_COARSE_POINTER is a
  // const inside the 3D module's scope and is NOT visible here — referencing it
  // threw on every first run and killed the tour before it rendered.
  const isTouch = isCoarsePointer() || ("ontouchstart" in window);
  // What the user actually DOES in this specific scene — keyed off the phobia
  // so the orientation never teaches the wrong mental model (the old tour told
  // dog users to "grip the rail / splash the water"). Character-driven scenes
  // are walk-up-and-interact; the button bar is a secondary affordance on
  // desktop and the PRIMARY one on touch, so the copy differs per input.
  const interactCopy = isTouch ? {
    dogs: t("tour.i.dogs.m", "Walk up with the joystick, then tap the dog to pet it. When there's something to try — a treat, a ball, calling it over — its button comes up at the bottom."),
    heights: t("tour.i.heights.m", "Walk to the edge with the joystick and look down when you're ready. Tap things in the world to interact."),
    spiders: t("tour.i.spiders.m", "Walk a little closer at your own pace. Tap the spider to lower a glass over it."),
    snakes: t("tour.i.snakes.m", "Walk toward the snake slowly. When there's something to try, its button comes up at the bottom."),
    dark: t("tour.i.dark.m2", "Walk into the dark with the joystick. A flashlight and matches are behind the hand button — the coach will count what they do."),
    enclosed: t("tour.i.enclosed.m", "Walk in with the joystick, then use the button at the bottom to close the door, ride the lift, or slide into the scanner. The door always opens."),
    needles: t("tour.i.needles.m", "Walk up to the tray, or take the chair. The button at the bottom does the next step, and nothing happens until you press it."),
    flying: t("tour.i.flying.m", "Walk to the window or down the aisle with the joystick. In your seat, the button at the bottom loosens your hands or names a noise."),
    water: t("tour.i.water.m", "Walk down to the water with the joystick, as far as you like. The button at the bottom touches the water, lets you float, or takes you back."),
  } : {
    dogs: t("tour.i.dogs.d", "Walk up to the dog, then click it to pet. Click the floor to throw a ball (shift-click for a treat)."),
    heights: t("tour.i.heights.d", "Walk to the edge and look down when you're ready. Click things in the world to interact."),
    spiders: t("tour.i.spiders.d", "Walk a little closer at your own pace. Click the spider to lower a glass over it."),
    snakes: t("tour.i.snakes.d", "Walk toward the snake slowly. Hold still and it stays calm."),
    dark: t("tour.i.dark.d", "Walk into the dark at your pace. Hold F for a flashlight — the coach will count what it does."),
    enclosed: t("tour.i.enclosed.d", "Walk in, then click the door (or press E) to close it. In the lift, E rides; in the scanner, E slides you in or out. The door always opens."),
    needles: t("tour.i.needles.d", "Walk up to the tray, or take the chair. E does the next step, and nothing happens until you press it."),
    flying: t("tour.i.flying.d", "Walk to the window or down the aisle. In your seat, E loosens your hands or names a noise."),
    water: t("tour.i.water.d", "Walk down to the water, as far as you like. E touches the water, lets you float, or takes you back."),
  };
  const sceneAction = interactCopy[phobiaKey]
    || (isTouch
      ? t("tour.i.any.m", "Use the button at the bottom of the scene, and stay as long as you can.")
      : t("tour.i.any.d", "Use the button at the bottom of the scene, and stay as long as you can."));
  const steps = [
    {
      target: () => stage.querySelector("canvas") || stage,
      title: t("tour.g1t", "This is the scene"),
      text: isTouch
        ? t("tour.g1m", "Swipe to look around. Use the joystick to walk.")
        : t("tour.g1d", "Drag with your mouse to look around. WASD or arrows to walk."),
      arrow: "down",
    },
    {
      target: () => stage.querySelector("canvas") || stage,
      title: t("tour.g2t", "How to interact"),
      text: sceneAction,
      arrow: "down",
    },
    {
      target: () => document.getElementById("hudMore"),
      title: t("tour.g3t", "Stay with it"),
      text: t("tour.g3c", "Your lantern fills while you stay. Tap it to see what this trial asks; the hand button shows everything you can do."),
      arrow: "down",
    },
    {
      target: () => document.getElementById("calmBtn"),
      title: t("tour.g4t", "Pause any time"),
      text: t("tour.g4b", "Calm softens the room and holds the trial while you breathe. Step out leaves — never a failure."),
      arrow: "down",
    },
  ];
  // The nine open realms teach their own loop as it becomes relevant, so the
  // orientation there is two cards on the two things that never move: the
  // corner that lets you stop, and the lantern that holds the rest. It
  // doesn't stop the game — no dimmed screen, input goes straight through,
  // and the first step you take puts it away.
  let soft = false;
  if (hasCreatureKit(phobiaKey)) { soft = true; steps.splice(0, steps.length - 2); steps.reverse(); }
  let i = 0;
  const overlay = document.createElement("div");
  overlay.className = "tour-overlay" + (soft ? " soft" : "");
  document.body.appendChild(overlay);
  // A soft card leaves with the first step: a movement key, or a touch on
  // the joystick.
  const MOVE_KEYS = ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
  const onMoveKey = (e) => { if (MOVE_KEYS.includes(e.code)) done(); };
  const onStick = (e) => { if (e.target && e.target.closest && e.target.closest(".joystick")) done(); };
  if (soft) {
    window.addEventListener("keydown", onMoveKey);
    window.addEventListener("pointerdown", onStick, true);
  }
  function show(stepIdx) {
    overlay.innerHTML = "";
    const step = steps[stepIdx];
    const target = step.target();
    const r = target ? target.getBoundingClientRect() : null;
    // Skip steps whose target is missing or has no size — never spotlight
    // empty space.
    if (!target || !r || r.width < 4 || r.height < 4) {
      if (stepIdx + 1 < steps.length) return show(stepIdx + 1);
      return done();
    }
    // Spotlight ring around target
    const spot = document.createElement("div");
    spot.className = "tour-spot";
    Object.assign(spot.style, {
      left: (r.left - 6) + "px",
      top:  (r.top - 6)  + "px",
      width:  (r.width + 12) + "px",
      height: (r.height + 12) + "px",
    });
    overlay.appendChild(spot);
    // Card with arrow
    const card = document.createElement("div");
    card.className = "tour-card tour-arrow-" + step.arrow;
    const remaining = steps.length - stepIdx - 1;
    card.innerHTML = `
      ${steps.length > 1 ? `<div class="tour-step">${tf("tour.of", "{a} of {b}", { a: stepIdx + 1, b: steps.length })}</div>` : ""}
      <h3>${step.title}</h3>
      <p>${step.text}</p>
      <div class="tour-actions">
        ${steps.length > 1 ? `<button class="btn-ghost" id="tourSkip">${t("tour.skip", "Skip")}</button>` : ""}
        <button class="btn-primary" id="tourNext">${stepIdx === steps.length - 1 ? t("tour.gotIt", "Got it") : t("tour.next", "Next")}</button>
      </div>
    `;
    // Position the card just below or above the target
    const cardW = 280;
    const margin = 20;
    let left = Math.max(margin, Math.min(window.innerWidth - cardW - margin, r.left + r.width / 2 - cardW / 2));
    let top = r.bottom + 16;
    if (top + 240 > window.innerHeight) {
      top = Math.max(margin, r.top - 240 - 16);
      card.classList.remove("tour-arrow-down");
      card.classList.add("tour-arrow-up");
    }
    Object.assign(card.style, { left: left + "px", top: top + "px" });
    overlay.appendChild(card);
    // The tour shows on a 3 s delay — if the user already navigated away the
    // overlay (and its buttons) may be gone. Bail instead of throwing.
    const skipBtn = document.getElementById("tourSkip");
    const nextBtn = document.getElementById("tourNext");
    if (!nextBtn) { done(); return; }
    if (skipBtn) skipBtn.onclick = done;
    nextBtn.onclick = () => {
      if (stepIdx + 1 < steps.length) show(stepIdx + 1); else done();
    };
  }
  function done() {
    window.removeEventListener("keydown", onMoveKey);
    window.removeEventListener("pointerdown", onStick, true);
    try { localStorage.setItem("fobia.tutorialSeen", "1"); } catch {}
    overlay.classList.add("dismiss");
    setTimeout(() => overlay.remove(), 350);
  }
  // A beat for the room to fade in (and the countdown, for players who turned
  // it on) before the card points at anything.
  const cdOn = !!document.querySelector(".countdown");
  const t0 = Date.now();
  const ready = () => {
    if (!overlay.isConnected || overlay.classList.contains("dismiss")) return;
    // Not over the opening card or a scene that hasn't arrived (up to ~8 s).
    if (stage.classList.contains("pre-start") || (!stage.querySelector("canvas") && Date.now() - t0 < 8000)) { setTimeout(ready, 300); return; }
    show(i);
  };
  setTimeout(ready, cdOn ? 3000 : 1400);
}
