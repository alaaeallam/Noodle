import React, { useContext } from 'react'
import { View, TouchableOpacity } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import TextDefault from '../../components/Text/TextDefault/TextDefault'
import EmptyCart from '../../assets/SVG/imageComponents/EmptyCart'
import { scale } from '../../utils/scaling'
import styles from './styles'
import { useTranslation } from 'react-i18next'
import ThemeContext from '../../ui/ThemeContext/ThemeContext'
import { theme } from '../../utils/themeColors'
import { buttonText } from '../../theme/components'

const EmptyView = ({ title, description, buttonText, navigateTo = 'Main' }) => {
  const { t } = useTranslation()
  const navigation = useNavigation()
  const themeContext = useContext(ThemeContext)
  const currentTheme = theme[themeContext.ThemeValue]
  return (
    <View style={styles(currentTheme).mainContainerEmpty}>
      <View style={styles().subContainerImage}>
        <View style={styles().imageContainer}>
          <EmptyCart width={scale(200)} height={scale(200)} />
        </View>
        <View style={styles().descriptionEmpty}>
          <TextDefault center textColor={currentTheme.newFontcolor} H2>
            {t(title)}
          </TextDefault>
          <TextDefault center H4 textColor={currentTheme.fontSecondColor} style={{ marginTop: scale(8) }}>
            {t(description)}
          </TextDefault>
        </View>
        <TouchableOpacity
          activeOpacity={0.7}
          accessibilityRole='button'
          style={styles(currentTheme).emptyButton}
          onPress={() =>
            navigation.navigate({
              name: navigateTo,
              merge: true
            })
          }
        >
          <TextDefault
            textColor={currentTheme.white}
            center
            style={buttonText()}
          >
            {t(buttonText)}
          </TextDefault>
        </TouchableOpacity>
      </View>
    </View>
  )
}

export default EmptyView
