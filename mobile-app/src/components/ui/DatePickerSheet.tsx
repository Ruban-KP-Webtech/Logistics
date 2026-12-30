import { useThemeColors } from "@/theme/ThemeProvider";
import type { ThemeColors } from "@/theme/tokens";
// src/components/ui/DatePickerSheet.tsx
// Angular equivalent: <input type="date"> — the browser gives you the popup for
// free. On iOS RN gives you a bare wheel view, so we present it ourselves.

import DateTimePicker from "@react-native-community/datetimepicker";
import { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type Props = {
  visible: boolean;
  /** YYYY-MM-DD; empty string means "today" */
  value: string;
  title?: string;
  /** YYYY-MM-DD; the Angular <input type="date"> [min] attribute. */
  min?: string;
  /** YYYY-MM-DD; the [max] attribute. */
  max?: string;
  onCancel: () => void;
  onConfirm: (ymd: string) => void;
};

/** Date → "YYYY-MM-DD", built from local parts (never toISOString — IST bug). */
export function dateToYMD(d: Date | null | undefined): string {
  if (!d) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** "YYYY-MM-DD" → Date at local midnight, or null if unparseable. */
export function ymdToDate(s: string): Date | null {
  const [y, m, d] = String(s || "")
    .split("-")
    .map((x) => parseInt(x, 10));
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

export default function DatePickerSheet({
  visible,
  value,
  title,
  min,
  max,
  onCancel,
  onConfirm,
}: Props) {
  const c = useThemeColors();
  const styles = useMemo(() => makeStyles(c), [c]);
  const minDate = ymdToDate(min ?? "") ?? undefined;
  const maxDate = ymdToDate(max ?? "") ?? undefined;

  // Opening on a date the picker would reject leaves the wheel out of sync
  // with `draft`, so clamp the seed into range first.
  const seed = () => {
    const d = ymdToDate(value) ?? new Date();
    if (minDate && d < minDate) return minDate;
    if (maxDate && d > maxDate) return maxDate;
    return d;
  };

  const [draft, setDraft] = useState<Date>(seed);

  // Re-seed each time it opens, so reopening doesn't keep the last spin.
  useEffect(() => {
    if (visible) setDraft(seed());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, value, min, max]);

  if (!visible) return null;

  // Android: native dialog, no wrapper. Picking confirms immediately.
  if (Platform.OS !== "ios") {
    return (
      <DateTimePicker
        value={draft}
        mode="date"
        display="default"
        minimumDate={minDate}
        maximumDate={maxDate}
        onChange={(e: any, d?: Date) => {
          if (e?.type === "dismissed" || !d) {
            onCancel();
            return;
          }
          onConfirm(dateToYMD(d));
        }}
      />
    );
  }

  // iOS: present it ourselves, on an opaque sheet, with explicit actions.
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.bar}>
            <TouchableOpacity
              onPress={onCancel}
              activeOpacity={0.7}
              hitSlop={10}
            >
              <Text style={styles.cancel}>{"Cancel"}</Text>
            </TouchableOpacity>
            <Text style={styles.title}>{title ?? "Select date"}</Text>
            <TouchableOpacity
              onPress={() => onConfirm(dateToYMD(draft))}
              activeOpacity={0.7}
              hitSlop={10}
            >
              <Text style={styles.done}>{"Done"}</Text>
            </TouchableOpacity>
          </View>

          <DateTimePicker
            value={draft}
            mode="date"
            display="spinner"
            minimumDate={minDate}
            maximumDate={maxDate}
            themeVariant="light"
            textColor={c.text}
            style={styles.picker}
            onChange={(_e: any, d?: Date) => {
              if (d) setDraft(d);
            }}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: c.backdrop,
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: c.card,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    paddingBottom: 24,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: c.line,
  },
  title: { fontSize: 14, fontWeight: "600", color: c.text },
  cancel: { fontSize: 15, color: c.muted },
  done: { fontSize: 15, color: c.primary, fontWeight: "700" },
  picker: { height: 200 },
});
