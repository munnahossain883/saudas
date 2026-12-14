import React, { useEffect, useState } from 'react';
import { Activity, ChevronDown, ChevronUp, RefreshCw, ShieldAlert } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { inspectServiceWorkerStatus, pingAppShell } from '../hooks/useConnectivity';
import { checkBackendHealth } from '../lib/firebase';
import { cacheService, FirestoreUsageMetrics } from '../services/cacheService';

const IS_DEV =
  typeof import.meta !== 'undefined' &&
  Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);

const DevConnectivityDiagnosticsInner: React.FC = () => {
  const { authReady, firebaseUser, connectivityDiagnostics } = useApp();
  const [expanded, setExpanded] = useState(false);
  const [probeSummary, setProbeSummary] = useState<string | null>(null);
  const [runningProbe, setRunningProbe] = useState(false);
  const [metrics, setMetrics] = useState<FirestoreUsageMetrics>(() =>
    cacheService.getMetricsSnapshot()
  );

  useEffect(() => {
    return cacheService.subscribeMetrics(setMetrics);
  }, []);

  const runIndependentProbes = async () => {
    setRunningProbe(true);
    try {
      const [shellRes, dbRes, swRes] = await Promise.all([
        pingAppShell(4000),
        checkBackendHealth(5000, true),
        inspectServiceWorkerStatus(),
      ]);
      const authStatus = authReady
        ? firebaseUser
          ? 'auth_ready (signed_in)'
          : 'auth_ready (guest)'
        : 'auth_initializing';
      setProbeSummary(
        `[A] Shell: ${shellRes.reachable ? 'OK' : 'FAIL'} (${shellRes.statusText}) | [B/D] Firestore: ${dbRes.ok ? `OK (${dbRes.latencyMs}ms)` : `FAIL (${dbRes.category})`} | [C] Auth: ${authStatus} | [E] SW: ${swRes}`
      );
      await connectivityDiagnostics.refreshServiceWorkerStatus();
    } finally {
      setRunningProbe(false);
    }
  };

  return (
    <div
      data-testid="dev-diagnostics-root"
      className="fixed bottom-20 md:bottom-4 right-4 z-50 max-w-md text-xs font-mono no-print"
    >
      {!expanded ? (
        <button
          type="button"
          data-testid="dev-diagnostics-toggle"
          onClick={() => setExpanded(true)}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-900 text-emerald-300 border border-slate-700 shadow-lg cursor-pointer"
        >
          <Activity className="w-3.5 h-3.5" />
          <span>
            DEV: R:{metrics.reads} W:{metrics.writes} L:{metrics.activeListeners}
          </span>
          <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
        </button>
      ) : (
        <div
          data-testid="dev-diagnostics-panel"
          className="w-[92vw] sm:w-[420px] rounded-xl bg-slate-950/95 text-slate-100 border border-slate-700 shadow-2xl p-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <div className="flex items-center gap-1.5 font-bold text-emerald-400">
              <ShieldAlert className="w-4 h-4" />
              <span>DEV Connectivity & Firestore Telemetry</span>
            </div>
            <button
              type="button"
              data-testid="dev-diagnostics-close"
              onClick={() => setExpanded(false)}
              className="p-1 rounded hover:bg-slate-800 text-slate-400 cursor-pointer"
              aria-label="প্যানেল বন্ধ করুন"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1.5 p-2 rounded-lg bg-slate-900 border border-slate-800 text-center">
            <div>
              <div className="text-[10px] text-slate-400">Reads</div>
              <div className="text-sm font-bold text-emerald-400 tabular-nums">{metrics.reads}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Writes</div>
              <div className="text-sm font-bold text-sky-400 tabular-nums">{metrics.writes}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Listeners</div>
              <div className="text-sm font-bold text-amber-400 tabular-nums">
                {metrics.activeListeners}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Cache H/M</div>
              <div className="text-sm font-bold text-purple-300 tabular-nums">
                {metrics.cacheHits}/{metrics.cacheMisses}
              </div>
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-1.5 text-[11px]">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Deduped / Failed / Quota:</dt>
              <dd className="text-right font-semibold tabular-nums">
                {metrics.dedupedQueries} / {metrics.failedRequests} / {metrics.quotaErrors}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Active Listeners:</dt>
              <dd className="text-right text-amber-300 truncate max-w-[240px]">
                {metrics.activeListenerNames.length > 0
                  ? metrics.activeListenerNames.join(', ')
                  : 'none'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">App Connectivity State:</dt>
              <dd className="text-right font-bold text-emerald-400">
                {connectivityDiagnostics.connectionState}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Backend Health Check:</dt>
              <dd className="text-right font-semibold">
                {connectivityDiagnostics.backendHealthStatus}
                {connectivityDiagnostics.latencyMs !== null
                  ? ` (${connectivityDiagnostics.latencyMs}ms)`
                  : ''}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Auth Init Status:</dt>
              <dd className="text-right font-semibold">
                {authReady ? (firebaseUser ? 'ready (signed-in)' : 'ready (guest)') : 'initializing'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Last Successful API:</dt>
              <dd className="text-right truncate max-w-[210px]">
                {connectivityDiagnostics.lastSuccessfulApiAt
                  ? `${connectivityDiagnostics.lastSuccessfulApiAt} — ${connectivityDiagnostics.lastSuccessfulApiDetail || ''}`
                  : 'none yet'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Service Worker Status:</dt>
              <dd className="text-right truncate max-w-[210px]">
                {connectivityDiagnostics.serviceWorkerStatus}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Last Connection Error:</dt>
              <dd className="text-right text-amber-300 truncate max-w-[210px]">
                {connectivityDiagnostics.lastConnectionError || 'none'}
              </dd>
            </div>
          </dl>

          {probeSummary && (
            <div className="p-2 rounded bg-slate-900 border border-slate-800 text-[10px] leading-relaxed text-slate-200 break-words">
              {probeSummary}
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              data-testid="dev-diagnostics-run-probes"
              onClick={runIndependentProbes}
              disabled={runningProbe}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3 h-3 ${runningProbe ? 'animate-spin' : ''}`} />
              <span>Run A-E Probes</span>
            </button>
            <button
              type="button"
              onClick={() => void connectivityDiagnostics.retryConnectivityCheck()}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer"
            >
              Recheck
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const DevConnectivityDiagnostics: React.FC = () => {
  // Strictly development-only: renders nothing in production builds
  if (!IS_DEV) {
    return null;
  }
  return <DevConnectivityDiagnosticsInner />;
};

