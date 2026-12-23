import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ApiError, apiFetch, type ResponseMode } from "./api";

export interface AdminProfile {
  platform_admin_id: string;
  first_name: string | null;
  last_name: string | null;
  email: string;
  phone_number: string | null;
  role: string;
  status: string;
  created_at: string;
}

interface TokenResponse {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
  refresh_expires_at: string;
  admin: AdminProfile;
}

interface Session {
  accessToken: string;
  accessExpiresAt: number; // ms epoch
  refreshToken: string;
  refreshExpiresAt: number; // ms epoch
  admin: AdminProfile;
}

export interface SignupInput {
  first_name: string;
  last_name: string;
  phone_number: string;
  email: string;
  password: string;
}

interface AuthContextValue {
  admin: AdminProfile | null;
  /** When this sign-in ends (ms epoch): refreshing the access token does not extend it. */
  sessionEndsAt: number | null;
  /** True after the session ended on its own (expired or revoked), until the next login. */
  expired: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (input: SignupInput) => Promise<AdminProfile>;
  logout: () => Promise<void>;
  /** fetch with the access token, refreshing it when needed. Ends the session on a final 401. */
  authFetch: <T>(path: string, init?: RequestInit, mode?: ResponseMode) => Promise<T>;
}

const STORAGE_KEY = "fairscans.admin.session";
const REFRESH_EARLY_MS = 30_000; // refresh this long before the access token expires
const REFRESH_LOCK = "fairscans.admin.refresh"; // Web Locks name shared by every tab
/** Error code for "the session was signed out or replaced while this request ran": never ends a session. */
const SESSION_CHANGED = "SESSION_CHANGED";

function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as Session;
    return session.refreshExpiresAt > Date.now() ? session : null;
  } catch {
    return null;
  }
}

function writeSession(session: Session | null) {
  if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  else localStorage.removeItem(STORAGE_KEY);
}

function toSession(tokens: TokenResponse): Session {
  return {
    accessToken: tokens.access_token,
    accessExpiresAt: Date.now() + tokens.expires_in * 1000,
    refreshToken: tokens.refresh_token,
    refreshExpiresAt: new Date(tokens.refresh_expires_at).getTime(),
    admin: tokens.admin,
  };
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<Session | null>(readSession);
  const [expired, setExpired] = useState(false);
  const sessionRef = useRef(session);
  const refreshing = useRef<Promise<Session> | null>(null);

  const setSession = useCallback((next: Session | null) => {
    sessionRef.current = next;
    writeSession(next);
    setSessionState(next);
  }, []);

  // Keep tabs in step: a login, refresh or logout in one tab applies to all of them.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      const next = readSession();
      sessionRef.current = next;
      setSessionState(next);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  /** Ends the session after the server rejected `used`, unless it was already replaced
   *  (signed out here, or a newer session from a refresh or login in another tab). */
  const endSessionIfCurrent = useCallback(
    (used: Session) => {
      if (sessionRef.current?.refreshToken !== used.refreshToken) return;
      setSession(null);
      setExpired(true);
    },
    [setSession],
  );

  /** Uses a session another tab stored after rotating `started`'s refresh token, if there is one. */
  const adoptNewerSession = useCallback((started: Session): Session | null => {
    const stored = readSession();
    if (!stored || stored.refreshToken === started.refreshToken) return null;
    sessionRef.current = stored;
    setSessionState(stored);
    return stored;
  }, []);

  const refresh = useCallback((): Promise<Session> => {
    if (refreshing.current) return refreshing.current;
    const started = sessionRef.current;
    if (!started) return Promise.reject(new ApiError(401, SESSION_CHANGED, "Please sign in."));

    const run = async (): Promise<Session> => {
      // Each refresh token works once. Another tab may have rotated it while this one waited
      // for the lock: use its result instead of spending the old token.
      const adopted = adoptNewerSession(started);
      if (adopted) return adopted;
      try {
        const tokens = await apiFetch<TokenResponse>("/admin/auth/refresh", {
          method: "POST",
          body: JSON.stringify({ refresh_token: started.refreshToken }),
        });
        const next = toSession(tokens);
        if (sessionRef.current?.refreshToken !== started.refreshToken) {
          // Signed out (or in again) while the call ran: drop the result, and end the server
          // session these new tokens belong to, since the logout sent the old, rotated token.
          void apiFetch("/admin/auth/logout", {
            method: "POST",
            body: JSON.stringify({ refresh_token: next.refreshToken }),
          }).catch(() => undefined);
          throw new ApiError(401, SESSION_CHANGED, "Your session changed. Please try again.");
        }
        setSession(next);
        return next;
      } catch (error) {
        // A 401 can also mean another tab spent the token first: take its session if it stored one.
        if (error instanceof ApiError && error.status === 401 && error.code !== SESSION_CHANGED) {
          const late = adoptNewerSession(started);
          if (late) return late;
        }
        throw error;
      }
    };

    // Serialize refreshes across tabs, so two tabs never send the same single-use token.
    const locked = "locks" in navigator ? navigator.locks.request(REFRESH_LOCK, run) : run();
    refreshing.current = locked.finally(() => {
      refreshing.current = null;
    });
    return refreshing.current;
  }, [adoptNewerSession, setSession]);

  const authFetch = useCallback(
    async <T,>(path: string, init: RequestInit = {}, mode: ResponseMode = "json"): Promise<T> => {
      const withToken = (token: string): RequestInit => {
        const headers = new Headers(init.headers);
        headers.set("Authorization", `Bearer ${token}`);
        return { ...init, headers };
      };

      let current = sessionRef.current;
      if (!current) throw new ApiError(401, SESSION_CHANGED, "Your session has ended. Please sign in again.");
      try {
        if (current.accessExpiresAt - REFRESH_EARLY_MS <= Date.now()) current = await refresh();
        return await apiFetch<T>(path, withToken(current.accessToken), mode);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401 || error.code === SESSION_CHANGED) throw error;
      }
      // 401: the access token was rejected. Refresh once and retry; a second 401 ends the session.
      try {
        current = await refresh();
        return await apiFetch<T>(path, withToken(current.accessToken), mode);
      } catch (error) {
        if (error instanceof ApiError && error.status === 401 && error.code !== SESSION_CHANGED) endSessionIfCurrent(current);
        throw error;
      }
    },
    [endSessionIfCurrent, refresh],
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const tokens = await apiFetch<TokenResponse>("/admin/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setExpired(false);
      setSession(toSession(tokens));
    },
    [setSession],
  );

  const signup = useCallback(
    (input: SignupInput) => apiFetch<AdminProfile>("/admin/auth/signup", { method: "POST", body: JSON.stringify(input) }),
    [],
  );

  const logout = useCallback(async () => {
    const current = sessionRef.current;
    setSession(null);
    setExpired(false);
    if (current) {
      // Ends the session on the server too. The local session is already gone, so a failure here is harmless.
      await apiFetch("/admin/auth/logout", {
        method: "POST",
        body: JSON.stringify({ refresh_token: current.refreshToken }),
      }).catch(() => undefined);
    }
  }, [setSession]);

  const value = useMemo<AuthContextValue>(
    () => ({ admin: session?.admin ?? null, sessionEndsAt: session?.refreshExpiresAt ?? null, expired, login, signup, logout, authFetch }),
    [session, expired, login, signup, logout, authFetch],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}

export function adminDisplayName(admin: AdminProfile): string {
  const name = [admin.first_name, admin.last_name].filter(Boolean).join(" ").trim();
  return name || admin.email;
}

export function adminInitials(admin: AdminProfile): string {
  const parts = adminDisplayName(admin).split(/[\s@.]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "A";
}

export function roleLabel(role: string): string {
  return role
    .toLowerCase()
    .split("_")
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(" ");
}

/** Roles the data model allows to onboard customers, create products / batches and generate labels. */
export const MANAGE_ROLES = ["SUPER_ADMIN", "OPERATIONS"];

export function canManage(admin: AdminProfile | null): boolean {
  return !!admin && MANAGE_ROLES.includes(admin.role);
}
