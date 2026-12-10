import React from 'react'
import { View, StyleSheet, Dimensions } from 'react-native'
import TextDefault from '../../Text/TextDefault/TextDefault'
const { height: HEIGHT } = Dimensions.get('window')
const MESSAGE_TOP = HEIGHT / 2
export const MessageComponent = props => (
  <View style={styles.flashMessage} accessibilityLiveRegion='polite' accessibilityRole='alert'>
    <TextDefault textColor={'#FFFFFF'} H5 center numberOfLines={3}>
      {props?.message.message}
    </TextDefault>
  </View>
)

const styles = StyleSheet.create({
  flashMessage: {
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    top: MESSAGE_TOP,
    borderRadius: 10,
    backgroundColor: 'rgba(29, 27, 25, 0.92)', // Kohl toast
    marginHorizontal: 16,
    paddingVertical: 12,
    paddingHorizontal: 16
  }
})
