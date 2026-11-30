"use client";

import { getUserRegions, type Region } from "@/src/lib/regions";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useAction, useMutation, useQueries, type RequestForQueries } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { newRequestKey } from "@/src/lib/requestKey";
import { BackendUnavailable, backendFailureMessage } from "./BackendUnavailable";

const TOKEN_KEY = "fleetcore-session-token";
// Last-known session user, cached so the app can render (and queue offline
// saves) before the session query resolves — essential for field use offline.
const CACHED_USER_KEY = "fleetcore.cache.sessionUser";

export type AuthUser = {
  _id: string;
  email: string;
  role: "admin" | "regional";
  region: Region | null;
  regions?: Region[];
};

type LoginResult = { ok: boolean; error?: string };

export type RegionFilter = Region | "all";

type AuthContextValue = {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  /** Active region: admins may select all; regional users choose only assigned regions. */
  regionFilter: RegionFilter;
  setRegionFilter: (region: RegionFilter) => void;
};

const AuthContext = createContext<AuthContextValue>({
  user: null,
  token: null,
  loading: true,
  login: async () => ({ ok: false, error: "Auth not ready" }),
  logout: async () => {},
  regionFilter: "all",
  setRegionFilter: () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

/**
 * Stage 4: derive the `region` query arg from the auth state.
 * - admin + filter "all" -> undefined (no server filter)
 * - admin + specific region -> that region
 * - regional -> an assigned region (server validates membership)
 */
export function useRegionArg(): Region | undefined {
  const { user, regionFilter } = useAuth();
  if (user?.role === "regional") return getUserRegions(user).find(region => region === regionFilter) ?? getUserRegions(user)[0];
  if (user?.role !== "admin") return undefined;
  return regionFilter === "all" ? undefined : regionFilter;
}

function readToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function generateToken(): string {
  return newRequestKey();
}

/** Short device label stored on the session so admins can see where sessions are. */
function getDeviceLabel(): string {
  try {
    if (typeof navigator === "undefined") return "Browser";
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod|Android/i.test(ua)) return "Mobile";
    if (/Macintosh|Windows|Linux/i.test(ua)) return "Desktop";
    return "Browser";
  } catch {
    return "Browser";
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [regionFilter, setRegionFilter] = useState<RegionFilter>("all");

  const loginAction = useAction(api.users.login);
  const logoutMutation = useMutation(api.userSessions.logout);

  useEffect(() => {
    // Defer to a microtask so the state updates aren't synchronous inside the effect.
    const t = readToken();
    Promise.resolve().then(() => {
      setToken(t);
      setInitialized(true);
    });
  }, []);

  // useQueries returns server errors as values. Keep them out of the render
  // exception path so a disabled deployment can explain the outage and stop
  // authenticated children from querying with a cached, unverified session.
  const sessionQueries = useMemo(() => {
    const queries: RequestForQueries = {};
    if (token) queries.session = { query: api.userSessions.getSessionUser, args: { token } };
    return queries;
  }, [token]);
  const sessionResult = useQueries(sessionQueries).session as FunctionReturnType<typeof api.userSessions.getSessionUser> | Error | undefined;
  const sessionError = sessionResult instanceof Error ? sessionResult : null;
  const session = sessionResult instanceof Error ? undefined : sessionResult;

  // While the session query is pending (or unreachable because we're offline),
  // fall back to the last-known user so the app shell renders instead of
  // spinning on the splash screen. Once the query resolves, its result wins.
  const [cachedUser, setCachedUser] = useState<AuthUser | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(CACHED_USER_KEY);
      return raw ? (JSON.parse(raw) as AuthUser) : null;
    } catch {
      return null;
    }
  });

  // Write-through / clear as the live session resolves (a resolved null means
  // the session is gone — don't keep serving the cached user). The cached-user
  // state itself is only consulted while the query is pending, so no state
  // update is needed here — the resolved session takes precedence.
  useEffect(() => {
    if (session === undefined) return;
    try {
      if (session.user) {
        window.localStorage.setItem(CACHED_USER_KEY, JSON.stringify(session.user));
      } else {
        window.localStorage.removeItem(CACHED_USER_KEY);
      }
    } catch {
      /* ignore */
    }
  }, [session]);

  const hasToken = !!token;
  const user = hasToken && session === undefined ? cachedUser : (session?.user ?? null);
  const loading = !initialized || (hasToken ? session === undefined && !cachedUser : false);

  const login = useCallback(
    async (email: string, password: string): Promise<LoginResult> => {
      const newToken = generateToken();
      let res: { ok?: boolean; error?: string; user?: AuthUser };
      try {
        res = (await loginAction({
          email,
          password,
          token: newToken,
          device: getDeviceLabel(),
          userAgent: typeof navigator !== "undefined" ? navigator.userAgent : undefined,
        })) as typeof res;
      } catch (error) {
        return { ok: false, error: backendFailureMessage(error) };
      }
      if (res && res.ok && res.user) {
        try {
          window.localStorage.setItem(TOKEN_KEY, newToken);
        } catch {
          /* ignore */
        }
        setToken(newToken);
        return { ok: true };
      }
      return { ok: false, error: res?.error || "Login failed" };
    },
    [loginAction]
  );

  const logout = useCallback(async () => {
    if (token) {
      try {
        await logoutMutation({ token });
      } catch {
        /* ignore */
      }
    }
    try {
      window.localStorage.removeItem(TOKEN_KEY);
      window.localStorage.removeItem(CACHED_USER_KEY);
    } catch {
      /* ignore */
    }
    setToken(null);
    setCachedUser(null);
    setRegionFilter("all");
  }, [token, logoutMutation]);

  // When the signed-in user changes, reset the admin override to "All" (Stage 4).
  const userId = user?._id ?? null;
  useEffect(() => {
    Promise.resolve().then(() => setRegionFilter("all"));
  }, [userId]);

  const allowedRegions = getUserRegions(user);
  const effectiveFilter = user?.role === "regional"
    ? allowedRegions.find(region => region === regionFilter) ?? allowedRegions[0] ?? "all"
    : regionFilter;

  if (sessionError) return <BackendUnavailable error={sessionError} />;

  return (
    <AuthContext.Provider
      value={{ user, token, loading, login, logout, regionFilter: effectiveFilter, setRegionFilter }}
    >
      {children}
    </AuthContext.Provider>
  );
}
