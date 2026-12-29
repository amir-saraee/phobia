// Leyla, and the spider on her worktop: what is said there. The page it is said
// on is walk.js; the kitchen, and what she does in it, is
// src/3d/realms/kitchenwalk.js.
//
// She caught this fear from a face (her mother's), so what helps her first is a
// face: you look at the spider, she looks at you. After that the work is
// shared: she has the glass, you have the card. Nothing is promised about what
// the spider will do, only that you will stay.

Walk.add("leyla", ({ L, scn, kept, stay: beside, ask, page, finish, did }) => {
  const NOTES = [
    ["I was scared, and I did it. Hands and all.", "ترسیده بودم، و انجامش دادم. با همین دست‌ها."],
    ["It walked away from us. It was only ever going somewhere.", "از ما دور شد. فقط داشت جایی می‌رفت."],
    ["Next time, Tara can hold the card.", "دفعهٔ بعد کارت را تارا نگه می‌دارد."],
  ];
  const stay = (then) => beside(then, L("Hold to stay beside her", "نگه دار و کنارش بمان"));
  const gaze = () => { did("face"); scn().look("you"); ask({ label: L("Look at the spider, calmly", "آرام به عنکبوت نگاه کن"), secs: 6, gaze: true, turn: () => scn().turnTo(), during: (k, on) => scn().gaze(k, on), done: () => page("saw") }); };
  const again = () => kept().n > 0;
  const PAGES = {
    // ---- at the door ----
    start: { line: () => (again()
      ? ["There's another one. Of course there is. Same worktop! Tara says it's a cousin. I got the glass out by myself this time, and then I stood here.", "یکی دیگر آمده. معلوم است که آمده. همان‌جا! تارا می‌گوید دخترخاله‌اش است. این بار لیوان را خودم درآوردم، و بعد همین‌جا ایستادم."]
      : ["It's on the worktop. There, at the far end, under the shelf. I've had breakfast in the garden since Tuesday. And Tara comes at four.", "روی پیشخوان است. آن‌جا، آن ته، زیرِ طاقچه. از سه‌شنبه صبحانه را توی باغچه می‌خورم. و تارا ساعتِ چهار می‌آید."]),
      say: [[["What would you like to do about it?", "دلت می‌خواهد چه‌کارش کنی؟"], "want", 1], [["I could take it out for you", "من می‌توانم برایت ببرمش بیرون"], "forYou"]] },
    forYou: { once: "for", line: ["You could! You'd be marvellous at it. And next week there'd be another one, and I'd be ringing you up. … No. I want it to be me.", "می‌توانی! خیلی هم خوب از پسش برمی‌آیی. بعد هفتهٔ دیگر یکی دیگر می‌آید و من باز به تو زنگ می‌زنم. … نه. می‌خواهم خودم باشم."],
      say: [[["Then you do it, and I'll be there", "پس تو انجام بده، من هم هستم"], "want", 1]] },
    want: { line: ["Glass, card, garden. I did it once, in the cellar, with nobody looking. I want to do it with somebody looking. Before it's Tara.", "لیوان، کارت، باغچه. یک بار توی زیرزمین انجامش دادم، وقتی هیچ‌کس نگاه نمی‌کرد. می‌خواهم یکی نگاه کند و انجامش بدهم. قبل از این‌که نوبتِ تارا بشود."],
      say: [[["How near can you go to start with?", "برای شروع تا کجا می‌توانی بروی؟"], "near", 1]] },
    near: { line: ["The chair. I can get as far as the chair. Behind the chair.", "تا صندلی. تا صندلی می‌توانم بیایم. پشتِ صندلی."], say: [[["The chair it is", "پس تا صندلی"], () => scn().go(), 1]] },

    // ---- the chair ----
    chair: { on: () => { scn().fear(0.65); scn().look("spider"); }, line: ["I'm only holding it. I'm not getting up on it. I've given that up.", "فقط گرفته‌امش. رویش نمی‌روم. آن کار را کنار گذاشته‌ام."],
      say: [[["Hold on as long as you like. What's it doing?", "هر چقدر خواستی بگیرش. دارد چه‌کار می‌کند؟"], "doing", 1], [["It's more scared of you than you are of it", "او بیشتر از تو می‌ترسد"], "moreScared"], [["It won't move, I promise", "تکان نمی‌خورد، قول می‌دهم"], "promise"]] },
    moreScared: { once: "more", line: ["Everybody says that! Then why does it look so comfortable? It's in MY kitchen. I'm the one eating toast in the rain.", "همه همین را می‌گویند! پس چرا این‌قدر راحت نشسته؟ توی آشپزخانهٔ من! آن که زیرِ باران نانِ برشته می‌خورد منم."],
      say: [[["Fair enough. What's it doing now?", "حق داری. الان دارد چه‌کار می‌کند؟"], "doing", 1]] },
    promise: { once: "promise", on: () => scn().shuffle(), line: ["… It moved. It just moved! You PROMISED.", "… تکان خورد. همین الان تکان خورد! تو قول دادی."],
      say: [[["I shouldn't have. I don't know what it'll do. I do know I'll stay", "نباید قول می‌دادم. نمی‌دانم چه‌کار می‌کند. ولی می‌دانم من می‌مانم"], "honest", 1]] },
    honest: { on: () => scn().fear(0.5), line: ["That's better, actually. That one I believe.", "راستش این بهتر است. این یکی را باور می‌کنم."], say: [[["So what's it doing now?", "خب، حالا دارد چه‌کار می‌کند؟"], "doing", 1]] },
    doing: { on: () => { scn().fear(0.6); scn().look("you"); }, line: ["No idea. I'm not looking at it, I'm looking at you. It's what I do. I look at somebody's face to see how bad it is. That's how I caught this, off my mother.", "نمی‌دانم. به آن نگاه نمی‌کنم، به تو نگاه می‌کنم. کارم همین است. به صورتِ یکی نگاه می‌کنم ببینم چقدر بد است. همین‌طوری هم گرفتمش، از مادرم."],
      say: [[["Then watch my face. I'll look at it", "پس صورتِ مرا نگاه کن. من نگاهش می‌کنم"], gaze, 1]] },
    saw: { on: () => { scn().fear(0.3); scn().look("spider"); scn().wash(); }, line: ["You look like somebody waiting for a bus. … So I looked too. It's cleaning its foot! It's got a foot and it's cleaning it.", "قیافه‌ات مثلِ کسی است که منتظرِ اتوبوس ایستاده. … برای همین من هم نگاه کردم. دارد پایش را تمیز می‌کند! پا دارد و دارد تمیزش می‌کند."],
      say: [[["You looked", "نگاهش کردی"], "looked", 1]] },
    looked: { on: () => scn().glad(0.5), line: ["I did, didn't I? … A bit nearer, then. Before I think about it.", "کردم، نه؟ … پس کمی نزدیک‌تر. تا بهش فکر نکرده‌ام."], say: [[["A bit nearer", "کمی نزدیک‌تر"], () => scn().go(), 1]] },

    // ---- it walks ----
    moved: { on: () => { scn().fear(0.9); scn().look("spider"); }, line: ["It's walking! It's WALKING. With all of them!", "دارد راه می‌رود! راه می‌رود! با همه‌شان!"],
      say: [[["Which way is it going?", "کدام طرف می‌رود؟"], "away", 1], [["Let's stand here a minute", "یک دقیقه همین‌جا بایستیم"], () => stay("still")], [["Do you want to go back to the door?", "می‌خواهی برگردیم دمِ در؟"], "back"]] },
    back: { on: () => { scn().fear(0.6); scn().look("you"); }, once: "back", line: ["Yes. … No. If I go to the door now, it's its kitchen till Thursday.", "آره. … نه. اگر الان بروم دمِ در، تا پنج‌شنبه آشپزخانهٔ اوست."],
      say: [[["Shall we just stand here, then?", "پس همین‌جا بایستیم؟"], () => stay("still"), 1], [["Which way did it go?", "کدام طرف رفت؟"], "away"]] },
    still: { on: () => scn().fear(0.4), line: ["My heart was going like a sewing machine. And now it isn't. I didn't do anything! It came down by itself.", "قلبم مثلِ چرخِ خیاطی می‌زد. حالا نمی‌زند. کاری هم نکردم! خودش پایین آمد."],
      say: [[["And the spider? Which way did it go?", "و عنکبوت؟ کدام طرف رفت؟"], "away", 1]] },
    away: { on: () => { scn().fear(0.35); scn().look("spider"); }, line: ["Away. … It went away from us. I knew that! I've said it myself. It just goes straight out of my head when there's legs.", "آن طرف. … از ما دور شد. این را می‌دانستم! خودم گفته بودمش. فقط تا پا می‌بینم از سرم می‌پرد."],
      say: [[["Do you want to get the glass?", "می‌خواهی لیوان را برداری؟"], "fetch", 1]] },
    fetch: { line: ["It's on the worktop. Next to it. I left it ready on Tuesday, and then I left.", "روی پیشخوان است. بغلِ خودش. سه‌شنبه آماده‌اش گذاشتم و بعد رفتم."], say: [[["I'll come with you", "با تو می‌آیم"], () => scn().send("glass", "glass"), 1]] },

    // ---- glass and card ----
    glass: { on: () => { scn().fear(0.5); scn().look("you"); }, line: ["Right. I've got the glass. I'm a woman holding a glass.", "خب. لیوان دستم است. من زنی هستم که یک لیوان دستش است."],
      say: [[["You do the glass, I'll do the card", "لیوان با تو، کارت با من"], "share", 1], [["Quick, get it over with", "زود باش، تمامش کن"], "quick"], [["Shall I do the glass as well?", "می‌خواهی لیوان را هم من بگذارم؟"], "both"]] },
    quick: { once: "quick", on: () => scn().fear(0.65), line: ["If I'm quick, I drop it. I'm always quick, I've got four glasses left. Slowly, please.", "تند که باشم از دستم می‌افتد. من همیشه تندم، چهار تا لیوان بیشتر برایم نمانده. آرام، لطفاً."],
      say: [[["Slowly, then. I'll do the card", "پس آرام. کارت با من"], "share", 1]] },
    both: { once: "both", line: ["No! You nearly had me. … No. You're the card.", "نه! نزدیک بود قبول کنم. … نه. تو کارتی."], say: [[["I'm the card", "من کارتم"], "share", 1]] },
    share: { on: () => { scn().fear(0.55); scn().look("spider"); }, line: ["Look at my hands. Look at them go. I kept thinking they'd stop first, and then I'd do it.", "دست‌هایم را ببین. ببین چطور می‌لرزند. همیشه فکر می‌کردم اول باید آرام بگیرند، بعد انجامش بدهم."],
      say: [[["They can shake and hold a glass", "هم می‌توانند بلرزند، هم لیوان نگه دارند"], () => scn().send("lower", "under"), 1]] },
    under: { on: () => { scn().fear(0.3); scn().glad(1); }, line: ["It's under! It's UNDER! I'm holding it down. It's not even cross.", "رفت زیرش! زیرش است! نگهش داشته‌ام. تازه عصبانی هم نیست."],
      say: [[["Now the card", "حالا کارت"], () => scn().card("lifted"), 1]] },
    lifted: { on: () => scn().fear(0.3), line: ["It weighs nothing. It's had me eating in the garden for a week and it weighs nothing.", "هیچ وزنی ندارد. یک هفته است مرا فرستاده توی باغچه غذا بخورم، و هیچ وزنی ندارد."],
      say: [[["To the garden", "برویم باغچه"], () => scn().carry(), 1]] },

    // ---- the garden ----
    step: { on: () => { scn().fear(0.2); scn().look("you"); }, line: ["You keep the door. This bit's mine.", "تو در را داشته باش. این تکه مالِ من است."], say: [[["I've got the door", "در با من"], () => scn().free(), 1]] },
    gone: { on: () => { scn().fear(0); scn().glad(1); scn().look("you"); }, line: ["Off it went. Didn't even look round. … I shook the whole way, did you see? And it still got to the garden.", "رفت. برنگشت نگاه هم بکند. … تمامِ راه می‌لرزیدم، دیدی؟ و با این حال رسید به باغچه."],
      say: [[["I saw. What will you tell Tara?", "دیدم. به تارا چه می‌گویی؟"], "tell", 1]] },
    tell: { line: ["I'm no good at speeches. I'll put it on the fridge. Which one?", "من بلد نیستم سخنرانی کنم. می‌زنمش روی یخچال. کدام را؟"], say: () => NOTES.map((n, i) => [n, () => finish(i + 1)]) },
  };

  return {
    realm: "spiders", scene: "kitchenwalk", pages: PAGES, notes: NOTES,
    sound: ["spiders", 0, { lv: {}, hour: "afternoon", weather: "clear", place: "kitchen" }],
    since: [
      ["Tara held the card. She told the spider to mind its feet. All eight, she said, one at a time.", "تارا کارت را نگه داشت. به عنکبوت گفت مواظبِ پاهایش باشد. هر هشت تا، یکی‌یکی."],
      ["I screamed on Saturday. Then I went and got the glass. In that order, but I did both.", "شنبه جیغ زدم. بعد رفتم لیوان را آوردم. به همین ترتیب، ولی هر دو را انجام دادم."],
      ["There was one in the bath and I left it there all day and had my bath after it. We took turns.", "یکی توی وان بود. گذاشتم تمامِ روز بماند و بعد از او خودم حمام کردم. نوبتی."],
    ],
    words: {
      page: ["Leyla's kitchen", "آشپزخانهٔ لیلا"], goal: ["Leyla wants to take the spider outside", "لیلا می‌خواهد عنکبوت را ببرد بیرون"],
      stage: ["A kitchen in the afternoon. Walk with W A S D or the arrow keys, look with the mouse, E to do things.", "آشپزخانه‌ای در بعدازظهر. با W A S D یا جهت‌نماها راه برو، با ماوس نگاه کن، با E کار انجام بده."],
      fail: ["The kitchen couldn't be drawn on this device just now.", "الان نشد آشپزخانه را روی این دستگاه بکشیم."],
      title: ["Leyla took it to the garden", "لیلا بردش توی باغچه"], kept: ["On Leyla's fridge", "روی یخچالِ لیلا"],
      invite: ["You've been all the way down my cellar and come back up. … Listen. I've got one in the kitchen. On the worktop, as if it pays rent. And Tara comes at four. Would you come and stand next to me? That's all. Just stand there.", "تو تا تهِ زیرزمینِ من رفته‌ای و برگشته‌ای بالا. … ببین. یکی توی آشپزخانه دارم. نشسته روی پیشخوان، انگار اجاره می‌دهد. تارا هم ساعتِ چهار می‌آید. می‌آیی کنارم بایستی؟ همین. فقط بایست."],
      asks: ["Leyla wants to ask you something", "لیلا می‌خواهد چیزی از تو بپرسد"], again: ["Help her with another spider", "با یک عنکبوتِ دیگر کمکش کن"], no: ["Not today", "امروز نه"],
    },
    how: (used) => (!used.promise && !used.quick
      ? ["You didn't promise it would keep still, and you didn't hurry her. You looked at it calmly, and she caught that instead.", "قول ندادی تکان نمی‌خورد، و هولش هم نکردی. آرام نگاهش کردی، و این بار همین را از تو گرفت."]
      : ["You looked at it calmly, and she caught that from you. The glass was hers the whole way.", "آرام نگاهش کردی، و او همین را از تو گرفت. لیوان تمامِ راه دستِ خودش بود."]),
    text: { stay: ["Leyla has it. Stay beside her", "دستِ لیلاست. کنارش بمان"], wait: ["Hang on, wait for me!", "صبر کن، من هم بیایم!"], slow: ["Slowly! I'm holding my nerve.", "آرام! دارم خودم را نگه می‌دارم."], excuse: ["Mind out, spider coming through.", "راه بده، عنکبوت دارد رد می‌شود."],
      walk: ["Stay close to Leyla", "نزدیکِ لیلا بمان"], behind: ["Leyla has stopped. Go back to her", "لیلا ایستاده. برگرد پیشش"], gaze: ["Look at the spider. Leyla is watching your face", "به عنکبوت نگاه کن. لیلا دارد صورتت را نگاه می‌کند"],
      come: ["Go to the worktop, beside her", "برو کنارِ پیشخوان، پیشش"], cardBtn: ["Hold to slide the card under", "نگه دار تا کارت برود زیرش"], toDoor: ["Walk with her to the garden door", "با او تا درِ باغچه برو"],
      door: ["Her hands are full. Open the door for her", "دستش بند است. در را برایش باز کن"], doorBtn: ["Open the door", "در را باز کن"], keep: ["Keep the door for her", "در را برایش نگه دار"] },
  };
});
