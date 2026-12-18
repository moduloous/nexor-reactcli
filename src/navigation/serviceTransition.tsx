/**
 * Home and a service share one white surface: Home's content lifts and fades
 * away, then the service's content settles into the same place. Back reverses
 * it. Nothing slides over anything, so it reads as one app.
 *
 * Home builds the service pages ahead of time (usePreloadServices), so a tap
 * only has to play the motion and never waits halfway through it.
 */

import React, { useCallback, useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing, makeMutable, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming,
} from 'react-native-reanimated';
import { CommonActions, useFocusEffect, useIsFocused } from '@react-navigation/native';
import { scheduleOnRN } from 'react-native-worklets';

/** Use with withServiceTransition: the wrapper draws the motion, not the stack. */
export const serviceScreenOptions = {
  presentation: 'transparentModal',
  animation: 'none',
  gestureEnabled: false,
  contentStyle: { backgroundColor: 'transparent' },
} as const;

const LEAVE = { duration: 220, easing: Easing.bezier(0.4, 0, 0.8, 1) };
const ARRIVE = { duration: 520, easing: Easing.bezier(0.25, 0.6, 0.25, 1) };
const HANDOVER = 110; // ms between one screen starting to leave and the next arriving

/** 1 = Home showing, 0 = gone behind a service */
const homeShown = makeMutable(1);

// Reanimated saves a finished animation 1 to 1.5 s later. Keeping the app busy
// past that loses it, and Home would drop back to invisible.
const SETTLE = 1800;

/** Builds the service pages while Home is idle. */
export function usePreloadServices(navigation: any, names: readonly string[], enabled: boolean) {
  useFocusEffect(useCallback(() => {
    if (!enabled) return;
    const stack = navigation.getParent();
    // Spaced out so Home stays smooth to scroll.
    const timers = names.map((name, i) => setTimeout(() => {
      const built = stack.getState().preloadedRoutes?.some((route: any) => route.name === name);
      if (!built) stack.preload(name);
    }, SETTLE + i * 300));
    return () => timers.forEach(clearTimeout);
  }, [navigation, names, enabled]));
}

/**
 * Opens a service from Home. The other pages built ahead are dropped first, and
 * Home builds them again when it returns. Left waiting, Android can put one,
 * invisible, over the open service where it swallows every touch. It also
 * mistakes a page that jumps the queue for one being removed.
 */
export function openService(navigation: any, name: string, params?: object) {
  const stack = navigation.getParent();
  stack.dispatch((state: any) => {
    const waiting: any[] = state.preloadedRoutes ?? [];
    return CommonActions.reset({ ...state, preloadedRoutes: waiting.filter((route) => route.name === name) });
  });
  stack.navigate(name, params);
}

/** Runs once when the page is really opened, not when it is built ahead. */
export function useOnOpen(run: () => void) {
  const focused = useIsFocused();
  const done = useRef(false);
  useEffect(() => {
    if (!focused || done.current) return;
    done.current = true;
    run();
  }, [focused, run]);
}

export function HomeSurface({ children }: { children: React.ReactNode }) {
  const focused = useIsFocused();
  const still = useReducedMotion();
  const style = useAnimatedStyle(() => ({
    opacity: homeShown.value,
    transform: [{ scale: still ? 1 : 1.04 - 0.04 * homeShown.value }],
  }));
  // Home stays mounted behind a service; keep screen readers out of it.
  return (
    <View
      style={styles.surface}
      importantForAccessibility={focused ? 'auto' : 'no-hide-descendants'}
      accessibilityElementsHidden={!focused}
    >
      <Animated.View needsOffscreenAlphaCompositing style={[styles.fill, style]}>{children}</Animated.View>
    </View>
  );
}

export function withServiceTransition(Screen: React.ComponentType<any>) {
  const Page = React.memo(Screen);
  return function ServiceScreen(props: any) {
    const { navigation } = props;
    const still = useReducedMotion();
    const shown = useSharedValue(0);
    const closing = useRef(false);
    // Opened straight from Home, rather than from inside another service
    const fromHome = useRef(false);

    useOnOpen(useCallback(() => {
      fromHome.current = navigation.getState().index <= 1;
      // Both halves start together, and only once the page is on screen behind
      // Home. Starting Home's fade at the tap leaves a gap on slower phones.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (closing.current) return;
        if (fromHome.current) homeShown.value = withTiming(0, LEAVE);
        shown.value = withDelay(fromHome.current ? HANDOVER : 0, withTiming(1, ARRIVE));
      }));
    }, [navigation, shown]));

    useEffect(() => () => {
      closing.current = true; // a pending start must not hide Home again
      if (fromHome.current) homeShown.value = 1;
    }, []);

    useEffect(() => navigation.addListener('beforeRemove', (e: any) => {
      // Only a plain "back" from this page animates; replace, popToTop and
      // logout leave straight away.
      const type = e.data.action.type;
      if (!navigation.isFocused() || (type !== 'GO_BACK' && type !== 'POP')) return;
      e.preventDefault();
      if (closing.current) return;
      closing.current = true;
      const leave = () => navigation.dispatch(e.data.action);
      if (!fromHome.current) {
        shown.value = withTiming(0, LEAVE, () => { scheduleOnRN(leave); });
        return;
      }
      shown.value = withTiming(0, LEAVE);
      homeShown.value = withDelay(HANDOVER, withTiming(1, ARRIVE, () => { scheduleOnRN(leave); }));
    }), [navigation, shown]);

    const page = useAnimatedStyle(() => ({
      opacity: shown.value,
      transform: [{ scale: still ? 1 : 0.96 + 0.04 * shown.value }],
    }));

    return <Animated.View needsOffscreenAlphaCompositing style={[styles.fill, page]}><Page {...props} /></Animated.View>;
  };
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  surface: { flex: 1, backgroundColor: '#FFFFFF' },
});
