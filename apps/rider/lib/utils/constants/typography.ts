import { I18nManager } from "react-native";
import i18next from "i18next";

// Brand typography (B Burgers guide p.5) — Montserrat (LTR) / Cairo (Arabic).
//   role    Montserrat  Cairo
//   hero    800         900
//   title   700         700   (titles / products / prices)
//   button  600         700
//   body    400         400
//   label   500         500
// Mirrors apps/app/src/utils/typography.js.

export type FontRole = "hero" | "title" | "button" | "body" | "label";

export const FONT_FILES = {
  Montserrat400: require("../../assets/fonts/Montserrat/Montserrat_400Regular.ttf"),
  Montserrat500: require("../../assets/fonts/Montserrat/Montserrat_500Medium.ttf"),
  Montserrat600: require("../../assets/fonts/Montserrat/Montserrat_600SemiBold.ttf"),
  Montserrat700: require("../../assets/fonts/Montserrat/Montserrat_700Bold.ttf"),
  Montserrat800: require("../../assets/fonts/Montserrat/Montserrat_800ExtraBold.ttf"),
  Cairo400: require("../../assets/fonts/Cairo/Cairo_400Regular.ttf"),
  Cairo500: require("../../assets/fonts/Cairo/Cairo_500Medium.ttf"),
  Cairo700: require("../../assets/fonts/Cairo/Cairo_700Bold.ttf"),
  Cairo900: require("../../assets/fonts/Cairo/Cairo_900Black.ttf"),
};

const LATIN: Record<FontRole, string> = {
  hero: "Montserrat800",
  title: "Montserrat700",
  button: "Montserrat600",
  body: "Montserrat400",
  label: "Montserrat500",
};

const ARABIC: Record<FontRole, string> = {
  hero: "Cairo900",
  title: "Cairo700",
  button: "Cairo700",
  body: "Cairo400",
  label: "Cairo500",
};

export const usesArabicScript = (): boolean => {
  // The layout is right-to-left only for Arabic, and I18nManager knows that
  // before any module loads, so module-level StyleSheets get Cairo too.
  if (I18nManager.isRTL) return true;
  try {
    return i18next.dir?.(i18next.language) === "rtl";
  } catch {
    return false;
  }
};

// Resolved when called: inline styles built during render follow the active
// language; styles frozen in a module-level StyleSheet.create stay Latin.
export const font = (role: FontRole = "body"): string =>
  (usesArabicScript() ? ARABIC : LATIN)[role] ?? LATIN.body;
