import {
  doc,
  DocumentData,
  DocumentReference,
  DocumentSnapshot,
  getCountFromServer,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  limit,
  Query,
  query,
  QueryConstraint,
  QueryDocumentSnapshot,
  QuerySnapshot,
  startAfter,
} from 'firebase/firestore';
import { auth, classifyBackendError, db, withRetry } from '../lib/firebase';
import {
  DEFAULT_CURSOR_PAGE_SIZE,
  getInvalidationTargets,
  ManagedModuleKey,
  MutationEventType,
} from '../utils/cachePolicy';
import { cacheService } from './cacheService';

type InvalidationListener = (modules: ManagedModuleKey[], mutation: MutationEventType | 'manual') => void;
const invalidationListeners = new Set<InvalidationListener>();

export function subscribeModuleInvalidations(listener: InvalidationListener): () => void {
  invalidationListeners.add(listener);
  return () => {
    invalidationListeners.delete(listener);
  };
}

/**
 * Targeted cache invalidation bus triggered by mutations (member edit, role change, approval, etc.).
 */
export function notifyMutationInvalidation(mutation: MutationEventType): void {
  const targets = getInvalidationTargets(mutation);
  const uid = auth.currentUser?.uid || null;
  cacheService.invalidateModules(targets, uid);
  invalidationListeners.forEach((cb) => {
    try {
      cb(targets, mutation);
    } catch {
      // Non-blocking UI notification
    }
  });
}

export function invalidateSpecificModules(modules: ManagedModuleKey[]): void {
  const uid = auth.currentUser?.uid || null;
  cacheService.invalidateModules(modules, uid);
  invalidationListeners.forEach((cb) => {
    try {
      cb(modules, 'manual');
    } catch {
      // Non-blocking
    }
  });
}

/**
 * Fetches a single document server-first (with network retry), falling back to SDK cache ONLY if offline/unavailable.
 */
export async function fetchServerFirstDoc<T = DocumentData>(
  ref: DocumentReference<T>,
  dedupeKey?: string
): Promise<DocumentSnapshot<T>> {
  const exec = async () => {
    const startedAt = Date.now();
    if (cacheService.isQuotaCooldownActive()) {
      try {
        const cachedSnap = await getDoc(ref);
        cacheService.recordCacheHit();
        return cachedSnap;
      } catch {
        // Proceed to standard error path below
      }
    }
    try {
      const snap = await withRetry(() => getDocFromServer(ref), { maxRetries: 1, timeoutMs: 8000 });
      cacheService.recordRead(1);
      return snap;
    } catch (error) {
      const cat = classifyBackendError(error);
      if (cat === 'quota_exceeded') {
        cacheService.recordFailure(true);
        try {
          const cachedSnap = await getDoc(ref);
          if (cachedSnap.exists()) return cachedSnap;
        } catch {
          // Fall through and throw quota error
        }
        throw error;
      }
      if (cat === 'permission' || cat === 'auth_expired') {
        cacheService.recordFailure(false);
        throw error;
      }
      // Offline / unreachable fallback to client SDK cache if available
      try {
        const cachedSnap = await getDoc(ref);
        cacheService.recordRead(1);
        return cachedSnap;
      } catch {
        cacheService.recordFailure(false);
        throw error;
      } finally {
        void startedAt;
      }
    }
  };

  return dedupeKey ? cacheService.dedupeAsync(dedupeKey, exec) : exec();
}

/**
 * Fetches a query server-first (with deduplication & read tracking), falling back to getDocs ONLY when offline/unreachable.
 */
export async function fetchServerFirstQuery<T = DocumentData>(
  q: Query<T>,
  dedupeKey?: string
): Promise<QuerySnapshot<T>> {
  const exec = async () => {
    if (cacheService.isQuotaCooldownActive()) {
      try {
        const cachedSnap = await getDocs(q);
        cacheService.recordCacheHit();
        return cachedSnap;
      } catch {
        // Proceed below
      }
    }
    try {
      const snap = await withRetry(() => getDocsFromServer(q), { maxRetries: 1, timeoutMs: 9000 });
      cacheService.recordRead(Math.max(1, snap.size));
      return snap;
    } catch (error) {
      const cat = classifyBackendError(error);
      if (cat === 'quota_exceeded' || cat === 'permission' || cat === 'auth_expired') {
        cacheService.recordFailure(cat === 'quota_exceeded');
        throw error;
      }
      try {
        const cachedSnap = await getDocs(q);
        cacheService.recordRead(Math.max(1, cachedSnap.size));
        return cachedSnap;
      } catch {
        cacheService.recordFailure(false);
        throw error;
      }
    }
  };

  return dedupeKey ? cacheService.dedupeAsync(dedupeKey, exec) : exec();
}

/**
 * Safe aggregate count via Firestore `getCountFromServer()` with quota circuit-breaker & session caching.
 */
export async function fetchCollectionCountSafe(
  q: Query<DocumentData>,
  dedupeKey: string,
  options?: { cacheKey?: string; ttlMs?: number }
): Promise<number | null> {
  if (options?.cacheKey) {
    const cached = cacheService.getCachedCount(options.cacheKey, options.ttlMs ?? 300_000);
    if (cached !== null) {
      return cached;
    }
  }
  if (cacheService.isQuotaCooldownActive()) {
    return null;
  }
  return cacheService.dedupeAsync(dedupeKey, async () => {
    try {
      const snap = await withRetry(() => getCountFromServer(q), { maxRetries: 1, timeoutMs: 6000 });
      cacheService.recordRead(1);
      const count = snap.data().count;
      if (options?.cacheKey) {
        cacheService.setCachedCount(options.cacheKey, count);
      }
      return count;
    } catch (error) {
      const cat = classifyBackendError(error);
      cacheService.recordFailure(cat === 'quota_exceeded');
      return null;
    }
  });
}

export interface CursorPageResult<T> {
  items: T[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
  usedFallbackOrder: boolean;
}

/**
 * Cursor-based Firestore pagination (`limit(pageSize)` + `startAfter(cursor)` — NEVER uses `offset()`).
 * Automatically falls back safely if a composite index is missing (`failed-precondition`).
 */
export async function fetchCursorPage<T extends { id: string }>(options: {
  baseQuery: Query<DocumentData>;
  fallbackQueryWithoutOrderBy?: Query<DocumentData>;
  constraints?: QueryConstraint[];
  pageSize?: number;
  cursorDoc?: QueryDocumentSnapshot<DocumentData> | null;
  mapDoc: (docSnap: QueryDocumentSnapshot<DocumentData>) => T;
  dedupeKey?: string;
}): Promise<CursorPageResult<T>> {
  const {
    baseQuery,
    fallbackQueryWithoutOrderBy,
    constraints = [],
    pageSize = DEFAULT_CURSOR_PAGE_SIZE,
    cursorDoc = null,
    mapDoc,
    dedupeKey,
  } = options;

  const exec = async (): Promise<CursorPageResult<T>> => {
    const buildPagedQuery = (root: Query<DocumentData>) => {
      const parts: QueryConstraint[] = [...constraints];
      if (cursorDoc) {
        parts.push(startAfter(cursorDoc));
      }
      parts.push(limit(pageSize + 1));
      return query(root, ...parts);
    };

    try {
      const pagedQ = buildPagedQuery(baseQuery);
      const snap = await fetchServerFirstQuery(pagedQ);
      const docs = snap.docs;
      const hasMore = docs.length > pageSize;
      const slice = hasMore ? docs.slice(0, pageSize) : docs;
      return {
        items: slice.map(mapDoc),
        lastDoc: slice.length > 0 ? slice[slice.length - 1] : null,
        hasMore,
        usedFallbackOrder: false,
      };
    } catch (error) {
      const rawCode = ((error as { code?: string })?.code || '').toLowerCase();
      const rawMsg = (error instanceof Error ? error.message : String(error)).toLowerCase();
      const isIndexError =
        rawCode === 'failed-precondition' ||
        rawMsg.includes('requires an index') ||
        rawMsg.includes('failed-precondition');

      if (isIndexError && fallbackQueryWithoutOrderBy) {
        console.warn('[SAUDAS] Composite index missing; using safe fallback query cleanly.');
        const fallbackQ = buildPagedQuery(fallbackQueryWithoutOrderBy);
        const snap = await fetchServerFirstQuery(fallbackQ);
        const docs = snap.docs;
        const hasMore = docs.length > pageSize;
        const slice = hasMore ? docs.slice(0, pageSize) : docs;
        return {
          items: slice.map(mapDoc),
          lastDoc: slice.length > 0 ? slice[slice.length - 1] : null,
          hasMore,
          usedFallbackOrder: true,
        };
      }
      throw error;
    }
  };

  return dedupeKey ? cacheService.dedupeAsync(dedupeKey, exec) : exec();
}

export function clearDocTestRef() {
  return doc(db, 'test', 'connection');
}
