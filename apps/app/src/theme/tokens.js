// B Burgers design tokens — single source of truth for the brand.
// Source: B_Burgers_Brand_Guide.pdf (pages 4–5) — the written tokens there are
// authoritative over the concept imagery. Add new values here, never inline.

export const palette = {
  turquoise: '#2B9E96', // signature brand / selection (use Kohl text on it)
  deepTurquoise: '#006B64', // primary CTA / header (use white text on it)
  papyrus: '#E7DCBD', // secondary surfaces
  desertCream: '#F9F5E8', // main background
  kohl: '#1D1B19', // primary text
  carnelian: '#B5482E', // offers / error
  yellowOchre: '#E8A93A', // rewards / warning
  egyptianBlue: '#1E4FA0', // information
  malachite: '#1F6A4F', // success
  sandstone: '#D7B37D', // heritage textures
  gold: '#C29A45', // decorative accent
  white: '#FFFFFF', // surface / on deep turquoise
  border: '#D8D0BE', // dividers
  mutedText: '#6B655C' // secondary text
}

// Derived neutrals/tints. These are blends of palette colors (not new hues),
// needed where the old theme had a graded grey scale or a tinted fill.
export const derived = {
  surfaceMuted: '#F1EBDA', // papyrus 50% over desert cream — subtle fills / inputs
  kohlSoft: '#45403A', // kohl 85% over cream — tertiary text / icons
  textDisabled: '#A39C8F', // muted text lightened — placeholders / disabled
  turquoiseTint: '#DDEEEA', // turquoise ~15% over white — selected chip / soft CTA bg
  carnelianTint: '#F6E7E2', // carnelian ~12% over white — error input bg
  overlay: 'rgba(29, 27, 25, 0.5)',
  overlayStrong: 'rgba(29, 27, 25, 0.74)',
  placeholder: 'rgba(29, 27, 25, 0.4)'
}

export const spacing = { xxs: 4, xs: 8, sm: 16, md: 24, lg: 32, xl: 48 }

export const radius = { sm: 6, md: 10, lg: 16, pill: 999 }

export const fontSize = {
  display: 32,
  h1: 28,
  h2: 24,
  h3: 20,
  body: 16,
  small: 14,
  caption: 12
}

export const controls = {
  buttonHeight: 52,
  inputHeight: 48,
  touchTarget: 48,
  icon: 24,
  screenPadding: 16
}

export default { palette, derived, spacing, radius, fontSize, controls }
