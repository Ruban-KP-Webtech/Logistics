import { Ionicons } from "@expo/vector-icons";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useMemo } from "react";
import { useThemeColors } from "@/theme/ThemeProvider";
import type { ThemeColors } from "@/theme/tokens";

export default function ConfirmDialog(props: {
  visible: boolean;
  title?: string;
  message?: string;
  confirmLabel?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const c = useThemeColors();
  const styles = useMemo(() => makeStyles(c), [c]);
  const {
    visible,
    title = "Confirm Deletion",
    message = "Are you sure you want to delete this item? This action cannot be undone.",
    confirmLabel = "Delete",
    busy,
    onCancel,
    onConfirm,
  } = props;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Ionicons name="alert-circle" size={44} color={"#dc3545"} />
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.row}>
            <Pressable
              style={[styles.btn, styles.cancel]}
              onPress={onCancel}
              disabled={busy}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              style={[styles.btn, styles.danger, busy && styles.busy]}
              onPress={onConfirm}
              disabled={busy}
            >
              <Text style={styles.dangerText}>
                {busy ? "Deleting…" : confirmLabel}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: c.backdrop,
    alignItems: "center",
    justifyContent: "center",
    padding: 30,
  },
  card: {
    backgroundColor: c.card,
    borderRadius: 14,
    padding: 24,
    alignItems: "center",
    width: "100%",
  },
  title: { fontSize: 17, fontWeight: "600", marginTop: 12, color: c.text },
  message: {
    fontSize: 14,
    color: c.muted,
    textAlign: "center",
    marginTop: 8,
    lineHeight: 20,
  },
  row: { flexDirection: "row", gap: 10, marginTop: 22 },
  btn: { flex: 1, paddingVertical: 11, borderRadius: 8, alignItems: "center" },
  cancel: { borderWidth: 1, borderColor: c.border },
  cancelText: { color: c.muted, fontWeight: "500" },
  danger: { backgroundColor: "#dc3545" },
  dangerText: { color: c.onAccent, fontWeight: "600" },
  busy: { opacity: 0.6 },
});
