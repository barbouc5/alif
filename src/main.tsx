import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import { curriculumManager } from './curriculum/curriculumRegistry';
import { restoreNativeSchoolLevel, usesNativeSchoolLevelCheckpoint } from './context/schoolLevelCheckpoint';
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

function mountApp() {
  createRoot(document.getElementById('root')!).render(<App />);
}

if (usesNativeSchoolLevelCheckpoint()) {
  void restoreNativeSchoolLevel(curriculumManager).catch(error => {
    console.warn('[AlifProgress] School preference recovery unavailable', error);
  }).finally(mountApp);
} else {
  mountApp();
}
