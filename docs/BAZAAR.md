# The Tenth Lantern on Cafe Bazaar

What it takes to publish The Tenth Lantern («فانوس دهم») on Cafe Bazaar. Rewritten on 2026-12-28, when the app stopped
being a window onto a website (a TWA) and started carrying the whole game inside it. The rules quoted here come
from the studio's release of Haft Eqlim (`~/Desktop/projects/Stragetic-game/docs/BAZAAR_LISTING.md`); Bazaar's own
pages were not re-read on 2026-12-28, so check them in the panel as you go.

## 1. Where it stands

**Done:** the app and its build, a check that plays what is inside the APK, the listing text, 12 screenshots, the
icon, the privacy policy and the reviewer's note.

**Left, in this order (all yours):**

1. **Try the test build on real phones** (§3). The Android half has been compiled and its package verified, but it
   has never run on a phone.
2. **The package id is settled:** `ir.go2game.tenthlantern` in `android/app.json`, to match the game's name. It can
   **never change** after the first upload.
3. **Make the signing key** (§4) and back it up twice. Without it the app can never be updated.
4. `npm run android -- --release`, then upload and fill in the panel (§5).

## 2. How the app works

One APK of about 38 MB: a small native shell (`android/src`, plain Java, no libraries) and the published game
(`npm run build`) in its assets.

| | |
| --- | --- |
| Server | None. No host, domain, `assetlinks.json` or certificate; filtering can't touch it |
| Internet | The app has **no internet permission**. It plays with no connection from the first start |
| Updates | A new version of the game means a new APK in Bazaar (raise `versionCode` in `android/app.json`, and `APP_VERSION` in `src/app/boot-guards.js`) |
| Language | Persian until the player picks English |
| Reminder | The phone's own alarm, so it works with the game closed: the day after the last visit, 10:00–20:00, and it stops after three with no visit |
| Backup, picture, report | Android's own save, share and print screens (`android/web/shell.js` hands them over) |
| Feedback | By email (the server behind the web version's box isn't reachable, on purpose) |
| Engine | The phone's Android System WebView, version 111 or newer. An older one gets a note asking to update it |
| Progress | Belongs to the app. It is not shared with the website, and removing the app removes it |

The app's address inside the WebView (`appassets.androidplatform.net`, in `MainActivity.java`) must never change:
players' progress is stored under it.

## 3. Building and trying it

```bash
npm run android
npm run android:check
```

The first writes `android/out/lanternwalk-test.apk`. It has its own package id (`….test`) and a throwaway key, so it
sits beside the real app and can't be uploaded by mistake. The second plays what is inside it in Chrome with the
internet cut off. Neither needs Gradle or a download: they use the Android SDK and JDK 17 already on this Mac.

Send the APK to a phone and open it, or, with USB debugging on:

```bash
~/Library/Android/sdk/platform-tools/adb install -r android/out/lanternwalk-test.apk
```

On each phone (one cheap, one recent; Android 15 or newer if you can):

- In flight mode: does it open in Persian, does the valley open, does a trial open, is there sound?
- Is it smooth enough to walk and look around? Does it stay cool for ten minutes?
- Back: closes a panel, steps out of a trial, leaves from Home.
- Nothing hidden under the camera or the system bars, upright and sideways.
- Settings: turn the reminder on (Android asks), save a backup, bring it back.
- Share the progress picture; open the email from the feedback box.
- Lock the phone during a trial: the sound stops, and comes back.

## 4. The signing key

Make it yourself, once, with a long password that only you keep:

```bash
~/.bubblewrap/jdk/jdk-17.0.21+9/Contents/Home/bin/keytool -genkeypair -keystore ~/keys/lanternwalk.keystore -alias android -keyalg RSA -keysize 4096 -validity 10000
```

Copy the file and the password to two places that aren't this Mac. Then:

```bash
npm run android -- --release
```

It asks for the password and writes `android/out/lanternwalk-<version>-<code>.apk`. Try that one on a phone too:
it is the one people get.

## 5. The panel, ready to paste

Copy the Persian exactly: the half-spaces (ZWNJ) matter. Upload the APK, not a bundle.

| Field | Value |
| --- | --- |
| Type → category | بازی ← **شبیه‌سازی** (alternative: تفننی). Not the «پزشکی» app category: the game is not a medical service |
| Price | رایگان; leave «برنامه نیاز به پرداخت درون‌برنامه‌ای دارد» unticked |
| Name | فانوس دهم (the same as under the icon) |
| Support email | info@go2game.ir. If it should be another, change `SUPPORT_EMAIL` in `src/app/boot-guards.js`, `privacy.html` and both landing pages together |
| Support phone | empty, as you decided for Haft Eqlim |
| Website | optional. Bazaar applies its rules to whatever is given here, so leave it empty until the landing page shows the everyday places and the valley |
| Privacy policy | `https://phobia-kappa.vercel.app/privacy.html` (publish the current one first; the app has its own copy inside) |
| Icon | [`docs/store/bazaar-icon-512.png`](store/bazaar-icon-512.png) |
| Screenshots | [`docs/store/screenshots/fa/`](store/screenshots/fa/), in the order of their numbers: twelve (12 is the most), 1080 × 1920, each under 1 MB |
| Age rating (ESRA) | If you request it, answer the fear questions honestly, horror mode included. Expect 12+ |

Wording to avoid: «درمان» as a promise, «روان‌درمانی», «مشاوره», «تشخیص». Don't present the 123 and 1480 help lines as
partners.

### Short description (44 of 60 characters)

```
نُه ترس، قدم‌به‌قدم. بازیِ تمرینی، نه درمان.
```

### Full description (729 of 800 characters)

```
«فانوس دهم» بازیِ سه‌بعدی‌ای است دربارهٔ گشتن در یک دره و روبه‌رو شدن با نُه ترس: سگ، عنکبوت، مار، ارتفاع، تاریکی، جای تنگ، سوزن، پرواز و آبِ عمیق.

در دره قدم بزن، به آدم‌هایش کمک کن و بفهم مادربزرگت چرا از آن‌جا رفت. هر وقت خواستی سراغِ یک ترس برو: پنج آزمون، از آسان‌ترین قدم تا سخت‌ترین، در جاهایی آشنا مثل پارک، آشپزخانه و استخر. چقدر نزدیک شوی با خودت است و هر لحظه می‌توانی بیرون بیایی. اگر جای ترسناک‌تر می‌خواهی، «حالت ترسناک» را روشن کن.

بازی بر اصولِ مواجههٔ تدریجی در روان‌شناسی ساخته شده است.

پیش از نصب بدانید:
• رایگان، بدون تبلیغ و ثبت‌نام.
• بدون اینترنت کار می‌کند و داده‌ها فقط روی گوشی می‌ماند.
• اندروید ۷ به بالا، با Android System WebView به‌روز.
• بازی‌ای تمرینی و آموزشی است و جای متخصص را نمی‌گیرد.
```

### English (optional)

Name `The Tenth Lantern`; short description (59 characters):

```
Face nine fears, one step at a time. Practice, not therapy.
```

Description (745 characters):

```
The Tenth Lantern is a 3D game about exploring a valley and facing nine fears: dogs, spiders, snakes, heights, the dark, tight spaces, needles, flying and deep water.

Walk the valley, help the people who live there, and find out why your grandmother left. When you want to, pick a fear: five trials, from the easiest step to the hardest, in everyday places like a park, a kitchen and a pool. You decide how close you get, and you can leave at any moment. Want it scarier? Switch on horror mode.

The game is built on graded exposure.

Good to know:
• Free, no ads, no sign-up.
• Works offline; your data stays on your phone.
• Android 7+, with an up-to-date Android System WebView.
• A practice and learning game, not a substitute for a professional.
```

### What's new (first release)

```
نخستین نسخهٔ فانوس دهم در بازار. اولین فانوس منتظر توست.
```

### Note for the reviewer («توضیحات بیشتر برای بررسی‌کننده»)

```
همهٔ بازی داخلِ همین APK است. برنامه مجوز اینترنت ندارد، به هیچ سروری وصل نمی‌شود و حساب کاربری نمی‌خواهد. رایگان است و تبلیغ و خرید درون‌برنامه‌ای ندارد. پیشرفت بازیکن فقط روی همان گوشی می‌ماند. سیاست حریم خصوصی داخل بازی، در تنظیمات و «دربارهٔ بازی»، هست.

برای دیدن بازی: در صفحهٔ آغاز «شروعِ گشت‌وگذار» را بزنید و در دره قدم بزنید، یا یکی از نُه ترس را انتخاب کنید (مثلاً «سگ‌ها»)، یادداشت آغاز را بپذیرید و وارد آزمون شوید. هر صحنه را هر لحظه می‌شود با «بیرون برو» ترک کرد و دکمهٔ «آرامش» تمرینی کوتاه برای آرام شدن باز می‌کند.

بازی دربارهٔ ترس از سگ، عنکبوت، مار، ارتفاع، تاریکی، جای تنگ، سوزن، پرواز و آبِ عمیق است و بر اصول مواجههٔ تدریجی ساخته شده. خشونت یا آسیب در آن نیست؛ قلمروی سوزن یک واکسن زدنِ معمولی را در درمانگاه نشان می‌دهد. جاها به‌طور پیش‌فرض روزمره و روشن‌اند؛ «حالت ترسناک» اختیاری است و خودِ بازیکن روشنش می‌کند. بازی خودش را تمرینی و آموزشی معرفی می‌کند، نه درمان یا ابزار پزشکی، و شمارهٔ اورژانس اجتماعی (۱۲۳) و صدای مشاور بهزیستی (۱۴۸۰) را برای مواقع بحران نشان می‌دهد.

مجوز اعلان (POST_NOTIFICATIONS) فقط برای یادآور روزانهٔ خود بازی است که خاموش است تا بازیکن در تنظیمات روشنش کند؛ RECEIVE_BOOT_COMPLETED همان یادآور را پس از خاموش و روشن شدن گوشی نگه می‌دارد. هیچ اعلان تبلیغاتی فرستاده نمی‌شود. VIBRATE برای لرزش‌های کوتاه هنگام بازی است.

داستان، شخصیت‌ها، صحنه‌ها، نوشته‌ها و کد کار سازندهٔ بازی است. مدل‌ها، صداها، قلم و کتابخانه‌های دیگران با مجوزشان به کار رفته‌اند و در «دربارهٔ بازی» آمده‌اند؛ بخشی از جلوه‌های صوتی با ElevenLabs ساخته شده است.
پشتیبانی: info@go2game.ir
```

## 6. Before you press publish

- **ElevenLabs:** some sounds were made with it. Confirm that your plan allows commercial use.
- **Dog coat photos:** confirm where the reference photos came from.
- **Google's developer verification** reaches certified Android phones worldwide during 2027; from then an install
  from Bazaar needs the developer registered with Google (Haft Eqlim's `ANDROID.md` has the details).
- After approval, Bazaar's «دریافت از بازار» badge (unchanged, at least 40 px tall) can go on the landing page,
  linked to `https://cafebazaar.ir/app/<package id>`. Not before: the contract forbids it.

New pictures after a change of looks: `node scripts/render-store.cjs play <folder> fa` (usage at the top of the file).

## 7. What the 2026-11-06 review fixed

| Area | What was wrong | Now |
| --- | --- | --- |
| Persian: progress report | The whole `#/report` page was English by design | Clinical Persian: Iranian dates (۱۵ آبان ۱۴۰۵), Persian digits, localized trial names, conditions, real-world steps and experiments. An «English version» button switches it, chart included, for a clinician who reads English (`reportEnglish`, `rep.*` keys) |
| Persian: oath editor | "Set a goal" dialog and the oath meter were hardcoded English | Translated (`oath.*`), and it now uses the oath wording the button already used |
| Persian: screen reader | The self-check's five answer groups were labelled in English | Labelled with the Persian question |
| Persian: scenes | "ROOF ACCESS" sign (heights) and the MRI screen's first "READY" were English | Translated, drawn right to left |
| Persian: type | System font only, so it rendered differently on every phone | Vazirmatn (SIL OFL, 46 KB, self-hosted in `assets/fonts/`, Arabic-script range only, so English pages never fetch it). Also used on the share card and canvas signs |
| Persian: separators | " · " next to Persian digits read as a zero: «۳ · ۳ · ۲» looked like «۳۰۳۰۲» | Persian pages use " \| " (the render pass in `faDigitsIn`) |
| Persian default in the app | Iranian phones are often set to English, so the app would open in English | `?source=twa` (the app's start URL) opens in Persian unless the player chose English. `?lang=fa` / `?lang=en` links set and save the language (the landing page uses them) |
| Persian install manifest | One English manifest | `manifest.fa.json` (name, description, `dir: rtl`); the page switches its manifest link with the language. Use it as the TWA's `webManifestUrl` |
| Daily reminder on Android | `new Notification()` throws "Illegal constructor" on Android Chrome, so the opt-in reminder never showed on phones; its SVG icon can't be drawn in the Android shade either | Posted through the service worker (`showLocalNotification`), PNG icon, Persian title; a tap opens the game (`notificationclick` in `sw.js`) |
| Contact | Feedback was copy-only ("send it to the person who shared it"), and Google Forms are unreliable from Iran | «فرستادن با ایمیل» opens the mail app with the note written. The address shows in the feedback box, Settings and About (`SUPPORT_EMAIL` in `src/app/boot-guards.js`) |
| Privacy policy | Only an in-app paragraph | `privacy.html`: static, Persian then English, no script, cached for offline. Linked from the first-run notice, Settings and About |
| About | No version, contact, or content-ownership statement | Version and build date, contact, link to the full policy, the "our own work, these assets under free licences" line (Bazaar's copyright academy asks for it), Vazirmatn credit |
| Landing page | None | `landing/fa/`, the Persian page (English is at `landing/`) |
| Store material | None | 10 Persian phone screenshots (`docs/store/screenshots/fa/`) and a 512 px icon in `docs/store/` |

Checked and fine then:

- Every route, drawer and dialog swept in Persian on desktop: no English left except proper nouns (SUDS, CBT,
  MRI, credits) and the closed legacy realms (water and the others, reachable only with `?all=1`).
  A key scan finds every literal `t()`/`tf()` key with a Persian entry.
- No request leaves the game's own host (no CDN, fonts, analytics or ads). Nothing offers another store or an
  APK, which Bazaar forbids inside the app.
- Persian letters stay joined under `letter-spacing` in current Chrome (tested), so no override is needed.
- The smoke test (`npm run smoke`: first run, every realm's trial, phones in English and Persian, touch, the
  story) passes on these changes.
- The Android app's start URL (`?source=twa`) opens in Persian on a phone set to English; a saved English choice
  wins; `?lang=en` saves and drops itself from the address.
