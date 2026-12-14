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
  const [loadingInitial, setLoadingInitial] = useState<boolean>(Boolean(enabled));
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [error, setError] = useState<unknown>(null);
  const [epoch, setEpoch] = useState<number>(0);

  const cursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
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
    cursorRef.current = null;
    setLoadingInitial(true);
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
        if (!active) return;
        cursorRef.current = res.lastDoc;
        setItems(res.items);
        setHasMore(res.hasMore);
        setLoadingInitial(false);
      })
      .catch((err) => {
        if (!active) return;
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

  const refresh = useCallback(() => {
    setEpoch((n) => n + 1);
  }, []);

  return {
    items,
    loadingInitial,
    loadingMore,
    hasMore,
    error,
    loadMore,
    refresh,
  };
}
