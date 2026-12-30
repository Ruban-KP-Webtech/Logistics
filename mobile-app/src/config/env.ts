import Constants from "expo-constants";

/**
 * From admin/src/environments/environment.ts. Keep the trailing slash.
 * Production = the hosted API; local = the Express server on port 2821.
 */
const PROD_BASE_URL = "https://blue-termite-823409.hostingersite.com/n1/";
const PROD_AUTH_URL = "https://blue-termite-823409.hostingersite.com/n1/api/";

const LOCAL_BASE_URL = "http://localhost:2821/n1/";
const LOCAL_AUTH_URL = "http://localhost:2821/n1/api/";

/** Port the local backend (backend/index.js, PORT in .env) listens on. */
const DEV_PORT = 2821;

/** Flip true to point a dev build at the hosted API instead of your laptop. */
const USE_PROD_API_IN_DEV = false;

/**
 * A phone cannot reach "localhost" — that is the phone itself. In Expo Go the
 * laptop's LAN IP is known (it served the bundle), so dev builds swap
 * localhost for it automatically. Set this only if auto-detection fails
 * (e.g. tunnel mode), e.g. "192.168.1.5".
 */
const MANUAL_LAN_IP: string | null = null;

function getDevLanHost(): string | null {
  const hostUri =
    (Constants.expoConfig as any)?.hostUri ??
    (Constants as any).expoGoConfig?.debuggerHost ??
    null;
  if (typeof hostUri !== "string") return null;
  const host = hostUri.split(":")[0];
  if (!host || host === "localhost" || host === "127.0.0.1") return null;
  return host;
}

function withHost(url: string, host: string): string {
  return url.replace(/^https?:\/\/[^/]+/, `http://${host}:${DEV_PORT}`);
}

function resolve(): { base: string; auth: string } {
  if (!__DEV__ || USE_PROD_API_IN_DEV) {
    return { base: PROD_BASE_URL, auth: PROD_AUTH_URL };
  }
  const host = MANUAL_LAN_IP ?? getDevLanHost();
  if (!host) return { base: LOCAL_BASE_URL, auth: LOCAL_AUTH_URL }; // web / simulator
  return { base: withHost(LOCAL_BASE_URL, host), auth: withHost(LOCAL_AUTH_URL, host) };
}

const urls = resolve();

export const BASE_URL = urls.base;
export const AUTH_URL = urls.auth;

export const REQUEST_TIMEOUT_MS = 20_000;

/** Hard cap on a session, checked on hydrate and on return to foreground. */
export const SESSION_MAX_MS = 12 * 60 * 60 * 1000;

/**
 * Remote push needs server endpoints (push/register, push/unregister) and a
 * sender. The backend has neither today, so the app does not try to
 * register a device token. Flip to true once the backend has them.
 * Local reminders (follow-ups due) work without it.
 */
export const REMOTE_PUSH_ENABLED = false;

/** How often the in-app notification count is refreshed while signed in. */
export const NOTIFICATION_POLL_MS = 5 * 60 * 1000;

console.log("[env] BASE_URL =", BASE_URL, "| AUTH_URL =", AUTH_URL);
