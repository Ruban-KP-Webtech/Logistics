import { fullName } from "@/api/admin";
import { visibleMenu, type MenuItem } from "@/lib/menu";
import { useAuthStore } from "@/store/authStore";
import { useThemeColors } from "@/theme/ThemeProvider";
import type { ThemeColors } from "@/theme/tokens";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Image, Pressable, SectionList, StyleSheet, Text, View } from "react-native";
import ConfirmDialog from "@/components/ui/ConfirmDialog";

export default function More() {
  const c = useThemeColors();
  const s = useMemo(() => makeStyles(c), [c]);
  const router = useRouter();
  const user = useAuthStore((st) => st.user);
  const isAdmin = useAuthStore((st) => st.isAdmin);
  const can = useAuthStore((st) => st.can);
  const permissions = useAuthStore((st) => st.permissions);
  const signOut = useAuthStore((st) => st.signOut);
  const [confirmLogout, setConfirmLogout] = useState(false);

  const sections = useMemo(() => {
    const items = visibleMenu(can);
    const groups: { title: string; data: MenuItem[] }[] = [];
    items.forEach((it) => {
      const g = groups.find((x) => x.title === it.group);
      if (g) g.data.push(it);
      else groups.push({ title: it.group, data: [it] });
    });
    return groups;
    // permissions / isAdmin change what can() returns
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [can, permissions, isAdmin]);

  return (
    <>
      <SectionList
        style={s.list}
        sections={sections}
        keyExtractor={(item) => item.href}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <View style={s.header}>
            <Image source={require("@/assets/images/brand-logo.png")} style={s.logo} resizeMode="contain" />
            <Text style={s.name}>{fullName(user as any)}</Text>
            <Text style={s.role}>
              {isAdmin ? "Main Admin" : user?.role || "Sub Admin"}
              {user?.email ? ` · ${user.email}` : ""}
            </Text>
          </View>
        }
        renderSectionHeader={({ section }) => <Text style={s.sectionHead}>{section.title}</Text>}
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [s.row, pressed ? s.rowPressed : null]}
            onPress={() => router.push(item.href as any)}
          >
            <Ionicons name={item.icon} size={22} color={c.primary} style={s.icon} />
            <Text style={s.rowLabel}>{item.label}</Text>
            <Ionicons name="chevron-forward" size={18} color={c.faint} />
          </Pressable>
        )}
        ItemSeparatorComponent={() => <View style={s.separator} />}
        ListFooterComponent={
          <Pressable style={s.logout} onPress={() => setConfirmLogout(true)}>
            <Ionicons name="log-out-outline" size={18} color={c.onAccent} />
            <Text style={s.logoutText}>Log Out</Text>
          </Pressable>
        }
      />
      <ConfirmDialog
        visible={confirmLogout}
        title="Log out"
        message="Are you sure you want to log out?"
        confirmLabel="Log Out"
        onCancel={() => setConfirmLogout(false)}
        onConfirm={() => {
          setConfirmLogout(false);
          void signOut();
        }}
      />
    </>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    list: { flex: 1, backgroundColor: c.bg },
    header: { padding: 20, alignItems: "center", backgroundColor: c.card, borderBottomWidth: 1, borderBottomColor: c.line },
    logo: { width: 180, height: 60, marginBottom: 10 },
    name: { fontSize: 17, fontWeight: "600", color: c.text },
    role: { fontSize: 13, color: c.muted, marginTop: 2 },
    sectionHead: { fontSize: 12, fontWeight: "700", color: c.muted, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 6, textTransform: "uppercase" },
    row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 14, backgroundColor: c.card },
    rowPressed: { backgroundColor: c.subtle },
    icon: { width: 32 },
    rowLabel: { flex: 1, fontSize: 15, color: c.text },
    separator: { height: 1, backgroundColor: c.line, marginLeft: 48 },
    logout: {
      margin: 20,
      backgroundColor: c.primary,
      borderRadius: 8,
      paddingVertical: 13,
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "center",
      gap: 8,
    },
    logoutText: { color: c.onAccent, fontWeight: "600", fontSize: 15 },
  });
