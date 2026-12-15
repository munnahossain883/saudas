import {
  buildPublicOfflineCacheKey,
  buildUserScopedCacheKey,
  CACHE_POLICY_REGISTRY,
  isCacheEntryFresh,
  isValidUserScopedCacheEntry,
  ManagedModuleKey,
  PUBLIC_OFFLINE_STORAGE_PREFIX,
  sanitizeCachePayloadForStorage,
  ScopedCacheEnvelope,
  shouldPurgeUserCacheKey,
} from '../utils/cachePolicy';

export interface FirestoreUsageMetrics {
  reads: number;
  writes: number;
  activeListeners: number;
  activeListenerNames: string[];
  dedupedQueries: number;
  cacheHits: number;
  cacheMisses: number;
  failedRequests: number;
  quotaErrors: number;
  lastUpdatedAt: number;
}

class SmartCacheAndMetricsStore {
  private memoryPublicCache = new Map<string, ScopedCacheEnvelope<unknown>>();
  private memoryUserCache = new Map<string, ScopedCacheEnvelope<unknown>>();
  private inFlightRequests = new Map<string, Promise<unknown>>();
  private activeListenerCounts = new Map<string, number>();
  private metricsListeners = new Set<(m: FirestoreUsageMetrics) => void>();
  private quotaCooldownUntil = 0;
  private memoryCountsCache = new Map<string, { count: number; cachedAt: number }>();
  private invalidationListeners = new Set<(keys: ManagedModuleKey[]) => void>();
  private syncChannel: BroadcastChannel | null = null;

  constructor() {
    if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
      try {
        this.syncChannel = new BroadcastChannel('saudas_cache_sync');
        (this.syncChannel as unknown as { unref?: () => void }).unref?.();
        this.syncChannel.onmessage = (event: MessageEvent) => {
          const payload = event?.data as { type?: string; keys?: ManagedModuleKey[] } | null;
          if (payload?.type === 'invalidate' && Array.isArray(payload.keys) && payload.keys.length > 0) {
            for (const key of payload.keys) {
              this.memoryPublicCache.delete(`pub:${key}`);
              if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
                try {
                  localStorage.removeItem(buildPublicOfflineCacheKey(key));
                } catch {
                  // Ignore storage removal errors
                }
              }
            }
            this.notifyInvalidationListeners(payload.keys);
          }
        };
      } catch {
        this.syncChannel = null;
      }
    }
  }

  private notifyInvalidationListeners(keys: ManagedModuleKey[]): void {
    this.invalidationListeners.forEach((cb) => {
      try {
        cb(keys);
      } catch {
        // Ignore subscriber error
      }
    });
  }

  subscribeCacheInvalidation(cb: (keys: ManagedModuleKey[]) => void): () => void {
    this.invalidationListeners.add(cb);
    return () => {
      this.invalidationListeners.delete(cb);
    };
  }

  private metrics: Omit<FirestoreUsageMetrics, 'activeListeners' | 'activeListenerNames'> = {
    reads: 0,
    writes: 0,
    dedupedQueries: 0,
    cacheHits: 0,
    cacheMisses: 0,
    failedRequests: 0,
    quotaErrors: 0,
    lastUpdatedAt: Date.now(),
  };

  private emitMetrics() {
    this.metrics.lastUpdatedAt = Date.now();
    const snapshot = this.getMetricsSnapshot();
    this.metricsListeners.forEach((cb) => {
      try {
        cb(snapshot);
      } catch {
        // Ignore subscriber UI error
      }
    });
  }

  getMetricsSnapshot(): FirestoreUsageMetrics {
    let totalListeners = 0;
    const names: string[] = [];
    for (const [name, count] of this.activeListenerCounts.entries()) {
      if (count > 0) {
        totalListeners += count;
        names.push(count > 1 ? `${name} (${count})` : name);
      }
    }
    return {
      ...this.metrics,
      activeListeners: totalListeners,
      activeListenerNames: names,
    };
  }

  subscribeMetrics(cb: (m: FirestoreUsageMetrics) => void): () => void {
    this.metricsListeners.add(cb);
    cb(this.getMetricsSnapshot());
    return () => {
      this.metricsListeners.delete(cb);
    };
  }

  recordRead(docCount = 1) {
    this.metrics.reads += Math.max(1, docCount);
    this.emitMetrics();
  }

  recordWrite(writeCount = 1) {
    this.metrics.writes += Math.max(1, writeCount);
    this.emitMetrics();
  }

  recordCacheHit() {
    this.metrics.cacheHits += 1;
    this.emitMetrics();
  }

  recordCacheMiss() {
    this.metrics.cacheMisses += 1;
    this.emitMetrics();
  }

  recordDeduped() {
    this.metrics.dedupedQueries += 1;
    this.emitMetrics();
  }

  recordFailure(isQuota = false) {
    this.metrics.failedRequests += 1;
    if (isQuota) {
      this.metrics.quotaErrors += 1;
      this.triggerQuotaCooldown();
    }
    this.emitMetrics();
  }

  triggerQuotaCooldown(durationMs = 60_000): void {
    const nextUntil = Date.now() + Math.max(5_000, durationMs);
    if (nextUntil > this.quotaCooldownUntil) {
      this.quotaCooldownUntil = nextUntil;
    }
  }

  isQuotaCooldownActive(now = Date.now()): boolean {
    return now < this.quotaCooldownUntil;
  }

  registerListener(name: string): () => void {
    const prev = this.activeListenerCounts.get(name) || 0;
    this.activeListenerCounts.set(name, prev + 1);
    this.emitMetrics();
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const cur = this.activeListenerCounts.get(name) || 0;
      if (cur <= 1) this.activeListenerCounts.delete(name);
      else this.activeListenerCounts.set(name, cur - 1);
      this.emitMetrics();
    };
  }

  /**
   * Deduplicates identical concurrent async Firestore calls.
   */
  dedupeAsync<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
    const existing = this.inFlightRequests.get(key) as Promise<T> | undefined;
    if (existing) {
      this.recordDeduped();
      return existing;
    }
    const promise = fetcher().finally(() => {
      this.inFlightRequests.delete(key);
    });
    this.inFlightRequests.set(key, promise);
    return promise;
  }

  /**
   * Stores fresh data into memory TTL cache and, ONLY for public non-PII modules, into localStorage offline store.
   * Rejects sensitive keys from storage.
   */
  setModuleData<T>(moduleKey: ManagedModuleKey, data: T, uid: string | null = null): void {
    const policy = CACHE_POLICY_REGISTRY[moduleKey];
    const now = Date.now();
    const sanitized = sanitizeCachePayloadForStorage(data);

    if (policy.tier === 'user-scoped' && uid) {
      const storageKey = buildUserScopedCacheKey(uid, moduleKey);
      const envelope: ScopedCacheEnvelope<T> = {
        key: moduleKey,
        uid,
        tier: 'user-scoped',
        cachedAt: now,
        ttlMs: policy.ttlMs,
        data: sanitized,
      };
      this.memoryUserCache.set(storageKey, envelope as ScopedCacheEnvelope<unknown>);
      if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
        try {
          sessionStorage.setItem(storageKey, JSON.stringify(envelope));
        } catch {
          // Ignore storage quota full
        }
      }
      return;
    }

    const memKey = `pub:${moduleKey}`;
    const envelope: ScopedCacheEnvelope<T> = {
      key: moduleKey,
      uid: null,
      tier: policy.tier,
      cachedAt: now,
      ttlMs: policy.ttlMs,
      data: sanitized,
    };
    this.memoryPublicCache.set(memKey, envelope as ScopedCacheEnvelope<unknown>);

    // Persist non-PII public fallback data ONLY for public modules (never PII/private modules)
    if (
      policy.persistPublicStorage &&
      policy.allowOfflineFallback &&
      typeof window !== 'undefined' &&
      typeof localStorage !== 'undefined'
    ) {
      try {
        const serialized = JSON.stringify(envelope);
        // Guard localStorage quota: skip persisting giant > 1.2 MB snapshots (e.g. huge base64 lists)
        if (serialized.length <= 1_200_000) {
          localStorage.setItem(buildPublicOfflineCacheKey(moduleKey), serialized);
        }
      } catch {
        // Ignore storage quota errors
      }
    }
  }

  /**
   * Returns fresh in-memory data ONLY if policy allows TTL reuse (`public-ttl` or `user-scoped`) AND unexpired.
   * Never returns `server-first` data as live cache.
   */
  getFreshSessionData<T>(moduleKey: ManagedModuleKey, uid: string | null = null): T | null {
    const policy = CACHE_POLICY_REGISTRY[moduleKey];
    if (policy.tier === 'server-first') {
      return null;
    }

    if (policy.tier === 'user-scoped') {
      if (!uid) return null;
      const storageKey = buildUserScopedCacheKey(uid, moduleKey);
      const mem = this.memoryUserCache.get(storageKey) as ScopedCacheEnvelope<T> | undefined;
      if (isValidUserScopedCacheEntry(mem, uid)) {
        this.recordCacheHit();
        return mem.data;
      }
      if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
        try {
          const raw = sessionStorage.getItem(storageKey);
          if (raw) {
            const parsed = JSON.parse(raw) as ScopedCacheEnvelope<T>;
            if (isValidUserScopedCacheEntry(parsed, uid)) {
              this.memoryUserCache.set(storageKey, parsed as ScopedCacheEnvelope<unknown>);
              this.recordCacheHit();
              return parsed.data;
            }
          }
        } catch {
          // Ignore corrupted cache
        }
      }
      this.recordCacheMiss();
      return null;
    }

    const mem = this.memoryPublicCache.get(`pub:${moduleKey}`) as ScopedCacheEnvelope<T> | undefined;
    if (mem && isCacheEntryFresh(mem.cachedAt, mem.ttlMs)) {
      this.recordCacheHit();
      return mem.data;
    }

    if (
      policy.tier === 'public-ttl' &&
      policy.persistPublicStorage &&
      typeof window !== 'undefined' &&
      typeof localStorage !== 'undefined'
    ) {
      try {
        const raw = localStorage.getItem(buildPublicOfflineCacheKey(moduleKey));
        if (raw) {
          const parsed = JSON.parse(raw) as ScopedCacheEnvelope<T>;
          if (
            parsed &&
            parsed.data !== undefined &&
            parsed.data !== null &&
            isCacheEntryFresh(parsed.cachedAt, policy.ttlMs)
          ) {
            const hydrated: ScopedCacheEnvelope<T> = {
              ...parsed,
              ttlMs: policy.ttlMs,
            };
            this.memoryPublicCache.set(`pub:${moduleKey}`, hydrated as ScopedCacheEnvelope<unknown>);
            this.recordCacheHit();
            return hydrated.data;
          }
        }
      } catch {
        // Ignore malformed cache snapshot
      }
    }

    this.recordCacheMiss();
    return null;
  }

  getCachedApprovedMembersCount(): number | null {
    const ttlMs = CACHE_POLICY_REGISTRY.members.ttlMs;
    const countKey = `${PUBLIC_OFFLINE_STORAGE_PREFIX}approved_members_count`;
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(countKey);
        if (raw) {
          const parsed = JSON.parse(raw) as { count: number; cachedAt: number };
          if (
            parsed &&
            typeof parsed.count === 'number' &&
            isCacheEntryFresh(parsed.cachedAt, ttlMs)
          ) {
            return parsed.count;
          }
        }
      } catch {
        // Ignore
      }
    }
    return null;
  }

  setCachedApprovedMembersCount(count: number): void {
    const countKey = `${PUBLIC_OFFLINE_STORAGE_PREFIX}approved_members_count`;
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(
          countKey,
          JSON.stringify({ count, cachedAt: Date.now() })
        );
      } catch {
        // Ignore
      }
    }
  }

  getCachedCount(key: string, ttlMs = 300_000): number | null {
    const mem = this.memoryCountsCache.get(key);
    if (mem && isCacheEntryFresh(mem.cachedAt, ttlMs)) {
      return mem.count;
    }
    if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
      try {
        const raw = sessionStorage.getItem(`saudas_cnt_${key}`);
        if (raw) {
          const parsed = JSON.parse(raw) as { count: number; cachedAt: number };
          if (
            parsed &&
            typeof parsed.count === 'number' &&
            isCacheEntryFresh(parsed.cachedAt, ttlMs)
          ) {
            this.memoryCountsCache.set(key, parsed);
            return parsed.count;
          }
        }
      } catch {
        // Ignore malformed count cache
      }
    }
    return null;
  }

  setCachedCount(key: string, count: number): void {
    const entry = { count, cachedAt: Date.now() };
    this.memoryCountsCache.set(key, entry);
    if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.setItem(`saudas_cnt_${key}`, JSON.stringify(entry));
      } catch {
        // Ignore
      }
    }
  }

  /**
   * Reads persisted offline fallback data ONLY when genuinely offline or backend is unreachable.
   */
  getOfflineFallbackData<T>(moduleKey: ManagedModuleKey): { data: T; cachedAt: number } | null {
    const policy = CACHE_POLICY_REGISTRY[moduleKey];
    if (!policy.allowOfflineFallback || !policy.persistPublicStorage) return null;

    const mem = this.memoryPublicCache.get(`pub:${moduleKey}`) as ScopedCacheEnvelope<T> | undefined;
    if (mem && mem.data !== undefined && mem.data !== null) {
      return { data: mem.data, cachedAt: mem.cachedAt };
    }

    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(buildPublicOfflineCacheKey(moduleKey));
        if (!raw) return null;
        const parsed = JSON.parse(raw) as ScopedCacheEnvelope<T>;
        if (parsed && parsed.data !== undefined && parsed.data !== null) {
          return { data: parsed.data, cachedAt: parsed.cachedAt || 0 };
        }
      } catch {
        return null;
      }
    }
    return null;
  }

  invalidateModules(keys: ManagedModuleKey[], uid: string | null = null): void {
    for (const key of keys) {
      this.memoryPublicCache.delete(`pub:${key}`);
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        try {
          localStorage.removeItem(buildPublicOfflineCacheKey(key));
        } catch {
          // Ignore
        }
      }
      if (uid) {
        const uKey = buildUserScopedCacheKey(uid, key);
        this.memoryUserCache.delete(uKey);
        if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
          try {
            sessionStorage.removeItem(uKey);
          } catch {
            // Ignore
          }
        }
      }
      if (key === 'members' && typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        try {
          localStorage.removeItem(`${PUBLIC_OFFLINE_STORAGE_PREFIX}approved_members_count`);
        } catch {
          // Ignore
        }
      }
      if (key === 'users') {
        this.memoryCountsCache.delete('registered_users_count');
        try {
          sessionStorage.removeItem('saudas_cnt_registered_users_count');
        } catch {
          // Ignore
        }
      }
      if (key === 'audit_logs') {
        this.memoryCountsCache.delete('audit_logs_count');
        try {
          sessionStorage.removeItem('saudas_cnt_audit_logs_count');
        } catch {
          // Ignore
        }
      }
      // Also clear generic cache entries tied to module prefix in local memory
      for (const inFlightKey of this.inFlightRequests.keys()) {
        if (inFlightKey.startsWith(`${key}:`)) {
          this.inFlightRequests.delete(inFlightKey);
        }
      }
    }
    this.notifyInvalidationListeners(keys);
    if (this.syncChannel && keys.length > 0) {
      try {
        this.syncChannel.postMessage({ type: 'invalidate', keys });
      } catch {
        // Ignore broadcast errors
      }
    }
  }

  /**
   * Purges all user-scoped caches cleanly on logout or auth switch.
   */
  purgeUserScopedCache(targetUid?: string): void {
    for (const key of Array.from(this.memoryUserCache.keys())) {
      if (shouldPurgeUserCacheKey(key, targetUid)) {
        this.memoryUserCache.delete(key);
      }
    }
    if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
      try {
        for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
          const storageKey = sessionStorage.key(i);
          if (storageKey && shouldPurgeUserCacheKey(storageKey, targetUid)) {
            sessionStorage.removeItem(storageKey);
          }
        }
      } catch {
        // Ignore
      }
    }
  }

  clearAllPublicOfflineCaches(): void {
    this.memoryPublicCache.clear();
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      try {
        for (let i = localStorage.length - 1; i >= 0; i -= 1) {
          const key = localStorage.key(i);
          if (key && key.startsWith(PUBLIC_OFFLINE_STORAGE_PREFIX)) {
            localStorage.removeItem(key);
          }
        }
      } catch {
        // Ignore
      }
    }
  }
}

export const cacheService = new SmartCacheAndMetricsStore();
