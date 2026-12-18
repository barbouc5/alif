package com.alif.compagnie.fireos5;

import android.Manifest;
import android.app.Activity;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JsPromptResult;
import android.webkit.MimeTypeMap;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final String APP_ORIGIN = "https://localhost";
    private static final int MICROPHONE_REQUEST = 1;
    private WebView webView;
    private PermissionRequest pendingMicrophone;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        WebView.setWebContentsDebuggingEnabled(
            (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        webView.setWebViewClient(new LocalWebViewClient());
        webView.setWebChromeClient(new LocalChromeClient());
        setContentView(webView);
        webView.loadUrl(APP_ORIGIN + "/");
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::navigateBack);
        }
    }

    // API 22–32 has no OnBackInvokedDispatcher. On 33+ the registered
    // platform callback above handles gesture navigation without AndroidX.
    @android.annotation.SuppressLint("GestureBackNavigation")
    @Override
    public void onBackPressed() {
        navigateBack();
    }

    private void navigateBack() {
        webView.evaluateJavascript("window.dispatchEvent(new Event('alif-back'))", null);
    }

    private static boolean isLocal(Uri uri) {
        return "https".equals(uri.getScheme())
            && "localhost".equals(uri.getEncodedAuthority());
    }

    private static WebResourceResponse emptyResponse(int status, String reason) {
        return new WebResourceResponse("text/plain", "UTF-8", status, reason,
            Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private final class LocalWebViewClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (!isLocal(uri)) {
                return "http".equals(uri.getScheme()) ? emptyResponse(403, "Forbidden") : null;
            }
            // The app origin serves packaged assets only, including when no network is available.
            if (!"GET".equals(request.getMethod())) {
                return emptyResponse(405, "Method Not Allowed");
            }
            String path = uri.getPath();
            if (path == null || "/".equals(path)) {
                path = "/index.html";
            }
            if (path.indexOf('\\') >= 0) {
                return emptyResponse(404, "Not Found");
            }
            for (String segment : path.substring(1).split("/", -1)) {
                if (segment.isEmpty() || ".".equals(segment) || "..".equals(segment)) {
                    return emptyResponse(404, "Not Found");
                }
            }
            try {
                InputStream data = getAssets().open("alif" + path, AssetManager.ACCESS_STREAMING);
                String extension = path.substring(path.lastIndexOf('.') + 1);
                String mime = "js".equals(extension) ? "application/javascript"
                    : MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension);
                return new WebResourceResponse(mime == null ? "application/octet-stream" : mime, null, data);
            } catch (IOException e) {
                return emptyResponse(404, "Not Found");
            }
        }

        @Override
        @SuppressWarnings("deprecation")
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            return !isLocal(Uri.parse(url));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return request.isForMainFrame() && !isLocal(request.getUrl());
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            // The navigation callbacks above are not notified for every main-frame load (e.g. POST).
            if (!isLocal(Uri.parse(url))) {
                view.stopLoading();
                view.loadUrl(APP_ORIGIN + "/");
            }
        }
    }

    private final class LocalChromeClient extends WebChromeClient {
        @Override
        public boolean onJsPrompt(WebView view, String url, String message, String defaultValue,
                                  JsPromptResult result) {
            // The shared exit handler can call one local command without exposing a Java object.
            if ("alif:exit".equals(message) && isLocal(Uri.parse(url))) {
                result.confirm("");
                finishAndRemoveTask();
            } else {
                result.cancel();
            }
            return true;
        }

        @Override
        public void onPermissionRequest(PermissionRequest request) {
            String[] resources = request.getResources();
            if (!isLocal(request.getOrigin()) || resources.length != 1
                    || !PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resources[0])
                    || pendingMicrophone != null) {
                request.deny();
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                pendingMicrophone = request;
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MICROPHONE_REQUEST);
                return;
            }
            request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest request) {
            if (request == pendingMicrophone) pendingMicrophone = null;
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode != MICROPHONE_REQUEST || pendingMicrophone == null) return;
        PermissionRequest request = pendingMicrophone;
        pendingMicrophone = null;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
            request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        } else {
            request.deny();
        }
    }

    @Override
    protected void onPause() {
        webView.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        webView.onResume();
    }

    @Override
    protected void onDestroy() {
        if (pendingMicrophone != null) {
            pendingMicrophone.deny();
            pendingMicrophone = null;
        }
        setContentView(new FrameLayout(this));
        webView.destroy();
        super.onDestroy();
    }
}
