import { StyleSheet } from 'react-native'
import { scale } from '../../../utils/scaling'

const styles = (props = null) =>
  StyleSheet.create({
    section: {
      backgroundColor: props?.white || '#FFF'
    },
    header: {
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      paddingHorizontal: scale(20),
      paddingBottom: scale(12)
    },
    row: {
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      alignItems: 'center',
      gap: scale(14),
      paddingHorizontal: scale(20),
      paddingVertical: scale(13),
      borderTopWidth: scale(2),
      borderTopColor: props?.horizontalLine || '#D8D0BE'
    },
    index: {
      width: scale(24)
    },
    details: {
      flex: 1,
      gap: scale(3),
      minWidth: 0
    },
    addBtn: {
      width: scale(40),
      height: scale(40),
      borderRadius: 10,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: props?.deepTurquoise || '#006B64'
    }
  })

export default styles
