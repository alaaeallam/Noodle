import React from 'react'
import { View, TouchableOpacity } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Feather } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import TextDefault from '../Text/TextDefault/TextDefault'
import { scale } from '../../utils/scaling'
import { font } from '../../utils/typography'
import styles from './styles'

// Simple line icons per the brand guide. Unknown routes fall back to a dot.
const ICONS = {
  Discovery: 'home',
  Restaurants: 'map-pin',
  Search: 'search',
  Profile: 'user'
}

function BottomTabBar({ state, descriptors, navigation, currentTheme }) {
  const insets = useSafeAreaInsets()
  const { i18n } = useTranslation()
  const isRTL = i18n?.dir?.() === 'rtl'

  return (
    <View
      accessibilityRole='tablist'
      style={[
        styles(currentTheme).container,
        { paddingBottom: insets.bottom + scale(6), flexDirection: isRTL ? 'row-reverse' : 'row' }
      ]}
    >
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key]
        const label = options.tabBarLabel ?? options.title ?? route.name
        const isFocused = state.index === index
        const color = isFocused ? currentTheme.deepTurquoise : currentTheme.mutedText

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true
          })
          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name)
          }
        }

        return (
          <TouchableOpacity
            key={route.key}
            activeOpacity={0.7}
            onPress={onPress}
            style={styles().tab}
            accessibilityRole='tab'
            accessibilityState={{ selected: isFocused }}
            accessibilityLabel={typeof label === 'string' ? label : route.name}
          >
            <View style={[styles(currentTheme).indicator, { backgroundColor: isFocused ? currentTheme.deepTurquoise : 'transparent' }]} />
            <Feather name={ICONS[route.name] ?? 'circle'} size={scale(22)} color={color} />
            <TextDefault small textColor={color} style={{ fontFamily: font(isFocused ? 'title' : 'label') }} numberOfLines={1}>
              {label}
            </TextDefault>
          </TouchableOpacity>
        )
      })}
    </View>
  )
}

export default BottomTabBar
