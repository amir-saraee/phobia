// The first minute (src/app/opening.js): what a newcomer sees before Home.
//
// Not a slideshow about the game but the game itself, very small. There's a
// dark shape at the end of a hall; you step closer until you can see what it
// is, and it's a coat. Behind the coat is the lantern the story is named for.
// Nothing in it is anybody's phobia, so it needs no notice and no choice: the
// consent notice still comes with the first tap on Home (boot.js).
//
// Shown once, on Home's own address, to a visitor with no traveler yet
// ("fobia.opening.v1"). Skip is always there, Step back too. Drawn in SVG: it
// appears with the page, long before the 3D has arrived.
"use strict";

window.Opening = (() => {
  const KEY = "fobia.opening.v1";
  const L = (en, fa) => (isRtl() ? fa : en);
  let i = 0, again = false, timers = [];

  const STEPS = [
    { say: ["There's somebody at the end of the hall.", "یک نفر تهِ راهرو ایستاده."], go: ["Step closer", "یک قدم جلوتر"] },
    { say: ["Tall. Wearing a hat. Hasn't moved.", "قدبلند است. کلاه دارد. تکان نمی‌خورد."], go: ["Step closer", "یک قدم جلوتر"] },
    { say: ["No feet, though. Look.", "ولی پا ندارد. نگاه کن."], go: ["A little closer", "کمی نزدیک‌تر"] },
    { say: ["It's your grandmother's coat.", "کتِ مادربزرگت است."],
      more: ["That's the whole game. Something scares you, and you go closer, only as far as you like, until you can see what it is.", "تمامِ بازی همین است. چیزی تو را می‌ترساند، و تو نزدیک‌تر می‌روی، فقط تا جایی که خودت بخواهی، تا ببینی واقعاً چیست."],
      go: ["Look in the cupboard", "داخلِ کمد را ببین"] },
    { scene: "shelf", say: ["Behind the good plates, a lantern.", "پشتِ بشقاب‌های مهمانی، یک فانوس."],
      more: ["Your grandmother made it, and never lit it. There's a moth stamped on the tin, and a number: ten.", "مادربزرگت آن را ساخته و هیچ‌وقت روشنش نکرده. روی حلبی‌اش یک شب‌پره نقش شده، و یک عدد: ده."],
      go: ["Take it down", "برش دار"] },
    { scene: "valley", say: ["The other nine hang in a valley she never talks about.", "نُه تای دیگر در دره‌ای آویزان‌اند که هیچ‌وقت حرفش را نمی‌زند."],
      more: ["One by one they went dark. Each time, somebody got a fright and stopped going that way.", "یکی‌یکی خاموش شدند. هر بار کسی از چیزی ترسید و دیگر از آن راه نرفت."],
      words: true, go: ["Carry the tenth one there", "دهمی را ببر آن‌جا"] },
  ];
  const WORDS = [["a dog", "سگ"], ["a spider", "عنکبوت"], ["a snake", "مار"], ["a high place", "ارتفاع"], ["the dark", "تاریکی"], ["a lift", "آسانسور"], ["a needle", "سوزن"], ["a flight", "پرواز"], ["deep water", "آبِ عمیق"]];

  // ---------- The pictures ----------
  // All three keep what matters in the middle 460 units, which is what a
  // phone held upright shows of them.
  function hallSVG() {
    const coat = "M786 440 C770 444 757 449 751 458 L739 560 L752 563 L759 520 L756 636 Q800 644 844 636 L841 520 L848 563 L861 560 L849 458 C843 449 830 444 814 440 Q800 452 786 440z";
    const head = "M800 416 C816 416 820 428 818 438 C816 449 784 449 782 438 C780 428 784 416 800 416z";
    const hat = "M764 420 Q800 429 836 420 Q838 415 822 414 L819 397 Q800 389 781 397 L778 414 Q762 415 764 420z";
    const frame = (pts, inner) => `<polygon points="${pts}" fill="#3a2a22"/><polygon points="${inner}" fill="#6a5a4a"/>`;
    return `<svg class="op-art op-hall" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="opWallL" x1="0" x2="1"><stop offset="0" stop-color="#2b2a44"/><stop offset="1" stop-color="#4b4059"/></linearGradient>
      <linearGradient id="opWallR" x1="1" x2="0"><stop offset="0" stop-color="#282741"/><stop offset="1" stop-color="#463b54"/></linearGradient>
      <linearGradient id="opFloor" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#2a1c1a"/><stop offset="1" stop-color="#6b4632"/></linearGradient>
      <linearGradient id="opDoor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a5b3a"/><stop offset="1" stop-color="#5f3d28"/></linearGradient>
      <linearGradient id="opCoat" x1="0" x2="1"><stop offset="0" stop-color="#6f2b33"/><stop offset=".45" stop-color="#a5434a"/><stop offset="1" stop-color="#64262e"/></linearGradient>
      <radialGradient id="opLamp"><stop offset="0" stop-color="#ffce86" stop-opacity=".62"/><stop offset=".55" stop-color="#ffb45c" stop-opacity=".2"/><stop offset="1" stop-color="#ffb45c" stop-opacity="0"/></radialGradient>
      <radialGradient id="opNight" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#070a1a" stop-opacity=".5"/><stop offset=".5" stop-color="#060817" stop-opacity=".82"/><stop offset="1" stop-color="#04050e" stop-opacity=".97"/></radialGradient>
    </defs>
    <g class="op-cam">
      <polygon points="0,0 1600,0 960,300 640,300" fill="#1f1d33"/>
      <polygon points="0,0 640,300 640,700 0,1000" fill="url(#opWallL)"/>
      <polygon points="1600,0 960,300 960,700 1600,1000" fill="url(#opWallR)"/>
      <polygon points="0,1000 640,700 960,700 1600,1000" fill="url(#opFloor)"/>
      ${[-1100, -700, -380, -120, 120, 380, 700, 1100].map((d) => `<path d="M${800 + d * 0.2} 700 L${800 + d} 1000" stroke="#1d1210" stroke-width="2" opacity=".5"/>`).join("")}
      <polygon points="560,1000 745,700 855,700 1040,1000" fill="#7a3a34"/><polygon points="590,1000 752,700 848,700 1010,1000" fill="none" stroke="#d6a45e" stroke-width="3" opacity=".6"/>
      <polygon points="0,560 640,520 640,528 0,580" fill="#241f35"/><polygon points="1600,560 960,520 960,528 1600,580" fill="#221d33"/>
      ${frame("500,350 570,372 570,470 500,480", "508,362 562,379 562,462 508,470")}
      ${frame("592,384 622,393 622,452 592,456", "596,390 618,397 618,447 596,450")}
      <polygon points="980,384 1012,374 1012,470 980,464" fill="#3a2a22"/><polygon points="984,389 1008,381 1008,463 984,459" fill="#8fa3dd"/>
      <polygon points="1030,366 1120,336 1120,520 1030,498" fill="#241c2c"/><polygon points="1037,374 1112,350 1112,508 1037,491" fill="#7f97dc"/><path d="M1074 361 V500 M1037 432 L1112 426" stroke="#241c2c" stroke-width="5"/>
      <rect x="640" y="300" width="320" height="400" fill="#5b4c63"/>
      <rect x="640" y="686" width="320" height="14" fill="#33283c"/>
      <rect x="704" y="344" width="192" height="356" rx="3" fill="#4a2f20"/><rect x="698" y="336" width="204" height="14" rx="3" fill="#7a5034"/>
      <rect x="712" y="356" width="86" height="336" fill="url(#opDoor)"/><rect x="802" y="356" width="86" height="336" fill="url(#opDoor)"/>
      ${[720, 810].map((x) => `<rect x="${x}" y="366" width="70" height="140" rx="2" fill="none" stroke="#3f2819" stroke-width="3"/><rect x="${x}" y="520" width="70" height="160" rx="2" fill="none" stroke="#3f2819" stroke-width="3"/>`).join("")}
      <circle cx="793" cy="585" r="3.4" fill="#e2b765"/><circle cx="807" cy="585" r="3.4" fill="#e2b765"/>
      <ellipse class="op-lamp" cx="800" cy="520" rx="330" ry="330" fill="url(#opLamp)"/>
      <g class="op-shadow" transform="translate(9 7)" fill="#1a0f0c" opacity=".45"><path d="${coat}"/><path d="${hat}"/><path d="${head}"/></g>
      <path d="M800 352 v36 q0 8 0 14" stroke="#caa15a" stroke-width="3" fill="none"/>
      <path d="${coat}" fill="url(#opCoat)"/>
      <path d="M800 449 V640" stroke="#571f27" stroke-width="2.4"/>
      <path d="M786 440 L778 470 L800 500 L822 470 L814 440 Q800 452 786 440z" fill="#7f2f38" stroke="#571f27" stroke-width="1.6"/>
      ${[512, 540, 568, 596].map((y) => `<circle cx="808" cy="${y}" r="3.6" fill="#ecc673" stroke="#7a5320" stroke-width=".8"/>`).join("")}
      <path d="M765 560 h22 v5 h-22z M816 560 h20 v5 h-20z" fill="#571f27"/><path d="M759 470 Q762 498 759 522 M841 470 Q838 498 841 522" stroke="#571f27" stroke-width="2" fill="none"/>
      <path d="${head}" fill="#3f7f7c"/><path d="M783 432 Q800 440 817 431 M784 441 Q800 449 816 440" stroke="#9fd2c8" stroke-width="2.4" fill="none"/>
      <path d="M808 444 Q813 470 806 492 L818 490 Q822 466 816 442z" fill="#3f7f7c"/><path d="M807 482 l12 -1.500 M808 476 l12 -1.500" stroke="#9fd2c8" stroke-width="2"/>
      <path d="${hat}" fill="#4a3a56"/><path d="M779 410 Q800 418 821 410 L820 403 Q800 411 780 403z" fill="#d79a55"/>
      <g class="op-shape" fill="#05060d"><path d="${coat}"/><path d="${head}"/><path d="${hat}"/></g>
    </g>
    <rect class="op-night" width="1600" height="1000" fill="url(#opNight)"/>
  </svg>`;
  }
  function shelfSVG() {
    const plate = (x, y, r, c = "#dfe4ee") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x}" cy="${y}" r="${r * 0.9}" fill="none" stroke="#5f83b8" stroke-width="5"/><circle cx="${x}" cy="${y}" r="${r * 0.62}" fill="none" stroke="#b9c3d6" stroke-width="3"/>`;
    return `<svg class="op-art op-shelf" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="osBack" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#23150f"/><stop offset="1" stop-color="#4a2e1f"/></linearGradient>
      <linearGradient id="osTin" x1="0" x2="1"><stop offset="0" stop-color="#5c4a34"/><stop offset=".4" stop-color="#c9a468"/><stop offset=".62" stop-color="#a07f4b"/><stop offset="1" stop-color="#4d3c29"/></linearGradient>
      <linearGradient id="osGlass" x1="0" x2="1"><stop offset="0" stop-color="#d9b35e" stop-opacity=".34"/><stop offset=".5" stop-color="#ffe3a0" stop-opacity=".5"/><stop offset="1" stop-color="#d9b35e" stop-opacity=".3"/></linearGradient>
      <radialGradient id="osLight"><stop offset="0" stop-color="#ffd08a" stop-opacity=".6"/><stop offset="1" stop-color="#ffb45c" stop-opacity="0"/></radialGradient>
      <radialGradient id="osEdge" cx=".5" cy=".42" r=".6"><stop offset=".3" stop-color="#05060d" stop-opacity="0"/><stop offset="1" stop-color="#05060d" stop-opacity=".9"/></radialGradient>
    </defs>
    <rect width="1600" height="1000" fill="url(#osBack)"/>
    ${[200, 430, 660, 940, 1170, 1400].map((x) => `<path d="M${x} 0 V640" stroke="#1a0f0a" stroke-width="4" opacity=".6"/>`).join("")}
    <ellipse cx="800" cy="430" rx="520" ry="420" fill="url(#osLight)"/>
    <rect y="636" width="1600" height="44" fill="#8a5b3a"/><rect y="680" width="1600" height="320" fill="#2b1a12"/><rect y="636" width="1600" height="7" fill="#b98255"/>
    ${plate(420, 470, 166)}${plate(1205, 478, 158)}
    <ellipse cx="800" cy="640" rx="150" ry="15" fill="#160c07" opacity=".7"/>
    <g class="op-lantern">
      <path d="M744 262 Q800 150 856 262" stroke="#b08f58" stroke-width="9" fill="none"/>
      <path d="M764 276 Q800 224 836 276z" fill="url(#osTin)"/><rect x="716" y="274" width="168" height="22" rx="6" fill="url(#osTin)"/>
      <rect x="730" y="296" width="140" height="232" fill="#1d140d"/>
      <rect x="730" y="296" width="140" height="232" fill="url(#osGlass)"/><rect x="842" y="296" width="28" height="232" fill="#4a78c8" opacity=".62"/>
      <path d="M800 446 v66" stroke="#f0e6cf" stroke-width="17"/><path d="M800 446 v-15" stroke="#2a211a" stroke-width="3"/>
      <path d="M748 312 L776 312 L752 500 L742 500z" fill="#fff" opacity=".13"/>
      <path d="M730 296 V528 M758 296 V528 M842 296 V528 M870 296 V528" stroke="#8a6d40" stroke-width="7"/><path d="M727 412 H873" stroke="#8a6d40" stroke-width="5"/>
      <path d="M716 528 H884 L902 636 H698z" fill="url(#osTin)"/><path d="M716 528 H884" stroke="#e6c88d" stroke-width="3"/>
      <g fill="#3b2c1a"><path d="M770 570 Q746 548 730 562 Q730 584 758 588 Q742 596 748 610 Q764 612 770 592 Q776 612 792 610 Q798 596 782 588 Q810 584 810 562 Q794 548 770 570z"/><path d="M769 568 q-4 -13 -12 -15 M771 568 q4 -13 12 -15" stroke="#3b2c1a" stroke-width="2.4" fill="none"/></g>
      <text x="846" y="600" text-anchor="middle" direction="ltr" font-family="${isRtl() ? "Vazirmatn, Tahoma, sans-serif" : "Georgia, serif"}" font-size="${isRtl() ? 58 : 44}" font-weight="700" fill="#3b2c1a">${isRtl() ? "۱۰" : "10"}</text>
    </g>
    ${plate(560, 556, 82, "#cfd6e4")}
    <rect width="1600" height="1000" fill="url(#osEdge)"/>
  </svg>`;
  }
  const PICTURE = { hall: hallSVG, shelf: shelfSVG, valley: () => valleyHeroSVG({ lit: VALLEY_KEYS }) };
  const sceneOf = (n) => STEPS[n].scene || "hall";

  // ---------- The page ----------
  const due = () => again || (!prefGet(KEY) && !(window.Character && window.Character.loadCharacter()) && !(state.log || []).length);
  function words(n) {
    const s = STEPS[n];
    return `<p class="op-say">${escapeHtml(L(...s.say))}</p>${s.more ? `<p class="op-more">${escapeHtml(L(...s.more))}</p>` : ""}${s.words ? `<ul class="op-words">${WORDS.map((w) => `<li>${escapeHtml(L(...w))}</li>`).join("")}</ul>` : ""}`;
  }
  function view() {
    const fa = isRtl(), brand = t("brand.name", "The Tenth Lantern");
    return `
    <section class="op" data-step="${i}" data-scene="${sceneOf(i)}" aria-label="${escapeHtml(L("How it starts", "شروعِ داستان"))}">
      <div class="op-stage"><div class="op-pic">${PICTURE[sceneOf(i)]()}</div></div>
      <div class="op-top">
        <button type="button" class="home-chip" data-action="toggle-lang" lang="${fa ? "en" : "fa"}" aria-label="${fa ? "Switch to English" : "تغییر زبان به فارسی"}">${fa ? "English" : "فارسی"}</button>
        <button type="button" class="home-chip" data-op="skip">${L("Skip", "رد کردن")}</button>
      </div>
      <header class="op-name">${brandLamp()}<h1>${escapeHtml(brand)}</h1><p>${escapeHtml(L("A game about getting closer to what scares you", "یک بازی دربارهٔ نزدیک شدن به چیزی که می‌ترساندت"))}</p></header>
      <div class="op-foot">
        <div class="op-text" aria-live="polite"><div class="op-in">${words(i)}</div></div>
        <button type="button" class="home-btn-primary op-go" data-op="go">${escapeHtml(L(...STEPS[i].go))}</button>
        <button type="button" class="home-link op-back" data-op="back"${i ? "" : " hidden"}>${L("Step back", "یک قدم عقب")}</button>
      </div>
    </section>`;
  }
  const still = () => document.documentElement.classList.contains("reduce-motion") || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stop = () => { timers.forEach(clearTimeout); timers = []; };
  // The nine go out while you watch, nearest last, each with what it was.
  function putOut(root) {
    const lamps = VALLEY_KEYS.map((k) => root.querySelector(`.vh-lantern[data-k="${k}"]`)), li = [...root.querySelectorAll(".op-words li")];
    const out = (n) => { lamps[n] && lamps[n].classList.remove("on"); li[n] && li[n].classList.add("on"); };
    if (still()) { li.forEach((_, n) => out(n)); return; }
    li.forEach((_, n) => timers.push(setTimeout(() => { if (root.isConnected) out(n); }, 900 + n * 420)));
  }
  function show(root, n) {
    const was = i, from = sceneOf(was); i = n; stop();
    root.dataset.step = i;
    if (sceneOf(i) !== from) {
      const st = root.querySelector(".op-stage"), old = [...st.children], pic = document.createElement("div");
      pic.className = "op-pic op-new"; pic.innerHTML = PICTURE[sceneOf(i)](); st.appendChild(pic);
      root.dataset.scene = sceneOf(i);
      setTimeout(() => old.forEach((o) => o.remove()), still() ? 0 : 900);
    }
    const box = root.querySelector(".op-text"); box.innerHTML = `<div class="op-in">${words(i)}</div>`;
    root.querySelector(".op-go").textContent = L(...STEPS[i].go);
    root.querySelector(".op-back").hidden = !i;
    if (STEPS[i].words) putOut(root);
  }
  function sound(n) {
    try {
      PhobiaAudio.unlock();
      if (n === 4) PhobiaAudio.doorCreak(); else if (n === 5) PhobiaAudio.ui("whoosh", 0.5);
      else { PhobiaAudio.footstep(0.4, "wood"); setTimeout(() => { try { PhobiaAudio.footstep(0.45, "wood"); } catch {} }, 420); }
    } catch {}
  }
  function finish() { stop(); i = 0; again = false; prefSet(KEY, "1"); render("welcome", {}); scrollToTop(); }
  function mount() {
    const root = document.querySelector(".op"); if (!root) return;
    stop(); if (STEPS[i].words) putOut(root);
    root.addEventListener("click", (e) => {
      const b = e.target.closest("[data-op]"); if (!b) return;
      if (b.dataset.op === "skip") return finish();
      const n = i + (b.dataset.op === "back" ? -1 : 1);
      if (n >= STEPS.length) return finish();
      if (n < 0) return;
      sound(n); show(root, n);
      if (b.hidden) root.querySelector(".op-go").focus({ preventScroll: true });
    });
    if (!matchMedia("(pointer: coarse)").matches) root.querySelector(".op-go").focus({ preventScroll: true });
  }
  function replay() { i = 0; again = true; render("welcome", {}); scrollToTop(); }
  return { due, view, mount, replay, stop, steps: STEPS.length };
})();
