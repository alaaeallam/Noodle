import { StyleSheet } from 'react-native'
import { scale } from '../../../utils/scaling'

const styles = (props = null) =>
  StyleSheet.create({
    list: {
      flexGrow: 0
    },
    listContent: {
      gap: scale(8),
      paddingHorizontal: scale(16),
      paddingVertical: scale(14)
    }
  })

export default styles
