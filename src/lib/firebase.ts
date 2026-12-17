import { FirebaseApp, initializeApp } from 'firebase/app';
import { Auth, getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  enableNetwork,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { logStartupDiagnostic } from '../utils/diagnostics';
import {
  BackendErrorCategory,
  classifyErrorCategory,
  computeRetryDelayMs,
  resolveR2WorkerBaseUrl,
  shouldRetryBackendRequest,
} from '../utils/logic';

export interface FirebaseInitStatus {
  initialized: boolean;
  error?: string;
  projectId: string;
  databaseId: string;
  mediaProvider: 'cloudflare_r2';
  mediaWorkerUrl: string;
  mediaWorkerConfigured: boolean;
}

export interface BackendHealthResult {
  ok: boolean;
  latencyMs: number;
  category: BackendErrorCategory;
  errorCode?: string;
  errorMessage?: string;
}

const hasValidConfig = Boolean(
  firebaseConfig?.projectId &&
    firebaseConfig?.apiKey &&
    firebaseConfig?.authDomain &&
    firebaseConfig?.appId
);

const configuredWorkerUrl = resolveR2WorkerBaseUrl(
  typeof import.meta !== 'undefined'
    ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_R2_WORKER_URL
    : ''
);

let app: FirebaseApp;
let dbInstance: Firestore;
let authInstance: Auth;
let initStatus: FirebaseInitStatus;

try {
  if (!hasValidConfig) {
    throw new Error('ফায়ারবেস কনফিগারেশন অসম্পূর্ণ।');
  }
  app = initializeApp(firebaseConfig);
  try {
    dbInstance = initializeFirestore(
      app,
      { experimentalAutoDetectLongPolling: true },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    dbInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
  authInstance = getAuth(app);
  try {
    authInstance.languageCode = 'bn';
  } catch {
    // Ignore read-only languageCode environments
  }
  initStatus = {
    initialized: true,
    projectId: firebaseConfig.projectId,
    databaseId: firebaseConfig.firestoreDatabaseId || '(default)',
    mediaProvider: 'cloudflare_r2',
    mediaWorkerUrl: configuredWorkerUrl,
    mediaWorkerConfigured: Boolean(configuredWorkerUrl),
  };
  logStartupDiagnostic('backend_init', 'Firebase Auth & Firestore initialized successfully', {
    projectId: initStatus.projectId,
    databaseId: initStatus.databaseId,
    mediaProvider: initStatus.mediaProvider,
    mediaWorkerConfigured: initStatus.mediaWorkerConfigured,
  });
} catch (error) {
  const message = error instanceof Error ? error.message : 'ফায়ারবেস ইনিশিয়ালাইজেশন ব্যর্থ হয়েছে।';
  initStatus = {
    initialized: false,
    error: message,
    projectId: firebaseConfig?.projectId || '',
    databaseId: firebaseConfig?.firestoreDatabaseId || '',
    mediaProvider: 'cloudflare_r2',
    mediaWorkerUrl: configuredWorkerUrl,
    mediaWorkerConfigured: Boolean(configuredWorkerUrl),
  };
  logStartupDiagnostic('startup_exception', 'Firebase initialization failed', { message });
  app = initializeApp({
    apiKey: firebaseConfig?.apiKey || 'unconfigured',
    authDomain: firebaseConfig?.authDomain || 'localhost',
    projectId: firebaseConfig?.projectId || 'saudas-unconfigured',
    appId: firebaseConfig?.appId || '1:0:web:0',
  });
  dbInstance = getFirestore(app);
  authInstance = getAuth(app);
}

export const db = dbInstance;
export const auth = authInstance;
export const firebaseInitStatus = initStatus;

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const BOOTSTRAP_SUPER_ADMIN_EMAIL = 'munnahossain883@gmail.com';

export function extractErrorCode(error: unknown): string {
  const code = (error as { code?: string })?.code;
  if (code && typeof code === 'string') return code;
  const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
  if (msg.includes('quota') || msg.includes('free daily read units')) return 'resource-exhausted';
  if (msg.includes('timeout')) return 'deadline-exceeded';
  if (msg.includes('permission')) return 'permission-denied';
  return 'unknown';
}

export function classifyBackendError(error: unknown): BackendErrorCategory {
  const navOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
  return classifyErrorCategory(error, {
    navigatorOnline: navOnline,
    isConfigured: initStatus.initialized,
  });
}

export async function withRetry<T>(
  operation: () => Promise<T>,
  options: {
    maxRetries?: number;
    baseDelayMs?: number;
    timeoutMs?: number;
    signal?: AbortSignal;
  } = {}
): Promise<T> {
  const { maxRetries = 2, baseDelayMs = 900, timeoutMs = 10000, signal } = options;

  let attempt = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    if (signal?.aborted) {
      throw new Error('Request aborted');
    }

    let timerId: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timerId = setTimeout(() => reject(new Error('Request timeout exceeded')), timeoutMs);
      });
      const result = await Promise.race([operation(), timeoutPromise]);
      if (timerId) clearTimeout(timerId);
      return result;
    } catch (error) {
      if (timerId) clearTimeout(timerId);
      if (signal?.aborted) throw error;
      const category = classifyBackendError(error);
      if (!shouldRetryBackendRequest(category, attempt, maxRetries)) {
        throw error;
      }
      const delay = computeRetryDelayMs(attempt, baseDelayMs);
      attempt += 1;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

export async function reconnectBackendNetwork(): Promise<void> {
  if (!initStatus.initialized) return;
  try {
    await enableNetwork(dbInstance);
  } catch {
    // Ignore transient network re-enable errors
  }
}

let inFlightHealthPromise: Promise<BackendHealthResult> | null = null;
let lastHealthResult: { result: BackendHealthResult; checkedAt: number } | null = null;

/**
 * Dedicated lightweight health-check using ONLY the public `/test/connection` endpoint
 * (never queries any protected database table) with a clean timeout guard and StrictMode deduplication.
 */
export async function checkBackendHealth(timeoutMs = 8000, force = false): Promise<BackendHealthResult> {
  if (!initStatus.initialized) {
    return {
      ok: false,
      latencyMs: 0,
      category: 'config',
      errorCode: 'unconfigured',
      errorMessage: initStatus.error || 'অ্যাপ্লিকেশন কনফিগারেশন অনুপস্থিত।',
    };
  }

  if (!force && lastHealthResult && Date.now() - lastHealthResult.checkedAt < 2500) {
    return lastHealthResult.result;
  }

  if (inFlightHealthPromise) {
    return inFlightHealthPromise;
  }

  inFlightHealthPromise = (async (): Promise<BackendHealthResult> => {
    const startedAt = Date.now();
    let timerId: ReturnType<typeof setTimeout> | undefined;

    const probeOnce = async () => {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timerId = setTimeout(() => {
          reject(new Error('backend_health_timeout'));
        }, timeoutMs);
      });
      await Promise.race([getDocFromServer(doc(db, 'test', 'connection')), timeoutPromise]);
      if (timerId) {
        clearTimeout(timerId);
        timerId = undefined;
      }
    };

    try {
      await probeOnce();
      const latencyMs = Date.now() - startedAt;
      const result: BackendHealthResult = { ok: true, latencyMs, category: 'none' };
      lastHealthResult = { result, checkedAt: Date.now() };
      logStartupDiagnostic('health_check', 'Backend health check passed', { latencyMs });
      return result;
    } catch (error) {
      if (timerId) {
        clearTimeout(timerId);
        timerId = undefined;
      }
      const rawMsg = (error instanceof Error ? error.message : String(error)).toLowerCase();
      const isBrowserOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

      // Re-enable Firestore network and retry once ONLY when Firestore client cached offline while browser is online
      if (isBrowserOnline && rawMsg.includes('client is offline') && !rawMsg.includes('quota')) {
        try {
          await reconnectBackendNetwork();
          await new Promise((r) => setTimeout(r, 350));
          await probeOnce();
          const latencyMs = Date.now() - startedAt;
          const result: BackendHealthResult = { ok: true, latencyMs, category: 'none' };
          lastHealthResult = { result, checkedAt: Date.now() };
          logStartupDiagnostic('health_check', 'Backend health check passed after Firestore network reconnect', {
            latencyMs,
          });
          return result;
        } catch (retryError) {
          if (timerId) {
            clearTimeout(timerId);
            timerId = undefined;
          }
          error = retryError;
        }
      }

      const latencyMs = Date.now() - startedAt;
      const category = classifyBackendError(error);
      const errorCode = extractErrorCode(error);
      const errorMessage = error instanceof Error ? error.message : String(error);
      logStartupDiagnostic('api_error', 'Backend health check returned non-OK', {
        latencyMs,
        category,
        errorCode,
        errorMessage,
      });
      return { ok: false, latencyMs, category, errorCode, errorMessage };
    } finally {
      inFlightHealthPromise = null;
    }
  })();

  return inFlightHealthPromise;
}

export async function testConnection(): Promise<boolean> {
  const result = await checkBackendHealth();
  return result.ok;
}
