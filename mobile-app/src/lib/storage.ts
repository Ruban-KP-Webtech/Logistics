import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

// Mirrors the web's localStorage keys: token, stmuser, is_admin, accountType.
const KEYS = {
  token: "logistics.token",
  user: "logistics.stmuser",
  isAdmin: "logistics.isAdmin",
  loginTime: "logistics.loginTime",
  themeMode: "logistics.themeMode",
  readNotifications: "logistics.readNotifications",
  reminderIds: "logistics.reminderIds",
} as const;

const isWeb = Platform.OS === "web";

async function setItem(key: string, value: string): Promise<void> {
  if (isWeb) {
    localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

/** Never throws. A missing or unreadable key is just null. */
async function getItem(key: string): Promise<string | null> {
  try {
    if (isWeb) return localStorage.getItem(key);
    return await SecureStore.getItemAsync(key);
  } catch (err) {
    console.warn(`[storage] read failed for ${key}`, err);
    return null;
  }
}

async function removeItem(key: string): Promise<void> {
  try {
    if (isWeb) {
      localStorage.removeItem(key);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  } catch (err) {
    console.warn(`[storage] delete failed for ${key}`, err);
  }
}

export async function getToken(): Promise<string | null> {
  return getItem(KEYS.token);
}

export async function getUserDetails<T = any>(): Promise<T | null> {
  const raw = await getItem(KEYS.user);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null; // corrupt JSON — treat as no user
  }
}

export async function getIsAdmin(): Promise<boolean> {
  return (await getItem(KEYS.isAdmin)) === "true";
}

export async function getLoginTime(): Promise<number> {
  const raw = await getItem(KEYS.loginTime);
  const n = raw ? Number(raw) : 0;
  return Number.isFinite(n) ? n : 0;
}

export async function saveSession(
  user: any,
  token: string,
  isAdmin: boolean,
): Promise<void> {
  await Promise.all([
    setItem(KEYS.token, token),
    setItem(KEYS.user, JSON.stringify(user)),
    setItem(KEYS.isAdmin, String(isAdmin)),
    setItem(KEYS.loginTime, String(Date.now())),
  ]);
}

/**
 * Signing out clears the session, but not the theme — the chosen appearance
 * is a device preference, not part of the login.
 */
export async function clearSession(): Promise<void> {
  const sessionKeys = [KEYS.token, KEYS.user, KEYS.isAdmin, KEYS.loginTime];
  await Promise.all(sessionKeys.map(removeItem));
}

/* ---------------- appearance ---------------- */

export type StoredThemeMode = "system" | "light" | "dark";

export async function getThemeMode(): Promise<StoredThemeMode | null> {
  const raw = await getItem(KEYS.themeMode);
  return raw === "light" || raw === "dark" || raw === "system" ? raw : null;
}

export async function saveThemeMode(mode: StoredThemeMode): Promise<void> {
  try {
    await setItem(KEYS.themeMode, mode);
  } catch (err) {
    console.warn("[storage] could not save the theme", err);
  }
}

/* ---------------- local notification state ---------------- */

/** Ids of in-app notifications the user has already opened. */
export async function getReadNotificationIds(): Promise<string[]> {
  const raw = await getItem(KEYS.readNotifications);
  try {
    const x = raw ? JSON.parse(raw) : [];
    return Array.isArray(x) ? x : [];
  } catch {
    return [];
  }
}

export async function saveReadNotificationIds(ids: string[]): Promise<void> {
  // Keep the newest 500 — older ids are for reminders long gone.
  await setItem(KEYS.readNotifications, JSON.stringify(ids.slice(-500)));
}
