import React, { useLayoutEffect } from 'react'
import { View, Image, Text, TouchableOpacity, Dimensions, StatusBar, Platform, KeyboardAvoidingView } from 'react-native'
import styles from './styles'
import FdGoogleBtn from '../../ui/FdSocialBtn/FdGoogleBtn/FdGoogleBtn'
import FdEmailBtn from '../../ui/FdSocialBtn/FdEmailBtn/FdEmailBtn'
import Spinner from '../../components/Spinner/Spinner'
import * as AppleAuthentication from 'expo-apple-authentication'
import { BrandLogo, EgyptianDivider } from '../../components/Brand'
import TextDefault from '../../components/Text/TextDefault/TextDefault'
import { useCreateAccount } from './useCreateAccount'
import { useTranslation } from 'react-i18next'
import { scale } from '../../utils/scaling'
import { alignment } from '../../utils/alignment'
import { SafeAreaView } from 'react-native-safe-area-context'
import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import { decodeJwtToken } from '../../utils/decode-jwt'

const { height } = Dimensions.get('window')

const CreateAccount = (props) => {
  const { enableApple, loginButton, loginButtonSetter, loading, themeContext, currentTheme, mutateLogin, navigateToLogin, navigation, signIn } = useCreateAccount()

  const { t } = useTranslation()

  useLayoutEffect(() => {
    navigation.setOptions({
      headerShown: false
    })
  }, [navigation])

  const renderAppleAction = () => {
    if (loading && loginButton === 'Apple') {
      return (
        <View style={styles().loadingContainer}>
          <View style={styles(currentTheme).buttonBackground}>
            <Spinner backColor='transparent' spinnerColor={currentTheme.main} />
          </View>
        </View>
      )
    }

    // Hide Apple login on Android if not enabled
    if (Platform.OS === 'android' && !enableApple) {
      return null
    }

    // expo-apple-authentication's AppleAuthenticationButton fails to
    // register its Fabric view config in this project ("View config getter
    // callback ... must be a function"), crashing the whole screen — same
    // class of bug as expo-video's VideoView (see AnimatedSplashScreen.js).
    // Rendering a plain button with identical sign-in logic until that's
    // root-caused separately.
    return (
      <TouchableOpacity
        activeOpacity={0.7}
        style={[
          styles().appleBtn,
          {
            backgroundColor: themeContext.ThemeValue === 'Dark' ? '#FFFFFF' : '#000000',
            borderRadius: 10,
            alignItems: 'center',
            justifyContent: 'center',
            paddingVertical: scale(12)
          }
        ]}
        onPress={async () => {
          try {
            const credential = await AppleAuthentication.signInAsync({
              requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL]
            })
            const access_token = credential?.identityToken
            const user_details = decodeJwtToken(access_token)

            if (!user_details) {
              throw 'Apple login failed.'
            }

            const { givenName, familyName } = credential.fullName || {}
            const name = givenName || familyName ? `${givenName ?? ''} ${familyName ?? ''}`.trim() : ''
            const appleId = credential.user ?? user_details?.sub
            const email = credential?.email ?? user_details?.email

            const user = {
              appleId,
              phone: '',
              email,
              password: '',
              name,
              picture: '',
              type: 'apple'
            }

            mutateLogin(user)
            loginButtonSetter('Apple')
          } catch (e) {
            if (e.code !== 'ERR_CANCELED') {
              console.error('Apple Sign In Error:', e)
            }
            loginButtonSetter(null)
          }
        }}
      >
        <Text style={{ color: themeContext.ThemeValue === 'Dark' ? '#000000' : '#FFFFFF', fontWeight: '600' }}>
           Continue with Apple
        </Text>
      </TouchableOpacity>
    )
  }

  const renderGoogleAction = () => <FdGoogleBtn loadingIcon={loading && loginButton === 'Google'} onPressIn={() => loginButtonSetter('Google')} disabled={loading && loginButton === 'Google'} onPress={signIn} />

  const renderEmailAction = () => (
    <FdEmailBtn
      loadingIcon={loading && loginButton === 'Email'}
      onPress={() => {
        loginButtonSetter('Email')
        navigateToLogin()
      }}
    />
  )

  const renderGuestButton = () => (
    <TouchableOpacity activeOpacity={0.7} style={styles(currentTheme).guestButton} onPress={() => navigation.navigate('Discovery')} disabled={props.loadingIcon}>
      {props.loadingIcon ? (
        <Spinner backColor='rgba(0,0,0,0.1)' spinnerColor={currentTheme.main} />
      ) : (
        <TextDefault H4 textColor={currentTheme.primary} center bold>
          {t('continueAsGuest')}
        </TextDefault>
      )}
    </TouchableOpacity>
  )

  const { isConnected: connect } = useNetworkStatus()
  if (!connect) return <ErrorView refetchFunctions={[]} />

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles(currentTheme).safeAreaViewStyles}>
      <StatusBar backgroundColor='transparent' translucent barStyle='light-content' />

      <View style={styles().mainContainer}>
        {/* Brand hero: reversed cream logo on deep turquoise (brand guide, logo rules) */}
        <View style={styles(currentTheme).gifContainer}>
          <View style={styles().heroLogo}>
            <BrandLogo variant='light' size={scale(170)} />
          </View>
          <EgyptianDivider height={scale(14)} />
        </View>

        {/* Content Section */}
        <View style={{ backgroundColor: currentTheme.themeBackground }}>
          {/* Welcome Text */}
          <View style={styles().welcomeSection}>
            <TextDefault H1 bolder center textColor={currentTheme.newFontcolor} style={styles(currentTheme).mainTitle}>
              {t('welcomeText')}
            </TextDefault>
            <TextDefault center H5 textColor={currentTheme.newFontcolor} style={styles().subTitle}>
              {t('createAccountDesc')}
            </TextDefault>
          </View>

          {/* Login Buttons */}
          <View style={styles().buttonsContainer}>
            {renderGoogleAction()}
            {Platform.OS === 'ios' && enableApple && renderAppleAction()}
            {renderEmailAction()}
            {renderGuestButton()}
          </View>
        </View>
      </View>
    </SafeAreaView>
  )
}
export default CreateAccount
