# Lanternwalk on Cafe Bazaar

What it takes to publish Lanternwalk («فانوس‌به‌دست») on Cafe Bazaar, what was reviewed and fixed for it on
2026-11-06, and the steps that are left. The packaging follows the path the studio already used for Haft Eqlim:
a Trusted Web Activity (TWA) built with Bubblewrap, a host that is reachable from Iran, and the same Bazaar
developer account. The Haft Eqlim repository has the full Bubblewrap setup and signing walkthrough
(`~/Desktop/projects/Stragetic-game/docs/ANDROID.md`), and this page does not repeat it.

## 1. Readiness review (2026-11-06)

### Fixed in this pass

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

### Checked and fine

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

### Known limits, not fixed here

- **Small phones (360×640 CSS px):** during a trial the coach panel, the read-the-moment card, the 2×2 action bar
  and the joystick cover most of the 3D view. It works, but the animal has little room. Worth a compact HUD pass
  for phones (also on the ideas list of the 2026-10-25 QA sweep).
- The snake's always-rearing pose (left from the QA sweep: needs a rig pass).
- Dark realm rungs 4–5 are close to pure black, by design; some phones' screens will show nothing at all.
- Captions only, no Persian voice (the neural voice track is retired).

## 2. Decisions for the owner

1. **Where the game is served.** The live site is `https://phobia-kappa.vercel.app/`. Vercel addresses are
   filtered in Iran from time to time, and a Bazaar reviewer, and most players, open the app from inside Iran.
   The TWA can only show what that host serves. Recommended: serve it from the studio's Irancell server as
   `https://lanternwalk.go2game.ir` (a static nginx site next to `eqlim.go2game.ir`; see §5). The game is static
   files: run `npm run build` and `rsync` the `dist/` folder. (`/api/feedback` is a Vercel function; on another
   host the feedback box falls back to email and copy.)
2. **Package id.** Suggested `ir.go2game.lanternwalk`. It can never change after the first upload.
3. **Signing key.** A new keystore for this app (`~/keys/lanternwalk.keystore`), backed up twice. Losing it means
   the app can never be updated.
4. **Support contact.** The game and the policy name `info@go2game.ir`, the studio's address on go2game.ir.
   If Lanternwalk should have its own address, change `SUPPORT_EMAIL` (`src/app/boot-guards.js`),
   `privacy.html`, `landing/index.html` and `landing/fa/index.html` together. Bazaar's contract (6-11 ز) also counts an answering phone
   number; add it to the listing (and, if you want, to `privacy.html`).
5. **Where the landing page lives.** It works as-is at `<game host>/landing/`. To put it at
   `https://go2game.ir/lanternwalk/` instead (the studio site, and the registered website on Bazaar), copy
   `landing/` into `sites/go2game/lanternwalk/` in the Haft Eqlim repository, change its `../` links to the game's
   address and its font path to `/fonts/`, and add a Lanternwalk card to the go2game.ir home page ("بازی‌های بیشتر
   در راه است"). Pushing that repository deploys go2game.ir.

## 3. The Android app (TWA)

Same tools and steps as Haft Eqlim's `docs/ANDROID.md`. The values that differ:

| Field | Value |
| --- | --- |
| `packageId` | `ir.go2game.lanternwalk` (decision 2) |
| `host` | `lanternwalk.go2game.ir` (decision 1) |
| `name` / `launcherName` | `فانوس‌به‌دست` (the listing's name must match the name under the icon) |
| `startUrl` | `/?source=twa` (opens in Persian; see §1) |
| `webManifestUrl` | `https://<host>/manifest.fa.json` |
| `themeColor`, `navigationColor`, `backgroundColor` | `#0f1724`, `#0f1724`, `#050816` (the game's) |
| `iconUrl` / `maskableIconUrl` | `https://<host>/assets/icons/icon-512.png` / `icon-maskable-512.png` |
| `orientation` | `any` (the trials also play in landscape) |
| `display` | `standalone` (the game never goes fullscreen on touch, on purpose) |
| `enableNotifications` | `true`, only for the opt-in daily reminder (Settings → Reminders) |
| `fallbackType` | `webview` (phones without Chrome; the game needs WebGL, WebView 111+) |
| `minSdkVersion` | 24 |

**assetlinks.json.** Serve `https://<host>/.well-known/assetlinks.json` (200, `application/json`, no redirect) with
both statements: Chrome's (the package and the signing key's SHA-256, so the address bar disappears) and
Bazaar's TWA check:

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": { "namespace": "android_app", "package_name": "ir.go2game.lanternwalk",
                "sha256_cert_fingerprints": ["<the release key's SHA-256>"] }
  },
  {
    "relation": ["check_validation"],
    "target": { "namespace": "cafebazaar_twa", "package_name": "ir.go2game.lanternwalk" }
  }
]
```

Before uploading, test both paths: a phone with Chrome (full screen, no address bar, opens in Persian) and one
with Chrome disabled (the WebView fallback; Settings → Reminders then says notifications aren't supported,
which is expected).

## 4. The listing, ready to paste

Copy the Persian exactly: the half-spaces (ZWNJ) matter.

| Field | Value |
| --- | --- |
| Type → category | بازی ← **شبیه‌سازی** (alternative: تفننی). Bazaar's game categories are استراتژی، اکشن، امتیازی، تفننی، رانندگی، شبیه‌سازی، کلمات و دانستنی‌ها، کودک، معمایی، ورزشی. Not the «پزشکی» app category: the game is not a medical service |
| Price | رایگان; leave «برنامه نیاز به پرداخت درون‌برنامه‌ای دارد» unticked |
| Name | فانوس‌به‌دست |
| Support email | info@go2game.ir (decision 4) |
| Website | the landing page's address (decision 5) |
| Privacy policy | `https://<host>/privacy.html` |
| Icon | [`docs/store/bazaar-icon-512.png`](store/bazaar-icon-512.png): 512 × 512, full-bleed, no transparency (Bazaar rounds the corners) |
| Screenshots | [`docs/store/screenshots/fa/`](store/screenshots/fa/), in the order of their numbers. Ten, 1080 × 1920 JPEG, Persian, as the app shows them (touch UI, no browser bar) |
| Age rating (ESRA) | Optional on Bazaar today (the Foundation plans to require it within a year). If you request it, answer the fear questions honestly: fear is the game's subject (a dog that bounds over at rung 5, total darkness, an MRI). Expect 12+ |

Wording to avoid in the listing (Bazaar's deceptive-behaviour rule, and words that suggest a clinical service):
«درمان» as a promise, «روان‌درمانی», «مشاوره», «تشخیص». Naming the fears is fine. Don't present the 123 and
1480 help lines as partners.

### Short description (51 of 60 characters)

```
نُه ترس، قدم‌به‌قدم. بازیِ تمرینی، نه درمان.
```

### Full description (780 of 800 characters)

```
«فانوس‌به‌دست» بازیِ سه‌بعدی‌ای است دربارهٔ نُه ترس: سگ، عنکبوت، مار، ارتفاع، تاریکی، جای تنگ، سوزن، پرواز و آبِ عمیق.

هر ترس یک قلمرو با پنج آزمون است، از آسان‌ترین قدم تا سخت‌ترین. پیش از هر آزمون می‌گویی می‌ترسی چه بشود، وارد می‌شوی و می‌مانی، با یک ضربه به ترست نمره می‌دهی، و بعد می‌بینی همان شد یا نه. بازی بر اصولِ مواجههٔ تدریجی در روان‌شناسی ساخته شده است.

داستانِ «فانوس‌های دره» با هر آزمون ورق می‌خورد و ۵۶ درسِ کوتاه دربارهٔ آغاز و آرام گرفتنِ ترس‌ها دارد. ستاره‌ها، قدم‌های زندگیِ واقعی، خودسنجی و گزارش پیشرفت هم کنارش هست.

پیش از نصب بدانید:
• رایگان، بدون تبلیغ و ثبت‌نام؛ داده‌ها فقط روی گوشی می‌ماند.
• بار اول به اینترنت نیاز دارد.
• اندروید ۷ به بالا، با کروم یا Android System WebView به‌روز.
• بازی‌ای تمرینی و آموزشی است و جای متخصص را نمی‌گیرد.
```

### English (optional fields)

Name `Lanternwalk`; short description (56 characters):

```
Face nine fears, one step at a time. Practice, not therapy.
```

Description (781 characters):

```
Lanternwalk is a 3D game about nine fears: dogs, spiders, snakes, heights, the dark, tight spaces, needles, flying and deep water.

Each fear is a realm of five trials, from the easiest step to the hardest. Say what you're afraid will happen, go in, tap a number for how scared you are, then see whether it happened. The game is built on graded exposure.

The story, The Lanterns of the Valley, turns a page with every trial and carries 56 short lessons on how fears start and settle. Stars, real-world steps, a self-check and a progress report sit beside it.

Good to know:
• Free, no ads, no sign-up; your data stays on your phone.
• Needs the internet the first time.
• Android 7+, with Chrome or an up-to-date Android System WebView.
• A practice and learning game, not a substitute for a professional.
```

### What's new (first release)

```
نخستین نسخهٔ فانوس‌به‌دست در بازار. اولین فانوس منتظر توست.
```

### Note for the reviewer («توضیحات بیشتر برای بررسی‌کننده»)

Fill in the host first.

```
این برنامه نسخهٔ اندرویدی (TWA) بازی تحت وب «فانوس‌به‌دست» در نشانی <host> است. عبارت check_validation بازار در فایل assetlinks.json سایت قرار دارد.

بازی رایگان است، تبلیغ و خرید درون‌برنامه‌ای ندارد و حساب کاربری نمی‌خواهد. هیچ داده‌ای به سرور فرستاده نمی‌شود، مگر یادداشتِ بازخوردی که خودِ بازیکن بنویسد و بفرستد: مسافرها، سابقهٔ تمرین و تنظیمات فقط در حافظهٔ مرورگرِ همان گوشی می‌مانند. سیاست حریم خصوصی در اولین صفحهٔ بازی، در تنظیمات و در «دربارهٔ بازی» پیوند دارد: <host>/privacy.html

برای دیدن بازی: در صفحهٔ آغاز یکی از نُه ترس را بزنید (مثلاً «سگ‌ها»)، یادداشت آغاز را بپذیرید و وارد آزمون اول شوید. هر صحنه را هر لحظه می‌شود ترک کرد و دکمهٔ «آرامش» تمرینی کوتاه برای آرام شدن باز می‌کند.

بازی دربارهٔ ترس از سگ، عنکبوت، مار، ارتفاع، تاریکی، جای تنگ، سوزن، پرواز و آبِ عمیق است و بر اصول مواجههٔ تدریجی ساخته شده. خشونت یا آسیب در آن نیست؛ قلمروی سوزن یک واکسن زدنِ معمولی را در درمانگاه نشان می‌دهد. خودش را بازی تمرینی و آموزشی معرفی می‌کند، نه درمان یا ابزار پزشکی، و شمارهٔ اورژانس اجتماعی (۱۲۳) و صدای مشاور بهزیستی (۱۴۸۰) را برای مواقع بحران نشان می‌دهد.

دسترسی اعلان (POST_NOTIFICATIONS) فقط برای یادآور روزانهٔ خود بازی است که بازیکن خودش در تنظیمات روشن یا خاموش می‌کند. هیچ اعلان تبلیغاتی فرستاده نمی‌شود.

داستان، شخصیت‌ها، صحنه‌ها، نوشته‌ها و کد کار سازندهٔ بازی است. مدل‌های جانوران (Quaternius، CC0)، صداهای ضبط‌شده (BigSoundBank و Freesound، CC0؛ Mixkit)، قلم وزیرمتن (SIL OFL) و کتابخانه‌های three.js و Rapier (MIT/Apache) با مجوز آزادشان به کار رفته‌اند، بخشی از جلوه‌های صوتی با ElevenLabs ساخته شده، و همه در «دربارهٔ بازی» آمده‌اند.
پشتیبانی: info@go2game.ir
```

## 5. Serving it from go2game.ir (decision 1)

A server block beside the game's in `deploy/nginx-eqlim.conf` of the Haft Eqlim repository, and the certificate
extended with `-d lanternwalk.go2game.ir`. DNS: `A lanternwalk → 2.144.28.115`.

```nginx
server {
  listen 443 ssl;
  listen [::]:443 ssl;
  http2 on;
  server_name lanternwalk.go2game.ir;
  ssl_certificate /etc/letsencrypt/live/eqlim.go2game.ir/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/eqlim.go2game.ir/privkey.pem;
  root /srv/lanternwalk/site;
  index index.html;
  charset utf-8;
  gzip on;
  gzip_types text/css application/javascript text/javascript application/json application/manifest+json image/svg+xml model/gltf-binary model/gltf+json;
  add_header Strict-Transport-Security "max-age=31536000" always;
  add_header X-Content-Type-Options nosniff always;
  # nginx's mime.types has no glTF entry. (Don't add a `types {}` block here:
  # it replaces the whole inherited map instead of adding to it.)
  location ~* \.glb$  { default_type model/gltf-binary; expires 30d; }
  location ~* \.gltf$ { default_type model/gltf+json; expires 30d; }
  location /.well-known/ { default_type application/json; try_files $uri =404; }
  location /assets/ { expires 30d; add_header Cache-Control "public, max-age=2592000"; }
  # The page, the code and the service worker revalidate, so an update shows on reload.
  location / { try_files $uri $uri/ =404; add_header Cache-Control "no-cache"; }
}
```

Check after deploying: `curl -sI https://lanternwalk.go2game.ir/assets/fonts/vazirmatn-arabic-wght-normal.woff2`
(`font/woff2`), the same for a `.wasm` under `assets/vendor/rapier/` (`application/wasm`) and a `.glb` under
`assets/models/`.

The hash router (`#/dogs`) needs no rewrites. Keep the Vercel site up until players who installed the web app
there have moved; they keep their data only on the old address (storage belongs to an origin).

## 6. Store screenshots and landing images

Both come from the real game, from a staged traveler (no player's data): `node scripts/render-store.cjs` retakes
them in English and Persian. How to use it is at the top of the file.

## 7. After approval

- Add Bazaar's official «دریافت از بازار» badge (the unchanged image from Bazaar's developer site, at least 40 px
  tall, linked to `https://cafebazaar.ir/app/<packageId>`) to the landing page's hero and "play" card. Until
  then the listing's contract forbids using Bazaar's marks.
- Google's developer verification reaches certified Android phones worldwide during 2027; from then a
  Bazaar install needs the developer registered with Google (Haft Eqlim's ANDROID.md has the details).
