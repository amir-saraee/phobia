package app.lanternwalk;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.util.Base64;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The game, full screen, out of the app's own assets. */
public class MainActivity extends Activity {
  /**
   * Google keeps this name for pages inside apps; it leads nowhere on the
   * internet. The player's progress belongs to this address: changing it
   * would lose everybody's.
   */
  static final String HOST = "appassets.androidplatform.net";
  /** ?source=twa: opens in Persian until the player chooses (src/i18n.js). */
  static final String START = "https://" + HOST + "/?source=twa";
  /** The page's styles need this much (color-mix). */
  static final int OLDEST_ENGINE = 111;
  static final int SAVE = 1, PICK = 2, NOTIFY = 3;

  private static final Map<String, String> TYPES = new HashMap<>();
  static {
    String[] t = {"html", "text/html", "js", "text/javascript", "mjs", "text/javascript", "css", "text/css", "json", "application/json",
        "wasm", "application/wasm", "svg", "image/svg+xml", "webp", "image/webp", "png", "image/png", "jpg", "image/jpeg", "m4a", "audio/mp4",
        "mp3", "audio/mpeg", "woff2", "font/woff2", "glb", "model/gltf-binary", "ktx2", "image/ktx2", "txt", "text/plain"};
    for (int i = 0; i < t.length; i += 2) TYPES.put(t[i], t[i + 1]);
  }

  private FrameLayout root;
  private WebView web;
  private ValueCallback<Uri[]> picking;
  private byte[] saving;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    root = new FrameLayout(this);
    root.setBackgroundResource(R.color.night);
    // From Android 15 an app is drawn under the system bars; keep clear of them.
    if (Build.VERSION.SDK_INT >= 35) root.setOnApplyWindowInsetsListener((v, in) -> {
      Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
      v.setPadding(i.left, i.top, i.right, i.bottom);
      return WindowInsets.CONSUMED;
    });
    setContentView(root);
    try { web = new WebView(this); } catch (RuntimeException noEngine) { old(false); return; }
    setUp();
    root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    Matcher m = Pattern.compile("Chrome/(\\d+)").matcher(web.getSettings().getUserAgentString());
    if (m.find() && Integer.parseInt(m.group(1)) < OLDEST_ENGINE) old(true); else web.loadUrl(START);
  }

  private void old(boolean canTry) {
    AlertDialog.Builder b = new AlertDialog.Builder(this).setTitle(R.string.old_title).setMessage(R.string.old_text)
        .setCancelable(false).setNegativeButton(R.string.old_close, (d, w) -> finish());
    if (canTry) b.setPositiveButton(R.string.old_try, (d, w) -> web.loadUrl(START));
    b.show();
  }

  private void setUp() {
    web.setBackgroundColor(getColor(R.color.deep));
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setSupportZoom(false);
    s.setTextZoom(100);   // (the game has its own "Bigger text")
    if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
    web.addJavascriptInterface(new Shell(), "LanternShell");

    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        return HOST.equals(r.getUrl().getHost()) ? asset(r.getUrl()) : null;
      }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (HOST.equals(u.getHost())) return false;
        String scheme = String.valueOf(u.getScheme());
        // Only a link somebody can tap: help lines, credits, the support address.
        if (scheme.equals("mailto")) open(new Intent(Intent.ACTION_SENDTO, u));
        else if (scheme.equals("https") || scheme.equals("http")) open(new Intent(Intent.ACTION_VIEW, u));
        else if (scheme.equals("tel")) open(new Intent(Intent.ACTION_DIAL, u));
        return true;
      }
      // A phone short of memory stops the page: begin again, instead of
      // letting Android close the app. Progress is saved as it happens.
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
        root.removeView(v);
        v.destroy();
        web = null;
        recreate();
        return true;
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
        if (picking != null) picking.onReceiveValue(null);
        picking = done;
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        try { startActivityForResult(i, PICK); } catch (ActivityNotFoundException e) { picking = null; say(R.string.no_app); return false; }
        return true;
      }
    });
  }

  private WebResourceResponse asset(Uri u) {
    String path = u.getPath();
    path = path == null || path.isEmpty() || path.equals("/") ? "index.html" : path.substring(1);
    String type = TYPES.get(path.substring(path.lastIndexOf('.') + 1).toLowerCase(java.util.Locale.ROOT));
    if (type == null) type = "application/octet-stream";
    boolean text = type.startsWith("text/") || type.endsWith("json") || type.endsWith("xml");
    try {
      return new WebResourceResponse(type, text ? "utf-8" : null, 200, "OK",
          Collections.singletonMap("Cache-Control", "no-cache"), getAssets().open("web/" + path));
    } catch (IOException missing) {
      return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0]));
    }
  }

  private void open(Intent i) {
    try { startActivity(i); } catch (ActivityNotFoundException e) { say(R.string.no_app); }
  }
  private void say(int text) { Toast.makeText(this, text, Toast.LENGTH_SHORT).show(); }
  private void tell(String js) { if (web != null) web.evaluateJavascript(js, null); }

  /** What the page can ask of the phone (android/web/shell.js is its other half). */
  private class Shell {
    @JavascriptInterface public void save(String name, String type, String base64) {
      byte[] data = Base64.decode(base64, Base64.DEFAULT);
      runOnUiThread(() -> {
        saving = data;
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name);
        try { startActivityForResult(i, SAVE); } catch (ActivityNotFoundException e) { saving = null; say(R.string.not_saved); }
      });
    }
    @JavascriptInterface public void share(String type, String base64, String text) {
      byte[] data = Base64.decode(base64, Base64.DEFAULT);
      runOnUiThread(() -> {
        try (OutputStream o = new FileOutputStream(new File(getCacheDir(), SharedFile.NAME))) { o.write(data); }
        catch (IOException e) { say(R.string.not_saved); return; }
        Uri u = Uri.parse("content://" + getPackageName() + ".shared/" + SharedFile.NAME);
        Intent i = new Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, u).putExtra(Intent.EXTRA_TEXT, text)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        i.setClipData(android.content.ClipData.newRawUri("", u));
        open(Intent.createChooser(i, null));
      });
    }
    @JavascriptInterface public void print() {
      runOnUiThread(() -> {
        PrintManager p = (PrintManager) getSystemService(PRINT_SERVICE);
        if (p != null && web != null) p.print("Lanternwalk", web.createPrintDocumentAdapter("Lanternwalk"), new PrintAttributes.Builder().build());
      });
    }
    @JavascriptInterface public void awake(boolean on) {
      runOnUiThread(() -> {
        if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      });
    }
    @JavascriptInterface public boolean mayNotify() {
      return getSystemService(NotificationManager.class).areNotificationsEnabled();
    }
    /** Answers through window.__shellMayNotify(true | false). */
    @JavascriptInterface public void askNotify() {
      runOnUiThread(() -> {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
          requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, NOTIFY);
        else answerNotify();
      });
    }
    @JavascriptInterface public void remind(boolean on, String title, String body) {
      Reminder.set(MainActivity.this, on, title, body);
    }
  }

  private void answerNotify() {
    tell("window.__shellMayNotify&&window.__shellMayNotify(" + getSystemService(NotificationManager.class).areNotificationsEnabled() + ")");
  }
  @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
    if (code == NOTIFY) answerNotify();
  }

  @Override protected void onActivityResult(int code, int result, Intent data) {
    Uri u = result == RESULT_OK && data != null ? data.getData() : null;
    if (code == PICK && picking != null) {
      picking.onReceiveValue(u == null ? null : new Uri[] {u});
      picking = null;
    } else if (code == SAVE) {
      byte[] bytes = saving;
      saving = null;
      if (u == null) return;   // (changed their mind)
      try (OutputStream o = getContentResolver().openOutputStream(u)) {
        if (bytes == null || o == null) throw new IOException();
        o.write(bytes);
        say(R.string.saved);
      } catch (IOException | RuntimeException e) { say(R.string.not_saved); }
    }
  }

  // The page answers Back itself (src/app/router.js): it closes what is on
  // top, steps out of a trial, or goes back a page. On Home it leaves.
  @SuppressWarnings("deprecation")
  @Override public void onBackPressed() {
    if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed();
  }
  @Override protected void onPause() { super.onPause(); if (web != null) web.onPause(); }
  @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
  @Override protected void onDestroy() {
    if (web != null) { root.removeView(web); web.destroy(); web = null; }
    super.onDestroy();
  }
}
