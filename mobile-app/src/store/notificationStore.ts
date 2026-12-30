import { NOTIFICATION_POLL_MS } from "@/config/env";
import { collect, type AppNotification } from "@/lib/notifications";
import { scheduleReminders } from "@/lib/reminders";
import { getReadNotificationIds, saveReadNotificationIds } from "@/lib/storage";
import { useAuthStore } from "@/store/authStore";
import { create } from "zustand";

type NotificationState = {
  items: AppNotification[];
  read: string[];
  unread: number;
  loading: boolean;
  error: string | null;
  lastLoaded: number;
  scheduled: number;
  refresh: () => Promise<void>;
  markRead: (key: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  startPolling: () => void;
  stopPolling: () => void;
  reset: () => void;
};

let timer: ReturnType<typeof setInterval> | null = null;

const unreadOf = (items: AppNotification[], read: string[]) => items.filter((i) => !read.includes(i.key)).length;

export const useNotificationStore = create<NotificationState>((set, get) => ({
  items: [],
  read: [],
  unread: 0,
  loading: false,
  error: null,
  lastLoaded: 0,
  scheduled: 0,

  refresh: async () => {
    if (get().loading) return;
    set({ loading: true, error: null });
    try {
      const can = useAuthStore.getState().can;
      const [{ due, upcoming }, read] = await Promise.all([collect(can), getReadNotificationIds()]);
      const scheduled = await scheduleReminders(upcoming);
      set({ items: due, read, unread: unreadOf(due, read), loading: false, lastLoaded: Date.now(), scheduled });
    } catch (e: any) {
      set({ loading: false, error: e?.message ?? "Could not load notifications" });
    }
  },

  markRead: async (key) => {
    const read = Array.from(new Set([...get().read, key]));
    set({ read, unread: unreadOf(get().items, read) });
    await saveReadNotificationIds(read);
  },

  markAllRead: async () => {
    const read = Array.from(new Set([...get().read, ...get().items.map((i) => i.key)]));
    set({ read, unread: 0 });
    await saveReadNotificationIds(read);
  },

  startPolling: () => {
    if (timer) return;
    void get().refresh();
    timer = setInterval(() => void get().refresh(), NOTIFICATION_POLL_MS);
  },

  stopPolling: () => {
    if (timer) clearInterval(timer);
    timer = null;
  },

  reset: () => set({ items: [], read: [], unread: 0, lastLoaded: 0, scheduled: 0 }),
}));
