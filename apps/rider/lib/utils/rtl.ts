import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Updates from "expo-updates";
import { DevSettings, I18nManager } from "react-native";

// Arabic layout support. React Native mirrors the whole UI (rows, margins,
// padding, absolute left/right, text alignment) when I18nManager is in RTL
// mode, but the switch only applies after a restart. expo-localization is NOT
// configured with supportsRTL/forcesRTL (app.json), so it never overrides the
// choice made here — keep it that way, or it will reset RTL on every launch.

const RTL_LANGUAGES = ["ar"];
const ATTEMPT_KEY = "rtl-switch-attempt";

export const isRTLLanguage = (lng?: string | null) =>
  !!lng && RTL_LANGUAGES.includes(lng.split("-")[0]);

// Mirror a directional icon (arrows, chevrons) in RTL.
export const flipInRTL = I18nManager.isRTL ? { transform: [{ scaleX: -1 }] } : undefined;

async function restartApp() {
  try {
    await Updates.reloadAsync();
  } catch {
    // Dev builds: expo-updates can't reload, the dev menu reload can.
    if (__DEV__) DevSettings.reload();
  }
}

/**
 * Make the layout direction match `lng`; restarts the app when it has to
 * change. Returns true if a change was requested.
 *
 * Loop guard: if a restart for the same direction already happened and the
 * direction still doesn't match (e.g. RTL unsupported in this runtime), give
 * up instead of restarting again. `force` (an explicit language choice) skips
 * the guard.
 */
export async function syncLayoutDirection(
  lng?: string | null,
  { force = false }: { force?: boolean } = {}
): Promise<boolean> {
  const wantRTL = isRTLLanguage(lng);
  if (I18nManager.isRTL === wantRTL) {
    await AsyncStorage.removeItem(ATTEMPT_KEY);
    return false;
  }

  const previous = await AsyncStorage.getItem(ATTEMPT_KEY);
  if (!force && previous === String(wantRTL)) return false;

  I18nManager.allowRTL(wantRTL);
  I18nManager.forceRTL(wantRTL);
  await AsyncStorage.setItem(ATTEMPT_KEY, String(wantRTL));
  await restartApp();
  return true;
}
