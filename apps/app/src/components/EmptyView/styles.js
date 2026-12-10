import { scale } from '../../utils/scaling'
import { StyleSheet } from 'react-native'
import { alignment } from '../../utils/alignment'
import { buttonStyles } from '../../theme/components'

const styles = (props = null) =>
  StyleSheet.create({
    mainContainerEmpty: {
      backgroundColor: props !== null ? props?.themeBackground : 'transparent',
      paddingTop: scale(100)
    },
    subContainerImage: {
      flex: 1,
      justifyContent: 'center',
      alignContent: 'center'
    },
    imageContainer: {
      justifyContent: 'center',
      alignItems: 'center',
      ...alignment.MBlarge
    },
    descriptionEmpty: {
      justifyContent: 'center',
      alignItems: 'center',
      ...alignment.Plarge
    },
    emptyButton: {
      ...buttonStyles.base,
      ...buttonStyles.primary,
      width: '85%',
      justifyContent: 'center',
      alignItems: 'center',
      alignSelf: 'center'
    }
  })

export default styles
