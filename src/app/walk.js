// Walk with someone (#/walk): once you've finished a path, somebody from the
// valley who is stuck on it asks you along. This time you are the one who
// helps: you go at their speed, you wait, and you choose what to say.
//
// The page and its rules are here. What each of them says is their own file
// (walk-nima.js, walk-leyla.js), and so is the place, in src/3d/realms/, which
// calls the `Walk` object below. It is not a trial: no fear scale, no clock, no
// stars, and nothing you can say ends it badly. A sentence that doesn't help
// only gets an honest answer, and you say something else.
//
// Kept per traveler, cs.walks: { nima: { n: times, day, note: 1–3 }, leyla: … }.

window.Walk = (() => {
  const L = (en, fa) => (isRtl() ? fa : en);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const icon = (n) => TrialHud.icon(n);
  const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
  const PEOPLE = {}, IDS = [];
  const nameOf = (who) => L(Story.CAST[who].name.en, Story.CAST[who].name.fa);

  // ---------- Kept ----------
  const kept = (who) => { const w = activeCharSlice().walks; return (w && w[who]) || { n: 0, day: 0, note: 0 }; };
  // They ask somebody who has been all the way down that path themself.
  const open = (who) => { try { const R = PEOPLE[who].realm; return realmOpen(R) && getProgress(R).highestCompleted + 1 >= PHOBIAS[R].levels.length; } catch { return false; } };

  // `make` gets what a script needs and gives back who they are and what they say.
  function add(who, make) {
    PEOPLE[who] = make({ L, scn, page, ask, stay, finish, kept: () => kept(who), did: (k) => { S.did[k] = 1; }, used: (k) => !!(S && S.used[k]) }); IDS.push(who);
  }
  const scn = () => S && S.scn, me = () => PEOPLE[S.who], word = (k, who = S.who) => L(...PEOPLE[who].words[k]);

  // ---------- The page ----------
  let S = null, asked = "nima";    // the walk under way; whose page it is
  const $ = (q) => S && S.root.querySelector(q);
  function view(who) {
    asked = PEOPLE[who] ? who : IDS[0]; const w = (k) => esc(word(k, asked));
    return `
    <section class="vly" id="walk" aria-label="${w("page")}">
      <div class="stage-wrap"><div class="stage" id="walkStage" tabindex="0" role="application" aria-label="${w("stage")}">${stageLoadingHTML("walk")}</div>
      <div class="hud vly-hud" hidden>
        <div class="hud-corner"><button type="button" class="hud-btn" data-w="leave">${icon("out")}<span class="hud-lbl">${L("Leave", "خروج")}</span></button></div>
        <div class="vly-goal" aria-live="polite"><span class="vg-t"></span></div>
        <p class="vly-say" role="status" hidden></p>
        <button type="button" class="vly-do" hidden><span class="vd-m" aria-hidden="true"><i class="vd-k"></i></span><kbd>E</kbd><span class="vd-t"></span></button>
      </div></div>
    </section>`;
  }
  function mount() {
    const root = document.getElementById("walk"), stage = document.getElementById("walkStage");
    if (!root || !stage) return;
    if (!open(asked)) { location.hash = "#/valley"; return; }
    S = { who: asked, root, stage, scn: null, off: [], audio: [], used: {}, did: {}, sayT: 0, press: null, ask: null };
    const me = S, on = (el, ev, f, o) => { el.addEventListener(ev, f, o); me.off.push(() => el.removeEventListener(ev, f, o)); };
    on(root, "click", (e) => { const b = e.target.closest("[data-w]"); if (b && b.dataset.w === "leave") location.hash = "#/valley"; });
    const doB = root.querySelector(".vly-do"), up = () => press(false);
    on(doB, "pointerdown", (e) => { if (e.button) return; e.preventDefault(); try { doB.setPointerCapture(e.pointerId); } catch {} press(true); });
    on(doB, "pointerup", up); on(doB, "pointercancel", up);
    on(doB, "click", (e) => { if (!e.detail) press(true); });   // (a screen reader's tap: it needn't be held)
    on(window, "keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[1-9]$/.test(e.key) && me.sheet) { const o = me.sheet.querySelectorAll(".vs-opt")[+e.key - 1]; if (o) { o.click(); e.preventDefault(); } return; }
      const act = e.code === "KeyE" || (e.key === "Enter" && !(e.target.closest && e.target.closest("button, a")));
      if (act && !me.sheet && !e.repeat) { e.preventDefault(); press(true); }
    });
    on(window, "keyup", (e) => { if (e.code === "KeyE" || e.key === "Enter") press(false); });
    on(window, "blur", up);
    on(window, "scene-ready", () => arrive(me));
    const go = () => {
      if (S !== me || !stage.isConnected) return;
      const fail = (err) => { console.warn("[walk]", err); if (S !== me) return; stage.innerHTML = `<div class="vly-fail"><p>${word("fail")}</p><button class="btn-primary" type="button" data-w="leave">${L("Back to the valley", "برگشت به دره")}</button></div>`; };
      try { const p = window.Scene3D.mount(PEOPLE[me.who].scene, stage, { title: "", minHold: 0 }, 0, travelerOpts()); if (p && p.catch) p.catch(fail); } catch (e) { fail(e); }
    };
    if (window.Scene3D && window.Scene3D.ready) setTimeout(go, 0); else on(window, "scene3d-ready", go, { once: true });
  }
  function arrive(me) {
    if (S !== me || me.on) return; me.on = true;
    $(".vly-hud").hidden = false;
    try { me.audio = window.PhobiaAudio.startEnvironment(...PEOPLE[me.who].sound) || []; } catch (e) { console.warn("[walk] sound", e); }
    goal(word("goal"));
    setTimeout(() => { if (S === me) page("start"); }, 1200);
  }
  function leave() {
    if (!S) return; const me = S; S = null;
    me.off.forEach((f) => { try { f(); } catch {} }); clearTimeout(me.sayT);
    me.audio.forEach((h) => { try { h && h.stop && h.stop(); } catch {} });
  }

  // ---------- On the screen ----------
  function goal(line) { const el = $(".vg-t"); if (el && el.textContent !== line) el.textContent = line; }
  function say(line) { const el = $(".vly-say"); if (!el || S.sheet) return; el.textContent = line; el.hidden = false; clearTimeout(S.sayT); S.sayT = setTimeout(() => { el.hidden = true; }, 2600 + line.length * 30); }
  function closeSheet() { if (!S || !S.sheet) return; S.sheet.remove(); S.sheet = null; if (S.scn) S.scn.talking(false); try { S.stage.focus({ preventScroll: true }); } catch {} }
  function page(id) {
    if (!S || !S.scn) return; const P = me().pages[id]; if (!P) return;
    S.page = id; if (P.once) S.used[id] = 1; if (P.on) P.on();
    const line = L(...(typeof P.line === "function" ? P.line() : P.line));
    // (what has been tried and didn't help isn't offered again)
    const opts = (typeof P.say === "function" ? P.say() : P.say).filter(([, to]) => typeof to !== "string" || !S.used[to]);
    sheet(`<div class="vs-who">${Story.portrait(S.who, 56)}<span><strong>${esc(nameOf(S.who))}</strong></span></div><p class="vs-line">${esc(line)}</p><div class="vs-opts">${opts.map(([label, , gold], i) => `<button type="button" class="vs-opt ${gold ? "btn-primary" : "btn-ghost"}" data-i="${i}">${esc(L(...label))}</button>`).join("")}</div>`, nameOf(S.who));
    S.scn.talking(true);
    S.sheet.querySelectorAll("[data-i]").forEach((b) => { b.onclick = () => { const to = opts[+b.dataset.i][1]; closeSheet(); if (typeof to === "string") page(to); else to(); }; });
  }
  function sheet(html, label) {
    if (S.sheet) S.sheet.remove(); try { document.exitPointerLock && document.exitPointerLock(); } catch {}
    const said = $(".vly-say"); if (said) said.hidden = true; ask(null);
    const el = document.createElement("div"); el.className = "vly-sheet talk aside"; el.dir = isRtl() ? "rtl" : "ltr"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", label); el.innerHTML = html;
    S.root.querySelector(".stage-wrap").appendChild(el); S.sheet = el;
    const f = el.querySelector("button"); if (f && !matchMedia("(pointer: coarse)").matches) f.focus({ preventScroll: true });
  }

  // The one button: { label, secs? (held that long), done, during? }. While
  // it's held you are doing the one thing that helps most: staying put.
  // With `gaze` it fills while you look at the thing; the button turns you to it.
  function ask(a) {
    if (!S) return; S.ask = a; S.press = a && a.gaze ? { k: 0 } : null; const el = $(".vly-do"); el.hidden = !a; el.classList.remove("on"); el.style.removeProperty("--k");
    if (a) el.querySelector(".vd-t").textContent = a.label;
  }
  function press(on) {
    if (!S || !S.ask || S.sheet) return; const a = S.ask;
    if (a.gaze) { if (on) a.turn(); return; }
    if (!on) { if (S.press) { S.press = null; $(".vly-do").classList.remove("on"); } return; }
    if (!a.secs) { ask(null); a.done(); } else if (!S.press) S.press = { k: 0 };
  }
  // (called by the scene, every frame)
  function tick(dt, looking = false) {
    if (!S || !S.press || !S.ask) return; const a = S.ask, p = S.press, el = $(".vly-do");
    const on = !a.gaze || (looking && !S.sheet);
    p.k = Math.max(0, Math.min(1, p.k + (on ? dt : -dt * 0.4) / a.secs)); el.classList.toggle("on", on || p.k > 0); el.style.setProperty("--k", p.k.toFixed(3)); if (a.during) a.during(p.k, on);
    if (p.k >= 1) { ask(null); a.done(); }
  }
  const stay = (then, label) => { S.did.stay = 1; ask({ label, secs: 4.5, during: (k) => scn().calm(k), done: () => page(then) }); };

  // ---------- The end ----------
  function finish(note) {
    const cs = activeCharSlice(), who = S.who, was = kept(who), again = was.day === today();
    cs.walks = { ...(cs.walks || {}), [who]: { n: was.n + 1, day: today(), note } }; saveState();
    if (!again) awardCourage(15);
    try { PhobiaAudio.ui("success", 0.4); } catch {}
    goal(word("title"));
    sheet(`<h2>${esc(word("title"))}</h2>
      <p class="vs-line">${esc(L(...me().how(S.used, S.did)))}</p>
      <p class="vs-road">${icon("book")}<span><strong>${esc(word("kept"))}</strong> ${esc(L(...me().notes[note - 1]))}</span></p>
      <div class="vs-opts"><button type="button" class="vs-opt btn-primary" data-w="leave">${L("Back to the valley", "برگشت به دره")}</button></div>`, word("title"));
  }

  return {
    add, view, mount, leave, open, page, say, goal, ask, tick, look: () => window.Valley.look(S ? S.who : asked),
    // In the valley: who is asking, their invitation, then how it has gone since.
    get all() { return IDS; }, waiting: (who) => open(who) && !kept(who).n, walked: (who) => kept(who).n, word: (who, k) => word(k, who),
    since: (who) => { const k = kept(who), s = PEOPLE[who].since; return L(...s[(today() + k.n) % s.length]); },
    ease: () => Math.pow(0.75, Math.min(4, kept(S ? S.who : asked).n)),     // each time, a little less afraid
    text: new Proxy({}, { get: (_, k) => () => L(...me().text[k]) }),
    ready(s) { if (S) S.scn = s; }, blocked: () => !S || !!S.sheet,
    get scene() { return S && S.scn; }, get who() { return S && S.who; }, get now() { return S && S.page; }, get asking() { return S && S.ask; }, press,
  };
})();
