import { useCallback, useEffect, useRef, useState } from 'react';
import { DocumentData, Query, QueryConstraint, QueryDocumentSnapshot } from 'firebase/firestore';
import { fetchCursorPage, subscribeModuleInvalidations } from '../services/dataLayer';
import { DEFAULT_CURSOR_PAGE_SIZE, ManagedModuleKey, mergeCursorPageItems } from '../utils/cachePolicy';

export interface UseFirestoreCursorPaginationOptions<T extends { id: string }> {
  moduleKey: ManagedModuleKey;
  enabled?: boolean;
  pageSize?: number;
  baseQuery: Query<DocumentData> | null;
  fallbackQueryWithoutOrderBy?: Query<DocumentData> | null;
  constraints?: QueryConstraint[];
  mapDoc: (docSnap: QueryDocumentSnapshot<DocumentData>) => T;
  resetKey?: string;
}

export function useFirestoreCursorPagination<T extends { id: string }>(
  options: UseFirestoreCursorPaginationOptions<T>
) {
  const {
    moduleKey,
    enabled = true,
    pageSize = DEFAULT_CURSOR_PAGE_SIZE,
    baseQuery,
    fallbackQueryWithoutOrderBy,
    constraints = [],
    mapDoc,
    resetKey = 'default',
  } = options;

  const [items, setItems] = useState<T[]>([]);
  const [pageItems, setPageItems] = useState<T[]>([]);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [loadingInitial, setLoadingInitial] = useState<boolean>(Boolean(enabled));
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [loadingPage, setLoadingPage] = useState<boolean>(false);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [currentPageHasMore, setCurrentPageHasMore] = useState<boolean>(false);
  const [usedFallbackOrder, setUsedFallbackOrder] = useState<boolean>(false);
  const [knownMinTotal, setKnownMinTotal] = useState<number>(0);
  const [exactTotalCount, setExactTotalCount] = useState<number | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [epoch, setEpoch] = useState<number>(0);

  const cursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const pageCacheRef = useRef<Map<number, T[]>>(new Map());
  const pageEndCursorRef = useRef<Map<number, QueryDocumentSnapshot<DocumentData> | null>>(new Map());
  const pageHasMoreRef = useRef<Map<number, boolean>>(new Map());
  const pageSeqRef = useRef<number>(0);
  const epochRef = useRef<number>(0);
  epochRef.current = epoch;

  const mapDocRef = useRef(mapDoc);
  mapDocRef.current = mapDoc;
  const baseQueryRef = useRef(baseQuery);
  baseQueryRef.current = baseQuery;
  const fallbackQueryRef = useRef(fallbackQueryWithoutOrderBy);
  fallbackQueryRef.current = fallbackQueryWithoutOrderBy;
  const constraintsRef = useRef(constraints);
  constraintsRef.current = constraints;

  // Listen to targeted mutation invalidations for this module
  useEffect(() => {
    return subscribeModuleInvalidations((targets) => {
      if (targets.includes(moduleKey)) {
        setEpoch((n) => n + 1);
      }
    });
  }, [moduleKey]);

  // Load initial page cleanly whenever resetKey, epoch, or enabled changes
  useEffect(() => {
    if (!enabled || !baseQueryRef.current) {
      setLoadingInitial(false);
      return;
    }
    let active = true;
    const reqSeq = ++pageSeqRef.current;
    cursorRef.current = null;
    pageCacheRef.current = new Map();
    pageEndCursorRef.current = new Map();
    pageHasMoreRef.current = new Map();

    setCurrentPage(1);
    setLoadingInitial(true);
    setLoadingPage(false);
    setExactTotalCount(null);
    setError(null);

    fetchCursorPage<T>({
      baseQuery: baseQueryRef.current,
      fallbackQueryWithoutOrderBy: fallbackQueryRef.current || undefined,
      constraints: constraintsRef.current,
      pageSize,
      cursorDoc: null,
      mapDoc: (d) => mapDocRef.current(d),
      dedupeKey: `cursor:${moduleKey}:init:${resetKey}:${epoch}`,
    })
      .then((res) => {
        if (!active || reqSeq !== pageSeqRef.current) return;
        cursorRef.current = res.lastDoc;
        pageCacheRef.current.set(1, res.items);
        pageEndCursorRef.current.set(1, res.lastDoc);
        pageHasMoreRef.current.set(1, res.hasMore);

        setItems(res.items);
        setPageItems(res.items);
        setHasMore(res.hasMore);
        setCurrentPageHasMore(res.hasMore);
        setUsedFallbackOrder(res.usedFallbackOrder);
        setKnownMinTotal(res.hasMore ? res.items.length + 1 : res.items.length);
        setExactTotalCount(res.hasMore ? null : res.items.length);
        setLoadingInitial(false);
      })
      .catch((err) => {
        if (!active || reqSeq !== pageSeqRef.current) return;
        setError(err);
        setLoadingInitial(false);
      });

    return () => {
      active = false;
    };
  }, [enabled, moduleKey, pageSize, resetKey, epoch]);

  const loadMore = useCallback(async () => {
    if (!enabled || loadingMore || !hasMore || !cursorRef.current || !baseQueryRef.current) {
      return;
    }
    setLoadingMore(true);
    setError(null);
    try {
      const res = await fetchCursorPage<T>({
        baseQuery: baseQueryRef.current,
        fallbackQueryWithoutOrderBy: fallbackQueryRef.current || undefined,
        constraints: constraintsRef.current,
        pageSize,
        cursorDoc: cursorRef.current,
        mapDoc: (d) => mapDocRef.current(d),
      });
      cursorRef.current = res.lastDoc;
      setItems((prev) => mergeCursorPageItems(prev, res.items, true));
      setHasMore(res.hasMore);
    } catch (err) {
      setError(err);
    } finally {
      setLoadingMore(false);
    }
  }, [enabled, loadingMore, hasMore, pageSize]);

  /**
   * Navigates to a numbered page strictly using `limit(pageSize)` + `startAfter(cursor)` (ZERO `offset()`).
   * Cached pages return immediately with 0 Firestore reads; stepping forward caches each intermediate cursor.
   */
  const goToPage = useCallback(
    async (rawTargetPage: number) => {
      if (!enabled || !baseQueryRef.current) return;
      const targetPage = Math.max(1, Math.floor(rawTargetPage));
      const cachedPage = pageCacheRef.current.get(targetPage);
      if (cachedPage) {
        const pageMore = pageHasMoreRef.current.get(targetPage) ?? false;
        setCurrentPage(targetPage);
        setPageItems(cachedPage);
        setCurrentPageHasMore(pageMore);
        setError(null);
        return;
      }

      const startEpoch = epochRef.current;
      const reqSeq = ++pageSeqRef.current;
      setLoadingPage(true);
      setError(null);

      try {
        // Find highest cached page < targetPage that has a valid cursor or hasMore=false
        let startPage = 1;
        for (let p = targetPage - 1; p >= 1; p -= 1) {
          if (pageCacheRef.current.has(p)) {
            if (pageHasMoreRef.current.get(p) === false) {
              // Target page lies beyond the end of dataset -> clamp cleanly to last existing page
              if (reqSeq === pageSeqRef.current && startEpoch === epochRef.current) {
                setCurrentPage(p);
                setPageItems(pageCacheRef.current.get(p) || []);
                setCurrentPageHasMore(false);
                setLoadingPage(false);
              }
              return;
            }
            if (pageEndCursorRef.current.get(p)) {
              startPage = p + 1;
              break;
            }
          }
        }

        // If page 1 itself wasn't cached yet, fetch from 1; otherwise start from startPage
        const firstStep = pageCacheRef.current.has(1) ? startPage : 1;
        let resolvedPage = firstStep;

        for (let p = firstStep; p <= targetPage; p += 1) {
          if (reqSeq !== pageSeqRef.current || startEpoch !== epochRef.current) return;

          const prevCursor = p === 1 ? null : pageEndCursorRef.current.get(p - 1) ?? null;
          if (p > 1 && !prevCursor) {
            break;
          }

          const res = await fetchCursorPage<T>({
            baseQuery: baseQueryRef.current,
            fallbackQueryWithoutOrderBy: fallbackQueryRef.current || undefined,
            constraints: constraintsRef.current,
            pageSize,
            cursorDoc: prevCursor,
            mapDoc: (d) => mapDocRef.current(d),
            dedupeKey: `cursor:${moduleKey}:page:${resetKey}:${startEpoch}:${p}`,
          });

          if (reqSeq !== pageSeqRef.current || startEpoch !== epochRef.current) return;

          if (res.items.length === 0 && p > 1) {
            // Reached end right after p - 1
            pageHasMoreRef.current.set(p - 1, false);
            const prevItems = pageCacheRef.current.get(p - 1) || [];
            setExactTotalCount((p - 2) * pageSize + prevItems.length);
            resolvedPage = p - 1;
            break;
          }

          pageCacheRef.current.set(p, res.items);
          pageEndCursorRef.current.set(p, res.lastDoc);
          pageHasMoreRef.current.set(p, res.hasMore);
          if (res.usedFallbackOrder) {
            setUsedFallbackOrder(true);
          }

          const discoveredMin = (p - 1) * pageSize + res.items.length + (res.hasMore ? 1 : 0);
          setKnownMinTotal((prev) => Math.max(prev, discoveredMin));

          if (!res.hasMore) {
            setExactTotalCount((p - 1) * pageSize + res.items.length);
            resolvedPage = p;
            break;
          }
          resolvedPage = p;
        }

        if (reqSeq === pageSeqRef.current && startEpoch === epochRef.current) {
          const finalItems = pageCacheRef.current.get(resolvedPage) || [];
          const finalMore = pageHasMoreRef.current.get(resolvedPage) ?? false;
          setCurrentPage(resolvedPage);
          setPageItems(finalItems);
          setCurrentPageHasMore(finalMore);
        }
      } catch (err) {
        if (reqSeq === pageSeqRef.current && startEpoch === epochRef.current) {
          setError(err);
        }
      } finally {
        if (reqSeq === pageSeqRef.current && startEpoch === epochRef.current) {
          setLoadingPage(false);
        }
      }
    },
    [enabled, moduleKey, pageSize, resetKey]
  );

  const refresh = useCallback(() => {
    setEpoch((n) => n + 1);
  }, []);

  return {
    items,
    pageItems,
    currentPage,
    loadingInitial,
    loadingMore,
    loadingPage,
    hasMore,
    currentPageHasMore,
    usedFallbackOrder,
    knownMinTotal,
    exactTotalCount,
    error,
    loadMore,
    goToPage,
    refresh,
  };
}

