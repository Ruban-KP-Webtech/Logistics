// My profile: who is signed in, change password (auth/password/change),
// notification status on this phone, sign out.
import { fullName } from "@/api/admin";
import { STRONG_PASSWORD, STRONG_PASSWORD_HINT, changePassword } from "@/api/auth";
import { errorMessage } from "@/api/client";
import { BASE_URL, REMOTE_PUSH_ENABLED } from "@/config/env";
import { Button, InfoRow, Section } from "@/components/ui/kit";
import { TextField } from "@/components/ui/fields";
import KeyboardAwareScroll from "@/components/ui/KeyboardAwareScroll";
import ThemeToggle from "@/components/ui/ThemeToggle";
import { getPushStatus, registerForPush, subscribePushStatus, type PushStatus } from "@/lib/push";
import { pendingReminderCount } from "@/lib/reminders";
import { useAuthStore } from "@/store/authStore";
import { useNotificationStore } from "@/store/notificationStore";
import { toast } from "@/store/toastStore";
import { useThemeColors } from "@/theme/ThemeProvider";
import Constants from "expo-constants";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Linking, Text, View } from "react-native";

export default function ProfileScreen() {
  const c = useThemeColors();
  const user = useAuthStore((s) => s.user);
  const isAdmin = useAuthStore((s) => s.isAdmin);
  const permissions = useAuthStore((s) => s.permissions);
  const signOut = useAuthStore((s) => s.signOut);
  const refreshNotifications = useNotificationStore((s) => s.refresh);

  const [oldPw, setOldPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [saving, setSaving] = useState(false);

  const [push, setPush] = useState<PushStatus>(getPushStatus());
  const [pending, setPending] = useState(0);

  useEffect(() => subscribePushStatus(setPush), []);
  useEffect(() => {
    void pendingReminderCount().then(setPending);
  }, [push]);

  const strong = STRONG_PASSWORD.test(newPw);
  const match = newPw.length > 0 && newPw === confirmPw;

  const submit = async () => {
    if (!oldPw || !strong || !match) return;
    setSaving(true);
    try {
      const r = await changePassword(oldPw, newPw);
      toast.success(r.message || "Password changed successfully.");
      setOldPw("");
      setNewPw("");
      setConfirmPw("");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const enableNotifications = async () => {
    await registerForPush();
    await refreshNotifications();
    setPending(await pendingReminderCount());
  };

  const allowed = Object.entries(permissions)
    .filter(([, v]) => v)
    .map(([k]) => k);

  return (
    <KeyboardAwareScroll contentContainerStyle={{ padding: 12, paddingBottom: 40, backgroundColor: c.bg }} keyboardShouldPersistTaps="handled">
      <Section>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          {user?.path && user?.image ? <Image source={{ uri: `${user.path}${user.image}` }} style={{ width: 60, height: 60, borderRadius: 30 }} /> : null}
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 18, fontWeight: "600", color: c.text }}>{fullName(user as any)}</Text>
            <Text style={{ color: c.muted }}>{isAdmin ? "Main Admin" : user?.role || "Sub Admin"}</Text>
          </View>
        </View>
        <InfoRow label="Email" value={user?.email} />
        <InfoRow label="Phone" value={user?.phone} />
        <InfoRow label="Code" value={user?.code} />
        <InfoRow label="Access" value={isAdmin ? "All pages" : allowed.join(", ") || "Dashboard only"} />
      </Section>

      <Section title="Appearance">
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ color: c.text }}>Light / Dark</Text>
          <ThemeToggle />
        </View>
      </Section>

      <Section title="Notifications on this phone">
        <InfoRow label="Status" value={push.detail} />
        <InfoRow label="Scheduled reminders" value={String(pending)} />
        <Text style={{ color: c.muted, fontSize: 12, marginVertical: 6 }}>
          Follow-up reminders are scheduled on this phone at 09:30 on each follow-up date.
          {REMOTE_PUSH_ENABLED ? "" : " Server push needs push/register on the backend, which is not there yet."}
        </Text>
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          <Button label="Enable / Refresh" icon="notifications-outline" small variant="outline" onPress={() => void enableNotifications()} />
          {push.stage === "permission-denied" ? <Button label="Open Settings" icon="settings-outline" small variant="ghost" onPress={() => void Linking.openSettings()} /> : null}
        </View>
      </Section>

      <Section title="Change Password">
        <TextField label="Old Password" required value={oldPw} onChangeText={setOldPw} secureTextEntry autoCapitalize="none" />
        <TextField label="New Password" required value={newPw} onChangeText={setNewPw} secureTextEntry autoCapitalize="none" error={newPw && !strong ? STRONG_PASSWORD_HINT : undefined} />
        <TextField label="Confirm Password" required value={confirmPw} onChangeText={setConfirmPw} secureTextEntry autoCapitalize="none" error={confirmPw && !match ? "Passwords don't match!" : undefined} />
        <Button label="Change Password" onPress={() => void submit()} busy={saving} disabled={!oldPw || !strong || !match} />
      </Section>

      <Section title="About">
        <InfoRow label="App version" value={Constants.expoConfig?.version} />
        <InfoRow label="Server" value={BASE_URL} />
      </Section>

      <Button label="Log Out" icon="log-out-outline" onPress={() => void signOut()} />
    </KeyboardAwareScroll>
  );
}
