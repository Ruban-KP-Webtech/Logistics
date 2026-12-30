import { errorMessage } from "@/api/client";
import { extractResetToken, resetPassword, STRONG_PASSWORD, STRONG_PASSWORD_HINT } from "@/api/auth";
import KeyboardAwareScroll from "@/components/ui/KeyboardAwareScroll";
import { Button } from "@/components/ui/kit";
import { TextField } from "@/components/ui/fields";
import { toast } from "@/store/toastStore";
import { useThemeColors } from "@/theme/ThemeProvider";
import type { ThemeColors } from "@/theme/tokens";
import * as Clipboard from "expo-clipboard";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

/**
 * reset-password.component, in the app.
 *
 * The emailed link points at the web (FRONTEND_URL/reset-password?token=…).
 * The token can reach this screen two ways:
 *   • logistics://reset-password?token=… opens it directly (deep link)
 *   • the user pastes the link (or the token) from the email
 */
export default function ResetPasswordScreen() {
  const c = useThemeColors();
  const s = useMemo(() => makeStyles(c), [c]);
  const router = useRouter();
  const params = useLocalSearchParams<{ token?: string }>();

  const [link, setLink] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (params.token) setLink(String(params.token));
  }, [params.token]);

  const token = extractResetToken(link);
  const strong = STRONG_PASSWORD.test(password);
  const match = password.length > 0 && password === confirm;
  const canSubmit = token.length > 10 && strong && match && !busy;

  const paste = async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (text) setLink(text.trim());
    } catch {
      toast.error("Could not read the clipboard");
    }
  };

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      const res = await resetPassword(token, password);
      toast.success(res.message || "Password changed successfully.");
      router.replace("/login");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAwareScroll contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
      <View style={s.card}>
        <Text style={s.title}>Reset Password</Text>
        <Text style={s.hint}>Paste the reset link from your email, then choose a new password.</Text>

        <TextField
          label="Reset link or token"
          value={link}
          onChangeText={setLink}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="https://…/reset-password?token=…"
          multiline
          required
        />
        <Button label="Paste from clipboard" icon="clipboard-outline" variant="outline" small onPress={() => void paste()} style={{ alignSelf: "flex-start", marginBottom: 14 }} />

        <TextField
          label="New Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          required
          error={password && !strong ? STRONG_PASSWORD_HINT : undefined}
        />
        <TextField
          label="Confirm Password"
          value={confirm}
          onChangeText={setConfirm}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          required
          error={confirm && !match ? "Passwords don't match!" : undefined}
        />

        {error ? <Text style={s.error}>{error}</Text> : null}

        <Button label="Reset Password" onPress={() => void submit()} busy={busy} disabled={!canSubmit} />
        <Button label="Back to Login" variant="ghost" style={{ marginTop: 10 }} onPress={() => router.replace("/login")} />
      </View>
    </KeyboardAwareScroll>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    scroll: { flexGrow: 1, justifyContent: "center", padding: 20, backgroundColor: c.bg },
    card: { backgroundColor: c.card, borderRadius: 12, padding: 24, borderWidth: 1, borderColor: c.border },
    title: { fontSize: 22, fontWeight: "600", textAlign: "center", color: c.text, marginBottom: 8 },
    hint: { fontSize: 14, color: c.muted, textAlign: "center", marginBottom: 18 },
    error: { color: "#dc3545", marginBottom: 12, fontSize: 13 },
  });
