import ThemeToggle from "@/components/ui/ThemeToggle";
import { useAuthStore } from "@/store/authStore";
import { useNotificationStore } from "@/store/notificationStore";
import { useThemeColors } from "@/theme/ThemeProvider";
import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";

/**
 * Bottom tabs = the sidebar's most-used pages. Everything else is in More.
 * A tab the user has no permission for is hidden (href: null), the same as
 * the sidebar hiding the link.
 */
export default function TabsLayout() {
  const c = useThemeColors();
  const can = useAuthStore((s) => s.can);
  const status = useAuthStore((s) => s.status);
  const unread = useNotificationStore((s) => s.unread);
  const startPolling = useNotificationStore((s) => s.startPolling);
  const stopPolling = useNotificationStore((s) => s.stopPolling);

  useEffect(() => {
    if (status === "authenticated") startPolling();
    else stopPolling();
    return () => stopPolling();
  }, [status, startPolling, stopPolling]);

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.faint,
        tabBarStyle: { backgroundColor: c.card, borderTopColor: c.line },
        headerStyle: { backgroundColor: c.card },
        headerTitleStyle: { fontSize: 17, fontWeight: "600", color: c.text },
        headerTintColor: c.text,
        sceneStyle: { backgroundColor: c.bg },
        headerRight: () => (
          <View style={{ paddingRight: 14 }}>
            <ThemeToggle />
          </View>
        ),
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: "Dashboard",
          tabBarIcon: ({ color, size }) => <Ionicons name="home-outline" size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="leads"
        options={{
          title: "Leads",
          href: can("leads") ? "/leads" : null,
          tabBarIcon: ({ color, size }) => <Ionicons name="person-add-outline" size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="enquiries"
        options={{
          title: "Enquiries",
          href: can("enquiry") ? "/enquiries" : null,
          tabBarIcon: ({ color, size }) => <Ionicons name="chatbubbles-outline" size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="quotations"
        options={{
          title: "Quotations",
          href: can("quotation") ? "/quotations" : null,
          tabBarIcon: ({ color, size }) => <Ionicons name="receipt-outline" size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: "Notifications",
          tabBarLabel: "Alerts",
          tabBarBadge: unread > 0 ? unread : undefined,
          tabBarBadgeStyle: { backgroundColor: "#dc3545", fontSize: 10 },
          tabBarIcon: ({ color, size }) => <Ionicons name="notifications-outline" size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: "More",
          headerShown: false,
          tabBarIcon: ({ color, size }) => <Ionicons name="menu-outline" size={size} color={color as string} />,
        }}
      />
    </Tabs>
  );
}
