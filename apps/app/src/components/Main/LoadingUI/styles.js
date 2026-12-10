import { scale } from '../../../utils/scaling'
import { Dimensions, StyleSheet } from 'react-native'
const styles = (props = null) =>
  StyleSheet.create({
    screenBackground: {
      backgroundColor: props != null ? props?.themeBackground : '#FFF'
    },
    placeHolderFadeColor: {
      backgroundColor: props != null ? props?.gray : '#A39C8F'
    },
    placeHolderContainer: {
      backgroundColor: props != null ? props?.cartContainer : '#A39C8F',
      borderRadius: scale(3),
      elevation: scale(3),
      marginBottom: scale(12),
      padding: scale(12)
    },
    height200: {
      height: scale(200)
    },
    brandsPlaceHolderContainer: {
      backgroundColor: props != null ? props?.cartContainer : '#A39C8F',
      borderRadius: scale(3),
      paddingHorizontal: scale(20)
    },
    height80: {
      height: scale(80)
    }
  })

export default styles
