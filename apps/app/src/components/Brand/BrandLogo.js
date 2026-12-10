import React from 'react'
import { View } from 'react-native'
import { SvgXml } from 'react-native-svg'
import { brandSvgs } from './brandSvgs'

// Renders the approved B Burgers SVGs exactly as supplied in assets/brand/.
//
// variant:
//   'primary' — deep turquoise, for cream/white backgrounds (default)
//   'dark'    — Kohl, for light backgrounds where turquoise would clash
//   'light'   — papyrus, for deep turquoise / Kohl backgrounds
//   'white'   — white, for photography / deep turquoise
// symbol: true → the standalone B (navigation, compact headers); false → B + BURGERS
//
// Give either `size` (width; height follows the logo's aspect ratio) or both.
const ASPECT = { full: 1, symbol: 460 / 560 }

const KEY = {
  primary: ['primary', 'symbolPrimary'],
  dark: ['dark', 'symbolDark'],
  light: ['light', 'symbolLight'],
  white: ['white', 'symbolWhite']
}

export default function BrandLogo({ variant = 'primary', symbol = false, size = 120, style, accessibilityLabel = 'B Burgers' }) {
  const [fullKey, symbolKey] = KEY[variant] ?? KEY.primary
  const xml = brandSvgs[symbol ? symbolKey : fullKey]
  const width = size
  const height = size * (symbol ? ASPECT.symbol : ASPECT.full)

  return (
    <View style={style} accessible accessibilityRole='image' accessibilityLabel={accessibilityLabel}>
      <SvgXml xml={xml} width={width} height={height} />
    </View>
  )
}
