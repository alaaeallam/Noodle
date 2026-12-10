import { scale } from '../../utils/scaling'
import { StyleSheet } from 'react-native'
const styles = (props = null) =>
  StyleSheet.create({
    mainContainer: {
      // mutedText keeps the unchecked box visible (>=3:1) on cream
      borderColor: props !== null ? props?.mutedText : '#6B655C',
      borderRadius: 6,
      borderWidth: scale(1.5),
      width: scale(20),
      height: scale(20),
      justifyContent: 'center',
      alignItems: 'center'
    }
  })
export default styles
