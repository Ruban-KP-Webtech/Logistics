// Shared building blocks for the list and form screens. Each replaces a
// Bootstrap piece of the web admin: card table rows, nav-tabs, modals,
// badges, the floating Add button, the search box and the filter selects.

import Toast from "@/components/Toast";
import KeyboardAwareScroll from "@/components/ui/KeyboardAwareScroll";
import { MODAL_PRESENTATION, useModalInsets } from "@/lib/layout";
import { useThemeColors } from "@/theme/ThemeProvider";
import type { ThemeColors } from "@/theme/tokens";
import { Ionicons } from "@expo/vector-icons";
import { type ReactNode, useMemo } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

function useStyles() {
  const c = useThemeColors();
  return { c, s: useMemo(() => makeStyles(c), [c]) };
}

/* ── Full-screen form modal ─────────────────────────────────────────── */

export function FormModal(props: {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  /** Header action, e.g. Save. */
  actionLabel?: string;
  onAction?: () => void;
  busy?: boolean;
  actionDisabled?: boolean;
  /** Optional strip under the header (tabs). */
  tabs?: ReactNode;
  /** Bottom bar (extra actions). */
  footer?: ReactNode;
  /** Set false when the body has its own FlatList. */
  scroll?: boolean;
  children: ReactNode;
}) {
  const { c, s } = useStyles();
  const insets = useModalInsets();
  const { visible, title, subtitle, onClose, actionLabel, onAction, busy, actionDisabled, tabs, footer, scroll = true, children } = props;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={MODAL_PRESENTATION}
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[s.modalRoot, { paddingTop: insets.top }]}>
        <View style={s.modalHeader}>
          <Pressable onPress={onClose} hitSlop={10} style={s.headerBtn}>
            <Ionicons name="close" size={24} color={c.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={s.modalTitle} numberOfLines={1}>{title}</Text>
            {subtitle ? <Text style={s.modalSub} numberOfLines={1}>{subtitle}</Text> : null}
          </View>
          {actionLabel ? (
            <Pressable
              onPress={onAction}
              disabled={busy || actionDisabled}
              style={[s.headerAction, busy || actionDisabled ? { opacity: 0.5 } : null]}
            >
              {busy ? <ActivityIndicator color={c.onAccent} size="small" /> : <Text style={s.headerActionText}>{actionLabel}</Text>}
            </Pressable>
          ) : null}
        </View>
        {tabs}
        {scroll ? (
          <KeyboardAwareScroll contentContainerStyle={s.modalBody} keyboardShouldPersistTaps="handled">
            {children}
          </KeyboardAwareScroll>
        ) : (
          <View style={{ flex: 1 }}>{children}</View>
        )}
        {footer ? <View style={[s.modalFooter, { paddingBottom: insets.bottom }]}>{footer}</View> : null}
        {/* Messages must show above the form: the root toast is behind this Modal. */}
        <Toast inModal />
      </View>
    </Modal>
  );
}

/* ── Tabs (Bootstrap nav-tabs) ─────────────────────────────────────── */

export function SegmentedTabs<T extends string>(props: {
  tabs: { key: T; label: string; badge?: number }[];
  value: T;
  onChange: (k: T) => void;
}) {
  const { s } = useStyles();
  return (
    <View style={s.tabsWrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipsRow} contentContainerStyle={s.tabsRow}>
        {props.tabs.map((t) => {
          const on = t.key === props.value;
          return (
            <Pressable key={t.key} onPress={() => props.onChange(t.key)} style={[s.tab, on ? s.tabOn : null]}>
              <Text style={[s.tabText, on ? s.tabTextOn : null]}>
                {t.label}
                {t.badge ? ` (${t.badge})` : ""}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/* ── Section card inside a form ────────────────────────────────────── */

export function Section(props: { title?: string; right?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { s } = useStyles();
  return (
    <View style={[s.section, props.style]}>
      {props.title || props.right ? (
        <View style={s.sectionHead}>
          {props.title ? <Text style={s.sectionTitle}>{props.title}</Text> : <View />}
          {props.right}
        </View>
      ) : null}
      {props.children}
    </View>
  );
}

/** Two fields side by side. */
export function Row(props: { children: ReactNode }) {
  const { s } = useStyles();
  return <View style={s.row}>{props.children}</View>;
}
export function Col(props: { children: ReactNode }) {
  return <View style={{ flex: 1 }}>{props.children}</View>;
}

/* ── Badge ─────────────────────────────────────────────────────────── */

const PILL: Record<string, { bg: string; fg: string }> = {
  green: { bg: "#e7f6e7", fg: "#198754" },
  red: { bg: "#fdecec", fg: "#dc3545" },
  amber: { bg: "#fff5e0", fg: "#b7791f" },
  blue: { bg: "#e6f0fc", fg: "#0168dd" },
  grey: { bg: "#f0f1f3", fg: "#6b7280" },
  purple: { bg: "#f1eafd", fg: "#6f42c1" },
};
export type PillTone = keyof typeof PILL;

export function StatusPill({ label, tone = "grey" }: { label: string; tone?: PillTone }) {
  const p = PILL[tone] ?? PILL.grey;
  return (
    <View style={{ backgroundColor: p.bg, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, alignSelf: "flex-start" }}>
      <Text style={{ color: p.fg, fontSize: 11, fontWeight: "700" }}>{label}</Text>
    </View>
  );
}

/** Status words used across the modules → a colour. */
export function toneFor(status: string | number | null | undefined): PillTone {
  const v = `${status ?? ""}`.toUpperCase();
  if (["1", "OPEN", "ACTIVE", "CONFIRMED", "CONFIRMED_BL", "FINAL_BILL", "APPROVED", "HOT"].includes(v)) return "green";
  if (["0", "CLOSED", "INACTIVE", "CANCELLED", "REJECTED", "EXPIRED", "COLD"].includes(v)) return "red";
  if (["3", "DRAFT", "DRAFT_BL", "DRAFT_BILL", "WARM", "SENT", "UPCOMING"].includes(v)) return "amber";
  if (["PRINTED_BILL", "FINALIZED"].includes(v)) return "blue";
  return "grey";
}

/* ── List row card ─────────────────────────────────────────────────── */

export function RecordCard(props: {
  title: string;
  subtitle?: string;
  status?: { label: string; tone?: PillTone } | null;
  lines?: (string | null | undefined | false)[];
  right?: ReactNode;
  footer?: ReactNode;
  selected?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
}) {
  const { s } = useStyles();
  const lines = (props.lines ?? []).filter(Boolean) as string[];
  return (
    <Pressable
      onPress={props.onPress}
      onLongPress={props.onLongPress}
      style={({ pressed }) => [s.card, props.selected ? s.cardSelected : null, pressed ? { opacity: 0.85 } : null]}
    >
      <View style={s.cardTop}>
        <View style={{ flex: 1 }}>
          <Text style={s.cardTitle} numberOfLines={1}>{props.title || "—"}</Text>
          {props.subtitle ? <Text style={s.cardSub} numberOfLines={1}>{props.subtitle}</Text> : null}
        </View>
        {props.status ? <StatusPill label={props.status.label} tone={props.status.tone} /> : null}
        {props.right}
      </View>
      {lines.map((l, i) => (
        <Text key={i} style={s.cardLine} numberOfLines={1}>{l}</Text>
      ))}
      {props.footer}
    </Pressable>
  );
}

/** Label / value row on a detail view. */
export function InfoRow({ label, value }: { label: string; value?: ReactNode }) {
  const { s } = useStyles();
  return (
    <View style={s.infoRow}>
      <Text style={s.infoLabel}>{label}</Text>
      <Text style={s.infoValue}>{value === undefined || value === null || value === "" ? "—" : value}</Text>
    </View>
  );
}

/* ── States ────────────────────────────────────────────────────────── */

export function EmptyState({ icon = "file-tray-outline", title, hint }: { icon?: IconName; title: string; hint?: string }) {
  const { c, s } = useStyles();
  return (
    <View style={s.state}>
      <Ionicons name={icon} size={40} color={c.faint} />
      <Text style={s.stateTitle}>{title}</Text>
      {hint ? <Text style={s.stateHint}>{hint}</Text> : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { c, s } = useStyles();
  return (
    <View style={s.state}>
      <Ionicons name="cloud-offline-outline" size={40} color={c.danger} />
      <Text style={s.stateTitle}>Could not load</Text>
      <Text style={s.stateHint}>{message}</Text>
      {onRetry ? (
        <Button label="Retry" icon="refresh" onPress={onRetry} variant="outline" style={{ marginTop: 12 }} />
      ) : null}
    </View>
  );
}

export function LoadingState() {
  return (
    <View style={{ padding: 40, alignItems: "center" }}>
      <ActivityIndicator size="large" />
    </View>
  );
}

/* ── Buttons ───────────────────────────────────────────────────────── */

export function Button(props: {
  label: string;
  onPress?: () => void;
  icon?: IconName;
  variant?: "primary" | "outline" | "danger" | "ghost" | "success";
  busy?: boolean;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { c, s } = useStyles();
  const v = props.variant ?? "primary";
  const filled = v === "primary" || v === "danger" || v === "success";
  const bg = v === "primary" ? c.primary : v === "danger" ? "#dc3545" : v === "success" ? "#198754" : "transparent";
  const fg = filled ? c.onAccent : v === "outline" ? c.primary : c.text2;
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled || props.busy}
      style={({ pressed }) => [
        s.btn,
        props.small ? s.btnSmall : null,
        { backgroundColor: bg, borderColor: v === "outline" ? c.primary : bg },
        props.disabled ? { opacity: 0.5 } : null,
        pressed ? { opacity: 0.8 } : null,
        props.style,
      ]}
    >
      {props.busy ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <>
          {props.icon ? <Ionicons name={props.icon} size={props.small ? 15 : 18} color={fg} /> : null}
          <Text style={[s.btnText, props.small ? { fontSize: 13 } : null, { color: fg }]}>{props.label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Fab({ onPress, icon = "add" }: { onPress: () => void; icon?: IconName }) {
  const { c, s } = useStyles();
  return (
    <Pressable style={s.fab} onPress={onPress} accessibilityLabel="Add">
      <Ionicons name={icon} size={28} color={c.onAccent} />
    </Pressable>
  );
}

export function IconButton({ icon, onPress, color, label }: { icon: IconName; onPress: () => void; color?: string; label?: string }) {
  const { c } = useStyles();
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityLabel={label} style={{ padding: 4 }}>
      <Ionicons name={icon} size={20} color={color ?? c.primary} />
    </Pressable>
  );
}

/* ── Search + filters ──────────────────────────────────────────────── */

export function SearchBar(props: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  onFilterPress?: () => void;
  filterCount?: number;
}) {
  const { c, s } = useStyles();
  return (
    <View style={s.searchWrap}>
      <View style={s.searchBox}>
        <Ionicons name="search" size={16} color={c.faint} />
        <TextInput
          style={s.searchInput}
          value={props.value}
          onChangeText={props.onChangeText}
          placeholder={props.placeholder ?? "Search"}
          placeholderTextColor={c.faint}
          autoCorrect={false}
          returnKeyType="search"
        />
        {props.value ? (
          <Pressable onPress={() => props.onChangeText("")} hitSlop={8}>
            <Ionicons name="close-circle" size={16} color={c.faint} />
          </Pressable>
        ) : null}
      </View>
      {props.onFilterPress ? (
        <Pressable style={s.filterBtn} onPress={props.onFilterPress}>
          <Ionicons name="options-outline" size={20} color={c.primary} />
          {props.filterCount ? (
            <View style={s.filterBadge}>
              <Text style={s.filterBadgeText}>{props.filterCount}</Text>
            </View>
          ) : null}
        </Pressable>
      ) : null}
    </View>
  );
}

export function ChipRow<T extends string | number | null>(props: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const { s } = useStyles();
  return (
    // flexGrow/flexShrink 0: a horizontal ScrollView in a column otherwise gets
    // squeezed by the FlatList below it and the chips are cut in half.
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipsRow} contentContainerStyle={s.chips}>
      {props.options.map((o) => {
        const on = o.value === props.value;
        return (
          <Pressable key={String(o.value)} onPress={() => props.onChange(o.value)} style={[s.chip, on ? s.chipOn : null]}>
            <Text style={[s.chipText, on ? s.chipTextOn : null]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Bottom-sheet filter panel with Apply / Clear. */
export function FilterSheet(props: {
  visible: boolean;
  onClose: () => void;
  onApply: () => void;
  onClear: () => void;
  children: ReactNode;
}) {
  return (
    <FormModal
      visible={props.visible}
      title="Filters"
      onClose={props.onClose}
      actionLabel="Apply"
      onAction={props.onApply}
      footer={<Button label="Clear filters" variant="outline" icon="close-circle-outline" onPress={props.onClear} />}
    >
      {props.children}
    </FormModal>
  );
}

/** "Showing 25 of 120" under a list. */
export function ListFooter({ shown, total, loadingMore }: { shown: number; total: number; loadingMore?: boolean }) {
  const { s } = useStyles();
  if (loadingMore) return <ActivityIndicator style={{ margin: 16 }} />;
  if (!shown) return null;
  return <Text style={s.listFooter}>Showing {shown} of {total}</Text>;
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    modalRoot: { flex: 1, backgroundColor: c.bg },
    modalHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      backgroundColor: c.card,
      borderBottomWidth: 1,
      borderBottomColor: c.line,
    },
    headerBtn: { padding: 4 },
    modalTitle: { fontSize: 17, fontWeight: "600", color: c.text },
    modalSub: { fontSize: 12, color: c.muted },
    headerAction: { backgroundColor: c.primary, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8, minWidth: 64, alignItems: "center" },
    headerActionText: { color: c.onAccent, fontWeight: "600" },
    modalBody: { padding: 14, paddingBottom: 40 },
    modalFooter: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      paddingHorizontal: 12,
      paddingTop: 10,
      backgroundColor: c.card,
      borderTopWidth: 1,
      borderTopColor: c.line,
    },

    tabsWrap: { backgroundColor: c.card, borderBottomWidth: 1, borderBottomColor: c.line },
    tabsRow: { paddingHorizontal: 8 },
    tab: { paddingHorizontal: 14, paddingVertical: 11, borderBottomWidth: 2, borderBottomColor: "transparent" },
    tabOn: { borderBottomColor: c.primary },
    tabText: { color: c.muted, fontWeight: "500", fontSize: 14 },
    tabTextOn: { color: c.primary, fontWeight: "700" },

    section: {
      backgroundColor: c.card,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: c.border,
      padding: 12,
      marginBottom: 12,
    },
    sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
    sectionTitle: { fontSize: 13, fontWeight: "700", color: c.text2, textTransform: "uppercase", letterSpacing: 0.4 },
    row: { flexDirection: "row", gap: 10 },

    card: {
      backgroundColor: c.card,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: c.border,
      padding: 12,
      marginHorizontal: 12,
      marginTop: 10,
    },
    cardSelected: { borderColor: c.primary, backgroundColor: c.primaryTint },
    cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginBottom: 4 },
    cardTitle: { fontSize: 15, fontWeight: "600", color: c.text },
    cardSub: { fontSize: 13, color: c.text2, marginTop: 1 },
    cardLine: { fontSize: 12.5, color: c.muted, marginTop: 2 },

    infoRow: { flexDirection: "row", paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: c.line, gap: 10 },
    infoLabel: { width: 130, fontSize: 13, color: c.muted },
    infoValue: { flex: 1, fontSize: 14, color: c.text },

    state: { alignItems: "center", padding: 40 },
    stateTitle: { fontSize: 15, fontWeight: "600", color: c.text, marginTop: 10 },
    stateHint: { fontSize: 13, color: c.muted, marginTop: 4, textAlign: "center" },

    btn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingHorizontal: 16,
      paddingVertical: 11,
      borderRadius: 8,
      borderWidth: 1,
    },
    btnSmall: { paddingHorizontal: 10, paddingVertical: 6 },
    btnText: { fontWeight: "600", fontSize: 14 },

    fab: {
      position: "absolute",
      right: 18,
      bottom: 22,
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: c.primary,
      alignItems: "center",
      justifyContent: "center",
      elevation: 4,
      shadowColor: "#000",
      shadowOpacity: 0.2,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 3 },
    },

    searchWrap: { flexDirection: "row", gap: 8, paddingHorizontal: 12, paddingTop: 10, alignItems: "center" },
    searchBox: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: c.card,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 8,
      paddingHorizontal: 10,
    },
    searchInput: { flex: 1, paddingVertical: 9, fontSize: 15, color: c.text },
    filterBtn: {
      width: 42,
      height: 42,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.card,
      alignItems: "center",
      justifyContent: "center",
    },
    filterBadge: {
      position: "absolute",
      top: -5,
      right: -5,
      backgroundColor: "#dc3545",
      borderRadius: 9,
      minWidth: 18,
      height: 18,
      alignItems: "center",
      justifyContent: "center",
    },
    filterBadgeText: { color: "#fff", fontSize: 10, fontWeight: "700" },

    chipsRow: { flexGrow: 0, flexShrink: 0 },
    chips: { paddingHorizontal: 12, paddingVertical: 8, gap: 8, alignItems: "center" },
    chip: { borderWidth: 1, borderColor: c.border, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: c.card },
    chipOn: { backgroundColor: c.primary, borderColor: c.primary },
    chipText: { color: c.text2, fontSize: 13 },
    chipTextOn: { color: c.onAccent, fontWeight: "600" },

    listFooter: { textAlign: "center", color: c.faint, fontSize: 12, padding: 16 },
  });
