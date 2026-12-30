import { useThemeColors } from "@/theme/ThemeProvider";
import type { ThemeColors } from "@/theme/tokens";
import { Ionicons } from "@expo/vector-icons";

import DatePickerSheet from "@/components/ui/DatePickerSheet";

import { useMemo, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";

type Option = { label: string; value: string | number | null };

/** Same union React Native's TextInput accepts. */
type AutoCapitalize = "none" | "sentences" | "words" | "characters";

type KeyboardType =
  | "default"
  | "email-address"
  | "phone-pad"
  | "number-pad"
  | "decimal-pad"
  | "url";

/* ── Text / textarea ─────────────────────────────────────────────── */

export function TextField(props: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: KeyboardType;
  autoCapitalize?: AutoCapitalize;
  autoCorrect?: boolean;
  secureTextEntry?: boolean;
  maxLength?: number;
  required?: boolean;
  error?: string;
  editable?: boolean;
}) {
  const c = useThemeColors();
  const styles = useMemo(() => makeStyles(c), [c]);
  const {
    label,
    required,
    error,
    multiline,
    editable = true,
    autoCapitalize = "sentences",
    autoCorrect,
    ...input
  } = props;

  // If a field opts out of capitalisation it's an identifier, not prose —
  // autocorrect would mangle it too, so turn it off unless told otherwise.
  const correct = autoCorrect ?? autoCapitalize !== "none";

  return (
    <View style={styles.group}>
      <Text style={styles.label}>
        {label}
        {required ? <Text style={styles.req}> *</Text> : null}
      </Text>
      <TextInput
        {...input}
        editable={editable}
        multiline={multiline}
        autoCapitalize={autoCapitalize}
        autoCorrect={correct}
        placeholderTextColor={c.faint}
        style={[
          styles.input,
          multiline ? styles.textarea : null,
          error ? styles.inputError : null,
          !editable ? styles.inputDisabled : null,
        ]}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

/* ── Select ──────────────────────────────────────────────────────── */

export function SelectField(props: {
  label: string;
  value: string | number | null;
  options: Option[];
  onChange: (v: any) => void;
  placeholder?: string;
  required?: boolean;
  error?: string;
}) {
  const c = useThemeColors();
  const styles = useMemo(() => makeStyles(c), [c]);
  const {
    label,
    value,
    options,
    onChange,
    placeholder = "Select…",
    required,
    error,
  } = props;
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);

  return (
    <View style={styles.group}>
      <Text style={styles.label}>
        {label}
        {required ? <Text style={styles.req}> *</Text> : null}
      </Text>

      <Pressable
        style={[
          styles.input,
          styles.selectRow,
          error ? styles.inputError : null,
        ]}
        onPress={() => setOpen(true)}
      >
        <Text style={selected ? styles.selectText : styles.selectPlaceholder}>
          {selected ? selected.label : placeholder}
        </Text>
        <Ionicons name="chevron-down" size={18} color={c.faint} />
      </Pressable>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>{label}</Text>
            <FlatList
              data={options}
              keyExtractor={(o) => String(o.value)}
              renderItem={({ item }) => (
                <Pressable
                  style={styles.optionRow}
                  onPress={() => {
                    onChange(item.value);
                    setOpen(false);
                  }}
                >
                  <Text style={styles.optionText}>{item.label}</Text>
                  {item.value === value ? (
                    <Ionicons
                      name="checkmark"
                      size={20}
                      color={c.primary}
                    />
                  ) : null}
                </Pressable>
              )}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

/* ── Date ────────────────────────────────────────────────────────── */

function toYMDLocal(d: Date | null): string {
  if (!d) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function fromYMDLocal(s: string): Date | null {
  const [y, m, d] = String(s || "")
    .split("-")
    .map((x) => parseInt(x, 10));
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function displayDate(d: Date | null): string {
  if (!d) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
}

export function DateField(props: {
  label: string;
  value: Date | null;
  onChange: (d: Date | null) => void;
  required?: boolean;
  error?: string;
  placeholder?: string;
  clearable?: boolean;
}) {
  const c = useThemeColors();
  const df = useMemo(() => makeDf(c), [c]);

  const {
    label,
    value,
    onChange,
    required,
    error,
    placeholder = "Select date",
    clearable = true,
  } = props;

  const [open, setOpen] = useState(false);

  return (
    <View style={df.wrap}>
      <Text style={df.label}>
        {label}
        {required ? <Text style={df.req}>{" *"}</Text> : null}
      </Text>

      <Pressable
        style={[df.input, error ? df.inputError : null]}
        onPress={() => setOpen(true)}
      >
        <Text style={value ? df.value : df.placeholder}>
          {value ? displayDate(value) : placeholder}
        </Text>

        {value && clearable ? (
          <Pressable onPress={() => onChange(null)} hitSlop={10}>
            <Ionicons name="close-circle" size={17} color={c.muted} />
          </Pressable>
        ) : (
          <Ionicons name="calendar-outline" size={17} color={c.muted} />
        )}
      </Pressable>

      {error ? <Text style={df.error}>{error}</Text> : null}

      <DatePickerSheet
        visible={open}
        value={toYMDLocal(value)}
        title={label}
        onCancel={() => setOpen(false)}
        onConfirm={(ymd) => {
          setOpen(false);
          onChange(fromYMDLocal(ymd));
        }}
      />
    </View>
  );
}

// export function DateField(props: {
//   label: string;
//   value: Date | null;
//   onChange: (d: Date | null) => void;
//   required?: boolean;
// }) {
//   const { label, value, onChange, required } = props;
//   const [open, setOpen] = useState(false);

//   return (
//     <View style={styles.group}>
//       <Text style={styles.label}>
//         {label}
//         {required ? <Text style={styles.req}> *</Text> : null}
//       </Text>

//       <Pressable
//         style={[styles.input, styles.selectRow]}
//         onPress={() => setOpen(true)}
//       >
//         <Text style={value ? styles.selectText : styles.selectPlaceholder}>
//           {value ? formatDate(value) : "dd/mm/yyyy"}
//         </Text>
//         <Ionicons name="calendar-outline" size={18} color={c.faint} />
//       </Pressable>

//       {open && Platform.OS === "ios" ? (
//         <Modal
//           transparent
//           animationType="slide"
//           visible
//           onRequestClose={() => setOpen(false)}
//         >
//           <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
//             <Pressable
//               style={styles.sheet}
//               onPress={(e) => e.stopPropagation()}
//             >
//               <DateTimePicker
//                 value={value ?? new Date()}
//                 mode="date"
//                 display="spinner"
//                 onChange={(_, d) => {
//                   if (d) onChange(d);
//                 }}
//               />
//               <Pressable style={styles.doneBtn} onPress={() => setOpen(false)}>
//                 <Text style={styles.doneText}>Done</Text>
//               </Pressable>
//             </Pressable>
//           </Pressable>
//         </Modal>
//       ) : null}

//       {open && Platform.OS !== "ios" ? (
//         <DateTimePicker
//           value={value ?? new Date()}
//           mode="date"
//           display="default"
//           onChange={(e, d) => {
//             setOpen(false);
//             if (e.type === "set" && d) onChange(d);
//           }}
//         />
//       ) : null}
//     </View>
//   );
// }

/* ── Checkbox ────────────────────────────────────────────────────── */

export function CheckboxField(props: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const c = useThemeColors();
  const styles = useMemo(() => makeStyles(c), [c]);
  const { label, value, onChange } = props;
  return (
    <Pressable style={styles.checkRow} onPress={() => onChange(!value)}>
      <View style={[styles.checkBox, value ? styles.checkBoxOn : null]}>
        {value ? <Ionicons name="checkmark" size={14} color={c.onAccent} /> : null}
      </View>
      <Text style={styles.checkLabel}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
  group: { marginBottom: 14 },
  label: { fontSize: 13, color: c.muted, marginBottom: 6 },
  req: { color: "#dc3545" },
  input: {
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    color: c.text,
    backgroundColor: c.card,
  },
  inputDisabled: { backgroundColor: c.subtle, color: c.muted },
  textarea: { height: 80, textAlignVertical: "top" },
  inputError: { borderColor: "#dc3545" },
  errorText: { color: "#dc3545", fontSize: 12, marginTop: 4 },

  selectRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  selectText: { fontSize: 15, color: c.text },
  selectPlaceholder: { fontSize: 15, color: c.faint },

  backdrop: {
    flex: 1,
    backgroundColor: c.backdrop,
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: c.card,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingBottom: 30,
    maxHeight: "60%",
  },
  sheetTitle: {
    fontSize: 15,
    fontWeight: "600",
    padding: 16,
    color: c.text,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: c.line,
  },
  optionText: { fontSize: 15, color: c.text },
  doneBtn: { alignItems: "center", paddingVertical: 12 },
  doneText: { color: c.primary, fontSize: 16, fontWeight: "600" },

  checkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    marginBottom: 10,
  },
  checkBox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: c.border,
    alignItems: "center",
    justifyContent: "center",
  },
  checkBoxOn: { backgroundColor: c.primary, borderColor: c.primary },
  checkLabel: { fontSize: 14, color: c.text, flex: 1 },
});

const makeDf = (c: ThemeColors) =>
  StyleSheet.create({
  wrap: { marginBottom: 16 },
  label: { fontSize: 13, color: c.muted, marginBottom: 6 },
  req: { color: "#d03b3b" },
  input: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: c.card,
  },
  inputError: { borderColor: "#d03b3b" },
  value: { fontSize: 15, color: c.text },
  placeholder: { fontSize: 15, color: c.muted },
  error: { fontSize: 12, color: "#d03b3b", marginTop: 5 },
});
