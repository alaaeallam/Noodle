import { ActivityIndicator, TouchableOpacity } from 'react-native'
import React from 'react'
import TextDefault from '../Text/TextDefault/TextDefault'
import { buttonStyles, buttonText, buttonTextColor } from '../../theme/components'

// Brand button. `variant` = primary | secondary | soft | danger.
// Existing callers that pass `buttonStyles` / `textStyles` keep full control:
// their styles are applied on top of the brand defaults.
export default function Button({
  text,
  textStyles,
  buttonStyles: customButtonStyles,
  buttonProps,
  textProps,
  disabled,
  loading,
  variant = 'primary'
}) {
  const textColor = textProps?.textColor ?? buttonTextColor[variant] ?? buttonTextColor.primary
  return (
    <TouchableOpacity
      accessibilityRole='button'
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      {...buttonProps}
      style={[
        buttonStyles.base,
        buttonStyles[variant] ?? buttonStyles.primary,
        customButtonStyles,
        disabled && buttonStyles.disabled
      ]}
      disabled={disabled || loading}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <TextDefault {...textProps} textColor={textColor} style={[buttonText(), textStyles]}>
          {text}
        </TextDefault>
      )}
    </TouchableOpacity>
  )
}
