// src/theme/tokens.ts
// Semantic colour tokens for light and dark.
//
// The light values are the exact hexes the screens already hardcode, so
// switching a screen over to tokens changes nothing visually — light mode
// stays pixel-identical and dark mode is purely additive. If you ever see a
// light-mode difference after a migration, it is a mapping bug, not a design
// decision.
//
// Angular equivalent: CSS custom properties on :root plus a [data-theme]
// override, except React Native has no cascade so the values are passed
// down through context instead.

export type ThemeColors = {
  /** Screen background, behind cards. */
  bg: string;
  /** Card / sheet / header surface. */
  card: string;
  /** A slightly recessed surface — chips, inert pills. */
  subtle: string;
  /** Input and card borders. */
  border: string;
  /** Hairline dividers inside a card. */
  line: string;

  /** Primary body text. */
  text: string;
  /** Secondary text — labels, field names. */
  text2: string;
  /** Muted text — meta, helper lines. */
  muted: string;
  /** Faintest text — timestamps, placeholders. */
  faint: string;

  /** Brand blue (web --primaryRGB 1,104,221), used for links and the active state. */
  primary: string;
  /** Soft brand wash behind icons and pills. */
  primaryTint: string;
  /** Text that sits on a filled accent button — white in both themes. */
  onAccent: string;

  /** Danger text (not the STATUS.critical fill). */
  danger: string;

  /* Soft status washes. severityTint() mixes with white, which is wrong on a
     dark surface, so the few places that need a coloured background use
     these instead. */
  okTint: string;
  warnTint: string;
  dangerTint: string;
  /** Border for a danger-tinted card. */
  dangerBorder: string;
  /** Border for a warning-tinted card. */
  warnBorder: string;
  /** A primary that is quiet enough for a dashed drop zone. */
  primarySoft: string;

  /** Modal scrim. */
  backdrop: string;
  /** Row press highlight. */
  ripple: string;
};

export const lightColors: ThemeColors = {
  bg: "#f7f8fa",
  card: "#ffffff",
  subtle: "#f3f4f6",
  border: "#e5e7eb",
  line: "#eef0f3",

  text: "#111827",
  text2: "#4b5563",
  muted: "#6b7280",
  faint: "#9ca3af",

  primary: "#0168dd",
  primaryTint: "#e6f0fc",
  onAccent: "#ffffff",

  danger: "#b91c1c",

  okTint: "#e7f6e7",
  warnTint: "#fff5e0",
  dangerTint: "#fdecec",
  dangerBorder: "#fde0e0",
  warnBorder: "#fde68a",
  primarySoft: "#b9d3f5",

  backdrop: "rgba(0,0,0,0.35)",
  ripple: "rgba(0,0,0,0.05)",
};

export const darkColors: ThemeColors = {
  // Not pure black: a near-black keeps the card edges visible on OLED and
  // avoids the smearing you get scrolling white text on #000.
  bg: "#0f1115",
  card: "#171a21",
  subtle: "#20242d",
  border: "#2b3039",
  line: "#242933",

  text: "#e8eaed",
  text2: "#b9bfc9",
  muted: "#8b93a1",
  faint: "#6c7483",

  // Lifted off the brand blue: #0168dd on a dark card fails contrast.
  primary: "#5b9cff",
  primaryTint: "#16243d",
  onAccent: "#ffffff",

  danger: "#f87171",

  okTint: "#13291a",
  warnTint: "#2e2512",
  dangerTint: "#2e1618",
  dangerBorder: "#4a2327",
  warnBorder: "#4a3a17",
  primarySoft: "#33415c",

  backdrop: "rgba(0,0,0,0.6)",
  ripple: "rgba(255,255,255,0.06)",
};

export type ThemeMode = "system" | "light" | "dark";
export type ResolvedScheme = "light" | "dark";

export function colorsFor(scheme: ResolvedScheme): ThemeColors {
  return scheme === "dark" ? darkColors : lightColors;
}
