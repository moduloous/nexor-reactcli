import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import LottieView from 'lottie-react-native';

const LOADER = require('../assets/animations/nexor-loader.json');

// The logo fills about 60% of the animation's square canvas, so the canvas is
// drawn larger than the box and `size` is roughly the width of the logo itself.
const CANVAS_SCALE = 1.65;

interface CustomLoaderProps {
  /** Width of the visible logo, in points. */
  size?: number;
  /** Leave out for the Nexor blue. Pass white on dark or coloured buttons. */
  color?: string;
  style?: StyleProp<ViewStyle>;
}

export const CustomLoader = ({ size = 48, color, style }: CustomLoaderProps) => {
  const canvas = size * CANVAS_SCALE;
  return (
    <View
      style={[styles.box, { width: size, height: size * 0.8 }, style]}
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
    >
      <LottieView
        source={LOADER}
        autoPlay
        loop
        resizeMode="contain"
        colorFilters={color ? [{ keypath: 'loader', color }] : undefined}
        style={{ width: canvas, height: canvas }}
      />
    </View>
  );
};

export default CustomLoader;

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
});
