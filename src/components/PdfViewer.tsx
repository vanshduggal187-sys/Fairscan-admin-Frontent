import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, ExternalLink, FileText, Printer, X } from "lucide-react";
import { Button } from "./ui";

/**
 * Full-screen PDF preview with Print and Download. The PDF is shown by the browser's own viewer in an
 * iframe (a same-origin blob: URL), so Print sends exactly the PDF pages to the printer, not this page.
 */
export function PdfViewer({ blob, filename, onDownload, onClose }: { blob: Blob; filename: string; onDownload: () => void; onClose: () => void }) {
  const titleId = useId();
  const frame = useRef<HTMLIFrameElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);

  function print() {
    const win = frame.current?.contentWindow;
    try {
      if (!win) throw new Error("no frame");
      win.focus();
      win.print();
    } catch {
      // Some browsers (mostly mobile) can't print a PDF inside a frame: open it on its own, where the viewer can.
      if (url) window.open(url, "_blank", "noopener");
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col bg-ink/80 sm:p-4" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="flex flex-wrap items-center justify-between gap-3 bg-surface px-4 py-3 sm:rounded-t-2xl sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-danger-bg text-danger">
            <FileText className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 id={titleId} className="truncate text-sm font-bold text-text">
              {filename}
            </h2>
            <p className="text-xs text-text-muted">Print at 100% (actual size), not "fit to page", so the QR codes keep their size</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="brand" size="sm" onClick={print} disabled={!loaded}>
            <Printer className="h-4 w-4" /> Print
          </Button>
          <Button variant="outline" size="sm" onClick={onDownload}>
            <Download className="h-4 w-4" /> Download PDF
          </Button>
          {url && (
            <a
              href={url}
              target="_blank"
              rel="noopener"
              className="hidden items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold text-text-muted hover:bg-surface-muted hover:text-text sm:inline-flex"
            >
              <ExternalLink className="h-4 w-4" /> Open in new tab
            </a>
          )}
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-lg p-1.5 text-text-muted hover:bg-surface-muted hover:text-text">
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>
      <div className="relative flex-1 bg-surface-muted sm:rounded-b-2xl sm:overflow-hidden">
        {!loaded && <p className="absolute inset-0 flex items-center justify-center text-sm text-text-muted">Opening the PDF...</p>}
        {url && <iframe ref={frame} src={url} title={filename} onLoad={() => setLoaded(true)} className="relative h-full w-full border-0" />}
      </div>
      <p className="bg-surface px-4 py-2 text-center text-[11px] text-text-muted sm:hidden">
        If the PDF doesn't show on this phone, tap Download PDF and open it from your downloads.
      </p>
    </div>,
    document.body,
  );
}
