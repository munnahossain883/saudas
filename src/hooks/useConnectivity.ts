import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  checkBackendHealth,
  classifyBackendError,
  extractErrorCode,
  firebaseInitStatus,
  reconnectBackendNetwork,
} from '../lib/firebase';
import { logStartupDiagnostic } from '../utils/diagnostics';
import {
  BackendErrorCategory,
  computeRetryDelayMs,
  ConnectionState,
  getBengaliErrorMessage,
  resolveConnectionState,
  shouldRetryBackendRequest,
} from '../utils/logic';

export interface EnvironmentSnapshot {
  mode: 'development' | 'production';
  origin: string;
  inIframe: boolean;
}

export interface FailedModuleRecord {
  moduleName: string;
  category: BackendErrorCategory;
  errorCode: string;
  messageBn: string;
  rawMessage: string;
  timestamp: string;
  latencyMs?: number;
}

export interface ConnectivitySnapshot {
  connectionState: ConnectionState;
  navigatorOnline: boolean;
  appShellReachable: boolean | null;
  backendInitOk: boolean;
  backendHealthStatus: 'checking' | 'ok' | 'error';
  backendErrorCategory: BackendErrorCategory;
  backendErrorMessage: string | null;
  lastCheckedAt: number | null;
  lastSuccessfulApiAt: string | null;
  lastSuccessfulApiDetail: string | null;
  lastFailedRequest: FailedModuleRecord | null;
  serviceWorkerStatus: string;
  lastConnectionError: string | null;
  latencyMs: number | null;
  environmentInfo: EnvironmentSnapshot;
  retryConnectivityCheck: () => Promise<void>;
  refreshServiceWorkerStatus: () => Promise<string>;
  reportModuleSuccess: (moduleName: string, latencyMs?: number) => void;
  reportModuleFailure: (moduleName: string, error: unknown, latencyMs?: number) => FailedModuleRecord;
}

function getEnvironmentSnapshot(): EnvironmentSnapshot {
  const isDev = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  let inIframe = false;
  try {
    inIframe = typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    inIframe = true;
  }
  return {
    mode: isDev ? 'development' : 'production',
    origin,
    inIframe,
  };
}

export async function inspectServiceWorkerStatus(): Promise<string> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return 'unsupported';
  }
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    if (regs.length === 0) {
      return 'none (no active registration)';
    }
    const details = regs.map((r) => {
      const url = r.active?.scriptURL || r.waiting?.scriptURL || r.installing?.scriptURL || 'unknown';
      const pathOnly = url.replace(/^https?:\/\/[^/]+/, '');
      const state = r.active ? 'active' : r.waiting ? 'waiting' : r.installing ? 'installing' : 'registered';
      return `${state}: ${pathOnly}`;
    });
    return details.join(' | ');
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return `restricted (${msg})`;
  }
}

export async function pingAppShell(timeoutMs = 5000): Promise<{ reachable: boolean; statusText: string }> {
  if (typeof fetch === 'undefined') {
    return { reachable: true, statusText: 'no-fetch-env' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`/icon.svg?health=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      redirect: 'manual',
      headers: { 'Cache-Control': 'no-cache, no-store' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.type === 'opaqueredirect') {
      return { reachable: true, statusText: '302 preview-proxy-redirect' };
    }
    return { reachable: res.ok || (res.status >= 200 && res.status < 400), statusText: `HTTP ${res.status}` };
  } catch (err) {
    clearTimeout(timer);
    const msg = err instanceof Error ? err.message : String(err);
    return { reachable: false, statusText: msg };
  }
}

let lastInitialProbeAt = 0;

export function useConnectivity(): ConnectivitySnapshot {
  const [connectionState, setConnectionState] = useState<ConnectionState>('INITIALIZING');
  const [navigatorOnline, setNavigatorOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? Boolean(navigator.onLine) : true
  );
  const [appShellReachable, setAppShellReachable] = useState<boolean | null>(null);
  const [backendHealthStatus, setBackendHealthStatus] = useState<'checking' | 'ok' | 'error'>('checking');
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [backendErrorCategory, setBackendErrorCategory] = useState<BackendErrorCategory>('none');
  const [backendErrorMessage, setBackendErrorMessage] = useState<string | null>(null);
  const [lastSuccessfulApiAt, setLastSuccessfulApiAt] = useState<string | null>(null);
  const [lastSuccessfulApiDetail, setLastSuccessfulApiDetail] = useState<string | null>(null);
  const [lastFailedRequest, setLastFailedRequest] = useState<FailedModuleRecord | null>(null);
  const [serviceWorkerStatus, setServiceWorkerStatus] = useState<string>('checking');
  const [lastConnectionError, setLastConnectionError] = useState<string | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);

  const environmentInfoRef = useRef<EnvironmentSnapshot>(getEnvironmentSnapshot());
  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const pendingReasonRef = useRef<string | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoRetryCountRef = useRef(0);

  const clearScheduledRetry = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const refreshServiceWorkerStatus = useCallback(async () => {
    const status = await inspectServiceWorkerStatus();
    if (mountedRef.current) {
      setServiceWorkerStatus(status);
    }
    return status;
  }, []);

  const reportModuleSuccess = useCallback((moduleName: string, measuredLatencyMs?: number) => {
    if (!mountedRef.current) return;
    const nowTime = new Date().toLocaleTimeString('bn-BD', { hour12: true });
    setLastSuccessfulApiAt(nowTime);
    setLastSuccessfulApiDetail(
      measuredLatencyMs !== undefined
        ? `${moduleName} (${measuredLatencyMs}ms)`
        : `${moduleName} সিঙ্ক সম্পন্ন`
    );
    setBackendHealthStatus('ok');
    setBackendErrorCategory('none');
    setBackendErrorMessage(null);
    setLastConnectionError(null);
    setConnectionState('ONLINE');
    if (measuredLatencyMs !== undefined) {
      setLatencyMs(measuredLatencyMs);
    }
  }, []);

  const reportModuleFailure = useCallback(
    (moduleName: string, error: unknown, measuredLatencyMs?: number): FailedModuleRecord => {
      const category = classifyBackendError(error);
      const errorCode = extractErrorCode(error);
      const rawMessage = error instanceof Error ? error.message : String(error || '');
      const messageBn = getBengaliErrorMessage(category);
      const record: FailedModuleRecord = {
        moduleName,
        category,
        errorCode,
        messageBn,
        rawMessage,
        timestamp: new Date().toLocaleTimeString('bn-BD', { hour12: true }),
        latencyMs: measuredLatencyMs,
      };
      if (mountedRef.current) {
        setLastFailedRequest(record);
        if (category === 'quota_exceeded') {
          setBackendHealthStatus('error');
          setBackendErrorCategory('quota_exceeded');
          setBackendErrorMessage(messageBn);
          setLastConnectionError(`[${moduleName}] ${errorCode}: ${rawMessage}`);
          setConnectionState('BACKEND_UNAVAILABLE');
        }
      }
      return record;
    },
    []
  );

  const runCheck = useCallback(
    async (reason: string) => {
      if (inFlightRef.current) {
        pendingReasonRef.current = reason;
        return;
      }
      inFlightRef.current = true;
      clearScheduledRetry();

      if (reason === 'window_online' || reason === 'manual_retry' || reason === 'auto_reconnect_retry') {
        await reconnectBackendNetwork();
      }

      const navOnline = typeof navigator !== 'undefined' ? Boolean(navigator.onLine) : true;
      if (mountedRef.current) {
        setNavigatorOnline(navOnline);
        setBackendHealthStatus('checking');
      }

      const isDuplicateStartup = reason === 'initial_startup' && Date.now() - lastInitialProbeAt < 1500;
      if (reason === 'initial_startup') {
        lastInitialProbeAt = Date.now();
      }
      if (!isDuplicateStartup) {
        logStartupDiagnostic('device_online_status', `Connectivity check (${reason})`, {
          navigatorOnline: navOnline,
          firebaseInitialized: firebaseInitStatus.initialized,
          inIframe: environmentInfoRef.current.inIframe,
        });
      }

      try {
        const [shellProbe, backendResult, swStatus] = await Promise.all([
          pingAppShell(5000),
          checkBackendHealth(8000, reason === 'manual_retry'),
          inspectServiceWorkerStatus(),
        ]);

        if (!mountedRef.current) return;

        const resolved = resolveConnectionState({
          hasCheckedOnce: true,
          navigatorOnline: navOnline,
          appShellReachable: shellProbe.reachable,
          backendHealthy: backendResult.ok,
          backendErrorCategory: backendResult.category,
        });

        setAppShellReachable(shellProbe.reachable);
        setConnectionState(resolved);
        setLastCheckedAt(Date.now());
        setBackendHealthStatus(backendResult.ok ? 'ok' : 'error');
        setBackendErrorCategory(backendResult.category);
        setServiceWorkerStatus(swStatus);
        setLatencyMs(backendResult.latencyMs);

        if (backendResult.ok) {
          setBackendErrorMessage(null);
          setLastConnectionError(null);
          setLastSuccessfulApiAt(new Date().toLocaleTimeString('bn-BD', { hour12: true }));
          setLastSuccessfulApiDetail(`Firestore test/connection OK (${backendResult.latencyMs}ms)`);
        } else {
          const msgBn = getBengaliErrorMessage(backendResult.category);
          const rawMsg = backendResult.errorMessage || msgBn;
          setBackendErrorMessage(msgBn);
          setLastConnectionError(`[${backendResult.category}] ${rawMsg} (shell: ${shellProbe.statusText})`);
          setLastFailedRequest({
            moduleName: 'ডাটাবেস হেলথ চেক (test/connection)',
            category: backendResult.category,
            errorCode: backendResult.errorCode || backendResult.category,
            messageBn: msgBn,
            rawMessage: rawMsg,
            timestamp: new Date().toLocaleTimeString('bn-BD', { hour12: true }),
            latencyMs: backendResult.latencyMs,
          });
        }

        if (!isDuplicateStartup) {
          logStartupDiagnostic('health_check', `Resolved connection state: ${resolved}`, {
            appShellReachable: shellProbe.reachable,
            shellStatus: shellProbe.statusText,
            backendOk: backendResult.ok,
            category: backendResult.category,
            latencyMs: backendResult.latencyMs,
            serviceWorkerStatus: swStatus,
          });
        }

        if (resolved === 'ONLINE') {
          autoRetryCountRef.current = 0;
        } else if (
          resolved === 'BACKEND_UNAVAILABLE' &&
          shellProbe.reachable &&
          shouldRetryBackendRequest(backendResult.category, autoRetryCountRef.current, 2)
        ) {
          const delay = computeRetryDelayMs(autoRetryCountRef.current, 1500);
          autoRetryCountRef.current += 1;
          retryTimerRef.current = setTimeout(() => {
            if (mountedRef.current) {
              void runCheck('auto_reconnect_retry');
            }
          }, delay);
        }
      } catch (error) {
        if (!mountedRef.current) return;
        const errMsg = error instanceof Error ? error.message : String(error);
        logStartupDiagnostic('startup_exception', 'Connectivity check threw unexpected error', {
          errMsg,
        });
        setConnectionState(navOnline ? 'BACKEND_UNAVAILABLE' : 'DEVICE_OFFLINE');
        setBackendHealthStatus('error');
        setBackendErrorCategory('unknown');
        setBackendErrorMessage(getBengaliErrorMessage('unknown'));
        setLastConnectionError(errMsg);
      } finally {
        inFlightRef.current = false;
        const queuedReason = pendingReasonRef.current;
        pendingReasonRef.current = null;
        if (queuedReason && mountedRef.current) {
          void runCheck(queuedReason);
        }
      }
    },
    [clearScheduledRetry]
  );

  useEffect(() => {
    mountedRef.current = true;
    void runCheck('initial_startup');

    const handleOnline = () => {
      autoRetryCountRef.current = 0;
      setNavigatorOnline(true);
      logStartupDiagnostic('device_online_status', 'Browser online event fired');
      void runCheck('window_online');
    };

    const handleOffline = () => {
      clearScheduledRetry();
      setNavigatorOnline(false);
      logStartupDiagnostic('device_online_status', 'Browser offline event fired; verifying shell reachability');
      void runCheck('window_offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      mountedRef.current = false;
      clearScheduledRetry();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [clearScheduledRetry, runCheck]);

  const retryConnectivityCheck = useCallback(async () => {
    autoRetryCountRef.current = 0;
    await runCheck('manual_retry');
  }, [runCheck]);

  return useMemo(
    () => ({
      connectionState,
      navigatorOnline,
      appShellReachable,
      backendInitOk: firebaseInitStatus.initialized,
      backendHealthStatus,
      backendErrorCategory,
      backendErrorMessage,
      lastCheckedAt,
      lastSuccessfulApiAt,
      lastSuccessfulApiDetail,
      lastFailedRequest,
      serviceWorkerStatus,
      lastConnectionError,
      latencyMs,
      environmentInfo: environmentInfoRef.current,
      retryConnectivityCheck,
      refreshServiceWorkerStatus,
      reportModuleSuccess,
      reportModuleFailure,
    }),
    [
      connectionState,
      navigatorOnline,
      appShellReachable,
      backendHealthStatus,
      backendErrorCategory,
      backendErrorMessage,
      lastCheckedAt,
      lastSuccessfulApiAt,
      lastSuccessfulApiDetail,
      lastFailedRequest,
      serviceWorkerStatus,
      lastConnectionError,
      latencyMs,
      retryConnectivityCheck,
      refreshServiceWorkerStatus,
      reportModuleSuccess,
      reportModuleFailure,
    ]
  );
}
