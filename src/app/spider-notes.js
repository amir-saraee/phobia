// The notebook of spider life: ten small discoveries in the Kitchen. Five are
// the spiders themselves, seen by looking closer; five are what spiders leave
// about a house (src/3d/kitchen-life.js). And the five jobs you can do in the
// kitchen while one is there. Kept per traveler: cs.spiders { notes, jobs }.
// Nothing here changes a star, a rating or how a trial ends.

const SpiderNotes = (() => {
  const L = (en, fa) => (isRtl() ? fa : en);
  // id: [trial, title, what it says, where to look]
  const NOTES = {
    eyes: [0, ["Eight eyes, bad sight", "هشت چشم، دیدِ ضعیف"], ["Most spiders have eight eyes and still see badly. It notices your footsteps, not your face.", "بیشترِ عنکبوت‌ها هشت چشم دارند و باز هم بد می‌بینند. متوجهِ قدم‌هایت می‌شود، نه صورتت."]],
    web: [0, ["A web in the window", "تاری در پنجره"], ["Built where small flies head for the light. The spider sits at the edge and waits for it to shake.", "جایی تنیده که مگس‌های ریز به سمتِ نور می‌روند. عنکبوت لبه‌اش می‌نشیند تا تار بلرزد."], ["By the sink window", "کنارِ پنجرهٔ سینک"]],
    hairs: [1, ["Legs that feel the air", "پاهایی که هوا را حس می‌کنند"], ["Fine hairs on its legs feel the air move. It knew you were there before you saw it.", "موهای ظریفِ پاهایش حرکتِ هوا را حس می‌کنند. پیش از آنکه ببینی‌اش می‌دانست آنجایی."]],
    skin: [1, ["An empty skin", "یک پوستهٔ خالی"], ["Spiders grow by climbing out of their old skin. This one is hollow. Nobody's in it.", "عنکبوت‌ها با بیرون آمدن از پوستِ قدیمی بزرگ می‌شوند. این یکی توخالی است."], ["On the floor by the fridge", "روی زمین، کنارِ یخچال"]],
    sprint: [2, ["Quick, but not for long", "تند، ولی نه برای مدتِ طولانی"], ["It runs in short bursts, then has to stop and rest. That's why it keeps freezing.", "کوتاه و تند می‌دود و بعد باید بایستد و خستگی در کند. برای همین هی خشکش می‌زند."]],
    fly: [2, ["A wrapped fly", "مگسی پیچیده در تار"], ["That's what it's in the house for: flies, moths and gnats. Not you.", "برای همین در خانه است: مگس، شب‌پره و پشه. نه تو."], ["By the window over the table", "کنارِ پنجرهٔ بالای میز"]],
    wolf: [3, ["A spider with no web", "عنکبوتی بدون تار"], ["A wolf spider hunts on foot. The mothers carry their young on their backs.", "عنکبوتِ گرگی پیاده شکار می‌کند. مادرها بچه‌هایشان را روی پشتشان می‌برند."]],
    orb: [3, ["A garden web", "تارِ باغچه"], ["Many garden spiders take their web down and build a new one nearly every day.", "خیلی از عنکبوت‌های باغچه تقریباً هر روز تارشان را جمع می‌کنند و تارِ تازه می‌تنند."], ["In the garden doorway", "در چارچوبِ درِ باغچه"]],
    flat: [4, ["Flat for a reason", "پهن، به یک دلیل"], ["Huntsmen are flat so they can live under loose bark. Tiny hairs on their feet grip the wall.", "این عنکبوت‌ها پهن‌اند تا زیرِ پوستِ درخت جا شوند. موهای ریزِ پاهایشان به دیوار می‌چسبد."]],
    line: [4, ["A single thread", "یک رشته تار"], ["Spiders let out a safety line as they go. If one slips, it hangs from that.", "عنکبوت‌ها هنگامِ راه رفتن یک رشتهٔ ایمنی پشتِ سرشان می‌کشند. اگر سُر بخورند، از همان آویزان می‌شوند."], ["High on the wall, above the spider", "بالای دیوار، بالاتر از عنکبوت"]],
  };
  const OF_RUNG = ["eyes", "hairs", "sprint", "wolf", "flat"];
  const JOBS = [["Make breakfast", "آماده کردنِ صبحانه"], ["Bake a tray of biscuits", "پختنِ یک سینی بیسکویت"], ["Hang the washing", "پهن کردنِ لباس‌ها"], ["Put the seedlings in the sun", "گذاشتنِ نشاها در آفتاب"], ["Get the birthday ready", "آماده کردنِ جشنِ تولد"]];
  const kept = () => { const cs = activeCharSlice(); if (!cs.spiders || typeof cs.spiders !== "object") cs.spiders = {}; const k = cs.spiders; if (!Array.isArray(k.notes)) k.notes = []; if (!Array.isArray(k.jobs)) k.jobs = []; return k; };
  const ids = Object.keys(NOTES), has = (id) => kept().notes.includes(id);
  // Written down: true the first time only.
  function add(id) { if (!NOTES[id] || has(id) || window.__demoMode) return false; kept().notes.push(id); saveState(); return true; }
  function jobDone(i) { const k = kept(); if (!JOBS[i] || k.jobs.includes(i) || window.__demoMode) return; k.jobs.push(i); saveState(); }
  const line = (id) => { const n = NOTES[id]; return tf("sk.noted", "In your notebook: {t}. {b}", { t: L(...n[1]), b: L(...n[2]) }); };
  function html() {
    const k = kept(), n = k.notes.filter((id) => NOTES[id]).length;
    if (placeNow("spiders") !== "kitchen" && !n && !k.jobs.length) return "";
    const li = (id) => { const x = NOTES[id], on = has(id); return `<li class="li${on ? "" : " off"}"><span class="li-t"><strong>${escapeHtml(on ? L(...x[1]) : tf("sk.inTrial", "Trial {n}", { n: fnum(x[0] + 1) }))}</strong><small>${escapeHtml(on ? L(...x[2]) : x[3] ? L(...x[3]) : t("sk.lookClose", "Look closer at the spider"))}</small></span></li>`; };
    const jb = JOBS.map((j, i) => `<li class="li${k.jobs.includes(i) ? "" : " off"}"><span class="li-t"><strong>${escapeHtml(L(...j))}</strong><small>${k.jobs.includes(i) ? t("sk.done", "Done, with a spider in the room") : tf("sk.inTrial", "Trial {n}", { n: fnum(i + 1) })}</small></span></li>`).join("");
    return foldHTML("f-notes", t("sk.book", "Your spider notebook"), `${fnum(n)}/${fnum(ids.length)}`, `<ul class="lines">${ids.map(li).join("")}</ul><h4>${t("sk.jobs", "Everyday jobs in the kitchen")}</h4><ul class="lines">${jb}</ul>`);
  }
  return { add, has, jobDone, line, html, ids, OF_RUNG };
})();
window.SpiderNotes = SpiderNotes;
