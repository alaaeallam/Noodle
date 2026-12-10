import React from 'react'
import { useQuery } from '@apollo/client'
import gql from 'graphql-tag'

import { useTranslation } from 'react-i18next'
import { getConfiguration } from '../apollo/queries'
import { displayCurrencySymbol } from '../utils/formatPrice'

const GETCONFIGURATION = gql`
  ${getConfiguration}
`

const ConfigurationContext = React.createContext({})

export const ConfigurationProvider = props => {
  const { loading, data, error } = useQuery(GETCONFIGURATION)

  const WEB_CLIENT_ID = '967541328677-d46sl62t52g5r3o5m0mnl2hpptr242nl.apps.googleusercontent.com';
  const ANDROID_CLIENT_ID = '967541328677-7264tf7tkdtoufk844rck9mimrve135c.apps.googleusercontent.com';
  const IOS_CLIENT_ID = '967541328677-30n1b9dljqadrr4badeku41980rf2dt1.apps.googleusercontent.com';

  const configuration =
    loading || error || !data?.configuration
      ? {
          currency: '',
          currencySymbol: '',
          deliveryRate: 10,
          costType: 'perKM',
          expoClientID: WEB_CLIENT_ID,
          androidClientID:ANDROID_CLIENT_ID,
          iOSClientID:IOS_CLIENT_ID
        }
      : data?.configuration

  // Localise the currency symbol for display (EGP ↔ ج.م). Every price in the
  // app renders `configuration.currencySymbol`, so this one spot gives
  // consistent EGP formatting everywhere. Display-only: `currency` (the code
  // used by payment logic) is passed through untouched.
  const { i18n } = useTranslation()
  const localizedConfiguration = React.useMemo(
    () => ({
      ...configuration,
      currencySymbol: displayCurrencySymbol(configuration?.currency, configuration?.currencySymbol)
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [configuration, i18n?.language]
  )

  return (
    <ConfigurationContext.Provider value={localizedConfiguration}>
      {props?.children}
    </ConfigurationContext.Provider>
  )
}
export const ConfigurationConsumer = ConfigurationContext.Consumer
export default ConfigurationContext
