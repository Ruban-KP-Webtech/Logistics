import { api } from "@/api/client";

/** Employee row returned by login-admin (password fields are stripped). */
export type AdminUser = {
  id?: number;
  code?: string;
  firstname?: string;
  lastname?: string;
  email?: string;
  phone?: string;
  role?: string;
  image?: string;
  path?: string;
  status?: number | string;
  is_admin?: boolean | number | string;
  permissions?: string | Record<string, boolean>;
  permission?: string | Record<string, boolean>;
  loginType?: string;
  [key: string]: unknown;
};

export type LoginResponse = {
  status?: number;
  message?: string;
  user?: AdminUser;
  token?: string;
};

/** POST {authurl}login-admin — email OR phone in `email`. */
export function login(email: string, password: string) {
  return api.postAuth<LoginResponse>("login-admin", { email, password });
}

/**
 * POST {authurl}auth/password/forgot. The web calls "password/forgot", which
 * the backend does not have (404); this is the route the backend defines.
 */
export function forgotPassword(email: string) {
  return api.callAuth("auth/password/forgot", { email: email.trim() });
}

/** POST {authurl}auth/password/reset { token, password }. */
export function resetPassword(token: string, password: string) {
  return api.callAuth("auth/password/reset", { token, password });
}

/** POST {authurl}auth/password/change { old_password, new_password } (signed in). */
export function changePassword(oldPassword: string, newPassword: string) {
  return api.callAuth("auth/password/change", {
    old_password: oldPassword,
    new_password: newPassword,
  });
}

/** Same rule as backend config/passport.js `strongPassword`. */
export const STRONG_PASSWORD = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
export const STRONG_PASSWORD_HINT =
  "At least 8 characters with an uppercase letter, a lowercase letter, a digit and one of @$!%*?&.";

/** is_admin arrives as 1 | "1" | true. */
export function normalizeIsAdmin(value: unknown): boolean {
  return value === "1" || value === 1 || value === true;
}

/** permissions arrive as a JSON string most of the time. */
export function parsePermissions(value: unknown): Record<string, boolean> {
  try {
    if (typeof value === "string") return JSON.parse(value || "{}") ?? {};
    return (value as Record<string, boolean>) ?? {};
  } catch {
    return {};
  }
}

/** Pull the token out of a pasted reset link (…/reset-password?token=XYZ) or return the raw token. */
export function extractResetToken(input: string): string {
  const s = input.trim();
  const m = s.match(/[?&]token=([^&#\s]+)/);
  if (m) {
    try {
      return decodeURIComponent(m[1]);
    } catch {
      return m[1];
    }
  }
  return s;
}
