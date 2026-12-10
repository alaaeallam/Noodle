import React from 'react'
import { FlatList, TouchableOpacity } from 'react-native'
import { useTranslation } from 'react-i18next'
import TextDefault from '../../Text/TextDefault/TextDefault'
import styles from './styles'
import { chip } from '../../../theme/components'

function CategoryChips({ currentTheme, cuisines, selectedCuisine, onSelect, allLabel }) {
  const { t, i18n } = useTranslation()
  const isRTL = i18n.dir() === 'rtl'

  if (!cuisines || cuisines.length === 0) return null

  const data = [{ _id: 'all', name: allLabel || t('allCategories') }, ...cuisines]

  return (
    <FlatList
      horizontal
      style={styles().list}
      data={data}
      keyExtractor={(item) => item._id}
      showsHorizontalScrollIndicator={false}
      inverted={isRTL}
      contentContainerStyle={styles(currentTheme).listContent}
      renderItem={({ item }) => {
        const isActive = item._id === 'all' ? !selectedCuisine : selectedCuisine?._id === item._id
        return (
          <TouchableOpacity
            activeOpacity={0.7}
            style={chip(isActive).container}
            onPress={() => onSelect(item._id === 'all' ? null : item)}
            accessibilityRole='button'
            accessibilityState={{ selected: isActive }}
          >
            {/* Selected = signature turquoise with Kohl text (brand guide) */}
            <TextDefault small textColor={currentTheme.kohl} style={chip(isActive).text}>
              {item.name}
            </TextDefault>
          </TouchableOpacity>
        )
      }}
    />
  )
}

export default CategoryChips
