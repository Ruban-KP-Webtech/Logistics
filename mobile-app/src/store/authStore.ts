import type { AdminUser } from "@/api/auth";
import * as authApi from "@/api/auth";
import { ApiError, setUnauthorizedHandler } from "@/api/client";
import { SESSION_MAX_MS } from "@/config/env";
import { registerForPush, unregisterForPush } from "@/lib/push";
import { cancelAllReminders } from "@/lib/reminders";
import {
  clearSession,
  getIsAdmin,
  getLoginTime,
  getToken,
  getUserDetails,
  saveSession,
} from "@/lib/storage";
import { create } from "zustand";

type Status = "loading" | "authenticated" | "guest";

type AuthState = {
  status: Status;
  token: string | null;
  user: AdminUser | null;
  /** MAIN_ADMIN when true, SUB_ADMIN (employee) when false. */
  isAdmin: boolean;
  permissions: Record<string, boolean>;
  error: string | null;
  isSubmitting: boolean;

  hydrate: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<boolean>;
  signOut: (reason?: string) => Promise<void>;
  checkSessionAge: () => Promise<void>;
  /** AuthGuardService: admin → everything; otherwise permissions[module] === true. */
  can: (module: string) => boolean;
  clearError: () => void;
};

const GUEST = {
  status: "guest" as Status,
  token: null,
  user: null,
  isAdmin: false,
  permissions: {},
};

/** Pages every signed-in user may open (auth-guard ALWAYS_ALLOWED). */
const ALWAYS_ALLOWED = ["home", "dashboard", "profile", "notifications"];

function permsOf(user: AdminUser | null): Record<string, boolean> {
  return authApi.parsePermissions(user?.permissions ?? user?.permission);
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: "loading",
  token: null,
  user: null,
  isAdmin: false,
  permissions: {},
  error: null,
  isSubmitting: false,

  hydrate: async () => {
    try {
      const [token, user, isAdmin, loginTime] = await Promise.all([
        getToken(),
        getUserDetails<AdminUser>(),
        getIsAdmin(),
        getLoginTime(),
      ]);

      if (!token || !user) {
        set(GUEST);
        return;
      }

      if (loginTime && Date.now() - loginTime > SESSION_MAX_MS) {
        await clearSession();
        set({ ...GUEST, error: "Session expired after 12 hours" });
        return;
      }

      void registerForPush();
      set({ status: "authenticated", token, user, isAdmin, permissions: permsOf(user) });
    } catch (err) {
      console.warn("[auth] hydrate failed, falling back to guest", err);
      set(GUEST);
    }
  },

  signIn: async (email, password) => {
    set({ isSubmitting: true, error: null });
    try {
      const res = await authApi.login(email, password);
      if (!res?.token) throw new Error(res?.message || "Login succeeded but no token was returned.");

      // login-page.component.ts: const user = response.user || response;
      const user: AdminUser = (res.user ?? (res as AdminUser)) as AdminUser;
      const isAdmin = authApi.normalizeIsAdmin(user?.is_admin);
      await saveSession(user, res.token, isAdmin);

      set({
        status: "authenticated",
        token: res.token,
        user,
        isAdmin,
        permissions: permsOf(user),
        isSubmitting: false,
      });

      void registerForPush();
      return true;
    } catch (err) {
      set({ isSubmitting: false, error: toMessage(err) });
      return false;
    }
  },

  signOut: async (reason) => {
    await unregisterForPush();
    await cancelAllReminders();
    await clearSession();
    set({ ...GUEST, error: reason ?? null });
  },

  checkSessionAge: async () => {
    if (get().status !== "authenticated") return;
    const loginTime = await getLoginTime();
    if (loginTime && Date.now() - loginTime > SESSION_MAX_MS) {
      await get().signOut("Session expired after 12 hours");
    }
  },

  can: (module) => {
    if (ALWAYS_ALLOWED.includes(module)) return true;
    const { isAdmin, permissions } = get();
    return isAdmin || permissions[module] === true;
  },

  clearError: () => set({ error: null }),
}));

function toMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.isNetworkError) return err.message;
    // login-page: "Unauthorized, Invalid Credentials" — the backend's own
    // message ("Employee not found.", "Incorrect password.") is more useful.
    if (err.status === 401) return err.message || "Unauthorized, Invalid Credentials";
    return err.message;
  }
  return err instanceof Error ? err.message : "Request failed";
}

// Any 401 (outside login) drops the session.
setUnauthorizedHandler(() => {
  if (useAuthStore.getState().status !== "authenticated") return;
  void useAuthStore.getState().signOut("Session ended. Please sign in again.");
});
