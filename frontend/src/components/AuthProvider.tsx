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
import { seedDemoDataForOrg } from "@/lib/demo-seed";
import type { AuthPayload, LoginResponse } from "@/lib/types";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  status: AuthStatus;
  auth: AuthPayload | null;
  login: (
    email: string,
    password: string,
    rememberMe?: boolean,
  ) => Promise<LoginResponse>;
  adoptAuth: (payload: AuthPayload) => void;
  logout: () => Promise<void>;
  switchOrg: (orgId: number) => Promise<AuthPayload>;
  createOrg: (name: string) => Promise<AuthPayload>;
  refreshAuth: () => Promise<void>;
  canManageUsers: boolean;
  canManageRoles: boolean;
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
    seedDemoDataForOrg(payload.user.email, payload.activeOrgId);
    setAuth(payload);
    setStatus("authenticated");
  }, []);

  const clearSession = useCallback(() => {
    setAuth(null);
    setStatus("unauthenticated");
  }, []);

  const login = useCallback(
    async (email: string, password: string, rememberMe = true) => {
      const response = await api.auth.login(email, password, rememberMe);
      if ("user" in response) {
        adopt(response);
      }
      return response;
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
        try {
          const refreshed = await api.auth.refresh();
          adopt(refreshed);
        } catch {
          clearSession();
        }
      }
    }
  }, [adopt, clearSession]);

  // Restore session from HttpOnly cookie; fall back once to refresh token cookie.
  useEffect(() => {
    let cancelled = false;
    api.auth
      .me()
      .then((payload) => {
        if (!cancelled) adopt(payload);
      })
      .catch(async () => {
        if (cancelled) return;
        try {
          const refreshed = await api.auth.refresh();
          if (!cancelled) adopt(refreshed);
        } catch {
          if (!cancelled) clearSession();
        }
      });
    return () => {
      cancelled = true;
    };
  }, [adopt, clearSession]);

  // Any protected API call that comes back 401 (after refresh failed) ends the local session.
  useEffect(() => {
    const onUnauthorized = () => clearSession();
    window.addEventListener("mybills:unauthorized", onUnauthorized);
    return () =>
      window.removeEventListener("mybills:unauthorized", onUnauthorized);
  }, [clearSession]);

  const activeOrg =
    auth?.organizations.find((org) => org.id === auth.activeOrgId) ??
    auth?.organizations[0] ??
    null;

  const canManageUsers = Boolean(
    auth?.permissions?.canManageUsers ??
      (activeOrg?.role === "owner" ||
        activeOrg?.role === "general_admin" ||
        activeOrg?.role === "admin"),
  );
  const canManageRoles = Boolean(
    auth?.permissions?.canManageRoles ??
      (activeOrg?.role === "owner" || activeOrg?.role === "general_admin"),
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      auth,
      login,
      adoptAuth: adopt,
      logout,
      switchOrg,
      createOrg,
      refreshAuth,
      canManageUsers,
      canManageRoles,
    }),
    [
      status,
      auth,
      login,
      adopt,
      logout,
      switchOrg,
      createOrg,
      refreshAuth,
      canManageUsers,
      canManageRoles,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
