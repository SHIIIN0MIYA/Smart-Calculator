package com.advcalc.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private static final int FILE_CHOOSER_REQ = 1001;
    private static final int FILE_EXPORT_REQ = 1002;
    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private String pendingExportContent = null;
    private float safeTopDp = 0f;
    private float safeBottomDp = 0f;
    private boolean pageLoaded = false;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);

        // True edge-to-edge layout behind transparent status & navigation bars
        Window w = getWindow();
        w.setStatusBarColor(Color.TRANSPARENT);
        w.setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            w.setDecorFitsSystemWindows(false);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(lp);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            w.setStatusBarContrastEnforced(false);
            w.setNavigationBarContrastEnforced(false);
        }

        webView = new WebView(this);
        webView.setBackgroundColor(Color.TRANSPARENT);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        setContentView(webView);

        // Listen for exact system bar insets and inject into WebView CSS variables
        webView.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                float density = getResources().getDisplayMetrics().density;
                if (density <= 0f) density = 1f;
                int topPx;
                int bottomPx;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                    topPx = bars.top;
                    bottomPx = bars.bottom;
                } else {
                    topPx = insets.getSystemWindowInsetTop();
                    bottomPx = insets.getSystemWindowInsetBottom();
                }
                safeTopDp = topPx / density;
                safeBottomDp = bottomPx / density;
                injectSafeInsets();
                return insets;
            }
        });
        webView.requestApplyInsets();

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                pageLoaded = true;
                injectSafeInsets();
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(
                    WebView view,
                    ValueCallback<Uri[]> callback,
                    FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                    startActivityForResult(Intent.createChooser(intent, "选择布局配置文件"), FILE_CHOOSER_REQ);
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
            }
        });

        webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
        applySystemBars(false);

        // Android 13+ predictive back gesture support
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                new OnBackInvokedCallback() {
                    @Override
                    public void onBackInvoked() {
                        handleBackNavigation(true);
                    }
                }
            );
        }

        webView.loadUrl("file:///android_asset/index.html");
    }

    private void injectSafeInsets() {
        if (!pageLoaded || webView == null) return;
        final String js = String.format(
            java.util.Locale.US,
            "document.documentElement.style.setProperty('--safe-top','%.2fpx');document.documentElement.style.setProperty('--safe-bottom','%.2fpx');",
            safeTopDp, safeBottomDp
        );
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (webView != null) webView.evaluateJavascript(js, null);
            }
        });
    }

    private void applySystemBars(final boolean dark) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Window w = getWindow();
                w.setStatusBarColor(Color.TRANSPARENT);
                w.setNavigationBarColor(Color.TRANSPARENT);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    WindowInsetsController controller = w.getInsetsController();
                    if (controller != null) {
                        int lightFlags = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                                       | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                        controller.setSystemBarsAppearance(dark ? 0 : lightFlags, lightFlags);
                    }
                    return;
                }

                int flags = View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                          | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                          | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
                if (!dark && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                    }
                }
                w.getDecorView().setSystemUiVisibility(flags);
            }
        });
    }

    private void notifyExportResult(final boolean ok, final String msg) {
        if (webView == null) return;
        final String safeMsg = (msg == null ? "" : msg).replace("\\", "\\\\").replace("'", "\\'");
        final String js = "if(window.onAndroidExportResult){window.onAndroidExportResult(" + (ok ? "true" : "false") + ",'" + safeMsg + "');}";
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (webView != null) webView.evaluateJavascript(js, null);
            }
        });
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQ) {
            if (filePathCallback != null) {
                Uri[] results = null;
                if (resultCode == Activity.RESULT_OK && data != null && data.getData() != null) {
                    results = new Uri[]{ data.getData() };
                }
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
            return;
        }
        if (requestCode == FILE_EXPORT_REQ) {
            String payload = pendingExportContent;
            pendingExportContent = null;
            if (resultCode == Activity.RESULT_OK && data != null && data.getData() != null && payload != null) {
                Uri targetUri = data.getData();
                try (OutputStream os = getContentResolver().openOutputStream(targetUri)) {
                    if (os != null) {
                        os.write(payload.getBytes(StandardCharsets.UTF_8));
                        os.flush();
                        notifyExportResult(true, resolveDisplayPath(targetUri));
                    } else {
                        notifyExportResult(false, "无法打开目标文件");
                    }
                } catch (Exception e) {
                    notifyExportResult(false, e.getMessage());
                }
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    private String resolveDisplayPath(Uri uri) {
        if (uri == null) return "";
        String displayName = "";
        try (Cursor c = getContentResolver().query(uri, new String[]{ OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) displayName = c.getString(idx);
            }
        } catch (Exception ignored) {}

        try {
            if (DocumentsContract.isDocumentUri(this, uri)) {
                String docId = DocumentsContract.getDocumentId(uri);
                if (docId != null) {
                    if (docId.startsWith("primary:")) {
                        String rel = docId.substring("primary:".length());
                        if (!rel.isEmpty()) return "手机存储 / " + rel.replace("/", " / ");
                    } else if (docId.startsWith("raw:")) {
                        String raw = docId.substring("raw:".length());
                        raw = raw.replaceFirst("^/storage/emulated/0/", "手机存储 / ");
                        return raw.replace("/", " / ");
                    } else if (docId.contains(":")) {
                        String[] parts = docId.split(":", 2);
                        if (parts.length == 2 && !parts[1].isEmpty() && !parts[1].matches("^\\d+$")) {
                            return parts[0] + " / " + parts[1].replace("/", " / ");
                        }
                    }
                }
            }
        } catch (Exception ignored) {}

        if (displayName != null && !displayName.isEmpty()) {
            return "所选目录 / " + displayName;
        }
        return uri.getLastPathSegment() != null ? uri.getLastPathSegment() : "";
    }

    private void handleBackNavigation(final boolean useFinish) {
        if (webView != null) {
            webView.evaluateJavascript(
                "(function(){ return window.handleAndroidBack ? window.handleAndroidBack() : false; })()",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        if (!"true".equals(value)) {
                            if (useFinish) {
                                finish();
                            } else {
                                MainActivity.super.onBackPressed();
                            }
                        }
                    }
                }
            );
        } else if (useFinish) {
            finish();
        } else {
            super.onBackPressed();
        }
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        handleBackNavigation(false);
    }

    private void triggerHaptic(final int level) {
        try {
            Vibrator vibrator = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (vm != null) vibrator = vm.getDefaultVibrator();
            } else {
                vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            }

            if (vibrator != null && vibrator.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    int effectId = (level >= 1) ? VibrationEffect.EFFECT_CLICK : VibrationEffect.EFFECT_TICK;
                    vibrator.vibrate(VibrationEffect.createPredefined(effectId));
                } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    long ms = (level >= 1) ? 16L : 10L;
                    int amp = (level >= 1) ? 90 : 45;
                    vibrator.vibrate(VibrationEffect.createOneShot(ms, amp));
                } else {
                    vibrator.vibrate((level >= 1) ? 16L : 10L);
                }
                return;
            }
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (webView != null) {
                        webView.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
                    }
                }
            });
        } catch (Exception ignored) {
        }
    }

    public class AndroidBridge {
        @JavascriptInterface
        public void setDarkTheme(boolean dark) {
            applySystemBars(dark);
        }

        @JavascriptInterface
        public void haptic(int level) {
            triggerHaptic(level);
        }

        @JavascriptInterface
        public void copyToClipboard(final String text) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                        if (cm != null) {
                            cm.setPrimaryClip(ClipData.newPlainText("SmartCalculator", text == null ? "" : text));
                        }
                    } catch (Exception ignored) {
                    }
                }
            });
        }

        @JavascriptInterface
        public void exportTextFile(final String filename, final String content) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        pendingExportContent = content == null ? "" : content;
                        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                        intent.addCategory(Intent.CATEGORY_OPENABLE);
                        intent.setType("application/json");
                        intent.putExtra(Intent.EXTRA_TITLE, (filename != null && !filename.isEmpty()) ? filename : "layout.json");
                        startActivityForResult(intent, FILE_EXPORT_REQ);
                    } catch (Exception e) {
                        pendingExportContent = null;
                        notifyExportResult(false, e.getMessage());
                    }
                }
            });
        }

        @JavascriptInterface
        public void shareTextFile(final String filename, final String content) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent send = new Intent(Intent.ACTION_SEND);
                        send.setType("text/plain");
                        send.putExtra(Intent.EXTRA_SUBJECT, (filename != null && !filename.isEmpty()) ? filename : "高级计算器-自定义模块布局.json");
                        send.putExtra(Intent.EXTRA_TEXT, content == null ? "" : content);
                        startActivity(Intent.createChooser(send, "分享布局配置"));
                    } catch (Exception ignored) {
                    }
                }
            });
        }
    }
}
