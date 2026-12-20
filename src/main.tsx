import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import { AppErrorBoundary } from './components/ui/AppErrorBoundary';
import { curriculumManager } from './curriculum/curriculumRegistry';
import {
  NATIVE_CHECKPOINT_RESTORE_TIMEOUT_MS,
  restoreNativeSchoolLevel,
  usesNativeSchoolLevelCheckpoint,
} from './context/schoolLevelCheckpoint';
import { runGuardedStartup } from './utils/startupBoot';
import './index.css';
import './components/ui/pedagogical-supervisor.css';

const isNativeCapacitor =
  typeof window !== 'undefined' &&
  Boolean(
    (window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}})
      .Capacitor?.isNativePlatform?.()
  );

if (import.meta.env.PROD && !isNativeCapacitor) {
  registerSW({
    immediate: true,
    onRegisterError() {
      // Ignore silent registration restrictions in embedded previews
    },
  });
} else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => {
      for (const reg of registrations) {
        if (reg.active?.scriptURL.includes('dev-sw.js')) {
          void reg.unregister();
        }
      }
    })
    .catch(() => {});
}

let appRootMounted = false;

function mountApp() {
  if (appRootMounted) return;
  const container = document.getElementById('root');
  if (!container) {
    console.error('[AlifBoot] Missing #root container; cannot mount application');
    return;
  }
  appRootMounted = true;
  createRoot(container).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
}

void runGuardedStartup({
  usesCheckpoint: usesNativeSchoolLevelCheckpoint,
  restoreCheckpoint: ({ shouldApply }) =>
    restoreNativeSchoolLevel(curriculumManager, {
      timeoutMs: NATIVE_CHECKPOINT_RESTORE_TIMEOUT_MS,
      shouldApply,
    }),
  mount: mountApp,
  onCheckpointWarning: (message, error) => {
    console.warn(message, error);
  },
});
