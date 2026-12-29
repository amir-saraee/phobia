// Nima, and the landing outside his room at night: what is said there. The page
// it is said on is walk.js; the landing itself is src/3d/realms/walk.js.

Walk.add("nima", ({ L, scn, kept, stay: beside, ask, page, finish, did }) => {
  // Each page: what Nima says, and what you can answer: [[en, fa], where it
  // goes, gold?]. `where` is another page's name, or a function. `on` happens
  // as the page opens. An answer already given that got you nowhere is not
  // offered twice (`once`).
  const NOTES = [
    ["Number thirty-four. The landing. It was a landing.", "شمارهٔ سی‌وچهار. راهرو. فقط یک راهرو بود."],
    ["I was scared, and I walked anyway.", "ترسیده بودم، و با این حال راه رفتم."],
    ["It's better with somebody. But the last bit was me.", "با یک نفر بهتر است. ولی تکهٔ آخر را خودم رفتم."],
  ];
  const stay = (then) => beside(then, L("Hold to stay beside him", "نگه دار و کنارش بمان"));
  const listen = () => {
    let n = 0; did("stay"); scn().look("stairs");
    ask({ label: L("Hold still and listen", "نگه دار و گوش کن"), secs: 6, during: (k) => { if ((k > 0.3 && n < 1) || (k > 0.72 && n < 2)) { n++; scn().creak(); } }, done: () => page("heard") });
  };
  const PAGES = {
    // ---- outside his door ----
    start: { line: () => (kept().n
      ? ["You came back! I did it on my own on Tuesday. Then on Wednesday I ran again. Can we do a walking one?", "برگشتی! سه‌شنبه تنهایی رفتمش. بعد چهارشنبه باز دویدم. یک بار دیگر راه برویم؟"]
      : ["This is it. My room's behind me and the window's at the other end. I always run this bit. Tonight I want to walk it.", "همین‌جاست. اتاقم پشتِ سرم است و پنجره آن سر. همیشه این تکه را می‌دوم. امشب می‌خواهم راه بروم."]),
      say: [[["We'll go at your speed", "با سرعتِ تو می‌رویم"], "deal", 1], [["What's the worst bit?", "بدترین جایش کجاست؟"], "bits"]] },
    bits: { line: ["The person by the door. And the noise. And the eyes. … It's quite a lot of bits when you say it.", "آن که کنارِ در ایستاده. و آن صدا. و چشم‌ها. … وقتی می‌گویی‌اش خیلی جا می‌شود."],
      say: [[["One bit at a time, then", "پس یکی‌یکی"], "deal", 1]] },
    deal: { line: ["Really slowly. And if I stop, you stop. Deal?", "خیلی آرام. و اگر من ایستادم، تو هم بایست. قبول؟"], say: [[["Deal", "قبول"], () => scn().go(), 1]] },

    // ---- the person by the door ----
    gown: { on: () => { scn().fear(0.8); scn().look("gown", true); }, line: ["Wait. There's somebody there. By the door. They're not moving.", "صبر کن. یکی آن‌جاست. کنارِ در. تکان نمی‌خورد."],
      say: [[["What can you see? Tell me", "چه می‌بینی؟ برایم بگو"], "gownSee", 1], [["It's all right to be scared. I'll stand here with you", "ترسیدن عیبی ندارد. همین‌جا کنارت می‌ایستم"], () => stay("gownStill")], [["There's nothing there. Come on", "چیزی آن‌جا نیست. بیا برویم"], "gownNo"]] },
    gownNo: { on: () => scn().fear(0.95), once: "nothing", line: ["There is, though. I can see it. Everybody says that, and then I'm still looking at it.", "ولی هست. دارم می‌بینمش. همه همین را می‌گویند، و من هنوز دارم نگاهش می‌کنم."],
      say: [[["You're right. Tell me what you see", "راست می‌گویی. بگو چه می‌بینی"], "gownSee", 1], [["We can just stand here for a bit", "می‌شود فقط کمی همین‌جا بایستیم"], () => stay("gownStill")]] },
    gownStill: { on: () => scn().fear(0.45), line: ["It's still there. But it hasn't done anything. … I'm still scared. But less loud.", "هنوز آن‌جاست. ولی کاری نکرده. … هنوز می‌ترسم. ولی صدایش کمتر شده."],
      say: [[["What does it look like from here?", "از این‌جا چه شکلی است؟"], "gownSee", 1]] },
    gownSee: { on: () => scn().fear(0.4), line: ["A shoulder. An arm. Another arm. It's … they haven't got any feet.", "یک شانه. یک دست. یک دستِ دیگر. این … این که پا ندارد."],
      say: [[["No feet. Do you want to go and see?", "پا ندارد. می‌خواهی بروی ببینی؟"], "gownGo", 1], [["We can stay here a bit first", "می‌شود اول کمی همین‌جا بمانیم"], () => stay("gownReady")]] },
    gownReady: { on: () => scn().fear(0.3), line: ["All right. I think I want to know now.", "خب. فکر کنم حالا دلم می‌خواهد بدانم."], say: [[["I'll be right behind you", "درست پشتِ سرت هستم"], "gownGo", 1]] },
    gownGo: { line: ["You stay where I can see you.", "جایی بمان که ببینمت."], say: [[["I'm here", "همین‌جا هستم"], () => scn().send("gown", "gownIs"), 1]] },
    gownIs: { on: () => { scn().fear(0.05); scn().glad(1); }, line: ["It's Dad's dressing gown. AGAIN. That's number two in my notebook. … Does it count twice if I was scared twice?", "رب‌دوشامبرِ باباست. باز هم! توی دفترم شمارهٔ دو است. … اگر دو بار ترسیده باشم، دو بار حساب می‌شود؟"],
      say: [[["Of course it counts", "معلوم است که حساب می‌شود"], "gownCount", 1], [["What's it like up close?", "از نزدیک چطور است؟"], "gownSoft"]] },
    gownCount: { line: ["Thirty-two, then. Things That Were Actually Something Else. I'll write it down when there's light.", "پس می‌شود سی‌ودو. «چیزهایی که در واقع چیزِ دیگری بودند». وقتی نور بود می‌نویسمش."], say: [[["On we go, then", "پس برویم"], () => scn().go(), 1]] },
    gownSoft: { line: ["Soft. It smells of toast. You can't really be scared of something that smells of toast.", "نرم. بوی نانِ برشته می‌دهد. آدم از چیزی که بوی نانِ برشته می‌دهد نمی‌تواند خیلی بترسد."], say: [[["Good to know. On we go", "خوب شد فهمیدیم. برویم"], () => scn().go(), 1]] },

    // ---- the noise ----
    stairs: { on: () => { scn().fear(0.75); scn().look("stairs"); }, line: ["Did you hear that? Somebody's on the stairs.", "شنیدی؟ یکی روی پله‌هاست."],
      say: [[["Let's listen for it again", "بیا گوش کنیم ببینیم باز می‌آید"], () => listen(), 1], [["Do you want to go back?", "می‌خواهی برگردیم؟"], "back"], [["Quick, let's run", "زود باش، بدویم"], "run"]] },
    run: { on: () => scn().fear(0.85), once: "run", line: ["That's what I always do! And then I'm in bed, and I still don't know what it was.", "من همیشه همین کار را می‌کنم! بعد توی تختم هستم و هنوز نمی‌دانم چه بود."],
      say: [[["Then let's stay and find out", "پس بمانیم و بفهمیم"], () => listen(), 1], [["Would you rather go back?", "دلت می‌خواهد برگردیم؟"], "back"]] },
    back: { on: () => { scn().fear(0.55); scn().look("door"); }, once: "back", line: ["Can we? … It's nine steps back. It's nine steps on, too. I counted.", "می‌شود؟ … نُه قدم تا عقب است. تا جلو هم نُه قدم است. شمردم."],
      say: [[["It's up to you. I'll come either way", "خودت بگو. هر طرف بروی می‌آیم"], "on", 1]] },
    on: { on: () => { scn().fear(0.45); scn().look("stairs"); }, line: ["On. But can we listen first? I want to know what it is.", "جلو. ولی اول گوش کنیم؟ می‌خواهم بدانم چیست."], say: [[["Let's listen", "گوش کنیم"], () => listen(), 1]] },
    heard: { on: () => { scn().fear(0.2); }, line: ["It's the same stair! The third one. Nobody would stand on the third stair all night. … Mum says houses stretch when they cool down. Like cats.", "همان پله است! سومی. هیچ‌کس تمامِ شب روی پلهٔ سوم نمی‌ایستد. … مامان می‌گوید خانه‌ها وقتی خنک می‌شوند کش می‌آیند. مثلِ گربه."],
      say: [[["You worked that out by listening", "با گوش دادن فهمیدی‌اش"], "night", 1]] },
    night: { on: () => scn().glad(0.6), line: ["Goodnight, stairs.", "شب به‌خیر، پله‌ها."], say: [[["Goodnight, stairs", "شب به‌خیر، پله‌ها"], () => scn().go(), 1]] },

    // ---- the eyes ----
    eyes: { on: () => { scn().fear(0.7); scn().look("cupboard", true); }, line: ["That one's got eyes. Two. They're looking at me.", "آن یکی چشم دارد. دو تا. دارند نگاهم می‌کنند."],
      say: [[["What else could they be?", "دیگر چه می‌توانند باشند؟"], "eyesElse", 1], [["Put the light on, if you like", "اگر دوست داری چراغ را روشن کن"], () => scn().send("switch", "lit")], [["I'll go and look for you", "من به‌جایت می‌روم نگاه می‌کنم"], "eyesYou"]] },
    eyesYou: { once: "look", line: ["Then it's you who knows. I want to be the one who knows. Will you stand by me, though?", "آن وقت تو می‌دانی، نه من. می‌خواهم خودم بدانم. ولی کنارم می‌ایستی؟"],
      say: [[["Right beside you. What could they be?", "درست کنارت. چه می‌توانند باشند؟"], "eyesElse", 1], [["Do you want the light on first?", "می‌خواهی اول چراغ را روشن کنی؟"], () => scn().send("switch", "lit")]] },
    eyesElse: { on: () => scn().fear(0.35), line: ["Two spoons. Two moons. A very short person with two torches. … Handles? They might be handles.", "دو تا قاشق. دو تا ماه. یک آدمِ خیلی کوتاه با دو تا چراغ‌قوه. … دستگیره؟ شاید دستگیره باشند."],
      say: [[["Only one way to find out", "فقط یک راه دارد که بفهمی"], () => scn().send("cupboard", "towels"), 1]] },
    lit: { on: () => { scn().fear(0.1); scn().look("cupboard"); }, line: ["Oh. Handles. It's the towel cupboard. … If I leave the light on, I'll only be brave when it's on. Can we turn it off and look again?", "اِ. دستگیره. کمدِ حوله‌هاست. … اگر چراغ را روشن بگذارم، فقط وقتی روشن است شجاعم. خاموشش کنیم و دوباره نگاه کنیم؟"],
      say: [[["Good idea. You do it", "فکرِ خوبی است. خودت خاموشش کن"], () => scn().send("switch", "dim"), 1]] },
    dim: { on: () => { scn().fear(0.25); scn().look("cupboard"); }, line: ["They've gone back to being eyes. Nearly. … No. I can see them being handles.", "باز چشم شدند. تقریباً. … نه. می‌بینم که دستگیره‌اند."],
      say: [[["Do you want to open it?", "می‌خواهی بازش کنی؟"], () => scn().send("cupboard", "towels"), 1]] },
    towels: { on: () => { scn().fear(0); scn().glad(1); }, line: ["Towels! Thirty-three: towels. I was scared of TOWELS.", "حوله! سی‌وسه: حوله. از حوله می‌ترسیدم!"],
      say: [[["You were scared, and you opened it", "ترسیده بودی، و با این حال بازش کردی"], () => scn().go(), 1]] },

    // ---- the last of it ----
    last: { on: () => { scn().fear(0.3); scn().look("you"); }, line: ["This is the last bit. I want to do it by myself. You stay here. You don't have to say anything. Just be here.", "این تکهٔ آخر است. می‌خواهم خودم تنها بروم. تو همین‌جا بمان. لازم نیست چیزی بگویی. فقط باش."],
      say: [[["I'll be right here", "همین‌جا هستم"], () => scn().alone(), 1]] },
    window: { on: () => { scn().fear(0); scn().glad(1); }, line: ["I walked! Did you see? My legs wanted to run and I didn't let them. … You can see Mira's lantern from here. I never knew. I was always running.", "راه رفتم! دیدی؟ پاهایم می‌خواستند بدوند و نگذاشتم. … از این‌جا فانوسِ میرا پیداست. نمی‌دانستم. همیشه داشتم می‌دویدم."],
      say: [[["What will you write in the notebook?", "توی دفترت چه می‌نویسی؟"], "write", 1]] },
    write: { line: ["You choose. You were there.", "تو انتخاب کن. تو هم بودی."], say: () => NOTES.map((n, i) => [n, () => finish(i + 1)]) },
  };
  const SINCE = [
    ["I walked it again last night. Halfway along I forgot to be scared, and then I remembered, and I was already at the window.", "دیشب باز راه رفتم. وسطِ راه یادم رفت بترسم، بعد یادم آمد، ولی دیگر رسیده بودم به پنجره."],
    ["I ran it on Sunday. I had a cold. Mira says a bad night isn't the beginning again.", "یکشنبه دویدمش. سرما خورده بودم. میرا می‌گوید یک شبِ بد یعنی از اول شروع کردن نیست."],
    ["I showed my cousin the towel cupboard in the dark. She screamed. I said: what can you see?", "کمدِ حوله‌ها را در تاریکی به دخترعمویم نشان دادم. جیغ زد. گفتم: چه می‌بینی؟"],
  ];
  const TITLE = ["Nima walked the landing", "نیما راهرو را راه رفت"];
  return {
    realm: "dark", scene: "walk", pages: PAGES, notes: NOTES, since: SINCE,
    sound: ["dark", 3, { lv: {}, hour: "night", weather: "clear", place: "bedroom" }],
    words: {
      page: ["Walk with Nima", "همراهِ نیما"], goal: ["Nima wants to walk to the window", "نیما می‌خواهد تا پنجره راه برود"],
      stage: ["A landing at night. Walk with W A S D or the arrow keys, look with the mouse, E to do things.", "راهروی خانه در شب. با W A S D یا جهت‌نماها راه برو، با ماوس نگاه کن، با E کار انجام بده."],
      fail: ["The landing couldn't be drawn on this device just now.", "الان نشد راهرو را روی این دستگاه بکشیم."],
      title: TITLE, kept: ["In Nima's notebook", "در دفترِ نیما"],
      invite: ["You've been all the way down the dark path. I heard. … Can I ask you something? I can't walk our landing at night. I only run it. Would you come with me?", "تو تا تهِ راهِ تاریکی رفته‌ای. شنیدم. … می‌شود چیزی بپرسم؟ من شب‌ها نمی‌توانم در راهروی خانه‌مان راه بروم. فقط می‌دوم. با من می‌آیی؟"],
      asks: ["Nima wants to ask you something", "نیما می‌خواهد چیزی از تو بپرسد"], again: ["Walk the landing with him again", "دوباره همراهش در راهرو راه برو"], no: ["Not tonight", "امشب نه"],
    },
    how: (used, done) => done.stay && !used.gownNo ? ["You didn't tell him there was nothing there. You stayed, you asked what he saw, and he went and looked.", "به او نگفتی چیزی آن‌جا نیست. ماندی، پرسیدی چه می‌بیند، و خودش رفت و نگاه کرد."] : ["You went at his speed, and you let him be the one to look. That is most of helping.", "با سرعتِ او رفتی، و گذاشتی خودش نگاه کند. بیشترِ کمک کردن همین است."],
    // What the scene asks for by name.
    text: { btn: ["Go to him", "برو پیشش"], nod: ["Nod to him", "برایش سر تکان بده"], wait: ["Wait for me!", "صبر کن من هم بیایم!"], slow: ["Not so fast.", "این‌قدر تند نه."], stay: ["No, you stay there. I'm doing this bit.", "نه، تو همان‌جا بمان. این تکه با من است."],
      walk: ["Stay close to Nima. He goes at your speed", "نزدیکِ نیما بمان. پابه‌پای تو می‌آید"], behind: ["Nima has stopped. Go back to him", "نیما ایستاده. برگرد پیشش"], alone: ["Stay where you are", "همان‌جا که هستی بمان"], there: ["Go to him, by the window", "برو پیشش، کنارِ پنجره"] },
  };
});
