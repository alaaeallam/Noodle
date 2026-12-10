import React, { useContext, useState, useEffect, useLayoutEffect, useRef } from 'react'
import { View, ActivityIndicator } from 'react-native'
import { WebView } from 'react-native-webview'
import gql from 'graphql-tag'
import { myOrders } from '../../apollo/queries'
import { useApolloClient } from '@apollo/client'
import UserContext from '../../context/User'
import useEnvVars from '../../../environment'
import { HeaderBackButton } from '@react-navigation/elements'
import { AntDesign } from '@expo/vector-icons'
import ThemeContext from '../../ui/ThemeContext/ThemeContext'
import { theme } from '../../utils/themeColors'
import { alignment } from '../../utils/alignment'
import Analytics from '../../utils/analytics'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { useTranslation } from 'react-i18next'
import { fontStyles } from '../../utils/fontStyles'

const MYORDERS = gql`
  ${myOrders}
`

function PaymobCheckout(props) {
  const { t } = useTranslation()
  const { SERVER_REST_URL } = useEnvVars()
  const [loading, setLoading] = useState(false)
  const handledRef = useRef(false)
  const { clearCart } = useContext(UserContext)
  const client = useApolloClient()
  const themeContext = useContext(ThemeContext)
  const currentTheme = theme[themeContext.ThemeValue]
  const { _id } = props?.route?.params || {}

  useLayoutEffect(() => {
    props?.navigation.setOptions({
      headerRight: null,
      title: 'Paymob Checkout',
      headerTitleAlign: 'center',
      headerTitleStyle: { fontFamily: fontStyles.title,
        color: currentTheme.fontMainColor
      },
      headerStyle: {
        backgroundColor: currentTheme.themeBackground
      },
      headerLeft: () => (
        <HeaderBackButton
          truncatedLabel=''
          backImage={() => (
            <View style={{ ...alignment.PLxSmall }}>
              <AntDesign
                name='arrowleft'
                size={22}
                color={currentTheme.fontNewColor}
              />
            </View>
          )}
          onPress={() => {
            props?.navigation.goBack()
          }}
        />
      )
    })
  }, [props?.navigation])

  useEffect(() => {
    async function Track() {
      await Analytics.track(Analytics.events.NAVIGATE_TO_STRIPE)
    }
    Track()
  }, [])

  async function handleResponse(data) {
    const url = data?.url || ''
    if (!url || handledRef.current) return

    if (url.includes('/paymob/callback') && url.includes('success=true')) {
      handledRef.current = true
      setLoading(true)
      try {
        const result = await client.query({
          query: MYORDERS,
          fetchPolicy: 'network-only'
        })
        const order = result?.data?.orders?.find((o) => o.orderId === _id)
        await clearCart()
        if (order?._id) {
          props?.navigation.reset({
            routes: [
              { name: 'Main' },
              {
                name: 'OrderDetail',
                params: { _id: order._id }
              }
            ]
          })
        } else {
          props?.navigation.reset({
            routes: [{ name: 'Main' }, { name: 'MyOrders' }]
          })
        }
      } catch (err) {
        FlashMessage({ message: err?.message || 'Unable to confirm payment' })
        props?.navigation.goBack()
      } finally {
        setLoading(false)
      }
      return
    }

    if (
      (url.includes('/paymob/callback') && url.includes('success=false')) ||
      url.includes('paymob/cancel')
    ) {
      handledRef.current = true
      FlashMessage({ message: t('somethingWentWrong') })
      props?.navigation.goBack()
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <WebView
        javaScriptEnabled={true}
        bounces={false}
        onLoadStart={() => setLoading(true)}
        onLoadEnd={() => setLoading(false)}
        source={{
          uri: `${SERVER_REST_URL}paymob/create-checkout-session?id=${encodeURIComponent(
            _id || ''
          )}&platform=mobile`
        }}
        scalesPageToFit={true}
        onNavigationStateChange={(data) => {
          handleResponse(data)
        }}
      />
      {loading && (
        <ActivityIndicator
          style={{ position: 'absolute', top: '50%', left: '50%' }}
          size='large'
          color={currentTheme.main}
        />
      )}
    </View>
  )
}

export default PaymobCheckout
