"use strict";

// ---------- The Story: "The Lanterns of the Valley" ----------
// The spine the rest of the game hangs on.
//
// The question it asks: nine lanterns lit the paths to the lake, and the
// valley sat up together there on the longest night of the year. Eleven years
// ago they started going out. Which one went first, and why won't the keeper
// talk about the ninth?
//
//   - Each realm is a chapter with a resident who wants something on the far
//     side of the fear (a granddaughter's puppy, a grandson in Toronto, a
//     samovar in a cellar) and whose fear began a DIFFERENT way, so the causes
//     of phobias arrive as people, not a syllabus.
//   - Every finished trial turns a page. Each page carries ONE idea about how
//     fears start or unwind (LESSONS, no repeats across the valley).
//   - "At Mira's" (hut.1–5) runs under all of it. Those pages open on trials
//     finished ANYWHERE, so the thread reaches a player who only ever walks
//     one realm, in any order. Mira's own chapter is the lake.
//   - Panels can depend on what the player has done (`P(…, when)`) and can ask
//     something (`Q`): the answer is kept in cs.story.choices and is quoted
//     back pages later. No answer is wrong, and none closes anything off.
//   - The trial before a page shows its idea as "today's practice", so the
//     lesson is something you DO in the scene, then read about.
//
// Rules the text keeps: nobody is cured, they get their life back; Mira never
// lectures for more than a few lines; nothing supernatural; nothing that tells
// a real person to do something unsafe (the lake pages say so out loud).
//
// Content is bilingual inline ({en, fa}) because a page is a unit a writer
// edits as a whole; UI chrome goes through t() with the Persian registered
// below. Everything here is DOM + SVG — no WebGL — so it costs a low-end
// phone nothing.
//
// Depends on the classic app script (state, PHOBIAS, getProgress, go…),
// which has always run by the time a deferred script does; every use is
// inside a function and guarded, so a missing helper degrades, not throws.

(function () {
  const lang = () => (window.I18n && window.I18n.currentLanguage && window.I18n.currentLanguage()) || "en";
  const L = (o) => (o == null ? "" : typeof o === "string" ? o : (o[lang()] != null ? o[lang()] : o.en));
  const T = (k, en) => (typeof window.t === "function" ? window.t(k, en) : en);
  const TF = (k, en, v) => (typeof window.tf === "function" ? window.tf(k, en, v) : en);
  // Numbers in the reader's digits — for attributes (tooltips), which the
  // page's Persian-digit pass never rewrites.
  const N = (v) => (typeof window.fnum === "function" ? window.fnum(v) : String(v));
  const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

  // ---------------------------------------------------------------------------
  // The cast. Portraits are drawn by the same avatar renderer as the player's
  // traveler (window.Character.avatarSVG), so everyone shares one art style.
  // ---------------------------------------------------------------------------
  const CAST = {
    narrator: { name: { en: "The valley", fa: "دره" } },
    mira:   { name: { en: "Mira", fa: "میرا" },   role: { en: "keeper of the lanterns", fa: "فانوس‌بانِ دره" },
      look: { bodyType: "woman", skinTone: "olive", hairColor: "grey", hairStyle: "pony", topColor: "amber", topStyle: "jacket", eyeColor: "green", glasses: "round", facialHair: "none", headwear: "none" } },
    aram:   { name: { en: "Aram", fa: "آرام" },   role: { en: "the gardener", fa: "باغبان" },
      look: { bodyType: "man", skinTone: "tan", hairColor: "black", hairStyle: "short", topColor: "forest", topStyle: "jacket", eyeColor: "brown", glasses: "none", facialHair: "stubble", headwear: "cap" } },
    leyla:  { name: { en: "Leyla", fa: "لیلا" },  role: { en: "lives above the cellar", fa: "ساکنِ بالای زیرزمین" },
      look: { bodyType: "woman", skinTone: "porcelain", hairColor: "auburn", hairStyle: "curly", topColor: "plum", topStyle: "tee", eyeColor: "blue", glasses: "none", facialHair: "none", headwear: "none" } },
    bahman: { name: { en: "Bahman", fa: "بهمن" }, role: { en: "the shepherd", fa: "چوپان" },
      look: { bodyType: "man", skinTone: "brown", hairColor: "grey", hairStyle: "short", topColor: "navy", topStyle: "jacket", eyeColor: "brown", glasses: "none", facialHair: "moustache", headwear: "beanie" } },
    sahar:  { name: { en: "Sahar", fa: "سحر" },   role: { en: "used to ring the tower bell", fa: "ناقوس‌زنِ برج" },
      look: { bodyType: "woman", skinTone: "fair", hairColor: "black", hairStyle: "long", topColor: "teal", topStyle: "jacket", eyeColor: "hazel", glasses: "none", facialHair: "none", headwear: "none" } },
    nima:   { name: { en: "Nima", fa: "نیما" },   role: { en: "ten years old", fa: "ده‌ساله" },
      look: { bodyType: "boy", skinTone: "olive", hairColor: "brown", hairStyle: "curly", topColor: "amber", topStyle: "hoodie", eyeColor: "hazel", glasses: "none", facialHair: "none", headwear: "none" } },
    shirin: { name: { en: "Shirin", fa: "شیرین" }, role: { en: "works on the ninth floor", fa: "کارمندِ طبقهٔ نهم" },
      look: { bodyType: "woman", skinTone: "deep", hairColor: "black", hairStyle: "pony", topColor: "char", topStyle: "jacket", eyeColor: "brown", glasses: "square", facialHair: "none", headwear: "none" } },
    davud:  { name: { en: "Davud", fa: "داوود" }, role: { en: "the blacksmith", fa: "آهنگر" },
      look: { bodyType: "man", skinTone: "tan", hairColor: "black", hairStyle: "buzz", topColor: "char", topStyle: "tee", eyeColor: "brown", glasses: "none", facialHair: "beard", headwear: "none" } },
    mahin:  { name: { en: "Mahin", fa: "مهین" }, role: { en: "runs the post office", fa: "رئیسِ پستخانه" },
      look: { bodyType: "woman", skinTone: "fair", hairColor: "grey", hairStyle: "bun", topColor: "indigo", topStyle: "jacket", eyeColor: "hazel", glasses: "square", facialHair: "none", headwear: "scarf" } },
    nana:   { name: { en: "Nana", fa: "مامان‌جون" }, role: { en: "your grandmother, Parvaneh", fa: "مادربزرگت، پروانه" },
      look: { bodyType: "woman", skinTone: "tan", hairColor: "grey", hairStyle: "bun", topColor: "rose", topStyle: "jacket", eyeColor: "brown", glasses: "none", facialHair: "none", headwear: "none" } },
  };

  // ---------------------------------------------------------------------------
  // The curriculum. kind "why" = why fears start and stay; "way" = how they
  // unwind. One lesson per page, none repeated across the valley. Phrasing is
  // plain-language, with the clinical term in brackets so it can be searched.
  // ---------------------------------------------------------------------------
  const LESSONS = {
    "c.avoid": { kind: "why", icon: "🍂",
      title: { en: "Why fears grow: avoidance", fa: "چرا ترس بزرگ می‌شود: اجتناب" },
      body: { en: "Avoiding what you fear brings instant relief — and the relief teaches your brain the danger was real. That's why fear grows in exactly the places we stop going.",
              fa: "دوری کردن از چیزی که می‌ترساندت آسودگیِ فوری می‌آورد — و همین آسودگی به مغز یاد می‌دهد که خطر واقعی بوده. برای همین ترس درست در جاهایی بزرگ می‌شود که دیگر به آن‌ها نمی‌رویم." } },
    "c.conditioning": { kind: "why", icon: "⚡",
      title: { en: "Why fears start: one frightening moment", fa: "چرا ترس شروع می‌شود: یک لحظهٔ ترسناک" },
      body: { en: "A single scary event can teach the alarm a lasting rule (conditioning). The alarm then stretches it to every dog — big or small, near or far (generalisation).",
              fa: "یک اتفاقِ ترسناک می‌تواند قانونی ماندگار به زنگِ خطر یاد بدهد (شرطی‌شدن). بعد زنگِ خطر آن را به همهٔ سگ‌ها تعمیم می‌دهد — بزرگ یا کوچک، دور یا نزدیک." } },
    "c.watching": { kind: "why", icon: "👀",
      title: { en: "Why fears start: learning by watching", fa: "چرا ترس شروع می‌شود: یادگیری با تماشا" },
      body: { en: "Many fears are learned second-hand, from a parent's or friend's reaction (observational learning). Scanning for the feared thing then keeps the alarm on edge (attention bias).",
              fa: "خیلی از ترس‌ها دست‌دوم یاد گرفته می‌شوند، از واکنشِ پدر و مادر یا دوستان (یادگیریِ مشاهده‌ای). بعد گشتن دنبالِ چیزِ ترسناک زنگِ خطر را همیشه آماده نگه می‌دارد (سوگیریِ توجه)." } },
    "c.disgust": { kind: "why", icon: "🤢",
      title: { en: "Why it lingers: disgust", fa: "چرا می‌ماند: چندش" },
      body: { en: "Spider fear often mixes fear with disgust. Disgust can take longer to fade with practice than fear does — but it does fade. Patience, not force.",
              fa: "ترس از عنکبوت اغلب با چندش قاطی است. چندش با تمرین ممکن است دیرتر از ترس فروکش کند — اما فروکش می‌کند. صبر، نه زور." } },
    "c.startle": { kind: "why", icon: "💥",
      title: { en: "Why it feels like proof: the startle", fa: "چرا شبیهِ مدرک است: از جا پریدن" },
      body: { en: "A jump at sudden movement is a reflex, not a judgement. It fires before thought and shrinks with repetition. Don't take the jolt as evidence of danger.",
              fa: "پریدن از حرکتِ ناگهانی یک بازتاب است، نه یک قضاوت. پیش از فکر شلیک می‌شود و با تکرار کم می‌شود. این تکان را مدرکِ خطر حساب نکن." } },
    "c.words": { kind: "why", icon: "📜",
      title: { en: "Why fears start: stories, and a brain that's ready", fa: "چرا ترس شروع می‌شود: قصه‌ها، و مغزی آماده" },
      body: { en: "Warnings and stories can install a fear (informational learning). Some fears — snakes, spiders, heights — are learned unusually easily because our ancestors survived by learning them (preparedness).",
              fa: "هشدارها و قصه‌ها می‌توانند ترسی را بکارند (یادگیریِ اطلاعاتی). بعضی ترس‌ها — مار، عنکبوت، ارتفاع — به‌طرزِ عجیبی آسان یاد گرفته می‌شوند، چون نیاکانمان با یاد گرفتنشان زنده ماندند (آمادگیِ زیستی)." } },
    "c.body": { kind: "why", icon: "🌀",
      title: { en: "Why fears start: misreading the body", fa: "چرا ترس شروع می‌شود: بدخوانیِ بدن" },
      body: { en: "Some fears appear without any bad experience. A normal sensation — dizziness, wobbly legs, the pull of an edge — gets read as proof of danger (catastrophic misinterpretation), which makes the sensation stronger.",
              fa: "بعضی ترس‌ها بدونِ هیچ تجربهٔ بدی پیدا می‌شوند. یک احساسِ عادی — سرگیجه، لرزشِ پا، کششِ لبه — مدرکِ خطر خوانده می‌شود (تعبیرِ فاجعه‌آمیز)، و همین احساس را قوی‌تر می‌کند." } },
    "c.void": { kind: "why", icon: "🌫️",
      title: { en: "Why it feels so strong: the call of the edge", fa: "چرا این‌قدر قوی است: کششِ لبه" },
      body: { en: "Many people feel a sudden urge to jump near an edge, with no wish to. It's thought to be the brain misreading its own safety reflex — a common glitch, not a warning about you.",
              fa: "خیلی‌ها کنارِ لبه میلی ناگهانی به پریدن حس می‌کنند، بی‌آن‌که چنین خواسته‌ای داشته باشند. گمان می‌رود مغز بازتابِ ایمنیِ خودش را بد می‌خواند — خطایی رایج، نه هشداری دربارهٔ تو." } },
    "c.stage": { kind: "why", icon: "🧸",
      title: { en: "Why fears stay: a fear that never got tested", fa: "چرا ترس می‌ماند: ترسی که هیچ‌وقت آزموده نشد" },
      body: { en: "Many fears — the dark, animals, strangers — are a normal part of growing up and fade with experience. A safety habit like a light that's always on can stop that fading from ever happening.",
              fa: "خیلی از ترس‌ها — تاریکی، حیوانات، غریبه‌ها — بخشی عادی از بزرگ شدن‌اند و با تجربه کم‌رنگ می‌شوند. عادتی ایمنی مثلِ چراغی همیشه روشن می‌تواند جلوی این کم‌رنگ شدن را بگیرد." } },
    "c.uncertain": { kind: "why", icon: "❔",
      title: { en: "Why the dark feels full: the brain fills gaps", fa: "چرا تاریکی پر به نظر می‌رسد: مغز جاهای خالی را پر می‌کند" },
      body: { en: "When information is missing, the brain predicts — and an anxious brain predicts threat. Much of fear of the dark is fear of not knowing (intolerance of uncertainty).",
              fa: "وقتی اطلاعات کم است، مغز پیش‌بینی می‌کند — و مغزِ مضطرب تهدید پیش‌بینی می‌کند. بخشِ زیادی از ترس از تاریکی، ترس از ندانستن است (تحمل‌نکردنِ عدمِ قطعیت)." } },
    "c.panic": { kind: "why", icon: "🧬",
      title: { en: "Why fears start: a panic that spread, and a sensitive alarm", fa: "چرا ترس شروع می‌شود: وحشتی که پخش شد، و زنگِ خطری حساس" },
      body: { en: "A single panic in a confined space can attach fear to every confined space, and to the body's own sensations. Genes and temperament make some alarms more sensitive (roughly a third of the risk) — but learning shapes the rest, and learning can change.",
              fa: "یک حملهٔ وحشت در فضایی بسته می‌تواند ترس را به همهٔ فضاهای بسته و به احساس‌های خودِ بدن بچسباند. ژن‌ها و خلق‌وخو بعضی زنگ‌های خطر را حساس‌تر می‌کنند (تقریباً یک‌سومِ خطر) — اما بقیه‌اش را یادگیری می‌سازد، و یادگیری تغییرپذیر است." } },
    "c.loop": { kind: "why", icon: "🔁",
      title: { en: "Why panic spirals — and stops", fa: "چرا وحشت می‌پیچد — و می‌ایستد" },
      body: { en: "Sensation → frightening thought → more alarm → stronger sensation. Panic peaks and passes, usually within minutes. Staying lets you watch the loop run down by itself.",
              fa: "احساس ← فکرِ ترسناک ← زنگِ خطرِ بیشتر ← احساسِ قوی‌تر. وحشت به اوج می‌رسد و می‌گذرد، معمولاً ظرفِ چند دقیقه. ماندن به تو اجازه می‌دهد ببینی چرخه خودش آرام می‌گیرد." } },

    "t.ladder": { kind: "way", icon: "🪜",
      title: { en: "How fears unwind: a ladder of steps", fa: "ترس چطور فروکش می‌کند: نردبانِ قدم‌ها" },
      body: { en: "Graded exposure lists situations from easiest to hardest and climbs them one at a time. Rating your fear 0–10 turns a feeling into something you can track.",
              fa: "مواجههٔ تدریجی موقعیت‌ها را از آسان به سخت می‌چیند و یکی‌یکی بالا می‌رود. نمره دادن به ترس از ۰ تا ۱۰ یک احساس را به چیزی تبدیل می‌کند که می‌شود دنبالش کرد." } },
    "t.wave": { kind: "way", icon: "🌊",
      title: { en: "How fears unwind: stay until it falls", fa: "ترس چطور فروکش می‌کند: بمان تا پایین بیاید" },
      body: { en: "Anxiety is a wave, not a cliff: if you stay, it peaks and falls by itself. Leaving at the peak teaches the brain that escaping is what kept you safe.",
              fa: "اضطراب موج است، نه پرتگاه: اگر بمانی، به اوج می‌رسد و خودش فرو می‌نشیند. رفتن در اوج به مغز یاد می‌دهد که فرار بود که نجاتت داد." } },
    "t.predict": { kind: "way", icon: "🧪",
      title: { en: "How fears unwind: guess, then see", fa: "ترس چطور فروکش می‌کند: حدس بزن، بعد ببین" },
      body: { en: "Practice teaches most when it surprises the fear. In here the animals and places follow a script, so the fair thing to test is you: “I couldn't stay.” “I couldn't stand it.” Say it first, then see how it goes. When it goes differently, that surprise is the lesson. Therapists call it inhibitory learning.",
              fa: "تمرین وقتی بیشتر یاد می‌دهد که ترس را غافلگیر کند. این‌جا حیوان‌ها و مکان‌ها از روی فیلم‌نامه رفتار می‌کنند، پس چیزی که منصفانه می‌شود آزمود خودِ تویی: «نمی‌توانم بمانم.» «تحملش را ندارم.» اول بگو، بعد ببین چه می‌شود. وقتی جورِ دیگری پیش برود، همان غافلگیری درس است. درمانگرها به آن یادگیریِ بازدارنده می‌گویند." } },
    "t.safety": { kind: "way", icon: "🛡️",
      title: { en: "How fears unwind: lower the shields", fa: "ترس چطور فروکش می‌کند: سپرها را پایین بیاور" },
      body: { en: "Safety behaviours — checking, gripping, keeping an exit in sight, bringing someone along — take the credit for your safety and keep the fear alive. Drop them gradually.",
              fa: "رفتارهای ایمنی — وارسی کردن، چنگ زدن، چشم به راهِ خروج، همراه بردنِ کسی — اعتبارِ سالم ماندنت را از تو می‌گیرند و ترس را زنده نگه می‌دارند. کم‌کم کنارشان بگذار." } },
    "t.travel": { kind: "way", icon: "🧭",
      title: { en: "Keeping it: make it travel", fa: "نگه‌داشتنش: درس را به سفر ببر" },
      body: { en: "Fear learned in one place unlearns best across many: different dogs, different streets, different times of day. Varied practice in real life is what makes the change last.",
              fa: "ترسی که در یک جا یاد گرفته شده، در جاهای بسیار بهتر از یاد می‌رود: سگ‌های مختلف، خیابان‌های مختلف، ساعت‌های مختلفِ روز. تمرینِ گوناگون در زندگیِ واقعی است که تغییر را ماندگار می‌کند." } },
    "t.attend": { kind: "way", icon: "👁️",
      title: { en: "How fears unwind: look, don't look away", fa: "ترس چطور فروکش می‌کند: نگاه کن، رو برنگردان" },
      body: { en: "Learning happens when your attention stays on the feared thing. Curiosity — noticing details — keeps you present, so the lesson actually lands.",
              fa: "یادگیری وقتی اتفاق می‌افتد که توجهت روی چیزِ ترسناک بماند. کنجکاوی — دیدنِ جزئیات — تو را حاضر نگه می‌دارد تا درس واقعاً بنشیند." } },
    "t.bearable": { kind: "way", icon: "🫀",
      title: { en: "How fears unwind: uncomfortable isn't dangerous", fa: "ترس چطور فروکش می‌کند: ناخوشایند، خطرناک نیست" },
      body: { en: "Fear feels awful, but the feeling itself can't hurt you. Each time you stay through it, you learn you can bear it — and that confidence matters as much as learning the thing itself is safe.",
              fa: "ترس حسِ بدی دارد، اما خودِ این احساس نمی‌تواند به تو آسیب بزند. هر بار که در آن می‌مانی، یاد می‌گیری می‌توانی تحملش کنی — و این اطمینان به اندازهٔ یاد گرفتنِ بی‌خطریِ خودِ آن چیز مهم است." } },
    "t.model": { kind: "way", icon: "🤝",
      title: { en: "Keeping it: pass on calm", fa: "نگه‌داشتنش: آرامش را منتقل کن" },
      body: { en: "Fears spread by example, and so does calm. Watching someone approach calmly (modelling) helps others unlearn fear — and doing it for someone else strengthens your own.",
              fa: "ترس‌ها با الگو پخش می‌شوند، آرامش هم. دیدنِ کسی که آرام نزدیک می‌شود (الگوبرداری) به دیگران کمک می‌کند ترسشان را فراموش کنند — و این کار برای کسی دیگر، تغییرِ خودت را هم محکم‌تر می‌کند." } },
    "t.facts": { kind: "way", icon: "📚",
      title: { en: "How fears unwind: swap stories for facts", fa: "ترس چطور فروکش می‌کند: قصه را با واقعیت عوض کن" },
      body: { en: "Learning how the feared thing really behaves corrects the brain's threat map. Information rarely cures a phobia by itself — it works best paired with experience.",
              fa: "یاد گرفتنِ این‌که آن چیزِ ترسناک واقعاً چطور رفتار می‌کند، نقشهٔ تهدیدِ مغز را اصلاح می‌کند. اطلاعات به‌تنهایی کمتر فوبیایی را درمان می‌کند — کنارِ تجربه بهترین اثر را دارد." } },
    "t.breath": { kind: "way", icon: "🌬️",
      title: { en: "How fears unwind: breathe to stay, not to escape", fa: "ترس چطور فروکش می‌کند: نفس برای ماندن، نه فرار" },
      body: { en: "A slow exhale (in for 4, out for 6) eases the body's alarm. Use it to help you stay with the fear; if it becomes a ritual you can't do without, it has turned into a safety behaviour.",
              fa: "بازدمِ آهسته (چهار شماره دم، شش شماره بازدم) زنگِ خطرِ بدن را آرام‌تر می‌کند. از آن برای ماندن کنارِ ترس استفاده کن؛ اگر به آیینی تبدیل شود که بدونش نمی‌توانی، خودش رفتارِ ایمنی شده." } },
    "t.read": { kind: "way", icon: "🔎",
      title: { en: "How fears unwind: learn the signals", fa: "ترس چطور فروکش می‌کند: نشانه‌ها را یاد بگیر" },
      body: { en: "Fear lumps everything into 'danger'. Learning the real signals — relaxed, curious, warning — lets your alarm tell situations apart (discrimination learning).",
              fa: "ترس همه‌چیز را یک‌کاسه «خطر» می‌کند. یاد گرفتنِ نشانه‌های واقعی — آرام، کنجکاو، هشدار — به زنگِ خطرت کمک می‌کند موقعیت‌ها را از هم تشخیص دهد (یادگیریِ تمایز)." } },
    "t.respect": { kind: "way", icon: "⚖️",
      title: { en: "How fears unwind: caution, not phobia", fa: "ترس چطور فروکش می‌کند: احتیاط، نه فوبیا" },
      body: { en: "Healthy caution keeps you safe; a phobia is fear far out of proportion to the real danger that lasts and limits your life. Treatment aims for sensible caution, not zero fear.",
              fa: "احتیاطِ سالم تو را ایمن نگه می‌دارد؛ فوبیا ترسی است بسیار بیشتر از خطرِ واقعی که می‌ماند و زندگی را محدود می‌کند. هدفِ درمان احتیاطِ معقول است، نه صفر شدنِ ترس." } },
    "t.story": { kind: "way", icon: "🗣️",
      title: { en: "Keeping it: tell a new story, and come back", fa: "نگه‌داشتنش: قصه‌ای تازه بگو، و برگرد" },
      body: { en: "How we talk about a fear shapes how we — and the people listening — feel it. Revisiting the situation now and then (booster practice) keeps the new, safe memory in the lead.",
              fa: "طرزِ حرف زدنمان دربارهٔ یک ترس شکل می‌دهد که خودمان — و شنونده‌ها — چطور حسش کنیم. سر زدنِ گاه‌به‌گاه به آن موقعیت (تمرینِ یادآوری) خاطرهٔ تازه و امن را جلو نگه می‌دارد." } },
    "t.fade": { kind: "way", icon: "✋",
      title: { en: "How fears unwind: loosen one finger at a time", fa: "ترس چطور فروکش می‌کند: یک انگشت در هر بار" },
      body: { en: "Shields don't have to go all at once. Fading them gradually is still an experiment — each small release teaches that you, not the shield, were keeping you safe.",
              fa: "لازم نیست سپرها یک‌باره کنار بروند. کم کردنِ تدریجی‌شان هم آزمایش است — هر رها کردنِ کوچک یاد می‌دهد که خودِ تو، نه سپر، سالم نگهت داشته بود." } },
    "t.thoughts": { kind: "way", icon: "💭",
      title: { en: "How fears unwind: weigh the thought", fa: "ترس چطور فروکش می‌کند: فکر را بسنج" },
      body: { en: "Fear overestimates danger and underestimates coping. Asking 'How likely is it, really? What's the evidence? How would I cope?' (cognitive restructuring) works well alongside exposure.",
              fa: "ترس خطر را بزرگ و توانِ کنار آمدن را کوچک می‌بیند. پرسیدنِ «واقعاً چقدر محتمل است؟ مدرکش چیست؟ اگر پیش بیاید چطور کنار می‌آیم؟» (بازسازیِ شناختی) کنارِ مواجهه خوب جواب می‌دهد." } },
    "t.interoceptive": { kind: "way", icon: "💫",
      title: { en: "How fears unwind: practise the sensation", fa: "ترس چطور فروکش می‌کند: خودِ احساس را تمرین کن" },
      body: { en: "Bringing on feared body sensations safely and on purpose — dizziness, a racing heart, breathlessness (interoceptive exposure) — teaches that sensations are just sensations.",
              fa: "ایجادِ امن و عمدیِ احساس‌های بدنیِ ترسناک — سرگیجه، تپشِ قلب، تنگیِ نفس (مواجههٔ درون‌حسی) — یاد می‌دهد که احساس‌ها فقط احساس‌اند." } },
    "t.accept": { kind: "way", icon: "🍃",
      title: { en: "Keeping it: let it swoop", fa: "نگه‌داشتنش: بگذار باشد" },
      body: { en: "Success isn't zero fear — it's fear that no longer decides what you do. Letting sensations be there without fighting them (acceptance) helps them pass sooner.",
              fa: "موفقیت صفر شدنِ ترس نیست — ترسی است که دیگر تعیین نمی‌کند چه کنی. گذاشتنِ احساس‌ها بدونِ جنگیدن با آن‌ها (پذیرش) کمک می‌کند زودتر بگذرند." } },
    "t.name": { kind: "way", icon: "🏷️",
      title: { en: "How fears unwind: name it to tame it", fa: "ترس چطور فروکش می‌کند: اسمش را بگذار تا رامش کنی" },
      body: { en: "Putting the feeling into words during exposure (affect labelling) lowers the body's alarm response. 'I'm scared, and that's a coat' is enough.",
              fa: "به زبان آوردنِ احساس در حینِ مواجهه (نام‌گذاریِ هیجان) واکنشِ زنگِ خطرِ بدن را کم می‌کند. «می‌ترسم، و آن یک کت است» کافی است." } },
    "t.spacing": { kind: "way", icon: "🌙",
      title: { en: "How fears unwind: practise across days", fa: "ترس چطور فروکش می‌کند: در چند روز تمرین کن" },
      body: { en: "Practice spread over several days protects against fear coming back better than cramming. Sleep helps lock in what you learned — a good reason to come back tomorrow.",
              fa: "تمرینی که در چند روز پخش شده، بهتر از تمرینِ فشرده جلوی برگشتنِ ترس را می‌گیرد. خواب به تثبیتِ آن‌چه یاد گرفته‌ای کمک می‌کند — دلیلی خوب برای این‌که فردا برگردی." } },
    "t.subtle": { kind: "way", icon: "🐾",
      title: { en: "How fears unwind: catch the hidden escapes", fa: "ترس چطور فروکش می‌کند: فرارهای پنهان را بگیر" },
      body: { en: "Escapes hide in small habits: hurrying, holding your breath, humming loudly, not looking. Doing the same thing slowly and fully present gives the brain the whole lesson.",
              fa: "فرارها در عادت‌های کوچک پنهان‌اند: عجله، حبسِ نفس، بلند زمزمه کردن، نگاه نکردن. انجامِ همان کار با آرامش و حضورِ کامل، تمامِ درس را به مغز می‌دهد." } },
    "t.lapse": { kind: "way", icon: "🌀",
      title: { en: "Keeping it: a lapse is not a relapse", fa: "نگه‌داشتنش: لغزش، بازگشت نیست" },
      body: { en: "Fear can return after a break, a stressful week, or in a new place. It isn't starting over — a few practice sessions usually bring it back down faster than the first time.",
              fa: "ترس ممکن است پس از وقفه، هفته‌ای پرتنش یا در جایی تازه برگردد. این یعنی از اول شروع کردن نیست — چند جلسه تمرین معمولاً آن را سریع‌تر از بارِ اول پایین می‌آورد." } },
    "t.air": { kind: "way", icon: "💨",
      title: { en: "How fears unwind: the alarm is not the air", fa: "ترس چطور فروکش می‌کند: زنگِ خطر، هوا نیست" },
      body: { en: "The feeling of not getting enough air comes from the alarm, not the room. Fighting your breath makes it worse; letting it be lets it settle.",
              fa: "حسِ کم بودنِ هوا از زنگِ خطر می‌آید، نه از اتاق. جنگیدن با نفس بدترش می‌کند؛ رها کردنش می‌گذارد آرام شود." } },
    "t.longer": { kind: "way", icon: "⏳",
      title: { en: "How fears unwind: long enough to learn", fa: "ترس چطور فروکش می‌کند: به اندازهٔ یادگیری بمان" },
      body: { en: "Exposure works when it lasts long enough for the feared outcome to fail to happen. For specific phobias, even one long, guided session (often 2–3 hours with a therapist) helps many people.",
              fa: "مواجهه وقتی جواب می‌دهد که آن‌قدر طول بکشد که پیامدِ ترسناک اتفاق نیفتد. برای فوبیاهای خاص، حتی یک جلسهٔ طولانیِ همراه با راهنما (اغلب ۲ تا ۳ ساعت با درمانگر) به خیلی‌ها کمک می‌کند." } },
    "t.control": { kind: "way", icon: "🚪",
      title: { en: "How fears unwind: choose to stay", fa: "ترس چطور فروکش می‌کند: انتخاب کن که بمانی" },
      body: { en: "Knowing you can leave makes staying easier — that's healthy. Guarding the exit (standing by the door, watching the buttons, wedging it open) keeps the belief that you're trapped.",
              fa: "دانستنِ این‌که می‌توانی بروی ماندن را آسان‌تر می‌کند — این سالم است. نگهبانیِ خروجی (ایستادن کنارِ در، چشم دوختن به دکمه‌ها، باز نگه‌داشتنِ در) باورِ گیر افتادن را زنده نگه می‌دارد." } },
    "t.help": { kind: "way", icon: "🤲",
      title: { en: "Keeping it: when to get help", fa: "نگه‌داشتنش: کِی کمک بگیریم" },
      body: { en: "If a fear limits your work, health or relationships, or comes with panic you can't manage, a CBT therapist can help — often in only a few sessions. Specific phobias are among the most treatable problems there are.",
              fa: "اگر ترسی کار، سلامت یا رابطه‌هایت را محدود می‌کند، یا با حمله‌های وحشتی همراه است که از پسشان برنمی‌آیی، یک درمانگرِ شناختی‌رفتاری می‌تواند کمک کند — اغلب فقط در چند جلسه. فوبیاهای خاص از درمان‌پذیرترین مشکلات‌اند." } },
    // ---- needles, flying, water ----
    "c.faint": { kind: "why", icon: "🌫️",
      title: { en: "Why needles are different: the faint", fa: "چرا سوزن فرق دارد: غش کردن" },
      body: { en: "Most fears push blood pressure up. Fear of needles, blood or injury often sends it up and then sharply down, which is why people faint (the vasovagal response). It runs in families and says nothing about courage.",
              fa: "بیشترِ ترس‌ها فشارِ خون را بالا می‌برند. ترس از سوزن، خون یا زخم خیلی وقت‌ها اول بالا می‌برد و بعد ناگهان پایین می‌آورد؛ برای همین آدم غش می‌کند (پاسخِ وازوواگال). در خانواده‌ها دیده می‌شود و ربطی به شجاعت ندارد." } },
    "c.anticipate": { kind: "why", icon: "⏱️",
      title: { en: "Why it feels so big: the wait", fa: "چرا این‌قدر بزرگ است: انتظار" },
      body: { en: "A lot of fear is spent before anything happens (anticipatory anxiety). The mind rehearses the worst version again and again, and avoiding it means the short, real version never gets to correct it.",
              fa: "بخشِ بزرگی از ترس پیش از این‌که اتفاقی بیفتد خرج می‌شود (اضطرابِ انتظار). ذهن بدترین نسخه را بارها تمرین می‌کند، و دوری کردن نمی‌گذارد نسخهٔ کوتاه و واقعی آن را اصلاح کند." } },
    "t.handle": { kind: "way", icon: "✋",
      title: { en: "How fears unwind: make it an object", fa: "ترس چطور فروکش می‌کند: بگذار یک شیء باشد" },
      body: { en: "Pictures in the head have no fixed size. Handling the real thing, at a safe stage, gives your brain weight, texture and detail to work with, and those are hard to panic about.",
              fa: "تصویرِ توی ذهن اندازهٔ ثابتی ندارد. دست گرفتنِ خودِ آن چیز، در مرحله‌ای امن، به مغز وزن و جنس و جزئیات می‌دهد، و سرِ این‌ها سخت می‌شود وحشت کرد." } },
    "t.pace": { kind: "way", icon: "⏯️",
      title: { en: "How fears unwind: know what's next, and say when", fa: "ترس چطور فروکش می‌کند: بدان بعدش چیست، و بگو کِی" },
      body: { en: "Things that are predictable and under your control frighten us less. You can ask for both: “I'm nervous about needles. Please tell me before each step, and wait until I say go.” Clinics hear this every day.",
              fa: "چیزی که قابلِ پیش‌بینی و در اختیارِ ماست کمتر می‌ترساند. هر دو را می‌شود خواست: «من از سوزن می‌ترسم. لطفاً قبل از هر کار خبرم کنید و صبر کنید تا بگویم.» درمانگاه‌ها هر روز این را می‌شنوند." } },
    "t.tension": { kind: "way", icon: "✊",
      title: { en: "How this fear unwinds: tense, don't relax", fa: "این ترس چطور فروکش می‌کند: سفت کن، شل نکن" },
      body: { en: "Applied tension: tense your arms, legs and middle for 10–15 seconds until your face feels warm, ease off for 20–30, and repeat about five times. It raises blood pressure and prevents fainting. If you've fainted before, tell the staff and ask to lie down.",
              fa: "تنشِ کاربردی: دست‌ها، پاها و شکمت را ۱۰ تا ۱۵ ثانیه سفت کن تا صورتت گرم شود، ۲۰ تا ۳۰ ثانیه رها کن، و حدودِ پنج بار تکرار کن. فشارِ خون را بالا می‌برد و جلوی غش را می‌گیرد. اگر قبلاً غش کرده‌ای به پرستار بگو و بخواه دراز بکشی." } },
    "t.plan": { kind: "way", icon: "📅",
      title: { en: "Keeping it: book the next one now", fa: "نگه‌داشتنش: همین حالا نوبتِ بعدی را بگیر" },
      body: { en: "Good intentions fade; a date doesn't. Deciding when, where and how in advance makes people much more likely to follow through. The best moment is right after a success.",
              fa: "نیتِ خوب کم‌رنگ می‌شود؛ تاریخِ مشخص نه. اگر از پیش معلوم کنی کِی، کجا و چطور، خیلی بیشتر احتمال دارد انجامش بدهی. بهترین لحظه درست بعد از یک موفقیت است." } },
    "c.vivid": { kind: "why", icon: "📺",
      title: { en: "Why rare things feel likely: the vivid picture", fa: "چرا چیزِ نادر محتمل به نظر می‌رسد: تصویرِ زنده" },
      body: { en: "The mind judges how likely something is by how easily an example comes up (the availability heuristic). One crash on the news outweighs millions of ordinary landings nobody filmed.",
              fa: "ذهن احتمالِ هر چیز را با این می‌سنجد که نمونه‌اش چقدر راحت یادش می‌آید (سوگیریِ دسترس‌پذیری). یک سانحه در اخبار از میلیون‌ها فرودِ عادی که کسی فیلمش را نگرفته سنگین‌تر می‌شود." } },
    "c.control": { kind: "why", icon: "🎛️",
      title: { en: "Why it feels unsafe: nothing to do", fa: "چرا ناامن به نظر می‌رسد: کاری از دستت برنمی‌آید" },
      body: { en: "We feel safer when our own hands are on the wheel, even when the risk is higher. On a plane, the discomfort of not being in control gets mistaken for danger. They're different things.",
              fa: "وقتی فرمان دستِ خودمان است احساسِ امنیتِ بیشتری داریم، حتی اگر خطرش بیشتر باشد. در هواپیما ناخوشایندیِ نداشتنِ کنترل با خطر اشتباه گرفته می‌شود. این دو یکی نیستند." } },
    "t.values": { kind: "way", icon: "🧶",
      title: { en: "How fears unwind: a reason bigger than the fear", fa: "ترس چطور فروکش می‌کند: دلیلی بزرگ‌تر از ترس" },
      body: { en: "People stay with discomfort better when it's in the service of something they care about. Name the person, the place or the life on the other side, and take that with you.",
              fa: "آدم وقتی سختی برای چیزی باشد که دوستش دارد، بهتر با آن می‌ماند. اسمِ آن آدم، آن جا یا آن زندگی را که آن‌طرف است بگو، و با خودت ببرش." } },
    "t.meaning": { kind: "way", icon: "🔔",
      title: { en: "How fears unwind: find out what the noise is", fa: "ترس چطور فروکش می‌کند: بفهم صدا مالِ چیست" },
      body: { en: "An unexplained sound gets the worst explanation. Learning the ordinary one ahead of time (the wheels, the flaps, the chime) gives your brain something true to reach for in the moment.",
              fa: "صدایی که توضیحی ندارد بدترین توضیح را می‌گیرد. اگر از پیش توضیحِ عادی‌اش را بدانی (چرخ‌ها، بال، زنگ) مغزت در آن لحظه چیزِ درستی دارد که سراغش برود." } },
    "t.magic": { kind: "way", icon: "👐",
      title: { en: "How fears unwind: you're not holding it up", fa: "ترس چطور فروکش می‌کند: تو نگهش نداشته‌ای" },
      body: { en: "Gripping, counting, listening to the engines: it can feel as if your effort keeps everyone safe. Stop for a few seconds and notice that nothing changes. A looser body also sends fewer alarm signals back to the brain.",
              fa: "چنگ زدن، شمردن، گوش دادن به موتورها: انگار تلاشِ توست که همه را سالم نگه می‌دارد. چند ثانیه دست بردار و ببین چیزی عوض نمی‌شود. بدنِ رهاتر هم نشانه‌های خطرِ کمتری به مغز برمی‌گرداند." } },
    "t.again": { kind: "way", icon: "🔂",
      title: { en: "Keeping it: go again soon", fa: "نگه‌داشتنش: زود دوباره برو" },
      body: { en: "A success you never repeat can fade, especially with things you meet once a year. A second time within weeks or months, before the old story settles back in, makes the new one much stronger.",
              fa: "موفقیتی که تکرار نشود ممکن است کم‌رنگ شود، مخصوصاً چیزی که سالی یک بار پیش می‌آید. بارِ دوم در فاصلهٔ چند هفته یا چند ماه، پیش از آن‌که قصهٔ قدیمی برگردد، قصهٔ تازه را خیلی محکم‌تر می‌کند." } },
    "c.silence": { kind: "why", icon: "🤫",
      title: { en: "Why fears stay: keeping it secret", fa: "چرا ترس می‌ماند: پنهان کردنش" },
      body: { en: "Shame hides a fear, and a hidden fear never gets tested or helped. Many people with phobias have never told anyone. Saying it to one person you trust is often the first real step.",
              fa: "خجالت ترس را پنهان می‌کند، و ترسِ پنهان هیچ‌وقت آزموده نمی‌شود و کمکی هم نمی‌گیرد. خیلی‌ها هیچ‌وقت از ترسشان به کسی نگفته‌اند. گفتنش به یک نفرِ مورد اعتماد اغلب اولین قدمِ واقعی است." } },
    "c.tomorrow": { kind: "why", icon: "📖",
      title: { en: "Why fears stay: avoiding it a day at a time", fa: "چرا ترس می‌ماند: هر بار فقط یک روز" },
      body: { en: "Putting it off is avoidance in small instalments. Each “tomorrow” brings the same relief as running away, and teaches the same lesson. A tiny step today beats a big one planned for later.",
              fa: "عقب انداختن همان اجتناب است، قسطی. هر «فردا» همان آسودگیِ فرار را می‌آورد و همان درس را می‌دهد. یک قدمِ خیلی کوچکِ امروز بهتر از قدمِ بزرگی است که برای بعد گذاشته‌ای." } },
    "t.sort": { kind: "way", icon: "🧺",
      title: { en: "How fears unwind: keep the sense, drop the rest", fa: "ترس چطور فروکش می‌کند: عقلش را نگه دار، بقیه را ول کن" },
      body: { en: "Some fears have a true part. Real water safety (company, a float, swimming lessons, a lifeguard) is worth keeping. Rules that only keep you from feeling afraid are the phobia. Sort one from the other, then practise against the second pile.",
              fa: "بعضی ترس‌ها بخشی درست دارند. ایمنیِ واقعی در آب (همراه، جلیقه، کلاسِ شنا، ناجی) ارزشِ نگه داشتن دارد. قانون‌هایی که فقط نمی‌گذارند بترسی، فوبیا هستند. این دو را از هم جدا کن، بعد روی کپهٔ دوم تمرین کن." } },
    "t.reflex": { kind: "way", icon: "🥶",
      title: { en: "How fears unwind: wait out the reflex", fa: "ترس چطور فروکش می‌کند: صبر کن تا بازتاب بگذرد" },
      body: { en: "Cold water makes everyone gasp and breathe fast at first (cold shock). It usually eases in a minute or two. In real life go in slowly, stay where you can stand, never alone, and let it pass before you move.",
              fa: "آبِ سرد اولش نفسِ همه را می‌بُرد و تند می‌کند (شوکِ سرما). معمولاً ظرفِ یکی دو دقیقه آرام می‌شود. در زندگیِ واقعی آهسته وارد شو، جایی بمان که پایت می‌رسد، هیچ‌وقت تنها نباش، و پیش از حرکت بگذار بگذرد." } },
    "t.together": { kind: "way", icon: "🛟",
      title: { en: "How fears unwind: company, not rescue", fa: "ترس چطور فروکش می‌کند: همراهی، نه نجات" },
      body: { en: "The right kind of support stays close and lets you do it. If someone always takes over, your brain credits them. Ask them to stay in sight, say little, and let you be the one who does it.",
              fa: "حمایتِ درست نزدیک می‌ماند و می‌گذارد خودت انجامش بدهی. اگر همیشه کسی کار را از دستت بگیرد، مغزت اعتبارش را به او می‌دهد. بخواه در دیدت بماند، کم حرف بزند، و بگذارد خودت انجامش بدهی." } },
    "t.compassion": { kind: "way", icon: "🧣",
      title: { en: "Keeping it: be on your own side", fa: "نگه‌داشتنش: طرفِ خودت باش" },
      body: { en: "Being harsh with yourself about a fear adds a second alarm to the first. Talking to yourself the way you'd talk to a frightened child or a good friend (self-compassion) makes it easier to try again.",
              fa: "سخت گرفتن به خودت سرِ یک ترس، زنگِ خطرِ دومی به اولی اضافه می‌کند. حرف زدن با خودت آن‌طور که با بچه‌ای ترسیده یا دوستی خوب حرف می‌زنی (شفقت با خود) دوباره امتحان کردن را آسان‌تر می‌کند." } },
    "t.journey": { kind: "way", icon: "🌅",
      title: { en: "The whole method, in one line", fa: "تمامِ روش، در یک خط" },
      body: { en: "Approach what you fear, in steps you choose, long enough to learn something new — then keep doing it in real life. That's exposure therapy, and it helps most people who try it.",
              fa: "به چیزی که از آن می‌ترسی نزدیک شو، با قدم‌هایی که خودت انتخاب می‌کنی، آن‌قدر که چیزی تازه یاد بگیری — بعد در زندگیِ واقعی ادامه بده. این مواجهه‌درمانی است، و به بیشترِ کسانی که امتحانش می‌کنند کمک می‌کند." } },
  };

  // ---------------------------------------------------------------------------
  // The chapters. A realm chapter has an opening page (before its first
  // trial), four pages turned by trials 1–4, and a closing page turned by the
  // last trial — when its lantern lights. `focus` is the practice line the
  // trial BEFORE a page shows ("today's practice"): you do it, then you read
  // why it worked. `recap` is the one-line "previously" for the title screen.
  // ---------------------------------------------------------------------------
  // `when(S)` — show this panel only if… (S is storyCtx(): S.read(pageId),
  // S.choice(key), S.guest(realm)).
  const P = (who, en, fa, when) => ({ who, text: { en, fa }, when });
  // A panel that asks. opts: [id, en, fa, replyEn, replyFa]; the reply is said
  // by `who`, and the answer is kept as cs.story.choices[key].
  const Q = (who, en, fa, key, opts, when) => ({ who, text: { en, fa }, when, key,
    opts: opts.map(([id, oEn, oFa, rEn, rFa]) => ({ id, text: { en: oEn, fa: oFa }, reply: { en: rEn, fa: rFa } })) });

  const CHAPTERS = [
    {
      id: "prologue", kind: "prologue",
      title: { en: "Prologue", fa: "سرآغاز" },
      beats: [{
        id: "prologue", lesson: "c.avoid",
        title: { en: "Where the lanterns went", fa: "فانوس‌ها کجا رفتند" },
        recap: { en: "Mira told you why nobody comes to the lake any more.", fa: "میرا گفت چرا دیگر کسی کنارِ دریاچه نمی‌آید." },
        next: { en: "Next: become a traveler.", fa: "بعدی: مسافر شو." },
        panels: [
          P("narrator", "On the longest night of the year, this valley used to stay up together. People came down to the lake from every side, and nine lanterns lit the paths.",
            "مردمِ این دره بلندترین شبِ سال را با هم بیدار می‌ماندند. از هر طرف کنارِ دریاچه می‌آمدند، و نُه فانوس راه‌ها را روشن می‌کرد."),
          P("narrator", "Nobody has come for eleven years. One by one, each of them met something that frightened them, and quietly stopped going that way. A dog. A cellar. A closed door. Every time, it felt like relief. And every time, a lantern went out.",
            "یازده سال است که کسی نیامده. هر کدام یک جایی به چیزی برخوردند که ترساندشان، و بی‌سروصدا دیگر از آن راه نرفتند. سگی. زیرزمینی. درِ بسته‌ای. هر بار حسِ آسودگی داشت. و هر بار یک فانوس خاموش شد."),
          P("mira", "I'm Mira. I keep the lanterns, or what's left of them. I can't walk a path for you; a fear only changes in the person who feels it. But I can walk beside you, start you somewhere small, and turn round with you whenever you say.",
            "من میرا هستم. فانوس‌بانِ این دره، یا هرچه از فانوس‌هایش مانده. نمی‌توانم راه را به‌جای تو بروم؛ ترس فقط در کسی عوض می‌شود که حسش می‌کند. اما می‌توانم کنارت بیایم، از جایی کوچک شروع کنیم، و هر وقت گفتی با هم برگردیم."),
          P("narrator", "You came down the valley road the way most people do: with a lantern of your own, unlit, and a reason you haven't said out loud.",
            "تو هم مثلِ بیشترِ آدم‌ها از جادهٔ دره پایین آمدی: با فانوسی از آنِ خودت، خاموش، و دلیلی که هنوز به زبان نیاورده‌ای."),
          P("mira", "Hold on to that. You'll want it later. Now, which of these paths would you rather not walk? … Good. That's the one.",
            "نگهش دار. بعداً به کارت می‌آید. حالا بگو، کدام یکی از این راه‌ها را دلت نمی‌خواهد بروی؟ … خوب است. همان را می‌رویم."),
        ],
      }],
    },

    // ---- At Mira's: the thread that runs under every chapter. These open on
    // flames (trials finished anywhere), so they reach a player who only ever
    // walks one or two realms, in any order. Each reads differently once the
    // lake chapter has been opened, because by then the secret is out.
    {
      id: "hut", kind: "hut",
      title: { en: "At Mira's", fa: "کلبهٔ میرا" },
      beats: [
        { id: "hut.1", at: 2,
          tease: { en: "Sit down. I ask everyone this once, and you're allowed to lie.", fa: "بنشین. این را از هر کسی یک بار می‌پرسم، و دروغ هم مجاز است." },
          title: { en: "Nine hooks", fa: "نُه قلاب" },
          recap: { en: "Mira asked why you came, and wrote your first line in the brown book.", fa: "میرا پرسید چرا آمدی، و اولین خطت را در دفترِ قهوه‌ای نوشت." },
          panels: [
            P("narrator", "Mira's hut is one room: a stove, a table, two chairs that don't match, and nine iron hooks along the wall. Every night she opens a fat brown book and writes one line for each lantern.",
              "کلبهٔ میرا یک اتاق است: یک بخاریِ هیزمی، یک میز، دو صندلی که به هم نمی‌آیند، و نُه قلابِ آهنی روی دیوار. هر شب دفترِ قهوه‌ایِ کلفتی را باز می‌کند و برای هر فانوس یک خط می‌نویسد."),
            P("mira", "My father kept this book, and his aunt before him. “Lit” or “not lit”, and a word about the day. It's been a long while since I had anything good to put in it. Tonight I have you.",
              "این دفتر دستِ پدرم بود، و قبل از او دستِ عمه‌اش. «روشن» یا «خاموش»، و یک کلمه دربارهٔ آن روز. خیلی وقت است چیزِ خوبی نداشته‌ام که تویش بنویسم. امشب تو را دارم."),
            P("narrator", "She reads them out as she writes. The yard, the cellar, the trail, the tower, the house, the passage, the clinic, the airfield. Then she blows on the ink and shuts the book. You counted eight. There are nine hooks.",
              "همان‌طور که می‌نویسد بلند می‌خواند. حیاط، زیرزمین، علفزار، برج، خانه، گذرگاه، درمانگاه، فرودگاه. بعد به جوهر فوت می‌کند و دفتر را می‌بندد. هشت تا شمردی. قلاب‌ها نُه‌تاست.",
              (S) => !S.read("water.open")),
            Q("mira", "Sit down. I ask everyone this once, and you're allowed to lie. Why did you come down the valley road?",
              "بنشین. این را از هر کسی یک بار می‌پرسم، و دروغ هم مجاز است. چرا از جادهٔ دره پایین آمدی؟", "why", [
              ["love", "Someone I love is on the other side of it.", "کسی که دوستش دارم آن‌طرفِ این ترس است.",
                "Then we won't hurry. And we won't dawdle, either.", "پس عجله نمی‌کنیم. ولی دست‌دست هم نمی‌کنیم."],
              ["tired", "I'm tired of arranging my life around it.", "خسته شدم از بس زندگی‌ام را دورش چیدم.",
                "Yes. It's a lot of work, going round things. People don't see how much work it is.", "بله. دور زدنِ چیزها خیلی کار دارد. مردم نمی‌بینند چقدر کار دارد."],
              ["unsure", "I don't know yet.", "هنوز نمی‌دانم.",
                "That's the honest one. Most people find out on the way. Tell me when you do.", "این صادقانه‌ترین جواب است. بیشترِ آدم‌ها توی راه می‌فهمند. هر وقت فهمیدی به من هم بگو."],
            ]),
          ] },
        { id: "hut.2", at: 5,
          tease: { en: "It takes nine lanterns, or people can't find their way down.", fa: "نُه فانوس می‌خواهد، وگرنه مردم راه را پیدا نمی‌کنند." },
          title: { en: "The photograph over the stove", fa: "عکسِ بالای بخاری" },
          recap: { en: "Mira told you about the Long Night, and changed the subject.", fa: "میرا از شبِ یلدای دره گفت، و حرف را عوض کرد." },
          panels: [
            P("narrator", "There's a photograph over the stove. The lake shore at night, a few hundred faces, all lit from below. Somebody is holding a slice of watermelon up to the camera.",
              "بالای بخاری عکسی هست. ساحلِ دریاچه در شب، چند صد صورت، همه از پایین روشن. یکی قاچِ هندوانه‌ای را جلوی دوربین گرفته."),
            P("mira", "The Long Night. You don't leave anyone alone with the longest night of the year, so we sat through it together. Pomegranates from the yard. Tea from the big samovar. A bell to call people, a story to keep them awake, a child to carry the first flame. And by the end of it, the days were getting longer.",
              "شبِ یلدا. آدم کسی را با بلندترین شبِ سال تنها نمی‌گذارد، پس همه با هم تا صبح می‌نشستیم. انار از حیاط. چای از سماورِ بزرگ. ناقوسی که خبر کند، قصه‌ای که بیدار نگه دارد، بچه‌ای که اولین شعله را بیاورد. و آخرش که می‌شد، روزها داشتند بلند می‌شدند."),
            P("mira", "It takes nine lanterns, or people can't find their way down. We haven't had it for eleven years. No, there's no hurry. It'll be the Long Night when the paths are lit.",
              "نُه فانوس می‌خواهد، وگرنه مردم راه را پیدا نمی‌کنند. یازده سال است نگرفته‌ایم. نه، عجله‌ای نیست. هر وقت راه‌ها روشن شد، همان شب یلداست."),
            P("narrator", "You ask what happened eleven years ago. Mira gets up and puts a log in the stove. There's already a log in the stove.",
              "می‌پرسی یازده سال پیش چه شد. میرا بلند می‌شود و هیزمی توی بخاری می‌گذارد. بخاری همین حالا هم هیزم دارد.",
              (S) => !S.read("water.open")),
            P("mira", "And you know what happened eleven years ago. I stopped lighting mine.",
              "و تو می‌دانی یازده سال پیش چه شد. من دیگر مالِ خودم را روشن نکردم.",
              (S) => S.read("water.open")),
          ] },
        { id: "hut.3", at: 12,
          title: { en: "Company", fa: "مهمان" },
          recap: { en: "People have started dropping in at the hut. They say it's for the stove.", fa: "کم‌کم سروکلهٔ مردم توی کلبه پیدا شده. می‌گویند برای بخاری آمده‌اند." },
          panels: [
            P("narrator", "You're not the only one at Mira's tonight. People have started dropping in. They say it's for the stove.",
              "امشب تنها مهمانِ میرا نیستی. مردم کم‌کم دارند سر می‌زنند. می‌گویند برای گرمای بخاری آمده‌اند."),
            P("aram", "I brought soup. I came the short way. There's a dog on the short way. I'm only mentioning it.",
              "سوپ آورده‌ام. از راهِ کوتاه آمدم. سرِ راهِ کوتاه یک سگ هست. فقط خواستم گفته باشم.", (S) => S.guest("dogs")),
            P("leyla", "There's one on your lampshade, Mira. I'm saying hello to it. I'm saying hello from here.",
              "میرا، یکی روی حبابِ چراغت نشسته. دارم به‌ش سلام می‌کنم. از همین‌جا سلام می‌کنم.", (S) => S.guest("spiders")),
            P("bahman", "Has anyone told you about the man, the goat and the bridge? No? Sit down. You'll want to be sitting down.",
              "کسی قصهٔ آن مرد و بز و پل را برایت گفته؟ نه؟ بنشین. این یکی را باید نشسته شنید.", (S) => S.guest("snakes")),
            P("sahar", "It's three hundred and six steps from my door to this hut. The last one is uneven, Mira. I've written it down for you.",
              "از درِ خانهٔ من تا این کلبه سیصد و شش قدم است. پلهٔ آخرت کج است، میرا. برایت یادداشت کرده‌ام.", (S) => S.guest("heights")),
            P("nima", "I walked here in the DARK. Dad had a torch, but I turned it off for a bit. On purpose.",
              "من توی تاریکی آمدم! بابا چراغ‌قوه داشت، ولی من یک کم خاموشش کردم. از قصد.", (S) => S.guest("dark")),
            P("shirin", "This is a very small room. I'm fine. I'm noticing that it's a very small room, and I'm fine.",
              "این اتاق خیلی کوچک است. من خوبم. متوجهم که اتاق خیلی کوچک است، و خوبم.", (S) => S.guest("enclosed")),
            P("davud", "I fixed your stove door. Is that a sewing needle? No, no, leave it there. I can look at it. … There. Looked at it.",
              "درِ بخاری‌ات را درست کردم. آن سوزنِ خیاطی است؟ نه، نه، بگذار باشد. می‌توانم نگاهش کنم. … بیا. نگاهش کردم.", (S) => S.guest("needles")),
            P("mahin", "A letter for you, Mira. I brought it up myself. It's a bill. I opened it.",
              "نامه داری، میرا. خودم آوردمش بالا. قبض است. بازش کردم.", (S) => S.guest("flying")),
            P("narrator", "Somebody asks which lantern went out first. Nobody can remember. They all look at Mira, and Mira looks at the stove.",
              "یکی می‌پرسد اول کدام فانوس خاموش شد. هیچ‌کس یادش نیست. همه به میرا نگاه می‌کنند، و میرا به بخاری.",
              (S) => !S.read("water.open")),
            P("narrator", "Nobody wants to be the first to leave. In the end the stove goes out, and they all stay anyway.",
              "هیچ‌کس نمی‌خواهد اولین نفری باشد که می‌رود. آخرش بخاری خاموش می‌شود، و باز همه می‌مانند.",
              (S) => S.read("water.open")),
          ] },
        { id: "hut.4", at: 20,
          title: { en: "The brown book", fa: "دفترِ قهوه‌ای" },
          recap: { en: "You read the ninth line in Mira's book: “Tomorrow.”", fa: "خطِ نهمِ دفترِ میرا را خواندی: «فردا.»" },
          panels: [
            P("narrator", "Mira has fallen asleep at the table with her glasses on. The brown book is open in front of her, and the pen has left a blot the size of a lentil.",
              "میرا با عینک سرِ میز خوابش برده. دفترِ قهوه‌ای جلویش باز است، و خودنویس لکه‌ای به اندازهٔ یک عدس جا گذاشته.",
              (S) => !S.read("water.open")),
            P("narrator", "You don't mean to read it. There's a ninth line at the bottom of the page. “The lake: not lit. Tomorrow.” It's on the page before, too. You turn back a month. A year. Five. “Tomorrow. Tomorrow. Tomorrow.” Four thousand nights of it, in her handwriting.",
              "قصد نداری بخوانی. پایینِ صفحه خطِ نهمی هست. «دریاچه: خاموش. فردا.» صفحهٔ قبل هم هست. یک ماه ورق می‌زنی عقب. یک سال. پنج سال. «فردا. فردا. فردا.» چهار هزار شب، با دست‌خطِ خودش.",
              (S) => !S.read("water.open")),
            Q("narrator", "The stove ticks. What do you do with the book?", "بخاری تیک‌تیک می‌کند. با دفتر چه می‌کنی؟", "ledger", [
              ["open", "Leave it open, where she'll see it.", "باز می‌گذارمش، جایی که ببیند.",
                "You turn it so the ninth line faces her chair, and let yourself out.", "طوری می‌چرخانی‌اش که خطِ نهم رو به صندلی‌اش باشد، و آرام بیرون می‌روی."],
              ["close", "Close it, and put her blanket round her.", "می‌بندمش و پتویش را رویش می‌اندازم.",
                "You shut it on the pen, so she won't lose her place. She doesn't wake up. Or she doesn't say that she's awake.", "خودنویس را لای دفتر می‌گذاری که صفحه گم نشود. بیدار نمی‌شود. یا نمی‌گوید که بیدار است."],
            ], (S) => !S.read("water.open")),
            P("mira", "Go on, read it. “The lake: not lit. Tomorrow.” There are four thousand of those. I counted, last night. I thought it would make me feel dreadful. Mostly it made me want to go down there.",
              "بخوان، اشکالی ندارد. «دریاچه: خاموش. فردا.» چهار هزار تا از این هست. دیشب شمردم. فکر می‌کردم حالم را بد کند. بیشتر دلم خواست بروم آن پایین.",
              (S) => S.read("water.open")),
          ] },
        { id: "hut.5", at: 30,
          title: { en: "The ninth hook", fa: "قلابِ نهم" },
          recap: { en: "Mira told you which lantern went out first, and whose it was.", fa: "میرا گفت اول کدام فانوس خاموش شد، و مالِ که بود." },
          panels: [
            P("mira", "You left it open. My father used to do that with my school reports.",
              "باز گذاشته بودی‌اش. پدرم همین کار را با کارنامه‌هایم می‌کرد.", (S) => !S.read("water.open") && S.choice("ledger") === "open"),
            P("mira", "You shut it on the pen. I always put the pen on the left. So.",
              "خودنویس را لایش گذاشته بودی. من همیشه خودنویس را سمتِ چپ می‌گذارم. پس دیدی.", (S) => !S.read("water.open") && S.choice("ledger") === "close"),
            P("mira", "The lake was the first to go dark. My father lit that one for me, every night of his life, and never said a word about why. Then he died. The first evening without him I wrote “tomorrow”, and I told people it was the wind.",
              "دریاچه اولین فانوسی بود که خاموش شد. پدرم آن یکی را هر شبِ عمرش به‌جای من روشن می‌کرد، و هیچ‌وقت نگفت چرا. بعد از دنیا رفت. اولین غروبِ بی او نوشتم «فردا»، و به مردم گفتم کارِ باد بوده.",
              (S) => !S.read("water.open")),
            P("mira", "A week later Aram started going round by the road. Nobody said anything to him. How could they? The keeper's own lantern was out. They learned it from me.",
              "یک هفته بعد آرام شروع کرد از جادهٔ دورتر رفتن. هیچ‌کس چیزی به‌ش نگفت. چطور بگویند؟ فانوسِ خودِ فانوس‌بان خاموش بود. از من یاد گرفتند.",
              (S) => !S.read("water.open")),
            Q("mira", "That's all of it. Say something, will you?", "همه‌اش همین است. یک چیزی بگو.", "answer", [
              ["kind", "You were busy looking after everyone else.", "سرت گرمِ مراقبت از بقیه بود.",
                "I was. It's a very good place to hide.", "بله. جای خیلی خوبی است برای قایم شدن."],
              ["blunt", "Eleven years is a lot of tomorrows.", "یازده سال، خیلی فرداست.",
                "Four thousand and some. Thank you. Nobody else would have said it.", "چهار هزار و خرده‌ای. ممنون. هیچ‌کسِ دیگری این را نمی‌گفت."],
              ["quiet", "(Say nothing. Put the kettle on.)", "(چیزی نمی‌گویم. کتری را می‌گذارم.)",
                "… Yes. All right. That'll do nicely.", "… بله. باشد. همین خیلی هم خوب است."],
            ], (S) => !S.read("water.open")),
            P("mira", "When you go to the lake, I'm coming with you. … No. That's the wrong way round. When I go to the lake, will you come with me?",
              "وقتی بروی دریاچه، من هم با تو می‌آیم. … نه. برعکس گفتم. وقتی من بروم دریاچه، تو با من می‌آیی؟", (S) => !S.read("water.open")),
            P("mira", "I told them. I stood on a chair in the square and told the lot of them that the first lantern to go dark was mine. I thought they'd be angry.",
              "به‌شان گفتم. وسطِ میدان رفتم روی صندلی و به همه گفتم اولین فانوسی که خاموش شد مالِ من بود. فکر می‌کردم عصبانی شوند.", (S) => S.read("water.open")),
            P("mira", "Do you know what they did? They told me about theirs. All of them, all at once. It took until midnight. Then somebody asked when the Long Night was, and nobody laughed.",
              "می‌دانی چه کردند؟ از مالِ خودشان گفتند. همه، همه با هم. تا نصفه‌شب طول کشید. بعد یکی پرسید شبِ یلدا کِی است، و هیچ‌کس نخندید.", (S) => S.read("water.open")),
          ] },
      ],
    },

    {
      id: "dogs", realm: "dogs", resident: "aram", n: 1,
      title: { en: "Aram at the fence", fa: "آرام پشتِ نرده" },
      beats: [
        { id: "dogs.open", lesson: "c.conditioning",
          title: { en: "The gardener at the fence", fa: "باغبانِ پشتِ نرده" },
          recap: { en: "You met Aram, who has crossed the street for forty years.", fa: "با آرام آشنا شدی که چهل سال است راهش را از سگ‌ها کج می‌کند." },
          next: { en: "Trial 1: a small dog, far across the yard. Aram will be at the fence.", fa: "آزمون ۱: سگی کوچک، آن سرِ حیاط. آرام پشتِ نرده است." },
          panels: [
            P("narrator", "Nobody has picked the pomegranates in the Meadow Yard for years. Aram the gardener trims the hedge from the far side of the fence, and looks at them.",
              "سال‌هاست کسی انارهای حیاطِ چمن‌زار را نچیده. آرامِ باغبان از آن‌طرفِ نرده پرچین را هرس می‌کند، و نگاهشان می‌کند."),
            P("aram", "I was seven. The neighbour's dog knocked me down and had my hand. One afternoon. Every dog since has been that dog. Forty years I've crossed the street.",
              "هفت سالم بود. سگِ همسایه زمینم زد و دستم را گرفت. یک بعدازظهر. از آن روز هر سگی همان سگ است. چهل سال است که می‌روم آن‌طرفِ خیابان."),
            P("aram", "My granddaughter's got a puppy now. Called it Button. She's stopped asking me round. She thinks I don't know why.",
              "نوه‌ام توله گرفته. اسمش را گذاشته دکمه. دیگر دعوتم نمی‌کند. فکر می‌کند نمی‌دانم چرا."),
            P("mira", "One bad afternoon taught his alarm a rule, and every crossed street felt like proof, so nobody ever checked it. You could check it. He'll be watching. He'll be pretending to prune.",
              "یک بعدازظهرِ بد به زنگِ خطرش قانونی یاد داد، و هر بار که خیابان را دور زد انگار ثابت شد. پس هیچ‌وقت کسی امتحانش نکرد. تو می‌توانی امتحانش کنی. او هم تماشا می‌کند. وانمود می‌کند دارد هرس می‌کند."),
          ] },
        { id: "dogs.a0", lesson: "t.ladder",
          title: { en: "The first rung", fa: "پلهٔ اول" },
          focus: { en: "Rate your fear honestly, before and after. That number is your map.", fa: "قبل و بعد، صادقانه به ترست نمره بده. این عدد نقشهٔ توست." },
          recap: { en: "You walked into the yard. Aram watched from the fence.", fa: "به حیاط رفتی و آرام از پشتِ نرده تماشا کرد." },
          next: { en: "Next: the same small dog. This time it wanders over to you.", fa: "بعدی: همان سگِ کوچک. این بار خودش به طرفت می‌آید." },
          panels: [
            P("aram", "You went in. It was small, it was miles off, it was sniffing a flowerpot. But you went in.", "رفتی تو. کوچک بود، کلی هم دور بود، داشت یک گلدان را بو می‌کرد. ولی رفتی تو."),
            P("mira", "That's how the bottom rung should feel: hard, and possible. Climb too fast and the alarm only learns panic. Stay on the ground and it learns nothing.",
              "پلهٔ اول باید همین حس را بدهد: سخت، و شدنی. اگر زیادی تند بالا بروی زنگِ خطر فقط وحشت یاد می‌گیرد. اگر روی زمین بمانی، هیچ."),
            P("aram", "What's the number for standing behind a fence with a pair of shears?", "ایستادن پشتِ نرده با یک قیچیِ باغبانی نمره‌اش چند است؟"),
            P("mira", "That one counts too, Aram. Write it down.", "آن هم حساب است، آرام. بنویسش."),
          ] },
        { id: "dogs.a1", lesson: "t.wave",
          title: { en: "A hole in the hedge", fa: "سوراخی در پرچین" },
          focus: { en: "When the alarm peaks, stay where you are and watch it fall.", fa: "وقتی زنگِ خطر به اوج رسید، سرِ جایت بمان و پایین آمدنش را تماشا کن." },
          recap: { en: "The small dog came right up to you, and you stayed.", fa: "سگِ کوچک درست کنارت آمد و تو ماندی." },
          next: { en: "Next: a bigger dog. Ears up, watching you.", fa: "بعدی: سگی بزرگ‌تر. گوش‌ها تیز، نگاهش به توست." },
          panels: [
            P("aram", "It came right up to you. I cut straight through the hedge. Look at that. There's a hole.", "صاف آمد کنارت. من پرچین را از وسط قیچی کردم. ببین. سوراخ شده."),
            P("mira", "And whatever your alarm did when it came, you were still there afterwards. If you'd left at the top, your body would have decided that leaving saved you.",
              "و زنگِ خطرت هر کاری که وقتی آمد کرد، تو بعدش هنوز آن‌جا بودی. اگر در اوج می‌رفتی، بدنت خیال می‌کرد رفتن نجاتت داده."),
            P("aram", "Forty years I've left at the top.", "چهل سال است که من در اوج می‌روم."),
            P("narrator", "He looks at the hole in the hedge for a while. He doesn't mend it.", "مدتی به سوراخِ پرچین نگاه می‌کند. درستش نمی‌کند."),
          ] },
        { id: "dogs.a2", lesson: "t.predict",
          title: { en: "Ears up", fa: "گوش‌های تیز" },
          focus: { en: "Say what you fear will happen. Then stay, and see how you do.", fa: "بگو می‌ترسی چه بشود. بعد بمان و ببین خودت چه می‌کنی." },
          recap: { en: "A bigger dog watched you with its ears up, and Aram told you what he'd have guessed.", fa: "سگی بزرگ‌تر با گوش‌های تیز نگاهت کرد، و آرام گفت که خودش چه حدسی می‌زد." },
          next: { en: "Next: a large dog that follows you closely, and barks now and then.", fa: "بعدی: سگی بزرگ که از نزدیک دنبالت می‌آید، و گاهی پارس می‌کند." },
          panels: [
            P("aram", "Ears up. That's what the other one did. Before.", "گوش‌هایش تیز شد. آن یکی هم همین کار را کرد. قبلش."),
            P("mira", "So your fear made a guess: ears up means teeth. What did this one do?", "پس ترست حدسی زد: گوشِ تیز یعنی دندان. این یکی چه کرد؟"),
            P("aram", "It looked. That's all. It had a look at who was there.", "نگاه کرد. همین. نگاه کرد ببیند کی آن‌جاست."),
            P("mira", "Keep that. The old afternoon doesn't get rubbed out. A new one grows beside it, and if you feed it, it's the one that gets big.",
              "نگهش دار. آن بعدازظهرِ قدیمی پاک نمی‌شود. یکی تازه کنارش سبز می‌شود، و اگر به‌ش برسی، همان است که بزرگ می‌شود."),
          ] },
        { id: "dogs.a3", lesson: "t.safety",
          title: { en: "Small shields", fa: "سپرهای کوچک" },
          focus: { en: "Lower one shield: hands loose, and don't keep the way out in view.", fa: "یک سپر را کنار بگذار: دست‌ها رها، و چشمت دنبالِ راهِ خروج نباشد." },
          recap: { en: "A large dog followed you closely, and Aram told you about his tricks.", fa: "سگی بزرگ از نزدیک دنبالت آمد و آرام از ترفندهایش برایت گفت." },
          next: { en: "The last trial: a big, loud, excited dog. Aram says he'll come as far as the gate.", fa: "آزمونِ آخر: سگی بزرگ، پرسروصدا و هیجان‌زده. آرام می‌گوید تا دمِ در می‌آید." },
          panels: [
            P("aram", "I've got tricks. Keep the dog in view. Never turn your back. Hold my wife's arm the whole way past. She's been gone six years. I still hold the arm out.",
              "من ترفند دارم. سگ جلوی چشم باشد. هیچ‌وقت پشت نکن. تا رد شویم بازوی زنم را بگیر. شش سال است که رفته. هنوز دستم را همان‌طور نگه می‌دارم."),
            P("mira", "They got you down the street. They also took all the credit. You never found out what you can do with your hands empty.",
              "تو را از آن خیابان رد کردند. همهٔ اعتبارش را هم برای خودشان برداشتند. هیچ‌وقت نفهمیدی با دستِ خالی چه کار می‌توانی بکنی."),
            P("narrator", "Aram puts the shears down on the wall. It takes him a moment to think what to do with his hands.",
              "آرام قیچی را روی دیوار می‌گذارد. یک لحظه طول می‌کشد تا بفهمد با دست‌هایش چه کند."),
          ] },
        { id: "dogs.close", lesson: "t.travel", closes: true,
          title: { en: "Inside the gate", fa: "این‌سوی در" },
          focus: { en: "The hardest rung: choose your distance, then stay until it settles.", fa: "سخت‌ترین پله: فاصله‌ات را خودت انتخاب کن، بعد بمان تا آرام شود." },
          recap: { en: "The Meadow Yard's lantern is lit. Aram picked the pomegranates.", fa: "فانوسِ حیاطِ چمن‌زار روشن است. آرام انارها را چید." },
          next: { en: "Another lantern waits further down the valley.", fa: "فانوسِ دیگری پایین‌ترِ دره منتظر است." },
          panels: [
            P("narrator", "The yard's lantern catches. Aram is standing at the open gate, on the inside, with a basket.",
              "فانوسِ حیاط شعله می‌گیرد. آرام کنارِ درِ باز ایستاده، این‌سوی در، با یک سبد."),
            P("aram", "First picking in eleven years. They're for the Long Night, when there is one.",
              "بعدِ یازده سال، اولین چیدن. برای شبِ یلداست، هر وقت که بشود."),
            P("aram", "And I rang Rana. I asked if I could come and meet Button. She said, “Grandpa, he's very small.” I said, I know. I'm working up to it.",
              "به رعنا هم زنگ زدم. پرسیدم می‌شود بیایم دکمه را ببینم. گفت: «بابابزرگ، خیلی کوچولوست.» گفتم می‌دانم. دارم خودم را آماده می‌کنم."),
            P("mira", "That's what keeps a lantern lit. One yard and one dog is a start. Different dogs, different streets, that's what makes it stay.",
              "همین است که فانوس را روشن نگه می‌دارد. یک حیاط و یک سگ، شروعِ کار است. سگ‌های مختلف، خیابان‌های مختلف، این است که ماندگارش می‌کند."),
          ] },
      ],
    },

    {
      id: "spiders", realm: "spiders", resident: "leyla", n: 2,
      title: { en: "Leyla's cellar", fa: "زیرزمینِ لیلا" },
      beats: [
        { id: "spiders.open", lesson: "c.watching",
          title: { en: "Tea made with bags", fa: "چایِ کیسه‌ای" },
          recap: { en: "You met Leyla, who learned her fear from her mother's face.", fa: "با لیلا آشنا شدی که ترسش را از صورتِ مادرش یاد گرفت." },
          next: { en: "Trial 1: a tiny dot in the far corner of the cellar.", fa: "آزمون ۱: نقطه‌ای ریز در گوشهٔ دورِ زیرزمین." },
          panels: [
            P("narrator", "Under the old house is a cellar nobody goes into. The big copper samovar is down there, the one that made tea for the whole valley. Leyla lives upstairs. She makes tea with bags.",
              "زیرِ خانهٔ قدیمی زیرزمینی است که هیچ‌کس تویش نمی‌رود. سماورِ بزرگِ مسی آن پایین است، همان که برای تمامِ دره چای دم می‌کرد. لیلا طبقهٔ بالا زندگی می‌کند. چایِ کیسه‌ای می‌خورد."),
            P("leyla", "I've never been bitten. Not once! I got it from my mother. She'd scream, I'd look at her face, and there you go, now I knew what a spider was. I check every corner of every room. I check the teapot.",
              "حتی یک بار هم نیشم نزده‌اند. یک بار! از مادرم گرفتم. او جیغ می‌زد، من صورتش را نگاه می‌کردم، و تمام، دیگر می‌دانستم عنکبوت یعنی چه. من هر گوشهٔ هر اتاقی را نگاه می‌کنم. توی قوری را هم نگاه می‌کنم."),
            P("mira", "You can catch a fear by watching someone you trust be afraid. And all that checking keeps it warm. The more corners you search, the more spiders there are.",
              "می‌شود ترس را با تماشای ترسِ کسی که به او اعتماد داری گرفت. این‌همه وارسی هم گرم نگهش می‌دارد. هرچه گوشه‌های بیشتری را بگردی، عنکبوت بیشتر می‌شود."),
          ] },
        { id: "spiders.a0", lesson: "c.disgust",
          title: { en: "The ugh", fa: "آن «اَه»" },
          focus: { en: "Notice the “ugh” and the fear separately. Both are allowed.", fa: "آن «اَه» و ترس را جدا از هم ببین. هر دو مجازند." },
          recap: { en: "A dot in the corner, and Leyla's skin tried to leave without her.", fa: "نقطه‌ای در گوشه، و پوستِ لیلا می‌خواست بدونِ او برود." },
          next: { en: "Next: a small spider on the floor, nearer. It shifts, then stills.", fa: "بعدی: عنکبوتی کوچک روی زمین، نزدیک‌تر. تکانی می‌خورد، بعد آرام می‌گیرد." },
          panels: [
            P("leyla", "A dot. In a corner. Over there! And my skin tried to leave without me.", "یک نقطه. توی یک گوشه. آن سر! و پوستم می‌خواست بدونِ من بگذارد برود."),
            P("mira", "Two alarms go off with spiders. There's fear, and there's the “ugh”. The ugh is a feeling, it isn't a warning, and it's slower to fade. Give it more turns, and don't be cross with yourself about it.",
              "با عنکبوت دو تا زنگ با هم می‌زند. یکی ترس، یکی همان «اَه». آن «اَه» یک حس است، هشدار نیست، و دیرتر هم کم می‌شود. بیشتر به‌ش فرصت بده، و سرِ این از خودت دلخور نشو."),
            P("leyla", "“Slower to fade.” I'm having that put on my gravestone.", "«دیرتر کم می‌شود.» می‌دهم همین را روی سنگِ قبرم بنویسند."),
          ] },
        { id: "spiders.a1", lesson: "t.attend",
          title: { en: "Four at a time", fa: "چهارتا‌چهارتا" },
          focus: { en: "Keep your eyes on it. Count its legs if you can.", fa: "چشمت به‌ش باشد. اگر شد پاهایش را بشمار." },
          recap: { en: "You kept looking, and Leyla learned how a spider walks.", fa: "نگاهت را نگرفتی، و لیلا یاد گرفت عنکبوت چطور راه می‌رود." },
          next: { en: "Next: closer, and it darts when it moves.", fa: "بعدی: نزدیک‌تر، و وقتی حرکت می‌کند ناگهانی است." },
          panels: [
            P("leyla", "How did you keep looking? I look at the ceiling. I look at my phone. I once looked at a cupboard for eleven minutes.", "چطور نگاهت را نگرفتی؟ من سقف را نگاه می‌کنم. گوشی‌ام را نگاه می‌کنم. یک بار یازده دقیقه یک کمد را نگاه کردم."),
            P("mira", "Looking away lets the alarm skip the lesson. Try being nosy instead. How many legs move at once? Where's it off to?",
              "رو برگرداندن می‌گذارد زنگِ خطر از درس جیم شود. به‌جایش فضولی کن. چندتا پا با هم تکان می‌خورد؟ کجا دارد می‌رود؟"),
            P("leyla", "… Four. It's four at a time. Why do I know that now? Why have you made me know that?", "… چهارتا. چهارتا‌چهارتا می‌رود. چرا من حالا این را می‌دانم؟ چرا کاری کردی این را بدانم؟"),
          ] },
        { id: "spiders.a2", lesson: "c.startle",
          title: { en: "The jump", fa: "از جا پریدن" },
          focus: { en: "If you jump, that's a reflex. Then look: where did it go?", fa: "اگر از جا پریدی، بازتاب است. بعد نگاه کن: کجا رفت؟" },
          recap: { en: "It darted, you jumped, and it was running away the whole time.", fa: "ناگهان دوید، از جا پریدی، و تمامِ مدت داشت فرار می‌کرد." },
          next: { en: "Next: a large one, near your feet.", fa: "بعدی: یکی بزرگ، نزدیکِ پاهایت." },
          panels: [
            P("leyla", "It darted, and I screamed. From upstairs! I wasn't even in the room! Doesn't that prove something?", "یک‌دفعه دوید و من جیغ زدم. از طبقهٔ بالا! اصلاً آن‌جا نبودم! این چیزی را ثابت نمی‌کند؟"),
            P("mira", "It proves you've got reflexes. A jump goes off before you've had a thought, and it's a bit smaller every time. Where did the spider go?",
              "ثابت می‌کند بازتاب داری. از جا پریدن قبل از فکر کردن اتفاق می‌افتد، و هر بار کمی کوچک‌تر می‌شود. عنکبوت کجا رفت؟"),
            P("leyla", "Away. It went away. … It was running away from you. Oh, I've had this whole thing backwards.", "دور شد. رفت آن‌طرف. … داشت از تو فرار می‌کرد. وای، من همه‌اش را برعکس فهمیده بودم."),
          ] },
        { id: "spiders.a3", lesson: "t.bearable",
          title: { en: "On the chair", fa: "روی صندلی" },
          focus: { en: "When it feels like too much, stay ten more seconds. Then ten more.", fa: "وقتی حس کردی زیادی است، ده ثانیهٔ دیگر بمان. بعد ده ثانیهٔ دیگر." },
          recap: { en: "Leyla told you about her niece, and the chair.", fa: "لیلا از خواهرزاده‌اش گفت، و از آن صندلی." },
          next: { en: "The last trial: one on the wall, right at eye level.", fa: "آزمونِ آخر: یکی روی دیوار، درست هم‌سطحِ چشم." },
          panels: [
            P("leyla", "My niece is four. Tara. Last time she stayed, one ran across the floor, and I got up on a chair. And she didn't look at the spider. She looked at my face.",
              "خواهرزاده‌ام چهار سالش است. تارا. دفعهٔ پیش که این‌جا بود یکی از وسطِ اتاق دوید و من رفتم روی صندلی. و او به عنکبوت نگاه نکرد. به صورتِ من نگاه کرد."),
            P("mira", "What did it feel like, on the chair?", "روی آن صندلی چه حسی داشتی؟"),
            P("leyla", "That I couldn't stand it. And then I stood it. I was standing on furniture, but I stood it.", "این‌که طاقتش را ندارم. و بعد طاقت آوردم. روی اسباب‌اثاثیه ایستاده بودم، ولی طاقت آوردم."),
            P("mira", "Fear tells you two things: that the spider will hurt you, and that you'll fall apart. You can check both.", "ترس دو چیز می‌گوید: این‌که عنکبوت آسیب می‌زند، و این‌که تو از هم می‌پاشی. هر دو را می‌شود امتحان کرد."),
          ] },
        { id: "spiders.close", lesson: "t.model", closes: true,
          title: { en: "The samovar", fa: "سماور" },
          focus: { en: "Imagine someone younger watching you. Show them what calm looks like.", fa: "تصور کن کسی کوچک‌تر دارد نگاهت می‌کند. نشانش بده آرامش چه شکلی است." },
          recap: { en: "The cellar's lantern is lit, and the samovar is back upstairs.", fa: "فانوسِ زیرزمین روشن است، و سماور برگشته بالا." },
          next: { en: "Another lantern waits further down the valley.", fa: "فانوسِ دیگری پایین‌ترِ دره منتظر است." },
          panels: [
            P("narrator", "The cellar lantern flickers, then holds. From the bottom of the stairs comes a scraping noise, and some language. Leyla is dragging out the samovar.",
              "فانوسِ زیرزمین سوسو می‌زند، بعد می‌ماند. از پایینِ پله‌ها صدای کشیده شدنِ چیزی می‌آید، و چند تا بدوبیراه. لیلا دارد سماور را بیرون می‌کشد."),
            P("leyla", "There was one living in it. Of course there was. I put a glass over it, slid a card under, and walked it to the garden. My hands were shaking like anything.",
              "یکی تویش خانه کرده بود. معلوم است که کرده بود. لیوان گذاشتم رویش، کارت سُر دادم زیرش، و بردمش توی باغچه. دست‌هایم مثلِ بید می‌لرزید."),
            P("leyla", "Tara's going to watch me do that. She can see the shaking too, I don't mind. I want her to see it go into the garden anyway.",
              "تارا قرار است این را ببیند. لرزیدنش را هم ببیند، عیبی ندارد. می‌خواهم ببیند با همهٔ این‌ها رفت توی باغچه."),
            P("mira", "Then that's what she'll catch from you.", "پس همین را از تو می‌گیرد."),
          ] },
      ],
    },

    {
      id: "snakes", realm: "snakes", resident: "bahman", n: 3,
      title: { en: "Bahman's long way round", fa: "راهِ درازِ بهمن" },
      beats: [
        { id: "snakes.open", lesson: "c.words",
          title: { en: "She did all the voices", fa: "صدای همه را درمی‌آورد" },
          recap: { en: "You met Bahman, who learned his fear from his grandmother's stories.", fa: "با بهمن آشنا شدی که ترسش را از قصه‌های مادربزرگش گرفت." },
          next: { en: "Trial 1: a snake basking on a rock, a good way down the trail.", fa: "آزمون ۱: ماری که روی سنگی آفتاب می‌گیرد، کمی پایین‌ترِ راه." },
          panels: [
            P("narrator", "The trail through the long grass is the short way down to the lake. Bahman the shepherd takes his flock round by the road. It adds two hours. He says the sheep like the view.",
              "راهی که از میانِ علف‌های بلند می‌گذرد نزدیک‌ترین راه به دریاچه است. بهمنِ چوپان گله‌اش را از جاده می‌برد. دو ساعت دورتر است. می‌گوید گوسفندها منظره‌اش را دوست دارند."),
            P("bahman", "My grandmother told the snake stories, on the Long Night. Snakes that wait in your boots. Snakes that chase a man uphill. I've never met one up close. I never had to. She did all the voices.",
              "شبِ یلدا قصهٔ مارها را مادربزرگم می‌گفت. ماری که توی چکمه‌ات منتظر است. ماری که مرد را تا سرِ کوه دنبال می‌کند. من هیچ‌وقت از نزدیک یکی ندیده‌ام. لازم نبود. صدای همه‌شان را درمی‌آورد."),
            P("mira", "Words are enough. And people learn to fear snakes quicker than almost anything, as if the brain had kept a place ready. A place kept ready can still be cleared.",
              "کلمه‌ها کافی‌اند. آدم‌ها هم ترس از مار را از تقریباً هر چیزِ دیگری زودتر یاد می‌گیرند، انگار مغز جایی برایش نگه داشته بوده. جایی که نگه داشته‌اند را می‌شود خالی هم کرد."),
          ] },
        { id: "snakes.a0", lesson: "t.facts",
          title: { en: "Lying about", fa: "لم داده بود" },
          focus: { en: "Watch what it does for a whole minute. Mostly: nothing.", fa: "یک دقیقهٔ کامل تماشا کن چه می‌کند. بیشترش: هیچ." },
          recap: { en: "The snake lay in the sun, all of it, doing nothing.", fa: "مار زیرِ آفتاب دراز کشیده بود و هیچ کاری نمی‌کرد." },
          next: { en: "Next: a little closer. Now and then it slides a short way, then settles.", fa: "بعدی: کمی نزدیک‌تر. گاهی کمی می‌خزد و دوباره آرام می‌گیرد." },
          panels: [
            P("bahman", "It just lay there. The whole time. In the sun. I've had uncles like that.", "همان‌جا دراز کشیده بود. تمامِ مدت. توی آفتاب. من چندتا دایی دارم همین‌طورند."),
            P("mira", "Most of a snake's day is that. It's getting warm, and it would rather you didn't notice it. Most bites go to people who pick one up, or tread on one. Knowing that won't cure you, but it tells you what to look for.",
              "بیشترِ روزِ یک مار همین است. دارد گرم می‌شود و ترجیح می‌دهد نبینی‌اش. بیشترِ نیش‌ها نصیبِ کسانی می‌شود که مار را برمی‌دارند یا پا رویش می‌گذارند. دانستنش درمانت نمی‌کند، ولی می‌گوید دنبالِ چه بگردی."),
            P("bahman", "She never mentioned the lying about.", "مادربزرگم از لم دادنش چیزی نگفته بود."),
          ] },
        { id: "snakes.a1", lesson: "t.breath",
          title: { en: "What the sheep know", fa: "چیزی که گوسفندها می‌دانند" },
          focus: { en: "If it moves, breathe out slowly, and stay where you are.", fa: "اگر تکان خورد، آهسته نفست را بیرون بده و سرِ جایت بمان." },
          recap: { en: "It moved, you stayed, and Bahman recognised the trick.", fa: "تکان خورد، ماندی، و بهمن این ترفند را می‌شناخت." },
          next: { en: "Next: it crosses the path in front of you, tasting the air.", fa: "بعدی: از جلوی تو از راه رد می‌شود و هوا را می‌چشد." },
          panels: [
            P("bahman", "It moved, and my legs set off without me. And I was sitting down!", "تکان خورد، و پاهایم بدونِ من راه افتادند. تازه من نشسته بودم!"),
            P("mira", "Next time let the breath out slowly, longer than it came in, and stay put. That's what the breath is for, the staying. If you're doing it to make the fear go away, it's only another door.",
              "دفعهٔ بعد نفست را آهسته بیرون بده، طولانی‌تر از وقتی که تو آمد، و سرِ جایت بمان. نفس برای همین است، برای ماندن. اگر برای این باشد که ترس برود، فقط یک درِ دیگر است."),
            P("bahman", "I do that with sheep. Breathe slow, stand still. They stop looking at me as if I'm a wolf.", "من با گوسفندها همین کار را می‌کنم. آرام نفس بکش، بی‌حرکت بایست. دیگر طوری نگاهم نمی‌کنند انگار گرگم."),
            P("mira", "Then you know more about snakes than your grandmother did.", "پس تو از مادربزرگت بیشتر مار را می‌شناسی."),
          ] },
        { id: "snakes.a2", lesson: "t.read",
          title: { en: "Somewhere to be", fa: "جایی کار داشت" },
          focus: { en: "Read it: calm, curious, or asking for room?", fa: "بخوانش: آرام، کنجکاو، یا جا می‌خواهد؟" },
          recap: { en: "It crossed in front of you and kept going. You were never where it was headed.", fa: "از جلویت رد شد و رفت. مقصدش هیچ‌وقت تو نبودی." },
          next: { en: "Next: it lifts its head and watches you.", fa: "بعدی: سرش را بلند می‌کند و تماشایت می‌کند." },
          panels: [
            P("bahman", "It went across right in front of you, tongue going the whole time. In the stories, that means it's picked you.", "درست از جلویت رد شد، زبانش هم یک‌ریز می‌رفت و می‌آمد. توی قصه‌ها یعنی تو را انتخاب کرده."),
            P("mira", "It's smelling the air. That's how it looks where it's going. It had somewhere to be, and it wasn't you.", "دارد هوا را بو می‌کشد. این‌طوری راهش را می‌بیند. جایی کار داشت، و آن‌جا تو نبودی."),
            P("bahman", "That's insulting, in a way. All these years I thought they were after me in particular.", "یک جورهایی به آدم برمی‌خورد. این‌همه سال فکر می‌کردم دقیقاً دنبالِ خودِ من‌اند."),
          ] },
        { id: "snakes.a3", lesson: "t.respect",
          title: { en: "The garden hose", fa: "شیلنگِ باغچه" },
          focus: { en: "Give it room when it warns. Respect is part of the skill.", fa: "وقتی هشدار می‌دهد جا بده. احترام بخشی از مهارت است." },
          recap: { en: "It reared up and hissed. For once, the stories were right.", fa: "بلند شد و فیش کرد. یک بار هم قصه‌ها راست گفته بودند." },
          next: { en: "The last trial: close, coiled and alert on the path.", fa: "آزمونِ آخر: نزدیک، چنبره‌زده و هوشیار روی راه." },
          panels: [
            P("bahman", "Up it went, and it hissed. That one is in the stories! She did that very hiss. The little ones used to climb into the woodpile.", "بلند شد و فیش کرد. این یکی توی قصه‌ها هست! دقیقاً همین صدا را درمی‌آورد. کوچولوها می‌رفتند توی هیزم‌ها قایم می‌شدند."),
            P("mira", "Then that part was true. It lifts its head to say “no closer”, and you should listen. Giving a wild snake its room is good sense. The trouble is when a garden hose does it to you.",
              "پس آن یک تکه راست بوده. سرش را بلند می‌کند که بگوید «نزدیک‌تر نیا»، و باید گوش کنی. جا دادن به مارِ وحشی عقل است. مشکل وقتی است که شیلنگِ باغچه همین بلا را سرت بیاورد."),
            P("bahman", "We don't talk about the garden hose.", "دربارهٔ شیلنگِ باغچه حرف نمی‌زنیم."),
          ] },
        { id: "snakes.close", lesson: "t.story", closes: true,
          title: { en: "The King of the Snakes", fa: "شاهِ ماران" },
          focus: { en: "Move slowly. Stay calm, and watch it settle.", fa: "آهسته حرکت کن. آرام بمان و ببین آرام می‌گیرد." },
          recap: { en: "The trail's lantern is lit, and Bahman has a new story.", fa: "فانوسِ علفزار روشن است، و بهمن قصه‌ای تازه دارد." },
          next: { en: "Another lantern waits further down the valley.", fa: "فانوسِ دیگری پایین‌ترِ دره منتظر است." },
          panels: [
            P("narrator", "The trail's lantern catches in the last of the light. A line of sheep comes down through the long grass, two hours early, with Bahman behind them, walking very carefully.",
              "فانوسِ علفزار در آخرین نورِ روز شعله می‌گیرد. صفی از گوسفندها از میانِ علف‌های بلند پایین می‌آید، دو ساعت زودتر، و بهمن پشتِ سرشان، خیلی با احتیاط."),
            P("bahman", "I've a new one for the Long Night. A man spends his whole life running from the King of the Snakes. One day he's too tired to run. He turns round. And the King says, “At last. You dropped your hat.”",
              "برای شبِ یلدا یک قصهٔ تازه دارم. مردی همهٔ عمرش از شاهِ ماران فرار می‌کند. یک روز دیگر نای دویدن ندارد. برمی‌گردد. و شاه می‌گوید: «بالاخره! کلاهت افتاده بود.»"),
            P("mira", "Will you do the voices?", "صداها را هم درمی‌آوری؟"),
            P("bahman", "Of course I'll do the voices.", "معلوم است که صداها را درمی‌آورم."),
          ] },
      ],
    },

    {
      id: "heights", realm: "heights", resident: "sahar", n: 4,
      title: { en: "Sahar's tower", fa: "برجِ سحر" },
      beats: [
        { id: "heights.open", lesson: "c.body",
          title: { en: "Step forty-one", fa: "پلهٔ چهل‌ویکم" },
          recap: { en: "You met Sahar, who can't get past the forty-first step.", fa: "با سحر آشنا شدی که از پلهٔ چهل‌ویکم بالاتر نمی‌رود." },
          next: { en: "Trial 1: a knee-high ledge over a city square.", fa: "آزمون ۱: لبه‌ای تا زانو، بالای میدانِ شهر." },
          panels: [
            P("narrator", "The tower bell used to call everyone to the Long Night. It hangs at the top of two hundred and twelve steps. Sahar, who rang it, can't get past the forty-first.",
              "ناقوسِ برج همه را به شبِ یلدا خبر می‌کرد. بالای دویست و دوازده پله آویزان است. سحر که آن را می‌زد، از پلهٔ چهل‌ویکم بالاتر نمی‌رود."),
            P("sahar", "Nothing happened to me. I want that understood. I looked down once, my knees went, the floor tipped, and I was certain I was falling. I was standing perfectly still. I've been over it many times.",
              "هیچ اتفاقی برایم نیفتاده. می‌خواهم این روشن باشد. یک بار پایین را نگاه کردم، زانوهایم خالی شد، زمین کج شد، و یقین داشتم دارم می‌افتم. کاملاً بی‌حرکت ایستاده بودم. بارها مرورش کرده‌ام."),
            P("mira", "Some fears start without anything going wrong. Your body does something odd, your mind says “that means danger”, and being frightened makes the body do it more. Forty-one is a very exact place for a fear to live.",
              "بعضی ترس‌ها بدونِ این‌که اتفاقی بیفتد شروع می‌شوند. بدنت کارِ عجیبی می‌کند، ذهنت می‌گوید «این یعنی خطر»، و ترسیدن باعث می‌شود بدن بیشتر همان کار را بکند. چهل‌ویک جای خیلی دقیقی است برای زندگیِ یک ترس."),
          ] },
        { id: "heights.a0", lesson: "c.void",
          title: { en: "The thought that went past", fa: "فکری که رد شد" },
          focus: { en: "If a strange thought flashes by, let it pass. It's a glitch, not a wish.", fa: "اگر فکرِ عجیبی رد شد، بگذار برود. خطاست، نه خواسته." },
          recap: { en: "Sahar told you a thought she'd never told anyone.", fa: "سحر فکری را گفت که تا حالا به هیچ‌کس نگفته بود." },
          next: { en: "Next: a first-floor balcony, a railing in front of you.", fa: "بعدی: بالکنِ طبقهٔ اول، نرده‌ای جلوی توست." },
          panels: [
            P("sahar", "Knee height. I've owned taller shoes. And a thought went past: what if I jumped? I haven't told anyone that.", "تا زانو. من کفش‌هایی بلندتر از این داشته‌ام. و فکری از سرم رد شد: اگر بپرم چه؟ این را به هیچ‌کس نگفته‌ام."),
            P("mira", "Then I'll tell you how many people have told me the same. It even has a name, the high place phenomenon. It seems to be the brain testing its own brakes. It's common in people who very much want to live.",
              "پس بگذار بگویم چند نفر همین را به من گفته‌اند. حتی اسم دارد: پدیدهٔ جای بلند. انگار مغز دارد ترمزِ خودش را امتحان می‌کند. در آدم‌هایی که خیلی هم می‌خواهند زنده بمانند، رایج است."),
            P("mira", "If it ever felt like a wish, that would be something else, and you'd tell someone that same day. This is a thought going past.",
              "اگر روزی شبیهِ خواسته شد، آن چیزِ دیگری است، و همان روز به کسی می‌گویی. این فقط فکری است که رد می‌شود."),
            P("sahar", "You might have put that on a sign.", "کاش این را روی یک تابلو نوشته بودید."),
          ] },
        { id: "heights.a1", lesson: "t.fade",
          title: { en: "In order", fa: "به ترتیب" },
          focus: { en: "Hold the rail if you need it. Then loosen one finger.", fa: "اگر لازم داری نرده را بگیر. بعد یک انگشت را شل کن." },
          recap: { en: "Sahar let go of the rail one finger at a time, in order.", fa: "سحر نرده را انگشت‌به‌انگشت رها کرد، به ترتیب." },
          next: { en: "Next: a tenth-floor terrace, and part of the floor is glass.", fa: "بعدی: تراسِ طبقهٔ دهم، و بخشی از کفش شیشه است." },
          panels: [
            P("sahar", "I held that rail so hard I could read the maker's name on my palm afterwards.", "نرده را چنان محکم گرفته بودم که بعدش اسمِ سازنده‌اش کفِ دستم خوانده می‌شد."),
            P("mira", "Hold it, if that's what gets you there. Then let go with one finger.", "بگیرش، اگر با آن می‌رسی. بعد یک انگشت را ول کن."),
            P("sahar", "Which finger?", "کدام انگشت؟"),
            P("mira", "… Whichever you like, Sahar.", "… هر کدام که دوست داری، سحر."),
            P("sahar", "I'd like to do it in order.", "ترجیح می‌دهم به ترتیب باشد."),
          ] },
        { id: "heights.a2", lesson: "t.thoughts",
          title: { en: "A column of noughts", fa: "ستونی از صفرها" },
          focus: { en: "Catch one scary thought and ask it: how likely, really?", fa: "یک فکرِ ترسناک را بگیر و بپرس: واقعاً چقدر احتمال دارد؟" },
          recap: { en: "Sahar wrote down every thing she was afraid of, and how often it had happened.", fa: "سحر همهٔ چیزهایی را که می‌ترساندش نوشت، و این‌که چند بار پیش آمده." },
          next: { en: "Next: a rooftop edge, ninety metres up, in real wind.", fa: "بعدی: لبهٔ پشت‌بام، نود متر بالاتر، در بادِ واقعی." },
          panels: [
            P("sahar", "The glass will crack. The rail will go. I'll lose control of my legs. I've made a list. I have it here.", "شیشه می‌شکند. نرده درمی‌رود. اختیارِ پاهایم را از دست می‌دهم. فهرست کرده‌ام. همراهم است."),
            P("mira", "Good. Beside each one, put how many times it's happened.", "عالی. جلوی هر کدام بنویس چند بار پیش آمده."),
            P("narrator", "She writes for some time. It's a column of noughts.", "مدتی می‌نویسد. ستونی از صفر است."),
            P("sahar", "That's annoying.", "چقدر حرص‌درآر."),
          ] },
        { id: "heights.a3", lesson: "t.interoceptive",
          title: { en: "Dizzy on purpose", fa: "سرگیجه، از قصد" },
          focus: { en: "Let the dizziness be there. Notice it rise, and pass.", fa: "بگذار سرگیجه باشد. ببین بالا می‌آید و می‌گذرد." },
          recap: { en: "Sahar has started spinning in the meadow, with a stopwatch.", fa: "سحر توی چمن‌زار دورِ خودش می‌چرخد، با کرنومتر." },
          next: { en: "The last trial: the glass skywalk, 165 metres up, at night.", fa: "آزمونِ آخر: گذرگاهِ شیشه‌ای، ۱۶۵ متر بالاتر، در شب." },
          panels: [
            P("sahar", "When the wind pushed, everything in me said get back. It's the dizziness I can't bear. If I could do it without the dizziness, I'd be up there now.", "باد که هل داد، همه‌چیزم گفت برگرد. طاقتِ سرگیجه را ندارم. اگر می‌شد بدونِ سرگیجه باشد، الان آن بالا بودم."),
            P("mira", "Then practise the dizziness. On the ground, somewhere soft. Turn in circles until the world goes round. Do it until it's boring.", "پس سرگیجه را تمرین کن. روی زمین، جایی نرم. آن‌قدر بچرخ تا دنیا بچرخد. آن‌قدر تکرارش کن تا حوصله‌ات سر برود."),
            P("narrator", "That evening you can see her from the hut, out in the meadow with her arms wide, turning and turning. She has a stopwatch.", "آن روز غروب از کلبه می‌بینی‌اش، وسطِ چمن‌زار با دست‌های باز، می‌چرخد و می‌چرخد. کرنومتر هم دارد."),
          ] },
        { id: "heights.close", lesson: "t.accept", closes: true,
          title: { en: "Two hundred and twelve", fa: "دویست و دوازده" },
          focus: { en: "Let your stomach swoop. Don't argue with it. Just look.", fa: "بگذار دلت هُرّی بریزد. باهاش بحث نکن. فقط نگاه کن." },
          recap: { en: "The summit lantern is lit, and the whole valley heard the bell.", fa: "فانوسِ قله روشن است، و همهٔ دره صدای ناقوس را شنید." },
          next: { en: "Another lantern waits further down the valley.", fa: "فانوسِ دیگری پایین‌ترِ دره منتظر است." },
          panels: [
            P("narrator", "The summit lantern burns. For a while nothing else happens. Then, for the first time in eleven years, the bell.", "فانوسِ قله می‌سوزد. مدتی هیچ اتفاقی نمی‌افتد. بعد، برای اولین بار در یازده سال، صدای ناقوس."),
            P("sahar", "Two hundred and twelve. My stomach dropped on every landing. I've stopped arguing with it. It can come along if it likes. It can't hold the rope.",
              "دویست و دوازده. سرِ هر پاگرد دلم هُرّی ریخت. دیگر باهاش بحث نمی‌کنم. اگر دوست دارد می‌تواند بیاید. ولی طناب دستِ من است."),
            P("mira", "Still there, and no longer in charge. I'd take that over no fear at all. Ring it again, will you? I'd like to hear it.", "هنوز هست، ولی دیگر رئیس نیست. من این را به نداشتنِ هیچ ترسی ترجیح می‌دهم. یک بارِ دیگر می‌زنی‌اش؟ دلم می‌خواهد بشنوم."),
          ] },
      ],
    },

    {
      id: "dark", realm: "dark", resident: "nima", n: 5,
      title: { en: "Nima's lamp", fa: "چراغِ نیما" },
      beats: [
        { id: "dark.open", lesson: "c.stage",
          title: { en: "The window that's never dark", fa: "پنجره‌ای که هیچ‌وقت تاریک نیست" },
          recap: { en: "You met Nima, whose lamp has burned every night for years.", fa: "با نیما آشنا شدی که چراغش سال‌هاست هر شب روشن است." },
          next: { en: "Trial 1: your bedroom at night, the lamp still on.", fa: "آزمون ۱: اتاق‌خوابت در شب، چراغ هنوز روشن." },
          panels: [
            P("narrator", "There's one window in the valley that's never dark. A lamp has burned in Nima's room every night for years.", "توی دره یک پنجره هست که هیچ‌وقت تاریک نیست. سال‌هاست که هر شب چراغی در اتاقِ نیما می‌سوزد."),
            P("nima", "I'm ten, I'm not a baby. When it's off, the wardrobe has eyes and somebody stands on the stairs. So it stays on. … Is it true that on the Long Night the kids stayed up till morning? Outside?",
              "من ده سالم است، بچه نیستم. وقتی خاموش است کمد چشم دارد و یکی روی پله‌ها می‌ایستد. پس روشن می‌ماند. … راست است که شبِ یلدا بچه‌ها تا صبح بیدار می‌ماندند؟ بیرون؟"),
            P("mira", "Till morning, outside, with sticky hands. Nearly every child fears the dark for a while, and it fades because night after night nothing comes. With the lamp on, the dark has never had its turn.",
              "تا صبح، بیرون، با دست‌های نوچِ هندوانه‌ای. تقریباً هر بچه‌ای مدتی از تاریکی می‌ترسد، و کم‌کم می‌رود چون شب پشتِ شب هیچ‌چیز نمی‌آید. با چراغِ روشن، نوبتِ تاریکی هیچ‌وقت نرسیده."),
          ] },
        { id: "dark.a0", lesson: "c.uncertain",
          title: { en: "The man by the door", fa: "مردِ کنارِ در" },
          focus: { en: "Notice the guesses your mind makes about the shadows.", fa: "ببین ذهنت دربارهٔ سایه‌ها چه حدس‌هایی می‌زند." },
          recap: { en: "The man by the door turned out to be a dressing gown.", fa: "معلوم شد مردِ کنارِ در یک رب‌دوشامبر است." },
          next: { en: "Next: curtains drawn. Only a night-light, and long shadows.", fa: "بعدی: پرده‌ها کشیده. فقط یک چراغ‌خواب و سایه‌های بلند." },
          panels: [
            P("nima", "That's my room with the lamp ON. That doesn't even count.", "آن اتاقِ من است با چراغِ روشن. این اصلاً حساب نیست."),
            P("mira", "It counts. The first step should feel nearly too small. Now, that shadow by the door. What does it look like?", "حساب است. قدمِ اول باید تقریباً زیادی کوچک باشد. حالا آن سایهٔ کنارِ در. شبیهِ چیست؟"),
            P("nima", "A man. … It's my dressing gown.", "یک مرد. … رب‌دوشامبرم است."),
            P("mira", "When the brain can't see enough, it guesses. And a worried brain guesses “somebody”, every time.", "مغز وقتی خوب نمی‌بیند حدس می‌زند. و مغزِ نگران هر بار حدس می‌زند «یک نفر»."),
          ] },
        { id: "dark.a1", lesson: "t.name",
          title: { en: "Things That Were Actually Something Else", fa: "چیزهایی که در واقع چیزِ دیگری بودند" },
          focus: { en: "Say what you see and what you feel. Out loud, if you can.", fa: "بگو چه می‌بینی و چه حس می‌کنی. اگر شد بلند." },
          recap: { en: "Nima started a notebook. Numbers one and two are both the dressing gown.", fa: "نیما یک دفترچه شروع کرد. شمارهٔ یک و دو هر دو رب‌دوشامبر است." },
          next: { en: "Next: lights off. Moonlight, and your eyes adjusting.", fa: "بعدی: چراغ‌ها خاموش. نورِ ماه، و چشم‌هایت که عادت می‌کنند." },
          panels: [
            P("nima", "I've started a notebook. It's called “Things That Were Actually Something Else”. Number one, dressing gown. Number two, dressing gown again.", "یک دفترچه درست کرده‌ام. اسمش «چیزهایی که در واقع چیزِ دیگری بودند» است. شمارهٔ یک، رب‌دوشامبر. شمارهٔ دو، باز هم رب‌دوشامبر."),
            P("mira", "Say them out loud while you look. “That's the chair. I'm scared. That's the coat.” It sounds too simple to work. People have tested it, and it does.", "وقتی نگاه می‌کنی بلند بگو. «آن صندلی است. ترسیده‌ام. آن کت است.» آن‌قدر ساده است که به نظر نمی‌آید جواب بدهد. امتحانش کرده‌اند، می‌دهد."),
            P("nima", "Number three, my own foot.", "شمارهٔ سه، پای خودم."),
          ] },
        { id: "dark.a2", lesson: "t.spacing",
          title: { en: "The best homework", fa: "بهترین مشقِ شب" },
          focus: { en: "Let your eyes adjust. Then come back tomorrow night.", fa: "بگذار چشمت عادت کند. بعد فردا شب برگرد." },
          recap: { en: "Your eyes adjusted. Nima's homework is going to bed.", fa: "چشم‌هایت عادت کرد. مشقِ شبِ نیما خوابیدن است." },
          next: { en: "Next: the dark landing outside your room.", fa: "بعدی: راهروی تاریکِ بیرونِ اتاقت." },
          panels: [
            P("nima", "You could see more after a bit! Was it there the whole time, the stuff you could see?", "یک کم که گذشت بیشتر می‌دیدی! آن چیزهایی که دیدی، از اول آن‌جا بودند؟"),
            P("mira", "The whole time. Your eyes needed a few minutes. The alarm's the same, only it needs a few nights. A bit tonight and a bit tomorrow sticks better than a lot all at once, because you sleep in between.",
              "از همان اول. چشمت چند دقیقه لازم داشت. زنگِ خطر هم همین‌طور است، فقط چند شب لازم دارد. یک کم امشب و یک کم فردا، بهتر از یک عالمه پشتِ سرِ هم جا می‌افتد، چون وسطش می‌خوابی."),
            P("nima", "So my homework is … going to bed.", "پس مشقِ شبم … خوابیدن است."),
            P("mira", "It's the best homework I've ever set.", "بهترین مشقی است که تا حالا داده‌ام."),
          ] },
        { id: "dark.a3", lesson: "t.subtle",
          title: { en: "Footsteps on the landing", fa: "صدای پا در راهرو" },
          focus: { en: "Walk slowly. No hurrying, no holding your breath.", fa: "آهسته راه برو. بی‌عجله، بی‌آن‌که نفست را حبس کنی." },
          recap: { en: "Nima walked the landing for the first time. He'd only ever run it.", fa: "نیما برای اولین بار راهرو را قدم زد. همیشه فقط دویده بود." },
          next: { en: "The last trial: total dark. Only the sounds of the house.", fa: "آزمونِ آخر: تاریکیِ کامل. فقط صداهای خانه." },
          panels: [
            P("nima", "I always run on the landing. If you run, it can't get you.", "من همیشه توی راهرو می‌دوم. اگر بدوی نمی‌تواند بگیردت."),
            P("mira", "And when you walk, does it get you?", "وقتی راه می‌روی می‌گیردت؟"),
            P("nima", "I've never walked.", "هیچ‌وقت راه نرفته‌ام."),
            P("narrator", "That night there are footsteps on the landing. Slow ones. Then a stop, and the scratch of a pencil.", "آن شب توی راهرو صدای پا می‌آید. آهسته. بعد می‌ایستد، و صدای خش‌خشِ مداد."),
          ] },
        { id: "dark.close", lesson: "t.lapse", closes: true,
          title: { en: "Number thirty-one", fa: "شمارهٔ سی‌ویک" },
          focus: { en: "Total dark: name each sound. The house, or your mind.", fa: "تاریکیِ کامل: هر صدا را نام ببر. خانه است، یا ذهنت." },
          recap: { en: "The house lantern is lit, and Nima's window is dark.", fa: "فانوسِ خانه روشن است، و پنجرهٔ نیما تاریک." },
          next: { en: "Another lantern waits further down the valley.", fa: "فانوسِ دیگری پایین‌ترِ دره منتظر است." },
          panels: [
            P("narrator", "The house lantern glows at the bend in the road. And the window that's never dark is dark.", "فانوسِ خانه سرِ پیچِ جاده می‌درخشد. و پنجره‌ای که هیچ‌وقت تاریک نبود، تاریک است."),
            P("nima", "The creak is the stairs cooling down. Dad says houses stretch at night, like cats. I'm on number thirty-one. … I had the lamp on again on Tuesday, though. I had a cold. Does that wreck it?",
              "آن جیرجیر، پله‌هاست که خنک می‌شوند. بابا می‌گوید خانه‌ها شب‌ها کش‌وقوس می‌آیند، مثلِ گربه. رسیده‌ام به شمارهٔ سی‌ویک. … ولی سه‌شنبه باز چراغ روشن بود. سرما خورده بودم. خرابش کردم؟"),
            P("mira", "No. It'll wobble when you're ill, or tired, or somewhere strange. That's a bad night. It isn't the beginning again.", "نه. وقتی مریضی یا خسته‌ای یا جای غریبی هستی، می‌لرزد. آن فقط یک شبِ بد است. از اول شروع شدن نیست."),
            P("mira", "Somebody has to carry the first flame down to the lake on the Long Night, you know. In the dark. It's usually a child.", "می‌دانی، شبِ یلدا یکی باید اولین شعله را تا دریاچه ببرد. توی تاریکی. معمولاً یک بچه است."),
          ] },
      ],
    },

    {
      id: "enclosed", realm: "enclosed", resident: "shirin", n: 6,
      title: { en: "Shirin's stairs", fa: "پله‌های شیرین" },
      beats: [
        { id: "enclosed.open", lesson: "c.panic",
          title: { en: "Nine floors of stairs", fa: "نُه طبقه پله" },
          recap: { en: "You met Shirin, who races her father's lift down nine floors.", fa: "با شیرین آشنا شدی که با آسانسورِ پدرش نُه طبقه مسابقه می‌دهد." },
          next: { en: "Trial 1: a small room. You close the door behind you.", fa: "آزمون ۱: اتاقی کوچک. در را پشتِ سرت می‌بندی." },
          panels: [
            P("narrator", "Shirin lives on the ninth floor with her father. She takes the stairs, every day, in work shoes. He uses a wheelchair.", "شیرین با پدرش در طبقهٔ نهم زندگی می‌کند. هر روز از پله می‌رود، با کفشِ اداره. پدرش روی ویلچر است."),
            P("shirin", "The lift stuck once. Twenty minutes. My chest locked and I was sure the air was going. Since then it's lifts, tunnels, the back seat of a small car. When Dad goes out I put him in, press G, and run down to meet him. He times me.",
              "یک بار آسانسور گیر کرد. بیست دقیقه. سینه‌ام قفل شد و مطمئن بودم هوا دارد تمام می‌شود. از آن موقع آسانسور، تونل، صندلیِ عقبِ ماشینِ کوچک. بابا که می‌خواهد بیرون برود می‌گذارمش تو، همکف را می‌زنم، و می‌دوم پایین که به‌ش برسم. برایم زمان می‌گیرد."),
            P("mira", "One panic in one small box. The alarm spread to every small box, and then to its own signs, so that a tight chest became proof. Some people are born with a touchier alarm. That's luck. What it learned since can be unlearned.",
              "یک حملهٔ وحشت در یک جعبهٔ کوچک. زنگِ خطر به همهٔ جعبه‌های کوچک سرایت کرد، بعد هم به نشانه‌های خودش، تا جایی که سینهٔ تنگ خودش شد مدرک. بعضی‌ها با زنگِ حساس‌تری به دنیا می‌آیند. آن شانس است. چیزی که بعدش یاد گرفته را می‌شود از نو یاد داد."),
          ] },
        { id: "enclosed.a0", lesson: "c.loop",
          title: { en: "Item four", fa: "موردِ چهارم" },
          focus: { en: "When your chest tightens, don't reach for the door. Watch the loop wind down.", fa: "وقتی سینه‌ات تنگ شد، سراغِ در نرو. تماشا کن چرخه آرام می‌گیرد." },
          recap: { en: "Shirin listed the parts of a panic, and crossed one out.", fa: "شیرین اجزای وحشت را فهرست کرد، و یکی را خط زد." },
          next: { en: "Next: an office phone booth with a glass door.", fa: "بعدی: اتاقکِ تلفنِ اداره با درِ شیشه‌ای." },
          panels: [
            P("shirin", "Closing the door was the worst of it. Item one, tight chest. Item two, “I can't breathe”. Item three, tighter chest.", "بدترین قسمتش بستنِ در بود. موردِ یک، سینهٔ تنگ. موردِ دو، «نمی‌توانم نفس بکشم». موردِ سه، سینهٔ تنگ‌تر."),
            P("mira", "That's the whole machine. Each part starts the next one. And the usual item four is “get out”. Leave that one off, and it runs down by itself.", "کلِ دستگاه همین است. هر تکه، تکهٔ بعدی را راه می‌اندازد. و موردِ چهار معمولاً «برو بیرون» است. آن یکی را حذف کن، خودش از کار می‌افتد."),
            P("shirin", "So I've been renewing it. Daily.", "پس من هر روز داشتم تمدیدش می‌کردم."),
          ] },
        { id: "enclosed.a1", lesson: "t.air",
          title: { en: "The sum", fa: "حساب‌وکتاب" },
          focus: { en: "Let your breath do what it does. Don't fight it.", fa: "بگذار نفست کارِ خودش را بکند. باهاش نجنگ." },
          recap: { en: "Shirin worked out how much air is in a phone booth. Her chest wasn't convinced.", fa: "شیرین حساب کرد توی اتاقکِ تلفن چقدر هواست. سینه‌اش قانع نشد." },
          next: { en: "Next: a small lift. The doors close, two floors, then out.", fa: "بعدی: آسانسوری کوچک. درها بسته می‌شوند، دو طبقه، بعد بیرون." },
          panels: [
            P("shirin", "I did the sum. That booth holds about two thousand litres of air. You could tape it shut and I'd still have hours. And nobody's taping it shut. It has a vent.", "حساب کردم. آن اتاقک حدودِ دو هزار لیتر هوا دارد. اگر درزهایش را هم بگیرند باز ساعت‌ها وقت دارم. تازه کسی درزهایش را نمی‌گیرد. هواکش هم دارد."),
            P("mira", "And did your chest care about the sum?", "سینه‌ات به این حساب اهمیتی داد؟"),
            P("shirin", "Not immediately.", "نه در لحظه."),
            P("mira", "It feels like the air, and it's the alarm. Don't try to breathe properly. You've been managing it since you were born.", "حسش می‌گوید هواست، ولی زنگِ خطر است. سعی نکن درست نفس بکشی. از وقتی به دنیا آمده‌ای از پسش برآمده‌ای."),
          ] },
        { id: "enclosed.a2", lesson: "t.longer",
          title: { en: "Half in", fa: "نیمه‌راه" },
          focus: { en: "Stay until the doors open by themselves.", fa: "بمان تا درها خودشان باز شوند." },
          recap: { en: "You let the doors open by themselves. Shirin got as far as half in.", fa: "گذاشتی درها خودشان باز شوند. شیرین تا نیمه رفت تو." },
          next: { en: "Next: a storage closet. Shelves at your shoulders.", fa: "بعدی: انباریِ کوچک. قفسه‌ها کنارِ شانه‌هایت." },
          panels: [
            P("shirin", "You let the doors open by themselves. I'd have had my finger on the button.", "گذاشتی درها خودشان باز شوند. من بودم انگشتم روی دکمه بود."),
            P("mira", "That's where it changes. You have to be in there long enough for the thing you're dreading to not happen. Some people do it in one long afternoon with a therapist.", "تغییر همان‌جاست. باید آن‌قدر بمانی که چیزی که ازش می‌ترسی اتفاق نیفتد. بعضی‌ها این کار را در یک بعدازظهرِ طولانی با یک درمانگر انجام می‌دهند."),
            P("narrator", "On Thursday Shirin puts her father in the lift. She leans in and presses G. And then she goes on standing there, half in, while the doors try to close on her bag.", "پنجشنبه شیرین پدرش را توی آسانسور می‌گذارد. خم می‌شود و همکف را می‌زند. و بعد همان‌جا می‌ماند، نصفش تو، و درها هی می‌خواهند روی کیفش بسته شوند."),
          ] },
        { id: "enclosed.a3", lesson: "t.control",
          title: { en: "Losing the light", fa: "هوا دارد تاریک می‌شود" },
          focus: { en: "Close the door all the way. It's yours to open, any time.", fa: "در را کامل ببند. هر وقت بخواهی خودت بازش می‌کنی." },
          recap: { en: "Shirin keeps one foot in the door. Her father has opinions.", fa: "شیرین یک پایش را لای در نگه می‌دارد. پدرش هم نظر دارد." },
          next: { en: "The last trial: lying still in an MRI scanner.", fa: "آزمونِ آخر: بی‌حرکت دراز کشیدن در دستگاهِ ام‌آرآی." },
          panels: [
            P("shirin", "I kept a foot in the door. Professionally, I'd call that “maintaining an option”.", "یک پایم را لای در نگه داشتم. به زبانِ اداری می‌شود «حفظِ گزینه‌ها»."),
            P("mira", "You have the option either way. It opens whenever you want it to. But while you're guarding the door, the door is all you can think about.", "گزینه را در هر حال داری. هر وقت بخواهی باز می‌شود. ولی تا وقتی نگهبانِ دری، فقط به در فکر می‌کنی."),
            P("shirin", "Dad said that. Well. He said, “Shirin, get in or let me go, I'm losing the light.”", "بابا هم همین را گفت. یعنی گفت: «شیرین، یا بیا تو یا ولم کن، هوا دارد تاریک می‌شود.»"),
          ] },
        { id: "enclosed.close", lesson: "t.help", closes: true,
          title: { en: "Her worst time ever", fa: "بدترین رکوردش" },
          focus: { en: "Lie still. Let the noise be noise.", fa: "بی‌حرکت دراز بکش. بگذار سروصدا فقط سروصدا باشد." },
          recap: { en: "The passage lantern is lit. There were two people in the lift.", fa: "فانوسِ گذرگاه روشن است. توی آسانسور دو نفر بودند." },
          next: { en: "Another lantern waits further down the valley.", fa: "فانوسِ دیگری پایین‌ترِ دره منتظر است." },
          panels: [
            P("narrator", "The passage lantern lights the tunnel from end to end. On the ground floor the lift doors open. There are two people in it.", "فانوسِ گذرگاه تونل را سرتاسر روشن می‌کند. در طبقهٔ همکف درهای آسانسور باز می‌شود. دو نفر تویش‌اند."),
            P("shirin", "He'd brought the stopwatch. He said it was my worst time ever, and he wouldn't stop smiling.", "کرنومتر را آورده بود. گفت بدترین رکوردت بود، و لبخندش بند نمی‌آمد."),
            P("shirin", "I've a scan on Tuesday. I told them I get nervous. They said someone would talk to me the whole way through.", "سه‌شنبه اسکن دارم. به‌شان گفتم مضطرب می‌شوم. گفتند یکی تمامِ مدت با من حرف می‌زند."),
            P("mira", "Asking isn't cheating. And if a fear is keeping someone from a scan, or a job, or their father, there are people trained for exactly this, and it often takes only a few visits. Tell him I'm saving him a place by the fire.",
              "کمک خواستن تقلب نیست. و اگر ترسی کسی را از اسکن، یا کار، یا پدرش دور نگه می‌دارد، آدم‌هایی هستند که دقیقاً برای همین آموزش دیده‌اند، و خیلی وقت‌ها چند جلسه کافی است. به‌ش بگو کنارِ آتش برایش جا نگه می‌دارم."),
          ] },
      ],
    },

    {
      id: "needles", realm: "needles", resident: "davud", n: 7,
      title: { en: "Davud's forehead", fa: "پیشانیِ داوود" },
      beats: [
        { id: "needles.open", lesson: "c.faint",
          title: { en: "The clinic floor", fa: "کفِ درمانگاه" },
          recap: { en: "You met Davud, who would like to be vertical when his child is born.", fa: "با داوود آشنا شدی که می‌خواهد وقتی بچه‌اش به دنیا می‌آید سرپا باشد." },
          next: { en: "Trial 1: one syringe on a tray, sealed, across the room.", fa: "آزمون ۱: یک سرنگ روی سینی، بسته، آن سرِ اتاق." },
          panels: [
            P("narrator", "Davud the blacksmith made every lantern in this valley. He has burns up both arms and has never mentioned one of them. There's a scar on his forehead he mentions even less.",
              "همهٔ فانوس‌های این دره را داوودِ آهنگر ساخته. هر دو دستش جای سوختگی دارد و هیچ‌وقت حرفش را نزده. روی پیشانی‌اش هم جای زخمی هست که حتی کمتر حرفش را می‌زند."),
            P("davud", "That was the clinic floor. They were taking blood. Not mine! My wife's! I saw the needle, and the next thing I know I'm on the tiles, and Golnar's holding my hand. With the thing still in her arm.",
              "آن کارِ کفِ درمانگاه است. داشتند خون می‌گرفتند. نه از من! از زنم! سوزن را دیدم، و بعد چشم باز کردم دیدم روی کاشی‌هایم، و گلنار دستم را گرفته. سوزن هم هنوز توی دستش."),
            P("davud", "The baby's due in spring. I would like to be vertical.", "بچه بهار به دنیا می‌آید. دلم می‌خواهد آن موقع سرپا باشم."),
            P("mira", "This is the one fear that really can make you faint. The heart races, like any alarm, and then the blood pressure drops and out go the lights. It runs in families, and it has nothing to do with being brave. There's a trick for it. We'll get to that.",
              "این تنها ترسی است که واقعاً می‌تواند آدم را غش بدهد. قلب تند می‌زند، مثلِ هر زنگِ خطری، و بعد فشارِ خون می‌افتد و چراغ‌ها خاموش. توی خانواده‌ها می‌چرخد، و هیچ ربطی به شجاعت ندارد. یک ترفند دارد. به آن هم می‌رسیم."),
          ] },
        { id: "needles.a0", lesson: "c.anticipate",
          title: { en: "Two seconds", fa: "دو ثانیه" },
          focus: { en: "Notice how much of this is the waiting. Then look at the thing itself.", fa: "ببین چقدرِ این فقط انتظار است. بعد خودِ آن را نگاه کن." },
          recap: { en: "It was wrapped, and across the room, and Davud was sweating anyway.", fa: "بسته‌بندی بود، آن سرِ اتاق هم بود، و داوود باز عرق می‌ریخت." },
          next: { en: "Next: the same syringe, still wrapped. In your own hand.", fa: "بعدی: همان سرنگ، هنوز بسته. توی دستِ خودت." },
          panels: [
            P("davud", "It was wrapped! In a packet! Across the room! And I was sweating like I do at the forge.", "بسته‌بندی بود! توی پاکت! آن سرِ اتاق! و من مثلِ پای کوره عرق می‌ریختم."),
            P("mira", "How long does a jab take?", "یک آمپول چقدر طول می‌کشد؟"),
            P("davud", "Two seconds.", "دو ثانیه."),
            P("mira", "And how long have you been having this one?", "و این یکی را چند وقت است داری می‌زنی؟"),
            P("davud", "… Since I was nine.", "… از نُه‌سالگی."),
          ] },
        { id: "needles.a1", lesson: "t.handle",
          title: { en: "Nice work, actually", fa: "انصافاً کارِ تمیزی است" },
          focus: { en: "Turn it over. Read the wrapper. Let it be an object.", fa: "بچرخانش. روی بسته‌اش را بخوان. بگذار فقط یک شیء باشد." },
          recap: { en: "You held it, and then Davud did, for about as long as you'd hold a wasp.", fa: "تو نگهش داشتی، بعد هم داوود، به اندازه‌ای که آدم یک زنبور را نگه می‌دارد." },
          next: { en: "Next: the chair. The nurse fills it from the vial while you watch.", fa: "بعدی: صندلی. پرستار جلوی چشمت از شیشه پرش می‌کند." },
          panels: [
            P("davud", "You just picked it up. Let me see. … It's a tube with a point on it. I make tubes with points on. That's lovely work, look how fine that is.",
              "همین‌طوری برش داشتی. بده ببینم. … یک لوله است که سرش تیز است. من لولهٔ سرتیز می‌سازم. کارِ تمیزی است، ببین چه ظریف است."),
            P("mira", "That's what hands are good for. A thing you've held and turned over is a thing. A thing you've only imagined can be any size it likes.", "دست به همین درد می‌خورد. چیزی که توی دست گرفته‌ای و چرخانده‌ای، یک چیز است. چیزی که فقط تصورش کرده‌ای هر اندازه‌ای دلش بخواهد می‌شود."),
            P("davud", "I'm not holding it, though.", "من که نگرفتمش."),
            P("narrator", "Nobody says anything. He holds it. For about as long as you'd hold a wasp.", "کسی چیزی نمی‌گوید. می‌گیردش. به اندازه‌ای که آدم یک زنبور را نگه می‌دارد."),
          ] },
        { id: "needles.a2", lesson: "t.pace",
          title: { en: "You can have that?", fa: "مگر می‌شود؟" },
          focus: { en: "Say when. Ask for a minute if you want one. It stops when you say.", fa: "خودت بگو کِی. اگر خواستی یک دقیقه وقت بخواه. هر وقت بگویی می‌ایستد." },
          recap: { en: "The nurse waited until you said go. Davud didn't know that was allowed.", fa: "پرستار صبر کرد تا تو بگویی. داوود نمی‌دانست این مجاز است." },
          next: { en: "Next: sleeve up. The strap, and the cold swab. No needle yet.", fa: "بعدی: آستین بالا. کِش، و پنبهٔ الکلیِ سرد. هنوز سوزنی در کار نیست." },
          panels: [
            P("davud", "The nurse waited until you said go. You can have that? I thought they just came at you.", "پرستار صبر کرد تا تو بگویی. مگر می‌شود؟ من فکر می‌کردم همین‌طور می‌آیند سراغت."),
            P("mira", "You can ask for nearly anything. Say it first thing: I'm frightened of this. Lie me down, tell me before each step, wait until I say. A fear shrinks when you know what's coming and you've got a hand on the pace.",
              "تقریباً هر چیزی را می‌شود خواست. همان اول بگو: من از این می‌ترسم. بگذارید دراز بکشم، قبل از هر کاری خبرم کنید، صبر کنید تا بگویم. وقتی می‌دانی چه در راه است و سرعتش دستِ خودت است، ترس آب می‌رود."),
            P("davud", "I'd have to say it. Out loud. To a nurse.", "باید بگویم. بلند. به یک پرستار."),
            P("mira", "You've told me, and I'm far worse.", "به من که گفتی، و من خیلی بدترم."),
          ] },
        { id: "needles.a3", lesson: "t.tension",
          title: { en: "Fists", fa: "مشت" },
          focus: { en: "Tense arms, legs and middle until your face feels warm. Then let go, and again.", fa: "دست‌ها، پاها و شکمت را سفت کن تا صورتت گرم شود. بعد رها کن، و دوباره." },
          recap: { en: "Mira showed you both the trick: don't relax. Clench.", fa: "میرا ترفند را به هر دویتان یاد داد: شل نکن. سفت کن." },
          next: { en: "The last trial: the injection. Nothing happens until you say so.", fa: "آزمونِ آخر: خودِ آمپول. تا تو نگویی هیچ اتفاقی نمی‌افتد." },
          panels: [
            P("mira", "Here's the trick. If the edges start going grey, don't relax. Do the opposite. Clench your arms, your legs, your middle, till your face goes warm. Ten seconds or so, ease off, and again. It pushes the blood pressure back up.",
              "ترفندش این است. اگر دیدی دورِ چشمت دارد خاکستری می‌شود، شل نکن. برعکس. دست‌ها، پاها، شکمت را سفت کن تا صورتت گرم شود. ده ثانیه یا همین حدود، رها کن، و دوباره. فشارِ خون را برمی‌گرداند بالا."),
            P("davud", "You want me to make fists. At the clinic. That's the trick.", "می‌خواهی مشت کنم. توی درمانگاه. ترفندش این است."),
            P("mira", "That's the trick.", "ترفندش این است."),
            P("davud", "All my life they've been telling me to relax.", "یک عمر است همه به من می‌گویند شل کن."),
          ] },
        { id: "needles.close", lesson: "t.plan", closes: true,
          title: { en: "Before I could think", fa: "قبل از این‌که فکر کنم" },
          focus: { en: "Look, tense, say when. Two seconds, and you're there for all of it.", fa: "نگاه کن، سفت کن، بگو کِی. دو ثانیه است، و تو تمامش را هستی." },
          recap: { en: "The clinic's lantern is lit. Davud had his blood taken, and booked the next one.", fa: "فانوسِ درمانگاه روشن است. داوود خون داد، و نوبتِ بعدی را هم گرفت." },
          next: { en: "Another lantern waits further down the valley.", fa: "فانوسِ دیگری پایین‌ترِ دره منتظر است." },
          panels: [
            P("narrator", "The clinic lantern catches. Davud comes out with cotton pressed to his arm, walking the way you'd walk with a full bucket.", "فانوسِ درمانگاه شعله می‌گیرد. داوود با پنبه‌ای که روی دستش فشار می‌دهد بیرون می‌آید، طوری راه می‌رود انگار سطلِ پُری دستش است."),
            P("davud", "Blood test. Mine, this time! I clenched everything I've got. I may have bent the chair. Then I booked the next one, right there at the desk, before I could think.",
              "آزمایشِ خون. این بار از خودم! هرچه داشتم سفت کردم. فکر کنم صندلی‌شان را کج کردم. بعد همان‌جا پای میز نوبتِ بعدی را هم گرفتم، قبل از این‌که فکر کنم."),
            P("mira", "That's the time to book it. While you're still pleased with yourself.", "وقتش همان موقع است. تا وقتی هنوز از خودت راضی هستی."),
            P("davud", "One thing, Mira. I've been mending the lanterns for you. My order book says nine. You only ever bring me eight.", "یک چیزی، میرا. من دارم فانوس‌ها را برایت تعمیر می‌کنم. توی دفترِ من نوشته نُه‌تا. تو همیشه هشت‌تا می‌آوری.",
              (S) => !S.read("water.open") && !S.read("hut.5")),
            P("narrator", "Mira says the kettle's boiling. It isn't.", "میرا می‌گوید کتری دارد می‌جوشد. نمی‌جوشد.", (S) => !S.read("water.open") && !S.read("hut.5")),
          ] },
      ],
    },

    {
      id: "flying", realm: "flying", resident: "mahin", n: 8,
      title: { en: "Mahin's parcels", fa: "بسته‌های مهین" },
      beats: [
        { id: "flying.open", lesson: "c.vivid",
          title: { en: "One size bigger", fa: "یک سایز بزرگ‌تر" },
          recap: { en: "You met Mahin, who knits for a grandson she's never met.", fa: "با مهین آشنا شدی که برای نوه‌ای می‌بافد که هیچ‌وقت ندیده." },
          next: { en: "Trial 1: the gate window. Watch them leave.", fa: "آزمون ۱: پنجرهٔ سالنِ پرواز. رفتنشان را تماشا کن." },
          panels: [
            P("narrator", "Mahin runs the post office. On the first of every month, for six years, she has sent a parcel to Toronto. Inside each one is a jumper, one size bigger than the last.",
              "مهین رئیسِ پستخانه است. شش سال است که اولِ هر ماه یک بسته به تورنتو می‌فرستد. توی هر کدام یک بلوزِ بافتنی است، یک سایز بزرگ‌تر از قبلی."),
            P("mahin", "For my grandson. Kian. I have never met him. On Fridays he is on the telephone, the size of a stamp. People say to me, “Mahin-khanom, it's only a flight.” Only!",
              "برای نوه‌ام، کیان. هیچ‌وقت ندیده‌امش. جمعه‌ها توی گوشی است، اندازهٔ یک تمبر. به من می‌گویند: «مهین‌خانم، فقط یک پرواز است.» فقط!"),
            P("mahin", "I saw one on the news, once. That was nineteen years ago. I can still tell you the colour of the tail.", "یک بار یکی‌شان را توی اخبار دیدم. نوزده سال پیش. هنوز می‌توانم بگویم دُمش چه رنگی بود."),
            P("mira", "The news shows you the one that fell. Nobody films the hundred thousand that landed today. So when you ask yourself how likely it is, your mind hands you the picture it remembers best.",
              "اخبار آن یکی را نشان می‌دهد که افتاد. هیچ‌کس از صد هزارتایی که امروز نشستند فیلم نمی‌گیرد. پس وقتی از خودت می‌پرسی چقدر احتمال دارد، ذهنت همان عکسی را می‌دهد که بهتر یادش مانده."),
          ] },
        { id: "flying.a0", lesson: "c.control",
          title: { en: "Who's driving?", fa: "کی پشتِ فرمان است؟" },
          focus: { en: "Notice the wish to do something. There's nothing to do. Watch it fly.", fa: "ببین چقدر دلت می‌خواهد کاری بکنی. کاری نیست. پروازش را تماشا کن." },
          recap: { en: "They went up one after another, and Mahin wanted to meet the driver.", fa: "یکی بعد از دیگری بلند شدند، و مهین می‌خواست راننده را ببیند." },
          next: { en: "Next: through the aircraft door, and down the aisle to row 14.", fa: "بعدی: از درِ هواپیما تو، و از راهرو تا ردیفِ ۱۴." },
          panels: [
            P("mahin", "They went up one after another, like buses. And everyone inside simply sat there! Who is driving? Has anybody met him?", "یکی بعد از دیگری رفتند بالا، مثلِ اتوبوس. و همه آن تو همین‌طور نشسته بودند! کی پشتِ فرمان است؟ کسی دیده‌اش؟"),
            P("mira", "Mahin, you come down the hill road on a bicycle with no brakes and a sack of letters.", "مهین، تو با دوچرخهٔ بی‌ترمز و یک کیسه نامه از سرازیریِ جاده پایین می‌آیی."),
            P("mahin", "That is different. That is me.", "آن فرق می‌کند. آن منم."),
            P("mira", "It's a good deal more dangerous, and it frightens you less, because your hands are on it. The hard part of a plane is having nothing to do.", "خیلی هم خطرناک‌تر است، ولی کمتر می‌ترساندت، چون دستِ خودت است. سختیِ هواپیما این است که هیچ کاری نداری بکنی."),
          ] },
        { id: "flying.a1", lesson: "t.values",
          title: { en: "It's blue", fa: "آبی است" },
          focus: { en: "Think of who, or what, is at the other end. Then take the next step down the aisle.", fa: "به کسی یا چیزی فکر کن که آن سرِ راه است. بعد قدمِ بعدی را توی راهرو بردار." },
          recap: { en: "You walked to row 14. Mahin says she can count to fourteen.", fa: "تا ردیفِ ۱۴ رفتی. مهین می‌گوید بلد است تا چهارده بشمارد." },
          next: { en: "Next: belt on, doors closed. The engines start.", fa: "بعدی: کمربند بسته، درها بسته. موتورها روشن می‌شوند." },
          panels: [
            P("mahin", "That corridor! Seat after seat after seat, and a door that shuts. I'd have turned round at row three.", "آن راهرو! صندلی پشتِ صندلی، و دری که بسته می‌شود. من بودم از ردیفِ سه برمی‌گشتم."),
            P("mira", "What would have got you to row four?", "چه چیزی تو را به ردیفِ چهار می‌رساند؟"),
            P("narrator", "Mahin doesn't answer. She takes a jumper out of its parcel, holds it up against herself, and folds it again. It's for a boy of six. It's blue.", "مهین جواب نمی‌دهد. بلوزی را از بسته‌اش درمی‌آورد، جلوی خودش می‌گیرد، و دوباره تا می‌کند. برای یک پسرِ شش‌ساله است. آبی است."),
            P("mahin", "Row fourteen, was it? I can count to fourteen.", "ردیفِ چهارده بود؟ من تا چهارده بلدم بشمارم."),
          ] },
        { id: "flying.a2", lesson: "t.meaning",
          title: { en: "Which drawer it is", fa: "صدای کدام کشوست" },
          focus: { en: "Give every noise its name. A named noise has nowhere to grow.", fa: "برای هر صدا اسمی بگذار. صدایی که اسم دارد جایی برای بزرگ شدن ندارد." },
          recap: { en: "You wrote down what every noise is. Mahin laminated it.", fa: "نوشتی هر صدا مالِ چیست. مهین دادش پرس کردند." },
          next: { en: "Next: full power. The ground drops away.", fa: "بعدی: تمامِ قدرت. زمین از زیرت دور می‌شود." },
          panels: [
            P("mahin", "And the noises! A clonk. A whine. A bell! Nobody tells you anything. In my post office, if something clonks, I know which drawer it is.", "و آن صداها! یک تَق. یک زوزه. یک زنگ! هیچ‌کس هم به آدم چیزی نمی‌گوید. توی پستخانهٔ من اگر چیزی تَق کند، می‌دانم صدای کدام کشوست."),
            P("mira", "So learn the drawers. The whine is the wing changing shape. The bell is somebody asking you to sit down. The big clonk, later on, is the wheels going in.", "پس کشوها را یاد بگیر. آن زوزه، بال است که شکلش عوض می‌شود. آن زنگ، یکی است که می‌خواهد بنشینی. آن تَقِ بزرگ که بعداً می‌آید، چرخ‌هاست که جمع می‌شود."),
            P("mahin", "Write them down for me.", "برایم بنویسشان."),
            P("narrator", "You do. She has it laminated by lunchtime.", "می‌نویسی. تا ظهر داده پرسش کرده‌اند."),
          ] },
        { id: "flying.a3", lesson: "t.magic",
          title: { en: "Someone had to", fa: "بالاخره یکی باید" },
          focus: { en: "Open your hands. See if it still flies.", fa: "دست‌هایت را باز کن. ببین هنوز پرواز می‌کند یا نه." },
          recap: { en: "Mahin held the plane up from behind her counter. She has a cramp.", fa: "مهین از پشتِ پیشخوانش هواپیما را نگه داشته بود. دستش گرفته." },
          next: { en: "The last trial: night, cloud, and rough air.", fa: "آزمونِ آخر: شب، ابر، و هوای ناآرام." },
          panels: [
            P("mahin", "I was gripping my own counter. The whole way up. I have a cramp.", "من پیشخوانِ خودم را چسبیده بودم. تمامِ راه تا آن بالا. دستم گرفته."),
            P("mira", "Were you holding the plane up?", "داشتی هواپیما را نگه می‌داشتی؟"),
            P("mahin", "Someone had to.", "بالاخره یکی باید نگهش می‌داشت."),
            P("mira", "It flies the same with your hands open. That's the experiment. Let go for one breath, and see who drops it.", "با دستِ باز هم همان‌طور پرواز می‌کند. آزمایشش همین است. به اندازهٔ یک نفس ولش کن، ببین از دستِ کی می‌افتد."),
          ] },
        { id: "flying.close", lesson: "t.again", closes: true,
          title: { en: "Too small", fa: "تنگ بود" },
          focus: { en: "Watch the water in your cup. Believe the cup.", fa: "آبِ توی لیوانت را نگاه کن. حرفِ لیوان را باور کن." },
          recap: { en: "The airfield's lantern is lit. Mahin met Kian. The jumper was too small.", fa: "فانوسِ فرودگاه روشن است. مهین کیان را دید. بلوز تنگ بود." },
          next: { en: "Another lantern waits further down the valley.", fa: "فانوسِ دیگری پایین‌ترِ دره منتظر است." },
          panels: [
            P("narrator", "The lantern on the airfield road catches. The post office shutter is down. There's a card in the window, laminated: BACK ON THE FOURTH.", "فانوسِ جادهٔ فرودگاه شعله می‌گیرد. کرکرهٔ پستخانه پایین است. پشتِ شیشه کاغذی هست، پرس‌شده: چهارمِ ماه برمی‌گردم."),
            P("mahin", "It bumped for an hour over the sea. I watched the water in my cup, as instructed. The water was perfectly calm. I was not. And then there was a boy at the gate, in a jumper that was too small.",
              "یک ساعت روی دریا تکان خورد. طبقِ دستور آبِ توی لیوانم را نگاه کردم. آب کاملاً آرام بود. من نبودم. و بعد پسری دمِ خروجی ایستاده بود، با بلوزی که برایش تنگ بود."),
            P("mahin", "Too small! Six years I have been guessing.", "تنگ! شش سال است که حدسی می‌بافم."),
            P("mira", "And you're flying again?", "باز هم پرواز می‌کنی؟"),
            P("mahin", "In June. I booked it before I could go off the idea. But he's coming here first, for the Long Night. I told him there would be lanterns.", "خرداد. قبل از این‌که پشیمان شوم رزرو کردم. ولی اول او می‌آید این‌جا، برای شبِ یلدا. به‌ش گفتم فانوس داریم."),
          ] },
      ],
    },

    {
      id: "water", realm: "water", resident: "mira", n: 9,
      title: { en: "The ninth lantern", fa: "فانوسِ نهم" },
      gate: { en: "This one's mine. I'd be glad of the company.", fa: "این یکی مالِ خودم است. خوشحال می‌شوم تنها نباشم." },
      beats: [
        { id: "water.open", lesson: "c.silence",
          title: { en: "As far as the last pine", fa: "تا آخرین کاج" },
          recap: { en: "Mira stopped at the last pine, and told you what happened to her when she was nine.", fa: "میرا کنارِ آخرین کاج ایستاد و گفت در نُه‌سالگی چه بر سرش آمد." },
          next: { en: "Trial 1: the edge of the lake. The water runs over your feet.", fa: "آزمون ۱: لبهٔ دریاچه. آب از روی پاهایت رد می‌شود." },
          panels: [
            P("narrator", "The path to the lake is the only one Mira doesn't walk you down. She stops at the last pine, and finds something to do with her bootlace.",
              "راهِ دریاچه تنها راهی است که میرا تا آخرش با تو نمی‌آید. کنارِ آخرین کاج می‌ایستد و سرش را با بندِ کفشش گرم می‌کند."),
            P("mira", "This one's mine. I was nine. It was the Long Night, everyone was singing. I ran out along the jetty to be the first to the lantern, and I went off the end. I remember black water, and not knowing which way was up.",
              "این یکی مالِ من است. نُه سالم بود. شبِ یلدا بود، همه داشتند می‌خواندند. روی اسکله دویدم که اولین نفر به فانوس برسم، و از سرش افتادم. آبِ سیاه یادم است، و این‌که نمی‌دانستم بالا کدام طرف است."),
            P("mira", "My father had me out in half a minute. I've kept these lanterns for thirty years. I've told every person in this valley to walk towards the thing that scares them. And I never told one of them about this.",
              "پدرم نیم دقیقه‌ای بیرونم کشید. سی سال است فانوس‌بانم. به تک‌تکِ آدم‌های این دره گفته‌ام به طرفِ چیزی بروید که می‌ترساندتان. و به هیچ‌کدامشان این را نگفته‌ام."),
            P("mira", "That's how a fear stays comfortable. You keep it where nobody can see. Well. Now you've seen it.", "ترس همین‌طوری جایش را گرم نگه می‌دارد. می‌گذاری‌اش جایی که کسی نبیند. خب. حالا تو دیدی‌اش."),
          ] },
        { id: "water.a0", lesson: "c.tomorrow",
          title: { en: "A lovely word", fa: "کلمهٔ قشنگی است" },
          focus: { en: "Stay with the cold on your feet. This much, today.", fa: "با سرمای روی پاهایت بمان. همین‌قدر، امروز." },
          recap: { en: "Mira explained about “tomorrow”, heard herself say it, and put a boot in the lake.", fa: "میرا از «فردا» گفت، شنید که خودش هم گفتش، و یک چکمه‌اش را توی دریاچه گذاشت." },
          next: { en: "Next: the jetty. All the way to the last plank.", fa: "بعدی: اسکله. تا آخرین تخته." },
          panels: [
            P("narrator", "Mira watched from the last pine. While you stood in the water she came down as far as the first stones. She'd like it noted that they're wet.", "میرا از کنارِ آخرین کاج تماشا کرد. وقتی توی آب ایستاده بودی تا اولین سنگ‌ها پایین آمد. دوست دارد ثبت شود که خیس‌اند."),
            P("mira", "Do you know what I write in the book for this one? “Not lit. Tomorrow.” It's a lovely word. You get all the relief of not going, and you still get to be somebody who's going.",
              "می‌دانی توی دفتر جلوی این یکی چه می‌نویسم؟ «خاموش. فردا.» کلمهٔ قشنگی است. هم خیالت راحت می‌شود که نرفته‌ای، هم هنوز آدمی هستی که دارد می‌رود."),
            P("mira", "Anyway. I'll come out on the jetty with you tomorrow.", "بگذریم. فردا با تو روی اسکله می‌آیم."),
            P("narrator", "She hears herself say it. She walks down to the edge, and puts one boot in the lake.", "صدای خودش را می‌شنود. تا لبهٔ آب می‌رود، و یک چکمه‌اش را توی دریاچه می‌گذارد."),
          ] },
        { id: "water.a1", lesson: "t.sort",
          title: { en: "Two piles", fa: "دو کپه" },
          focus: { en: "Look straight down. Ask which part of the fear is sense, and which part is just loud.", fa: "صاف پایین را نگاه کن. بپرس کدام تکهٔ ترس عقل است، و کدام فقط سروصدا." },
          recap: { en: "Mira sorted her fear into two piles, and kept one.", fa: "میرا ترسش را دو کپه کرد، و یکی را نگه داشت." },
          next: { en: "Next: wade in, to the waist.", fa: "بعدی: برو توی آب، تا کمر." },
          panels: [
            P("mira", "Some of this fear is right, you know. People do drown. Deep water, alone, in the dark, when you can't swim: I'd shout at anyone who tried it.", "می‌دانی، بخشی از این ترس درست است. آدم‌ها غرق می‌شوند. آبِ عمیق، تنها، توی تاریکی، بدونِ شنا بلد بودن: سرِ هر کسی که این کار را بکند داد می‌زنم."),
            P("mira", "So I've been sorting it, like washing. “Go with someone. Wear the float. Have some proper lessons.” That's sense, I'm keeping that pile. “Never look at the lake. Take the long path, so you can't hear it.” That pile never kept anyone safe.",
              "پس دارم جدایش می‌کنم، مثلِ رخت. «با کسی برو. جلیقه بپوش. درست‌وحسابی شنا یاد بگیر.» این عقل است، این کپه را نگه می‌دارم. «هیچ‌وقت به دریاچه نگاه نکن. از راهِ دور برو که صدایش را نشنوی.» این کپه هیچ‌وقت جانِ کسی را نجات نداده."),
            P("narrator", "She comes out along the jetty as far as the third post. The boards complain. She tells them to be quiet.", "روی اسکله تا تیرکِ سوم می‌آید. تخته‌ها غُر می‌زنند. به‌شان می‌گوید ساکت."),
          ] },
        { id: "water.a2", lesson: "t.reflex",
          title: { en: "Ninety seconds", fa: "نود ثانیه" },
          focus: { en: "The gasp is the cold. Stand still and give it a minute.", fa: "آن نفسِ بریده کارِ سرماست. بی‌حرکت بایست و یک دقیقه به‌ش وقت بده." },
          recap: { en: "Mira went in to the knees, and counted.", fa: "میرا تا زانو رفت توی آب، و شمرد." },
          next: { en: "Next: out of your depth, with the ladder beside you.", fa: "بعدی: جایی که پایت به زمین نمی‌رسد، نردبان هم کنارت است." },
          panels: [
            P("mira", "I went in to the knees. It knocked the breath out of me, and I thought: there it is. That's the drowning starting.", "تا زانو رفتم تو. نفسم را برید، و با خودم گفتم: بفرما. غرق شدن دارد شروع می‌شود."),
            P("mira", "Then I counted, because you had. And somewhere past sixty, it was only cold. It's the skin that gasps. It happens to swimmers, too. I've been frightened for fifty years by ninety seconds.",
              "بعد شمردم، چون تو شمرده بودی. و یک جایی بعد از شصت، دیگر فقط سرد بود. پوست است که نفسش می‌بُرد. برای شناگرها هم پیش می‌آید. پنجاه سال از نود ثانیه ترسیده‌ام."),
            P("narrator", "She stays in for another ninety, to be sure. Then she says a word you didn't think she knew, and comes out.", "برای اطمینان نود ثانیهٔ دیگر هم می‌ماند. بعد کلمه‌ای می‌گوید که فکر نمی‌کردی بلد باشد، و می‌آید بیرون."),
          ] },
        { id: "water.a3", lesson: "t.together",
          title: { en: "Two floats and a hat", fa: "دو تا جلیقه و یک کلاه" },
          focus: { en: "The ladder's in reach. Let go of it anyway, and lie back.", fa: "نردبان دمِ دستت است. با این حال ولش کن، و به پشت بخواب." },
          recap: { en: "Mira let go of the ladder. For about a breath and a half.", fa: "میرا نردبان را ول کرد. به اندازهٔ یک نفس و نیم." },
          next: { en: "The last trial: the middle of the lake, at night. Mira is bringing the boat.", fa: "آزمونِ آخر: وسطِ دریاچه، شب. میرا قایق را می‌آورد." },
          panels: [
            P("narrator", "Mira is in the lake. She's holding the ladder with both hands, and wearing two floats and a hat.", "میرا توی دریاچه است. نردبان را دودستی گرفته، دو تا جلیقهٔ نجات پوشیده، و یک کلاه."),
            P("mira", "Don't rescue me. It's what everyone's always wanted to do. If you hold me up, all I learn is that you're strong. Stay where I can see you, and let me do it.",
              "نجاتم نده. همه همیشه همین را خواسته‌اند. اگر تو نگهم داری، فقط یاد می‌گیرم که تو قوی هستی. جایی بمان که ببینمت، و بگذار خودم انجامش بدهم."),
            P("narrator", "She lets go with one hand. Then, for about a breath and a half, the other.", "یک دستش را ول می‌کند. بعد، به اندازهٔ یک نفس و نیم، آن یکی را هم."),
            P("mira", "… Did you see that? Did anybody see that?", "… دیدی؟ کسی دید؟"),
          ] },
        { id: "water.close", lesson: "t.compassion", closes: true,
          title: { en: "The lake: lit", fa: "دریاچه: روشن" },
          focus: { en: "Look down into the dark. You're allowed to be frightened, and you're allowed to float.", fa: "توی تاریکی پایین را نگاه کن. حق داری بترسی، و حق داری شناور بمانی." },
          recap: { en: "Mira lit the ninth lantern with her own hand.", fa: "میرا فانوسِ نهم را با دستِ خودش روشن کرد." },
          next: { en: "When all nine burn, listen for the bell.", fa: "وقتی هر نُه‌تا روشن شد، گوشت به ناقوس باشد." },
          panels: [
            P("narrator", "Mira rows you back in the dark with the ninth lantern in her lap. At the end of the jetty she ties up, climbs the ladder by herself, and stands on the last plank.",
              "میرا توی تاریکی پارو می‌زند و برت می‌گرداند، فانوسِ نهم روی دامنش. سرِ اسکله قایق را می‌بندد، خودش از نردبان بالا می‌رود، و روی آخرین تخته می‌ایستد."),
            P("mira", "I used to lie awake telling that girl off. Running, on wet boards! If she came to my door tonight I'd put a blanket round her. I'd say, you were nine, and it was dark, and you only wanted to be first.",
              "شب‌ها بیدار می‌ماندم و آن دختر را دعوا می‌کردم. روی تخته‌های خیس دویدن! اگر امشب بیاید دمِ درِ کلبه، پتو می‌اندازم روی دوشش. می‌گویم نُه سالت بود، تاریک بود، فقط می‌خواستی اولین نفر باشی."),
            P("narrator", "She lights it herself. The flame leans over, and stands up. It's the first light on this water in eleven years, and it goes a long way down.",
              "خودش روشنش می‌کند. شعله خم می‌شود، و دوباره صاف می‌ایستد. بعد از یازده سال اولین نوری است که روی این آب می‌افتد، و تا خیلی پایین می‌رود."),
            P("mira", "There. … Get the book, would you? I want to write this one down.", "تمام شد. … دفتر را می‌آوری؟ می‌خواهم این یکی را بنویسم."),
          ] },
      ],
    },

    // ---- The tenth lantern: the traveler's own thread. These pages are found
    // by walking about in the valley by day (src/app/valley.js, STEPS), not by
    // finishing trials, and need nothing from them.
    {
      id: "road", kind: "road",
      title: { en: "The tenth lantern", fa: "فانوسِ دهم" },
      beats: [
        { id: "road.1", scene: "road",
          title: { en: "Behind the good plates", fa: "پشتِ بشقاب‌های مهمانی" },
          recap: { en: "You brought a lantern with a moth on it, and a map with ten dots.", fa: "فانوسی آوردی که شب‌پره‌ای رویش بود، و نقشه‌ای با ده نقطه." },
          panels: [
            P("narrator", "You found the lantern at the back of your grandmother's cupboard, behind the good plates. It had never been lit. Pressed into the tin underneath, no bigger than a thumbnail, was a moth.",
              "فانوس را تهِ کابینتِ مادربزرگت پیدا کردی، پشتِ بشقاب‌های مهمانی. هیچ‌وقت روشن نشده بود. زیرش، روی حلبی، به اندازهٔ یک ناخن، نقشِ شب‌پره‌ای زده بودند."),
            P("narrator", "Folded inside it was a map of a valley nobody in your family had ever mentioned. Ten dots along the paths. Nine of them had names.",
              "داخلش نقشهٔ تاشده‌ای بود از دره‌ای که هیچ‌کس در خانواده حرفش را نزده بود. ده نقطه کنارِ راه‌ها. نُه تایشان اسم داشت."),
            P("nana", "Put it back.", "بگذارش سرِ جایش."),
            P("narrator", "That was all she said, and she went to see to a pan that didn't need seeing to. You had your own reasons for coming down this road. But this is what was in your bag.",
              "همین را گفت، و رفت سراغِ قابلمه‌ای که کاری نداشت. برای آمدن از این جاده دلیل‌های خودت را داشتی. ولی توی کیفت این بود."),
          ] },
        { id: "road.2", scene: "road",
          title: { en: "A moth in the tin", fa: "شب‌پره‌ای روی حلبی" },
          recap: { en: "Your grandmother made every lantern in the valley. Yours is number ten.", fa: "همهٔ فانوس‌های دره را مادربزرگت ساخته. مالِ تو شمارهٔ ده است." },
          panels: [
            P("narrator", "In the tin is a steel punch, black with age. Davud tries it on a scrap of brass, one tap. A moth.", "توی قوطی یک سنبهٔ فولادیِ سیاه‌شده است. داوود روی تکه‌ای برنج امتحانش می‌کند، یک ضربه. شب‌پره."),
            P("davud", "That's Parvaneh's! She had the bench next to my father's. She made every lantern in this valley, all nine, and she was twenty-four. Look at that solder. I couldn't do that solder.",
              "این مالِ پروانه است! میزِ کارش کنارِ میزِ پدرم بود. همهٔ فانوس‌های این دره را او ساخت، هر نُه تا را، و بیست‌وچهار سالش بود. لحیمش را ببین. من از این لحیم‌ها بلد نیستم."),
            P("narrator", "Parvaneh. You've only ever seen it on envelopes. To you she's Nana.", "پروانه. این اسم را فقط روی پاکت‌ها دیده بودی. برای تو او فقط مامان‌جون است."),
            P("davud", "One night she walked up that road, and that was that. Forty-six years. My father kept her bench clear for one of them. … Can I see yours? There's a number under the moth. Ten. We never had a ten.",
              "یک شب از آن جاده بالا رفت، و تمام. چهل‌وشش سال. پدرم یک سالش را میزِ او را خالی نگه داشت. … می‌شود مالِ تو را ببینم؟ زیرِ شب‌پره عدد دارد. ده. ما هیچ‌وقت دهمی نداشتیم."),
          ] },
        { id: "road.3", scene: "road",
          title: { en: "Back for the jam", fa: "برای مربا برمی‌گردد" },
          recap: { en: "She planted a quince tree here and meant to come back. You wrote to her.", fa: "این‌جا درختِ بهی کاشته بود و می‌خواست برگردد. برایش نامه نوشتی." },
          panels: [
            P("narrator", "The tin between the roots holds a zinc label, scratched with a nail. “Quince. Planted by P. Will be back for the jam.” You know those P's. They're on every birthday card you've ever had.",
              "توی قوطیِ لای ریشه‌ها یک برچسبِ فلزی است که با میخ رویش نوشته‌اند: «بِه. کاشتِ پ. برای مربا برمی‌گردم.» این خط را می‌شناسی. روی تمامِ کارت‌های تولدت بوده."),
            P("aram", "It's the best tree I've got, and I didn't plant it. Every autumn I think somebody ought to be told. … Is she well? Your grandmother?", "بهترین درختم است، و من نکاشته‌امش. هر پاییز با خودم می‌گویم باید به یکی خبر داد. … حالش خوب است؟ مادربزرگت؟"),
            Q("aram", "There's paper in the shed. What would you say to her?", "توی انباری کاغذ هست. برایش چه می‌نویسی؟", "letter", [
              ["tree", "“Your quince tree is enormous.”", "«درختِ بِهت خیلی بزرگ شده.»", "That's a good letter. I'd come back for that letter.", "نامهٔ خوبی است. من بودم با همین نامه برمی‌گشتم."],
              ["why", "“Why did you tell me to put it back?”", "«چرا گفتی بگذارمش سرِ جایش؟»", "Straight to it. … Put something about the tree, too. For the manners.", "یک‌راست سرِ اصلِ مطلب. … یک چیزی هم از درخت بنویس. محضِ ادب."],
              ["here", "“I'm in the valley. I'm all right.”", "«من توی دره‌ام. حالم خوب است.»", "Yes. That's the one she'll want first.", "آره. اول از همه همین را می‌خواهد بشنود."],
            ]),
          ] },
        { id: "road.4", scene: "road",
          title: { en: "Gone away", fa: "از این‌جا رفته" },
          recap: { en: "Mira's father wrote to her every spring. Every letter came back.", fa: "پدرِ میرا هر بهار برایش نامه می‌نوشت. همهٔ نامه‌ها برگشت خورد." },
          panels: [
            P("narrator", "Her answer is written on the back of your own letter, to save paper. “That tree will want pruning. — P.” Nothing else. You read it four times.", "جوابش را پشتِ نامهٔ خودت نوشته، که کاغذ حرام نشود. «آن درخت هَرَس می‌خواهد. پ.» دیگر هیچ. چهار بار می‌خوانی‌اش."),
            P("narrator", "From the box at the top of the road comes a bundle tied with ribbon. All to Parvaneh, all in one hand, one for every spring. All stamped GONE AWAY.", "از صندوقِ بالای جاده یک بسته نامه بیرون می‌آید، با روبان بسته. همه برای پروانه، همه به یک خط، برای هر بهار یکی. روی همه مُهر خورده: از این‌جا رفته."),
            P("mahin", "That's Mira's father's writing. He'd stand at my counter in his good coat. Every spring, until he died. My mother stamped the first ones, and I stamped the rest. I've never liked that stamp.",
              "این خطِ پدرِ میراست. با کتِ مهمانی‌اش جلوی پیشخوانم می‌ایستاد. هر بهار، تا وقتی مُرد. اولی‌ها را مادرم مُهر زد و بقیه را من. هیچ‌وقت از این مُهر خوشم نیامد."),
            P("mahin", "No, we don't open them. We've got an address now. I'll send them on. … Oh, I'll put a cover note. I'm the post office, I'm allowed a cover note.", "نه، بازشان نمی‌کنیم. حالا دیگر نشانی داریم. می‌فرستمشان. … یک یادداشت هم می‌گذارم رویش. من پستخانه‌ام، یادداشت گذاشتن حقم است."),
          ] },
        { id: "road.5", scene: "road",
          title: { en: "The third bell", fa: "زنگِ سوم" },
          recap: { en: "The tune she hums at the sink is the ringers' tune.", fa: "آهنگی که پای ظرفشویی زمزمه می‌کند، آهنگِ ناقوس‌زن‌هاست." },
          panels: [
            P("narrator", "In the box, a card with five names and a tune in dots. The third name is Parvaneh. You hum it through without looking. She hums it washing up.", "توی جعبه کارتی است با پنج اسم و آهنگی که با نقطه نوشته‌اند. اسمِ سوم پروانه است. بی‌آن‌که نگاه کنی تا آخر زمزمه‌اش می‌کنی. او موقعِ ظرف شستن همین را می‌خواند."),
            P("sahar", "Do that again. … You left a gap. After the second note, you left a gap.", "یک بار دیگر بخوان. … یک جای خالی گذاشتی. بعد از نتِ دوم، یک جای خالی گذاشتی."),
            P("narrator", "That's just how it goes, you say. That's how she sings it.", "می‌گویی خب همین‌جوری است. او همین‌جوری می‌خواندش."),
            P("sahar", "It's how it goes if you're the third bell. You wait, and the others come round you. She's been standing at that sink for forty-six years, leaving room for four other people.", "اگر زنگِ سوم باشی همین‌جوری است. تو صبر می‌کنی و بقیه دورت را می‌گیرند. چهل‌وشش سال پای آن ظرفشویی ایستاده و برای چهار نفرِ دیگر جا گذاشته."),
          ] },
        { id: "road.6", scene: "road",
          title: { en: "The blue pane", fa: "شیشهٔ آبی" },
          recap: { en: "Nima found a bracket for a lantern nobody hung.", fa: "نیما پایهٔ فانوسی را پیدا کرده بود که هیچ‌کس آویزانش نکرد." },
          panels: [
            P("nima", "That's my best box. You can look. There's a frog's jaw. No, the other thing. The iron thing.", "این بهترین جعبه‌ام است. می‌توانی نگاه کنی. فکِ قورباغه هم دارد. نه، آن یکی. آن آهنیه."),
            P("narrator", "A bracket, rusted through, made to hold a lantern. One pane of blue glass is still wired into it. All the lanterns in the valley have yellow glass.", "یک پایهٔ زنگ‌زده، ساخته‌شده برای نگه داشتنِ فانوس. هنوز یک شیشهٔ آبی با سیم به آن وصل است. شیشهٔ همهٔ فانوس‌های دره زرد است."),
            P("nima", "It came in with the reeds one summer. From the jetty. Somebody was going to put a light on the end, Mr Bahman says, only they didn't. Why's yours got a blue side?", "یک تابستان با نی‌ها آمد. مالِ اسکله است. آقا بهمن می‌گوید یکی می‌خواسته تهش چراغ بگذارد، ولی نگذاشته. چرا یک طرفِ مالِ تو آبی است؟"),
            P("narrator", "You'd taken it for dirt. You rub it with your sleeve. He holds his pane up beside it, and they're the same blue.", "فکر کرده بودی کثیف است. با آستین پاکش می‌کنی. نیما شیشه‌اش را کنارش می‌گیرد. یک آبی‌اند."),
          ] },
        { id: "road.7", scene: "road",
          title: { en: "P. is late", fa: "پ. دیر کرده" },
          recap: { en: "A photograph of the Long Night, with a dark place at the end of the jetty.", fa: "عکسی از شبِ یلدا، با جایی تاریک تهِ اسکله." },
          panels: [
            P("narrator", "The photograph is of the lake at night. Everybody is in it. Hats, lamps, somebody's uncle with a trumpet. In front, a girl of about nine has turned round to pull a face at the camera.", "عکس از دریاچه است، شب. همه تویش هستند. کلاه، چراغ، داییِ یک نفر با شیپور. جلوتر از همه، دختربچه‌ای حدوداً نُه‌ساله برگشته و برای دوربین شکلک درآورده."),
            P("leyla", "I found it behind the wallpaper. I've counted the lights: nine. And then look, there. The jetty goes on, and the light doesn't.", "پشتِ کاغذدیواری پیدایش کردم. چراغ‌ها را شمرده‌ام: نُه تا. بعد این‌جا را ببین. اسکله ادامه دارد، نور ندارد."),
            P("narrator", "On the back, in pencil: “Long Night. Nine up. The tenth to come. P. is late.”", "پشتش با مداد نوشته: «شبِ یلدا. نُه تا زده شد. دهمی مانده. پ. دیر کرده.»"),
            P("leyla", "Well, I'm late for everything. It's a photograph, not a crime. … What night was it she left, did anybody say?", "خب من هم همیشه دیر می‌کنم. عکس است، جرم که نیست. … راستی کسی گفت کدام شب رفت؟"),
          ] },
        { id: "road.8", scene: "road",
          title: { en: "A woman with no light", fa: "زنی بی‌چراغ" },
          recap: { en: "Bahman's father met her on the road that night, walking up in the dark.", fa: "پدرِ بهمن آن شب در جاده دیدش که در تاریکی بالا می‌رفت." },
          panels: [
            P("bahman", "I'll tell it the way my father told it. He was late down with the flock, the longest night of the year, and a woman came up the road toward him with no light. She had a lantern in her arms, mind. She was carrying it like a loaf. It wasn't lit.",
              "همان‌جور که پدرم می‌گفت می‌گویم. بلندترین شبِ سال بود و با گله دیر پایین می‌آمد، که زنی از جاده بالا آمد، بی‌چراغ. حواست باشد، فانوس بغلش بود. مثلِ نان بغلش کرده بود. ولی روشن نبود."),
            P("bahman", "He says, “You'll want that lit, sister.” And she says, “It's too late for that.” And she went on by. He said he never got the sound of that out of his head. She wasn't crying. She was just telling him.",
              "می‌گوید: «خواهر، روشنش کن.» او می‌گوید: «برای این دیگر دیر شده.» و رد می‌شود. پدرم می‌گفت آن صدا هیچ‌وقت از گوشش نرفت. گریه نمی‌کرد. فقط داشت خبر می‌داد."),
            P("narrator", "Behind the milestone, pushed deep into the crack, is a scrap of tracing paper gone brown. Five words. “I could hear them shouting.”", "پشتِ سنگِ کنارِ جاده، تهِ شکاف، تکه‌ای کاغذِ کالکِ قهوه‌ای‌شده است. یک جمله: «صدای فریادشان را می‌شنیدم.»"),
          ] },
        { id: "road.9", scene: "road",
          title: { en: "Ten hooks", fa: "ده قلاب" },
          recap: { en: "Her plan had a tenth hook, just where the jetty steps down.", fa: "نقشهٔ او قلابِ دهمی داشت، درست جایی که اسکله پله می‌خورد." },
          panels: [
            P("shirin", "Oh, this is lovely. This is a proper drawing. Paths, slopes, how far a flame carries. She's worked out every one of them so you're never out of sight of the next.", "وای، چه قشنگ است. این یک نقشهٔ درست‌وحسابی است. راه‌ها، شیب‌ها، این‌که نورِ هر شعله تا کجا می‌رسد. همه را طوری حساب کرده که همیشه چراغِ بعدی را ببینی."),
            P("shirin", "Nine along the paths. And the tenth here, where the jetty steps down. There's a note. “Dark here. Someone will miss the edge.”", "نُه تا کنارِ راه‌ها. و دهمی این‌جا، جایی که اسکله یک پله پایین می‌رود. یادداشت دارد: «این‌جا تاریک است. یکی لبه را نمی‌بیند.»"),
            P("narrator", "Neither of you says anything for a while. The fountain goes on.", "مدتی هیچ‌کدام چیزی نمی‌گویید. فواره کارِ خودش را می‌کند."),
            P("shirin", "She knew. She knew exactly, and she drew it, and then she ran late. I've run late. … I'd write to her again, if I were you. Send her this.", "می‌دانست. دقیق می‌دانست، کشیدش، و بعد به موقع نرسید. من هم شده که به موقع نرسم. … من جای تو بودم باز برایش می‌نوشتم. این را برایش بفرست."),
          ] },
        { id: "road.10", scene: "hut",
          title: { en: "What she's lived on", fa: "آن‌چه با آن سر کرده" },
          recap: { en: "Your grandmother has never dared to ask what happened to the child.", fa: "مادربزرگت هیچ‌وقت جرئت نکرده بپرسد سرِ آن بچه چه آمد." },
          panels: [
            P("nana", "You've been asking, so. The tenth was for the jetty, by dusk. The blue pane wouldn't sit. I said to myself, one more hour, I'll do it properly.", "خودت خواستی، پس بشنو. دهمی مالِ اسکله بود، تا غروب. شیشهٔ آبی جا نمی‌افتاد. با خودم گفتم یک ساعتِ دیگر، درستش می‌کنم."),
            P("nana", "I had it finished in my hands when I heard them shouting. A child, somebody said. A child's gone in, off the end. And I couldn't go down there and look. I went the other way. I've been going the other way ever since.",
              "تمام‌شده توی دستم بود که صدای فریادشان را شنیدم. یکی گفت بچه. یک بچه از تهِ اسکله افتاده توی آب. و من نتوانستم بروم پایین و ببینم. از آن طرف رفتم. از آن شب تا حالا دارم از آن طرف می‌روم."),
            P("nana", "I've never asked. As long as I don't ask, it might be all right. You'll say that's no way to live. It's how I've lived. — P.", "هیچ‌وقت نپرسیدم. تا وقتی نپرسم، شاید به خیر گذشته باشد. می‌گویی این که نشد زندگی. من همین‌طور زندگی کرده‌ام. پ."),
            P("narrator", "Mira reads it standing at the stove. Then she sits down, which she doesn't often do, and reads it again.", "میرا ایستاده کنارِ بخاری می‌خواندش. بعد می‌نشیند، که کم پیش می‌آید، و یک بار دیگر می‌خواند."),
            P("mira", "She thinks I drowned.", "فکر می‌کند من غرق شدم."),
            P("mira", "I was nine. I've never told anybody here, and I'll tell you properly another day, down by the water. But I never knew there was meant to be a light.", "نُه سالم بود. این‌جا به هیچ‌کس نگفته‌ام، و یک روزِ دیگر، کنارِ آب، درست برایت تعریف می‌کنم. ولی هیچ‌وقت نمی‌دانستم قرار بوده آن‌جا چراغی باشد.", (S) => !S.read("water.open")),
            P("mira", "You know about me and that water. What I never knew was that there was meant to be a light. My father did. He knew all along, and he never said a word.", "ماجرای من و آن آب را که می‌دانی. چیزی که نمی‌دانستم این بود که قرار بوده آن‌جا چراغی باشد. پدرم می‌دانست. تمامِ این سال‌ها می‌دانست، و یک کلمه هم نگفت.", (S) => S.read("water.open")),
          ] },
        { id: "road.11", scene: "hut",
          title: { en: "Dear Parvaneh", fa: "پروانهٔ عزیز" },
          recap: { en: "Mira wrote back.", fa: "میرا جوابش را نوشت." },
          panels: [
            P("mira", "“Dear Parvaneh. It was very cold and I had my red hat on. My father had me out before I'd finished shouting. I'm fifty-five. I have a bad knee, a good stove, and your nine lanterns.", "«پروانهٔ عزیز. آب خیلی سرد بود و کلاهِ قرمزم سرم بود. هنوز فریادم تمام نشده بود که پدرم کشیدم بیرون. پنجاه‌وپنج‌ساله‌ام. یک زانوی خراب دارم، یک بخاریِ خوب، و نُه فانوسِ تو را."),
            P("mira", "“I won't say it was nothing, because it wasn't. But you've been carrying a drowned girl about for forty-six years, and she's me, and I'd like you to put her down.", "«نمی‌گویم چیزی نبود، چون بود. ولی چهل‌وشش سال است که دخترِ غرق‌شده‌ای را با خودت این‌طرف و آن‌طرف می‌بری، و آن دختر منم، و دلم می‌خواهد دیگر بگذاری‌اش زمین."),
            P("mira", "“Come and look. It's the only thing that's ever helped me with anything. — Mira.” … There. Is that too much?", "«بیا و ببین. تنها چیزی که همیشه به دردِ من خورده همین بوده. میرا.» … خب. زیاده‌روی نکردم؟"),
            Q("mira", "There's room in the envelope. Shall we put something in with it?", "توی پاکت هنوز جا هست. چیزی همراهش بگذاریم؟", "enclose", [
              ["photo", "The photograph. You're pulling a face in it.", "عکس را. تویش داری شکلک درمی‌آوری.", "So I am. Good. Let her see the hat.", "راست می‌گویی. خوب است. بگذار کلاه را ببیند."],
              ["leaf", "A leaf from the quince tree.", "برگی از درختِ بِه.", "She'll say it wants pruning. … She'll keep it, though.", "می‌گوید هَرَس می‌خواهد. … ولی نگهش می‌دارد."],
              ["key", "The key to your hut.", "کلیدِ کلبه‌ات را.", "It doesn't lock. It never has. … Yes. Put it in.", "قفل نمی‌شود. هیچ‌وقت نشده. … آره. بگذارش."],
            ]),
          ] },
        { id: "road.12", scene: "dawn",
          title: { en: "The top of the road", fa: "سرِ جاده" },
          recap: { en: "Your grandmother came down the valley road, forty-six years late.", fa: "مادربزرگت، با چهل‌وشش سال تأخیر، از جادهٔ دره پایین آمد." },
          next: { en: "She lives in the valley now. Her bench is by Mira's door.", fa: "حالا توی دره زندگی می‌کند. نیمکتش کنارِ درِ خانهٔ میراست." },
          panels: [
            P("narrator", "She's got as far as the milestone. She has the coat on, the red one from the end of the hall, and one bag, and she's holding the straps with both hands. You've never seen her frightened before. You hadn't known that's what it was.", "تا سنگِ کنارِ جاده آمده. همان کتِ قرمزِ تهِ راهرو تنش است، با یک کیف، و بندش را دودستی گرفته. هیچ‌وقت ترسیده ندیده بودی‌اش. نمی‌دانستی اسمش این است."),
            P("nana", "I got off the bus twice. The second time the driver came with me as far as the shop.", "دو بار از اتوبوس پیاده شدم. بارِ دوم راننده تا دمِ مغازه همراهم آمد."),
            P("narrator", "You don't pull. You've learned that much here. You stand beside her and look at the valley until she's finished looking at it. Then she takes a step, and it's down.", "نمی‌کشی‌اش. این‌قدر را این‌جا یاد گرفته‌ای. کنارش می‌ایستی و دره را نگاه می‌کنی تا نگاه کردنش تمام شود. بعد یک قدم برمی‌دارد، رو به پایین."),
            P("narrator", "Mira is waiting in the square. She's found the hat. It doesn't fit, and she's wearing it.", "میرا توی میدان منتظر است. کلاه را پیدا کرده. اندازه‌اش نیست، ولی سرش گذاشته."),
            P("mira", "You're late.", "دیر کردی."),
            P("nana", "The glass wouldn't sit.", "شیشه جا نمی‌افتاد."),
            P("narrator", "Later, when they've both stopped, she takes your lantern and turns it over, and runs her thumb across the moth. Then she gives it back.", "بعدتر، وقتی هر دو آرام شده‌اند، فانوست را می‌گیرد، برش می‌گرداند و شستش را روی شب‌پره می‌کشد. بعد پسش می‌دهد."),
            P("nana", "There was never anything wrong with it. It only wanted carrying down. Go on, it's yours. I'll have a word with that boy at the forge about a hook.", "هیچ عیبی نداشت. فقط باید یکی می‌آوردش پایین. بگیر، مالِ توست. من هم با آن پسرِ آهنگر دربارهٔ یک قلاب حرف می‌زنم."),
          ] },
      ],
    },
    {
      id: "finale", kind: "finale",
      title: { en: "The Long Night", fa: "شبِ یلدا" },
      beats: [
        { id: "finale.night",
          title: { en: "The Long Night", fa: "شبِ یلدا" },
          recap: { en: "The whole valley came down to the lake.", fa: "همهٔ دره کنارِ دریاچه آمدند." },
          panels: [
            P("narrator", "You hear it before you see anything. The bell, from the top of two hundred and twelve steps, once for every lantern. Nine.", "قبل از این‌که چیزی ببینی می‌شنوی‌اش. صدای ناقوس، از بالای دویست و دوازده پله، برای هر فانوس یک بار. نُه بار."),
            P("narrator", "They come from every side. Bahman's people through the long grass, in one hour instead of three. Half the city through the lit tunnel, and Shirin with her father, who has brought the stopwatch. Mahin, holding a small boy's hand very tightly. His jumper fits.",
              "از هر طرف می‌آیند. آدم‌های بهمن از میانِ علف‌های بلند، یک‌ساعته به‌جای سه ساعت. نصفِ شهر از تونلِ روشن، و شیرین با پدرش، که کرنومتر را آورده. مهین، دستِ پسربچه‌ای را سفت گرفته. بلوزش اندازه است."),
            P("leyla", "Tea! Real tea! Mind the samovar, there's a spider living behind the tap. She was there first. Tara's named her Mrs Kettle.", "چای! چایِ واقعی! حواستان به سماور باشد، پشتِ شیرش یک عنکبوت زندگی می‌کند. او زودتر آمده. تارا اسمش را گذاشته خانمِ کتری."),
            P("aram", "Pomegranates. And this is Rana. And this, down here, is Button. … I'm holding the lead. I'm only mentioning it.", "انار آورده‌ام. این هم رعناست. و این، این پایین، دکمه است. … قلاده‌اش دستِ من است. فقط خواستم گفته باشم."),
            P("davud", "Golnar says it kicked when the bell went. It kicked! I've had both my injections, by the way. Ask me about them. Somebody ask me about them.", "گلنار می‌گوید ناقوس که زد، لگد زد. لگد! راستی هر دو تا آمپولم را هم زده‌ام. بپرسید ازم. یکی بپرسد."),
            P("nima", "I've got the flame! I walked the whole way in the dark, and I didn't run, even at the bend. That was number forty. It was a hedge.", "شعله دستِ من است! تمامِ راه را توی تاریکی آمدم، و ندویدم، حتی سرِ پیچ. آن شد شمارهٔ چهل. پرچین بود."),
            P("narrator", "He carries it out along the jetty to the last lantern. Mira's hand is round his. They're both standing over the deep water, and neither of them has noticed.", "تا سرِ اسکله می‌بردش، تا آخرین فانوس. دستِ میرا دورِ دستِ اوست. هر دو بالای آبِ عمیق ایستاده‌اند، و هیچ‌کدام حواسش نیست."),
            P("nana", "Mind the step. … It's all right. I only wanted to have said it.", "مواظبِ پله باش. … چیزی نیست. فقط می‌خواستم گفته باشمش.", (S) => S.read("road.12")),
            P("bahman", "“… At last,” says the King of the Snakes. “You dropped your hat.”", "«… بالاخره!» شاهِ ماران می‌گوید. «کلاهت افتاده بود.»"),
          ] },
        { id: "finale.morning", lesson: "t.journey", scene: "dawn",
          title: { en: "The days get longer", fa: "روزها بلند می‌شوند" },
          recap: { en: "The longest night is over, and your lantern is lit.", fa: "بلندترین شب تمام شد، و فانوست روشن است." },
          next: { en: "The valley is yours.", fa: "دره مالِ توست." },
          panels: [
            P("narrator", "Nobody was left alone with it, and so it ends, the way it always does. The sky goes grey, and then pink. From here on, the days get longer.", "هیچ‌کس با آن تنها نماند، و تمام شد، همان‌طور که همیشه تمام می‌شود. آسمان خاکستری می‌شود، بعد صورتی. از این‌جا به بعد روزها بلند می‌شوند."),
            P("mira", "You told me someone you love was on the other side of it. Well. Go and see them. That's what a valley's for.", "گفته بودی کسی که دوستش داری آن‌طرفِ این ترس است. خب. برو ببینش. دره برای همین است.", (S) => S.choice("why") === "love"),
            P("mira", "You said you were tired of arranging your life around it. You've got rather a lot of room now. What will you put in it?", "گفته بودی خسته شده‌ای از بس زندگی‌ات را دورش چیده‌ای. حالا کلی جا داری. تویش چه می‌گذاری؟", (S) => S.choice("why") === "tired"),
            P("mira", "You said you didn't know why you'd come. You don't have to tell me. I only wondered if you know now.", "گفته بودی نمی‌دانی چرا آمده‌ای. لازم نیست به من بگویی. فقط می‌خواستم بدانم حالا می‌دانی یا نه.", (S) => S.choice("why") === "unsure"),
            P("mira", "“Eleven years is a lot of tomorrows.” I've written that inside the cover of the book.", "«یازده سال، خیلی فرداست.» این را پشتِ جلدِ دفتر نوشته‌ام.", (S) => S.choice("answer") === "blunt"),
            P("mira", "You said I was busy looking after everyone else. Somebody ought to have been looking after you. Here. Last of the tea.", "گفتی سرم گرمِ مراقبت از بقیه بوده. یکی هم باید مراقبِ تو می‌بود. بگیر. آخرین چای است.", (S) => S.choice("answer") === "kind"),
            P("mira", "You put the kettle on, that night. I've been given a lot of good advice in my life, and none of it helped as much.", "آن شب کتری را گذاشتی. توی عمرم خیلی نصیحتِ خوب شنیده‌ام، هیچ‌کدام این‌قدر به دردم نخورد.", (S) => S.choice("answer") === "quiet"),
            P("narrator", "And the lantern you carried in, the one you've had with you since the road. Look at it. You couldn't say when it lit. Somewhere on the way.", "و آن فانوسی که با خودت آوردی، همان که از سرِ جاده با تو بوده. نگاهش کن. نمی‌توانی بگویی کِی روشن شد. یک جایی توی راه."),
            Q("mira", "What will you do with it?", "می‌خواهی باهاش چه کنی؟", "lantern", [
              ["hang", "Hang it here, for whoever comes next.", "همین‌جا آویزانش می‌کنم، برای نفرِ بعدی.",
                "There's a tenth hook. Davud put it up this morning. He wouldn't say how he knew.", "یک قلابِ دهم هست. داوود امروز صبح زدش. نگفت از کجا می‌دانست."],
              ["carry", "Carry it home.", "با خودم می‌برمش خانه.",
                "Good. There are darker places than this valley, and you know how it's done.", "خوب است. جاهایی تاریک‌تر از این دره هست، و تو دیگر بلدی چه کار کنی."],
              ["give", "Give it to someone who's still at the top of the road.", "می‌دهمش به کسی که هنوز سرِ جاده است.",
                "Put it out first. … I mean it. They'll want to do that part themselves.", "اول خاموشش کن. … جدی می‌گویم. آن قسمتش را خودشان می‌خواهند انجام بدهند."],
            ]),
            P("mira", "They only stay lit if somebody walks the paths. So come back when you like, and walk the real ones, out there, where they count. You'll be frightened, sometimes. And you'll be all right.",
              "فقط وقتی روشن می‌مانند که کسی از این راه‌ها برود. پس هر وقت خواستی برگرد، و راه‌های واقعی را هم برو، آن بیرون، جایی که حساب است. گاهی می‌ترسی. و حالت خوب خواهد بود."),
          ] },
      ],
    },
  ];

  // Index: beat id → { beat, chapter, idx }
  const BEATS = {};
  const ORDER = [];
  CHAPTERS.forEach((ch) => ch.beats.forEach((b, idx) => { BEATS[b.id] = { beat: b, chapter: ch, idx }; ORDER.push(b.id); }));
  const REALM_CHAPTERS = CHAPTERS.filter((c) => c.realm);
  const chapterOfRealm = (k) => REALM_CHAPTERS.find((c) => c.realm === k) || null;
  // Beat turned by finishing trial i of realm k (0..3 → a0..a3, 4 → close).
  const beatAfterTrial = (k, i) => {
    const ch = chapterOfRealm(k);
    if (!ch) return null;
    const n = levelsOf(k);
    return i >= n - 1 ? `${k}.close` : (BEATS[`${k}.a${i}`] ? `${k}.a${i}` : null);
  };

  // ---------------------------------------------------------------------------
  // State (per character, beside progress/log):
  // cs.story = { seen: {id: ts}, choices: {key: optionId} }
  // ---------------------------------------------------------------------------
  function slice() {
    try {
      const cs = typeof activeCharSlice === "function" ? activeCharSlice() : null;
      if (!cs) return { seen: {} };
      if (!cs.story || typeof cs.story !== "object") cs.story = { seen: {} };
      if (!cs.story.seen) cs.story.seen = {};
      return cs.story;
    } catch { return { seen: {} }; }
  }
  function save() { try { if (typeof saveState === "function") saveState(); } catch {} }
  function isSeen(id) { return !!slice().seen[id]; }
  function markSeen(id) { const s = slice(); if (!s.seen[id]) { s.seen[id] = Date.now(); save(); } }
  function choiceOf(key) { const c = slice().choices; return (c && typeof c === "object" && typeof c[key] === "string" && c[key]) || null; }
  function choose(key, id) { const s = slice(); if (!s.choices || typeof s.choices !== "object") s.choices = {}; if (s.choices[key] !== id) { s.choices[key] = id; save(); } }
  function levelsOf(k) { try { return (PHOBIAS[k] && PHOBIAS[k].levels && PHOBIAS[k].levels.length) || 5; } catch { return 5; } }
  function hc(k) { try { const p = getProgress(k); return p && typeof p.highestCompleted === "number" ? p.highestCompleted : -1; } catch { return -1; } }
  function isOpenRealm(k) { try { return typeof realmOpen === "function" ? realmOpen(k) : true; } catch { return true; } }
  function realmLit(k) { return hc(k) >= levelsOf(k) - 1; }
  function storyRealms() { return REALM_CHAPTERS.map((c) => c.realm).filter((k) => { try { return PHOBIAS[k] && isOpenRealm(k); } catch { return false; } }); }
  function allLit() { const r = storyRealms(); return r.length > 0 && r.every(realmLit); }
  function flames(k) { return Math.max(0, Math.min(levelsOf(k), hc(k) + 1)); }
  // Trials finished anywhere: what opens the pages at Mira's.
  function totalFlames() { return storyRealms().reduce((n, k) => n + flames(k), 0); }
  // Who has started dropping in at the hut: the residents the player has done
  // most for — four chairs at the outside, and never an empty room.
  function guests() {
    const by = storyRealms().filter((k) => k !== "water" && flames(k) > 0).sort((a, b) => flames(b) - flames(a));
    const near = by.filter((k) => flames(k) >= 3).slice(0, 4);
    return near.length >= 2 ? near : by.slice(0, 2);
  }
  // What a panel's `when` may ask. A page keeps the version it was first read
  // in: `read(x)` is "had x been read when this page was", so going back to an
  // old page after the lake doesn't rewrite it.
  function storyCtx(id) {
    const at = slice().seen[id] || Infinity;
    return {
      read: (x) => { const t = slice().seen[x]; return !!t && t < at; },
      choice: choiceOf,
      guest: (k) => guests().includes(k),
    };
  }
  function panelsOf(id) {
    const e = BEATS[id];
    if (!e) return [];
    const S = storyCtx(id);
    const out = e.beat.panels.filter((p) => { try { return !p.when || p.when(S); } catch { return false; } });
    return out.length ? out : e.beat.panels.slice(0, 1);
  }

  function isUnlocked(id) {
    const e = BEATS[id];
    if (!e) return false;
    const ch = e.chapter;
    if (ch.kind === "prologue") return true;
    const k = ch.realm, b = e.beat;
    if (ch.kind === "hut") return totalFlames() >= b.at;
    // (turned by what's found in the valley: src/app/valley.js)
    if (ch.kind === "road") { try { return window.Valley.pagesFound() > e.idx; } catch { return false; } }
    if (ch.kind === "finale") return allLit() && (e.idx === 0 || isSeen(ch.beats[e.idx - 1].id));
    if (!isOpenRealm(k)) return false;
    if (b.id.endsWith(".open")) return true;
    if (b.closes) return realmLit(k);
    const m = /\.a(\d)$/.exec(b.id);
    return m ? hc(k) >= +m[1] : false;
  }
  // The page whose idea is practised IN trial i (its focus line).
  function focusFor(k, i) {
    const id = beatAfterTrial(k, i);
    const e = id && BEATS[id];
    return e && e.beat.focus ? { text: L(e.beat.focus), lesson: LESSONS[e.beat.lesson], page: L(e.beat.title) } : null;
  }

  // The page that belongs BEFORE starting trial `lvl` of realm k: the chapter
  // opening, or — on the way up the ladder — the page the last trial turned
  // and nobody has read yet. Replays never get gated.
  function pendingBefore(k, lvl) {
    if (!chapterOfRealm(k) || !isOpenRealm(k)) return null;
    if (!isSeen(`${k}.open`)) return `${k}.open`;
    const h = hc(k);
    if (lvl >= 1 && lvl === h + 1) {
      const prev = beatAfterTrial(k, lvl - 1);
      if (prev && isUnlocked(prev) && !isSeen(prev)) return prev;
    }
    return null;
  }
  // The page a just-finished trial turned, if still unread.
  function pendingAfter(k, lvl) {
    const id = beatAfterTrial(k, lvl);
    return id && isUnlocked(id) && !isSeen(id) ? id : null;
  }
  // First unlocked, unread page in reading order — counting a realm's opening
  // only once the traveler has set foot in it (or it's their current realm),
  // so nine unread openings don't all clamour at once.
  function nextUnread(currentKey) {
    for (const id of ORDER) {
      const e = BEATS[id];
      if (!isUnlocked(id) || isSeen(id)) continue;
      if (e.chapter.realm && id.endsWith(".open") && hc(e.chapter.realm) < 0 && e.chapter.realm !== currentKey) continue;
      return id;
    }
    return null;
  }
  // The last pages of the book, once every lantern burns.
  function finaleNext() {
    const ch = CHAPTERS.find((c) => c.kind === "finale");
    const b = ch && ch.beats.find((x) => isUnlocked(x.id) && !isSeen(x.id));
    return b ? b.id : null;
  }
  // A page waiting outside the realms — the finale, how it all began (the
  // one-tap start never plays the prologue), or a light on at Mira's. The
  // realm's own pages are offered on the trial that turned them.
  function sideWaiting() {
    const fin = finaleNext();
    if (fin) return fin;
    if (totalFlames() < 1) return null;
    if (!isSeen("prologue")) return "prologue";
    const hut = CHAPTERS.find((c) => c.kind === "hut");
    const b = hut && hut.beats.find((x) => isUnlocked(x.id) && !isSeen(x.id));
    return b ? b.id : null;
  }
  // The most recently read page — the "previously" line on the title screen.
  function lastRead() {
    const seen = slice().seen;
    let best = null, ts = 0;
    for (const id of Object.keys(seen)) if (BEATS[id] && seen[id] > ts) { ts = seen[id]; best = id; }
    return best;
  }
  function titleOf(id) { const e = BEATS[id]; return e ? L(e.beat.title) : ""; }
  function pagesRead() { const seen = slice().seen; return ORDER.filter((id) => seen[id]).length; }
  function lessonsLearned() {
    const seen = slice().seen;
    return ORDER.filter((id) => seen[id]).map((id) => BEATS[id].beat.lesson).filter(Boolean);
  }

  // ---------------------------------------------------------------------------
  // Art: a scene band in SVG (sky, hills, the realm's motif, its lantern) and
  // the cast's portraits. Seeded so a page looks the same every time.
  // ---------------------------------------------------------------------------
  const PALETTE = {
    prologue: { sky: ["#060914", "#1b2550"], orb: "moon", far: "#141b33", near: "#0c1124", stars: 46 },
    road:     { sky: ["#4f8fc4", "#f3dcb4"], orb: "sun",  far: "#7f9d74", near: "#4d6f48", stars: 0 },
    dawn:     { sky: ["#2b3a78", "#ffb27a"], orb: "sun",  far: "#4a5a7a", near: "#2e3a55", stars: 8 },
    finale:   { sky: ["#050817", "#1c2a5e"], orb: "moon", far: "#131c3c", near: "#0a1026", stars: 60 },
    hut:      { sky: ["#1a120d", "#4a2f1c"], orb: "none", far: "#2a1c12", near: "#1c120b", stars: 0, indoor: true },
    dogs:     { sky: ["#3b3f6b", "#e9a46a"], orb: "sun",  far: "#5d7a5a", near: "#30503a", stars: 6 },
    spiders:  { sky: ["#141322", "#3a2b22"], orb: "moon", far: "#2b2621", near: "#1b1714", stars: 24 },
    snakes:   { sky: ["#5fa8d3", "#d6ecc6"], orb: "sun",  far: "#7fae6a", near: "#4e8a45", stars: 0 },
    heights:  { sky: ["#1f2a5a", "#f08a6a"], orb: "sun",  far: "#3a3f6a", near: "#262a48", stars: 12 },
    dark:     { sky: ["#070a16", "#1a2140"], orb: "moon", far: "#161b30", near: "#0e1222", stars: 40 },
    enclosed: { sky: ["#1d2b33", "#4d6b70"], orb: "none", far: "#2a3a40", near: "#1a262b", stars: 0 },
    needles:  { sky: ["#10222a", "#3d6a6c"], orb: "none", far: "#24413f", near: "#152625", stars: 0 },
    flying:   { sky: ["#171c44", "#d0765c"], orb: "sun",  far: "#3b3350", near: "#201c33", stars: 10 },
    water:    { sky: ["#050a16", "#17324b"], orb: "moon", far: "#0f2136", near: "#0a1727", stars: 44 },
  };
  function rng(seed) { let s = 0; for (const c of String(seed)) s = (s * 31 + c.charCodeAt(0)) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  function motifSVG(k, lit, ink) {
    const glow = lit ? "#ffd68a" : "#3a3f55";
    switch (k) {
      case "dogs": return `<g fill="${ink}" transform="translate(70 104)"><ellipse cx="16" cy="14" rx="15" ry="9"/><circle cx="31" cy="2" r="7"/><path d="M27 -3 l3 -8 l4 7z"/><ellipse cx="37" cy="5" rx="5" ry="3"/><rect x="5" y="18" width="4" height="10" rx="2"/><rect x="22" y="18" width="4" height="10" rx="2"/><path d="M2 10 q-9 -8 -6 -16" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/></g>
        <g stroke="${ink}" stroke-width="2" opacity=".9"><line x1="20" y1="104" x2="60" y2="104"/><line x1="24" y1="96" x2="24" y2="132"/><line x1="40" y1="96" x2="40" y2="132"/><line x1="56" y1="96" x2="56" y2="132"/><line x1="20" y1="114" x2="60" y2="114"/></g>`;
      case "spiders": return `<g fill="${ink}"><path d="M40 132 V96 L70 76 L100 96 V132z"/><rect x="62" y="108" width="16" height="24" fill="${lit ? "#5a4630" : "#141010"}"/><rect x="52" y="94" width="10" height="9" fill="${glow}" opacity="${lit ? 0.9 : 0.35}"/></g>
        <line x1="118" y1="0" x2="118" y2="70" stroke="${ink}" stroke-width="1" opacity=".7"/><g transform="translate(118 74)" stroke="${ink}" stroke-width="1.6" fill="none" stroke-linecap="round"><path d="M-3 -2 l-9 -6 M-3 0 l-10 -1 M-3 2 l-9 5 M-3 3 l-6 9 M3 -2 l9 -6 M3 0 l10 -1 M3 2 l9 5 M3 3 l6 9"/></g><g transform="translate(118 74)" fill="${ink}"><circle r="4"/><circle cy="-5" r="2.6"/></g>`;
      case "snakes": return `<path d="M28 128 C44 112, 64 132, 80 118 S110 104, 120 116" stroke="${ink}" stroke-width="6" fill="none" stroke-linecap="round"/><ellipse cx="124" cy="114" rx="6" ry="4" fill="${ink}"/><path d="M129 114 l6 -1 m-6 1 l6 2" stroke="#c0392b" stroke-width="1"/>
        <path d="M150 132 q8 -18 16 0" fill="${ink}" opacity=".6"/>`;
      case "heights": return `<g fill="${ink}"><rect x="58" y="30" width="26" height="102"/><rect x="50" y="26" width="42" height="7" rx="2"/><rect x="66" y="12" width="10" height="16"/></g>
        <g fill="${glow}" opacity="${lit ? 0.85 : 0.25}">${[44, 62, 80, 98, 116].map((y) => `<rect x="63" y="${y}" width="5" height="6"/><rect x="74" y="${y}" width="5" height="6"/>`).join("")}</g>`;
      case "dark": return `<g fill="${ink}"><path d="M34 132 V92 L72 66 L110 92 V132z"/><rect x="90" y="70" width="8" height="16"/></g><rect x="62" y="98" width="20" height="16" fill="${lit ? "#1a1f33" : "#ffd68a"}" opacity="${lit ? 0.9 : 0.8}"/><line x1="72" y1="98" x2="72" y2="114" stroke="${ink}" stroke-width="2"/>`;
      case "enclosed": return `<g fill="${ink}"><path d="M30 132 V82 q42 -40 84 0 V132z"/></g><path d="M50 132 V92 q22 -22 44 0 V132z" fill="${lit ? "#ffd68a" : "#0b1216"}" opacity="${lit ? 0.55 : 1}"/>`;
      // The clinic: a lit cross over a door, and a drip stand by the window.
      case "needles": return `<g fill="${ink}"><path d="M30 132 V84 h84 v48z"/><rect x="26" y="78" width="92" height="7" rx="2"/><rect x="64" y="58" width="16" height="20" rx="2"/></g>
        <path d="M70 61 h4 v4 h4 v4 h-4 v4 h-4 v-4 h-4 v-4 h4z" fill="${lit ? "#ffd68a" : "#5f8f8a"}"/>
        <rect x="40" y="94" width="24" height="18" fill="${lit ? "#ffd68a" : "#7fb3ad"}" opacity="${lit ? 0.75 : 0.35}"/><rect x="82" y="98" width="18" height="34" fill="#0c1716"/>
        <path d="M57 112 V97 h-6 M51 97 v4" stroke="${ink}" stroke-width="1.3" fill="none"/><rect x="49" y="100" width="4" height="6" rx="1.2" fill="${ink}"/>`;
      // The evening flight: climbing away over the tower, one tail light on.
      case "flying": return `<g fill="${ink}"><rect x="42" y="84" width="9" height="48"/><path d="M34 84 l4 -13 h17 l4 13z"/><rect x="58" y="116" width="70" height="16"/></g>
        <rect x="39" y="74" width="15" height="6" fill="${glow}" opacity="${lit ? 0.9 : 0.4}"/>
        <g transform="translate(128 52) rotate(-16)" fill="${ink}"><path d="M-34 0 q2 -5 10 -5 h44 q10 0 14 5 q-4 5 -14 5 h-44 q-8 0 -10 -5z"/><path d="M-4 2 l-16 20 h7 l22 -20z"/><path d="M-30 -3 l-7 -13 h7 l10 12z"/><path d="M0 -4 l-9 -11 h5 l14 11z"/></g>
        <circle class="st-flame" cx="98" cy="50" r="1.6" fill="#ff8a6a"/>`;
      // The lake: a jetty going out over it, and her boat tied to the end.
      case "water": return `<path d="M0 118 H360 V160 H0z" fill="#0d2438"/><path d="M0 118 H360" stroke="rgba(170,205,230,.28)" stroke-width="1"/>
        <g stroke="rgba(170,205,230,.2)" stroke-width="1.2" stroke-linecap="round"><path d="M150 128 h40 M214 134 h58 M120 142 h30 M290 126 h34 M172 148 h64"/></g>
        <g fill="${ink}"><path d="M0 112 H208 v5 H0z"/>${[24, 66, 108, 150, 192].map((x) => `<rect x="${x}" y="106" width="4" height="34"/>`).join("")}<path d="M96 129 q22 12 46 0 l-5 11 h-36z"/><path d="M104 133 l34 -14" stroke="${ink}" stroke-width="2"/></g>
        ${lit ? `<path d="M244 122 q5 9 0 36 h16 q-6 -24 0 -36z" fill="#ffcf6e" opacity=".28"/>` : ""}`;
      default: return "";
    }
  }
  // Mira's one room: the stove, the table with the brown book, and nine hooks
  // on the wall — each with its lantern, lit if the player has lit it.
  function hutSVG(litRealms) {
    const hooks = VALLEY.map((k, i) => {
      const x = 96 + i * 25, on = litRealms.includes(k);
      return `<g transform="translate(${x} 34)"><path d="M0 -6 v5 q0 3 3 3" stroke="#0b0705" stroke-width="1.6" fill="none"/>
        ${on ? `<circle cx="2" cy="13" r="15" fill="url(#stGlow)" opacity=".8"/>` : ""}
        <path d="M-3 4 h10 l2 4 v11 l-2 3 h-10 l-2 -3 v-11z" fill="${on ? "rgba(255,214,140,.45)" : "rgba(12,9,8,.7)"}" stroke="#0b0705" stroke-width="1.2"/>
        ${on ? `<path class="st-flame" d="M2 8 q3 4 0 8 q-3 -4 0 -8z" fill="#ffcf6e"/>` : ""}</g>`;
    }).join("");
    return `<rect y="128" width="360" height="32" fill="#120b07"/><path d="M84 28 H324" stroke="#0b0705" stroke-width="3" stroke-linecap="round"/>
      <circle cx="42" cy="104" r="60" fill="url(#stGlow)" opacity=".75"/>
      <g fill="#0b0705"><rect x="20" y="78" width="44" height="50" rx="4"/><rect x="36" y="0" width="10" height="80"/><rect x="16" y="74" width="52" height="6" rx="2"/></g>
      <rect class="st-flame" x="29" y="92" width="26" height="20" rx="3" fill="#ff9f3a"/><path d="M29 102 h26 M42 92 v20" stroke="#0b0705" stroke-width="1.6"/>
      <g fill="#0b0705"><rect x="150" y="100" width="104" height="6" rx="1.5"/><rect x="158" y="106" width="5" height="26"/><rect x="241" y="106" width="5" height="26"/>
        <path d="M124 134 v-40 h4 v20 h18 v20 h-4 v-16 h-14 v16z"/><path d="M280 134 v-34 q0 -6 -4 -8 h4 q5 2 5 8 v0 m-19 34 v-20 h19 v4 h-15 v16z"/></g>
      <path d="M182 100 q10 -6 20 0 q10 -6 20 0 v-3 q-10 -6 -20 0 q-10 -6 -20 0z" fill="#e8d9b8" opacity=".85"/>
      <g transform="translate(236 88)"><path d="M-4 12 v-8 h8 v8z" fill="#c9b78f"/><circle r="16" fill="url(#stGlow)" opacity=".7"/><path class="st-flame" d="M0 -4 q3 4 0 8 q-3 -4 0 -8z" fill="#ffcf6e"/></g>
      ${hooks}`;
  }
  // The shore on the Long Night: people by the water, seen from behind.
  function crowdSVG() {
    const R = rng("yalda"), ink = "#04060f";
    const folk = Array.from({ length: 26 }, (_, i) => {
      const x = 14 + i * 13.4 + R() * 7, h = 15 + R() * 9, y = 148 + R() * 6;
      return `<g fill="${ink}"><circle cx="${x.toFixed(1)}" cy="${(y - h).toFixed(1)}" r="${(2.6 + R() * 0.7).toFixed(1)}"/><path d="M${(x - 4.4).toFixed(1)} 162 q-1 ${(-h).toFixed(1)} 4.4 ${(-h).toFixed(1)} q5.4 0 4.4 ${h.toFixed(1)}z"/></g>${R() < 0.42 ? `<circle class="st-flame" cx="${(x + 6).toFixed(1)}" cy="${(y - h * 0.55).toFixed(1)}" r="1.5" fill="#ffcf6e"/>` : ""}`;
    }).join("");
    return `<path d="M0 122 H360 V160 H0z" fill="#0c1d38"/><path d="M0 122 H360" stroke="rgba(255,214,140,.25)" stroke-width="1"/>
      <g fill="#ffcf6e" opacity=".22">${VALLEY_PTS.map(([x]) => `<path d="M${x - 1} 124 h14 l-4 22 h-6z"/>`).join("")}</g>
      <circle cx="180" cy="150" r="70" fill="url(#stGlow)" opacity=".55"/>${folk}`;
  }
  // The nine lanterns along the path, in the order the book tells them.
  const VALLEY = ["dogs", "spiders", "snakes", "heights", "dark", "enclosed", "needles", "flying", "water"];
  const VALLEY_PTS = [[22, 102], [62, 90], [102, 99], [142, 85], [182, 95], [222, 83], [262, 95], [300, 84], [334, 96]];
  function lanternSVG(x, y, nLit, total, ignite, noPips) {
    const r = total ? nLit / total : 0;
    const pips = noPips ? "" : Array.from({ length: total }, (_, i) =>
      `<circle cx="${x - (total - 1) * 3.5 + i * 7}" cy="${y + 52}" r="1.7" fill="${i < nLit ? "#ffcf6e" : "rgba(255,255,255,.22)"}"/>`).join("");
    return `<g class="st-lantern${ignite ? " ignite" : ""}">
      <circle class="st-glow" cx="${x}" cy="${y + 10}" r="${26 + r * 30}" fill="url(#stGlow)" opacity="${(0.08 + r * 0.92).toFixed(2)}"/>
      <line x1="${x}" y1="${y - 14}" x2="${x}" y2="${y + 46}" stroke="#2a2a33" stroke-width="3"/>
      <path d="M${x - 12} ${y - 14} h24" stroke="#2a2a33" stroke-width="3"/>
      <path d="M${x + 12} ${y - 14} v6" stroke="#2a2a33" stroke-width="1.6"/>
      <g transform="translate(${x + 12} ${y - 8})">
        <path d="M-6 0 h12 l2 4 v14 l-2 3 h-12 l-2 -3 v-14z" fill="${r > 0 ? "rgba(255,214,140,.25)" : "rgba(30,34,48,.6)"}" stroke="#3b3b46" stroke-width="1.4"/>
        ${r > 0 ? `<path class="st-flame" d="M0 6 q4 5 0 10 q-4 -5 0 -10z" fill="#ffcf6e"/>` : ""}
      </g>
      ${pips}
    </g>`;
  }
  function sceneSVG(sceneKey, opts = {}) {
    const pal = PALETTE[sceneKey] || PALETTE.prologue;
    const R = rng(sceneKey);
    const total = opts.total == null ? 5 : opts.total;
    const nLit = opts.lit || 0;
    const ink = "rgba(8,10,18,.82)";
    const stars = Array.from({ length: pal.stars }, () =>
      `<circle cx="${(R() * 360).toFixed(1)}" cy="${(R() * 80).toFixed(1)}" r="${(R() * 0.9 + 0.3).toFixed(2)}" fill="#fff" opacity="${(R() * 0.6 + 0.3).toFixed(2)}"/>`).join("");
    const orb = pal.orb === "sun" ? `<circle cx="292" cy="54" r="18" fill="#ffe6b0" opacity=".9"/>`
      : pal.orb === "moon" ? `<path d="M301.2 40.1A11 11 0 1 1 290.9 23.1A10 10 0 0 0 301.2 40.1Z" fill="#e8e2cf" opacity=".85"/>` : "";
    let body;
    if (sceneKey === "hut") {
      body = hutSVG(opts.litRealms || []);
    } else if (sceneKey === "prologue" || sceneKey === "finale" || sceneKey === "dawn" || sceneKey === "road") {
      // Nine lanterns along a winding path — the whole valley at once.
      const all = sceneKey === "finale" || sceneKey === "dawn";
      body = `<path d="M0 140 C60 118, 90 132, 140 116 S240 108, 360 100" stroke="rgba(255,236,200,.16)" stroke-width="4" fill="none" stroke-dasharray="2 8" stroke-linecap="round"/>` +
        VALLEY_PTS.map(([x, y], i) => {
          const on = all || (opts.litRealms || []).includes(VALLEY[i]);
          return `<g transform="translate(${x} ${y}) scale(.46)">${lanternSVG(0, 0, on ? 5 : 0, 5, false, true)}</g>`;
        }).join("") + (sceneKey === "finale" ? crowdSVG() : "");
    } else {
      body = motifSVG(sceneKey, nLit >= total, ink) + lanternSVG(250, 70, nLit, total, !!opts.ignite);
    }
    return `<svg viewBox="0 0 360 160" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="stSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.sky[0]}"/><stop offset="1" stop-color="${pal.sky[1]}"/></linearGradient>
        <radialGradient id="stGlow"><stop offset="0" stop-color="#ffd68a" stop-opacity=".85"/><stop offset=".45" stop-color="#ffb347" stop-opacity=".28"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="360" height="160" fill="url(#stSky)"/>
      ${stars}${orb}
      ${pal.indoor ? "" : `<path d="M0 110 C50 92, 90 104, 140 94 S240 86, 360 98 V160 H0z" fill="${pal.far}"/>
      <path d="M0 132 C70 118, 120 136, 190 124 S300 118, 360 128 V160 H0z" fill="${pal.near}"/>`}
      ${body}
    </svg>`;
  }
  // The cast's portraits are pictures of their own 3D figures, the people met
  // in the scenes (scripts/render-cast.cjs makes them from CAST's looks).
  function portrait(who, size = 52) {
    const c = CAST[who];
    if (!c || !c.look) return `<span class="st-lamp" style="width:${size}px;height:${size}px" aria-hidden="true">🏮</span>`;
    return `<img class="cast-face" src="assets/art/cast/${who}.webp" width="${size}" height="${size}" alt="" decoding="async">`;
  }

  // ---------------------------------------------------------------------------
  // Chapter labels
  // ---------------------------------------------------------------------------
  const FA_ORD = ["", "یکم", "دوم", "سوم", "چهارم", "پنجم", "ششم", "هفتم", "هشتم", "نهم"];
  const ROM = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
  function chapterLabel(ch) {
    if (!ch.n) return L(ch.title);
    return lang() === "fa" ? `فصلِ ${FA_ORD[ch.n] || ch.n} | ${L(ch.title)}` : `Chapter ${ROM[ch.n] || ch.n} · ${L(ch.title)}`;
  }
  function chapterShort(ch) {
    if (!ch.n) return L(ch.title);
    return lang() === "fa" ? `فصلِ ${FA_ORD[ch.n] || ch.n}` : `Chapter ${ROM[ch.n] || ch.n}`;
  }

  // ---------------------------------------------------------------------------
  // The page player: a full-screen overlay, one panel at a time, tap to turn.
  // Skipping counts as read (every page can be re-read from the book), so a
  // player in a hurry is never nagged twice.
  // ---------------------------------------------------------------------------
  let _open = null;
  function play(id, opts = {}) {
    const e = BEATS[id];
    const done = typeof opts.onDone === "function" ? opts.onDone : () => {};
    if (!e) { done(); return; }
    if (_open) { try { _open.close(true); } catch {} }
    const { beat, chapter } = e;
    const panels = panelsOf(id);
    const lesson = LESSONS[beat.lesson];
    // The last card: what the page was about, and what comes next. Pages at
    // Mira's carry neither — they are only the story.
    const outro = !!(lesson || beat.next);
    const last = panels.length - (outro ? 0 : 1);
    const sceneKey = beat.scene || chapter.realm || chapter.id;
    const total = chapter.realm ? levelsOf(chapter.realm) : 5;
    // The lantern as it stood at this point in the story — dark on the
    // chapter's opening page, one flame per trial behind the page, and the
    // closing page lights the last one on screen. (Re-reading an opening
    // from a finished realm used to show it blazing while the narrator said
    // it went out years ago.)
    const am = /\.a(\d)$/.exec(beat.id);
    const lit = !chapter.realm ? 0 : beat.closes ? total : am ? Math.min(total, +am[1] + 1) : 0;
    const litRealms = storyRealms().filter(realmLit);
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const prevFocus = document.activeElement;

    const ov = document.createElement("div");
    ov.className = `story-ov st-${sceneKey}`;
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("aria-label", `${L(chapter.title)} — ${L(beat.title)}`);
    ov.innerHTML = `
      <div class="st-scene">${sceneSVG(sceneKey, { lit: beat.closes ? total - 1 : lit, total, litRealms })}</div>
      <div class="st-top">
        <span class="st-chapter">${esc(chapterLabel(chapter))}</span>
        <button type="button" class="st-skip">${T("st.skip", "Skip")}</button>
      </div>
      <div class="st-card">
        <div class="st-page-title">${esc(L(beat.title))}</div>
        <div class="st-body" aria-live="polite"></div>
        <div class="st-foot">
          <div class="st-dots" aria-hidden="true">${Array.from({ length: last + 1 }, () => "<i></i>").join("")}</div>
          <button type="button" class="st-back" aria-label="${T("st.back", "Back")}">‹</button>
          <button type="button" class="st-next btn-primary">${T("st.next", "Next")}</button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    document.body.classList.add("story-open");
    // A tall phone would slice the scene down to a sliver; there it fits the
    // width instead and the sky (and the ground) carry on past its edges.
    const scene = ov.querySelector(".st-scene");
    const pal = PALETTE[sceneKey] || PALETTE.prologue;
    scene.style.backgroundColor = pal.sky[0];
    // On a tall screen the sky runs on above the picture; give a night sky
    // its stars there too (a few CSS dots — no extra drawing per frame).
    if (pal.stars > 10) {
      const R2 = rng(sceneKey + "*");
      scene.style.backgroundImage = Array.from({ length: 34 }, () =>
        `radial-gradient(${(R2() * 1.2 + 0.6).toFixed(1)}px ${(R2() * 1.2 + 0.6).toFixed(1)}px at ${(R2() * 100).toFixed(1)}% ${(R2() * 70).toFixed(1)}%, rgba(255,255,255,${(R2() * 0.5 + 0.3).toFixed(2)}), transparent)`).join(",");
    }
    const fit = () => {
      const svg = scene.querySelector("svg");
      if (!svg || !scene.clientHeight) return;
      const portrait = scene.clientWidth / scene.clientHeight < 1.9;
      svg.setAttribute("preserveAspectRatio", portrait ? "xMidYMax meet" : "xMidYMax slice");
    };
    fit();
    window.addEventListener("resize", fit);
    const body = ov.querySelector(".st-body");
    const nextBtn = ov.querySelector(".st-next");
    const backBtn = ov.querySelector(".st-back");
    const dots = [...ov.querySelectorAll(".st-dots i")];
    let i = 0, closed = false;
    try { if (window.PhobiaAudio) window.PhobiaAudio.ui("whoosh", 0.6); } catch {}

    function show() {
      dots.forEach((d, n) => d.classList.toggle("on", n <= i));
      backBtn.hidden = i === 0;
      if (i < panels.length) {
        const p = panels[i];
        const c = CAST[p.who] || CAST.narrator;
        const isNarr = p.who === "narrator";
        body.innerHTML = `
          <div class="st-panel ${isNarr ? "narr" : "say"}">
            ${isNarr ? "" : `<div class="st-who"><span class="st-portrait">${portrait(p.who, 64)}</span><span><b>${esc(L(c.name))}</b>${c.role ? `<small>${esc(L(c.role))}</small>` : ""}</span></div>`}
            <p class="st-text">${esc(L(p.text))}</p>
            ${p.opts ? `<div class="st-opts" role="group" aria-label="${T("st.answerAria", "Your answer")}">${p.opts.map((o) =>
              `<button type="button" class="st-opt" data-opt="${esc(o.id)}" aria-pressed="false">${esc(L(o.text))}</button>`).join("")}</div><p class="st-text st-reply" aria-live="polite" hidden></p>` : ""}
          </div>`;
        nextBtn.textContent = i === last ? (opts.cta || T("st.continue", "Continue")) : T("st.next", "Next");
        nextBtn.disabled = false;
        if (p.opts) askPanel(p);
        // The closing page's first line is the lantern catching.
        if (beat.closes && i === 0) {
          const sc = ov.querySelector(".st-scene");
          setTimeout(() => { if (!closed && sc) { sc.innerHTML = sceneSVG(sceneKey, { lit: total, total, ignite: true }); fit(); try { window.PhobiaAudio && window.PhobiaAudio.ui("spark"); } catch {} } }, reduce ? 0 : 500);
        }
      } else {
        // The lesson card: what this page was about, and what comes next.
        body.innerHTML = `
          <div class="st-panel lesson">
            ${lesson ? `<div class="st-lesson ${lesson.kind}">
              <span class="st-lesson-kind">${lesson.kind === "why" ? T("st.kindWhy", "Why fears start and stay") : T("st.kindWay", "How fears unwind")}</span>
              <strong><span aria-hidden="true">${lesson.icon}</span> ${esc(L(lesson.title))}</strong>
              <p>${esc(L(lesson.body))}</p>
            </div>` : ""}
            ${beat.next ? `<p class="st-nextline">${esc(T(`story.${id}.next`, L(beat.next)))}</p>` : ""}
          </div>`;
        nextBtn.textContent = opts.cta || T("st.continue", "Continue");
        try { if (window.PhobiaAudio) window.PhobiaAudio.ui("spark", 0.7); } catch {}
      }
      body.classList.remove("in"); void body.offsetWidth; body.classList.add("in");
      body.scrollTop = 0;
      // A question takes the focus itself; Next waits for an answer.
      try { (nextBtn.disabled ? body.querySelector(".st-opt") : nextBtn).focus({ preventScroll: true }); } catch {}
    }
    // The player's own line. It can be changed for as long as the page is
    // open, and again whenever it's re-read; the reply follows the answer.
    function askPanel(p) {
      const reply = body.querySelector(".st-reply");
      const btns = [...body.querySelectorAll(".st-opt")];
      const paint = (id) => {
        const o = p.opts.find((x) => x.id === id);
        btns.forEach((b) => { const on = b.dataset.opt === id; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
        body.querySelector(".st-opts").classList.toggle("answered", !!o);
        reply.hidden = !o;
        reply.textContent = o ? L(o.reply) : "";
        nextBtn.disabled = !o;
      };
      paint(choiceOf(p.key));
      btns.forEach((b) => b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        choose(p.key, b.dataset.opt);
        paint(b.dataset.opt);
        try { window.PhobiaAudio && window.PhobiaAudio.ui("spark", 0.5); } catch {}
        try { reply.scrollIntoView({ block: "nearest" }); nextBtn.focus({ preventScroll: true }); } catch {}
      }));
    }
    function close(silent, skipped) {
      if (closed) return;
      closed = true;
      markSeen(id);
      _open = null;
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", fit);
      document.body.classList.remove("story-open");
      ov.classList.add("out");
      setTimeout(() => ov.remove(), reduce ? 0 : 220);
      try { if (prevFocus && prevFocus.isConnected && prevFocus.focus) prevFocus.focus({ preventScroll: true }); } catch {}
      if (silent) return;
      // The Long Night runs on into the morning by itself.
      const after = !skipped && chapter.kind === "finale" ? finaleNext() : null;
      if (after) play(after, opts); else done();
    }
    function next() { if (nextBtn.disabled) return; if (i < last) { i++; show(); } else close(); }
    function back() { if (i > 0) { i--; show(); } }
    function onKey(ev) {
      if (closed) return;
      const rtl = document.documentElement.dir === "rtl";
      if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); close(false, true); }
      else if (ev.key === "Enter" || ev.key === " " || ev.key === (rtl ? "ArrowLeft" : "ArrowRight")) {
        if (ev.target && ev.target.closest && ev.target.closest("button") && ev.key !== (rtl ? "ArrowLeft" : "ArrowRight")) return;  // a focused button handles itself
        ev.preventDefault(); next();
      }
      else if (ev.key === (rtl ? "ArrowRight" : "ArrowLeft")) { ev.preventDefault(); back(); }
    }
    nextBtn.addEventListener("click", (ev) => { ev.stopPropagation(); next(); });
    backBtn.addEventListener("click", (ev) => { ev.stopPropagation(); back(); });
    ov.querySelector(".st-skip").addEventListener("click", (ev) => { ev.stopPropagation(); close(false, true); });
    // Tap anywhere on the scene or the text to turn the page.
    ov.addEventListener("click", (ev) => { if (!ev.target.closest("button") && i < last) next(); });
    document.addEventListener("keydown", onKey, true);
    _open = { close };
    show();
  }

  // ---------------------------------------------------------------------------
  // Inline pieces the app places on its own pages
  // ---------------------------------------------------------------------------
  // A page waiting to be read (complete screen, camp, title screen).
  // The story stays in the valley. When a chapter's trials are practised in
  // their everyday place (src/app/places.js), its cards say where each is.
  function whereHTML(ch) {
    const here = ch && ch.realm && window.everydayPlace ? window.everydayPlace(ch.realm) : null;
    return here ? `<p class="st-where">${esc(TF("st.where", "The story happens {there}. You're practising {here}.", { there: placeIn(placesOf(ch.realm)[0]), here: placeIn(here) }))}</p>` : "";
  }
  function cardHTML(id, opts = {}) {
    const e = BEATS[id];
    if (!e) return "";
    const { beat, chapter } = e;
    const shown = panelsOf(id);
    const first = shown.find((p) => p.who !== "narrator") || shown[0];
    const who = first.who !== "narrator" ? first.who : (chapter.resident || "mira");
    const quote = L(beat.tease || first.text);
    const short = quote.length > 120 ? quote.slice(0, 117).replace(/\s+\S*$/, "") + "…" : quote;
    const kicker = opts.kicker || (chapter.kind === "hut" ? T("st.cardHut", "There's a light on at Mira's")
      : chapter.kind === "prologue" ? T("st.cardPro", "Where it all began")
      : chapter.kind === "finale" ? T("st.cardFin", "Nine lanterns are lit. Listen.")
      : beat.closes ? T("st.cardLit", "The lantern is lit — the chapter's last page")
      : TF("st.cardNew", "A new page · {ch}", { ch: chapterShort(chapter) }));
    return `
      <div class="story-card${beat.closes ? " closes" : ""}" data-beat="${esc(id)}">
        <span class="sc-portrait" aria-hidden="true">${portrait(who, 54)}</span>
        <div class="sc-body">
          <span class="sc-kicker">${kicker}</span>
          <strong class="sc-title">${esc(L(beat.title))}</strong>
          <p class="sc-quote">${lang() === "fa" ? `«${esc(short)}»` : `“${esc(short)}”`}</p>
          ${whereHTML(chapter)}
        </div>
        <button type="button" class="btn-primary sc-read" data-action="story-play" data-beat="${esc(id)}">${opts.cta || T("st.read", "Read the page")}</button>
      </div>`;
  }
  // The story's beat on a trial's gate page, as one card instead of a
  // slideshow in front of it. A realm's first trial: the resident in their
  // own words, and Mira's promise. On the way up the ladder: the page the
  // last trial turned, if it's still unread. Either way the whole page is
  // one tap away — reading it is a choice, not a toll on the way in.
  function gateHTML(k, lvl) {
    let id = null;
    try { id = pendingBefore(k, lvl); } catch {}
    const ch = chapterOfRealm(k);
    if (!id || !ch || !BEATS[id]) return "";
    const b = BEATS[id].beat;
    if (!id.endsWith(".open")) return cardHTML(id, { kicker: TF("st.gatePrev", "Before you go in · {ch}", { ch: chapterShort(ch) }) });
    const res = b.panels.find((p) => p.who === ch.resident) || b.panels.find((p) => p.who !== "narrator") || b.panels[0];
    const who = res.who !== "narrator" ? res.who : (ch.resident || "mira");
    const q = L(res.text);
    const c = CAST[who] || {};
    return `
      <div class="gate-story">
        <span class="gs-kicker">${esc(chapterLabel(ch))}</span>
        <div class="gs-row">
          <span class="gs-face" aria-hidden="true">${portrait(who, 56)}</span>
          <div class="gs-body">
            <p class="gs-quote">${lang() === "fa" ? `«${esc(q)}»` : `“${esc(q)}”`}</p>
            <span class="gs-who">— ${esc(L(c.name))}${c.role ? `${lang() === "fa" ? "،" : ","} ${esc(L(c.role))}` : ""}</span>
          </div>
        </div>
        <p class="gs-mira"><span class="gs-mface" aria-hidden="true">${portrait("mira", 28)}</span><span>${esc(ch.gate ? L(ch.gate) : T("st.gateMira", "Let's light this lantern together — one small step at a time. I'll be right beside you."))}</span></p>
        <button type="button" class="linklike gs-read" data-action="story-play" data-beat="${esc(id)}">${T("st.readWhole", "Read the whole page")}</button>
        ${whereHTML(ch)}
      </div>`;
  }
  // The lanterns in a row, each with its five flames.
  function lanternsHTML(opts = {}) {
    const rows = REALM_CHAPTERS.filter((c) => { try { return PHOBIAS[c.realm] && isOpenRealm(c.realm); } catch { return false; } }).map((c) => {
      const k = c.realm, n = levelsOf(k), f = flames(k), lit = f >= n;
      const nm = (() => { try { return realmOf(k).realmName; } catch { return k; } })();
      return `<li class="ln ${lit ? "lit" : f ? "part" : ""} ${opts.current === k ? "cur" : ""}" title="${esc(nm)} — ${N(f)}/${N(n)}">
        <span class="ln-lamp" aria-hidden="true"><i style="--f:${(f / n).toFixed(2)}"></i></span>
        <span class="ln-flames" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<b class="${i < f ? "on" : ""}"></b>`).join("")}</span>
        ${opts.names ? `<span class="ln-name">${esc(nm)}</span>` : ""}
        <span class="st-sr">${esc(TF("st.lanternAria", "{realm}: {n} of {m} flames", { realm: nm, n: f, m: n }))}</span>
      </li>`;
    }).join("");
    return `<ol class="lanterns${opts.big ? " big" : ""}">${rows}</ol>`;
  }
  // "Today's practice" — the idea the next page will name, shown before the
  // trial so it's something you do, not just something you read.
  function focusHTML(k, i) {
    const f = focusFor(k, i);
    if (!f) return "";
    return `<div class="st-focus">
      <span class="st-focus-k">${T("st.focusK", "Today's practice")}</span>
      <p>${esc(f.text)}</p>
      <small>${esc(TF("st.focusWhy", "Finish this trial to turn the next page of the story: “{t}”", { t: f.page }))}</small>
    </div>`;
  }
  function recapLine() {
    const id = lastRead();
    return id ? T(`story.${id}.recap`, L(BEATS[id].beat.recap)) : "";
  }

  // A short note from Mira the first time a returning traveler opens the game
  // on a new day: what they did last time, in numbers they produced, and why
  // coming back today is part of the method (spacing, sleep, return of fear).
  function morningNote() {
    try {
      const log = (state && state.log) || [];
      if (!log.length) return null;
      const last = log[log.length - 1], days = daysSince();
      if (!days) return null;
      const realm = (() => { try { return realmOf(last.phobia).realmName; } catch { return ""; } })();
      const trial = (() => { try { return lvTitle(last.phobia, last.level); } catch { return ""; } })();
      const lines = [];
      const rounds = lastRounds(last.phobia, last.level).map(roundFear).filter((n) => n != null);
      if (last.finished === false) {
        lines.push(TF("st.noteEarly", "Last time you stepped out of “{trial}” early. That's allowed — and today is a fresh try.", { trial }));
      } else if (rounds.length > 1) {
        lines.push(TF("st.noteRounds", "Last time you did {n} rounds of “{trial}”. You rated the fear {a}/10 at its worst in the first, and {b}/10 in the last.", { n: rounds.length, trial, a: rounds[0], b: rounds[rounds.length - 1] }));
      } else if (roundFear(last) != null && endFear(last) != null && roundFear(last) > endFear(last)) {
        lines.push(TF("st.noteDrop3", "Last time, in {realm}, you rated your fear {peak}/10 at its worst and {now}/10 at the end. You stayed for all of it.", { realm, peak: roundFear(last), now: endFear(last) }));
      } else {
        lines.push(TF("st.noteDid", "Last time you faced “{trial}” in {realm}.", { trial, realm }));
      }
      const plan = comeBack(last.phobia);
      if (days === 1) lines.push(T("st.noteSleep2", "Sleep has had a night to settle that learning, and whatever you do next builds on it."));
      else if (plan && plan.state === "long") lines.push(TF("st.noteBreak", "It's been {n} days. If the fear feels louder, that's normal after a break — one step back on the ladder brings it down faster than the first time.", { n: days }));
      else lines.push(T("st.noteSpaced2", "There's been a gap since then. Spacing practice out like this helps guard against fear creeping back."));
      return { days, lines };
    } catch { return null; }
  }
  // Shown on the first visit of a calendar day — and kept for the rest of
  // that page load, so a re-render (a language switch) doesn't eat it.
  const NOTE_KEY = "fobia.story.noteDay";
  let _noteThisLoad = null, _noteOf = "";
  const noteOf = () => { try { return window.Character.activeCharacterId() + "|" + window.I18n.currentLanguage(); } catch { return ""; } };
  function morningNoteHTML() {
    // Kept for one traveler: switching to another used to show them the first
    // one's session and fear numbers. (In the other language it is made again.)
    const who = noteOf();
    if (_noteThisLoad != null && _noteOf === who) return _noteThisLoad;
    const again = _noteThisLoad != null && _noteOf.split("|")[0] === who.split("|")[0];
    const n = morningNote();
    if (!n) return "";
    const today = new Date().toDateString();
    try { if (!again && localStorage.getItem(NOTE_KEY) === today) return ""; localStorage.setItem(NOTE_KEY, today); } catch {}
    _noteOf = who;
    // One line on the home page; the rest opens under it.
    return (_noteThisLoad = `<details class="mira-note">
      <summary><span class="mn-portrait" aria-hidden="true">${portrait("mira", 40)}</span>
        <span class="mn-first"><span class="mn-k">${T("st.noteK2", "A note from Mira")}</span>${esc(n.lines[0])}</span></summary>
      <p>${n.lines.slice(1).map(esc).join(" ")}</p>
    </details>`);
  }

  // ---------------------------------------------------------------------------
  // The Story Book (#/story, and #/journal for the Sparks tab)
  // ---------------------------------------------------------------------------
  function viewBook(opts = {}) {
    const tab = opts.tab || "chapters";
    const seen = slice().seen;
    const learned = new Set(lessonsLearned());
    const cur = (() => { try { return currentRealmKey(); } catch { return null; } })();
    const waiting = nextUnread(cur);
    const icon = (n) => (window.TrialHud ? window.TrialHud.icon(n) : "");

    // A page that is open is one row to tap; the ones still shut are counted in
    // a line under them, with what opens the next.
    const pageRow = (id) => {
      const b = BEATS[id].beat, rd = !!seen[id], les = LESSONS[b.lesson];
      return `<li class="sb-page ${rd ? "read" : "new"}"><button type="button" data-action="story-play" data-beat="${esc(id)}">
        <span class="sb-mark" aria-hidden="true">${rd ? icon("check") : ""}</span>
        <span class="li-t"><strong>${esc(L(b.title))}</strong>${les ? `<span class="li-s">${esc(L(les.title))}</span>` : ""}</span>
        <span class="sb-go">${rd ? T("st.again", "Again") : T("st.readNow", "Read")}</span>
      </button></li>`;
    };
    const lockOf = (ch, b) => {
      if (ch.kind === "finale") return T("st.lockFin", "Opens when every lantern is lit");
      if (ch.kind === "road") return b === ch.beats[0] ? T("st.lockRoad0", "Opens when you walk down into the valley") : T("st.lockRoad", "The next page is somewhere in the valley");
      if (ch.kind === "hut") return TF("st.lockHut2", "The next page opens after {n} finished trials", { n: b.at });
      if (b.id.endsWith(".open")) return T("st.lockOpen", "Opens when you begin this realm");
      const m = /\.a(\d)$/.exec(b.id);
      return TF("st.lockTrial2", "The next page opens after trial {n}", { n: b.closes ? levelsOf(ch.realm) : m ? +m[1] + 1 : 1 });
    };
    const chapterBlock = (ch, isNow) => {
      const k = ch.realm;
      if (k && !isOpenRealm(k)) return "";
      const face = ch.resident || (ch.kind === "hut" ? "mira" : ch.kind === "road" ? "nana" : null);
      const open = ch.beats.filter((b) => isUnlocked(b.id)), shut = ch.beats.filter((b) => !isUnlocked(b.id));
      const read = open.filter((b) => seen[b.id]).length, lit = k ? realmLit(k) : false;
      // Every realm's first page can be read from the start; "New" is kept for
      // pages the player's own trials have turned.
      const fresh = open.some((b) => !seen[b.id] && !b.id.endsWith(".open"));
      const realmName = k ? (() => { try { return realmOf(k).realmName; } catch { return ""; } })() : "";
      const head = `<span class="sb-portrait" aria-hidden="true">${face ? portrait(face, 44) : icon("lamp")}</span>
          <span class="li-t"><strong>${esc(L(ch.title))}</strong><span class="li-s">${open.length ? [esc(realmName), TF("st.readOf", "{a} of {b} read", { a: read, b: ch.beats.length })].filter(Boolean).join(" · ") : esc(lockOf(ch, shut[0]))}</span></span>`;
      if (!open.length) return `<div class="sb-chapter shut">${head}</div>`;
      return `<details class="fold sb-chapter${lit ? " lit" : ""}"${isNow ? " open" : ""}>
        <summary>${head}${fresh ? `<span class="sb-new">${T("st.new", "New")}</span>` : ""}</summary>
        <div class="fold-b"><ol class="lines sb-pages">${open.map((b) => pageRow(b.id)).join("")}</ol>
        ${shut.length ? `<p class="sb-more">${esc(lockOf(ch, shut[0]))}</p>` : ""}</div>
      </details>`;
    };
    // The one chapter that starts open: where the next page is, else where the
    // player is walking.
    const nowCh = (waiting && BEATS[waiting] && BEATS[waiting].chapter) || CHAPTERS.find((c) => c.realm && c.realm === cur) || null;

    const lessonList = (kind) => {
      const all = Object.keys(LESSONS).filter((id) => LESSONS[id].kind === kind);
      const have = all.filter((id) => learned.has(id));
      return `<div class="sb-lessons ${kind}">
        <h2>${kind === "why" ? T("st.kindWhy", "Why fears start and stay") : T("st.kindWay", "How fears unwind")}
          <small>${TF("st.haveOf", "{a} of {b}", { a: have.length, b: all.length })}</small></h2>
        <ul class="lines">${have.map((id) => { const l = LESSONS[id]; return `<li class="li"><span class="ms-i" aria-hidden="true">${l.icon}</span><span class="li-t"><strong>${esc(L(l.title))}</strong><span class="li-q">${esc(L(l.body))}</span></span></li>`; }).join("")}</ul>
        ${all.length > have.length ? `<p class="sb-more">${TF("st.moreToFind2", "{n} more to find. Each new page of the story adds one.", { n: all.length - have.length })}</p>` : ""}
      </div>`;
    };

    const tabs = [["chapters", T("st.tabStory2", "Story")], ["learned", T("st.tabLearned2", "Lessons")], ["sparks", T("st.tabSparks2", "Sparks")]];
    const sparks = typeof opts.sparksHTML === "string" ? opts.sparksHTML : "";
    return `
    <div class="page story-book" id="storyBook">
      ${pageHeadHTML(T("st.bookH", "The Lanterns of the Valley"), T("st.bookP2", "Nine lanterns, one valley, and a keeper who won't talk about the ninth. Each trial you finish turns a page."))}
      ${lanternsHTML({ names: true, big: true, current: cur })}
      <div class="seg" role="tablist">${tabs.map(([id, label]) => `<button type="button" role="tab" class="sb-tab" data-sbtab="${id}" aria-selected="${id === tab}">${label}</button>`).join("")}</div>
      <div class="sb-tabpanel" data-sbpanel="chapters" ${tab === "chapters" ? "" : "hidden"}>
        ${waiting ? cardHTML(waiting) : `<button class="btn-primary sb-on" data-action="story-continue">${T("st.continueTrial", "Continue the journey →")}</button>`}
        <div class="folds">${CHAPTERS.map((ch) => chapterBlock(ch, ch === nowCh)).join("")}</div>
      </div>
      <div class="sb-tabpanel" data-sbpanel="learned" ${tab === "learned" ? "" : "hidden"}>
        <div class="folds">${foldHTML("sb-whatis", T("st.whatIsH", "What is a phobia?"), "", `<p>${T("st.whatIsP", "A specific phobia is a fear of one particular thing or situation that is far stronger than the real danger, lasts for months, and makes you avoid it or get through it with intense distress. It's one of the most common anxiety problems — and one of the most treatable. Each page of this story carries one piece of how it works.")}</p>`, !learned.size)}</div>
        ${lessonList("why")}${lessonList("way")}
      </div>
      <div class="sb-tabpanel" data-sbpanel="sparks" ${tab === "sparks" ? "" : "hidden"}>${sparks}</div>
    </div>`;
  }
  function mountBook() {
    const root = document.getElementById("storyBook");
    if (!root) return;
    root.querySelectorAll(".sb-tab").forEach((btn) => btn.addEventListener("click", () => {
      const id = btn.dataset.sbtab;
      root.querySelectorAll(".sb-tab").forEach((b) => b.setAttribute("aria-selected", String(b === btn)));
      root.querySelectorAll(".sb-tabpanel").forEach((p) => { p.hidden = p.dataset.sbpanel !== id; });
    }));
  }


  // ---------------------------------------------------------------------------
  // Styles. The page player is always a dark, lit-from-within scene (like the
  // 3D stage); the inline pieces follow the app's theme tokens.
  // ---------------------------------------------------------------------------
  const CSS = `
  .story-ov { position: fixed; inset: 0; z-index: 10050; display: flex; flex-direction: column; background: #070a14; color: #eef2fb;
    animation: stIn .28s ease-out; overscroll-behavior: contain; -webkit-tap-highlight-color: transparent; cursor: pointer; }
  .story-ov.out { opacity: 0; transition: opacity .2s ease; }
  @keyframes stIn { from { opacity: 0; } to { opacity: 1; } }
  .st-scene { position: relative; flex: 1 1 auto; min-height: 26vh; overflow: hidden; }
  .st-scene svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .st-scene::after { content: ""; position: absolute; inset: 0; pointer-events: none;
    background: linear-gradient(to bottom, rgba(7,10,20,.55) 0%, rgba(7,10,20,0) 28%, rgba(7,10,20,0) 72%, rgba(7,10,20,.92) 100%); }
  .st-top { position: absolute; top: calc(10px + env(safe-area-inset-top, 0px)); left: 14px; right: 14px; z-index: 2;
    display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .st-chapter { font-size: 12px; letter-spacing: .08em; text-transform: uppercase; opacity: .9; text-shadow: 0 1px 4px rgba(0,0,0,.7); }
  html[dir="rtl"] .st-chapter { letter-spacing: 0; text-transform: none; font-size: 13px; }
  .st-skip { min-height: 36px; padding: 6px 14px; border-radius: 999px; border: 1px solid rgba(255,255,255,.22); background: rgba(10,14,26,.55);
    color: #eef2fb; font: inherit; font-size: 13px; cursor: pointer; }
  .st-card { position: relative; width: min(680px, 100%); margin: 0 auto; cursor: default;
    padding: 18px 20px calc(16px + env(safe-area-inset-bottom, 0px));
    background: linear-gradient(to bottom, rgba(16,22,40,.97), rgba(10,14,28,.99));
    border: 1px solid rgba(255,255,255,.08); border-bottom: none; border-radius: 22px 22px 0 0; box-shadow: 0 -20px 60px rgba(0,0,0,.5); }
  @media (min-width: 720px) { .st-card { margin-bottom: 4vh; border-radius: 22px; border-bottom: 1px solid rgba(255,255,255,.08); } }
  .st-page-title { font-size: 12px; opacity: .6; margin-bottom: 10px; letter-spacing: .04em; }
  .st-card { display: flex; flex-direction: column; max-height: 74vh; max-height: 74dvh; box-sizing: border-box; }
  .st-body { min-height: 150px; flex: 1 1 auto; overflow-y: auto; overscroll-behavior: contain; padding: 4px; margin: -4px; }
  .st-opts { display: flex; flex-direction: column; gap: 8px; margin-top: 14px; }
  .st-opt { min-height: 46px; padding: 10px 14px; border-radius: 14px; border: 1px solid rgba(255,207,110,.4); background: rgba(255,207,110,.07);
    color: inherit; font: inherit; font-size: 15.5px; line-height: 1.4; text-align: start; cursor: pointer; }
  .st-opt:hover { background: rgba(255,207,110,.15); }
  .st-opt:focus-visible { outline: 2px solid #ffcf6e; outline-offset: 2px; }
  .st-opt.on { border-color: #ffcf6e; background: rgba(255,207,110,.2); }
  .st-opts.answered .st-opt:not(.on) { opacity: .5; }
  .st-text.st-reply { margin-top: 14px; animation: stPanel .38s cubic-bezier(.22,1,.36,1); }
  .st-text.st-reply[hidden] { display: none; }
  .st-next:disabled { opacity: .4; cursor: default; }
  .st-body.in .st-panel { animation: stPanel .38s cubic-bezier(.22,1,.36,1); }
  @keyframes stPanel { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
  .st-who { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
  .st-portrait, .sc-portrait, .sb-portrait, .mn-portrait { border-radius: 50%; overflow: hidden; background: rgba(255,255,255,.07);
    flex: 0 0 auto; display: grid; place-items: center; }
  .st-portrait svg, .sc-portrait svg, .sb-portrait svg, .mn-portrait svg { display: block; }
  .st-portrait { width: 64px; height: 64px; box-shadow: 0 0 0 2px rgba(255, 214, 140, .35), 0 6px 18px rgba(0,0,0,.4); }
  .cast-face { display: block; width: 100%; height: 100%; }
  img.cast-face { object-fit: cover; background: radial-gradient(circle at 50% 30%, #4a4360 0%, #1a2036 70%); }
  @keyframes castIn { from { opacity: .2; } to { opacity: 1; } }
  .st-who b { display: block; font-size: 15px; }
  .st-who small { display: block; font-size: 12px; opacity: .65; }
  .st-text { font-family: Georgia, "Iowan Old Style", "Palatino Linotype", serif; font-size: 18px; line-height: 1.6; margin: 0; color: #e8edf8; }
  html[dir="rtl"] .st-text { font-family: inherit; font-size: 17px; line-height: 1.95; }
  .st-panel.narr .st-text { font-style: italic; color: #f3e6c8; }
  html[dir="rtl"] .st-panel.narr .st-text { font-style: normal; }
  .st-lesson { border-radius: 14px; padding: 12px 14px; background: rgba(124,209,197,.09); border: 1px solid rgba(124,209,197,.32); }
  .st-lesson.why { background: rgba(165,180,252,.09); border-color: rgba(165,180,252,.34); }
  .st-lesson-kind { display: block; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; opacity: .75; margin-bottom: 4px; }
  html[dir="rtl"] .st-lesson-kind { letter-spacing: 0; font-size: 12px; }
  .st-lesson strong { display: block; font-size: 16px; margin-bottom: 4px; }
  .st-lesson p { margin: 0; font-size: 14.5px; line-height: 1.55; opacity: .92; }
  .st-nextline { margin: 12px 0 0; font-size: 14px; opacity: .78; }
  .st-foot { display: flex; align-items: center; gap: 10px; margin-top: 14px; }
  .st-dots { display: flex; gap: 6px; flex: 1; }
  .st-dots i { width: 7px; height: 7px; border-radius: 50%; background: rgba(255,255,255,.2); }
  .st-dots i.on { background: #ffcf6e; }
  .st-back { min-width: 44px; min-height: 44px; border-radius: 12px; border: 1px solid rgba(255,255,255,.14); background: transparent;
    color: inherit; font-size: 22px; line-height: 1; cursor: pointer; }
  html[dir="rtl"] .st-back { transform: scaleX(-1); }
  .st-next { min-height: 44px; padding: 10px 22px; }
  body.story-open { overflow: hidden; }
  .st-lamp { display: grid; place-items: center; font-size: 26px; }
  .st-lantern .st-flame { animation: stFlicker 2.4s ease-in-out infinite; }
  .st-lantern.ignite .st-glow { animation: stIgnite 1.6s ease-out; }
  @keyframes stFlicker { 0%, 100% { opacity: 1; } 45% { opacity: .78; } 60% { opacity: .95; } }
  @keyframes stIgnite { from { opacity: 0; } }

  .story-card { display: grid; grid-template-columns: auto 1fr auto; gap: 12px; align-items: center; padding: 14px; margin: 14px 0;
    border-radius: 16px; text-align: start; background: linear-gradient(135deg, rgba(255,207,110,.10), rgba(165,180,252,.07));
    border: 1px solid rgba(255,207,110,.36); }
  .story-card.closes { border-color: rgba(255,207,110,.75); box-shadow: 0 0 34px rgba(255,190,90,.16); }
  .story-card.read { opacity: .8; border-style: dashed; }
  .sc-portrait { width: 54px; height: 54px; }
  .sc-kicker { display: block; font-size: 12px; color: var(--star, #fcd34d); font-weight: 700; margin-bottom: 2px; }
  .sc-title { display: block; font-size: 16px; }
  .sc-quote { margin: 4px 0 0; font-size: 13.5px; opacity: .9; font-style: italic; line-height: 1.45; }
  html[dir="rtl"] .sc-quote { font-style: normal; }
  .sc-read { white-space: nowrap; }
  @media (max-width: 560px) { .story-card { grid-template-columns: auto 1fr; } .sc-read { grid-column: 1 / -1; width: 100%; } }

  .lanterns { list-style: none; display: flex; justify-content: center; gap: 10px; padding: 0; margin: 10px 0; flex-wrap: wrap; }
  .ln { display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 34px; }
  .ln-lamp { position: relative; width: 22px; height: 30px; border-radius: 6px 6px 8px 8px; border: 2px solid rgba(255,255,255,.25);
    background: rgba(20,24,40,.6); }
  .ln-lamp i { position: absolute; inset: 3px; border-radius: 4px; opacity: calc(.08 + var(--f) * .92);
    background: radial-gradient(circle at 50% 62%, #ffe2a3, #ff9f3a 58%, transparent 76%); }
  .ln.lit .ln-lamp { border-color: #ffcf6e; box-shadow: 0 0 16px rgba(255,190,90,.55); }
  .ln.cur .ln-lamp { outline: 2px solid var(--accent, #7cd1c5); outline-offset: 2px; }
  .ln-flames { display: flex; gap: 2px; }
  .ln-flames b { width: 4px; height: 4px; border-radius: 50%; background: rgba(255,255,255,.2); }
  .ln-flames b.on { background: #ffcf6e; }
  .ln-name { font-size: 12px; opacity: .8; max-width: 84px; text-align: center; line-height: 1.2; }
  .lanterns.big .ln-lamp { width: 28px; height: 38px; }
  .story-book .lanterns { gap: 16px 0; margin: 0; }
  .story-book .ln { width: 20%; min-width: 0; padding-inline: 3px; box-sizing: border-box; }
  @media (min-width: 640px) { .story-book .ln { width: 11.1%; } }
  body.light-mode .ln-lamp { background: #2a3048; }
  .st-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

  .st-focus { border-inline-start: 3px solid var(--star, #fcd34d); padding: 10px 12px; margin: 12px 0; border-radius: 0 12px 12px 0;
    background: rgba(252,211,77,.07); text-align: start; }
  html[dir="rtl"] .st-focus { border-radius: 12px 0 0 12px; }
  .st-focus-k { font-size: 12px; font-weight: 700; color: var(--star, #fcd34d); }
  .st-focus p { margin: 4px 0 2px; font-size: 15px; line-height: 1.45; }
  .st-focus small { display: block; opacity: .68; font-size: 12px; }

  .mira-note { display: flex; gap: 10px; align-items: flex-start; padding: 12px; margin: 0 0 12px; border-radius: 14px; text-align: start;
    background: rgba(255,248,230,.06); border: 1px dashed rgba(255,207,110,.42); }
  .mn-portrait { width: 40px; height: 40px; }
  .mn-k { font-size: 12px; font-weight: 700; color: #ffcf6e; }
  .mira-note p { margin: 4px 0 2px !important; font-size: 13.5px !important; line-height: 1.5; opacity: .92 !important; }
  .mn-sig { font-size: 12px; opacity: .6; font-style: italic; }

  .sb-tabpanel { display: flex; flex-direction: column; gap: 20px; }
  .sb-tabpanel[hidden] { display: none; }
  .sb-tabpanel > * { margin: 0; }
  .sb-on { width: 100%; min-height: 56px; border-radius: 16px; font-size: 16.5px; font-weight: 750; }
  .sb-portrait { flex: none; width: 44px; height: 44px; }
  .sb-portrait > .hi { width: 24px; height: 24px; color: var(--lamp-ink); }
  .fold.sb-chapter > summary, .sb-chapter.shut { min-height: 68px; gap: 14px; }
  .sb-chapter.shut { display: flex; align-items: center; padding: 8px 2px; border-bottom: 1px solid var(--border); }
  .sb-chapter.shut .sb-portrait { opacity: .45; filter: grayscale(1); }
  .sb-chapter.shut strong { font-weight: 600; color: var(--muted); }
  .sb-chapter.lit .sb-portrait { box-shadow: 0 0 0 2px var(--lamp); }
  .sb-new { flex: none; padding: 3px 10px; border-radius: 999px; background: rgba(255, 190, 90, .16); color: var(--lamp-ink); font-size: 12.5px; font-weight: 700; }
  .sb-page > button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 56px; padding: 8px 0; border: 0; border-radius: 0; background: none; color: inherit; font: inherit; text-align: start; cursor: pointer; }
  .sb-page + .sb-page { border-top: 1px solid var(--border); }
  .sb-mark { flex: none; display: grid; place-items: center; width: 24px; height: 24px; color: var(--muted); }
  .sb-mark .hi { width: 18px; height: 18px; }
  .sb-page.new .sb-mark::before { content: ""; width: 9px; height: 9px; border-radius: 50%; background: var(--lamp); }
  .sb-page.read strong { font-weight: 550; }
  .sb-go { flex: none; font-size: 14px; font-weight: 600; color: var(--muted); }
  .sb-page.new .sb-go { color: var(--lamp-ink); }
  .sb-page > button:hover .sb-go { text-decoration: underline; text-underline-offset: 3px; }
  .sb-lessons { display: flex; flex-direction: column; gap: 4px; }
  .sb-more { margin: 0; font-size: 14px; color: var(--muted); }
  @media (prefers-reduced-motion: reduce) {
    .story-ov, .st-body.in .st-panel, .st-lantern .st-flame, .st-lantern.ignite .st-glow { animation: none !important; }
  }`;
  try {
    const st = document.createElement("style");
    st.id = "story-css";
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  } catch {}

  // ---------------------------------------------------------------------------
  // Persian for the chrome above (the pages themselves carry their own).
  // ---------------------------------------------------------------------------
  const FA = {
    "st.skip": "رد شو", "st.back": "قبلی", "st.next": "بعدی", "st.continue": "ادامه",
    "st.kindWhy": "چرا ترس‌ها شروع می‌شوند و می‌مانند", "st.kindWay": "ترس‌ها چطور فروکش می‌کنند",
    "st.cardLit": "فانوس روشن شد — صفحهٔ آخرِ این فصل", "st.cardNew": "صفحه‌ای تازه · {ch}",
    "st.read": "صفحه را بخوان", "st.readNow": "بخوان", 
    "st.lanternAria": "{realm}: {n} از {m} شعله",
    "st.focusK": "تمرینِ امروز", "st.focusWhy": "این آزمون را تمام کن تا صفحهٔ بعدیِ داستان ورق بخورد: «{t}»",
    "st.noteEarly": "دفعهٔ پیش زودتر از «{trial}» بیرون آمدی. این مجاز است — و امروز فرصتی تازه است.",
    "st.noteDrop3": "دفعهٔ پیش، در {realm}، در بدترین لحظه به ترست {peak} از ۱۰ دادی و آخرش {now} از ۱۰. تا آخر ماندی.",
    "st.noteDid": "دفعهٔ پیش با «{trial}» در {realm} رو‌به‌رو شدی.",
    "st.noteRounds": "دفعهٔ پیش {n} دور «{trial}» رفتی. در بدترین لحظهٔ دورِ اول به ترست {a} از ۱۰ دادی و در دورِ آخر {b} از ۱۰.",
    "st.noteSleep2": "خواب یک شب فرصت داشته آن یادگیری را جا بیندازد و هر چه حالا انجام بدهی روی همان می‌نشیند.",
    "st.noteSpaced2": "از آن موقع فاصله افتاده. پخش کردنِ تمرین به این شکل کمک می‌کند ترس کم‌تر برگردد.",
    "st.noteBreak": "{n} روز گذشته. اگر ترس بلندتر به نظر می‌رسد، پس از وقفه عادی است — یک پله پایین‌تر شروع کن؛ سریع‌تر از بارِ اول پایین می‌آید.",
    "st.lockFin": "وقتی همهٔ فانوس‌ها روشن شوند باز می‌شود",
    "st.cardHut": "چراغِ کلبهٔ میرا روشن است", "st.cardPro": "همه‌چیز از کجا شروع شد", "st.cardFin": "هر نُه فانوس روشن است. گوش کن.",
    "st.answerAria": "جوابِ تو",
    "st.lockRoad0": "وقتی به دره قدم بگذاری باز می‌شود", "st.lockRoad": "صفحهٔ بعدی جایی در دره است",
    "st.lockOpen": "با شروعِ این قلمرو باز می‌شود", 
    "st.haveOf": "{a} از {b}", 
    "st.bookH": "فانوس‌های دره",
    "st.continueTrial": "ادامهٔ سفر ←", 
    "st.bookP2": "نُه فانوس، یک دره، و فانوس‌بانی که از نهمی حرف نمی‌زند. هر آزمونی که تمام می‌کنی صفحه‌ای ورق می‌خورد.", "st.lockHut2": "صفحهٔ بعدی پس از {n} آزمونِ تمام‌شده باز می‌شود", "st.lockTrial2": "صفحهٔ بعدی پس از آزمون {n} باز می‌شود", "st.moreToFind2": "{n} مورد دیگر مانده. هر صفحهٔ تازهٔ داستان یکی اضافه می‌کند.", "st.new": "تازه", "st.readOf": "{a} از {b} خوانده شده", "st.tabStory2": "داستان", "st.tabLearned2": "درس‌ها", "st.tabSparks2": "جرقه‌ها", "st.again": "دوباره",
    "st.whatIsH": "فوبیا چیست؟",
    "st.whatIsP": "فوبیای خاص ترس از یک چیز یا موقعیتِ مشخص است که بسیار بیشتر از خطرِ واقعی است، ماه‌ها ادامه پیدا می‌کند، و باعث می‌شود از آن دوری کنی یا با پریشانیِ شدید تحملش کنی. یکی از رایج‌ترین مشکلاتِ اضطرابی است — و یکی از درمان‌پذیرترین‌ها. هر صفحهٔ این داستان تکه‌ای از چگونگیِ کارکردِ آن را با خود دارد.",
  };
  try { if (window.I18n && window.I18n.registerLang) window.I18n.registerLang("fa", FA); } catch {}

  window.Story = {
    CHAPTERS, LESSONS, CAST, BEATS, ORDER,
    play, isSeen, markSeen, isUnlocked, pendingBefore, pendingAfter, nextUnread, lastRead,
    finaleNext, sideWaiting, choiceOf, totalFlames,
    beatTitle: (id) => (BEATS[id] ? L(BEATS[id].beat.title) : ""),
    beatAfterTrial, focusFor, focusHTML, cardHTML, gateHTML, lanternsHTML, recapLine, morningNoteHTML,
    viewBook, mountBook, chapterOfRealm, chapterLabel, pagesRead, titleOf, sceneSVG, portrait,
    get isOpen() { return !!_open; },
  };
})();
