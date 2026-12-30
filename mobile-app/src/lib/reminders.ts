// Local push notifications for upcoming follow-ups.
//
// The backend already mails each employee their follow-ups every morning
// (jobs/leadFollowupReminder.job.js). The phone does the same thing as a
// notification: one reminder per follow-up at 09:30 on its date, scheduled
// on the device. No server endpoint is needed, so this works today.
// Tapping a reminder opens the matching list (see _layout.tsx).

import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Platform } from "react-native";

import type { Upcoming } from "@/lib/notifications";

const REMINDER_HOUR = 9;
const REMINDER_MINUTE = 30;
/** iOS keeps at most 64 pending local notifications per app. */
const MAX_SCHEDULED = 50;
const TAG = "logistics-followup";

async function ensureChannel() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("default", {
    name: "General",
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#0168dd",
    sound: "default",
  });
}

async function hasPermission(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  const p = await Notifications.getPermissionsAsync();
  return p.status === "granted";
}

/** Replaces every follow-up reminder with the given list. Never throws. */
export async function scheduleReminders(items: Upcoming[]): Promise<number> {
  try {
    if (!(await hasPermission())) return 0;
    await ensureChannel();
    await cancelAllReminders();

    const now = Date.now();
    let count = 0;
    for (const it of items) {
      if (count >= MAX_SCHEDULED) break;
      const [y, m, d] = it.date.split("-").map(Number);
      if (!y || !m || !d) continue;
      const when = new Date(y, m - 1, d, REMINDER_HOUR, REMINDER_MINUTE, 0);
      if (when.getTime() <= now) continue;

      const what = it.type === "lead" ? "Lead" : it.type === "enquiry" ? "Enquiry" : it.type === "quotation" ? "Quotation" : "Contract";
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `${what} follow-up today`,
          body: it.name,
          data: { tag: TAG, type: it.type, id: it.id, route: it.route },
          sound: "default",
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: when,
          channelId: "default",
        },
      });
      count++;
    }
    return count;
  } catch (err) {
    console.warn("[reminders] could not schedule", err);
    return 0;
  }
}

/** Removes only this app's follow-up reminders (sign-out, reschedule). */
export async function cancelAllReminders(): Promise<void> {
  try {
    if (Platform.OS === "web") return;
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      all
        .filter((n) => (n.content.data as any)?.tag === TAG)
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
  } catch {
    // signing out must not fail because of this
  }
}

export async function pendingReminderCount(): Promise<number> {
  try {
    if (Platform.OS === "web") return 0;
    const all = await Notifications.getAllScheduledNotificationsAsync();
    return all.filter((n) => (n.content.data as any)?.tag === TAG).length;
  } catch {
    return 0;
  }
}
