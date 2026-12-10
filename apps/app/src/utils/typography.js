import i18next from 'i18next'

// Brand typography (B Burgers guide, p.5):
//   role      English (Montserrat)  Arabic (Cairo)
//   hero      800                   900
//   title     700                   700   (titles / products / prices)
//   button    600                   700
//   body      400                   400
//   label     500                   500
// Cairo also covers Latin, so mixed Arabic/English strings render cleanly.

export const FONT_FILES = {
  Montserrat400: require('../assets/font/Montserrat/Montserrat_400Regular.ttf'),
  Montserrat500: require('../assets/font/Montserrat/Montserrat_500Medium.ttf'),
  Montserrat600: require('../assets/font/Montserrat/Montserrat_600SemiBold.ttf'),
  Montserrat700: require('../assets/font/Montserrat/Montserrat_700Bold.ttf'),
  Montserrat800: require('../assets/font/Montserrat/Montserrat_800ExtraBold.ttf'),
  Cairo400: require('../assets/font/Cairo/Cairo_400Regular.ttf'),
  Cairo500: require('../assets/font/Cairo/Cairo_500Medium.ttf'),
  Cairo700: require('../assets/font/Cairo/Cairo_700Bold.ttf'),
  Cairo900: require('../assets/font/Cairo/Cairo_900Black.ttf')
}

const LATIN = {
  hero: 'Montserrat800',
  title: 'Montserrat700',
  button: 'Montserrat600',
  body: 'Montserrat400',
  label: 'Montserrat500'
}

const ARABIC = {
  hero: 'Cairo900',
  title: 'Cairo700',
  button: 'Cairo700',
  body: 'Cairo400',
  label: 'Cairo500'
}

// Arabic-script (RTL) languages use Cairo; everything else Montserrat.
export const usesArabicScript = () => {
  try {
    return i18next.dir?.(i18next.language) === 'rtl'
  } catch {
    return false
  }
}

// Resolved at call time, so styles built inside render/style functions follow
// the active language. Styles frozen at module load fall back to Latin.
export const font = (role = 'body') => {
  const set = usesArabicScript() ? ARABIC : LATIN
  return set[role] ?? set.body
}
