// Only in the Android app: scripts/android.cjs puts this first in the page.
// A WebView has no downloads, sharing, printing, notifications or wake lock,
// so what the game asks of the browser is handed to the app instead
// (android/src/app/lanternwalk/MainActivity.java, class Shell).
(() => {
  "use strict";
  const app = window.LanternShell;
  if (!app) return;

  // Every file is in the app already; there is nothing to keep for offline.
  try { navigator.serviceWorker.register = () => Promise.reject(new Error("not in the app")); } catch {}

  const base64 = (blob) => new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] || "");
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });

  // "Download": a link with a blob: address and a name, clicked by the page.
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (!this.download || !/^blob:/.test(this.href)) return click.call(this);
    const name = this.download;
    fetch(this.href).then((r) => r.blob())
      .then(async (b) => app.save(name, b.type || "application/octet-stream", await base64(b)))
      .catch((e) => console.warn("[Lanternwalk] save:", e));
  };

  const put = (o, k, value) => { try { Object.defineProperty(o, k, { configurable: true, value }); } catch {} };
  put(navigator, "canShare", (d) => !!(d && d.files && d.files.length === 1 && d.files[0].type === "image/png"));
  put(navigator, "share", async (d) => app.share("image/png", await base64(d.files[0]), d.text || ""));
  put(window, "print", () => app.print());

  put(navigator, "wakeLock", { request: async () => { app.awake(true); return { release: async () => app.awake(false), addEventListener() {} }; } });
  // (A trial left by a reload never let go of its lock.)
  app.awake(false);

  // Settings asks through this; the reminder itself is the app's own alarm
  // (scheduleReminders in src/app/data-tools.js).
  class Notification {
    static get permission() { return app.mayNotify() ? "granted" : "default"; }
    static requestPermission() {
      return new Promise((ok) => {
        window.__shellMayNotify = (yes) => { window.__shellMayNotify = null; ok(yes ? "granted" : "denied"); };
        app.askNotify();
      });
    }
  }
  put(window, "Notification", Notification);
})();
