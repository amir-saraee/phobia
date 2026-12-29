// The valley by day (#/valley): what is asked, said and remembered there. The
// place itself, and where you stand in it, is src/3d/realms/valley.js, which
// calls the `Valley` object below. Nothing in it is a trial: there's no fear
// scale, no clock and nothing to fail.
//
// Kept per traveler, cs.valley: runs {errand: times}, day/did (today's), step
// (pages of "The tenth lantern" found, src/story.js), at/on (runs and day when
// the last one was), ask (somebody has said where the next piece is),
// marbles/got (found in all, and today's).

window.Valley = (() => {
  const L = (en, fa) => (isRtl() ? fa : en);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const N = (n) => (typeof fnum === "function" ? fnum(n) : String(n));
  const icon = (n) => TrialHud.icon(n);
  const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
  const hash = (n) => { let x = (n * 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; return (x ^ (x >>> 13)) >>> 0; };
  const cast = (id) => (window.Story && Story.CAST[id]) || { name: { en: id, fa: id } };
  const nameOf = (id) => L(cast(id).name.en, cast(id).name.fa);

  // ---------- Kept ----------
  function state() {
    const cs = activeCharSlice(); let v = cs.valley;
    if (!v || typeof v !== "object") v = cs.valley = {};
    if (!v.runs || typeof v.runs !== "object") v.runs = {};
    if (v.day !== today()) { v.day = today(); v.did = []; v.got = []; }
    if (!Array.isArray(v.did)) v.did = []; if (!Array.isArray(v.got)) v.got = [];
    v.step = v.step | 0; v.marbles = v.marbles | 0;
    return v;
  }
  const total = (v = state()) => Object.values(v.runs).reduce((a, b) => a + (b | 0), 0);
  const read = (id) => { try { return Story.isSeen(id); } catch { return false; } };

  // ---------- Errands ----------
  const ERRANDS = {
    water:  { who: "aram", icon: "drop", name: ["Water the garden", "آب دادن به باغچه"],
      ask: ["Five beds are gasping. Fill the can at the fountain; it holds enough for three.", "پنج تا از باغچه‌ها تشنه‌اند. آب‌پاش را از فواره پر کن؛ برای سه تا بس است."],
      thanks: ["Look at them. You can nearly hear it.", "نگاهشان کن. تقریباً صدایش را می‌شود شنید."] },
    post:   { who: "mahin", icon: "book", name: ["Deliver four letters", "رساندنِ چهار نامه"],
      ask: ["Four letters, and I've lost my reading glasses. I'll tell you who, you find the door.", "چهار تا نامه، و من عینکم را گم کرده‌ام. من می‌گویم مالِ کیست، تو درش را پیدا کن."],
      thanks: ["All four? And the right doors? You're hired. There's no pay.", "هر چهار تا؟ درِ درست؟ استخدامی. حقوق هم ندارد."] },
    lamps:  { who: "davud", icon: "lamp", name: ["Light the path lamps", "روشن کردنِ چراغ‌های راه"],
      ask: ["Five lamps are out along the paths. Turn the wick up slowly, and let go while the flame's steady.", "پنج تا از چراغ‌های راه خاموش است. فتیله را آرام بالا بکش و وقتی شعله یکدست شد ول کن."],
      thanks: ["Clean flames, every one. Who taught you that? … I did. Good.", "همه شعلهٔ تمیز. کی یادت داد؟ … من. خوب است."] },
    bells:  { who: "sahar", icon: "call", name: ["Play the bells", "نواختنِ زنگ‌ها"],
      ask: ["I'll play you a line, you play it back. Three lines. The bells don't mind mistakes.", "من یک خط می‌زنم، تو همان را بزن. سه خط. زنگ‌ها از اشتباه ناراحت نمی‌شوند."],
      thanks: ["They heard that at the far farms. I'd bet on it.", "این را تا مزرعه‌های دور شنیدند. شرط می‌بندم."] },
    tins:   { who: "nima", icon: "ball", name: ["Knock down the tins", "انداختنِ قوطی‌ها"],
      ask: ["Six tins, one ball. Hold to kick harder. My record's two kicks, but it was windy.", "شش قوطی، یک توپ. نگه دار تا محکم‌تر بزنی. رکوردِ من دو ضربه است، ولی باد می‌آمد."],
      thanks: ["That one went over the wall! Did you see it? Again?", "آن یکی از روی دیوار رد شد! دیدی؟ دوباره؟"] },
    tea:    { who: "leyla", icon: "cup", name: ["Make mint tea", "درست کردنِ چای نعناع"],
      ask: ["Mint from Aram's garden, water from the fountain, three glasses. Stop pouring just under the rim.", "نعناع از باغچهٔ آرام، آب از فواره، سه تا استکان. کمی مانده به لبه دست نگه دار."],
      thanks: ["Oh, that's good. That's the good kind. Sit down, it's hot.", "به‌به. این از آن خوب‌هاست. بنشین، داغ است."] },
    sheep:  { who: "bahman", icon: "path", name: ["Bring in the sheep", "آوردنِ گوسفندها"],
      ask: ["Four of them, and not a thought between them. Get behind and walk slowly; they go away from you. The gate's in the corner.", "چهار تا، و بینشان یک فکر هم پیدا نمی‌شود. برو پشتشان و آرام راه برو؛ ازت دور می‌شوند. دروازه آن گوشه است."],
      thanks: ["In, and nobody cross. My father would've given you a stick of your own.", "همه تو رفتند، بی‌دلخوری. پدرم بود یک چوب‌دستی هم به تو می‌داد."] },
    photos: { who: "shirin", icon: "look", name: ["Find where a photo was taken", "پیدا کردنِ جای عکس‌ها"],
      ask: ["Three old photographs of the village. Stand where the photographer stood, and look where they looked.", "سه عکسِ قدیمی از دهکده. جایی بایست که عکاس ایستاده بود و همان طرف را نگاه کن."],
      thanks: ["Exactly there. You can feel it when it lines up, can't you?", "درست همان‌جا. وقتی جور می‌شود حسش می‌کنی، نه؟"] },
  };
  const IDS = Object.keys(ERRANDS), giver = (id) => ERRANDS[id].who, errandOf = (who) => IDS.find((id) => ERRANDS[id].who === who) || null;
  const nm = (id) => L(...ERRANDS[id].name);
  // Three people who could do with a hand today; the rest are glad of one.
  function todays() { const s = hash(today()), out = []; for (let i = 0; out.length < 3; i++) { const id = IDS[hash(s + i * 7919) % IDS.length]; if (!out.includes(id)) out.push(id); } return out; }

  // ---------- The tenth lantern ----------
  // One page each. `who` tells you where to look (`ask`), `find` is where the
  // piece lies (realms/valley.js, FINDS); with no `find` it is handed to you.
  // `need`: how many errands after the last page, or a new day, whichever
  // comes first; letters take longer.
  const STEPS = [
    { beat: "road.1", auto: true },
    { beat: "road.2", who: "davud", find: "forge", need: 1, goal: ["Ask Davud about the moth on your lantern", "از داوود دربارهٔ شب‌پرهٔ روی فانوست بپرس"],
      ask: ["A moth? Stamped? There was a tin of old punches behind the forge, by the wall. My father's, I always thought. Go and look, I daren't let the fire down.", "شب‌پره؟ مُهر شده؟ پشتِ کوره، کنارِ دیوار، یک قوطی سنبهٔ قدیمی هست. همیشه فکر می‌کردم مالِ پدرم است. برو ببین، من نمی‌توانم آتش را ول کنم."] },
    { beat: "road.3", who: "aram", find: "quince", need: 1, goal: ["Ask Aram if Parvaneh left anything here", "از آرام بپرس پروانه چیزی این‌جا گذاشته یا نه"],
      ask: ["Parvaneh… There's a tin in the roots of the old quince, over by the fence. I've dug round it for years. It didn't seem like mine to open.", "پروانه… لای ریشه‌های درختِ بِهِ پیر، آن طرف، یک قوطی هست. سال‌هاست دورش را بیل می‌زنم. فکر نکردم باز کردنش کارِ من باشد."] },
    { beat: "road.4", who: "mahin", find: "gatebox", need: 2, goal: ["Mahin has a letter for you", "مهین نامه‌ای برایت دارد"],
      ask: ["It came. One sheet. And your grandmother's name reminded me: there's a box at the top of the road nobody's emptied in years. Bring me what's in it?", "آمد. یک ورق. و اسمِ مادربزرگت چیزی یادم انداخت: بالای جاده صندوقی هست که سال‌هاست کسی خالی‌اش نکرده. هرچه تویش هست برایم می‌آوری؟"] },
    { beat: "road.5", who: "sahar", find: "bells", need: 1, goal: ["Ask Sahar about the tune Nana hums", "از سحر دربارهٔ آهنگی که مامان‌جون زمزمه می‌کند بپرس"],
      ask: ["Hum it? … No, I don't know it. I might know where it's written. The ringers kept a box in the grass behind the bells.", "زمزمه‌اش کن. … نه، بلدش نیستم. شاید بدانم کجا نوشته‌اند. ناقوس‌زن‌ها یک جعبه داشتند، توی علف‌های پشتِ زنگ‌ها."] },
    { beat: "road.6", who: "nima", find: "den", need: 1, goal: ["Nima says he has something from the jetty", "نیما می‌گوید چیزی از اسکله دارد"],
      ask: ["It's in my box. Behind the tree at the end. You can look, but you can't have the frog's jaw.", "توی جعبه‌ام است. پشتِ درختِ آن ته. می‌توانی نگاه کنی، ولی فکِ قورباغه را نمی‌دهم."] },
    { beat: "road.7", who: "leyla", find: "photo", need: 1, goal: ["Ask Leyla about the old Long Nights", "از لیلا دربارهٔ شب‌یلداهای قدیم بپرس"],
      ask: ["There's a photograph! I had it a minute ago. It's by my front door, I put it down to look for my keys.", "یک عکس هست! همین الان دستم بود. کنارِ درِ خانه‌ام است، گذاشتمش زمین که دنبالِ کلیدم بگردم."] },
    { beat: "road.8", who: "bahman", find: "milestone", need: 1, goal: ["Ask Bahman who left by the road that night", "از بهمن بپرس آن شب کی از جاده رفت"],
      ask: ["Now that's a story. My father told it by the milestone, at the top of the road. He always put his hand behind it at the end. I never asked why. You go and ask it.", "این خودش یک قصه است. پدرم کنارِ سنگِ بالای جاده تعریفش می‌کرد. آخرش همیشه دستش را پشتِ سنگ می‌برد. نپرسیدم چرا. تو برو ازش بپرس."] },
    { beat: "road.9", who: "shirin", find: "fountain", need: 1, goal: ["Show Shirin the scrap of tracing paper", "تکهٔ کاغذِ کالک را به شیرین نشان بده"],
      ask: ["That's torn off a plan. Drafting paper, and a good hand. You'd keep a plan like that dry and close… There's a loose stone in the fountain's rim. I noticed it the first day.", "این از یک نقشه کنده شده. کاغذِ نقشه‌کشی، با دستی ماهر. چنین نقشه‌ای را جای خشک و نزدیک نگه می‌دارند… لبهٔ فواره یک سنگِ لق دارد. روزِ اول دیدمش."] },
    { beat: "road.10", who: "mahin", need: 2, goal: ["A long letter has come. See Mahin", "نامهٔ بلندی آمده. برو پیشِ مهین"],
      ask: ["This one's thick. She's pressed so hard the pen's gone through. Read it with Mira, would you? Don't read it by yourself.", "این یکی کلفت است. آن‌قدر فشار داده که قلم از کاغذ رد شده. با میرا بخوانش، باشد؟ تنهایی نخوان."] },
    { beat: "road.11", who: "mira", need: 1, goal: ["Mira has been writing something", "میرا داشته چیزی می‌نوشته"],
      ask: ["I've had four goes at this. Sit down and tell me if it's any good.", "چهار بار نوشته‌امش. بنشین و بگو خوب شده یا نه."] },
    { beat: "road.12", who: "mira", find: "road", need: 2, goal: ["Mira keeps looking at the road", "میرا مدام جاده را نگاه می‌کند"],
      ask: ["The bus went by the top twenty minutes ago. Somebody got off. They haven't come down. … You go. It should be you.", "اتوبوس بیست دقیقه پیش از بالا رد شد. یکی پیاده شد. پایین نیامده. … تو برو. باید تو باشی."] },
  ];
  const step = () => STEPS[state().step] || null;
  const due = () => { const v = state(), s = step(); return !!s && !s.auto && (v.on !== today() || total(v) - (v.at | 0) >= s.need); };

  // ---------- What people say ----------
  const HELLO = {
    mira: [["You're up. Nobody needs saving today. Have a look round.", "بیدار شدی. امروز کسی نجات لازم ندارد. گشتی بزن."], ["I keep the lanterns in the evenings. In the mornings I keep out of the way.", "عصرها فانوس‌بانم. صبح‌ها سر راهِ کسی نیستم."], ["The paths will wait. They're very good at it.", "راه‌ها صبر می‌کنند. در این کار خیلی واردند."]],
    aram: [["Mind the lettuces. They're having a difficult week.", "مواظبِ کاهوها باش. هفتهٔ سختی داشته‌اند."], ["I talk to the tomatoes. They don't answer, which is why I like them.", "با گوجه‌ها حرف می‌زنم. جواب نمی‌دهند، برای همین دوستشان دارم."], ["Smell that? That's rain tomorrow. Or it's the compost.", "بو را حس می‌کنی؟ فردا باران می‌آید. یا بوی کود است."]],
    leyla: [["Sit, sit! No, not there, that one wobbles. Well, they both wobble.", "بنشین، بنشین! نه، آن‌جا نه، آن یکی لق است. خب، هر دو لق‌اند."], ["I made a list of things to do today and I've lost it. So: tea.", "یک فهرست از کارهای امروز نوشتم و گمش کردم. پس: چای."], ["Is that a new face or the same one with more sleep? Suits you.", "چهره‌ات تازه است یا همان است با خوابِ بیشتر؟ بهت می‌آید."]],
    bahman: [["Have I told you about the ram that could count? He couldn't, as it turned out.", "قصهٔ قوچی را که شمردن بلد بود گفته‌ام؟ آخرش معلوم شد بلد نیست."], ["That white one's called Minister. She does nothing and she's always in the way.", "آن سفیده اسمش وزیر است. کاری نمی‌کند و همیشه سرِ راه است."], ["Good grass this year. You could nearly eat it yourself. Don't.", "علفِ امسال خوب است. آدم وسوسه می‌شود خودش بخورد. نخور."]],
    sahar: [["Stand just there a second. … No, I only wanted to see how the sound falls.", "یک لحظه همان‌جا بایست. … چیزی نیست، می‌خواستم ببینم صدا کجا می‌نشیند."], ["Each of these has a name. The small one's Impatience.", "هر کدام از این‌ها اسم دارد. اسمِ آن کوچیکه بی‌صبر است."], ["You can hear the whole village from here, if you don't talk. Which we're doing.", "اگر حرف نزنی، از این‌جا صدای کلِ دهکده را می‌شنوی. که داریم می‌زنیم."]],
    nima: [["I've counted everything in the square. Four hundred and six. That's only the stones that are square.", "همه‌چیزِ میدان را شمرده‌ام. چهارصد و شش. تازه فقط سنگ‌های چهارگوش."], ["Do you know what a frog's jaw looks like? I do.", "می‌دانی فکِ قورباغه چه شکلی است؟ من می‌دانم."], ["I lost a marble here somewhere. I lose three a day. It's a system.", "یک تیله همین‌جاها گم کردم. روزی سه تا گم می‌کنم. برنامه‌ام است."]],
    shirin: [["I've drawn that roof six times and it's still leaning. It might be the roof.", "شش بار آن سقف را کشیده‌ام و هنوز کج است. شاید سقف واقعاً کج است."], ["I came for a weekend. That was in the spring.", "برای آخرِ هفته آمده بودم. بهار بود."], ["Don't look at the picture. Look at that. That's the good one.", "نقاشی را نگاه نکن. آن‌جا را نگاه کن. اصلش آن است."]],
    davud: [["Morning! Don't touch that. Or that. That's fine, touch that.", "صبح به‌خیر! به آن دست نزن. به آن هم. آن یکی عیب ندارد، دست بزن."], ["Golnar says I should wear gloves. I do wear gloves. I wear them home.", "گلنار می‌گوید دستکش بپوش. می‌پوشم. تا خانه می‌پوشم."], ["It's a hinge. People don't thank you for a hinge. They'd notice without one, though.", "لولاست. کسی برای لولا تشکر نمی‌کند. ولی نباشد می‌فهمند."]],
    mahin: [["Nothing for you today, but it's early, and I've dropped a sack.", "امروز چیزی برایت نیامده، ولی هنوز زود است، و یک کیسه از دستم افتاده."], ["I read the postcards. Everybody reads the postcards. That's what they're for.", "کارت‌پستال‌ها را می‌خوانم. همه می‌خوانند. اصلاً برای همین است."], ["My grandson's walking. Into things, mostly.", "نوه‌ام راه می‌رود. بیشتر به این‌ور و آن‌ور."]],
    nana: [["I've been up since five. There's a great deal here that wants straightening.", "از پنج بیدارم. این‌جا خیلی چیزها هست که باید مرتب شود."], ["That tree. I said. Who's been pruning it, a goat?", "آن درخت. گفته بودم. کی هَرَسش کرده، بز؟"], ["Mira's asked me to stay for supper every day this week. I've started to think she means it.", "میرا این هفته هر روز گفته برای شام بمانم. کم‌کم دارم فکر می‌کنم جدی می‌گوید."], ["Have you eaten? … That's not eating.", "چیزی خورده‌ای؟ … به این نمی‌گویند خوردن."]],
  };
  // The paths, by the people who have stopped walking them.
  const REALM_OF = { aram: "dogs", leyla: "spiders", bahman: "snakes", sahar: "heights", nima: "dark", shirin: "enclosed", davud: "needles", mahin: "flying", mira: "water" };

  // Words the scene asks for by name.
  const TEXT = {
    talk: ["Talk to {name}", "حرف زدن با {name}"], "find.btn": ["See what it is", "ببین چیست"], "find.nana": ["Go to her", "برو پیشش"],
    "marble.btn": ["Pick up the marble", "برداشتنِ تیله"], "sign.btn": ["Read the signpost", "خواندنِ تابلوی راه‌ها"], "hooks.btn": ["Look at the lanterns", "دیدنِ فانوس‌ها"], "sit.btn": ["Sit for a bit", "کمی نشستن"],
    "water.fill": ["Fill the can at the fountain", "آب‌پاش را از فواره پر کن"], "water.bed": ["Water a dry bed", "به یک باغچهٔ تشنه آب بده"], "water.fillBtn": ["Hold to fill the can", "نگه دار تا پر شود"], "water.bedBtn": ["Hold to water", "نگه دار و آب بده"],
    "post.btn": ["Post it here", "بینداز همین‌جا"],
    "post.to.mira": ["For Mira: under the nine lanterns, green door", "برای میرا: زیرِ نُه فانوس، درِ سبز"], "post.to.leyla": ["For Leyla: the blue door, by the tea table", "برای لیلا: درِ آبی، کنارِ میزِ چای"],
    "post.to.red": ["For the red door, past the forge", "برای درِ قرمز، آن‌طرفِ کوره"], "post.to.yellow": ["For the yellow door, up behind Mira's", "برای درِ زرد، بالاتر از خانهٔ میرا"],
    "post.to.white": ["For the white door, beside the road you came down", "برای درِ سفید، کنارِ جاده‌ای که از آن آمدی"], "post.to.orange": ["For the orange door, behind Leyla's", "برای درِ نارنجی، پشتِ خانهٔ لیلا"],
    "post.wrong": ["Not this door. Look at the colour.", "این در نیست. به رنگش نگاه کن."],
    "lamps.goal": ["Light the lamps that are out", "چراغ‌های خاموش را روشن کن"], "lamps.btn": ["Hold to raise the flame", "نگه دار تا شعله بالا بیاید"], "lamps.low": ["Too low, it went out. A little longer.", "کم بود، خاموش شد. کمی بیشتر."], "lamps.high": ["Too high, it smoked. Let go sooner.", "زیاد بود، دود کرد. زودتر ول کن."],
    "bells.go": ["Stand in front of the bells", "جلوی زنگ‌ها بایست"], "bells.listen": ["Listen…", "گوش کن…"], "bells.play": ["Now you: play it back", "حالا تو: همان را بزن"], "bells.btn": ["I'm listening", "گوش می‌کنم"], "bells.miss": ["Nearly. Listen again.", "نزدیک بود. دوباره گوش کن."],
    "tins.goal": ["Kick the ball at the tins", "توپ را به قوطی‌ها بزن"], "tins.btn": ["Hold, aim, let go", "نگه دار، نشانه بگیر، ول کن"],
    "tea.mint": ["Pick three sprigs of mint in Aram's garden", "سه شاخه نعناع از باغچهٔ آرام بچین"], "tea.fill": ["Fill the kettle at the fountain", "کتری را از فواره پر کن"], "tea.pour": ["Pour three glasses at Leyla's table", "سرِ میزِ لیلا سه استکان بریز"],
    "tea.mintBtn": ["Pick the mint", "چیدنِ نعناع"], "tea.fillBtn": ["Hold to fill the kettle", "نگه دار تا پر شود"], "tea.pourBtn": ["Hold to pour", "نگه دار و بریز"], "tea.short": ["A bit short. Again.", "کمی کم شد. دوباره."], "tea.over": ["Over the rim! Again.", "سر رفت! دوباره."],
    "sheep.goal": ["Walk behind the sheep, toward the gate in the corner", "از پشتِ گوسفندها به طرفِ دروازهٔ گوشه برو"],
    "photos.goal": ["Stand where this photo was taken", "جایی بایست که این عکس را گرفته‌اند"], "photos.btn": ["It was here", "همین‌جا بود"],
  };
  const text = (k, p = {}) => { const e = TEXT[k] || (k.startsWith("post.wrong") ? TEXT["post.wrong"] : null); return e ? L(...e).replace(/\{(\w+)\}/g, (_, q) => p[q] ?? "") : k; };

  // ---------- The page ----------
  let S = null;    // the walk under way: { root, scn, on, … }
  const $ = (q) => S && S.root.querySelector(q);
  function view() {
    return `
    <section class="vly" id="vly" aria-label="${esc(L("The valley", "دره"))}">
      <div class="stage-wrap"><div class="stage" id="vlyStage" tabindex="0" role="application" aria-label="${esc(L("The valley, by day. Walk with W A S D or the arrow keys, look with the mouse, E to do things.", "دره در روز. با W A S D یا جهت‌نماها راه برو، با ماوس نگاه کن، با E کار انجام بده."))}">${stageLoadingHTML("valley")}</div>
      <div class="hud vly-hud" hidden>
        <div class="hud-corner"><button type="button" class="hud-btn" data-v="leave">${icon("out")}<span class="hud-lbl">${L("Leave", "خروج")}</span></button></div>
        <button type="button" class="hud-btn vly-more" data-v="list" aria-haspopup="dialog">${icon("star")}<span class="hud-lbl">${L("Things to do", "کارها")}</span></button>
        <div class="vly-goal" aria-live="polite"><span class="vg-t"></span><span class="vg-n" hidden></span><span class="vg-a" hidden><i aria-hidden="true">${icon("up")}</i><b></b></span></div>
        <figure class="vly-photo" hidden><img alt="${esc(L("An old photograph of the village", "عکسی قدیمی از دهکده"))}"><figcaption></figcaption></figure>
        <p class="vly-say" role="status" hidden></p>
        <div class="vly-bells" hidden>${[1, 2, 3, 4, 5].map((i) => `<button type="button" data-bell="${i - 1}" aria-label="${esc(L("Bell ", "زنگِ ") + N(i))}">${N(i)}</button>`).join("")}</div>
        <button type="button" class="vly-do" hidden><span class="vd-m" aria-hidden="true"><i class="vd-z"></i><i class="vd-k"></i></span><kbd>E</kbd><span class="vd-t"></span></button>
      </div>
      <div class="vly-flash" aria-hidden="true"></div>
      </div>
    </section>`;
  }
  function mount() {
    const root = document.getElementById("vly"), stage = document.getElementById("vlyStage");
    if (!root || !stage) return;
    S = { root, stage, scn: null, run: 0, off: [], audio: [], button: null, sayT: 0 };
    const me = S, on = (el, ev, f, o) => { el.addEventListener(ev, f, o); me.off.push(() => el.removeEventListener(ev, f, o)); };
    on(root, "click", (e) => {
      const b = e.target.closest("[data-v]"); if (!b) return; const a = b.dataset.v;
      if (a === "leave") location.hash = "#/"; else if (a === "list") list(); else if (a === "close") closeSheet();
      else if (a === "stop") { closeSheet(); me.scn && me.scn.stop(); }
      else if (a === "go") { const id = b.dataset.id; closeSheet(); me.toward = giver(id); say(L(`${nameOf(me.toward)}: follow the arrow.`, `${nameOf(me.toward)}: دنبالِ پیکان برو.`)); }
    });
    // The one button: pressed, held and let go of, by finger, mouse or E.
    const doB = root.querySelector(".vly-do"), down = (e) => { if (e.button) return; e.preventDefault(); try { doB.setPointerCapture(e.pointerId); } catch {} me.scn && me.scn.press(true); }, up = () => me.scn && me.scn.press(false);
    on(doB, "pointerdown", down); on(doB, "pointerup", up); on(doB, "pointercancel", up);
    on(doB, "click", (e) => { if (!e.detail && me.scn) { me.scn.press(true); if (me.button && !me.button.hold) return; } });   // (a screen reader's tap)
    on(root.querySelector(".vly-bells"), "pointerdown", (e) => { const b = e.target.closest("[data-bell]"); if (b) { e.preventDefault(); me.scn && me.scn.key(+b.dataset.bell); } });
    const typing = (e) => e.target && e.target.closest && e.target.closest("input, textarea, select");
    on(window, "keydown", (e) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey || (window.Story && Story.isOpen)) return;
      if (e.key === "Escape" && me.sheet) { closeSheet(); e.preventDefault(); return; }
      if (/^[1-9]$/.test(e.key)) { const o = me.sheet && me.sheet.querySelectorAll(".vs-opt")[+e.key - 1]; if (o) { o.click(); e.preventDefault(); } else if (!me.sheet && me.scn) me.scn.key(+e.key - 1); return; }
      const act = e.code === "KeyE" || (e.key === "Enter" && !(e.target.closest && e.target.closest("button, a")));
      if (act && !me.sheet && !e.repeat && me.scn) { e.preventDefault(); me.scn.press(true); }
    });
    on(window, "keyup", (e) => { if ((e.code === "KeyE" || e.key === "Enter") && me.scn) me.scn.press(false); });
    on(window, "blur", () => me.scn && me.scn.press(false));
    on(window, "scene-ready", () => arrive(me));
    const go = () => {
      if (S !== me || !stage.isConnected) return;
      const fail = (err) => { console.warn("[valley]", err); if (S !== me) return; stage.innerHTML = `<div class="vly-fail"><p>${L("The valley couldn't be drawn on this device just now.", "الان نشد دره را روی این دستگاه بکشیم.")}</p><button class="btn-primary" type="button" data-v="leave">${L("Back to Home", "برگشت به خانه")}</button></div>`; };
      try { const p = window.Scene3D.mount("valley", stage, { title: "", minHold: 0 }, 0, travelerOpts()); if (p && p.catch) p.catch(fail); } catch (e) { fail(e); }
    };
    const begin = () => { if (window.Scene3D && window.Scene3D.ready) go(); else on(window, "scene3d-ready", go, { once: true }); };
    if (typeof hasConsented === "function" && !hasConsented()) { on(window, "consent-given", begin, { once: true }); showConsent(false); } else setTimeout(begin, 0);
  }
  function arrive(me) {
    if (S !== me || me.on) return; me.on = true;
    root().querySelector(".vly-hud").hidden = false;
    try { const c = window.Scene3D.currentContext && window.Scene3D.currentContext(); me.audio = window.PhobiaAudio.startEnvironment("dogs", 0, { lv: {}, hour: (c && c.hour) || "noon", weather: "clear", place: "park" }) || []; } catch (e) { console.warn("[valley] sound", e); }
    // Somebody has already said where the next piece is.
    const s = step(); if (s && state().ask && s.find && me.scn) me.scn.find(s.find);
    if (s && s.auto) setTimeout(() => { if (S === me) turn(); }, 900);
    else if (!S.said) { S.said = 1; const d = due(); say(d ? L(...step().goal) : L("Good to see you again. The valley's yours.", "خوش برگشتی. دره مالِ توست.")); }
    goal(null);
  }
  const root = () => S.root;
  function leave() {
    if (!S) return; const me = S; S = null;
    me.off.forEach((f) => { try { f(); } catch {} }); clearTimeout(me.sayT);
    me.audio.forEach((h) => { try { h && h.stop && h.stop(); } catch {} });
  }

  // ---------- On the screen ----------
  function say(line) { const el = $(".vly-say"); if (!el) return; el.textContent = line; el.hidden = false; clearTimeout(S.sayT); S.sayT = setTimeout(() => { el.hidden = true; }, 3200 + line.length * 28); }
  const asked = () => (window.Walk ? Walk.all.find((w) => Walk.waiting(w) && !(S && S.later && S.later[w])) : null);
  function idleLine() {
    const s = step(), v = state();
    if (S.toward) return L(`Go and see ${nameOf(S.toward)}`, `برو پیشِ ${nameOf(S.toward)}`);
    if (s && v.ask && s.find) return s.find === "road" ? L("Go up to the top of the road", "برو بالای جاده") : L("Look for the moths", "دنبالِ شب‌پره‌ها بگرد");
    if (due()) return L(...s.goal);
    const who = asked(); if (who) return Walk.word(who, "asks");
    const left = todays().filter((id) => !v.did.includes(id));
    if (left.length) return L(`${nameOf(giver(left[0]))} could use a hand`, `${nameOf(giver(left[0]))} کمک لازم دارد`);
    return L("Wander where you like", "هر جا دوست داری بگرد");
  }
  function goal(g) {
    if (!S || !S.on) return;
    const line = g ? g.line : idleLine(), n = g ? N(g.n) + "/" + N(g.of) : "", k = line + "|" + n; if (S.goalK === k) return; S.goalK = k;
    $(".vg-t").textContent = line; const c = $(".vg-n"); c.textContent = n; c.hidden = !n;
  }
  function aim(a) {
    if (!S || !S.on) return; const el = $(".vg-a"); if (!a || a.d < 2.2) { if (!el.hidden) el.hidden = true; return; }
    el.hidden = false; el.firstElementChild.style.transform = `rotate(${(-a.a * 180 / Math.PI).toFixed(0)}deg)`; const t = N(Math.round(a.d)) + L(" m", " متر"); if (el.lastElementChild.textContent !== t) el.lastElementChild.textContent = t;
  }
  function button(b) { if (!S) return; S.button = b; const el = $(".vly-do"); if (!el) return; el.hidden = !b; if (b) { el.querySelector(".vd-t").textContent = b.label; el.classList.toggle("hold", b.hold); } }
  function meter(m) {
    const el = $(".vly-do"); if (!el) return; el.classList.toggle("on", !!m); if (!m) { el.style.removeProperty("--k"); return; }
    el.style.setProperty("--k", m.k.toFixed(3)); el.classList.toggle("zone", !!m.zone); if (m.zone) { el.style.setProperty("--a", m.zone[0]); el.style.setProperty("--b", m.zone[1]); el.classList.toggle("in", m.k >= m.zone[0] && m.k <= m.zone[1]); }
  }
  function bells(o) {
    const el = $(".vly-bells"); if (!el) return; if (!o) { el.hidden = true; return; }
    if (o.flash != null) { const b = el.children[o.flash]; b.classList.remove("ring"); void b.offsetWidth; b.classList.add("ring"); return; }
    el.hidden = false; el.classList.toggle("listen", !!o.listen);
  }
  function photo(url) { const el = $(".vly-photo"); if (!el) return; el.hidden = !url; if (url) el.querySelector("img").src = url; if (S) S.warm = -1; }
  const WARM = [["Not near here yet", "هنوز نزدیکش نیستی"], ["Somewhere this way", "همین طرف‌هاست"], ["Very close", "خیلی نزدیکی"], ["This is the spot", "همین‌جاست"]];
  function warmth(n) { if (!S || S.warm === n) return; S.warm = n; const el = $(".vly-photo figcaption"); if (el) { el.textContent = L(...WARM[n]); el.dataset.w = n; } }
  function flash() { const el = $(".vly-flash"); if (el && !document.documentElement.classList.contains("reduce-motion")) { el.classList.remove("on"); void el.offsetWidth; el.classList.add("on"); } }

  // A sheet over the bottom of the scene: somebody talking, or a list.
  function closeSheet() { if (!S || !S.sheet) return; S.sheet.remove(); S.sheet = null; if (S.scn) S.scn.talking(null); try { S.stage.focus({ preventScroll: true }); } catch {} }
  function sheet(html, cls = "") {
    if (!S) return null; if (S.sheet) S.sheet.remove(); try { document.exitPointerLock && document.exitPointerLock(); } catch {}
    const el = document.createElement("div"); el.className = "vly-sheet " + cls; el.dir = isRtl() ? "rtl" : "ltr"; el.setAttribute("role", "dialog"); el.innerHTML = html + `<button type="button" class="vs-x" data-v="close" aria-label="${esc(L("Close", "بستن"))}">✕</button>`;
    S.root.querySelector(".stage-wrap").appendChild(el); S.sheet = el; button(null);
    const f = el.querySelector(".vs-opt"); if (f && !matchMedia("(pointer: coarse)").matches) f.focus({ preventScroll: true });
    return el;
  }
  // who, line, [[label, does, gold?]]
  function talkSheet(who, line, opts) {
    const c = cast(who), el = sheet(`<div class="vs-who">${Story.portrait(who, 56)}<span><strong>${esc(nameOf(who))}</strong>${c.role ? `<small>${esc(L(c.role.en, c.role.fa))}</small>` : ""}</span></div><p class="vs-line">${esc(line)}</p><div class="vs-opts">${opts.map(([label, , gold], i) => `<button type="button" class="vs-opt ${gold ? "btn-primary" : "btn-ghost"}" data-i="${i}">${esc(label)}</button>`).join("")}</div>`, "talk");
    if (!el) return; el.setAttribute("aria-label", nameOf(who)); if (S.scn) S.scn.talking(who);
    el.querySelectorAll("[data-i]").forEach((b) => { b.onclick = () => { const f = opts[+b.dataset.i][1]; closeSheet(); if (f) f(); }; });
  }
  const bye = () => [L("See you around", "می‌بینمت"), null];

  function talk(who) {
    if (!S) return; if (S.toward === who) S.toward = null;
    const v = state(), s = step(), id = errandOf(who), busy = S.scn && S.scn.busy, H = HELLO[who], line = L(...H[(hash(today()) + (S.run++)) % H.length]), opts = [];
    if (s && s.who === who && (v.ask || due())) {
      const pt = L(...s.ask);
      if (!s.find) return talkSheet(who, pt, [[L("Read it", "خواندن"), () => turn(), true], [L("In a minute", "کمی بعد"), null]]);
      return talkSheet(who, pt, [[L("I'll go and look", "می‌روم ببینم"), () => { v.ask = 1; saveState(); if (S.scn) { if (S.scn.busy) S.scn.stop(); S.scn.find(s.find); } S.goalK = ""; }, true], [L("In a minute", "کمی بعد"), null]]);
    }
    // Some of them ask whoever has been down their path to come along with them (walk.js).
    const W = window.Walk && Walk.all.includes(who) && Walk.open(who) ? Walk : null, along = () => { location.hash = who === "nima" ? "#/walk" : "#/walk/" + who; };
    if (W && W.waiting(who) && !busy) return talkSheet(who, W.word(who, "invite"), [[L("I'll come with you", "با تو می‌آیم"), along, true], [W.word(who, "no"), () => { (S.later = S.later || {})[who] = 1; S.goalK = ""; }], ...(id ? [[nm(id), () => offer(id)]] : [])]);
    if (id && busy === id) return talkSheet(who, L(...ERRANDS[id].ask), [[L("On it", "دارم انجامش می‌دهم"), null, true], [L("Leave it for now", "فعلاً ولش کن"), () => S.scn.stop()]]);
    if (id) opts.push([nm(id), () => offer(id), true]);
    const r = REALM_OF[who];
    if (who === "mira") opts.push([L("Show me the nine paths", "نُه راه را نشانم بده"), sign, true]);
    else if (r && realmOpen(r)) opts.push([L("Tell me about the path you don't walk", "از راهی بگو که دیگر نمی‌روی"), () => path(r, who)]);
    if (W && W.walked(who)) opts.splice(1, 0, [W.word(who, "again"), along]);
    opts.push(bye()); talkSheet(who, W && W.walked(who) && S.run % 2 ? W.since(who) : line, opts);
  }
  function offer(id) { talkSheet(giver(id), L(...ERRANDS[id].ask), [[L("I'll do it", "انجامش می‌دهم"), () => { S.toward = null; S.goalK = ""; S.scn && S.scn.start(id, hash(today() + (state().runs[id] | 0) * 131 + IDS.indexOf(id))); }, true], [L("Maybe later", "شاید بعداً"), null]]); }
  function path(r, who) {
    const R = realmOf(r), p = getProgress(r).highestCompleted + 1, of = PHOBIAS[r].levels.length;
    talkSheet(who, L(`${R.realmName}. I used to go that way every day. ${p >= of ? "You've walked it now, all of it. I'm still telling people." : p > 0 ? `You've done ${p} of the ${of}. I heard.` : "It starts small. You'd be the first in a while."}`,
      `${R.realmName}. قبلاً هر روز از آن راه می‌رفتم. ${p >= of ? "تو دیگر تمامش را رفته‌ای. هنوز دارم برای همه تعریف می‌کنم." : p > 0 ? `${N(p)} تا از ${N(of)} تایش را رفته‌ای. شنیدم.` : "از جای کوچکی شروع می‌شود. بعد از مدت‌ها اولین نفری."}`),
      [[L("Take me there", "مرا ببر آن‌جا"), () => { location.hash = "#/" + r; }, true], [L("Not today", "امروز نه"), null]]);
  }
  function sign() {
    const rows = VALLEY_KEYS.filter(realmOpen).map((k) => { const R = realmOf(k), n = PHOBIAS[k].levels.length, p = Math.min(n, getProgress(k).highestCompleted + 1); return `<li><button type="button" class="vs-row" data-realm="${k}"><strong>${esc(phLabel(k))}</strong><small>${esc(R.realmName)}</small><span>${N(p)}/${N(n)}</span></button></li>`; }).join("");
    const el = sheet(`<h2>${L("Nine paths", "نُه راه")}</h2><p class="vs-line">${L("Each one leads to a simulation of one fear, in five trials. You can start at any of them.", "هر کدام به شبیه‌سازیِ یک ترس می‌رسد، در پنج آزمون. از هر کدام خواستی شروع کن.")}</p><ul class="vs-rows">${rows}</ul>`, "list");
    if (el) el.querySelectorAll("[data-realm]").forEach((b) => { b.onclick = () => { location.hash = "#/" + b.dataset.realm; }; });
  }
  function hooks() {
    const lit = lanterns().filter((l) => l.lit).length;
    say(!lit ? L("Nine lanterns, one for each path. None are lit yet.", "نُه فانوس، برای هر راه یکی. هنوز هیچ‌کدام روشن نیست.") : lit >= 9 ? L("All nine are lit.", "هر نُه تا روشن است.") : L(`${lit} of the nine ${lit === 1 ? "is" : "are"} lit. You did that.`, `از نُه تا، ${N(lit)} تا روشن است. کارِ توست.`));
  }
  function list() {
    const v = state(), T = todays(), s = step(), busy = S.scn && S.scn.busy;
    const row = (id) => `<li><button type="button" class="vs-row" data-v="go" data-id="${id}"${busy ? " disabled" : ""}>${icon(ERRANDS[id].icon)}<strong>${esc(nm(id))}</strong><small>${esc(nameOf(giver(id)))}</small><span>${v.did.includes(id) ? icon("check") : ""}</span></button></li>`;
    const road = s ? `<p class="vs-road">${icon("book")}<span><strong>${L("The tenth lantern", "فانوسِ دهم")}</strong> ${s.auto ? "" : v.ask || due() ? esc(v.ask ? (s.find === "road" ? L("Go up to the top of the road.", "برو بالای جاده.") : L("Look for the moths.", "دنبالِ شب‌پره‌ها بگرد.")) : L(...s.goal) + (isRtl() ? "." : ".")) : L("Give people a hand; there'll be news soon.", "به مردم کمک کن؛ به‌زودی خبری می‌شود.")}</span><small>${N(v.step)}/${N(STEPS.length)}</small></p>` : "";
    sheet(`<h2>${L("Things to do", "کارها")}</h2>${road}
      ${busy ? `<p class="vs-now">${esc(nm(busy))} <button type="button" class="btn-ghost" data-v="stop">${L("Leave it for now", "فعلاً ولش کن")}</button></p>` : ""}
      <h3>${L("Today", "امروز")}</h3><ul class="vs-rows">${T.map(row).join("")}</ul>
      <h3>${L("Any time", "هر وقت خواستی")}</h3><ul class="vs-rows">${IDS.filter((i) => !T.includes(i)).map(row).join("")}</ul>
      <p class="vs-foot">${L(`Nima's marbles today: ${v.got.length} of 3. Things done for the valley: ${total(v)}.`, `تیله‌های امروزِ نیما: ${N(v.got.length)} از ${N(3)}. کارهایی که برای دره کرده‌ای: ${N(total(v))}.`)}</p>`, "list");
  }

  // ---------- What happens ----------
  function done(id) {
    const v = state(), first = !v.did.includes(id), was = due(), dress = Valley.dress(); v.runs[id] = (v.runs[id] | 0) + 1; if (first) v.did.push(id); saveState();
    if (first) awardCourage(5);
    const now = due() && !was, s = step(), E = ERRANDS[id]; S.goalK = "";
    talkSheet(E.who, L(...E.thanks) + (Valley.dress() > dress ? " " + L("The square will look different next time you come.", "دفعهٔ بعد که بیایی، میدان فرق کرده.") : ""), [
      now && s ? [L(...s.goal), () => { S.toward = s.who; S.goalK = ""; }, true] : [L("Any time", "قابلی نداشت"), null, true], [L("Again", "دوباره"), () => offer(id)]]);
  }
  // A page of the tenth lantern.
  function turn() {
    const v = state(), s = step(); if (!s) return;
    v.step++; v.ask = 0; v.at = total(v); v.on = today(); saveState();
    if (!s.auto) awardCourage(15);
    try { PhobiaAudio.ui("whoosh", 0.4); } catch {}
    Story.play(s.beat, { cta: L("Back to the valley", "برگشت به دره"), onDone: () => { if (!S) return; S.goalK = ""; if (s.auto) { S.toward = giver(todays()[0]); say(L("Follow the arrow, or go wherever you like.", "دنبالِ پیکان برو، یا هر جا که دوست داری.")); } else if (step()) say(L("Give people a hand. There'll be more to find.", "به مردم کمک کن. باز هم چیزی پیدا می‌شود.")); try { S.stage.focus({ preventScroll: true }); } catch {} } });
  }

  // ---------- What the scene asks ----------
  const lanterns = () => VALLEY_KEYS.map((k) => ({ lit: getProgress(k).highestCompleted >= PHOBIAS[k].levels.length - 1 }));
  const choice = (k) => { try { return Story.choiceOf(k); } catch { return null; } };
  const LOOKS = {};
  function look(id) {
    if (LOOKS[id]) return LOOKS[id]; const c = cast(id).look, C = window.Character;
    return (LOOKS[id] = { ...c, skinHex: C.skinHex(c), hairHex: C.hairHex(c), shirtHex: C.topHex(c), eyeHex: C.eyeHex(c) });
  }
  const whoIsHere = () => ["mira", "davud", "aram", "mahin", "leyla", "sahar", "nima", "shirin", "bahman"].concat(state().step >= STEPS.length ? ["nana"] : []);

  return {
    view, mount, leave, state, text, say, goal, aim, button, meter, bells, photo, warmth, flash, talk, sign, hooks, done, look, whoIsHere, nameOf, lanterns, todays, errandName: nm,
    ready(scn) { if (S) S.scn = scn; },
    pagesFound: () => { const v = activeCharSlice().valley; return v && v.step | 0; },
    nextLine: () => { const s = step(); return s && s.auto ? null : s && due() ? L(...s.goal) : asked() ? Walk.word(asked(), "asks") : null; },
    daySeed: () => hash(today()), dress: () => Math.min(8, Math.floor(total() / 3)),
    tenthHung: () => choice("lantern") === "hang", tenthLit: () => read("finale.morning"),
    marblesToday(n) { const s = hash(today() + 77), out = [], got = state().got; for (let i = 0; out.length < 3; i++) { const k = hash(s + i * 6007) % n; if (!out.some((o) => o.i === k)) out.push({ i: k, got: got.includes(k) }); } return out; },
    marble(i) { const v = state(); if (!v.got.includes(i)) { v.got.push(i); v.marbles++; saveState(); awardCourage(2); } say(v.got.length >= 3 ? L("That's all three for today. Nima will lose more tomorrow.", "هر سه تای امروز پیدا شد. فردا نیما باز هم گم می‌کند.") : L(`One of Nima's marbles. ${v.got.length} of 3 today.`, `یکی از تیله‌های نیما. امروز ${N(v.got.length)} از ${N(3)}.`)); },
    sat() { say(L("Nothing needs doing. Walk when you want to get up.", "هیچ کاری واجب نیست. هر وقت خواستی بلند شوی راه برو.")); },
    found() { turn(); },
    speak() {}, blocked: () => !S || !!S.sheet || !!(window.Story && Story.isOpen),
    lead(people) { if (!S) return null; const s = step(), who = S.toward || (s && !s.auto && !state().ask && due() ? s.who : asked() || todays().filter((id) => !state().did.includes(id)).map(giver)[0]); return (who && people[who]) || null; },
    get scene() { return S && S.scn; },
  };
})();
