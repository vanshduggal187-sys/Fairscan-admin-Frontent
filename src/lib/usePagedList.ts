import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "./api";
import type { Page } from "./companies";

/**
 * A cursor-paged list: first page on mount and whenever `fetchPage` changes (new filters),
 * "Load more" for the next page. Answers that arrive after a newer load started are ignored, and
 * the list is cleared when a load starts, so rows and cursors of old filters never mix with new ones.
 */
export function usePagedList<T>(fetchPage: (cursor: string | null) => Promise<Page<T>>) {
  const [items, setItems] = useState<T[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const requestId = useRef(0);

  const reload = useCallback(() => {
    const id = ++requestId.current;
    setLoading(true);
    setLoadingMore(false);
    setError(null);
    setItems([]);
    setCursor(null);
    fetchPage(null)
      .then((page) => {
        if (id !== requestId.current) return;
        setItems(page.items);
        setCursor(page.next_cursor);
      })
      .catch((e) => id === requestId.current && setError(toApiError(e)))
      .finally(() => id === requestId.current && setLoading(false));
  }, [fetchPage]);

  useEffect(() => {
    reload();
    return () => {
      requestId.current++; // filters changed or the page closed: drop answers still on the way
    };
  }, [reload]);

  const loadMore = useCallback(async () => {
    if (!cursor) return;
    const id = requestId.current;
    setLoadingMore(true);
    try {
      const page = await fetchPage(cursor);
      if (id !== requestId.current) return;
      setItems((prev) => [...prev, ...page.items]);
      setCursor(page.next_cursor);
    } catch (e) {
      if (id !== requestId.current) return;
      const error = toApiError(e);
      if (error.code === "INVALID_CURSOR") reload(); // a broken page link: start again from page 1
      else setError(error);
    } finally {
      if (id === requestId.current) setLoadingMore(false);
    }
  }, [cursor, fetchPage, reload]);

  return { items, loading, loadingMore, error, hasMore: cursor !== null, loadMore, reload };
}

export function toApiError(e: unknown): ApiError {
  return e instanceof ApiError ? e : new ApiError(0, "UNKNOWN", "Something went wrong. Please try again.");
}

/** True once `active` has lasted `delayMs`: time to say the sleeping server is waking up. */
export function useSlowHint(active: boolean, delayMs = 4000): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!active) return;
    const timer = setTimeout(() => setSlow(true), delayMs);
    return () => clearTimeout(timer);
  }, [active, delayMs]);
  return slow;
}

/** `value`, updated only after it has stopped changing for `delayMs` (for search boxes). */
export function useDebounced<T>(value: T, delayMs = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}
