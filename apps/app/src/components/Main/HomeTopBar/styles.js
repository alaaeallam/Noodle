import { StyleSheet } from 'react-native'
import { scale } from '../../../utils/scaling'
import { palette } from '../../../theme/tokens'

// Translucent white on deep turquoise for the address pill / icon buttons.
const ON_PRIMARY_SURFACE = 'rgba(255,255,255,0.14)'
const ON_PRIMARY_BORDER = 'rgba(255,255,255,0.28)'

const styles = (props = null) =>
  StyleSheet.create({
    container: {
      backgroundColor: props?.deepTurquoise || palette.deepTurquoise,
      paddingBottom: scale(12)
    },
    topRow: {
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      alignItems: 'center',
      gap: scale(10),
      paddingHorizontal: scale(16)
    },
    addressPill: {
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      alignItems: 'center',
      gap: scale(6),
      minHeight: scale(40),
      paddingHorizontal: scale(12),
      borderRadius: 10,
      backgroundColor: ON_PRIMARY_SURFACE,
      borderWidth: 1,
      borderColor: ON_PRIMARY_BORDER,
      flexShrink: 1
    },
    addressToLabel: {
      color: props?.papyrus || palette.papyrus
    },
    addressText: {
      flexShrink: 1
    },
    iconButton: {
      width: scale(44),
      height: scale(44),
      borderRadius: 10,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: ON_PRIMARY_SURFACE,
      borderWidth: 1,
      borderColor: ON_PRIMARY_BORDER
    },
    cartButton: {
      marginLeft: props?.isRTL ? 0 : 'auto',
      marginRight: props?.isRTL ? 'auto' : 0,
      backgroundColor: props?.white || palette.white,
      borderWidth: 0
    },
    cartBadge: {
      position: 'absolute',
      top: scale(-6),
      right: scale(-6),
      minWidth: scale(20),
      height: scale(20),
      borderRadius: 10,
      paddingHorizontal: scale(4),
      backgroundColor: props?.carnelian || palette.carnelian,
      borderWidth: 2,
      borderColor: props?.deepTurquoise || palette.deepTurquoise,
      justifyContent: 'center',
      alignItems: 'center'
    }
  })

export default styles
