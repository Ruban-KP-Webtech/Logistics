import { errorMessage } from "@/api/client";
import { forgotPassword } from "@/api/auth";
import KeyboardAwareScroll from "@/components/ui/KeyboardAwareScroll";
import { Button } from "@/components/ui/kit";
import { TextField } from "@/components/ui/fields";
import { toast } from "@/store/toastStore";
import { useThemeColors } from "@/theme/ThemeProvider";
import type { ThemeColors } from "@/theme/tokens";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

/** forget-password.component — sends the reset link by email. */
export default function ForgotPasswordScreen() {
  const c = useThemeColors();
  const s = useMemo(() => makeStyles(c), [c]);
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await forgotPassword(email);
      setSent(res.message || "Password reset link has been sent to your email.");
      toast.success("Reset link sent");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAwareScroll contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
      <View style={s.card}>
        <Text style={s.title}>Forgot Password</Text>
        <Text style={s.hint}>
          Enter the email of your account. We will email you a link to reset your password.
        </Text>

        <TextField
          label="Email"
          value={email}
          onChangeText={(v) => {
            setError(null);
            setEmail(v);
          }}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="Enter Your Email"
          required
        />

        {error ? <Text style={s.error}>{error}</Text> : null}
        {sent ? <Text style={s.ok}>{sent}</Text> : null}

        <Button label="Send Reset Link" onPress={() => void submit()} busy={busy} disabled={!valid} />

        {sent ? (
          <Button
            label="I have the link — set a new password"
            variant="outline"
            style={{ marginTop: 10 }}
            onPress={() => router.push("/reset-password")}
          />
        ) : null}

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
    ok: { color: "#198754", marginBottom: 12, fontSize: 13 },
  });
