import KeyboardAwareScroll from "@/components/ui/KeyboardAwareScroll";
import { useAuthStore } from "@/store/authStore";
import { useThemeColors } from "@/theme/ThemeProvider";
import type { ThemeColors } from "@/theme/tokens";
import { Ionicons } from "@expo/vector-icons";
import { Link } from "expo-router";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

export default function LoginScreen() {
  const c = useThemeColors();
  const styles = useMemo(() => makeStyles(c), [c]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const signIn = useAuthStore((s) => s.signIn);
  const isSubmitting = useAuthStore((s) => s.isSubmitting);
  const error = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);

  // Validators.required on both controls.
  const canSubmit = email.trim().length > 0 && password.length > 0 && !isSubmitting;

  const onSubmit = async () => {
    if (!canSubmit) return;
    const ok = await signIn(email.trim(), password);
    if (ok) setPassword("");
    // The guard in _layout redirects on status change.
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={undefined}>
      <KeyboardAwareScroll contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Image source={require("@/assets/images/brand-logo.png")} style={styles.logo} resizeMode="contain" />

          <Text style={styles.title}>Sign In</Text>
          <Text style={styles.subtitle}>Welcome back Admin !</Text>

          <Text style={styles.label}>Email</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter Your Email"
            placeholderTextColor={c.faint}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="username"
            value={email}
            onChangeText={(v) => {
              clearError();
              setEmail(v);
            }}
          />

          <View style={styles.passwordHead}>
            <Text style={styles.label}>Password</Text>
            <Link href="/forgot-password" asChild>
              <Pressable hitSlop={8}>
                <Text style={styles.link}>Forget password ?</Text>
              </Pressable>
            </Link>
          </View>
          <View style={styles.passwordRow}>
            <TextInput
              style={[styles.input, styles.passwordInput]}
              placeholder="Password"
              placeholderTextColor={c.faint}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="password"
              value={password}
              onChangeText={(v) => {
                clearError();
                setPassword(v);
              }}
              onSubmitEditing={() => void onSubmit()}
              returnKeyType="go"
            />
            <Pressable style={styles.eye} onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
              <Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={20} color={c.muted} />
            </Pressable>
          </View>

          {error !== null ? <Text style={styles.error}>{error}</Text> : null}

          <Pressable
            style={[styles.button, !canSubmit ? styles.buttonDisabled : null]}
            onPress={() => void onSubmit()}
            disabled={!canSubmit}
          >
            {isSubmitting ? <ActivityIndicator color={c.onAccent} /> : <Text style={styles.buttonText}>Login</Text>}
          </Pressable>

          <Link href="/reset-password" asChild>
            <Pressable style={styles.secondary} hitSlop={8}>
              <Text style={styles.link}>Have a reset link? Set a new password</Text>
            </Pressable>
          </Link>
        </View>
      </KeyboardAwareScroll>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: c.bg },
    scroll: { flexGrow: 1, justifyContent: "center", padding: 20 },
    card: { backgroundColor: c.card, borderRadius: 12, padding: 24, borderWidth: 1, borderColor: c.border },
    title: { fontSize: 22, fontWeight: "600", textAlign: "center", color: c.text },
    subtitle: { fontSize: 14, textAlign: "center", color: c.muted, marginTop: 4, marginBottom: 12 },
    label: { fontSize: 14, color: c.text2, marginBottom: 6, marginTop: 12 },
    passwordHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
    link: { color: c.primary, fontSize: 13, fontWeight: "500" },
    input: {
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 8,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 16,
      color: c.text,
      backgroundColor: c.card,
    },
    passwordRow: { justifyContent: "center" },
    passwordInput: { paddingRight: 46 },
    eye: { position: "absolute", right: 14 },
    error: { color: "#dc3545", marginTop: 12, fontSize: 13 },
    button: { backgroundColor: c.primary, borderRadius: 8, paddingVertical: 14, alignItems: "center", marginTop: 24 },
    buttonDisabled: { opacity: 0.5 },
    buttonText: { color: c.onAccent, fontSize: 16, fontWeight: "600" },
    secondary: { alignItems: "center", marginTop: 16 },
    logo: { width: 220, height: 74, alignSelf: "center", marginBottom: 14 },
  });
