import { StyleSheet } from 'react-native'
import { alignment } from '../../utils/alignment'
import { scale } from '../../utils/scaling'

const styles = (props = null) =>
  StyleSheet.create({
    itemContainer: {
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      justifyContent:'space-between',
      alignItems: 'center',
    gap:scale(4),
      marginBottom:scale(15)
    },
    suggestItemImg:{
      aspectRatio: 6/8,
      height:scale(50) 
    },
    suggestItemImgContainer:{
      backgroundColor: '#F1EBDA',
      borderWidth:1,
      borderColor:'#D8D0BE',
      borderRadius:8,
      padding:scale(4),
     
    },
    divider:{
      width:scale(1),
      height:scale(15),
      backgroundColor: props !== null ? props?.verticalLine : '#D8D0BE'
    },
    actionContainer: {
      width: '30%',
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      backgroundColor: props !== null ? props?.newBorderColor : '#F1EBDA',
      borderRadius:40,
      borderWidth:1,
      borderColor:props !== null ? props?.iconBackground: '#fcfcfc',
    },
    actionContainerBtns: {
      width: scale(30),
      height:scale(30),
      borderRadius: scale(20),
      alignItems: 'center',
     justifyContent:'center'
    },
    minusBtn:{
      backgroundColor: '#fff',
    },
    plusBtn:{
      backgroundColor: '#1D1B19',
    },
    actionContainerView: {    
      justifyContent: 'center',
      alignItems: 'center',
    },
    additionalItem:{
      marginTop:scale(4),
      marginBottom:scale(2),
    },
    itemsDropdown:{
      borderLeftWidth:2.5,
      borderColor:'#D8D0BE',
      paddingLeft:scale(8),
      marginVertical:scale(3)
    }
  })
export default styles
