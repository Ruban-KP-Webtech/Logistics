import Toast from "@/components/Toast";
import { useAuthStore } from "@/store/authStore";
import { useNotificationStore } from "@/store/notificationStore";
import { ThemeProvider, useTheme, useThemeColors } from "@/theme/ThemeProvider";
import type { ThemeColors } from "@/theme/tokens";
import * as Notifications from "expo-notifications";
import { Stack, useRouter, useSegments } from "expo-router";
import { useEffect, useMemo } from "react";
import { AppState, Platform, StatusBar, StyleSheet, View } from "react-native";

/** Foreground behaviour: still show the banner while the app is open. */
if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** Where a tapped notification lands; data.route is set when it is scheduled. */
function routeOf(data: any): string {
  const r = String(data?.route ?? "");
  return r.startsWith("/") ? r : "/notifications";
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <RootLayoutInner />
    </ThemeProvider>
  );
}

function RootLayoutInner() {
  const c = useThemeColors();
  const { isDark } = useTheme();
  const styles = useMemo(() => makeStyles(c), [c]);
  const status = useAuthStore((s) => s.status);
  const isAdmin = useAuthStore((s) => s.isAdmin);
  const can = useAuthStore((s) => s.can);
  const hydrate = useAuthStore((s) => s.hydrate);
  const checkSessionAge = useAuthStore((s) => s.checkSessionAge);
  const refreshNotifications = useNotificationStore((s) => s.refresh);
  const resetNotifications = useNotificationStore((s) => s.reset);

  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  // ── Guard (AuthGuardService) ───────────────────────────────────────────
  //   loading       → wait (index.tsx shows the spinner)
  //   guest         → must be inside (auth)
  //   authenticated → must be inside (tabs)
  useEffect(() => {
    if (status === "loading") return;
    const group = segments[0];
    const inAuthGroup = group === "(auth)";
    const inAppGroup = group === "(tabs)";

    if (status === "guest" && !inAuthGroup) {
      router.replace("/login");
      return;
    }
    if (status === "authenticated" && !inAppGroup) {
      // login-page.component.ts: MAIN_ADMIN → /home, SUB_ADMIN → /leads.
      const home = !isAdmin && can("leads") ? "/leads" : "/dashboard";
      router.replace(home);
    }
  }, [status, isAdmin, can, segments, router]);

  useEffect(() => {
    if (status === "guest") resetNotifications();
  }, [status, resetNotifications]);

  // ── A tapped reminder opens the matching list ──────────────────────────
  useEffect(() => {
    if (Platform.OS === "web") return;
    const tapped = Notifications.addNotificationResponseReceivedListener((response) => {
      const data: any = response?.notification?.request?.content?.data ?? {};
      void refreshNotifications();
      router.push(routeOf(data) as any);
    });
    return () => tapped.remove();
  }, [refreshNotifications, router]);

  // Cold start from a tapped notification.
  useEffect(() => {
    if (status !== "authenticated" || Platform.OS === "web") return;
    let cancelled = false;
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (cancelled || !response) return;
      const data: any = response?.notification?.request?.content?.data ?? {};
      router.push(routeOf(data) as any);
    });
    return () => {
      cancelled = true;
    };
  }, [status, router]);

  // ── 12-hour cap + fresh notifications when the app comes back ───────────
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      void checkSessionAge();
      if (useAuthStore.getState().status === "authenticated") void refreshNotifications();
    });
    return () => sub.remove();
  }, [checkSessionAge, refreshNotifications]);

  return (
    <View style={styles.root}>
      {/* Edge-to-edge: the bar is transparent and shows the root View colour below. */}
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
      </Stack>
      <Toast />
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.card },
  });
