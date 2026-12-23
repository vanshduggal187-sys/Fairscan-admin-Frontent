import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./ui";

/**
 * Previous / Next under a table, with the page number and the rows shown ("Rows 16–30").
 * The API pages by cursor and sends no total, so there is no "of N" and no jump to a page number.
 */
export function Pagination({
  page,
  pageSize,
  count,
  hasPrev,
  hasNext,
  loading,
  onPrev,
  onNext,
  noun = "rows",
}: {
  /** 1-based */
  page: number;
  pageSize: number;
  /** Rows on this page. */
  count: number;
  hasPrev: boolean;
  hasNext: boolean;
  loading: boolean;
  onPrev: () => void;
  onNext: () => void;
  noun?: string;
}) {
  if (!hasPrev && !hasNext && count === 0) return null;
  const first = (page - 1) * pageSize + 1;
  return (
    <nav aria-label="Pages" className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
      <p className="text-xs text-text-muted" aria-live="polite">
        {loading ? "Loading..." : count > 0 ? `${noun[0].toUpperCase()}${noun.slice(1)} ${first}–${first + count - 1}` : `No ${noun} on this page`}
      </p>
      {(hasPrev || hasNext) && (
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={onPrev} disabled={!hasPrev || loading} aria-label="Previous page">
            <ChevronLeft className="h-4 w-4" /> Previous
          </Button>
          <span className="min-w-16 text-center text-xs font-semibold text-text" aria-current="page">
            Page {page}
          </span>
          <Button size="sm" variant="outline" onClick={onNext} disabled={!hasNext || loading} aria-label="Next page">
            Next <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </nav>
  );
}
