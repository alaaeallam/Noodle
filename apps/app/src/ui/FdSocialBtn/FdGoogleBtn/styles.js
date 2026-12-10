import { Dimensions, StyleSheet } from 'react-native'
import { alignment } from '../../../utils/alignment'
import { textStyles } from '../../../utils/textStyles'
import { scale } from '../../../utils/scaling'
const { height } = Dimensions.get('window')

const styles = (props = null) =>
  StyleSheet.create({
  mainContainer: {
    width: '90%',
    alignSelf: 'center',
    minHeight: scale(52),
    flexDirection: props?.isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: scale(1),
    borderColor: props !== null ? props?.border : "#D8D0BE",
    gap: scale(15)
  }
  })
export default styles

