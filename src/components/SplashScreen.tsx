import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Animated, Easing, Dimensions, View } from 'react-native';
import LottieView from 'lottie-react-native';
import GlowBackground from './GlowBackground';

interface Props {
  onFinish: () => void;
  isReady: boolean;
}

// The animation is drawn on a 1080×1920 canvas with the logo small in the middle.
// Showing the canvas at this width makes the logo about 200 wide, like the old one.
const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');
const CANVAS_W = 720;
const CANVAS_H = (CANVAS_W * 1920) / 1080;

// If the animation ever fails to report its end, don't hold the app back.
const ANIMATION_MAX_MS = 3500;

export default function SplashScreen({ onFinish, isReady }: Props) {
  const containerOpacity = useRef(new Animated.Value(1)).current;
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setRevealed(true), ANIMATION_MAX_MS);
    return () => clearTimeout(t);
  }, []);

  // Fade out once the logo has finished drawing and the app is ready.
  useEffect(() => {
    if (!isReady || !revealed) return;
    const t = setTimeout(() => {
      Animated.timing(containerOpacity, {
        toValue: 0,
        duration: 600,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start(() => onFinish());
    }, 150);
    return () => clearTimeout(t);
  }, [isReady, revealed, containerOpacity, onFinish]);

  return (
    <Animated.View style={[styles.container, { opacity: containerOpacity }]}>
      <GlowBackground from={0.42} />
      <View pointerEvents="none" style={styles.canvas}>
        <LottieView
          source={require('../assets/animations/nexor-logo-reveal.json')}
          autoPlay
          loop={false}
          resizeMode="contain"
          style={styles.lottie}
          onAnimationFinish={() => setRevealed(true)}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF',
    zIndex: 999,
  },
  canvas: {
    position: 'absolute',
    left: (SCREEN_W - CANVAS_W) / 2,
    top: (SCREEN_H - CANVAS_H) / 2,
    width: CANVAS_W,
    height: CANVAS_H,
  },
  lottie: {
    width: CANVAS_W,
    height: CANVAS_H,
  },
});
