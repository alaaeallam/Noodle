import { StyleSheet } from 'react-native'
import { scale } from '../../../utils/scaling'

const styles = (props = null) =>
  StyleSheet.create({
    modal: {
      backgroundColor: props?.white || '#FFF'
    },
    handle: {
      backgroundColor: props?.horizontalLine || '#D8D0BE'
    },
    header: {
      paddingHorizontal: scale(20),
      paddingTop: scale(18),
      paddingBottom: scale(14),
      borderBottomWidth: scale(2),
      borderBottomColor: props?.horizontalLine || '#D8D0BE'
    },
    row: {
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      alignItems: 'center',
      gap: scale(14),
      paddingHorizontal: scale(20),
      paddingVertical: scale(15),
      borderBottomWidth: scale(2),
      borderBottomColor: props?.horizontalLine || '#D8D0BE'
    },
    rowActive: {
      backgroundColor: props?.newButtonBackground || '#DDEEEA'
    },
    details: {
      flex: 1,
      gap: scale(2),
      minWidth: 0
    }
  })

export default styles
