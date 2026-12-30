import ThemeToggle from "@/components/ui/ThemeToggle";
import { useThemeColors } from "@/theme/ThemeProvider";
import { Stack } from "expo-router";

export default function MoreLayout() {
  const c = useThemeColors();

  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerBackTitle: "Back",
        headerStyle: { backgroundColor: c.card },
        headerTitleStyle: { fontSize: 17, fontWeight: "600", color: c.text },
        headerTintColor: c.primary,
        contentStyle: { backgroundColor: c.bg },
        headerRight: () => <ThemeToggle />,
      }}
    >
      <Stack.Screen name="index" options={{ title: "More" }} />
      <Stack.Screen name="buy-rates" options={{ title: "Buy Rate Master" }} />
      <Stack.Screen name="contracts" options={{ title: "Export Contracts" }} />
      <Stack.Screen name="bookings" options={{ title: "Export Booking" }} />
      <Stack.Screen name="bills" options={{ title: "Export Billing" }} />
      <Stack.Screen name="bls" options={{ title: "Bill of Lading" }} />
      <Stack.Screen name="companies" options={{ title: "Companies" }} />
      <Stack.Screen name="masters/[key]" options={{ title: "Master" }} />
      <Stack.Screen name="employees" options={{ title: "Employees" }} />
      <Stack.Screen name="logs" options={{ title: "Activity Logs" }} />
      <Stack.Screen name="recycle-bin" options={{ title: "Recycle Bin" }} />
      <Stack.Screen name="profile" options={{ title: "My Profile" }} />
    </Stack>
  );
}
