import { Button, EmptyState, ErrorState, RecordCard } from "@/components/ui/kit";
import type { AppNotification } from "@/lib/notifications";
import { formatDate, formatDateTime } from "@/lib/format";
import { useNotificationStore } from "@/store/notificationStore";
import { useThemeColors } from "@/theme/ThemeProvider";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { FlatList, RefreshControl, Text, View } from "react-native";

export default function NotificationsScreen() {
  const c = useThemeColors();
  const router = useRouter();
  const { items, read, unread, loading, error, lastLoaded, scheduled, refresh, markRead, markAllRead } = useNotificationStore();

  useEffect(() => {
    if (!lastLoaded) void refresh();
  }, [lastLoaded, refresh]);

  const open = (n: AppNotification) => {
    void markRead(n.key);
    router.push(n.route as any);
  };

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.bg }}
      data={items}
      keyExtractor={(n) => n.key}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void refresh()} />}
      ListHeaderComponent={
        <View style={{ padding: 12, gap: 6 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ color: c.text2 }}>{unread ? `${unread} unread` : "All caught up"}</Text>
            {unread ? <Button label="Mark all read" small variant="outline" icon="checkmark-done" onPress={() => void markAllRead()} /> : null}
          </View>
          {lastLoaded ? (
            <Text style={{ color: c.faint, fontSize: 12 }}>
              Updated {formatDateTime(new Date(lastLoaded).toISOString())}
              {scheduled ? ` · ${scheduled} reminder${scheduled > 1 ? "s" : ""} scheduled on this phone` : ""}
            </Text>
          ) : null}
          {error ? <ErrorState message={error} onRetry={() => void refresh()} /> : null}
        </View>
      }
      ListEmptyComponent={loading ? undefined : <EmptyState icon="notifications-off-outline" title="No notifications" hint="Follow-ups due today or overdue, and contracts about to expire, show up here." />}
      renderItem={({ item: n }) => {
        const isRead = read.includes(n.key);
        return (
          <RecordCard
            title={n.title}
            subtitle={n.message}
            status={isRead ? null : { label: "NEW", tone: n.overdue ? "red" : "blue" }}
            lines={[formatDate(n.date)]}
            onPress={() => open(n)}
          />
        );
      }}
      contentContainerStyle={{ paddingBottom: 40 }}
    />
  );
}
