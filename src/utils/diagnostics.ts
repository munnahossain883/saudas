export type StartupDiagnosticStage =
  | 'device_online_status'
  | 'health_check'
  | 'backend_init'
  | 'auth_session'
  | 'api_error'
  | 'service_worker'
  | 'preview_env'
  | 'startup_exception';

export interface DiagnosticLogEntry {
  timestamp: string;
  stage: StartupDiagnosticStage;
  message: string;
  meta?: Record<string, unknown>;
}

const IS_DEV =
  typeof import.meta !== 'undefined' &&
  Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);

const RECENT_LOGS: DiagnosticLogEntry[] = [];

export function isDevDiagnosticsEnabled(): boolean {
  return IS_DEV;
}

export function getRecentDiagnosticLogs(): DiagnosticLogEntry[] {
  return [...RECENT_LOGS];
}

export function logStartupDiagnostic(
  stage: StartupDiagnosticStage,
  message: string,
  meta?: Record<string, unknown>
): void {
  if (!IS_DEV) return;
  const payload = meta ? { ...meta } : undefined;
  RECENT_LOGS.unshift({
    timestamp: new Date().toISOString(),
    stage,
    message,
    meta: payload,
  });
  if (RECENT_LOGS.length > 30) {
    RECENT_LOGS.length = 30;
  }
  console.info(`[SAUDAS:startup:${stage}] ${message}`, payload ?? '');
}

const ACTIVE_PERF_TIMERS = new Map<string, number>();

function getNowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

export function startPerfTimer(label: string): void {
  if (!IS_DEV) return;
  ACTIVE_PERF_TIMERS.set(label, getNowMs());
}

export function endPerfTimer(label: string, meta?: Record<string, unknown>): number {
  if (!IS_DEV) return 0;
  const started = ACTIVE_PERF_TIMERS.get(label);
  ACTIVE_PERF_TIMERS.delete(label);
  const durationMs = started !== undefined ? Math.max(0, Math.round(getNowMs() - started)) : 0;
  console.info(`[SAUDAS:perf] ${label}: ${durationMs}ms`, meta ?? '');
  return durationMs;
}

export function logPerfTiming(label: string, durationMs: number, meta?: Record<string, unknown>): void {
  if (!IS_DEV) return;
  console.info(`[SAUDAS:perf] ${label}: ${Math.round(durationMs)}ms`, meta ?? '');
}
