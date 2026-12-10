import React, { useState } from "react";
import { View, ViewStyle, StyleProp } from "react-native";
import { SvgXml } from "react-native-svg";
import { brandSvgs } from "./brandSvgs";

// Renders the approved B Burgers SVGs exactly as supplied (assets/brand/).
// variant: primary (deep turquoise, on cream/white) | dark (Kohl) |
//          light (papyrus, on deep turquoise/Kohl) | white
// symbol: the standalone B; otherwise B + BURGERS.
type Variant = "primary" | "dark" | "light" | "white";

const KEY: Record<Variant, [keyof typeof brandSvgs, keyof typeof brandSvgs]> = {
  primary: ["primary", "symbolPrimary"],
  dark: ["dark", "symbolDark"],
  light: ["light", "symbolLight"],
  white: ["white", "symbolWhite"],
};

export function BrandLogo({
  variant = "primary",
  symbol = false,
  size = 120,
  style,
}: {
  variant?: Variant;
  symbol?: boolean;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const [full, sym] = KEY[variant];
  const height = size * (symbol ? 460 / 560 : 1);
  return (
    <View style={style} accessible accessibilityRole="image" accessibilityLabel="B Burgers">
      <SvgXml xml={brandSvgs[symbol ? sym : full]} width={size} height={height} />
    </View>
  );
}

// Restrained Egyptian geometric border; repeats to fill the parent width.
export function EgyptianDivider({ height = 12, style }: { height?: number; style?: StyleProp<ViewStyle> }) {
  const tileWidth = (480 / 144) * height;
  const [width, setWidth] = useState(0);
  const repeat = width ? Math.ceil(width / tileWidth) : 0;
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[{ flexDirection: "row", height, overflow: "hidden" }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {Array.from({ length: repeat }).map((_, i) => (
        <SvgXml key={i} xml={brandSvgs.pattern} width={tileWidth} height={height} />
      ))}
    </View>
  );
}
