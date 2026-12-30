import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useMemo } from "react";
import { useThemeColors } from "@/theme/ThemeProvider";
import type { ThemeColors } from "@/theme/tokens";

export default function Index() {
  const c = useThemeColors();
  const styles = useMemo(() => makeStyles(c), [c]);
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" />
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
});
