// B Burgers design tokens — single source of truth for the brand.
// Mirrors apps/app/src/theme/tokens.js (source: B_Burgers_Brand_Guide.pdf p.4–5).
// Keep the two files identical when the brand changes.

export const palette = {
  turquoise: "#2B9E96", // signature brand / selection (Kohl text on it)
  deepTurquoise: "#006B64", // primary CTA / header (white text on it)
  papyrus: "#E7DCBD", // secondary surfaces
  desertCream: "#F9F5E8", // main background
  kohl: "#1D1B19", // primary text
  carnelian: "#B5482E", // offers / error
  yellowOchre: "#E8A93A", // rewards / warning
  egyptianBlue: "#1E4FA0", // information
  malachite: "#1F6A4F", // success
  sandstone: "#D7B37D", // heritage textures
  gold: "#C29A45", // decorative accent
  white: "#FFFFFF",
  border: "#D8D0BE", // dividers
  mutedText: "#6B655C", // secondary text
} as const;

// Blends of palette colours (not new hues).
export const derived = {
  surfaceMuted: "#F1EBDA",
  kohlSoft: "#45403A",
  textDisabled: "#A39C8F",
  turquoiseTint: "#DDEEEA",
  carnelianTint: "#F6E7E2",
  overlay: "rgba(29, 27, 25, 0.5)",
} as const;

export const spacing = { xxs: 4, xs: 8, sm: 16, md: 24, lg: 32, xl: 48 } as const;
export const radius = { sm: 6, md: 10, lg: 16, pill: 999 } as const;
export const fontSize = { display: 32, h1: 28, h2: 24, h3: 20, body: 16, small: 14, caption: 12 } as const;
export const controls = { buttonHeight: 52, inputHeight: 48, touchTarget: 48, icon: 24, screenPadding: 16 } as const;
