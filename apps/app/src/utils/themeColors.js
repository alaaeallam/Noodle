import { palette as p, derived as d } from '../theme/tokens'

// B Burgers is a single-theme brand: the guide defines no dark mode. `Dark`
// therefore mirrors `Pink` exactly — if it diverged, system Dark Mode would
// render light text on the cream surfaces (seen before in the store app).
// Every value comes from src/theme/tokens.js; legacy key names are kept so
// no consumer has to change.
const brand = {
  // raw brand tokens, available to new code as theme.<name>
  ...p,
  ...d,

  // surfaces
  themeBackground: p.desertCream,
  CustomLoadingBG: p.desertCream,
  cardBackground: p.white,
  itemCardColor: p.white,
  cartContainer: p.white,
  menuBar: p.desertCream,
  newheaderBG: p.white,
  headerMenuBackground: p.desertCream,
  firstHeaderBackground: p.desertCream,
  secondaryBackground: d.surfaceMuted,
  iconBackground: d.surfaceMuted,
  newBackground: d.surfaceMuted,
  filtersBg: d.surfaceMuted,
  statusBgColor: p.desertCream,
  backgroundColor: 'transparent',
  backgroundColor2: d.overlay,
  backgroundColor3: 'rgba(255, 255, 255, 0.9)',
  transparent: '#00000000',
  color1: d.surfaceMuted,
  color2: p.mutedText,
  color3: 'transparent',
  color4: p.kohl,
  color5: d.surfaceMuted,
  color6: p.mutedText,
  color7: d.kohlSoft,
  color8: d.surfaceMuted,
  color9: p.mutedText,
  color10: 'transparent',
  color11: d.kohlSoft,
  color12: d.textDisabled,
  gray100: d.surfaceMuted,
  gray200: p.border,
  gray500: p.mutedText,
  gray600: d.kohlSoft,
  gray700: d.kohlSoft,
  gray900: p.kohl,
  gray: p.mutedText,
  hex: d.textDisabled,
  mustard: '#d8d8d874',
  colorPrimary300: p.border,
  toggler: p.white,

  // header
  headerBackground: p.deepTurquoise,
  headerText: p.white,
  headerColor: p.deepTurquoise,
  newheaderColor: p.deepTurquoise,
  backIcon: p.white,
  backIconBackground: p.kohl,

  // brand / actions
  primary: p.deepTurquoise,
  primaryBlue: p.deepTurquoise,
  main: p.deepTurquoise,
  buttonBackground: p.deepTurquoise,
  buttonText: p.white,
  buttonBackgroundPink: p.deepTurquoise,
  buttonTextPink: p.white,
  editProfileButton: p.deepTurquoise,
  newButtonBackground: d.turquoiseTint,
  newButtonText: p.deepTurquoise,
  linkColor: p.deepTurquoise,
  lightBlue: p.deepTurquoise,
  tagColor: p.deepTurquoise,
  iconColorPink: p.deepTurquoise,
  spinnerColor: p.deepTurquoise,
  rippleColor: p.turquoise,
  titleComponentBackground: 'rgba(0, 107, 100, 0.1)',
  titleComponentText: p.deepTurquoise,

  // selection controls (deep turquoise keeps >=3:1 contrast on cream)
  radioColor: p.deepTurquoise,
  radioOuterColor: p.white,
  filterRadioOuterColor: p.deepTurquoise,
  radiusBorder: p.turquoise,
  radiusFill: 'rgba(43, 158, 150, 0.18)',

  // rating / rewards
  starColor: p.yellowOchre,
  startColor: p.deepTurquoise,
  startOutlineColor: p.deepTurquoise,
  starRating: p.yellowOchre,
  stars: p.yellowOchre,
  orange: p.yellowOchre,

  // status
  orderComplete: p.malachite,
  orderUncomplete: p.carnelian,
  textErrorColor: p.carnelian,
  titleTextError: p.white,
  errorInputBack: d.carnelianTint,
  errorInputBorder: p.carnelian,
  deleteButton: p.carnelian,
  deleteAccountBtn: p.carnelian,
  red600: p.carnelian,

  // text
  black: p.kohl,
  white: p.white,
  fontWhite: p.white,
  fontMainColor: p.kohl,
  fontSecondColor: p.mutedText,
  fontThirdColor: d.kohlSoft,
  fontFourthColor: p.kohl,
  fontFifthColor: d.textDisabled,
  fontNewColor: p.mutedText,
  fontGrayNew: d.kohlSoft,
  newFontcolor: p.kohl,
  secondaryText: p.mutedText,
  statusSecondColor: p.mutedText,
  subText: p.mutedText,
  darkBgFont: p.kohl,
  btnText: p.kohl,
  chatColor: p.kohl,
  placeholderColor: p.kohl,
  placeholderColorMsg: p.kohl,
  inputPlaceHolder: d.placeholder,

  // icons
  iconColor: d.kohlSoft,
  iconColorDark: p.kohl,
  newIconColor: p.kohl,
  iconStroke: p.kohl,
  svgFill: d.kohlSoft,

  // lines / borders
  borderColor: p.border,
  borderBottomColor: p.border,
  borderLight: p.border,
  newBorderColor: p.border,
  customBorder: p.border,
  verticalLine: p.border,
  horizontalLine: p.border,
  lightHorizontalLine: d.surfaceMuted,

  // shadows / overlays
  shadowColor: p.kohl,
  shadow: p.kohl,
  customizeOpacityBtn: d.overlayStrong
}

export const theme = {
  Pink: brand,
  Dark: brand
}
