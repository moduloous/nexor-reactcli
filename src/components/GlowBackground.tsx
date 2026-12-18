import React from 'react';
import { StyleSheet, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

// The colour at the very bottom of the glow, for anything that has to match it.
export const GLOW_BOTTOM = '#0B57FF';

/**
 * White at the top melting into a bright blue glow at the bottom,
 * like a soft cloud of light rising from below. Fills its parent.
 * `from` is where (0–1 down the parent) the white starts turning blue.
 */
export default function GlowBackground({ from = 0.45 }: { from?: number }) {
  const span = 1 - from;
  const at = (f: number) => from + span * f;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient
        style={StyleSheet.absoluteFill}
        colors={['#FFFFFF', '#FFFFFF', '#E3F3FF', '#8FD3FF', '#36BCFF', '#1E86FF', GLOW_BOTTOM]}
        locations={[0, from, at(0.18), at(0.38), at(0.58), at(0.8), 1]}
      />
      {/* Cyan light in the middle, deeper blue at the sides, so the glow looks round, not flat. */}
      <LinearGradient
        style={[StyleSheet.absoluteFill, { top: `${Math.round(at(0.38) * 100)}%` }]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        colors={['rgba(20,90,255,0.45)', 'rgba(60,215,255,0.35)', 'rgba(60,215,255,0.35)', 'rgba(20,90,255,0.45)']}
        locations={[0, 0.4, 0.6, 1]}
      />
      {/* Soften the top edge of that side layer so no line shows. */}
      <LinearGradient
        style={[StyleSheet.absoluteFill, { top: `${Math.round(at(0.38) * 100)}%`, height: `${Math.round(span * 25)}%` }]}
        colors={['rgba(143,211,255,1)', 'rgba(143,211,255,0)']}
      />
    </View>
  );
}
