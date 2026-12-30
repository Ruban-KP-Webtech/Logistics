import { Platform, StatusBar } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * How a form modal is presented, per platform.
 *
 * iOS  → "pageSheet": the native card that slides up over the screen and
 *        already sits below the status bar. This is the normal iOS look.
 * Android → undefined: the modal window is resized to the whole display by
 *        statusBarTranslucent / navigationBarTranslucent on the <Modal>,
 *        which is the full-screen form we want there.
 */
export const MODAL_PRESENTATION = Platform.OS === "ios" ? ("pageSheet" as const) : undefined;

/**
 * Padding a full-screen modal's header and footer need to clear the system
 * bars. Android only draws under them, so only Android needs the top value;
 * an iOS page sheet is already inset and gets 0.
 *
 * StatusBar.currentHeight rather than the safe-area inset: on Android a Modal
 * is a separate native window and the root provider's insets don't reliably
 * apply inside it.
 *
 * Angular equivalent: env(safe-area-inset-top / bottom), written out by hand
 * because RN has no CSS fallback chain.
 */
export function useModalInsets() {
  const insets = useSafeAreaInsets();
  return {
    top: Platform.OS === "android" ? (StatusBar.currentHeight ?? 24) : 0,
    bottom: Math.max(insets.bottom, 12),
  };
}

/** Static form, for StyleSheet entries that can't call a hook. Android only. */
export const MODAL_TOP_INSET =
  Platform.OS === "android" ? (StatusBar.currentHeight ?? 24) : 0;
