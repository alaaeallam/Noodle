import { derived as d, palette as p } from "./tokens";

// B Burgers palette — values come from ./tokens.ts (mirrors apps/store and the customer app's
// src/utils/themeColors.js). Legacy key names are kept so every screen using
// `appTheme.xxx` picks the brand up without edits.
//
// Single-theme brand: the guide defines no dark mode, so `dark` IS `light`.
// Several components put theme text on hard-coded white cards; a divergent
// dark palette would turn that text invisible under system Dark Mode.
const brand = {
  // raw tokens for new code
  ...p,
  ...d,

  primary: p.deepTurquoise,
  themeBackground: p.desertCream,
  iconColor: d.kohlSoft,
  tagColor: p.deepTurquoise,
  iconPink: p.deepTurquoise,
  radioColor: p.white,
  radioOuterColor: p.deepTurquoise,
  spinnerColor: p.deepTurquoise,
  orderComplete: p.malachite,
  orderUncomplete: p.carnelian,
  horizontalLine: p.border,
  buttonBackground: p.deepTurquoise,
  buttonText: p.white,
  buttonBackgroundPink: p.deepTurquoise,
  buttonTextPink: p.white,
  textErrorColor: p.carnelian,
  headerBackground: p.deepTurquoise,
  headerText: p.white,
  fontMainColor: p.kohl,
  fontSecondColor: p.mutedText,
  cartContainer: p.white,
  startColor: p.deepTurquoise,
  white: p.white,
  black: p.kohl,
  tabNaviatorBackground: p.white,
  secondaryTextColor: p.mutedText,
  lowOpacityPrimaryColor: "rgba(0, 107, 100, 0.08)",
  mainTextColor: p.kohl,
  switchButtonColor: p.deepTurquoise,
  sidebarIconBackground: d.surfaceMuted,
  borderLineColor: p.border,
  gray: p.border,
  screenBackground: p.desertCream,
  linkColor: p.deepTurquoise,
  error: p.carnelian,
  mapBackground: p.white,
};

export const Colors = {
  light: brand,
  dark: brand,
};
