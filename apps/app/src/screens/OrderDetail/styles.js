import { StyleSheet } from 'react-native'
import { alignment } from '../../utils/alignment'
import { scale, verticalScale } from '../../utils/scaling'

const styles = (props = null) =>
  StyleSheet.create({
    flex: {
      flex: 1
    },
    container: {
      ...alignment.PLmedium,
      ...alignment.PRmedium,
      ...alignment.PTlarge,
      ...alignment.PBlarge
    },
    marginBottom20: {
      ...alignment.MBlarge
    },
    marginBottom10: {
      ...alignment.MBsmall
    },

    orderReceipt: theme => ({
      elevation: 1,
      shadowColor: theme.shadow,
      shadowOffset: {
        width: 0,
        height: -verticalScale(2)
      },
      shadowOpacity: 0.08,
      shadowRadius: verticalScale(6),
      borderRadius: 16,
      backgroundColor: theme.white
    }),

    horizontalLine: {
      borderBottomColor: props !== null ? props?.horizontalLine : 'pink',
      borderBottomWidth: StyleSheet.hairlineWidth
    },
    review: {
      flexDirection: 'row',
      justifyContent: 'space-around'
    },
    floatView: {
      flexDirection: 'row',
      padding: 7,
      width: '60%',
      alignItems: 'center',
      borderRadius: 10,
      backgroundColor: '#1D1B19',
      margin: 15
    },
    bottomContainer: (theme) => ({
      position: 'absolute',
      bottom: 0,
      left: 0,
      width: '100%',
      // height: scale(80),
      backgroundColor: theme.themeBackground,
      justifyContent: 'center',
      ...alignment.Pmedium,
      borderColor: theme.borderLight,
      borderTopWidth: StyleSheet.hairlineWidth
    }),
    cancelButtonContainer: theme => ({
      borderColor: theme.carnelian,
      borderWidth: 1.5,
      borderRadius: 10
    }),
    dismissButtonContainer: theme => ({
      borderColor: theme.deepTurquoise,
      borderWidth: 1.5,
      borderRadius: 10
    })
  })
export default styles
