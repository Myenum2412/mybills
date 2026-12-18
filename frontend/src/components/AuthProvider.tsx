"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { api, ApiError } from "@/lib/api";
import type { AuthPayload } from "@/lib/types";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  status: AuthStatus;
  auth: AuthPayload | null;
  login: (email: string, password: string) => Promise<AuthPayload>;
  logout: () => Promise<void>;
  switchOrg: (orgId: number) => Promise<AuthPayload>;
  createOrg: (name: string) => Promise<AuthPayload>;
  refreshAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [auth, setAuth] = useState<AuthPayload | null>(null);

  const adopt = useCallback((payload: AuthPayload) => {
    setAuth(payload);
    setStatus("authenticated");
  }, []);

  const clearSession = useCallback(() => {
    setAuth(null);
    setStatus("unauthenticated");
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const payload = await api.auth.login(email, password);
      adopt(payload);
      return payload;
    },
    [adopt],
  );

  const logout = useCallback(async () => {
    try {
      await api.auth.logout();
    } catch {
      // Signing out locally still wins if the API is unreachable.
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const switchOrg = useCallback(
    async (orgId: number) => {
      const payload = await api.auth.switchOrg(orgId);
      adopt(payload);
      return payload;
    },
    [adopt],
  );

  const createOrg = useCallback(
    async (name: string) => {
      const payload = await api.orgs.create(name);
      adopt(payload);
      return payload;
    },
    [adopt],
  );

  const refreshAuth = useCallback(async () => {
    try {
      const payload = await api.auth.me();
      adopt(payload);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearSession();
      }
    }
  }, [adopt, clearSession]);

  // Restore the session from the HttpOnly cookie on first load.
  useEffect(() => {
    let cancelled = false;
    api.auth
      .me()
      .then((payload) => {
        if (!cancelled) adopt(payload);
      })
      .catch(() => {
        if (!cancelled) clearSession();
      });
    return () => {
      cancelled = true;
    };
  }, [adopt, clearSession]);

  // Any protected API call that comes back 401 ends the local session; the
  // shell then redirects to /login.
  useEffect(() => {
    const onUnauthorized = () => clearSession();
    window.addEventListener("mybills:unauthorized", onUnauthorized);
    return () =>
      window.removeEventListener("mybills:unauthorized", onUnauthorized);
  }, [clearSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      auth,
      login,
      logout,
      switchOrg,
      createOrg,
      refreshAuth,
    }),
    [status, auth, login, logout, switchOrg, createOrg, refreshAuth],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
