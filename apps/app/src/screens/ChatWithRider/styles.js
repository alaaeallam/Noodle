import { StyleSheet, Platform } from 'react-native'
import { scale } from '../../utils/scaling'
import { fontStyles } from '../../utils/fontStyles'

import { palette, derived } from '../../theme/tokens'

const BLACK = palette.kohl
const RED = palette.deepTurquoise // legacy name: the primary brand color
const CREAM = palette.desertCream
const BORDER = palette.border
const GRAY = palette.mutedText

const styles = () =>
  StyleSheet.create({
    chatSec: {
      flex: 1,
      backgroundColor: CREAM
    },
    header: {
      backgroundColor: RED,
      paddingTop: Platform.OS === 'android' ? scale(24) : 0
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: scale(14),
      paddingHorizontal: scale(20),
      paddingTop: scale(14),
      paddingBottom: scale(6)
    },
    headerIconOutlined: {
      width: scale(34),
      height: scale(34),
      borderWidth: 2,
      borderColor: 'rgba(255,255,255,0.34)',
      alignItems: 'center',
      justifyContent: 'center'
    },
    headerIconFilled: {
      width: scale(34),
      height: scale(34),
      backgroundColor: RED,
      alignItems: 'center',
      justifyContent: 'center'
    },
    headerTitle: {
      flex: 1,
      textAlign: 'center',
      color: '#FFF',
      fontFamily: fontStyles.Anton,
      fontSize: scale(18),
    },
    orderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: scale(10),
      paddingHorizontal: scale(20),
      paddingBottom: scale(14)
    },
    orderLabel: {
      color: GRAY,
      fontFamily: fontStyles.label,
      fontSize: scale(12),
    },
    orderBadge: {
      backgroundColor: RED,
      paddingHorizontal: scale(10),
      paddingVertical: scale(5)
    },
    orderBadgeText: {
      color: '#FFF',
      fontFamily: fontStyles.Anton,
      fontSize: scale(14),
    },
    totalAmount: {
      marginLeft: 'auto',
      color: '#FFF',
      fontFamily: fontStyles.Anton,
      fontSize: scale(17)
    },
    riderBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: scale(10),
      paddingHorizontal: scale(20),
      paddingVertical: scale(11),
      backgroundColor: '#FFF',
      borderBottomWidth: 2,
      borderBottomColor: BORDER
    },
    riderDot: {
      width: scale(9),
      height: scale(9),
      backgroundColor: RED
    },
    riderName: {
      color: BLACK,
      fontFamily: fontStyles.Archivo800,
      fontSize: scale(13),
    },
    quickRepliesContainer: {
      gap: scale(8),
      paddingHorizontal: scale(20),
      paddingTop: scale(12),
      paddingBottom: scale(4)
    },
    quickReplyChip: {
      paddingHorizontal: scale(12),
      paddingVertical: scale(8),
      backgroundColor: '#FFF',
      borderWidth: 2,
      borderColor: BLACK
    },
    quickReplyText: {
      color: BLACK,
      fontFamily: fontStyles.Archivo800,
      fontSize: scale(12),
    },
    toolbarWrapper: {
      backgroundColor: CREAM
    },
    inputToolbar: {
      backgroundColor: palette.white,
      borderTopColor: BORDER,
      paddingHorizontal: scale(10),
      paddingVertical: scale(8),
      borderTopWidth: 1
    },
    actionButton: {
      width: scale(40),
      height: scale(40),
      marginRight: scale(6),
      marginBottom: scale(2),
      backgroundColor: RED,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center'
    },
    sendButton: {
      width: scale(40),
      height: scale(40),
      marginLeft: scale(6),
      marginBottom: scale(2),
      backgroundColor: RED,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center'
    },
    composer: {
      flex: 1,
      backgroundColor: derived.surfaceMuted,
      borderRadius: 10,
      color: BLACK,
      fontSize: scale(15),
      fontFamily: fontStyles.body,
      paddingHorizontal: scale(14),
      paddingVertical: scale(10),
      marginVertical: scale(4),
      alignSelf: 'center'
    },
    username: {
      color: GRAY,
      fontFamily: fontStyles.label,
      fontSize: scale(12),
      marginBottom: 2
    },
    bubbleTextRight: {
      fontFamily: fontStyles.body,
      fontSize: scale(15),
      lineHeight: scale(21),
      padding: scale(10),
      color: '#FFF',
      backgroundColor: RED,
      borderRadius: 16,
      overflow: 'hidden'
    },
    bubbleTextLeft: {
      fontFamily: fontStyles.body,
      fontSize: scale(15),
      lineHeight: scale(21),
      padding: scale(10),
      color: BLACK,
      backgroundColor: '#FFF',
      borderWidth: 1,
      borderColor: BORDER,
      borderRadius: 16,
      overflow: 'hidden'
    },
    timeText: {
      color: GRAY,
      fontSize: scale(11)
    },
    messagesContainer: {
      backgroundColor: CREAM,
      paddingHorizontal: scale(4)
    }
  })

export default styles
