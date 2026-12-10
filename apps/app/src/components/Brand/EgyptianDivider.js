import React, { useState } from 'react'
import { View } from 'react-native'
import { SvgXml } from 'react-native-svg'
import { brandSvgs } from './brandSvgs'

// Restrained Egyptian geometric border (assets/brand/egyptian-pattern.svg).
// The source tile is 480×144 (4 repeats of a 120-wide motif); it is drawn at
// the requested height and repeated to fill whatever width the parent gives. Use
// sparingly — section breaks, hero edges — per the guide's "restrained
// geometric patterns" rule. Decorative only, hidden from screen readers.
const TILE_W = 480
const TILE_H = 144

export default function EgyptianDivider({ height = 12, style }) {
  const tileWidth = (TILE_W / TILE_H) * height
  const [width, setWidth] = useState(0)
  const repeat = width ? Math.ceil(width / tileWidth) : 0
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[{ flexDirection: 'row', height, overflow: 'hidden' }, style]}
      accessibilityElementsHidden
      importantForAccessibility='no-hide-descendants'
    >
      {Array.from({ length: repeat }).map((_, i) => (
        <SvgXml key={i} xml={brandSvgs.pattern} width={tileWidth} height={height} />
      ))}
    </View>
  )
}
