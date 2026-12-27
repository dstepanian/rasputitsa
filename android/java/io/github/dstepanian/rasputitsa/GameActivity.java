package io.github.dstepanian.rasputitsa;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.IOException;

/**
 * The game in a window of its own. With internet it opens the newest version from the web; the game then keeps a copy
 * for playing without internet. Before that first copy exists, the files inside this app are used under the same address,
 * so progress is the same either way.
 */
public class GameActivity extends Activity {
    private static final String HOST = "dstepanian.github.io", BASE = "/rasputitsa/", START = "https://" + HOST + BASE;
    private final Handler later = new Handler(Looper.getMainLooper());
    private FrameLayout box;
    private WebView web;
    private volatile boolean own; // use the files inside the app
    private boolean shown;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) { // draw beside the camera hole too, then keep the game itself clear of it
            WindowManager.LayoutParams p = getWindow().getAttributes();
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(p);
        }
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true); // only the test build (android/try.mjs)
        box = new FrameLayout(this);
        box.setOnApplyWindowInsetsListener((v, in) -> {
            if (Build.VERSION.SDK_INT >= 28 && in.getDisplayCutout() != null) v.setPadding(in.getDisplayCutout().getSafeInsetLeft(), in.getDisplayCutout().getSafeInsetTop(), in.getDisplayCutout().getSafeInsetRight(), in.getDisplayCutout().getSafeInsetBottom());
            else v.setPadding(0, 0, 0, 0);
            return Build.VERSION.SDK_INT >= 30 ? WindowInsets.CONSUMED : in.consumeSystemWindowInsets();
        });
        setContentView(box);
        open();
    }

    private void open() {
        web = new WebView(this);
        web.setBackgroundColor(0xff14160f);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100); // the layout has its own sizes
        s.setUserAgentString(s.getUserAgentString() + " RasputitsaApp/1");
        web.setWebViewClient(new Client());
        box.addView(web, new FrameLayout.LayoutParams(-1, -1));
        web.requestFocus();
        own = !online();
        load();
    }

    private void load() {
        shown = false;
        web.loadUrl(START);
        final WebView now = web;
        if (!own) later.postDelayed(() -> { if (!shown && now == web) useOwn(); }, 12000); // a network that never answers
    }

    private void useOwn() {
        if (own) return;
        own = true;
        web.stopLoading();
        load();
    }

    private boolean online() {
        ConnectivityManager c = getSystemService(ConnectivityManager.class);
        NetworkCapabilities n = c == null ? null : c.getNetworkCapabilities(c.getActiveNetwork());
        return n != null && n.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
    }

    private class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!own || !HOST.equals(u.getHost()) || u.getPath() == null || !u.getPath().startsWith(BASE)) return null;
            String f = u.getPath().substring(BASE.length());
            if (f.isEmpty()) f = "index.html";
            try { return new WebResourceResponse(type(f), f.matches(".*\\.(html|js|css|webmanifest)") ? "utf-8" : null, getAssets().open("game/" + f)); }
            catch (IOException e) { return null; }
        }

        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith(BASE)) return false;
            try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (RuntimeException e) { /* nothing can open it */ }
            return true;
        }

        @Override public void onPageCommitVisible(WebView v, String url) { shown = true; }
        @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame()) useOwn(); }
        @Override public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse e) { if (r.isForMainFrame()) useOwn(); }

        /** Android took the memory back while the player was elsewhere. Progress is saved, so simply open the game again. */
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            box.removeAllViews();
            v.destroy();
            if (v == web) open();
            return true;
        }
    }

    private static String type(String f) {
        switch (f.substring(f.lastIndexOf('.') + 1)) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "woff2": return "font/woff2";
            case "png": return "image/png";
            case "jpg": return "image/jpeg";
            case "webmanifest": return "application/manifest+json";
            default: return "application/octet-stream";
        }
    }

    @Override protected void onPause() { super.onPause(); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); bars(); }
    @Override protected void onDestroy() { later.removeCallbacksAndMessages(null); box.removeAllViews(); web.destroy(); super.onDestroy(); }
    @Override public void onWindowFocusChanged(boolean has) { super.onWindowFocusChanged(has); if (has) bars(); }

    /** The Back button closes a sheet or opens the pause menu; on the title it leaves the game. */
    @Override public void onBackPressed() { web.evaluateJavascript("!!(window.G0&&G0.back&&G0.back())", (done) -> { if (!"true".equals(done)) finish(); }); }

    private void bars() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) { c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); c.hide(WindowInsets.Type.systemBars()); }
        } else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
}
