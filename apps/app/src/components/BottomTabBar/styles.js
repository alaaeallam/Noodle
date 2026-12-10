import { StyleSheet } from 'react-native'
import { scale } from '../../utils/scaling'
import { palette } from '../../theme/tokens'

const styles = (props = null) =>
  StyleSheet.create({
    container: {
      justifyContent: 'space-around',
      backgroundColor: props?.white ?? palette.white,
      borderTopWidth: 1,
      borderTopColor: props?.border ?? palette.border
    },
    tab: {
      flex: 1,
      minHeight: scale(48),
      alignItems: 'center',
      justifyContent: 'center',
      gap: scale(3)
    },
    indicator: {
      width: scale(28),
      height: scale(3),
      borderBottomLeftRadius: 3,
      borderBottomRightRadius: 3,
      marginBottom: scale(5)
    }
  })

export default styles
