import "expo-dev-client";
import * as SplashScreen from "expo-splash-screen";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { BrandLogo } from "@/lib/ui/useable-components/brand";
import { palette } from "@/lib/utils/constants/tokens";

// Continues the native splash (B Burgers logo on Desert Cream) and fades it
// out over the app. The app underneath always renders, so nothing here can
// strand the user. Replaces the old template splash video.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function AnimatedSplashScreen({ children }: any) {
  const opacity = useSharedValue(1);
  const [showOverlay, setShowOverlay] = useState(true);

  const dismissOverlay = useCallback(() => {
    opacity.value = withTiming(0, { duration: 300, easing: Easing.out(Easing.exp) });
    setTimeout(() => setShowOverlay(false), 350);
  }, [opacity]);

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
    const timer = setTimeout(dismissOverlay, 600);
    return () => clearTimeout(timer);
  }, [dismissOverlay]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <View style={{ flex: 1 }}>
      {children}
      {showOverlay && (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.overlay, animatedStyle]}
        >
          <BrandLogo variant="primary" size={180} />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    backgroundColor: palette.desertCream,
    alignItems: "center",
    justifyContent: "center",
  },
});
