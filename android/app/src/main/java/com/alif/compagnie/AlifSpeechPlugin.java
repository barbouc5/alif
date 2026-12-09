package com.alif.compagnie;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.speech.ModelDownloadListener;
import android.speech.RecognitionListener;
import android.speech.RecognitionSupport;
import android.speech.RecognitionSupportCallback;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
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
import java.util.List;
import java.util.Locale;
import java.util.concurrent.Executor;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Strictly on-device Arabic speech recognition plugin for Alif (Android 12 / API 31+).
 *
 * Privacy & architecture guarantees:
 * - Uses exclusively SpeechRecognizer.createOnDeviceSpeechRecognizer(Context).
 * - NEVER uses cloud speech recognition as a fallback.
 * - Never records, saves, logs, or transmits raw child audio.
 * - API 31/33/34 calls are isolated in @RequiresApi nested helpers so class loading
 *   is 100% crash-free on Android 7-11 (API 24-30) and Amazon Fire OS 7 (API 28).
 */
@CapacitorPlugin(
    name = "AlifSpeech",
    permissions = {
        @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO })
    }
)
public class AlifSpeechPlugin extends Plugin {

    private static final String DEFAULT_ARABIC_LOCALE = "ar-SA";
    private static final int MAX_ALTERNATIVES = 5;
    private static final long RMS_EMIT_INTERVAL_MS = 50L;
    private static final long CAPABILITY_TIMEOUT_MS = 4000L;
    private static final long SESSION_HARD_TIMEOUT_MS = 7000L;

    // Explicit integer values matching Android SpeechRecognizer constants (API 31/33)
    private static final int ERR_LANGUAGE_NOT_SUPPORTED = 12;
    private static final int ERR_LANGUAGE_UNAVAILABLE = 13;
    private static final int ERR_CANNOT_CHECK_SUPPORT = 14;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private SpeechRecognizer activeRecognizer = null;
    private int activeSessionId = 0;
    private long lastRmsEmitAtMs = 0L;
    private Runnable activeHardTimeoutRunnable = null;

    @PluginMethod
    public void checkCapability(PluginCall call) {
        final Context ctx = getContext();
        final int apiLevel = Build.VERSION.SDK_INT;

        if (ctx == null) {
            call.resolve(buildCapabilityPayload("engine_unavailable", false, false, apiLevel, null, null, null, null));
            return;
        }

        if (apiLevel < Build.VERSION_CODES.S) {
            call.resolve(
                buildCapabilityPayload(
                    "unsupported_android_version",
                    false,
                    false,
                    apiLevel,
                    null,
                    null,
                    null,
                    null
                )
            );
            return;
        }

        mainHandler.post(() -> {
            if (!isOnDeviceAvailableSafe(ctx)) {
                call.resolve(
                    buildCapabilityPayload("engine_unavailable", false, false, apiLevel, null, null, null, null)
                );
                return;
            }

            // Android 12 (API 31-32): createOnDeviceSpeechRecognizer is supported,
            // while checkRecognitionSupport requires API 33+.
            if (apiLevel < Build.VERSION_CODES.TIRAMISU) {
                call.resolve(
                    buildCapabilityPayload(
                        "ready",
                        true,
                        false,
                        apiLevel,
                        DEFAULT_ARABIC_LOCALE,
                        null,
                        null,
                        null
                    )
                );
                return;
            }

            // Android 13+ (API 33+): verify Arabic on-device model presence cleanly.
            checkArabicSupportApi33(ctx, apiLevel, call);
        });
    }

    @PluginMethod
    public void downloadArabicModel(PluginCall call) {
        final Context ctx = getContext();
        final int apiLevel = Build.VERSION.SDK_INT;

        if (ctx == null || apiLevel < Build.VERSION_CODES.TIRAMISU) {
            JSObject res = new JSObject();
            res.put("triggered", false);
            res.put("status", "unsupported");
            call.resolve(res);
            return;
        }

        final String requestedLocale = sanitizeArabicLocale(call.getString("locale"));

        mainHandler.post(() -> {
            if (!isOnDeviceAvailableSafe(ctx)) {
                JSObject res = new JSObject();
                res.put("triggered", false);
                res.put("status", "engine_unavailable");
                call.resolve(res);
                return;
            }

            SpeechRecognizer recognizer = createOnDeviceRecognizerSafe(ctx);
            if (recognizer == null) {
                JSObject res = new JSObject();
                res.put("triggered", false);
                res.put("status", "error");
                call.resolve(res);
                return;
            }

            final Intent intent = buildArabicRecognitionIntent(requestedLocale);

            if (apiLevel >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                final AtomicBoolean settled = new AtomicBoolean(false);
                final Runnable timeoutTask = () -> {
                    if (settled.compareAndSet(false, true)) {
                        destroyRecognizerQuietly(recognizer);
                        JSObject res = new JSObject();
                        res.put("triggered", true);
                        res.put("status", "scheduled");
                        res.put("locale", requestedLocale);
                        call.resolve(res);
                    }
                };
                mainHandler.postDelayed(timeoutTask, 12_000L);

                Api34Helper.triggerDownloadWithListener(
                    recognizer,
                    intent,
                    ContextCompat.getMainExecutor(ctx),
                    new DownloadBridgeCallback() {
                        @Override
                        public void onProgress(int completedPercent) {
                            JSObject progressEvent = new JSObject();
                            progressEvent.put("percent", completedPercent);
                            progressEvent.put("locale", requestedLocale);
                            notifyListeners("speechModelDownloadProgress", progressEvent);
                        }

                        @Override
                        public void onSuccess() {
                            if (settled.compareAndSet(false, true)) {
                                mainHandler.removeCallbacks(timeoutTask);
                                destroyRecognizerQuietly(recognizer);
                                JSObject res = new JSObject();
                                res.put("triggered", true);
                                res.put("status", "completed");
                                res.put("locale", requestedLocale);
                                call.resolve(res);
                            }
                        }

                        @Override
                        public void onScheduled() {
                            if (settled.compareAndSet(false, true)) {
                                mainHandler.removeCallbacks(timeoutTask);
                                destroyRecognizerQuietly(recognizer);
                                JSObject res = new JSObject();
                                res.put("triggered", true);
                                res.put("status", "scheduled");
                                res.put("locale", requestedLocale);
                                call.resolve(res);
                            }
                        }

                        @Override
                        public void onError(int error, String detail) {
                            if (settled.compareAndSet(false, true)) {
                                mainHandler.removeCallbacks(timeoutTask);
                                destroyRecognizerQuietly(recognizer);
                                JSObject res = new JSObject();
                                res.put("triggered", false);
                                res.put("status", "error");
                                if (error >= 0) {
                                    res.put("androidErrorCode", error);
                                }
                                if (detail != null) {
                                    res.put("detail", detail);
                                }
                                res.put("locale", requestedLocale);
                                call.resolve(res);
                            }
                        }
                    }
                );
            } else {
                // Android 13 (API 33): fire-and-forget system model download trigger
                try {
                    Api33Helper.triggerDownload(recognizer, intent);
                    JSObject res = new JSObject();
                    res.put("triggered", true);
                    res.put("status", "scheduled");
                    res.put("locale", requestedLocale);
                    call.resolve(res);
                } catch (Throwable err) {
                    JSObject res = new JSObject();
                    res.put("triggered", false);
                    res.put("status", "error");
                    res.put("detail", err.getClass().getSimpleName());
                    call.resolve(res);
                } finally {
                    mainHandler.postDelayed(() -> destroyRecognizerQuietly(recognizer), 1500L);
                }
            }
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
        mainHandler.post(this::invalidateAndDestroyActiveRecognizer);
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

    private void checkArabicSupportApi33(Context ctx, int apiLevel, PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            call.resolve(buildCapabilityPayload("ready", true, false, apiLevel, DEFAULT_ARABIC_LOCALE, null, null, null));
            return;
        }

        final SpeechRecognizer probe = createOnDeviceRecognizerSafe(ctx);
        if (probe == null) {
            call.resolve(buildCapabilityPayload("engine_unavailable", false, false, apiLevel, null, null, null, null));
            return;
        }

        final AtomicBoolean settled = new AtomicBoolean(false);
        final Runnable timeoutTask = () -> {
            if (settled.compareAndSet(false, true)) {
                destroyRecognizerQuietly(probe);
                call.resolve(
                    buildCapabilityPayload("ready", true, false, apiLevel, DEFAULT_ARABIC_LOCALE, null, null, null)
                );
            }
        };
        mainHandler.postDelayed(timeoutTask, CAPABILITY_TIMEOUT_MS);

        Api33Helper.checkSupport(
            probe,
            buildArabicRecognitionIntent(DEFAULT_ARABIC_LOCALE),
            ContextCompat.getMainExecutor(ctx),
            new SupportBridgeCallback() {
                @Override
                public void onResult(List<String> installedRaw, List<String> pendingRaw, List<String> supportedRaw) {
                    if (!settled.compareAndSet(false, true)) return;
                    mainHandler.removeCallbacks(timeoutTask);
                    destroyRecognizerQuietly(probe);

                    List<String> installed = filterArabicLocales(installedRaw);
                    List<String> pending = filterArabicLocales(pendingRaw);
                    List<String> supported = filterArabicLocales(supportedRaw);

                    if (!installed.isEmpty()) {
                        String chosen = pickPreferredArabicLocale(installed);
                        call.resolve(
                            buildCapabilityPayload("ready", true, false, apiLevel, chosen, installed, supported, pending)
                        );
                    } else if (!pending.isEmpty()) {
                        String chosen = pickPreferredArabicLocale(pending);
                        call.resolve(
                            buildCapabilityPayload(
                                "model_downloading",
                                false,
                                false,
                                apiLevel,
                                chosen,
                                installed,
                                supported,
                                pending
                            )
                        );
                    } else if (!supported.isEmpty()) {
                        String chosen = pickPreferredArabicLocale(supported);
                        call.resolve(
                            buildCapabilityPayload(
                                "model_download_required",
                                false,
                                true,
                                apiLevel,
                                chosen,
                                installed,
                                supported,
                                pending
                            )
                        );
                    } else {
                        call.resolve(
                            buildCapabilityPayload(
                                "language_unsupported",
                                false,
                                false,
                                apiLevel,
                                null,
                                installed,
                                supported,
                                pending
                            )
                        );
                    }
                }

                @Override
                public void onError(int error) {
                    if (!settled.compareAndSet(false, true)) return;
                    mainHandler.removeCallbacks(timeoutTask);
                    destroyRecognizerQuietly(probe);

                    if (error == ERR_LANGUAGE_NOT_SUPPORTED) {
                        call.resolve(
                            buildCapabilityPayload("language_unsupported", false, false, apiLevel, null, null, null, null)
                        );
                    } else if (error == ERR_LANGUAGE_UNAVAILABLE) {
                        call.resolve(
                            buildCapabilityPayload(
                                "model_download_required",
                                false,
                                true,
                                apiLevel,
                                DEFAULT_ARABIC_LOCALE,
                                null,
                                null,
                                null
                            )
                        );
                    } else if (error == ERR_CANNOT_CHECK_SUPPORT || error < 0) {
                        // Some OEM providers support on-device recognition without implementing checkRecognitionSupport.
                        call.resolve(
                            buildCapabilityPayload(
                                "ready",
                                true,
                                false,
                                apiLevel,
                                DEFAULT_ARABIC_LOCALE,
                                null,
                                null,
                                null
                            )
                        );
                    } else {
                        call.resolve(
                            buildCapabilityPayload("engine_unavailable", false, false, apiLevel, null, null, null, null)
                        );
                    }
                }
            }
        );
    }

    private Intent buildArabicRecognitionIntent(String locale) {
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, locale);
        intent.putExtra(RecognizerIntent.EXTRA_ONLY_RETURN_LANGUAGE_PREFERENCE, locale);
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, MAX_ALTERNATIVES);
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false);
        intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1200L);
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1000L);
        return intent;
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

    private String pickPreferredArabicLocale(List<String> arabicLocales) {
        if (arabicLocales == null || arabicLocales.isEmpty()) return DEFAULT_ARABIC_LOCALE;
        String[] priority = new String[] { "ar-SA", "ar-EG", "ar-AE", "ar-MA", "ar-001", "ar" };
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
        boolean canDownloadModel,
        int apiLevel,
        String locale,
        List<String> installed,
        List<String> supportedList,
        List<String> pending
    ) {
        JSObject obj = new JSObject();
        obj.put("status", status);
        obj.put("supported", supported);
        obj.put("canDownloadModel", canDownloadModel);
        obj.put("apiLevel", apiLevel);
        obj.put("locale", locale);
        obj.put("installedArabicLocales", toJsArray(installed));
        obj.put("supportedArabicLocales", toJsArray(supportedList));
        obj.put("pendingArabicLocales", toJsArray(pending));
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
