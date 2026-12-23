import { useEffect, useState } from "react";

/**
 * Loads one thing when `load` changes. An error is thrown during render, so the nearest
 * ErrorBoundary shows it; its "Try again" mounts the component again, which loads again.
 */
export function useResource<T>(load: () => Promise<T>): T | undefined {
  const [state, setState] = useState<{ load: () => Promise<T>; data?: T; error?: unknown }>({ load });

  useEffect(() => {
    let live = true;
    setState({ load });
    load().then(
      (data) => live && setState({ load, data }),
      (error) => live && setState({ load, error: error ?? new Error("Unknown error") }),
    );
    return () => {
      live = false;
    };
  }, [load]);

  if (state.load !== load) return undefined; // a new load started: never show the old answer
  if (state.error) throw state.error;
  return state.data;
}
