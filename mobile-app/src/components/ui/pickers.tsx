// Pickers the web gets from ng-select, <datalist>, Tagify, PortPicker and
// CompanyPicker, as one bottom sheet:
//   • searchable single select           (many options)
//   • multi select                        (serviceType / applicableTo)
//   • free text allowed                   (datalist: type a value not in the list)
//   • "+ Add" to a master                  (addMasterOption on the web)
//   • remote search                        (port/search, company list)

import { useThemeColors } from "@/theme/ThemeProvider";
import type { ThemeColors } from "@/theme/tokens";
import { useDebounce } from "@/lib/useDebounce";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import DateTimePicker from "@react-native-community/datetimepicker";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { DateField, TextField } from "@/components/ui/fields";
import { fromApiDate, toApiDate } from "@/lib/format";

export type PickOption = { label: string; value: string; sub?: string; raw?: any };

const toOptions = (list: (string | PickOption)[]): PickOption[] =>
  list.map((o) => (typeof o === "string" ? { label: o, value: o } : o));

type BaseProps = {
  label: string;
  required?: boolean;
  placeholder?: string;
  error?: string;
  disabled?: boolean;
  /** Typed text that matches nothing can be used as the value. */
  allowFreeText?: boolean;
  /** Upper-case typed free text (the web's `upper` fields). */
  upper?: boolean;
  /** Shows "+ Add …" — e.g. master/addMaster. Resolve with the saved value. */
  onAdd?: (text: string) => Promise<string | void>;
  /** Remote search instead of filtering `options`. */
  search?: (q: string) => Promise<PickOption[]>;
};

export function PickerField(
  props: BaseProps & {
    value: string | null | undefined;
    options?: (string | PickOption)[];
    onChange: (v: string, option?: PickOption) => void;
    clearable?: boolean;
  },
) {
  const { value, options = [], onChange, clearable = true } = props;
  const list = useMemo(() => toOptions(options), [options]);
  const selected = list.find((o) => o.value === value);
  const display = selected?.label ?? (value ? String(value) : "");

  return (
    <SheetPicker
      {...props}
      display={display}
      list={list}
      isSelected={(o) => o.value === value}
      onPick={(o) => onChange(o.value, o)}
      onClear={clearable && value ? () => onChange("", undefined) : undefined}
      closeOnPick
    />
  );
}

export function MultiPickerField(
  props: BaseProps & {
    value: string[];
    options: (string | PickOption)[];
    onChange: (v: string[]) => void;
  },
) {
  const { value, options, onChange } = props;
  const list = useMemo(() => toOptions(options), [options]);
  const display = value
    .map((v) => list.find((o) => o.value === v)?.label ?? v)
    .join(", ");

  return (
    <SheetPicker
      {...props}
      display={display}
      list={list}
      isSelected={(o) => value.includes(o.value)}
      onPick={(o) =>
        onChange(value.includes(o.value) ? value.filter((x) => x !== o.value) : [...value, o.value])
      }
      onClear={value.length ? () => onChange([]) : undefined}
      closeOnPick={false}
    />
  );
}

function SheetPicker(
  props: BaseProps & {
    display: string;
    list: PickOption[];
    isSelected: (o: PickOption) => boolean;
    onPick: (o: PickOption) => void;
    onClear?: () => void;
    closeOnPick: boolean;
  },
) {
  const c = useThemeColors();
  const s = useMemo(() => makeStyles(c), [c]);
  const {
    label, required, placeholder = "Select…", error, disabled, allowFreeText, upper,
    onAdd, search, display, list, isSelected, onPick, onClear, closeOnPick,
  } = props;

  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const dq = useDebounce(q, 300);
  const [remote, setRemote] = useState<PickOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!open || !search) return;
    let alive = true;
    setLoading(true);
    setRemoteError(null);
    search(dq.trim())
      .then((r) => alive && setRemote(r))
      .catch((e) => alive && setRemoteError(e?.message ?? "Search failed"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [open, dq, search]);

  const shown = useMemo(() => {
    if (search) return remote;
    const needle = q.trim().toUpperCase();
    if (!needle) return list;
    return list.filter(
      (o) => o.label.toUpperCase().includes(needle) || `${o.sub ?? ""}`.toUpperCase().includes(needle),
    );
  }, [search, remote, list, q]);

  const typed = upper ? q.trim().toUpperCase() : q.trim();
  const exact = shown.some((o) => o.label.toUpperCase() === typed.toUpperCase());
  const canFree = !!allowFreeText && typed.length > 0 && !exact;
  const canAdd = !!onAdd && typed.length > 0 && !exact;

  const close = () => {
    setOpen(false);
    setQ("");
  };

  const addNew = async () => {
    if (!onAdd) return;
    setAdding(true);
    try {
      const saved = (await onAdd(typed)) || typed;
      onPick({ label: saved, value: saved });
      close();
    } catch {
      // the caller toasts the error
    } finally {
      setAdding(false);
    }
  };

  return (
    <View style={s.group}>
      <Text style={s.label}>
        {label}
        {required ? <Text style={s.req}> *</Text> : null}
      </Text>
      <Pressable
        style={[s.input, error ? s.inputError : null, disabled ? s.inputDisabled : null]}
        onPress={() => !disabled && setOpen(true)}
      >
        <Text style={display ? s.value : s.placeholder} numberOfLines={2}>
          {display || placeholder}
        </Text>
        {onClear && !disabled ? (
          <Pressable hitSlop={10} onPress={onClear}>
            <Ionicons name="close-circle" size={18} color={c.faint} />
          </Pressable>
        ) : (
          <Ionicons name="chevron-down" size={18} color={c.faint} />
        )}
      </Pressable>
      {error ? <Text style={s.errorText}>{error}</Text> : null}

      <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
        <Pressable style={s.backdrop} onPress={close}>
          <Pressable style={s.sheet} onPress={(e) => e.stopPropagation()}>
            <View style={s.sheetHead}>
              <Text style={s.sheetTitle}>{label}</Text>
              <Pressable onPress={close} hitSlop={10}>
                <Text style={s.done}>Done</Text>
              </Pressable>
            </View>
            <View style={s.searchRow}>
              <Ionicons name="search" size={16} color={c.faint} />
              <TextInput
                style={s.searchInput}
                value={q}
                onChangeText={setQ}
                placeholder={search ? "Type to search…" : "Filter…"}
                placeholderTextColor={c.faint}
                autoCapitalize={upper ? "characters" : "none"}
                autoCorrect={false}
              />
              {loading ? <ActivityIndicator size="small" /> : null}
            </View>
            {remoteError ? <Text style={s.remoteError}>{remoteError}</Text> : null}

            {canFree ? (
              <Pressable style={s.optionRow} onPress={() => { onPick({ label: typed, value: typed }); if (closeOnPick) close(); }}>
                <Text style={s.useText}>Use “{typed}”</Text>
              </Pressable>
            ) : null}
            {canAdd ? (
              <Pressable style={s.optionRow} onPress={() => void addNew()} disabled={adding}>
                <Text style={s.useText}>{adding ? "Adding…" : `+ Add “${typed}”`}</Text>
              </Pressable>
            ) : null}

            <FlatList
              data={shown}
              keyboardShouldPersistTaps="handled"
              keyExtractor={(o, i) => `${o.value}-${i}`}
              ListEmptyComponent={
                loading ? undefined : <Text style={s.empty}>{search && !q ? "Type to search" : "No matches"}</Text>
              }
              renderItem={({ item }) => {
                const on = isSelected(item);
                return (
                  <Pressable
                    style={s.optionRow}
                    onPress={() => {
                      onPick(item);
                      if (closeOnPick) close();
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={s.optionText}>{item.label}</Text>
                      {item.sub ? <Text style={s.optionSub}>{item.sub}</Text> : null}
                    </View>
                    {on ? <Ionicons name={closeOnPick ? "checkmark" : "checkbox"} size={20} color={c.primary} /> : !closeOnPick ? <Ionicons name="square-outline" size={20} color={c.faint} /> : null}
                  </Pressable>
                );
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

/* ── Small field helpers on top of fields.tsx ─────────────────────── */

/** Date stored as the API's "YYYY-MM-DD" string. */
export function YmdField(props: {
  label: string;
  value: string | null | undefined;
  onChange: (v: string) => void;
  required?: boolean;
}) {
  return (
    <DateField
      label={props.label}
      required={props.required}
      value={fromApiDate(props.value)}
      onChange={(d) => props.onChange(toApiDate(d))}
      clearable
    />
  );
}

/** Numeric text input that keeps the raw text while typing. */
export function NumberField(props: {
  label: string;
  value: number | string | null | undefined;
  onChange: (v: string) => void;
  required?: boolean;
  editable?: boolean;
}) {
  return (
    <TextField
      label={props.label}
      required={props.required}
      editable={props.editable}
      keyboardType="decimal-pad"
      value={props.value === null || props.value === undefined ? "" : String(props.value)}
      onChangeText={(t) => props.onChange(t.replace(/[^0-9.\-]/g, ""))}
    />
  );
}

/** <input type="time">: "HH:mm", picked with the native time picker. */
export function TimeField(props: { label: string; value: string | undefined; onChange: (v: string) => void }) {
  const c = useThemeColors();
  const s = useMemo(() => makeStyles(c), [c]);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(new Date());
  const pad = (n: number) => String(n).padStart(2, "0");
  const toHm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const fromHm = (v?: string) => {
    const d = new Date();
    const m = `${v ?? ""}`.match(/^(\d{1,2}):(\d{2})/);
    if (m) d.setHours(+m[1], +m[2], 0, 0);
    return d;
  };
  const show = () => {
    setDraft(fromHm(props.value));
    setOpen(true);
  };

  return (
    <View style={s.group}>
      <Text style={s.label}>{props.label}</Text>
      <Pressable style={s.input} onPress={show}>
        <Text style={props.value ? s.value : s.placeholder}>{props.value || "--:--"}</Text>
        {props.value ? (
          <Pressable hitSlop={10} onPress={() => props.onChange("")}>
            <Ionicons name="close-circle" size={18} color={c.faint} />
          </Pressable>
        ) : (
          <Ionicons name="time-outline" size={18} color={c.faint} />
        )}
      </Pressable>
      {open && Platform.OS !== "ios" ? (
        <DateTimePicker
          value={draft}
          mode="time"
          display="default"
          onChange={(e: any, d?: Date) => {
            setOpen(false);
            if (e?.type !== "dismissed" && d) props.onChange(toHm(d));
          }}
        />
      ) : null}
      {Platform.OS === "ios" ? (
        <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
          <Pressable style={s.backdrop} onPress={() => setOpen(false)}>
            <Pressable style={[s.sheet, { height: undefined }]} onPress={(e) => e.stopPropagation()}>
              <View style={s.sheetHead}>
                <Pressable onPress={() => setOpen(false)} hitSlop={10}>
                  <Text style={s.done}>Cancel</Text>
                </Pressable>
                <Text style={[s.sheetTitle, { textAlign: "center" }]}>{props.label}</Text>
                <Pressable
                  onPress={() => {
                    props.onChange(toHm(draft));
                    setOpen(false);
                  }}
                  hitSlop={10}
                >
                  <Text style={s.done}>Done</Text>
                </Pressable>
              </View>
              <DateTimePicker value={draft} mode="time" display="spinner" textColor={c.text} onChange={(_e: any, d?: Date) => d && setDraft(d)} />
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}
    </View>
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
      backgroundColor: c.card,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    inputError: { borderColor: "#dc3545" },
    inputDisabled: { backgroundColor: c.subtle },
    value: { flex: 1, fontSize: 15, color: c.text },
    placeholder: { flex: 1, fontSize: 15, color: c.faint },
    errorText: { color: "#dc3545", fontSize: 12, marginTop: 4 },
    backdrop: { flex: 1, backgroundColor: c.backdrop, justifyContent: "flex-end" },
    sheet: {
      backgroundColor: c.card,
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      paddingBottom: 30,
      height: "75%",
    },
    sheetHead: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      padding: 16,
    },
    sheetTitle: { fontSize: 15, fontWeight: "600", color: c.text, flex: 1 },
    done: { color: c.primary, fontWeight: "600", fontSize: 15 },
    searchRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginHorizontal: 16,
      marginBottom: 8,
      paddingHorizontal: 10,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 8,
      backgroundColor: c.subtle,
    },
    searchInput: { flex: 1, paddingVertical: 9, fontSize: 15, color: c.text },
    remoteError: { color: c.danger, paddingHorizontal: 16, paddingBottom: 6, fontSize: 13 },
    optionRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 13,
      borderTopWidth: 1,
      borderTopColor: c.line,
      gap: 8,
    },
    optionText: { fontSize: 15, color: c.text },
    optionSub: { fontSize: 12, color: c.muted, marginTop: 2 },
    useText: { fontSize: 15, color: c.primary, fontWeight: "600" },
    empty: { textAlign: "center", color: c.faint, padding: 24 },
  });
