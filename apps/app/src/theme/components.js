import { palette as p, derived as d, radius, spacing, controls, fontSize } from './tokens'
import { font } from '../utils/typography'
import { scale } from '../utils/scaling'

// Reusable B Burgers component styles. Plain objects (not StyleSheet.create)
// so callers can spread them and so font getters resolve per render.
// Shadows are deliberately minimal — the guide rules out heavy shadows.

export const buttonStyles = {
  base: {
    minHeight: scale(controls.buttonHeight),
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row'
  },
  primary: { backgroundColor: p.deepTurquoise },
  secondary: { backgroundColor: p.white, borderWidth: 1.5, borderColor: p.deepTurquoise },
  soft: { backgroundColor: d.turquoiseTint },
  danger: { backgroundColor: p.carnelian },
  disabled: { opacity: 0.5 }
}

export const buttonTextColor = {
  primary: p.white,
  secondary: p.deepTurquoise,
  soft: p.deepTurquoise,
  danger: p.white
}

export const buttonText = () => ({
  fontFamily: font('button'),
  fontSize: scale(fontSize.body)
})

export const inputStyle = {
  minHeight: scale(controls.inputHeight),
  borderRadius: radius.md,
  borderWidth: 1,
  borderColor: p.border,
  backgroundColor: p.white,
  paddingHorizontal: spacing.sm,
  color: p.kohl
}

export const inputFocused = { borderColor: p.deepTurquoise, borderWidth: 1.5 }
export const inputError = { borderColor: p.carnelian, backgroundColor: d.carnelianTint }

export const cardStyle = {
  backgroundColor: p.white,
  borderRadius: radius.lg,
  borderWidth: 1,
  borderColor: p.border
}

// Category / filter chip. Selected = signature turquoise with Kohl text
// (guide: "Use Kohl text on signature turquoise").
export const chip = (selected) => ({
  container: {
    minHeight: scale(36),
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: selected ? p.turquoise : p.white,
    borderWidth: 1,
    borderColor: selected ? p.turquoise : p.border
  },
  text: {
    fontFamily: font('label'),
    fontSize: scale(fontSize.small),
    color: p.kohl
  }
})

export const screenPadding = spacing.sm
