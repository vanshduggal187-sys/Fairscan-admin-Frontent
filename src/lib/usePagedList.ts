import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "./api";
import type { Page } from "./companies";

/** Rows per page on every list screen. */
export const PAGE_SIZE = 15;

/**
 * A cursor-paged list shown one page at a time (Previous / Next). Page 1 loads on mount and whenever
 * `fetchPage` changes (new filters). The cursor that opened each page is kept, so Previous asks for
 * that page again. Answers that arrive after a newer request started are ignored, so rows of old
 * filters or another page never show. A broken page link (422 INVALID_CURSOR) goes back to page 1.
 */
export function usePagedList<T>(fetchPage: (cursor: string | null) => Promise<Page<T>>) {
  const [items, setItems] = useState<T[]>([]);
  const [page, setPage] = useState(0); // 0-based index of the page shown
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const requestId = useRef(0);
  const cursors = useRef<(string | null)[]>([null]); // cursors.current[i] opens page i

  const show = useCallback(
    (index: number) => {
      const id = ++requestId.current;
      const cursor = cursors.current[index] ?? null;
      setLoading(true);
      setError(null);
      fetchPage(cursor)
        .then((result) => {
          if (id !== requestId.current) return;
          cursors.current = [...cursors.current.slice(0, index + 1), result.next_cursor];
          setItems(result.items);
          setNextCursor(result.next_cursor);
          setPage(index);
        })
        .catch((e) => {
          if (id !== requestId.current) return;
          const failure = toApiError(e);
          if (failure.code === "INVALID_CURSOR" && index > 0) {
            cursors.current = [null]; // the list changed under the page links: start again
            show(0);
            return;
          }
          setItems([]);
          setNextCursor(null);
          setPage(index);
          setError(failure);
        })
        .finally(() => id === requestId.current && setLoading(false));
    },
    [fetchPage],
  );

  const reload = useCallback(() => {
    cursors.current = [null];
    show(0);
  }, [show]);

  useEffect(() => {
    reload();
    return () => {
      requestId.current++; // filters changed or the page closed: drop answers still on the way
    };
  }, [reload]);

  const next = useCallback(() => {
    if (nextCursor !== null) show(page + 1);
  }, [nextCursor, page, show]);
  const prev = useCallback(() => {
    if (page > 0) show(page - 1);
  }, [page, show]);
  const retry = useCallback(() => show(page), [page, show]);

  return {
    items,
    loading,
    error,
    /** 1-based, for display. */
    page: page + 1,
    hasPrev: page > 0,
    hasNext: nextCursor !== null,
    next,
    prev,
    /** Back to page 1 (Refresh, new filters). */
    reload,
    /** The same page again, after an error. */
    retry,
  };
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
