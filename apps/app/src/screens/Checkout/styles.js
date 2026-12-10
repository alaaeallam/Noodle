import { verticalScale, scale } from '../../utils/scaling'
import { StyleSheet } from 'react-native'
import { alignment } from '../../utils/alignment'
import { fontStyles } from '../../utils/fontStyles'

const styles = (props = null) =>
  StyleSheet.create({
    flex: {
      flex: 1
    },

    sectionCard: {
      backgroundColor: props != null ? props?.white : '#FFF',
      borderWidth: scale(2),
      borderColor: props != null ? props?.borderColor : '#D8D0BE',
      marginHorizontal: scale(16),
      marginTop: scale(10),
      padding: scale(14)
    },

    pT10: {
      ...alignment.PTsmall
    },

    mB10: {
      ...alignment.MBsmall
    },
    map: {
      width: '100%',
      height: '100%'
    },
    width100: {
      width: '100%'
    },
    width30: {
      width: '30%'
    },
    screenBackground: {
      backgroundColor: props != null ? props?.themeBackground : '#FFF'
    },
    mainContainer: {
      flex: 1,
      backgroundColor: props !== null ? props?.themeBackground : 'transparent'
      //...alignment.PTsmall
    },
    paymentSecInner: {
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      width: '100%',
      backgroundColor: props !== null ? props?.themeBackground : 'transparent',
      ...alignment.MTxSmall
    },
    totalOrder: {
      color: props != null ? props?.fontNewColor : '#6B655C',
      marginBottom: scale(12)
    },
    termsContainer: {
      ...alignment.PLmedium,
      ...alignment.PRmedium
    },
    tipSec: {
      ...alignment.MLmedium,
      ...alignment.MRmedium,
      marginVertical: scale(22)
    },
    tipRow: {
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: scale(8)
    },
    itemContainer: {
      width: '100%',
      backgroundColor: props !== null ? props?.backgroundColor : 'transparent'
    },
    priceContainer: {
      backgroundColor: props != null ? props?.white : '#FFF',
      borderWidth: scale(2),
      borderColor: props != null ? props?.borderColor : '#D8D0BE',
      borderRadius: 10,
      marginHorizontal: scale(16),
      marginTop: scale(10),
      padding: scale(14)
    },
    modal: {
      backgroundColor: props != null ? props?.cardBackground : '#FFF',
      borderTopEndRadius: scale(20),
      borderTopStartRadius: scale(20),
      shadowOpacity: 0,
      paddingTop: 24,
      paddingBottom: 24,
      paddingLeft: 16,
      paddingRight: 16,
      borderTopWidth: 1,
      borderLeftWidth: 1,
      borderRightWidth: 1,
      borderColor: props !== null ? props?.customBorder : '#6B655C',
      justifyContent: 'space-between'
    },
    overlay: {
      backgroundColor: props !== null ? props?.backgroundColor2 : 'transparent'
    },
    handle: {
      width: 150,
      backgroundColor: props !== null ? props?.hex : '#A39C8F'
    },
    floatView: {
      width: '100%',
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      alignItems: 'center'
    },
    floatLeft: {
      width: '30%',
      textAlign: 'left'
    },
    floatRight: {
      width: '70%',
      textAlign: 'right'
    },
    horizontalLine: {
      borderWidth: 0.5,
      borderColor: props !== null ? props?.iconBackground : 'white'
    },
    horizontalLine2: {
      marginVertical: scale(11)
    },
    horizontalLine2Thin: {
      height: scale(2),
      backgroundColor: props != null ? props?.gray100 : '#F9F5E8',
      marginVertical: scale(10)
    },
    deliveryTime: {
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      alignItems: 'center',
      margin: scale(5),
      ...alignment.PLxSmall
    },

    suggestedItems: {
      paddingBottom: scale(30),
      ...alignment.PLlarge
    },
    suggestItemDesciption: {
      ...alignment.PRlarge
    },
    suggestItemImg: {
      width: '100%',
      // aspectRatio: 18/8,
      height: scale(70)
    },
    suggestItemContainer: {
      borderWidth: 1,
      borderColor: '#D8D0BE',
      borderRadius: 16,
      padding: scale(8),
      width: scale(120),
      marginTop: scale(14)
    },
    suggestItemImgContainer: {
      backgroundColor: '#F1EBDA',
      borderWidth: 1,
      borderColor: '#D8D0BE',
      borderRadius: 10,
      padding: scale(4)
    },
    suggestItemName: {
      marginVertical: scale(5)
    },
    suggestItemPrice: {
      marginTop: scale(5)
    },
    addToCart: {
      width: scale(25),
      height: scale(25),
      borderRadius: 10,
      backgroundColor: '#000',
      justifyContent: 'center',
      alignItems: 'center'
    },

    buttonContainer: {
      ...alignment.PLmedium,
      ...alignment.PRmedium,
      ...alignment.PBlarge
    },
    changeBtn: {
      backgroundColor: props !== null ? props?.main : 'gray',
      justifyContent: 'center',
      alignItems: 'center',
      width: scale(80),
      height: scale(30),
      borderRadius: 10
    },
    changeBtnInner: {
      display: 'flex',
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      alignItems: 'center',
      gap: 5
    },
    button: {
      backgroundColor: props !== null ? props?.main : 'gray',
      justifyContent: 'center',
      alignItems: 'center',
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      height: scale(50),
      borderRadius: 10
    },
    buttonDisabled: {
      backgroundColor: props !== null ? props?.white : 'white',
      borderWidth: 1,
      borderColor: props !== null ? props?.black : 'black'
    },

    // totalBill:{
    //   fontSize:scale(27)
    // },
    // buttontLeft: {
    //   width: '35%',
    //   height: '50%',
    //   justifyContent: 'center'
    // },
    // buttonLeftCircle: {
    //   backgroundColor: props != null ? props?.black : 'black',
    //   justifyContent: 'center',
    //   alignItems: 'center',
    //   width: scale(18),
    //   height: scale(18),
    //   borderRadius: 0
    // },
    // iconStyle: {
    //   height: verticalScale(18),
    //   width: verticalScale(18)
    // },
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
    image: {
      width: scale(100),
      height: scale(100)
    },
    descriptionEmpty: {
      justifyContent: 'center',
      alignItems: 'center',
      ...alignment.Plarge
    },
    emptyButton: {
      backgroundColor: props !== null ? props?.newheaderColor : 'transparent',
      width: '70%',
      height: scale(40),
      borderRadius: 10,
      justifyContent: 'center',
      alignItems: 'center',
      alignSelf: 'center'
    },
    placeHolderContainer: {
      backgroundColor: props != null ? props?.cartContainer : '#A39C8F',
      borderRadius: 16,
      elevation: 3,
      marginBottom: 12,
      padding: 12
    },
    placeHolderFadeColor: {
      backgroundColor: props != null ? props?.gray : '#A39C8F'
    },
    height100: {
      height: 100
    },
    height60: {
      height: 60
    },
    trashIcon: {
      backgroundColor: 'red',
      width: '100%',
      height: '100%',
      justifyContent: 'center',
      alignItems: 'center'
    },
    trashContainer: {
      ...alignment.PLmedium,
      ...alignment.MBxSmall,
      justifyContent: 'center',
      alignItems: 'center',
      width: '20%'
    },

    buttonInline: {
      width: '100%',
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      justifyContent: 'space-between'
      // gap:scale(8),
    },
    labelButton: {
      borderRadius: 10,
      width: '23%',
      borderWidth: scale(2),
      borderColor: props !== null ? props?.borderColor : '#D8D0BE',
      backgroundColor: props !== null ? props?.white : '#FFF',
      justifyContent: 'center',
      alignItems: 'center',
      height: scale(42)
    },
    activeLabel: {
      borderRadius: 10,
      backgroundColor: props !== null ? props?.black : '#1D1B19',
      width: '23%',
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: scale(2),
      borderColor: props !== null ? props?.black : '#1D1B19',
      height: scale(42)
    },
    customTipRow: {
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      alignItems: 'center',
      gap: scale(8),
      marginTop: scale(8)
    },
    customTipInput: {
      flex: 1,
      height: scale(37)
    },
    customTipApplyBtn: {
      height: scale(37),
      paddingHorizontal: scale(16),
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: props !== null ? props?.main : 'transparent'
    },
    headerContainer: {
      backgroundColor: props !== null ? props?.themeBackground : '#2B9E96'
    },
    mapView: {
      height: scale(119)
    },
    marker: {
      width: 50,
      height: 50,
      position: 'absolute',
      top: '50%',
      left: '50%',
      zIndex: 1,
      translateX: -25,
      translateY: -25,
      justifyContent: 'center',
      alignItems: 'center',
      transform: [{ translateX: -25 }, { translateY: -25 }]
    },
    voucherSec: {
      ...alignment.PLmedium,
      ...alignment.PRmedium
    },
    voucherSecInner: {
      display: 'flex',
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      alignItems: 'center',
      gap: scale(5),
      marginTop: scale(10),
      marginBottom: scale(10)
    },
    paymentSec: {
      ...alignment.PLmedium,
      ...alignment.PRmedium,
      marginTop: scale(13)
    },

    imageContainer: {
      display: 'flex',
      width: '100%',
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      justifyContent: 'center',
      alignItems: 'center'
    },
    cartInnerContainer: {
      marginTop: 4,
      padding: 6,
      backgroundColor: props != null ? props?.black : '#A39C8F',
      width: '50%',
      borderRadius: 10
    },
    couponContainer: {
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      justifyContent: 'flex-end'
    },
    tipContainer: {
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      justifyContent: 'flex-end',
      alignItems: 'center'
    },
    billsec: {
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      justifyContent: 'space-between',
      alignItems: 'center'
    },
    changeAddressContainer: {
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center'
    },
    changeAddressBtn: {
      borderRadius: 10,
      backgroundColor: props != null ? props?.main : '#A39C8F',
      width: '40%',
      justifyContent: 'center',
      alignItems: 'center',
      height: scale(30)
    },
    addressAllignment: {
      // display: 'flex',
      // flexDirection: 'column',
      // // justifyContent: 'flex-end',
      width: '100%',
      marginLeft: scale(15)
    },
    addressDetailAllign: {
      width: '65%',
      display: 'flex',
      alignItems: 'flex-end'
    },
    modalContainer: {
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      gap: 24
    },
    modalHeader: {
      display: 'flex',
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      alignItems: 'center',
      justifyContent: 'space-between'
    },
    modalheading: {
      display: 'flex',
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      alignItems: 'center',
      gap: 5
    },
    modalInput: {
      height: scale(40),
      borderWidth: 1,
      borderColor: props != null ? props?.verticalLine : '#A39C8F',
      padding: 10,
      borderRadius: 10,
      color: props !== null ? props?.newFontcolor : '#f9f9f9',
      textAlign: props?.isRTL ? 'right' : 'left'
    },
    labelContainer: {
      width: '80%',
    },
    iconContainer: {
      flex: 1,
      padding: scale(2)
    },
    icon: {
      backgroundColor: props != null ? props?.iconBackground : '#D8D0BE',
      width: scale(24),
      height: scale(24),
      borderRadius: 10,
      justifyContent: 'center',
      alignItems: 'center',
    },
    pickupButton: {
      backgroundColor: props !== null ? props?.color3 : 'transparent',
      justifyContent: 'center',
      alignItems: 'center',
      flexDirection: props?.isRTL ? 'row-reverse' : 'row',
      height: scale(40),
      borderRadius: 10,
      borderWidth: 1,
      borderColor: props !== null ? props?.iconColor : '#6B655C',
      width: '70%',
      alignSelf: 'center'
    }
  })
export default styles
