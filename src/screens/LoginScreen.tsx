import React, { useState, useRef, useCallback } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  Dimensions,
  Image,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  LayoutAnimation,
  UIManager,
  Animated,
} from 'react-native';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}
import GlowBackground from '../components/GlowBackground';
import { CustomLoader } from '../components/CustomLoader';
import { Text } from '../components/Text';
import { TextInput } from '../components/TextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { useAppStore } from '../store/useAppStore';

const { height } = Dimensions.get('window');

export default function LoginScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const [isLogin, setIsLogin] = useState(true);
  const [containerWidth, setContainerWidth] = useState(0);
  // Where the card starts, so the blue always begins just above it (sign up is taller).
  const [cardTop, setCardTop] = useState(height * 0.53);
  const slideAnim = useRef(new Animated.Value(0)).current;

  // Form fields
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const setAuth = useAppStore((state) => state.setAuth);

  const handleToggle = useCallback((loginState: boolean) => {
    if (isLogin === loginState) return;
    
    // Snappier, more optimized layout animation
    LayoutAnimation.configureNext({
      duration: 200,
      create: { type: LayoutAnimation.Types.easeOut, property: LayoutAnimation.Properties.opacity },
      update: { type: LayoutAnimation.Types.easeOut },
      delete: { type: LayoutAnimation.Types.easeOut, property: LayoutAnimation.Properties.opacity },
    });
    
    setIsLogin(loginState);
    
    Animated.timing(slideAnim, {
      toValue: loginState ? 0 : 1,
      duration: 200,
      useNativeDriver: true,
    }).start();
  }, [isLogin, slideAnim]);

  const handleAuth = async () => {
    if (isLogin) {
      if (!email || !password) {
        useAppStore.getState().showAlert('Error', 'Please enter email and password');
        return;
      }
    } else {
      if (!username || !email || !password || !confirmPassword) {
        useAppStore.getState().showAlert('Error', 'Please fill in all fields');
        return;
      }
      if (password !== confirmPassword) {
        useAppStore.getState().showAlert('Error', 'Passwords do not match');
        return;
      }
    }

    setLoading(true);
    // Set before signing in: the navigator reacts as soon as the session exists.
    const { setSwiggyGate } = useAppStore.getState();
    setSwiggyGate(isLogin ? 'checking' : 'prompt');

    try {
      if (isLogin) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;

        if (data.session) {
          setAuth(data.session.access_token, data.session.refresh_token, {
            id: data.user.id,
            email: data.user.email,
            name: data.user.email?.split('@')[0] || 'User',
            phone: '',
          });
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              username,
            },
          },
        });

        if (error) throw error;

        // With a session, RootNavigator signs the user in and shows the one-time
        // Swiggy step. Without one, Supabase wants the email confirmed first.
        if (!data.session) {
          setSwiggyGate('none');
          useAppStore.getState().showAlert('Almost done', 'Confirm your email from the link we sent, then log in.');
          handleToggle(true);
        }
      }
    } catch (error: any) {
      setSwiggyGate('none');
      useAppStore.getState().showAlert('Error', error.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <GlowBackground from={Math.min(0.3, Math.max(0, (cardTop / height - 0.45) / 0.55))} />
      <ScrollView contentContainerStyle={styles.scrollContent} bounces={false} showsVerticalScrollIndicator={false}>

        {/* Logo on the white top of the glow */}
        <View style={[styles.topSection, { paddingTop: insets.top }]}>
          <Image
            source={require('../assets/nexor-logo.png')}
            style={styles.logoImage}
            resizeMode="contain"
          />
        </View>

        {/* Glass card floating on the blue */}
        <View style={styles.bottomSectionWrapper}>
          <View
            style={[styles.bottomSection, { marginBottom: insets.bottom + 20 }]}
            onLayout={(e) => {
              const y = height * 0.3 + e.nativeEvent.layout.y; // the wrapper starts below the logo area
              if (Math.abs(y - cardTop) > 4) setCardTop(y);
            }}
          >

            {/* Segmented Control */}
            <View
              style={styles.segmentedControl}
              onLayout={(e) => {
                const width = e.nativeEvent.layout.width;
                if (Math.abs(containerWidth - width) > 1) {
                  setContainerWidth(width);
                }
              }}
            >
              <Animated.View
                style={[
                  styles.slidingPill,
                  {
                    width: containerWidth > 0 ? (containerWidth - 8) / 2 : '50%',
                    transform: [{
                      translateX: slideAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, containerWidth > 0 ? (containerWidth - 8) / 2 : 0]
                      })
                    }]
                  }
                ]}
              />
              <TouchableOpacity
                style={styles.segmentButton}
                onPress={() => handleToggle(true)}
                activeOpacity={1}
              >
                <Text style={[styles.segmentText, isLogin && styles.segmentTextActive]}>Login</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.segmentButton}
                onPress={() => handleToggle(false)}
                activeOpacity={1}
              >
                <Text style={[styles.segmentText, !isLogin && styles.segmentTextActive]}>Sign up</Text>
              </TouchableOpacity>
            </View>

            {/* Form */}
            <View style={styles.formContainer}>
              {!isLogin && (
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Username</Text>
                  <TextInput
                    style={styles.input}
                    value={username}
                    onChangeText={setUsername}
                    placeholderTextColor="rgba(255,255,255,0.6)"
                    autoCapitalize="none"
                  />
                </View>
              )}

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Email</Text>
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  placeholderTextColor="rgba(255,255,255,0.6)"
                  autoCapitalize="none"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Password</Text>
                <TextInput
                  style={styles.input}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  placeholderTextColor="rgba(255,255,255,0.6)"
                />
              </View>

              {!isLogin && (
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Confirm password</Text>
                  <TextInput
                    style={styles.input}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    secureTextEntry
                    placeholderTextColor="rgba(255,255,255,0.6)"
                  />
                </View>
              )}
            </View>

            {/* Action Button */}
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={handleAuth}
              disabled={loading}
              activeOpacity={0.8}
            >
              {loading ? (
                <CustomLoader size={24} />
              ) : (
                <Text style={styles.buttonText}>{isLogin ? 'Login' : 'Sign up'}</Text>
              )}
            </TouchableOpacity>

            {/* Continue as Guest */}
            {isLogin && (
              <TouchableOpacity style={styles.skipContainer} onPress={() => navigation.navigate('Main')}>
                <Text style={styles.skipText}>Continue as Guest</Text>
              </TouchableOpacity>
            )}

          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    flexGrow: 1,
  },
  topSection: {
    height: height * 0.3,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoImage: {
    width: 200,
    height: 80,
  },
  bottomSectionWrapper: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  bottomSection: {
    marginHorizontal: 20,
    borderRadius: 32,
    backgroundColor: 'rgba(20,90,255,0.24)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    paddingHorizontal: 24,
    paddingTop: 28,
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 30,
    marginBottom: 32,
    height: 52,
    padding: 4,
  },
  segmentButton: {
    flex: 1,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 2,
  },
  slidingPill: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    zIndex: 1,
  },
  segmentText: {
    fontSize: 15,
    fontFamily: 'Figtree-Bold',
    color: '#FFFFFF',
  },
  segmentTextActive: {
    color: '#111111',
  },
  formContainer: {
    marginBottom: 4,
  },
  inputGroup: {
    marginBottom: 28,
  },
  label: {
    fontSize: 14,
    fontFamily: 'Figtree-Bold',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  input: {
    fontSize: 16,
    color: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.55)',
    paddingVertical: 10,
    paddingHorizontal: 0,
    fontFamily: 'Figtree-Medium',
  },
  primaryButton: {
    backgroundColor: '#FFFFFF',
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
    marginTop: 20,
  },
  buttonText: {
    color: '#111111',
    fontSize: 16,
    fontFamily: 'Figtree-Bold',
  },
  skipContainer: {
    alignItems: 'center',
    marginBottom: 22,
  },
  skipText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 14,
    fontFamily: 'Figtree-Medium',
    textDecorationLine: 'underline',
  }
});
