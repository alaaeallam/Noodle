import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react'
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
import { fontStyles } from '../../utils/fontStyles'

const CHATWOOT_BASE_URL = 'https://support.alaaeallam.com'
const CHATWOOT_WEBSITE_TOKEN = 'wuG13WcpAa87r5EWziNZ4Fzu'
const WIDGET_ORIGIN = 'https://foodapp.alaaeallam.com'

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

  const [loading, setLoading] = useState(true)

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
      headerTitleStyle: { fontFamily: fontStyles.title,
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

  const sdkHtml = useMemo(() => {
    const normalizedPhone = isLoggedIn && profile?._id ? normalizePhoneE164(profile.phone) : undefined
    const userPayload = isLoggedIn && profile?._id
      ? {
          identifier: String(profile._id),
          user: {
            name: profile.name || undefined,
            email: profile.email || undefined,
            phone_number: normalizedPhone
          }
        }
      : null
    const customAttrs = isLoggedIn && profile?._id
      ? {
          noodle_user_id: String(profile._id),
          noodle_phone: normalizedPhone || profile.phone || '',
          order_id: orderNo ? String(orderNo) : '',
          source: Platform.OS === 'ios' ? 'ios_app' : 'android_app'
        }
      : orderNo
        ? {
            order_id: String(orderNo),
            source: Platform.OS === 'ios' ? 'ios_app' : 'android_app'
          }
        : null

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #ffffff;
    }
    .woot-widget-holder {
      position: fixed !important;
      inset: 0 !important;
      top: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
      left: 0 !important;
      width: 100% !important;
      height: 100% !important;
      max-height: 100% !important;
      min-height: 100% !important;
      border-radius: 0 !important;
      margin: 0 !important;
      box-shadow: none !important;
    }
    .woot-widget-holder iframe {
      width: 100% !important;
      height: 100% !important;
      max-height: 100% !important;
      min-height: 100% !important;
      border-radius: 0 !important;
    }
  </style>
</head>
<body>
  <script>
    (function () {
      var userPayload = ${JSON.stringify(userPayload)};
      var customAttrs = ${JSON.stringify(customAttrs)};
      var locale = ${JSON.stringify(chatwootLocale)};

      window.chatwootSettings = {
        hideMessageBubble: true,
        position: ${JSON.stringify(currentTheme.isRTL ? 'left' : 'right')},
        locale: locale,
        type: 'standard'
      };

      window.addEventListener('chatwoot:ready', function () {
        try {
          if (window.$chatwoot) {
            if (userPayload) {
              window.$chatwoot.setUser(userPayload.identifier, userPayload.user);
              if (customAttrs) {
                window.$chatwoot.setCustomAttributes(customAttrs);
              }
            } else if (customAttrs) {
              window.$chatwoot.setCustomAttributes(customAttrs);
            }
            window.$chatwoot.setLocale(locale);
            window.$chatwoot.toggle('open');
          }
        } catch (e) {}
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage('CHATWOOT_READY');
        }
      });

      var d = document;
      var g = d.createElement('script');
      g.src = ${JSON.stringify(`${CHATWOOT_BASE_URL}/packs/js/sdk.js`)};
      g.defer = true;
      g.async = true;
      g.onload = function () {
        if (window.chatwootSDK) {
          window.chatwootSDK.run({
            websiteToken: ${JSON.stringify(CHATWOOT_WEBSITE_TOKEN)},
            baseUrl: ${JSON.stringify(CHATWOOT_BASE_URL)}
          });
        }
      };
      d.body.appendChild(g);
    })();
  </script>
</body>
</html>`
  }, [
    chatwootLocale,
    currentTheme.isRTL,
    isLoggedIn,
    orderNo,
    profile?._id,
    profile?.email,
    profile?.name,
    profile?.phone
  ])

  const handleShouldStartLoad = useCallback((req) => {
    const url = req?.url || ''
    if (
      url.startsWith(CHATWOOT_BASE_URL) ||
      url === WIDGET_ORIGIN ||
      url === `${WIDGET_ORIGIN}/` ||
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
            originWhitelist={['*']}
            source={{ html: sdkHtml, baseUrl: WIDGET_ORIGIN }}
            javaScriptEnabled
            domStorageEnabled
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            onMessage={(event) => {
              if (event?.nativeEvent?.data === 'CHATWOOT_READY') {
                setLoading(false)
              }
            }}
            onLoadEnd={() => {
              setTimeout(() => setLoading(false), 1500)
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
