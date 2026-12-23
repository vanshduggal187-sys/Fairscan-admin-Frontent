import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from "react";
import clsx from "clsx";
import { AlertTriangle, Lock, RefreshCw, SearchX, WifiOff } from "lucide-react";
import { ApiError } from "../lib/api";
import { Button } from "./ui";

export interface FallbackProps {
  error: unknown;
  reset: () => void;
}

interface Props {
  children: ReactNode;
  /** When any of these change (new filters, another page), a shown error is cleared and the children mount again. */
  resetKeys?: unknown[];
  /** "page" for a route or a section, "inline" for a small control such as a filter dropdown. */
  size?: "page" | "inline";
  /** What failed, for the generic message: "the scan list", "this scan". */
  what?: string;
  /** Custom fallback; the default one knows the API's error codes. */
  fallback?: (props: FallbackProps) => ReactNode;
}

interface State {
  error: unknown;
  failed: boolean;
}

/**
 * Catches any error thrown while rendering its children: a bug in a component, or an API error a
 * component throws on purpose (`if (error) throw error`) because it has nothing else to show.
 * "Try again" mounts the children again, so they load their data again.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, failed: false };

  static getDerivedStateFromError(error: unknown): State {
    return { error, failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    if (!(error instanceof ApiError)) console.error("Render error caught by ErrorBoundary:", error, info.componentStack);
  }

  componentDidUpdate(previous: Props) {
    if (this.state.failed && changed(previous.resetKeys, this.props.resetKeys)) this.reset();
  }

  reset = () => this.setState({ error: null, failed: false });

  render() {
    if (!this.state.failed) return this.props.children;
    const props = { error: this.state.error, reset: this.reset };
    if (this.props.fallback) return this.props.fallback(props);
    return <ErrorFallback {...props} size={this.props.size} what={this.props.what} />;
  }
}

function changed(a: unknown[] = [], b: unknown[] = []) {
  return a.length !== b.length || a.some((value, i) => !Object.is(value, b[i]));
}

interface Explained {
  title: string;
  message: string;
  icon: typeof AlertTriangle;
  /** False when trying again cannot help (no permission, nothing found). */
  retry: boolean;
  /** Seconds to wait before trying again (Retry-After). */
  wait: number | null;
}

/** What an error means for the admin, by HTTP status and error.code. */
export function explainError(error: unknown, what = "this section"): Explained {
  if (!(error instanceof ApiError)) {
    return {
      title: "Something went wrong",
      message: `We couldn't show ${what}. Try again, or reload the page if it keeps happening.`,
      icon: AlertTriangle,
      retry: true,
      wait: null,
    };
  }
  const { status, code, message, retryAfter } = error;
  if (status === 0 && code !== "NETWORK_ERROR")
    return { title: "Something went wrong", message, icon: AlertTriangle, retry: true, wait: null };
  if (status === 0) return { title: "No connection", message, icon: WifiOff, retry: true, wait: null };
  if (status === 401) return { title: "Session ended", message: "Your session has ended. Please sign in again.", icon: Lock, retry: false, wait: null };
  if (status === 403) return { title: "Not allowed", message, icon: Lock, retry: false, wait: null };
  if (code === "SCAN_NOT_FOUND") return { title: "Scan not found", message, icon: SearchX, retry: false, wait: null };
  if (status === 404 && code !== "NOT_FOUND") return { title: "Not found", message, icon: SearchX, retry: false, wait: null };
  if (status === 404 || status === 405)
    return { title: "Not available", message: "The server doesn't offer this yet. Deploy the latest backend and try again.", icon: AlertTriangle, retry: true, wait: null };
  if (status === 422 && code === "INVALID_CURSOR")
    return { title: "The list changed", message: "The page link no longer works. Load the list again from the first page.", icon: RefreshCw, retry: true, wait: null };
  if (status === 422) return { title: "Can't load this", message, icon: AlertTriangle, retry: false, wait: null };
  if (status === 429 || status === 503) return { title: "Server busy", message, icon: AlertTriangle, retry: true, wait: retryAfter };
  return { title: "Server error", message: "The server ran into a problem. Please try again in a moment.", icon: AlertTriangle, retry: true, wait: retryAfter };
}

/** The default fallback. A Retry-After wait counts down and then tries again by itself. */
export function ErrorFallback({ error, reset, size = "page", what }: FallbackProps & { size?: "page" | "inline"; what?: string }) {
  const info = explainError(error, what);
  const [left, setLeft] = useState(info.wait ?? 0);

  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => (left === 1 ? reset() : setLeft(left - 1)), 1000);
    return () => clearTimeout(timer);
  }, [left, reset]);

  const message = left > 0 ? `${info.message} Trying again in ${left} second${left === 1 ? "" : "s"}.` : info.message;
  const Icon = info.icon;

  if (size === "inline") {
    return (
      <span role="alert" className="inline-flex items-center gap-2 text-xs text-danger">
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <span>{info.title}</span>
        {info.retry && (
          <button type="button" onClick={reset} className="font-semibold underline hover:no-underline">
            Retry
          </button>
        )}
      </span>
    );
  }

  return (
    <div role="alert" className={clsx("flex flex-col items-center gap-2 px-4 py-12 text-center")}>
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-danger-bg text-danger">
        <Icon className="h-5 w-5" />
      </span>
      <p className="text-sm font-semibold text-text">{info.title}</p>
      <p className="max-w-md text-sm text-text-muted">{message}</p>
      {info.retry && (
        <Button variant="outline" size="sm" className="mt-2" onClick={reset}>
          <RefreshCw className="h-3.5 w-3.5" /> {left > 0 ? "Try now" : "Try again"}
        </Button>
      )}
    </div>
  );
}

/** Last line of defence around the whole app: a crash outside any page still shows a way out. */
export function AppCrash({ error }: FallbackProps) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-bg p-6">
      <div className="max-w-md rounded-2xl border border-border bg-surface p-8 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-danger" />
        <h1 className="mt-3 text-lg font-bold text-text">FairScans admin stopped working</h1>
        <p className="mt-2 text-sm text-text-muted">
          {error instanceof ApiError ? error.message : "An unexpected error happened. Reload the page to continue."}
        </p>
        <Button className="mt-5" onClick={() => window.location.reload()}>
          Reload page
        </Button>
      </div>
    </div>
  );
}
