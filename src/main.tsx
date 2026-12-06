import { Capacitor } from '@capacitor/core';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Capacitor already serves bundled assets locally from https://localhost/.
// Registering the PWA Service Worker inside the native APK triggers unnecessary precache errors.
if (!Capacitor.isNativePlatform()) {
  registerSW({
    immediate: true,
  });
}

createRoot(document.getElementById('root')!).render(<App />);
