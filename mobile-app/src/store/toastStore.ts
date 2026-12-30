import { create } from "zustand";

type ToastType = "success" | "danger";

type ToastState = {
  message: string | null;
  type: ToastType;
  show: (message: string, type?: ToastType) => void;
  hide: () => void;
};

let timer: ReturnType<typeof setTimeout> | null = null;

export const useToastStore = create<ToastState>((set) => ({
  message: null,
  type: "success",
  show: (message, type = "success") => {
    if (timer) clearTimeout(timer);
    set({ message, type });
    timer = setTimeout(() => set({ message: null }), 3000);
  },
  hide: () => {
    if (timer) clearTimeout(timer);
    set({ message: null });
  },
}));

/** Call from anywhere, no hook needed — same as injecting the service. */
export const toast = {
  success: (m: string) => useToastStore.getState().show(m, "success"),
  error: (m: string) => useToastStore.getState().show(m, "danger"),
};
