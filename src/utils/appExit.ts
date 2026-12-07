import { stopSpeech } from './soundEngine';

interface CapacitorAppPlugin {
  exitApp?: () => Promise<void> | void;
  minimizeApp?: () => Promise<void> | void;
}

interface CapacitorBridge {
  isNativePlatform?: () => boolean;
  Plugins?: {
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
  Android?: AndroidWebViewBridge;
  AndroidInterface?: AndroidWebViewBridge;
}

interface ExtendedNavigator extends Navigator {
  app?: {
    exitApp?: () => void;
  };
}

export type ExitAttemptResult = 'native-exited' | 'window-close-requested' | 'fallback-screen';

/**
 * Arrête proprement l'audio et les sessions actives, puis demande la fermeture
 * de l'application (Capacitor APK Android/Fire OS, WebView, ou PWA autonome).
 */
export async function requestAppExit(): Promise<ExitAttemptResult> {
  // 1. Couper immédiatement l'audio et la synthèse vocale
  try {
    stopSpeech();
  } catch {
    // Ignorer si déjà arrêté
  }

  // 2. Fermer proprement toute session Gemini Live serveur (sans bloquer la fermeture)
  try {
    if (typeof navigator !== 'undefined' && navigator.onLine) {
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

  // 3. Capacitor natif Android / Amazon Fire OS (@capacitor/app)
  try {
    const capApp = win.Capacitor?.Plugins?.App;
    if (capApp && typeof capApp.exitApp === 'function') {
      await capApp.exitApp();
      return 'native-exited';
    }
    if (capApp && typeof capApp.minimizeApp === 'function') {
      await capApp.minimizeApp();
      return 'native-exited';
    }
  } catch {
    // Passer aux méthodes de secours
  }

  // 4. Bridge Cordova / Android WebView personnalisé
  try {
    if (nav.app && typeof nav.app.exitApp === 'function') {
      nav.app.exitApp();
      return 'native-exited';
    }
    const androidBridge = win.Android || win.AndroidInterface;
    if (androidBridge) {
      if (typeof androidBridge.closeApp === 'function') {
        androidBridge.closeApp();
        return 'native-exited';
      }
      if (typeof androidBridge.exitApp === 'function') {
        androidBridge.exitApp();
        return 'native-exited';
      }
      if (typeof androidBridge.finish === 'function') {
        androidBridge.finish();
        return 'native-exited';
      }
    }
  } catch {
    // Passer au fallback web
  }

  // 5. Mode PWA / navigateur : tenter window.close() puis basculer sur l'écran "À bientôt" si bloqué
  try {
    window.close();
  } catch {
    // Les navigateurs peuvent bloquer window.close() dans un onglet standard
  }

  // Attendre brièvement : si la fenêtre ne s'est pas fermée, afficher l'écran de sortie propre
  await new Promise((resolve) => setTimeout(resolve, 250));
  return 'fallback-screen';
}
