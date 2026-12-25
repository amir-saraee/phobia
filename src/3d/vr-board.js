// The trial's buttons and lines, inside VR.
//
// A headset shows only what the scene draws: the page's own Step out, Calm,
// questions and hints are nowhere to be seen in there. So the trial's
// interface (src/app/hud.js) is read off the page a few times a second and
// painted on two boards that travel with the player. It stays ONE interface:
// a press on a board is a press on the page's own button, and nothing here
// decides what is offered or when.
//
//   the belt     Step out, Calm, and what you can do: low, under the view,
//                always there, never in front of what you came to look at
//   the card     the same board, up at eye level, when the trial itself asks
//                something (a question, the breath, the hold is met)
//   the line     somebody telling you something; nothing to press

import * as THREE from "three";

const W = 1024;                 // canvas pixels across a board
const PAD = 40, GAP = 18, ROW = 104;
const ROLE = {
  gold: ["#ffcf7d", "#241a08"], calm: ["#1d5a5c", "#d9fff7"], blue: ["#2f58b8", "#ffffff"],
  dark: ["#262d45", "#f3f6ff"], pale: ["#e9dfc9", "#241a08"],
};

function makeSheet(order) {
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = 256;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
    map, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false,
  }));
  mesh.renderOrder = order; mesh.visible = false; mesh.frustumCulled = false;
  mesh.userData.noCollide = mesh.userData.noPick = true;
  mesh.raycast = () => {};       // the world's own picking never meets it
  const x = canvas.getContext("2d");
  return {
    canvas, map, mesh, x,
    fit(h) {
      h = Math.max(64, Math.min(1400, Math.ceil(h / 4) * 4));
      if (canvas.height !== h) { canvas.height = h; map.dispose(); } else x.clearRect(0, 0, W, h);
      return h;
    },
    dispose() { mesh.geometry.dispose(); mesh.material.dispose(); map.dispose(); if (mesh.parent) mesh.parent.remove(mesh); },
  };
}

function createBoard(wrap) {
  const rtl = () => document.documentElement.dir === "rtl";
  const font = (px, bold) => `${bold ? 700 : 500} ${px}px ${rtl() ? "Vazirmatn, " : ""}system-ui, -apple-system, "Segoe UI", sans-serif`;
  const board = makeSheet(9992), line = makeSheet(9991);
  let btns = [], sig = "", lineSig = "", hot = -1, down = -1, state = { card: false, buttons: [] };

  // ---------------- what the page is showing ----------------
  // By class and inline style, never by computed opacity: a headset stops
  // drawing the page while you're inside, so its transitions stand still.
  const $ = (q) => wrap.querySelector(q);
  const words = (el, drop = "") => {
    if (!el) return "";
    const c = el.cloneNode(true);
    c.querySelectorAll("svg" + (drop ? "," + drop : "")).forEach((n) => n.remove());
    return c.textContent.replace(/\s+/g, " ").trim();
  };
  // (An icon and its word are two elements with no space between them.)
  const label = (el) => { if (!el) return ""; const c = el.cloneNode(true); c.querySelectorAll("kbd, .cmd-key, svg").forEach((n) => n.remove()); return [...c.childNodes].map((n) => n.textContent.trim()).filter(Boolean).join(" ").replace(/\s+/g, " "); };
  // The answer to a question comes in parts, each on its own line.
  const parts = (el) => { const r = el.querySelector(".dc-read-res"); return (r ? [...r.children] : [el]).map((n) => words(n)).filter(Boolean).join("\n"); };
  let own = null;                // a line of VR's own (how to walk in here)
  function read() {
    const corner = [
      { el: $("#continueBtn"), text: label($("#continueBtn")), role: $("#continueBtn.ready-pulse") ? "gold" : "dark" },
    ];
    const breath = $(".stage-breath:not(.gone)");
    if (breath) {
      const s = breath.querySelector(".sb-senses");
      return { card: true, text: [breath.querySelector(".sb-text"), breath.querySelector(".sb-care")].map((n) => words(n)).filter(Boolean).join(" "), breath: breath.querySelector(".sb-ring"), corner, buttons: [
        { el: breath.querySelector(".sb-close"), text: label(breath.querySelector(".sb-close")), role: "gold" },
        ...(s && !s.hidden ? [{ el: s, text: label(s), role: "calm" }] : []),
      ] };
    }
    const held = $(".hud-held.show");
    if (held) {
      const stay = held.querySelector(".hh-stay"), next = held.querySelector(".hh-next");
      return { card: true, stars: [...held.querySelectorAll(".hh-stars i")].map((i) => i.classList.contains("on")), text: words(held.querySelector(".hh-text")), corner: [], buttons: [
        { el: next, text: label(next), role: "gold" }, ...(stay ? [{ el: stay, text: label(stay), role: "dark" }] : []),
      ] };
    }
    const ask = $(".dc-read.show") || $(".dc-scale.show");
    if (ask) {
      if (ask.classList.contains("result")) return { card: true, text: parts(ask), corner, buttons: [] };
      const skip = ask.querySelector(".dc-read-skip, .ds-x");
      return { card: true, text: words(ask.querySelector(".dc-read-q, .ds-q")), corner, buttons: [
        ...[...ask.querySelectorAll(".dc-opt, .ds-n")].map((el) => ({ el, text: label(el), role: el.classList.contains("on") ? "gold" : "blue", num: el.classList.contains("ds-n") })),
        ...(skip ? [{ el: skip, text: skip.getAttribute("aria-label") || "✕", role: "dark" }] : []),
      ] };
    }
    const tray = $(".hud-tray:not([hidden])");
    if (tray) {
      const x = tray.querySelector(".hs-x");
      return { card: true, text: words(tray.querySelector("h3")), corner, buttons: [
        ...[...tray.querySelectorAll(".cmd-btn")].filter((b) => !b.disabled).map((el) => ({ el, text: label(el), role: el.classList.contains("gold") ? "gold" : "pale" })),
        { el: x, text: x.getAttribute("aria-label"), role: "dark" },
      ] };
    }
    const up = $(".hud-act .up.live"), hand = $("#hudDo"), calm = $("#calmBtn");
    corner.push({ el: calm, text: label(calm), role: "calm" });
    if (hand && !hand.hidden) corner.push({ el: hand, text: hand.getAttribute("aria-label"), role: "dark" });
    return { card: false, stars: [...wrap.querySelectorAll(".hud-pips i")].map((i) => i.classList.contains("on")), corner, line: spoken(), buttons: up
      ? [{ el: up, text: label(up) + (up.dataset.n ? `   ★ ${up.dataset.n}` : ""), role: up.dataset.kind === "read" || up.classList.contains("dc-read-offer") ? "blue" : up.classList.contains("gold") ? "gold" : "pale" }] : [] };
  }
  function spoken() {
    for (const q of [".dc-callout.show", ".captions.show", ".ctx-prompt.visible"]) { const s = words($(q)); if (s) return s; }
    if (own) return own;
    for (const q of [".controls-hint", ".reach-hint"]) { const el = $(q); if (el && el.style.opacity === "1") { const s = words(el); if (s) return s; } }
    return "";
  }

  // ---------------- painting ----------------
  function wrapText(x, text, max) {
    if (text.includes("\n")) return text.split("\n").flatMap((s) => wrapText(x, s, max));
    const out = [];
    let cur = "";
    for (const w of text.split(" ")) {
      const next = cur ? cur + " " + w : w;
      if (cur && x.measureText(next).width > max) { out.push(cur); cur = w; } else cur = next;
    }
    if (cur) out.push(cur);
    return out;
  }
  const round = (x, l, t, w, h, r) => { x.beginPath(); x.roundRect(l, t, w, h, r); };
  function button(x, b, l, t, w, h, on, pressed) {
    const [bg, fg] = ROLE[b.role] || ROLE.dark;
    round(x, l, t, w, h, 34); x.fillStyle = bg; x.fill();
    x.lineWidth = on ? 9 : 2.5; x.strokeStyle = on ? "#ffffff" : "rgba(255,255,255,.34)"; x.stroke();
    if (pressed) { x.fillStyle = "rgba(255,255,255,.22)"; x.fill(); }
    let px = 42; x.font = font(px, true);
    let lines = wrapText(x, b.text, w - 44);
    while ((lines.length > 2 || lines.some((s) => x.measureText(s).width > w - 36)) && px > 24) { px -= 3; x.font = font(px, true); lines = wrapText(x, b.text, w - 44); }
    x.fillStyle = fg; x.textAlign = "center"; x.textBaseline = "middle";
    lines.slice(0, 3).forEach((s, i) => x.fillText(s, l + w / 2, t + h / 2 + 2 + (i - (Math.min(3, lines.length) - 1) / 2) * px * 1.2));
  }
  function paint() {
    const s = state, x = board.x;
    x.direction = rtl() ? "rtl" : "ltr";
    x.font = font(s.card ? 48 : 40, s.card);
    const lines = s.card && s.text ? wrapText(x, s.text, W - PAD * 2 - 20) : [];
    const starH = s.stars && s.stars.length ? 62 : 0, textH = lines.length * 62 + (lines.length ? 20 : 0), ringH = s.breath ? 210 : 0;
    // Answers side by side when they're short; anything longer gets a row.
    // The eleven numbers of the fear scale go six to a row.
    x.font = font(42, true);
    const half = (W - PAD * 2 - GAP) / 2;
    const rows = [];
    for (const b of s.buttons) {
      const short = b.role !== "gold" && x.measureText(b.text).width < half - 60, last = rows[rows.length - 1];
      if (b.num && last && last.num && last.length < 6) { last.push(b); continue; }
      if (b.num) { const r = [b]; r.num = true; rows.push(r); continue; }
      if (short && last && last.half && last.length === 1) last.push(b);
      else { const r = [b]; r.half = short; rows.push(r); }
    }
    const h = board.fit(PAD * 2 + starH + ringH + textH + rows.length * (ROW + GAP) + (s.corner.length ? ROW - 8 : -GAP));
    round(x, 4, 4, W - 8, h - 8, 48); x.fillStyle = "rgba(9,12,24,.90)"; x.fill();
    x.lineWidth = 3; x.strokeStyle = "rgba(255,255,255,.22)"; x.stroke();
    let y = PAD;
    btns = [];
    if (starH) {
      x.font = font(52, true); x.textAlign = "center"; x.textBaseline = "middle";
      s.stars.forEach((on, i) => { x.fillStyle = on ? "#ffcf7d" : "rgba(255,255,255,.34)"; x.fillText(on ? "★" : "☆", W / 2 + (rtl() ? -1 : 1) * (i - (s.stars.length - 1) / 2) * 70, y + 22); });
      y += starH;
    }
    if (ringH) {
      const r = s.ring;
      x.beginPath(); x.arc(W / 2, y + 95, 92, 0, 7); x.strokeStyle = "rgba(255,214,140,.5)"; x.lineWidth = 4; x.stroke();
      x.beginPath(); x.arc(W / 2, y + 95, 30 + 58 * r, 0, 7); x.fillStyle = "rgba(255,200,116,.92)"; x.fill();
      y += ringH;
    }
    x.font = font(s.card ? 48 : 40, s.card); x.fillStyle = "#f6f4ee"; x.textAlign = "center"; x.textBaseline = "middle";
    for (const t of lines) { x.fillText(t, W / 2, y + 30); y += 62; }
    if (lines.length) y += 20;
    const place = (b, l, w, hh) => { const i = btns.length; btns.push({ ...b, l, t: y, w, h: hh }); button(x, b, l, y, w, hh, hot === i, down === i); };
    const across = (list, hh) => { const n = list.length, w = (W - PAD * 2 - GAP * (n - 1)) / n; (rtl() ? [...list].reverse() : list).forEach((b, i) => place(b, PAD + i * (w + GAP), w, hh)); };
    for (const r of rows) { across(r, ROW); y += ROW + GAP; }
    if (s.corner.length) across(s.corner, ROW - 8);
    board.map.needsUpdate = true;
  }
  function paintLine(text) {
    const x = line.x;
    x.direction = rtl() ? "rtl" : "ltr"; x.font = font(46, false);
    const lines = wrapText(x, text, W - 90);
    let w = 0; for (const s of lines) w = Math.max(w, x.measureText(s).width);
    const h = line.fit(lines.length * 60 + 44);
    round(x, (W - w) / 2 - 38, 2, w + 76, h - 4, 40); x.fillStyle = "rgba(9,12,24,.66)"; x.fill();
    x.direction = rtl() ? "rtl" : "ltr"; x.font = font(46, false); x.fillStyle = "#f8f6f0"; x.textAlign = "center"; x.textBaseline = "middle";
    lines.forEach((s, i) => x.fillText(s, W / 2, 22 + 30 + i * 60));
    line.map.needsUpdate = true;
  }

  let breathT = 0, waitT = 0;
  const api = {
    board: board.mesh, line: line.mesh,
    get card() { return state.card; },
    get buttons() { return btns; },
    get text() { return state.card ? state.text : state.line; },
    say(text) { own = text || null; },
    // Read the page; repaint only what changed.
    refresh(dt) {
      const s = read();
      if (s.breath) {
        const into = s.breath.classList.contains("in"), out = s.breath.classList.contains("out");
        breathT = Math.max(0, Math.min(1, breathT + (into ? dt / 4 : out ? -dt / 6 : 0)));
        s.ring = Math.round(breathT * 40) / 40;
      } else breathT = 0;
      const key = JSON.stringify([s.card, s.text, s.stars, s.ring, s.buttons.map((b) => [b.text, b.role]), s.corner.map((b) => [b.text, b.role]), document.documentElement.dir]);
      const same = key === sig;
      // Nothing moves under your aim: a new button waits until you look away
      // from the belt, or a second and a half.
      if (!same && sig && hot >= 0 && !s.card && !state.card && (waitT += dt) < 1.5) return;
      waitT = 0;
      state = s;
      if (!same) { sig = key; if (down < 0) hot = -1; paint(); }
      else { const all = [...s.buttons, ...s.corner]; for (const b of btns) { const m = all.find((o) => o.text === b.text && o.role === b.role); if (m) b.el = m.el; } }
      const l = s.card ? "" : s.line || "";
      if (l !== lineSig) { lineSig = l; if (l) paintLine(l); }
      line.mesh.visible = !!l; board.mesh.visible = true;
    },
    // Which button is at this point of the board (0…1 across, 0…1 down)?
    at(u, v) {
      const px = u * W, py = v * board.canvas.height;
      return btns.findIndex((b) => px > b.l - 8 && px < b.l + b.w + 8 && py > b.t - 8 && py < b.t + b.h + 8);
    },
    hover(i) { if (i === hot) return false; hot = i; paint(); return i >= 0; },
    press(i) { if (i !== down) { down = i; if (i < 0) waitT = 9; paint(); } },     // (what a press changes shows at once)
    dispose() { board.dispose(); line.dispose(); },
  };
  return api;
}

export { createBoard };
