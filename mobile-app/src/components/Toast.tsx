import { useToastStore } from "@/store/toastStore";
import { Platform, Pressable, StyleSheet, Text } from "react-native";
import { useMemo } from "react";
import { useThemeColors } from "@/theme/ThemeProvider";
import type { ThemeColors } from "@/theme/tokens";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * `inModal`: a React Native <Modal> is drawn above everything else, so the
 * root toast is hidden while a form is open. FormModal renders its own copy
 * with this flag (a page sheet is already below the status bar).
 */
export default function Toast({ inModal = false }: { inModal?: boolean }) {
  const c = useThemeColors();
  const styles = useMemo(() => makeStyles(c), [c]);
  const message = useToastStore((s) => s.message);
  const type = useToastStore((s) => s.type);
  const hide = useToastStore((s) => s.hide);
  const insets = useSafeAreaInsets();

  if (!message) return null;

  return (
    <Pressable
      onPress={hide}
      style={[
        styles.toast,
        { top: inModal && Platform.OS === "ios" ? 10 : insets.top + 10 },
        {
          backgroundColor: type === "success" ? "#198754" : "#dc3545",
        },
      ]}
    >
      <Text style={styles.text}>{message}</Text>
    </Pressable>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
  toast: {
    position: "absolute",
    left: 16,
    right: 16,
    padding: 14,
    borderRadius: 10,
    zIndex: 9999,
    elevation: 10,
  },
  text: { color: c.onAccent, fontSize: 14, fontWeight: "500", textAlign: "center" },
});
