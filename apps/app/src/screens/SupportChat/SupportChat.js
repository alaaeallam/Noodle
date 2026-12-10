import React, { useCallback, useContext, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  StatusBar,
  View
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { WebView } from 'react-native-webview'
import { HeaderBackButton } from '@react-navigation/elements'
import { MaterialIcons } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import ThemeContext from '../../ui/ThemeContext/ThemeContext'
import UserContext from '../../context/User'
import { theme } from '../../utils/themeColors'
import { scale } from '../../utils/scaling'
import navigationService from '../../routes/navigationService'
import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'

const CHATWOOT_BASE_URL = 'https://support.alaaeallam.com'
const CHATWOOT_WEBSITE_TOKEN = 'wuG13WcpAa87r5EWziNZ4Fzu'

export function normalizePhoneE164(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[\s\-()]/g, '')
  if (!cleaned) return undefined
  if (/^\+\d{8,15}$/.test(cleaned)) return cleaned
  if (/^00\d{8,15}$/.test(cleaned)) return `+${cleaned.slice(2)}`
  if (/^01[0125]\d{8}$/.test(cleaned)) return `+2${cleaned}`
  if (/^05\d{8}$/.test(cleaned)) return `+966${cleaned.slice(1)}`
  if (/^201[0125]\d{8}$/.test(cleaned)) return `+${cleaned}`
  return undefined
}

function SupportChat(props) {
  const { i18n } = useTranslation()
  const themeContext = useContext(ThemeContext)
  const { isLoggedIn, profile } = useContext(UserContext)
  const currentTheme = {
    isRTL: i18n.dir() === 'rtl',
    ...theme[themeContext.ThemeValue]
  }
  const { isConnected: connect } = useNetworkStatus()

  const orderNo = props?.route?.params?.orderNo || null
  const isAr = (i18n.language || '').startsWith('ar')
  const chatwootLocale = isAr ? 'ar' : 'en'
  const widgetUrl = `${CHATWOOT_BASE_URL}/widget?website_token=${CHATWOOT_WEBSITE_TOKEN}&locale=${chatwootLocale}`

  const [loading, setLoading] = useState(true)
  const webViewRef = useRef(null)
  const timersRef = useRef([])

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'android') {
        StatusBar.setBackgroundColor(currentTheme.menuBar)
      }
      StatusBar.setBarStyle(
        themeContext.ThemeValue === 'Dark' ? 'light-content' : 'dark-content'
      )
    }, [currentTheme.menuBar, themeContext.ThemeValue])
  )

  useEffect(() => {
    props?.navigation.setOptions({
      headerShown: true,
      headerTitle: isAr ? 'خدمة العملاء المباشرة' : 'Live Support',
      headerTitleAlign: 'center',
      headerRight: null,
      headerTitleStyle: {
        color: currentTheme.newFontcolor,
        fontWeight: 'bold'
      },
      headerTitleContainerStyle: {
        marginTop: '2%',
        paddingLeft: scale(25),
        paddingRight: scale(25),
        height: '75%',
        marginLeft: 0
      },
      headerStyle: {
        backgroundColor: currentTheme.newheaderBG,
        elevation: 0
      },
      headerLeft: () => (
        <HeaderBackButton
          truncatedLabel=''
          backImage={() => (
            <View>
              <MaterialIcons
                name='arrow-back'
                size={25}
                color={currentTheme.newIconColor}
              />
            </View>
          )}
          onPress={() => {
            navigationService.goBack()
          }}
        />
      )
    })
  }, [props?.navigation, isAr, currentTheme.newFontcolor, currentTheme.newheaderBG, currentTheme.newIconColor])

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => clearTimeout(id))
    timersRef.current = []
  }, [])

  useEffect(() => {
    return () => {
      clearTimers()
    }
  }, [clearTimers])

  const buildIdentityMessages = useCallback(() => {
    const messages = [{ event: 'set-locale', locale: chatwootLocale }]
    if (isLoggedIn && profile?._id) {
      const normalizedPhone = normalizePhoneE164(profile.phone)
      messages.push({
        event: 'set-user',
        identifier: String(profile._id),
        user: {
          name: profile.name || undefined,
          email: profile.email || undefined,
          phone_number: normalizedPhone
        }
      })
      messages.push({
        event: 'set-custom-attributes',
        customAttributes: {
          noodle_user_id: String(profile._id),
          noodle_phone: normalizedPhone || profile.phone || '',
          order_id: orderNo ? String(orderNo) : '',
          source: Platform.OS === 'ios' ? 'ios_app' : 'android_app'
        }
      })
    } else if (orderNo) {
      messages.push({
        event: 'set-custom-attributes',
        customAttributes: {
          order_id: String(orderNo),
          source: Platform.OS === 'ios' ? 'ios_app' : 'android_app'
        }
      })
    }
    return messages
  }, [chatwootLocale, isLoggedIn, orderNo, profile])

  const injectUserIdentity = useCallback(() => {
    clearTimers()
    const messages = buildIdentityMessages()
    const script = `
      (function() {
        try {
          var msgs = ${JSON.stringify(messages)};
          for (var i = 0; i < msgs.length; i++) {
            window.postMessage('chatwoot-widget:' + JSON.stringify(msgs[i]), '*');
          }
        } catch (e) {}
      })();
      true;
    `
    ;[500, 1500].forEach((delay) => {
      const id = setTimeout(() => {
        webViewRef.current?.injectJavaScript(script)
      }, delay)
      timersRef.current.push(id)
    })
  }, [buildIdentityMessages, clearTimers])

  const handleShouldStartLoad = useCallback((req) => {
    const url = req?.url || ''
    if (
      url.startsWith(CHATWOOT_BASE_URL) ||
      url === 'about:blank' ||
      url.startsWith('data:') ||
      url.startsWith('blob:')
    ) {
      return true
    }
    Linking.openURL(url).catch(() => {})
    return false
  }, [])

  if (!connect) return <ErrorView refetchFunctions={[]} />

  return (
    <SafeAreaView
      edges={['bottom', 'right', 'left']}
      style={{ flex: 1, backgroundColor: currentTheme.themeBackground }}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <View style={{ flex: 1 }}>
          <WebView
            ref={webViewRef}
            source={{ uri: widgetUrl }}
            javaScriptEnabled
            domStorageEnabled
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            startInLoadingState
            onLoadEnd={() => {
              setLoading(false)
              injectUserIdentity()
            }}
            onShouldStartLoadWithRequest={handleShouldStartLoad}
          />
          {loading && (
            <View
              pointerEvents='none'
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                bottom: 0,
                left: 0,
                justifyContent: 'center',
                alignItems: 'center'
              }}
            >
              <ActivityIndicator size='large' color={currentTheme.main} />
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

export default SupportChat
