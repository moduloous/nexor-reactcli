/**
 * SwiggyConnectScreen — links the user's Swiggy account (OAuth + PKCE).
 *
 * Shown once as a signup/login step (`onFinish` set, can be skipped), or opened
 * from Food/Grocery when the user taps "Connect Swiggy" (`route.params.mode`).
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Animated, StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { WebView } from 'react-native-webview';
import { getSwiggyOAuthUrl, exchangeSwiggyToken, errorMessage, SWIGGY_REDIRECT_URI } from '../api/swiggy.api';
import { useAppStore } from '../store/useAppStore';
import { CustomLoader } from '../components/CustomLoader';

const SWIGGY_ORANGE = '#FF5200';
const SWIGGY_DARK = '#1A0A00';

type Mode = 'food' | 'grocery' | 'events';

interface Content { title: string; subtitle: string; badge: string; pills: string[] }

const ONBOARDING: Content = {
  title: 'Food & groceries',
  subtitle: 'Connect Swiggy once, then order meals and groceries without leaving Nexor.',
  badge: '🛵',
  pills: ['Restaurants', 'Instamart', 'Live tracking'],
};

const CONTENT: Record<Mode, Content> = {
  food: {
    title: 'Food Delivery',
    subtitle: 'Order from restaurants near you, all inside Nexor.',
    badge: '🛵',
    pills: ['Restaurants', 'Live tracking'],
  },
  grocery: {
    title: 'Grocery & Instamart',
    subtitle: 'Get groceries, veggies, dairy and more delivered.',
    badge: '🛒',
    pills: ['Fresh produce', 'Daily essentials'],
  },
  events: {
    title: 'Events',
    subtitle: 'Find comedy, music and more near you, and book free tickets inside Nexor.',
    badge: '🎟️',
    pills: ['Live shows', 'Workshops'],
  },
};

export default function SwiggyConnectScreen({ route, navigation, onFinish }: any) {
  const onboarding = !!onFinish;
  const mode: Mode = route.params?.mode ?? 'food';
  const insets = useSafeAreaInsets();

  const setSwiggyStatus = useAppStore((s) => s.setSwiggyStatus);
  
  const [connecting, setConnecting] = useState(false);
  const [authData, setAuthData] = useState<ReturnType<typeof getSwiggyOAuthUrl> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const handledRedirect = useRef(false);

  // Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(40)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const orbAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(orbAnim, { toValue: 1, duration: 3000, useNativeDriver: true }),
        Animated.timing(orbAnim, { toValue: 0, duration: 3000, useNativeDriver: true }),
      ])
    ).start();

    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.spring(slideAnim, { toValue: 0, tension: 60, friction: 10, useNativeDriver: true }),
    ]).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.04, duration: 900, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 900, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  function handleConnect() {
    handledRedirect.current = false;
    setError(null);
    setConnecting(true);
    setAuthData(getSwiggyOAuthUrl());
  }

  /** Returns true when the URL was Swiggy's redirect back to us. */
  function handleRedirect(url: string): boolean {
    if (!url.startsWith(SWIGGY_REDIRECT_URI)) return false;
    // Both WebView callbacks can report this URL; the code is single-use.
    if (handledRedirect.current || !authData) return true;
    handledRedirect.current = true;

    const params = new URL(url).searchParams;
    const code = params.get('code');
    const state = params.get('state');
    const { codeVerifier } = authData;
    setAuthData(null);

    if (!code || (state !== null && state !== authData.state)) {
      setConnecting(false);
      setError(params.get('error') === 'access_denied'
        ? 'Swiggy was not connected.'
        : 'Swiggy sign-in did not complete. Please try again.');
      return true;
    }
    finishConnect(code, codeVerifier);
    return true;
  }

  async function finishConnect(code: string, codeVerifier: string) {
    try {
      await exchangeSwiggyToken(code, codeVerifier);
      setSwiggyStatus('connected');
      if (onboarding) onFinish();
      else navigation.replace(mode === 'food' ? 'SwiggyFood' : mode === 'events' ? 'Events' : 'SwiggyGrocery');
    } catch (e: any) {
      setError(errorMessage(e));
      setConnecting(false);
    }
  }

  if (authData) {
    return (
      <View style={{ flex: 1, backgroundColor: '#FFF' }}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFF" />
        <View style={{ height: insets.top, backgroundColor: '#FFF' }} />
        <TouchableOpacity 
          style={{ padding: 16, borderBottomWidth: 1, borderBottomColor: '#EEE' }} 
          onPress={() => { setAuthData(null); setConnecting(false); }}
        >
          <Text style={{ color: SWIGGY_ORANGE, fontWeight: '600' }}>Cancel</Text>
        </TouchableOpacity>
        <WebView
          source={{ uri: authData.authUrl }}
          onShouldStartLoadWithRequest={(req) => !handleRedirect(req.url)}
          onNavigationStateChange={(nav) => { handleRedirect(nav.url); }}
          startInLoadingState
          renderLoading={() => (
            <View style={{ ...StyleSheet.absoluteFill as any, justifyContent: 'center', alignItems: 'center' }}>
              <CustomLoader size={44} />
            </View>
          )}
        />
      </View>
    );
  }

  const orbTranslateY = orbAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -18] });

  const content = onboarding ? ONBOARDING : CONTENT[mode];

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={SWIGGY_DARK} />

      {!onboarding && (
        <TouchableOpacity
          style={[styles.backButton, { top: insets.top + 12 }]}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Feather name="arrow-left" size={22} color="#FFFFFF" />
        </TouchableOpacity>
      )}

      {/* Animated orb background */}
      <Animated.View
        style={[
          styles.orb,
          { transform: [{ translateY: orbTranslateY }] },
        ]}
      />
      <View style={styles.orbSmall} />

      <Animated.View
        style={[
          styles.content,
          {
            opacity: fadeAnim,
            transform: [{ translateY: slideAnim }],
            paddingTop: insets.top + 60,
          },
        ]}
      >
        {/* Badge icon */}
        <View style={styles.badgeCircle}>
          <Text style={styles.badgeEmoji}>{content.badge}</Text>
        </View>

        {/* Powered by Swiggy pill */}
        <View style={styles.poweredPill}>
          <View style={styles.swiggyDot} />
          <Text style={styles.poweredText}>Powered by Swiggy</Text>
        </View>

        {/* Heading */}
        <Text style={styles.title}>{content.title}</Text>
        <Text style={styles.subtitle}>{content.subtitle}</Text>

        {/* Feature pills */}
        <View style={styles.pillsRow}>
          {content.pills.map((label) => (
            <View key={label} style={styles.featurePill}>
              <Text style={styles.featurePillText}>{label}</Text>
            </View>
          ))}
        </View>

        {/* Divider */}
        <View style={styles.divider} />

        {/* Login prompt */}
        <Text style={styles.loginPrompt}>
          {onboarding ? 'You only need to do this once' : 'Connect your Swiggy account to continue'}
        </Text>

        {/* CTA Button */}
        <Animated.View style={{ transform: [{ scale: pulseAnim }], width: '100%' }}>
          <TouchableOpacity
            style={styles.connectButton}
            onPress={handleConnect}
            activeOpacity={0.85}
            disabled={connecting}
          >
            {connecting ? (
              <CustomLoader size={26} color="#FFFFFF" />
            ) : (
              <>
                <Text style={styles.connectButtonText}>
                  Connect Swiggy
                </Text>
                <Feather name="arrow-right" size={18} color="#fff" style={{ marginLeft: 8 }} />
              </>
            )}
          </TouchableOpacity>
        </Animated.View>

        {!!error && <Text style={styles.errorText}>{error}</Text>}

        {onboarding && (
          <TouchableOpacity style={styles.skipButton} onPress={onFinish} disabled={connecting}>
            <Text style={styles.skipText}>Skip for now</Text>
          </TouchableOpacity>
        )}

        <Text style={styles.disclaimer}>
          You'll sign in on Swiggy's own page.{'\n'}Nexor never sees your Swiggy password or OTP.
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: SWIGGY_DARK,
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    flex: 1,
    backgroundColor: SWIGGY_DARK,
    overflow: 'hidden',
  },
  backButton: {
    position: 'absolute',
    left: 20,
    zIndex: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orb: {
    position: 'absolute',
    width: 380,
    height: 380,
    borderRadius: 190,
    backgroundColor: SWIGGY_ORANGE,
    opacity: 0.12,
    top: -80,
    right: -80,
  },
  orbSmall: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: '#FF8C42',
    opacity: 0.08,
    bottom: 120,
    left: -60,
  },
  content: {
    flex: 1,
    paddingHorizontal: 28,
    alignItems: 'center',
  },
  badgeCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(255,82,0,0.15)',
    borderWidth: 2,
    borderColor: 'rgba(255,82,0,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  badgeEmoji: {
    fontSize: 44,
  },
  poweredPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,82,0,0.15)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,82,0,0.4)',
    marginBottom: 22,
  },
  swiggyDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: SWIGGY_ORANGE,
    marginRight: 8,
  },
  poweredText: {
    fontSize: 13,
    fontWeight: '700',
    color: SWIGGY_ORANGE,
    letterSpacing: 0.5,
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
    letterSpacing: -0.8,
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 30,
  },
  featurePill: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  featurePillText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.75)',
    fontWeight: '600',
  },
  divider: {
    width: '100%',
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    marginBottom: 24,
  },
  loginPrompt: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.5)',
    marginBottom: 18,
    textAlign: 'center',
  },
  connectButton: {
    width: '100%',
    height: 56,
    borderRadius: 28,
    backgroundColor: SWIGGY_ORANGE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: SWIGGY_ORANGE,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 20,
    elevation: 10,
  },
  connectButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
  errorText: { marginTop: 16, fontSize: 13, color: '#FF9B73', textAlign: 'center', lineHeight: 18 },
  skipButton: { marginTop: 12, paddingVertical: 12, paddingHorizontal: 24 },
  skipText: { fontSize: 15, fontWeight: '600', color: 'rgba(255,255,255,0.75)' },
  disclaimer: {
    marginTop: 16,
    fontSize: 12,
    color: 'rgba(255,255,255,0.3)',
    textAlign: 'center',
    lineHeight: 18,
  },
});
