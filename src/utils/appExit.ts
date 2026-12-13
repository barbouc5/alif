import { stopSpeech } from './soundEngine';
import { closeAllFirebaseLiveSessions, isFirebaseAiConfigured } from './firebaseAiService';
import { abortAllDynamicGenerations } from './dynamicCacheService';
import { pauseAndAbortEnrichment } from './dynamicEnrichmentService';
import { getAudioMode } from './audioModeConfig';

interface CapacitorAppPlugin {
  exitApp?: () => Promise<void> | void;
  minimizeApp?: () => Promise<void> | void;
}

interface CapacitorAlifExitPlugin {
  exitApp?: () => Promise<void> | void;
}

interface CapacitorBridge {
  isNativePlatform?: () => boolean;
  isPluginAvailable?: (pluginName: string) => boolean;
  Plugins?: {
    AlifExit?: CapacitorAlifExitPlugin;
    App?: CapacitorAppPlugin;
  };
}

interface AndroidWebViewBridge {
  closeApp?: () => void;
  exitApp?: () => void;
  finish?: () => void;
}

interface ExtendedWindow extends Window {
  Capacitor?: CapacitorBridge;
  AlifNative?: AndroidWebViewBridge;
  Android?: AndroidWebViewBridge;
  AndroidInterface?: AndroidWebViewBridge;
}

interface ExtendedNavigator extends Navigator {
  app?: {
    exitApp?: () => void;
  };
}

export type ExitAttemptResult = 'native-exited' | 'fallback-screen';

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isCapacitorPluginAvailable(cap: CapacitorBridge | undefined, name: string): boolean {
  if (!cap?.Plugins) return false;
  if (typeof cap.isPluginAvailable === 'function') {
    try {
      return cap.isPluginAvailable(name);
    } catch {
      return false;
    }
  }
  return Boolean((cap.Plugins as Record<string, unknown>)[name]);
}

/**
 * Arrête proprement l'audio et les sessions actives, puis demande la fermeture
 * réelle de l'application (plugin natif AlifExit sur Android/Fire OS, Capacitor App,
 * WebView bridge, ou PWA autonome). Si l'application reste visible, retourne
 * 'fallback-screen' afin de ne jamais fermer la modale silencieusement.
 */
export async function requestAppExit(): Promise<ExitAttemptResult> {
  // 1. Couper immédiatement l'audio et la synthèse vocale
  try {
    stopSpeech();
  } catch {
    // Ignorer si déjà arrêté
  }

  // 2. Arrêter immédiatement tout enrichissement en arrière-plan et fermer les sessions Live
  try {
    pauseAndAbortEnrichment('app-exit');
    abortAllDynamicGenerations();
    closeAllFirebaseLiveSessions();
    if (getAudioMode() === 'gemini-live' && !isFirebaseAiConfigured() &&
        typeof navigator !== 'undefined' && navigator.onLine) {
      if (typeof navigator.sendBeacon === 'function') {
        navigator.sendBeacon('/api/alif-live/close', '');
      } else {
        void fetch('/api/alif-live/close', {
          method: 'POST',
          keepalive: true,
        }).catch(() => {});
      }
    }
  } catch {
    // Ignorer hors ligne
  }

  const win = window as ExtendedWindow;
  const nav = navigator as ExtendedNavigator;
  const cap = win.Capacitor;

  // 3. Plugin natif dédié AlifExit (finishAffinity + finishAndRemoveTask + killProcess sur Android / Fire OS)
  try {
    if (isCapacitorPluginAvailable(cap, 'AlifExit') && typeof cap?.Plugins?.AlifExit?.exitApp === 'function') {
      await cap.Plugins.AlifExit.exitApp();
      await waitMs(450);
      if (document.visibilityState === 'hidden') {
        return 'native-exited';
      }
    }
  } catch {
    // Continuer vers les autres méthodes natives
  }

  // 4. Plugin Capacitor officiel @capacitor/app (uniquement s'il est réellement installé dans l'APK)
  try {
    if (isCapacitorPluginAvailable(cap, 'App')) {
      const capApp = cap?.Plugins?.App;
      if (capApp && typeof capApp.exitApp === 'function') {
        await capApp.exitApp();
        await waitMs(350);
        if (document.visibilityState === 'hidden') {
          return 'native-exited';
        }
      }
      if (capApp && typeof capApp.minimizeApp === 'function') {
        await capApp.minimizeApp();
        await waitMs(350);
        if (document.visibilityState === 'hidden') {
          return 'native-exited';
        }
      }
    }
  } catch {
    // Continuer vers les autres bridges
  }

  // 5. Bridges WebView Android / Cordova personnalisés
  try {
    const androidBridge = win.AlifNative || win.Android || win.AndroidInterface;
    if (androidBridge) {
      if (typeof androidBridge.exitApp === 'function') {
        androidBridge.exitApp();
      } else if (typeof androidBridge.closeApp === 'function') {
        androidBridge.closeApp();
      } else if (typeof androidBridge.finish === 'function') {
        androidBridge.finish();
      }
      await waitMs(350);
      if (document.visibilityState === 'hidden') {
        return 'native-exited';
      }
    }

    if (nav.app && typeof nav.app.exitApp === 'function') {
      nav.app.exitApp();
      await waitMs(350);
      if (document.visibilityState === 'hidden') {
        return 'native-exited';
      }
    }
  } catch {
    // Passer au fallback web
  }

  // 6. Mode PWA / navigateur : tenter window.close()
  try {
    window.close();
  } catch {
    // Les navigateurs bloquent souvent window.close() hors fenêtre ouverte par script
  }

  await waitMs(300);
  if (document.visibilityState === 'hidden') {
    return 'native-exited';
  }

  // L'application est toujours visible (ex: navigateur ou APK compilé sans rebuild natif) :
  // afficher l'écran "À bientôt !" au lieu de simplement fermer la popup.
  return 'fallback-screen';
}
