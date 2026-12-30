// src/lib/push.ts
// Expo push registration, with every failure recorded so it can be read on
// the phone. A standalone APK has no Metro console, so a console.log here is
// invisible — the status below is what Profile shows instead.
//
// The bell badge is filled by the in-app notification list (follow-ups due,
// contracts expiring). This is the other half: a message from the server
// that arrives when the app is closed — only once REMOTE_PUSH_ENABLED is on.
//
// Android: remote push does not work in Expo Go from SDK 53 on, so this only
// does anything in a real build.

import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Platform } from "react-native";

import { registerPushToken, unregisterPushToken } from "@/api/push";
import { REMOTE_PUSH_ENABLED } from "@/config/env";

/** Foreground behaviour: still show the banner while the app is open. */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export type PushStage =
  | "idle"
  | "not-a-device"
  | "permission-denied"
  | "no-token"
  | "server-rejected"
  | "local-only"
  | "ready";

export type PushStatus = {
  stage: PushStage;
  /** Short line safe to show a user. */
  detail: string;
  token: string | null;
  /** The raw error, for the "copy" button. */
  error: string | null;
  checkedAt: number;
};

let status: PushStatus = {
  stage: "idle",
  detail: "Not registered yet",
  token: null,
  error: null,
  checkedAt: 0,
};

const listeners = new Set<(s: PushStatus) => void>();

function setStatus(next: Partial<PushStatus>) {
  status = { ...status, ...next, checkedAt: Date.now() };
  listeners.forEach((fn) => fn(status));
}

export function getPushStatus(): PushStatus {
  return status;
}

export function subscribePushStatus(fn: (s: PushStatus) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getCurrentPushToken(): string | null {
  return status.token;
}

/** The EAS project id the token must be minted against. */
function projectId(): string | undefined {
  const fromEas = (Constants as any)?.easConfig?.projectId;
  const fromExtra = Constants?.expoConfig?.extra?.eas?.projectId;
  return (fromEas || fromExtra) as string | undefined;
}

/**
 * Android shows nothing unless the message lands in a channel, and the
 * channel must exist *before* the token is requested. The id has to match
 * the `channelId` the server sends (see app/notify.js).
 */
async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("default", {
    name: "General",
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#0168dd",
    sound: "default",
  });
}

/**
 * Asks permission, mints the Expo token, sends it to the API.
 * Never throws — a refused permission is a normal outcome. Every failure
 * lands in the status above so Profile can show what went wrong.
 */
export async function registerForPush(): Promise<string | null> {
  try {
    if (!Device.isDevice) {
      setStatus({
        stage: "not-a-device",
        detail: "Emulators cannot receive push. Use a real phone.",
        token: null,
        error: null,
      });
      return null;
    }

    // Must come before getExpoPushTokenAsync on Android.
    await ensureAndroidChannel();

    const existing = await Notifications.getPermissionsAsync();
    let perm = existing.status;

    if (perm !== "granted" && existing.canAskAgain) {
      const asked = await Notifications.requestPermissionsAsync();
      perm = asked.status;
    }

    if (perm !== "granted") {
      setStatus({
        stage: "permission-denied",
        detail: existing.canAskAgain
          ? "Notification permission was declined."
          : "Blocked. Turn notifications on in Android Settings → Apps → Logistics.",
        token: null,
        error: null,
      });
      return null;
    }

    // The backend has no push/register endpoint yet, so stop after the
    // permission: local reminders (lib/reminders.ts) still work.
    if (!REMOTE_PUSH_ENABLED) {
      setStatus({
        stage: "local-only",
        detail: "Reminders on this phone are enabled. Server push is not set up on the backend yet.",
        token: null,
        error: null,
      });
      return null;
    }

    const pid = projectId();

    let token: string | null = null;
    try {
      const res = await Notifications.getExpoPushTokenAsync(
        pid ? { projectId: pid } : undefined,
      );
      token = res?.data ?? null;
    } catch (err: any) {
      // On Android this is almost always the FCM credentials: no
      // google-services.json in the build, or no FCM V1 key on EAS.
      setStatus({
        stage: "no-token",
        detail:
          "Could not get a push token — the build has no working FCM setup.",
        token: null,
        error: String(err?.message ?? err),
      });
      return null;
    }

    if (!token) {
      setStatus({
        stage: "no-token",
        detail: "Expo returned no token.",
        token: null,
        error: null,
      });
      return null;
    }

    try {
      await registerPushToken({
        token,
        platform: Platform.OS,
        device_name: Device.deviceName ?? undefined,
      });
    } catch (err: any) {
      // Got a token but the API would not take it — a missing devicetokens
      // table or an un-restarted server both land here.
      setStatus({
        stage: "server-rejected",
        detail: "The server would not store this device.",
        token,
        error: String(err?.message ?? err),
      });
      return token;
    }

    setStatus({
      stage: "ready",
      detail: "This device is registered for notifications.",
      token,
      error: null,
    });
    return token;
  } catch (err: any) {
    setStatus({
      stage: "no-token",
      detail: "Push setup failed.",
      token: null,
      error: String(err?.message ?? err),
    });
    return null;
  }
}

/**
 * Withdraw this device on sign-out, or the next person to sign in on the
 * same handset keeps receiving the previous user's notifications.
 */
export async function unregisterForPush(): Promise<void> {
  const token = status.token;
  setStatus({ stage: "idle", detail: "Not registered yet", token: null, error: null });
  if (!token) return;
  try {
    await unregisterPushToken(token);
  } catch {
    // Signing out must succeed even if the server cannot be reached.
  }
}
