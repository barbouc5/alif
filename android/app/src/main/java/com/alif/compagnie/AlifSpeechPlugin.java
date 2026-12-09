package com.alif.compagnie;

import android.Manifest;
import android.app.Activity;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.pm.ServiceInfo;
import android.content.res.XmlResourceParser;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.speech.ModelDownloadListener;
import android.speech.RecognitionListener;
import android.speech.RecognitionService;
import android.speech.RecognitionSupport;
import android.speech.RecognitionSupportCallback;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Log;
import androidx.annotation.NonNull;
import androidx.annotation.RequiresApi;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.Executor;
import java.util.concurrent.atomic.AtomicBoolean;
import org.xmlpull.v1.XmlPullParser;

/**
 * Strictly on-device Arabic speech recognition plugin for Alif (Android 12 / API 31+).
 *
 * Privacy & architecture guarantees:
 * - Uses exclusively SpeechRecognizer.createOnDeviceSpeechRecognizer(Context).
 * - NEVER uses cloud speech recognition as a fallback.
 * - Never records, saves, logs, or transmits raw child audio.
 * - API 31/33/34 calls are isolated in @RequiresApi nested helpers so class loading
 *   is 100% crash-free on Android 7-11 (API 24-30) and Amazon Fire OS 7 (API 28).
 * - Supports guided offline Arabic pack installation via triggerModelDownload() (API 33/34)
 *   with clean fallback to official Android voice/speech settings.
 */
@CapacitorPlugin(
    name = "AlifSpeech",
    permissions = {
        @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO })
    }
)
public class AlifSpeechPlugin extends Plugin {

    private static final String LOG_TAG = "AlifVocal";
    private static final String DEFAULT_ARABIC_LOCALE = "ar-SA";
    private static final String[] ARABIC_PROBE_LOCALES = new String[] {
        "ar-SA",
        "ar-EG",
        "ar-AE",
        "ar-MA",
        "ar-001",
        "ar"
    };
    private static final int MAX_ALTERNATIVES = 5;
    private static final long RMS_EMIT_INTERVAL_MS = 50L;
    private static final long CAPABILITY_TIMEOUT_MS = 4500L;
    private static final long SESSION_HARD_TIMEOUT_MS = 7000L;
    private static final long DOWNLOAD_INITIAL_TIMEOUT_MS = 15_000L;
    private static final long DOWNLOAD_PROGRESS_TIMEOUT_MS = 60_000L;

    // Explicit integer values matching Android SpeechRecognizer constants (API 31/33/34)
    private static final int ERR_LANGUAGE_NOT_SUPPORTED = 12;
    private static final int ERR_LANGUAGE_UNAVAILABLE = 13;
    private static final int ERR_CANNOT_CHECK_SUPPORT = 14;
    private static final int ERR_CANNOT_LISTEN_TO_DOWNLOAD_EVENTS = 15;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private SpeechRecognizer activeRecognizer = null;
    private SpeechRecognizer activeDownloadRecognizer = null;
    private int activeSessionId = 0;
    private long lastRmsEmitAtMs = 0L;
    private Runnable activeHardTimeoutRunnable = null;

    @PluginMethod
    public void checkCapability(PluginCall call) {
        final Context ctx = getContext();
        final int apiLevel = Build.VERSION.SDK_INT;
        final String androidVersion = Build.VERSION.RELEASE != null ? Build.VERSION.RELEASE : "";

        if (ctx == null) {
            call.resolve(
                buildCapabilityPayload(
                    "engine_unavailable",
                    false,
                    false,
                    false,
                    false,
                    apiLevel,
                    androidVersion,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null
                )
            );
            return;
        }

        final String providerPkg = resolveRecognitionProviderPackage(ctx);

        if (apiLevel < Build.VERSION_CODES.S) {
            call.resolve(
                buildCapabilityPayload(
                    "unsupported_android_version",
                    false,
                    false,
                    false,
                    false,
                    apiLevel,
                    androidVersion,
                    null,
                    providerPkg,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null
                )
            );
            return;
        }

        mainHandler.post(() -> {
            final boolean onDeviceAvailable = isOnDeviceAvailableSafe(ctx);
            if (!onDeviceAvailable) {
                Log.i(
                    LOG_TAG,
                    "checkCapability: api=" + apiLevel + " version=" + androidVersion + " onDeviceAvailable=false provider=" + providerPkg
                );
                call.resolve(
                    buildCapabilityPayload(
                        "engine_unavailable",
                        false,
                        false,
                        false,
                        true,
                        apiLevel,
                        androidVersion,
                        null,
                        providerPkg,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null
                    )
                );
                return;
            }

            // Android 12 (API 31-32): createOnDeviceSpeechRecognizer is supported,
            // while checkRecognitionSupport / triggerModelDownload require API 33+.
            if (apiLevel < Build.VERSION_CODES.TIRAMISU) {
                call.resolve(
                    buildCapabilityPayload(
                        "ready",
                        true,
                        true,
                        false,
                        true,
                        apiLevel,
                        androidVersion,
                        DEFAULT_ARABIC_LOCALE,
                        providerPkg,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null
                    )
                );
                return;
            }

            // Android 13+ (API 33+): query all on-device languages first, then probe Arabic variants if needed.
            checkArabicSupportApi33(ctx, apiLevel, androidVersion, providerPkg, call);
        });
    }

    @PluginMethod
    public void downloadArabicModel(PluginCall call) {
        final Context ctx = getContext();
        final int apiLevel = Build.VERSION.SDK_INT;
        final String requestedLocale = sanitizeArabicLocale(call.getString("locale"));

        if (ctx == null) {
            resolveDownloadResult(call, false, "engine_unavailable", requestedLocale, -1, "context_null");
            return;
        }

        if (apiLevel < Build.VERSION_CODES.TIRAMISU) {
            resolveDownloadResult(call, false, "unsupported", requestedLocale, -1, "api_below_33");
            return;
        }

        mainHandler.post(() -> {
            if (!isOnDeviceAvailableSafe(ctx)) {
                resolveDownloadResult(call, false, "engine_unavailable", requestedLocale, -1, "on_device_unavailable");
                return;
            }

            destroyActiveDownloadRecognizer();

            final SpeechRecognizer recognizer = createOnDeviceRecognizerSafe(ctx);
            if (recognizer == null) {
                resolveDownloadResult(call, false, "error", requestedLocale, -1, "create_recognizer_failed");
                return;
            }
            activeDownloadRecognizer = recognizer;

            final Intent intent = buildModelDownloadIntent(requestedLocale);

            if (apiLevel >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                final AtomicBoolean settled = new AtomicBoolean(false);
                final AtomicBoolean sawProgress = new AtomicBoolean(false);
                final Runnable[] timeoutHolder = new Runnable[1];

                timeoutHolder[0] = () -> {
                    if (settled.compareAndSet(false, true)) {
                        destroyDownloadRecognizerIfSame(recognizer);
                        String fallbackStatus = sawProgress.get() ? "downloading" : "pending";
                        emitDownloadStateEvent(fallbackStatus, -1, requestedLocale, -1, "timeout_background");
                        resolveDownloadResult(call, true, fallbackStatus, requestedLocale, -1, "timeout_background");
                    }
                };
                mainHandler.postDelayed(timeoutHolder[0], DOWNLOAD_INITIAL_TIMEOUT_MS);

                Api34Helper.triggerDownloadWithListener(
                    recognizer,
                    intent,
                    ContextCompat.getMainExecutor(ctx),
                    new DownloadBridgeCallback() {
                        @Override
                        public void onProgress(int completedPercent) {
                            sawProgress.set(true);
                            mainHandler.removeCallbacks(timeoutHolder[0]);
                            mainHandler.postDelayed(timeoutHolder[0], DOWNLOAD_PROGRESS_TIMEOUT_MS);

                            JSObject progressEvent = new JSObject();
                            progressEvent.put("percent", completedPercent);
                            progressEvent.put("locale", requestedLocale);
                            notifyListeners("speechModelDownloadProgress", progressEvent);
                            emitDownloadStateEvent("downloading", completedPercent, requestedLocale, -1, null);
                        }

                        @Override
                        public void onSuccess() {
                            if (settled.compareAndSet(false, true)) {
                                mainHandler.removeCallbacks(timeoutHolder[0]);
                                destroyDownloadRecognizerIfSame(recognizer);
                                emitDownloadStateEvent("completed", 100, requestedLocale, -1, null);
                                resolveDownloadResult(call, true, "completed", requestedLocale, -1, null);
                            }
                        }

                        @Override
                        public void onScheduled() {
                            if (settled.compareAndSet(false, true)) {
                                mainHandler.removeCallbacks(timeoutHolder[0]);
                                destroyDownloadRecognizerIfSame(recognizer);
                                emitDownloadStateEvent("pending", -1, requestedLocale, -1, "scheduled_by_android");
                                resolveDownloadResult(call, true, "pending", requestedLocale, -1, "scheduled_by_android");
                            }
                        }

                        @Override
                        public void onError(int error, String detail) {
                            if (error == ERR_CANNOT_LISTEN_TO_DOWNLOAD_EVENTS) {
                                // Provider accepted trigger without progress callbacks; fall back to fire-and-forget API 33 call.
                                if (settled.compareAndSet(false, true)) {
                                    mainHandler.removeCallbacks(timeoutHolder[0]);
                                    try {
                                        Api33Helper.triggerDownload(recognizer, intent);
                                        emitDownloadStateEvent("pending", -1, requestedLocale, error, "triggered_without_listener");
                                        resolveDownloadResult(
                                            call,
                                            true,
                                            "pending",
                                            requestedLocale,
                                            error,
                                            "triggered_without_listener"
                                        );
                                    } catch (Throwable err) {
                                        emitDownloadStateEvent("failed", -1, requestedLocale, error, err.getClass().getSimpleName());
                                        resolveDownloadResult(
                                            call,
                                            false,
                                            "error",
                                            requestedLocale,
                                            error,
                                            err.getClass().getSimpleName()
                                        );
                                    } finally {
                                        mainHandler.postDelayed(() -> destroyDownloadRecognizerIfSame(recognizer), 1500L);
                                    }
                                }
                                return;
                            }

                            if (settled.compareAndSet(false, true)) {
                                mainHandler.removeCallbacks(timeoutHolder[0]);
                                destroyDownloadRecognizerIfSame(recognizer);
                                emitDownloadStateEvent("failed", -1, requestedLocale, error, detail);
                                resolveDownloadResult(call, false, "error", requestedLocale, error, detail);
                            }
                        }
                    }
                );
            } else {
                // Android 13 (API 33): fire-and-forget system model download trigger
                try {
                    Api33Helper.triggerDownload(recognizer, intent);
                    emitDownloadStateEvent("pending", -1, requestedLocale, -1, "api33_scheduled");
                    resolveDownloadResult(call, true, "pending", requestedLocale, -1, "api33_scheduled");
                } catch (Throwable err) {
                    emitDownloadStateEvent("failed", -1, requestedLocale, -1, err.getClass().getSimpleName());
                    resolveDownloadResult(call, false, "error", requestedLocale, -1, err.getClass().getSimpleName());
                } finally {
                    mainHandler.postDelayed(() -> destroyDownloadRecognizerIfSame(recognizer), 1500L);
                }
            }
        });
    }

    /**
     * Opens the most direct official Android screen for installing offline speech recognition languages:
     * 1. Active RecognitionService's declared settingsActivity (official Android RecognitionService metadata).
     * 2. Android Voice Input settings (Settings.ACTION_VOICE_INPUT_SETTINGS).
     * 3. Android Languages & Input settings (Settings.ACTION_INPUT_METHOD_SETTINGS).
     * 4. Android System Locale settings (Settings.ACTION_LOCALE_SETTINGS).
     * 5. Android Settings home (Settings.ACTION_SETTINGS).
     * Never uses unofficial or unverified URLs.
     */
    @PluginMethod
    public void openSpeechSettings(PluginCall call) {
        final Context ctx = getContext();
        final Activity activity = getActivity();
        if (ctx == null) {
            JSObject res = new JSObject();
            res.put("opened", false);
            res.put("target", "none");
            call.resolve(res);
            return;
        }

        mainHandler.post(() -> {
            final PackageManager pm = ctx.getPackageManager();
            final List<NamedIntent> candidates = new ArrayList<>();

            // 1. Official settingsActivity declared by the installed RecognitionService (e.g. Google Speech Services)
            Intent providerSettings = resolveRecognitionProviderSettingsIntent(ctx, pm);
            if (providerSettings != null) {
                candidates.add(new NamedIntent("recognition_service_settings", providerSettings));
            }

            // 2. Official Android Voice Input settings
            candidates.add(new NamedIntent("voice_input_settings", new Intent(Settings.ACTION_VOICE_INPUT_SETTINGS)));

            // 3. Official Android Input Method / Keyboard & Voice settings
            candidates.add(new NamedIntent("input_method_settings", new Intent(Settings.ACTION_INPUT_METHOD_SETTINGS)));

            // 4. Official Android Locale settings
            candidates.add(new NamedIntent("locale_settings", new Intent(Settings.ACTION_LOCALE_SETTINGS)));

            // 5. Top-level Android Settings
            candidates.add(new NamedIntent("android_settings", new Intent(Settings.ACTION_SETTINGS)));

            for (NamedIntent candidate : candidates) {
                try {
                    if (candidate.intent.resolveActivity(pm) == null) {
                        continue;
                    }
                    if (activity != null) {
                        activity.startActivity(candidate.intent);
                    } else {
                        candidate.intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        ctx.startActivity(candidate.intent);
                    }
                    Log.i(LOG_TAG, "openSpeechSettings: opened target=" + candidate.name);
                    JSObject res = new JSObject();
                    res.put("opened", true);
                    res.put("target", candidate.name);
                    call.resolve(res);
                    return;
                } catch (Throwable err) {
                    Log.w(LOG_TAG, "openSpeechSettings: failed target=" + candidate.name + " err=" + err.getClass().getSimpleName());
                }
            }

            JSObject res = new JSObject();
            res.put("opened", false);
            res.put("target", "none");
            call.resolve(res);
        });
    }

    @PluginMethod
    public void startListening(PluginCall call) {
        final Context ctx = getContext();
        final int apiLevel = Build.VERSION.SDK_INT;

        if (ctx == null) {
            resolveStartError(call, "engine_unavailable");
            return;
        }

        if (apiLevel < Build.VERSION_CODES.S) {
            resolveStartError(call, "unsupported_android_version");
            return;
        }

        if (!hasMicrophonePermission(ctx)) {
            requestPermissionForAlias("microphone", call, "handleMicrophonePermissionResult");
            return;
        }

        beginOnDeviceRecognitionSession(call);
    }

    @PermissionCallback
    private void handleMicrophonePermissionResult(PluginCall call) {
        final Context ctx = getContext();
        if (getPermissionState("microphone") == PermissionState.GRANTED || (ctx != null && hasMicrophonePermission(ctx))) {
            beginOnDeviceRecognitionSession(call);
        } else {
            resolveStartError(call, "permission_denied");
        }
    }

    @PluginMethod
    public void stopListening(PluginCall call) {
        final int requestedSessionId = call.getInt("sessionId", -1);
        mainHandler.post(() -> {
            if (activeRecognizer != null && (requestedSessionId < 0 || requestedSessionId == activeSessionId)) {
                try {
                    activeRecognizer.stopListening();
                } catch (Throwable ignored) {
                    // Ignore stop race conditions
                }
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void cancelListening(PluginCall call) {
        mainHandler.post(() -> {
            invalidateAndDestroyActiveRecognizer();
            call.resolve();
        });
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        mainHandler.post(this::invalidateAndDestroyActiveRecognizer);
    }

    @Override
    protected void handleOnDestroy() {
        mainHandler.post(() -> {
            invalidateAndDestroyActiveRecognizer();
            destroyActiveDownloadRecognizer();
        });
        super.handleOnDestroy();
    }

    private void beginOnDeviceRecognitionSession(PluginCall call) {
        final Context ctx = getContext();
        if (ctx == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            resolveStartError(call, "unsupported_android_version");
            return;
        }

        final int sessionId = call.getInt("sessionId", activeSessionId + 1);
        final String locale = sanitizeArabicLocale(call.getString("locale"));

        mainHandler.post(() -> {
            if (!isOnDeviceAvailableSafe(ctx)) {
                resolveStartError(call, "engine_unavailable");
                return;
            }

            // Guarantee strictly one active recognizer and zero stale callbacks
            invalidateAndDestroyActiveRecognizer();
            activeSessionId = sessionId;
            lastRmsEmitAtMs = 0L;

            final SpeechRecognizer recognizer = createOnDeviceRecognizerSafe(ctx);
            if (recognizer == null) {
                resolveStartError(call, "engine_unavailable");
                return;
            }

            activeRecognizer = recognizer;
            final int boundSessionId = sessionId;

            recognizer.setRecognitionListener(
                new RecognitionListener() {
                    @Override
                    public void onReadyForSpeech(Bundle params) {
                        if (boundSessionId != activeSessionId) return;
                        emitStateEvent(boundSessionId, "ready");
                    }

                    @Override
                    public void onBeginningOfSpeech() {
                        if (boundSessionId != activeSessionId) return;
                        emitStateEvent(boundSessionId, "speech_started");
                    }

                    @Override
                    public void onRmsChanged(float rmsdB) {
                        if (boundSessionId != activeSessionId) return;
                        long now = SystemClock.elapsedRealtime();
                        if (now - lastRmsEmitAtMs < RMS_EMIT_INTERVAL_MS) return;
                        lastRmsEmitAtMs = now;
                        double safeRms = Float.isFinite(rmsdB) ? (double) rmsdB : -2.0d;
                        JSObject data = new JSObject();
                        data.put("sessionId", boundSessionId);
                        data.put("rmsdB", safeRms);
                        notifyListeners("speechRms", data);
                    }

                    @Override
                    public void onBufferReceived(byte[] buffer) {
                        // Raw audio bytes are intentionally ignored and never retained or logged.
                    }

                    @Override
                    public void onEndOfSpeech() {
                        if (boundSessionId != activeSessionId) return;
                        emitStateEvent(boundSessionId, "speech_ended");
                    }

                    @Override
                    public void onError(int error) {
                        if (boundSessionId != activeSessionId) return;
                        clearHardTimeout();
                        destroyActiveRecognizerKeepingSession();

                        JSObject errEvent = new JSObject();
                        errEvent.put("sessionId", boundSessionId);
                        errEvent.put("code", mapAndroidErrorCode(error));
                        errEvent.put("androidErrorCode", error);
                        notifyListeners("speechError", errEvent);
                    }

                    @Override
                    public void onResults(Bundle results) {
                        if (boundSessionId != activeSessionId) return;
                        clearHardTimeout();
                        destroyActiveRecognizerKeepingSession();

                        JSArray transcriptsArr = new JSArray();
                        JSArray confidencesArr = new JSArray();

                        if (results != null) {
                            ArrayList<String> matches = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                            float[] scores = results.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES);

                            if (matches != null) {
                                int limit = Math.min(matches.size(), MAX_ALTERNATIVES);
                                for (int i = 0; i < limit; i++) {
                                    String item = matches.get(i);
                                    if (item != null && !item.trim().isEmpty()) {
                                        transcriptsArr.put(item.trim());
                                        float rawScore = (scores != null && i < scores.length) ? scores[i] : -1.0f;
                                        double safeScore = Float.isFinite(rawScore) ? (double) rawScore : -1.0d;
                                        confidencesArr.put(Double.valueOf(safeScore));
                                    }
                                }
                            }
                        }

                        JSObject resultEvent = new JSObject();
                        resultEvent.put("sessionId", boundSessionId);
                        resultEvent.put("transcripts", transcriptsArr);
                        resultEvent.put("confidences", confidencesArr);
                        notifyListeners("speechResult", resultEvent);
                    }

                    @Override
                    public void onPartialResults(Bundle partialResults) {
                        // Partial results disabled for crisp single-letter evaluation
                    }

                    @Override
                    public void onEvent(int eventType, Bundle params) {
                        // Unused
                    }
                }
            );

            try {
                recognizer.startListening(buildArabicRecognitionIntent(locale));
                scheduleHardTimeout(boundSessionId);

                JSObject res = new JSObject();
                res.put("started", true);
                res.put("sessionId", boundSessionId);
                res.put("locale", locale);
                call.resolve(res);
            } catch (Throwable err) {
                invalidateAndDestroyActiveRecognizer();
                resolveStartError(call, "engine_error");
            }
        });
    }

    /**
     * Two-stage API 33+ Arabic on-device capability check:
     * - Stage 1 queries checkRecognitionSupport with a generic offline intent (no single EXTRA_LANGUAGE filter)
     *   so the provider returns ALL installed, pending, and supported on-device languages (including ar-EG, ar-SA,
     *   ar-AE, ar-MA, ar-001, ar-x-*, ar, etc.).
     * - Stage 2 only runs if Stage 1 returns empty catalogs or an error that may be caused by missing EXTRA_LANGUAGE,
     *   probing multiple Arabic variants before ever concluding language_unsupported.
     */
    private void checkArabicSupportApi33(
        Context ctx,
        int apiLevel,
        String androidVersion,
        String providerPkg,
        PluginCall call
    ) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            call.resolve(
                buildCapabilityPayload(
                    "ready",
                    true,
                    true,
                    false,
                    true,
                    apiLevel,
                    androidVersion,
                    DEFAULT_ARABIC_LOCALE,
                    providerPkg,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null
                )
            );
            return;
        }

        final SpeechRecognizer probe = createOnDeviceRecognizerSafe(ctx);
        if (probe == null) {
            call.resolve(
                buildCapabilityPayload(
                    "engine_unavailable",
                    false,
                    false,
                    false,
                    true,
                    apiLevel,
                    androidVersion,
                    null,
                    providerPkg,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null
                )
            );
            return;
        }

        final AtomicBoolean settled = new AtomicBoolean(false);
        final Runnable timeoutTask = () -> {
            if (settled.compareAndSet(false, true)) {
                destroyRecognizerQuietly(probe);
                call.resolve(
                    buildCapabilityPayload(
                        "ready",
                        true,
                        true,
                        false,
                        true,
                        apiLevel,
                        androidVersion,
                        DEFAULT_ARABIC_LOCALE,
                        providerPkg,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null
                    )
                );
            }
        };
        mainHandler.postDelayed(timeoutTask, CAPABILITY_TIMEOUT_MS);

        Api33Helper.checkSupport(
            probe,
            buildGenericOfflineSupportIntent(),
            ContextCompat.getMainExecutor(ctx),
            new SupportBridgeCallback() {
                @Override
                public void onResult(List<String> installedRaw, List<String> pendingRaw, List<String> supportedRaw) {
                    if (!settled.compareAndSet(false, true)) return;
                    mainHandler.removeCallbacks(timeoutTask);
                    destroyRecognizerQuietly(probe);

                    List<String> allInstalled = normalizeLocaleList(installedRaw);
                    List<String> allPending = normalizeLocaleList(pendingRaw);
                    List<String> allSupported = normalizeLocaleList(supportedRaw);

                    List<String> installedArabic = filterArabicLocales(allInstalled);
                    List<String> pendingArabic = filterArabicLocales(allPending);
                    List<String> supportedArabic = filterArabicLocales(allSupported);
                    List<String> downloadableArabic = subtractLocalesIgnoreCase(supportedArabic, installedArabic, pendingArabic);

                    if (!installedArabic.isEmpty()) {
                        String chosen = pickPreferredArabicLocale(installedArabic);
                        call.resolve(
                            buildCapabilityPayload(
                                "ready",
                                true,
                                true,
                                false,
                                true,
                                apiLevel,
                                androidVersion,
                                chosen,
                                providerPkg,
                                installedArabic,
                                supportedArabic,
                                pendingArabic,
                                downloadableArabic,
                                allInstalled,
                                allSupported,
                                subtractLocalesIgnoreCase(allSupported, allInstalled, allPending)
                            )
                        );
                        return;
                    }

                    if (!pendingArabic.isEmpty()) {
                        String chosen = pickPreferredArabicLocale(pendingArabic);
                        call.resolve(
                            buildCapabilityPayload(
                                "model_download_pending",
                                false,
                                true,
                                false,
                                true,
                                apiLevel,
                                androidVersion,
                                chosen,
                                providerPkg,
                                installedArabic,
                                supportedArabic,
                                pendingArabic,
                                downloadableArabic,
                                allInstalled,
                                allSupported,
                                subtractLocalesIgnoreCase(allSupported, allInstalled, allPending)
                            )
                        );
                        return;
                    }

                    if (!downloadableArabic.isEmpty() || !supportedArabic.isEmpty()) {
                        List<String> pool = !downloadableArabic.isEmpty() ? downloadableArabic : supportedArabic;
                        String chosen = pickPreferredArabicLocale(pool);
                        call.resolve(
                            buildCapabilityPayload(
                                "model_download_required",
                                false,
                                true,
                                true,
                                true,
                                apiLevel,
                                androidVersion,
                                chosen,
                                providerPkg,
                                installedArabic,
                                supportedArabic,
                                pendingArabic,
                                downloadableArabic,
                                allInstalled,
                                allSupported,
                                subtractLocalesIgnoreCase(allSupported, allInstalled, allPending)
                            )
                        );
                        return;
                    }

                    // If generic intent returned completely empty lists (or empty supported list),
                    // probe Arabic variants explicitly before deciding Arabic is unsupported.
                    if (allSupported.isEmpty()) {
                        probeArabicVariantsSequentially(
                            ctx,
                            apiLevel,
                            androidVersion,
                            providerPkg,
                            allInstalled,
                            allSupported,
                            allPending,
                            0,
                            call
                        );
                        return;
                    }

                    // Provider returned a real non-empty supported on-device catalog containing zero Arabic variants.
                    call.resolve(
                        buildCapabilityPayload(
                            "language_unsupported",
                            false,
                            true,
                            false,
                            true,
                            apiLevel,
                            androidVersion,
                            null,
                            providerPkg,
                            installedArabic,
                            supportedArabic,
                            pendingArabic,
                            downloadableArabic,
                            allInstalled,
                            allSupported,
                            subtractLocalesIgnoreCase(allSupported, allInstalled, allPending)
                        )
                    );
                }

                @Override
                public void onError(int error) {
                    if (!settled.compareAndSet(false, true)) return;
                    mainHandler.removeCallbacks(timeoutTask);
                    destroyRecognizerQuietly(probe);

                    if (error == ERR_LANGUAGE_UNAVAILABLE) {
                        call.resolve(
                            buildCapabilityPayload(
                                "model_download_required",
                                false,
                                true,
                                true,
                                true,
                                apiLevel,
                                androidVersion,
                                DEFAULT_ARABIC_LOCALE,
                                providerPkg,
                                null,
                                null,
                                null,
                                singletonList(DEFAULT_ARABIC_LOCALE),
                                null,
                                null,
                                null
                            )
                        );
                    } else if (error == ERR_CANNOT_CHECK_SUPPORT || error < 0) {
                        // Some OEM providers require EXTRA_LANGUAGE or do not implement checkRecognitionSupport.
                        probeArabicVariantsSequentially(
                            ctx,
                            apiLevel,
                            androidVersion,
                            providerPkg,
                            null,
                            null,
                            null,
                            0,
                            call
                        );
                    } else if (error == ERR_LANGUAGE_NOT_SUPPORTED) {
                        // Generic intent without EXTRA_LANGUAGE may trigger ERR_LANGUAGE_NOT_SUPPORTED on some OEMs.
                        probeArabicVariantsSequentially(
                            ctx,
                            apiLevel,
                            androidVersion,
                            providerPkg,
                            null,
                            null,
                            null,
                            0,
                            call
                        );
                    } else {
                        call.resolve(
                            buildCapabilityPayload(
                                "engine_unavailable",
                                false,
                                false,
                                false,
                                true,
                                apiLevel,
                                androidVersion,
                                null,
                                providerPkg,
                                null,
                                null,
                                null,
                                null,
                                null,
                                null,
                                null
                            )
                        );
                    }
                }
            }
        );
    }

    private void probeArabicVariantsSequentially(
        Context ctx,
        int apiLevel,
        String androidVersion,
        String providerPkg,
        List<String> priorInstalledAll,
        List<String> priorSupportedAll,
        List<String> priorPendingAll,
        int index,
        PluginCall call
    ) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            call.resolve(
                buildCapabilityPayload(
                    "ready",
                    true,
                    true,
                    false,
                    true,
                    apiLevel,
                    androidVersion,
                    DEFAULT_ARABIC_LOCALE,
                    providerPkg,
                    null,
                    null,
                    null,
                    null,
                    priorInstalledAll,
                    priorSupportedAll,
                    null
                )
            );
            return;
        }

        if (index >= ARABIC_PROBE_LOCALES.length) {
            call.resolve(
                buildCapabilityPayload(
                    "language_unsupported",
                    false,
                    true,
                    false,
                    true,
                    apiLevel,
                    androidVersion,
                    null,
                    providerPkg,
                    null,
                    null,
                    null,
                    null,
                    priorInstalledAll,
                    priorSupportedAll,
                    null
                )
            );
            return;
        }

        final String candidateLocale = ARABIC_PROBE_LOCALES[index];
        final SpeechRecognizer probe = createOnDeviceRecognizerSafe(ctx);
        if (probe == null) {
            call.resolve(
                buildCapabilityPayload(
                    "engine_unavailable",
                    false,
                    false,
                    false,
                    true,
                    apiLevel,
                    androidVersion,
                    null,
                    providerPkg,
                    null,
                    null,
                    null,
                    null,
                    priorInstalledAll,
                    priorSupportedAll,
                    null
                )
            );
            return;
        }

        final AtomicBoolean settled = new AtomicBoolean(false);
        final Runnable timeoutTask = () -> {
            if (settled.compareAndSet(false, true)) {
                destroyRecognizerQuietly(probe);
                call.resolve(
                    buildCapabilityPayload(
                        "ready",
                        true,
                        true,
                        false,
                        true,
                        apiLevel,
                        androidVersion,
                        DEFAULT_ARABIC_LOCALE,
                        providerPkg,
                        null,
                        null,
                        null,
                        null,
                        priorInstalledAll,
                        priorSupportedAll,
                        null
                    )
                );
            }
        };
        mainHandler.postDelayed(timeoutTask, 2500L);

        Api33Helper.checkSupport(
            probe,
            buildModelDownloadIntent(candidateLocale),
            ContextCompat.getMainExecutor(ctx),
            new SupportBridgeCallback() {
                @Override
                public void onResult(List<String> installedRaw, List<String> pendingRaw, List<String> supportedRaw) {
                    if (!settled.compareAndSet(false, true)) return;
                    mainHandler.removeCallbacks(timeoutTask);
                    destroyRecognizerQuietly(probe);

                    List<String> allInstalled = mergeLocales(priorInstalledAll, normalizeLocaleList(installedRaw));
                    List<String> allPending = mergeLocales(priorPendingAll, normalizeLocaleList(pendingRaw));
                    List<String> allSupported = mergeLocales(priorSupportedAll, normalizeLocaleList(supportedRaw));

                    List<String> installedArabic = filterArabicLocales(allInstalled);
                    List<String> pendingArabic = filterArabicLocales(allPending);
                    List<String> supportedArabic = filterArabicLocales(allSupported);
                    List<String> downloadableArabic = subtractLocalesIgnoreCase(supportedArabic, installedArabic, pendingArabic);

                    if (!installedArabic.isEmpty()) {
                        call.resolve(
                            buildCapabilityPayload(
                                "ready",
                                true,
                                true,
                                false,
                                true,
                                apiLevel,
                                androidVersion,
                                pickPreferredArabicLocale(installedArabic),
                                providerPkg,
                                installedArabic,
                                supportedArabic,
                                pendingArabic,
                                downloadableArabic,
                                allInstalled,
                                allSupported,
                                subtractLocalesIgnoreCase(allSupported, allInstalled, allPending)
                            )
                        );
                    } else if (!pendingArabic.isEmpty()) {
                        call.resolve(
                            buildCapabilityPayload(
                                "model_download_pending",
                                false,
                                true,
                                false,
                                true,
                                apiLevel,
                                androidVersion,
                                pickPreferredArabicLocale(pendingArabic),
                                providerPkg,
                                installedArabic,
                                supportedArabic,
                                pendingArabic,
                                downloadableArabic,
                                allInstalled,
                                allSupported,
                                subtractLocalesIgnoreCase(allSupported, allInstalled, allPending)
                            )
                        );
                    } else if (!downloadableArabic.isEmpty() || !supportedArabic.isEmpty()) {
                        List<String> pool = !downloadableArabic.isEmpty() ? downloadableArabic : supportedArabic;
                        call.resolve(
                            buildCapabilityPayload(
                                "model_download_required",
                                false,
                                true,
                                true,
                                true,
                                apiLevel,
                                androidVersion,
                                pickPreferredArabicLocale(pool),
                                providerPkg,
                                installedArabic,
                                supportedArabic,
                                pendingArabic,
                                downloadableArabic,
                                allInstalled,
                                allSupported,
                                subtractLocalesIgnoreCase(allSupported, allInstalled, allPending)
                            )
                        );
                    } else {
                        // Try next Arabic variant
                        probeArabicVariantsSequentially(
                            ctx,
                            apiLevel,
                            androidVersion,
                            providerPkg,
                            allInstalled,
                            allSupported,
                            allPending,
                            index + 1,
                            call
                        );
                    }
                }

                @Override
                public void onError(int error) {
                    if (!settled.compareAndSet(false, true)) return;
                    mainHandler.removeCallbacks(timeoutTask);
                    destroyRecognizerQuietly(probe);

                    if (error == ERR_LANGUAGE_UNAVAILABLE) {
                        call.resolve(
                            buildCapabilityPayload(
                                "model_download_required",
                                false,
                                true,
                                true,
                                true,
                                apiLevel,
                                androidVersion,
                                candidateLocale,
                                providerPkg,
                                null,
                                singletonList(candidateLocale),
                                null,
                                singletonList(candidateLocale),
                                priorInstalledAll,
                                priorSupportedAll,
                                singletonList(candidateLocale)
                            )
                        );
                    } else if (error == ERR_CANNOT_CHECK_SUPPORT || error < 0) {
                        // Provider does not implement checkRecognitionSupport; allow microphone and detect at runtime.
                        call.resolve(
                            buildCapabilityPayload(
                                "ready",
                                true,
                                true,
                                false,
                                true,
                                apiLevel,
                                androidVersion,
                                DEFAULT_ARABIC_LOCALE,
                                providerPkg,
                                null,
                                null,
                                null,
                                null,
                                priorInstalledAll,
                                priorSupportedAll,
                                null
                            )
                        );
                    } else {
                        // Try next Arabic variant before concluding unsupported
                        probeArabicVariantsSequentially(
                            ctx,
                            apiLevel,
                            androidVersion,
                            providerPkg,
                            priorInstalledAll,
                            priorSupportedAll,
                            priorPendingAll,
                            index + 1,
                            call
                        );
                    }
                }
            }
        );
    }

    private Intent buildGenericOfflineSupportIntent() {
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
        return intent;
    }

    private Intent buildModelDownloadIntent(String locale) {
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, locale);
        intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
        return intent;
    }

    private Intent buildArabicRecognitionIntent(String locale) {
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, locale);
        intent.putExtra(RecognizerIntent.EXTRA_ONLY_RETURN_LANGUAGE_PREFERENCE, true);
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, MAX_ALTERNATIVES);
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false);
        intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1200L);
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1000L);
        return intent;
    }

    private String resolveRecognitionProviderPackage(Context ctx) {
        try {
            PackageManager pm = ctx.getPackageManager();
            List<ResolveInfo> services = pm.queryIntentServices(
                new Intent(RecognitionService.SERVICE_INTERFACE),
                PackageManager.GET_META_DATA
            );
            if (services == null || services.isEmpty()) return null;
            for (ResolveInfo info : services) {
                if (info.serviceInfo != null && "com.google.android.tts".equals(info.serviceInfo.packageName)) {
                    return info.serviceInfo.packageName;
                }
            }
            ResolveInfo first = services.get(0);
            return first.serviceInfo != null ? first.serviceInfo.packageName : null;
        } catch (Throwable ignored) {
            return null;
        }
    }

    private Intent resolveRecognitionProviderSettingsIntent(Context ctx, PackageManager pm) {
        try {
            List<ResolveInfo> services = pm.queryIntentServices(
                new Intent(RecognitionService.SERVICE_INTERFACE),
                PackageManager.GET_META_DATA
            );
            if (services == null || services.isEmpty()) return null;

            // Prioritize Google Speech Services (com.google.android.tts) if installed, then any other provider.
            List<ResolveInfo> ordered = new ArrayList<>();
            for (ResolveInfo info : services) {
                if (info.serviceInfo != null && "com.google.android.tts".equals(info.serviceInfo.packageName)) {
                    ordered.add(0, info);
                } else {
                    ordered.add(info);
                }
            }

            for (ResolveInfo info : ordered) {
                ServiceInfo serviceInfo = info.serviceInfo;
                if (serviceInfo == null) continue;
                String settingsActivity = parseRecognitionServiceSettingsActivity(pm, serviceInfo);
                if (settingsActivity != null && !settingsActivity.trim().isEmpty()) {
                    String className = settingsActivity.startsWith(".")
                        ? serviceInfo.packageName + settingsActivity
                        : settingsActivity;
                    Intent intent = new Intent();
                    intent.setComponent(new ComponentName(serviceInfo.packageName, className));
                    if (intent.resolveActivity(pm) != null) {
                        return intent;
                    }
                }
            }
        } catch (Throwable ignored) {
            // Fall through to standard Android Voice Input settings
        }
        return null;
    }

    private String parseRecognitionServiceSettingsActivity(PackageManager pm, ServiceInfo serviceInfo) {
        XmlResourceParser parser = null;
        try {
            parser = serviceInfo.loadXmlMetaData(pm, RecognitionService.SERVICE_META_DATA);
            if (parser == null) return null;
            int eventType = parser.getEventType();
            while (eventType != XmlPullParser.END_DOCUMENT) {
                if (eventType == XmlPullParser.START_TAG && "recognition-service".equals(parser.getName())) {
                    String attr = parser.getAttributeValue("http://schemas.android.com/apk/res/android", "settingsActivity");
                    if (attr != null && !attr.trim().isEmpty()) {
                        return attr.trim();
                    }
                }
                eventType = parser.next();
            }
        } catch (Throwable ignored) {
            return null;
        } finally {
            if (parser != null) {
                try {
                    parser.close();
                } catch (Throwable ignored) {
                }
            }
        }
        return null;
    }

    private void scheduleHardTimeout(int boundSessionId) {
        clearHardTimeout();
        activeHardTimeoutRunnable = () -> {
            if (boundSessionId != activeSessionId || activeRecognizer == null) return;
            destroyActiveRecognizerKeepingSession();
            JSObject errEvent = new JSObject();
            errEvent.put("sessionId", boundSessionId);
            errEvent.put("code", "timeout");
            errEvent.put("androidErrorCode", SpeechRecognizer.ERROR_SPEECH_TIMEOUT);
            notifyListeners("speechError", errEvent);
        };
        mainHandler.postDelayed(activeHardTimeoutRunnable, SESSION_HARD_TIMEOUT_MS);
    }

    private void clearHardTimeout() {
        if (activeHardTimeoutRunnable != null) {
            mainHandler.removeCallbacks(activeHardTimeoutRunnable);
            activeHardTimeoutRunnable = null;
        }
    }

    private void invalidateAndDestroyActiveRecognizer() {
        activeSessionId += 1;
        clearHardTimeout();
        destroyActiveRecognizerKeepingSession();
    }

    private void destroyActiveRecognizerKeepingSession() {
        if (activeRecognizer != null) {
            SpeechRecognizer toDestroy = activeRecognizer;
            activeRecognizer = null;
            destroyRecognizerQuietly(toDestroy);
        }
    }

    private void destroyActiveDownloadRecognizer() {
        if (activeDownloadRecognizer != null) {
            SpeechRecognizer toDestroy = activeDownloadRecognizer;
            activeDownloadRecognizer = null;
            destroyRecognizerQuietly(toDestroy);
        }
    }

    private void destroyDownloadRecognizerIfSame(SpeechRecognizer target) {
        if (activeDownloadRecognizer == target) {
            activeDownloadRecognizer = null;
        }
        destroyRecognizerQuietly(target);
    }

    private void destroyRecognizerQuietly(SpeechRecognizer recognizer) {
        if (recognizer == null) return;
        try {
            recognizer.cancel();
        } catch (Throwable ignored) {
        }
        try {
            recognizer.destroy();
        } catch (Throwable ignored) {
        }
    }

    private boolean isOnDeviceAvailableSafe(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return false;
        try {
            return Api31Helper.isOnDeviceAvailable(ctx);
        } catch (Throwable ignored) {
            return false;
        }
    }

    private SpeechRecognizer createOnDeviceRecognizerSafe(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return null;
        try {
            return Api31Helper.createOnDeviceRecognizer(ctx);
        } catch (Throwable ignored) {
            return null;
        }
    }

    private boolean hasMicrophonePermission(Context ctx) {
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    private void emitStateEvent(int sessionId, String state) {
        JSObject data = new JSObject();
        data.put("sessionId", sessionId);
        data.put("state", state);
        notifyListeners("speechState", data);
    }

    private void emitDownloadStateEvent(String status, int percent, String locale, int androidErrorCode, String detail) {
        JSObject data = new JSObject();
        data.put("status", status);
        if (percent >= 0) {
            data.put("percent", percent);
        }
        if (locale != null) {
            data.put("locale", locale);
        }
        if (androidErrorCode >= 0) {
            data.put("androidErrorCode", androidErrorCode);
        }
        if (detail != null) {
            data.put("detail", detail);
        }
        notifyListeners("speechModelDownloadState", data);
    }

    private void resolveDownloadResult(
        PluginCall call,
        boolean triggered,
        String status,
        String locale,
        int androidErrorCode,
        String detail
    ) {
        JSObject res = new JSObject();
        res.put("triggered", triggered);
        res.put("status", status);
        if (locale != null) {
            res.put("locale", locale);
        }
        if (androidErrorCode >= 0) {
            res.put("androidErrorCode", androidErrorCode);
        }
        if (detail != null) {
            res.put("detail", detail);
        }
        Log.i(
            LOG_TAG,
            "downloadArabicModel: triggered=" + triggered + " status=" + status + " locale=" + locale + " err=" + androidErrorCode + " detail=" + detail
        );
        call.resolve(res);
    }

    private void resolveStartError(PluginCall call, String code) {
        JSObject res = new JSObject();
        res.put("started", false);
        res.put("code", code);
        call.resolve(res);
    }

    private String sanitizeArabicLocale(String raw) {
        if (raw == null) return DEFAULT_ARABIC_LOCALE;
        String trimmed = raw.trim();
        if (trimmed.isEmpty()) return DEFAULT_ARABIC_LOCALE;
        String lower = trimmed.toLowerCase(Locale.ROOT);
        if (lower.equals("ar") || lower.startsWith("ar-") || lower.startsWith("ar_")) {
            return trimmed.replace('_', '-');
        }
        return DEFAULT_ARABIC_LOCALE;
    }

    private List<String> normalizeLocaleList(List<String> locales) {
        Set<String> unique = new LinkedHashSet<>();
        if (locales != null) {
            for (String tag : locales) {
                if (tag == null) continue;
                String normalized = tag.trim().replace('_', '-');
                if (!normalized.isEmpty()) {
                    unique.add(normalized);
                }
            }
        }
        return new ArrayList<>(unique);
    }

    private List<String> mergeLocales(List<String> a, List<String> b) {
        Set<String> unique = new LinkedHashSet<>();
        if (a != null) unique.addAll(a);
        if (b != null) unique.addAll(b);
        return new ArrayList<>(unique);
    }

    private List<String> filterArabicLocales(List<String> locales) {
        List<String> out = new ArrayList<>();
        if (locales == null) return out;
        for (String tag : locales) {
            if (tag == null) continue;
            String normalized = tag.trim().replace('_', '-');
            String lower = normalized.toLowerCase(Locale.ROOT);
            if (lower.equals("ar") || lower.startsWith("ar-")) {
                out.add(normalized);
            }
        }
        return out;
    }

    private List<String> subtractLocalesIgnoreCase(
        List<String> source,
        List<String> excludeA,
        List<String> excludeB
    ) {
        List<String> out = new ArrayList<>();
        if (source == null) return out;
        Set<String> excludedLower = new LinkedHashSet<>();
        if (excludeA != null) {
            for (String item : excludeA) {
                if (item != null) excludedLower.add(item.toLowerCase(Locale.ROOT));
            }
        }
        if (excludeB != null) {
            for (String item : excludeB) {
                if (item != null) excludedLower.add(item.toLowerCase(Locale.ROOT));
            }
        }
        for (String item : source) {
            if (item != null && !excludedLower.contains(item.toLowerCase(Locale.ROOT))) {
                out.add(item);
            }
        }
        return out;
    }

    private List<String> singletonList(String item) {
        List<String> list = new ArrayList<>(1);
        if (item != null) list.add(item);
        return list;
    }

    private String pickPreferredArabicLocale(List<String> arabicLocales) {
        if (arabicLocales == null || arabicLocales.isEmpty()) return DEFAULT_ARABIC_LOCALE;
        String[] priority = new String[] {
            "ar-SA",
            "ar-EG",
            "ar-AE",
            "ar-MA",
            "ar-DZ",
            "ar-TN",
            "ar-001",
            "ar-x-gulf",
            "ar-x-levant",
            "ar-x-maghrebi",
            "ar"
        };
        for (String pref : priority) {
            for (String candidate : arabicLocales) {
                if (candidate.equalsIgnoreCase(pref)) {
                    return candidate;
                }
            }
        }
        return arabicLocales.get(0);
    }

    private String mapAndroidErrorCode(int error) {
        switch (error) {
            case SpeechRecognizer.ERROR_NO_MATCH:
                return "no_match";
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                return "no_speech";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                return "permission_denied";
            case SpeechRecognizer.ERROR_AUDIO:
                return "audio_error";
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:
                return "recognizer_busy";
            case ERR_LANGUAGE_NOT_SUPPORTED:
                return "language_not_supported";
            case ERR_LANGUAGE_UNAVAILABLE:
                return "language_unavailable";
            case SpeechRecognizer.ERROR_CLIENT:
                return "client_error";
            default:
                return "engine_error";
        }
    }

    private JSObject buildCapabilityPayload(
        String status,
        boolean supported,
        boolean onDeviceEngineAvailable,
        boolean canDownloadModel,
        boolean canOpenSettings,
        int apiLevel,
        String androidVersion,
        String locale,
        String recognitionProvider,
        List<String> installedArabic,
        List<String> supportedArabic,
        List<String> pendingArabic,
        List<String> downloadableArabic,
        List<String> installedLocalAll,
        List<String> supportedLocalAll,
        List<String> downloadableLocalAll
    ) {
        JSObject obj = new JSObject();
        obj.put("status", status);
        obj.put("supported", supported);
        obj.put("onDeviceEngineAvailable", onDeviceEngineAvailable);
        obj.put("canDownloadModel", canDownloadModel);
        obj.put("canOpenSettings", canOpenSettings);
        obj.put("apiLevel", apiLevel);
        obj.put("androidVersion", androidVersion);
        obj.put("locale", locale);
        obj.put("recognitionProvider", recognitionProvider);
        obj.put("installedArabicLocales", toJsArray(installedArabic));
        obj.put("supportedArabicLocales", toJsArray(supportedArabic));
        obj.put("pendingArabicLocales", toJsArray(pendingArabic));
        obj.put("downloadableArabicLocales", toJsArray(downloadableArabic));
        obj.put("installedLocalLanguages", toJsArray(installedLocalAll));
        obj.put("supportedLocalLanguages", toJsArray(supportedLocalAll));
        obj.put("downloadableLocalLanguages", toJsArray(downloadableLocalAll));
        return obj;
    }

    private JSArray toJsArray(List<String> items) {
        JSArray arr = new JSArray();
        if (items != null) {
            for (String item : items) {
                arr.put(item);
            }
        }
        return arr;
    }

    private static final class NamedIntent {
        final String name;
        final Intent intent;

        NamedIntent(String name, Intent intent) {
            this.name = name;
            this.intent = intent;
        }
    }

    private interface SupportBridgeCallback {
        void onResult(List<String> installed, List<String> pending, List<String> supported);
        void onError(int error);
    }

    private interface DownloadBridgeCallback {
        void onProgress(int completedPercent);
        void onSuccess();
        void onScheduled();
        void onError(int error, String detail);
    }

    @RequiresApi(Build.VERSION_CODES.S)
    private static final class Api31Helper {
        static boolean isOnDeviceAvailable(Context ctx) {
            return SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx);
        }

        static SpeechRecognizer createOnDeviceRecognizer(Context ctx) {
            return SpeechRecognizer.createOnDeviceSpeechRecognizer(ctx);
        }
    }

    @RequiresApi(Build.VERSION_CODES.TIRAMISU)
    private static final class Api33Helper {
        static void checkSupport(
            SpeechRecognizer recognizer,
            Intent intent,
            Executor executor,
            SupportBridgeCallback callback
        ) {
            try {
                recognizer.checkRecognitionSupport(
                    intent,
                    executor,
                    new RecognitionSupportCallback() {
                        @Override
                        public void onSupportResult(@NonNull RecognitionSupport recognitionSupport) {
                            callback.onResult(
                                recognitionSupport.getInstalledOnDeviceLanguages(),
                                recognitionSupport.getPendingOnDeviceLanguages(),
                                recognitionSupport.getSupportedOnDeviceLanguages()
                            );
                        }

                        @Override
                        public void onError(int error) {
                            callback.onError(error);
                        }
                    }
                );
            } catch (Throwable ignored) {
                callback.onError(-1);
            }
        }

        static void triggerDownload(SpeechRecognizer recognizer, Intent intent) {
            recognizer.triggerModelDownload(intent);
        }
    }

    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private static final class Api34Helper {
        static void triggerDownloadWithListener(
            SpeechRecognizer recognizer,
            Intent intent,
            Executor executor,
            DownloadBridgeCallback callback
        ) {
            try {
                recognizer.triggerModelDownload(
                    intent,
                    executor,
                    new ModelDownloadListener() {
                        @Override
                        public void onProgress(int completedPercent) {
                            callback.onProgress(completedPercent);
                        }

                        @Override
                        public void onSuccess() {
                            callback.onSuccess();
                        }

                        @Override
                        public void onScheduled() {
                            callback.onScheduled();
                        }

                        @Override
                        public void onError(int error) {
                            callback.onError(error, null);
                        }
                    }
                );
            } catch (Throwable err) {
                callback.onError(-1, err.getClass().getSimpleName());
            }
        }
    }
}
