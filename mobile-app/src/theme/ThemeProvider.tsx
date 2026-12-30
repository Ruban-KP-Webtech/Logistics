// src/theme/ThemeProvider.tsx
// Holds the chosen mode, persists it, and hands the resolved palette down.
//
// Angular equivalent: a ThemeService with a BehaviorSubject plus a class on
// <body>. React Native has no cascade, so the palette travels by context and
// each screen builds its StyleSheet from it.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useColorScheme } from "react-native";

import {
  colorsFor,
  type ResolvedScheme,
  type ThemeColors,
  type ThemeMode,
} from "@/theme/tokens";
import { getThemeMode, saveThemeMode } from "@/lib/storage";

type ThemeContextValue = {
  /** What the user picked: system, light or dark. */
  mode: ThemeMode;
  /** What that resolves to right now. */
  scheme: ResolvedScheme;
  colors: ThemeColors;
  isDark: boolean;
  setMode: (mode: ThemeMode) => void;
  /** Sun/moon tap — flips to the opposite of what is on screen. */
  toggle: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Follows the phone's setting until the user picks a side.
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>("system");

  useEffect(() => {
    let alive = true;
    void getThemeMode().then((saved) => {
      if (alive && saved) setModeState(saved);
    });
    return () => {
      alive = false;
    };
  }, []);

  const scheme: ResolvedScheme =
    mode === "system" ? (systemScheme === "dark" ? "dark" : "light") : mode;

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    void saveThemeMode(next);
  }, []);

  // Toggling always pins an explicit choice — if we went back to "system"
  // the tap could appear to do nothing when the phone already matches.
  const toggle = useCallback(() => {
    setMode(scheme === "dark" ? "light" : "dark");
  }, [scheme, setMode]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      scheme,
      colors: colorsFor(scheme),
      isDark: scheme === "dark",
      setMode,
      toggle,
    }),
    [mode, scheme, setMode, toggle],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

/** Full theme context — mode, toggle, the lot. */
export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (ctx === null) {
    throw new Error("useTheme must be used inside <ThemeProvider>");
  }
  return ctx;
}

/**
 * Just the palette — what every screen needs.
 *
 *   const c = useThemeColors();
 *   const styles = useMemo(() => makeStyles(c), [c]);
 *
 * StyleSheet.create() at module scope runs once at import, so colours baked
 * in there can never change. That is why each screen builds its styles from
 * this inside the component instead.
 */
export function useThemeColors(): ThemeColors {
  return useTheme().colors;
}
