import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppProvider } from './contexts/AppContext';
import { logStartupDiagnostic } from './utils/diagnostics';
import './index.css';

async function syncServiceWorkerSafely() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    const isDev = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
    const hostname = window.location.hostname || '';
    const isDevPreviewHost = hostname.startsWith('ais-dev-');

    let inIframe = false;
    try {
      inIframe = window.self !== window.top;
    } catch {
      inIframe = true;
    }

    const disableSwHere = isDev || isDevPreviewHost || inIframe;

    // Clean up any stale/faulty dev service workers, iframe SWs, or legacy unversioned precaches
    for (const reg of registrations) {
      const scriptUrl =
        reg.active?.scriptURL || reg.waiting?.scriptURL || reg.installing?.scriptURL || '';
      if (disableSwHere || scriptUrl.includes('dev-sw.js')) {
        await reg.unregister();
        logStartupDiagnostic('service_worker', 'Unregistered legacy/dev/preview service worker', {
          scriptUrl,
          isDev,
          isDevPreviewHost,
          inIframe,
        });
      }
    }

    if ('caches' in window) {
      const cacheKeys = await caches.keys();
      for (const key of cacheKeys) {
        if (disableSwHere || (key.includes('workbox-precache') && !key.includes('saudas-v7'))) {
          await caches.delete(key);
          logStartupDiagnostic('service_worker', 'Purged stale service worker cache', { key });
        }
      }
    }

    if (!disableSwHere) {
      registerSW({
        immediate: true,
        onRegisteredSW(swUrl, reg) {
          logStartupDiagnostic('service_worker', 'Registered service worker', {
            swUrl,
            hasRegistration: Boolean(reg),
          });
          void reg?.update();
        },
        onRegisterError(error) {
          logStartupDiagnostic('service_worker', 'Service worker registration warning', {
            error: error instanceof Error ? error.message : String(error),
          });
        },
      });
    } else {
      logStartupDiagnostic('preview_env', 'Service worker registration skipped in dev/iframe preview', {
        isDev,
        isDevPreviewHost,
        inIframe,
      });
    }
  } catch (error) {
    logStartupDiagnostic('service_worker', 'Service worker cleanup/registration skipped', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

void syncServiceWorkerSafely();

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <AppProvider>
          <App />
        </AppProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>
);
