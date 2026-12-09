package in.gowda.staybook;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.pm.PackageManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int IMPORT = 1;
    private static final int EXPORT = 2;
    private static final int SMS_PERMISSION = 3;
    private static final int OWNER_PERMISSION = 4;
    private WebView browser;
    private ValueCallback<Uri[]> pendingImport;
    private String pendingExport;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        browser = new WebView(this);
        WebSettings settings = browser.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        browser.addJavascriptInterface(new BackupBridge(), "StaybookNative");
        browser.setWebViewClient(new AssetClient());
        browser.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (pendingImport != null) pendingImport.onReceiveValue(null);
                pendingImport = callback;
                Intent open = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try {
                    startActivityForResult(open, IMPORT);
                } catch (ActivityNotFoundException e) {
                    pendingImport = null;
                    callback.onReceiveValue(null);
                    message("No file picker is available on this device.");
                }
                return true;
            }
        });
        setContentView(browser);
        openRegister(getIntent());
    }

    private void openRegister(Intent intent) {
        boolean fromAlert = intent != null && OwnerAlerts.OPEN.equals(intent.getAction());
        browser.loadUrl("https://" + HOST + "/index.html" + (fromAlert ? "?ownerAlert=1#bills" : ""));
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (OwnerAlerts.OPEN.equals(intent.getAction())) openRegister(intent);
    }

    @Override protected void onResume() {
        super.onResume();
        RentSmsReceiver.refresh(this);
    }

    private class AssetClient extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String path = uri.getPath();
            if (!"https".equals(uri.getScheme()) || !HOST.equals(uri.getHost()) || path == null || path.contains(".."))
                return missing();
            String asset = path.equals("/") ? "index.html" : path.substring(1);
            try {
                InputStream data = getAssets().open(asset);
                Map<String, String> headers = new HashMap<>();
                headers.put("Cache-Control", "no-cache");
                headers.put("X-Content-Type-Options", "nosniff");
                headers.put("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-src 'none'; base-uri 'none'");
                return new WebResourceResponse(mime(asset), "utf-8", 200, "OK", headers, data);
            } catch (IOException ex) {
                return missing();
            }
        }
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if ("https".equals(uri.getScheme()) && HOST.equals(uri.getHost())) return false;
            if ("https".equals(uri.getScheme()) && request.isForMainFrame()) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
                } catch (ActivityNotFoundException ex) {
                    message("No app is available to open this link.");
                }
            }
            return true;
        }
    }

    private WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, new ByteArrayInputStream(new byte[0]));
    }

    private String mime(String asset) {
        if (asset.endsWith(".js") || asset.endsWith(".mjs")) return "text/javascript";
        if (asset.endsWith(".html")) return "text/html";
        if (asset.endsWith(".css")) return "text/css";
        if (asset.endsWith(".png")) return "image/png";
        if (asset.endsWith(".svg")) return "image/svg+xml";
        if (asset.endsWith(".woff2")) return "font/woff2";
        if (asset.endsWith(".webmanifest")) return "application/manifest+json";
        if (asset.endsWith(".json")) return "application/json";
        return "application/octet-stream";
    }

    public class BackupBridge {
        @JavascriptInterface public void saveBackup(String name, String text) {
            saveDocument(name, text, "application/json");
        }
        @JavascriptInterface public void saveCalendar(String name, String text) {
            saveDocument(name, text, "text/calendar");
        }
        @JavascriptInterface public boolean syncRentPlans(String json) {
            return RentSmsReceiver.sync(MainActivity.this, json);
        }
        @JavascriptInterface public String ownerAlertsStatus() {
            return RentSmsReceiver.ownerStatus(MainActivity.this);
        }
        @JavascriptInterface public void enableOwnerAlerts() {
            runOnUiThread(() -> {
                RentSmsReceiver.ownerEnabled(MainActivity.this, true);
                if (android.os.Build.VERSION.SDK_INT >= 33 &&
                    checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, OWNER_PERMISSION);
                } else refreshOwnerStatus();
            });
        }
        @JavascriptInterface public void disableOwnerAlerts() {
            RentSmsReceiver.ownerEnabled(MainActivity.this, false);
            runOnUiThread(() -> refreshOwnerStatus());
        }
        @JavascriptInterface public String rentSmsStatus() {
            return RentSmsReceiver.status(MainActivity.this);
        }
        @JavascriptInterface public void enableRentSms() {
            runOnUiThread(() -> showSmsControl());
        }
        @JavascriptInterface public void disableRentSms() {
            RentSmsReceiver.disable(MainActivity.this);
            runOnUiThread(() -> refreshStatus());
        }
    }

    private void showSmsControl() {
        if (RentSmsReceiver.enabled(this) && RentSmsReceiver.allowed(this)) {
            new AlertDialog.Builder(this).setTitle("Automatic rent SMS is on")
                .setMessage("Only enrolled residents in the live register receive due-date reminders.")
                .setNegativeButton("Keep on", null)
                .setPositiveButton("Turn off", (d,w) -> { RentSmsReceiver.disable(this); refreshStatus(); }).show();
            return;
        }
        new AlertDialog.Builder(this).setTitle("Enable automatic rent SMS?")
            .setMessage("Staybook will send one SMS from your default SIM to each enrolled resident with unpaid rent on their due day, at or after 9 AM India time. Your carrier may charge for each message. You can turn this off in Reminders.")
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Continue", (d,w) -> {
                if (RentSmsReceiver.allowed(this)) {
                    RentSmsReceiver.enable(this);
                    refreshStatus();
                } else {
                    requestPermissions(new String[]{Manifest.permission.SEND_SMS}, SMS_PERMISSION);
                }
            }).show();
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == OWNER_PERMISSION) {
            RentSmsReceiver.refresh(this);
            refreshOwnerStatus();
            return;
        }
        if (code != SMS_PERMISSION) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) RentSmsReceiver.enable(this);
        else RentSmsReceiver.permissionDenied(this);
        refreshStatus();
    }

    private void refreshOwnerStatus() {
        browser.evaluateJavascript("window.dispatchEvent(new CustomEvent('staybook-owner-status'))", null);
        message(RentSmsReceiver.ownerStatus(this));
    }

    private void refreshStatus() {
        browser.evaluateJavascript("window.dispatchEvent(new CustomEvent('staybook-sms-status'))", null);
        message(RentSmsReceiver.status(this).split("\n")[0]);
    }

    private void saveDocument(String name, String text, String type) {
        if (name == null || text == null) return;
        runOnUiThread(() -> {
            if (pendingExport != null) return;
            pendingExport = text;
            String safeName = name.replaceAll("[^A-Za-z0-9._-]", "_");
            Intent create = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(type).putExtra(Intent.EXTRA_TITLE, safeName);
            try {
                startActivityForResult(create, EXPORT);
            } catch (ActivityNotFoundException ex) {
                pendingExport = null;
                message("No file picker is available on this device.");
            }
        });
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (code == IMPORT && pendingImport != null) {
            pendingImport.onReceiveValue(uri == null ? null : new Uri[]{uri});
            pendingImport = null;
        } else if (code == EXPORT) {
            String json = pendingExport;
            pendingExport = null;
            if (json == null || uri == null) return;
            new Thread(() -> {
                try (OutputStream output = getContentResolver().openOutputStream(uri, "wt")) {
                    if (output == null) throw new IOException("Unavailable file.");
                    output.write(json.getBytes(StandardCharsets.UTF_8));
                } catch (IOException | SecurityException ex) {
                    runOnUiThread(() -> message("File could not be saved. Choose a different folder."));
                    return;
                }
                runOnUiThread(() -> message("File saved."));
            }).start();
        }
    }
    private void message(String text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }
    @Override public void onBackPressed() {
        browser.evaluateJavascript("(() => { const d = document.querySelector('dialog[open]'); if (d) { d.close(); return true; } return false; })()", closed -> {
            if (!"true".equals(closed)) {
                if (browser.canGoBack()) browser.goBack();
                else finish();
            }
        });
    }
}
