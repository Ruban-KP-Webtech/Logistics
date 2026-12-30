// src/components/ui/ThemeToggle.tsx
// Sun / moon switch. Shows the icon for the mode you would get by tapping,
// which is the convention people expect: a moon means "go dark".

import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";

export default function ThemeToggle({
  /** Header icons sit tight to the edge; a row in Profile wants a label. */
  variant = "icon",
}: {
  variant?: "icon" | "row";
}) {
  const { isDark, colors: c, toggle, mode, setMode } = useTheme();

  if (variant === "icon") {
    return (
      <Pressable
        onPress={toggle}
        hitSlop={10}
        accessibilityRole="switch"
        accessibilityState={{ checked: isDark }}
        accessibilityLabel={isDark ? "Switch to light mode" : "Switch to dark mode"}
        style={({ pressed }) => [
          styles.iconBtn,
          { backgroundColor: c.subtle },
          pressed ? styles.pressed : null,
        ]}
      >
        <Ionicons
          name={isDark ? "sunny" : "moon"}
          size={17}
          color={isDark ? "#f6c454" : c.text2}
        />
      </Pressable>
    );
  }

  return (
    <View style={[styles.row, { backgroundColor: c.card, borderColor: c.line }]}>
      <View style={[styles.rowIcon, { backgroundColor: c.subtle }]}>
        <Ionicons
          name={isDark ? "moon" : "sunny"}
          size={17}
          color={isDark ? "#f6c454" : c.text2}
        />
      </View>

      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: c.text }]}>{"Appearance"}</Text>
        <Text style={[styles.rowSub, { color: c.faint }]}>
          {mode === "system"
            ? `Following the phone (${isDark ? "dark" : "light"})`
            : isDark
              ? "Dark"
              : "Light"}
        </Text>
      </View>

      {/* Three-way, because "follow the phone" is a real preference and a
          two-state switch cannot express it. */}
      <View style={[styles.seg, { backgroundColor: c.subtle }]}>
        {(["light", "system", "dark"] as const).map((m) => {
          const on = mode === m;
          return (
            <Pressable
              key={`tm-${m}`}
              onPress={() => setMode(m)}
              style={[styles.segBtn, on ? { backgroundColor: c.card } : null]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`Appearance: ${m}`}
            >
              <Ionicons
                name={
                  m === "light" ? "sunny" : m === "dark" ? "moon" : "phone-portrait-outline"
                }
                size={14}
                color={on ? c.primary : c.faint}
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.6 },

  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 14, fontWeight: "600" },
  rowSub: { fontSize: 11, marginTop: 2 },

  seg: { flexDirection: "row", borderRadius: 999, padding: 3, gap: 2 },
  segBtn: {
    width: 32,
    height: 26,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
});
