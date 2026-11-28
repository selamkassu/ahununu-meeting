/**
 * Ahununu Logistics — Mobile Design System Tokens
 * Aligned 1:1 with frontend/tailwind.config.js and frontend/src/index.css
 */

export const COLORS = {
  brand: "#0B7A6B",
  brandLight: "#0D9A87",
  brandDark: "#085E52",
  brandTint: "rgba(11, 122, 107, 0.10)",
  brandSoft: "#EDF7F5",

  accent: "#AED580",
  accentLight: "#C5E8A0",
  accentDark: "#7DAA50",
  accentTint: "rgba(174, 213, 128, 0.28)",

  // Neutrals (slate2 scale)
  canvas: "#F6F7F9",
  surface: "#FFFFFF",
  surfaceSubtle: "#EEF1F4",
  border: "#E4E7EC",
  borderStrong: "#CBD2DA",

  ink: "#16202A",
  inkSecondary: "#28394A",
  inkBody: "#3B5166",
  inkMuted: "#5B6B7A",
  inkSubtle: "#98A5B3",

  // Semantic
  success: "#1F9D63",
  successBg: "#ECFDF5",
  successBorder: "#A7F3D0",
  successText: "#065F46",

  warning: "#D97706",
  warningBg: "#FFFBEB",
  warningBorder: "#FDE68A",
  warningText: "#92400E",

  danger: "#D64545",
  dangerBg: "#FEF2F2",
  dangerBorder: "#FECACA",
  dangerText: "#991B1B",

  info: "#0284C7",
  infoBg: "#F0F9FF",
  infoBorder: "#BAE6FD",
  infoText: "#075985",

  white: "#FFFFFF",
  black: "#000000",
} as const;

export const AVATAR_PALETTE = [
  { name: "Brand Teal", hex: "#0B7A6B" },
  { name: "Brand Light", hex: "#AED580" },
  { name: "Emerald", hex: "#1F9D63" },
  { name: "Sky Blue", hex: "#0284C7" },
  { name: "Indigo", hex: "#4F46E5" },
  { name: "Purple", hex: "#7C3AED" },
  { name: "Rose", hex: "#E11D48" },
  { name: "Amber", hex: "#D97706" },
  { name: "Slate", hex: "#475569" },
] as const;

export const FONTS = {
  regular: "Roboto_400Regular",
  medium: "Roboto_500Medium",
  bold: "Roboto_700Bold",
  mono: "IBMPlexMono_400Regular",
  monoBold: "IBMPlexMono_600SemiBold",
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const RADII = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 18,
  full: 9999,
} as const;
