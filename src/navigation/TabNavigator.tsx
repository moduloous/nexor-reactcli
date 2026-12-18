import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  Animated,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Image,
  ImageSourcePropType,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

import HomeScreen from '../screens/HomeScreen';
import SearchScreen from '../screens/SearchScreen';
import OrdersScreen from '../screens/OrdersScreen';
import ProfileScreen from '../screens/ProfileScreen';

import FlashScreen from '../screens/FlashScreen';

const GridScreen = () => (
  <View style={{ flex: 1, backgroundColor: '#F9F8FC', justifyContent: 'center', alignItems: 'center' }}>
    <View style={{ width: '100%', alignItems: 'center', transform: [{ translateY: -120 }] }}>
      <View style={{ width: '100%', height: 600, justifyContent: 'center', alignItems: 'center', marginTop: -60 }}>
        <Image 
          source={{ uri: 'https://mtxqrudcbctmjtrotuyk.supabase.co/storage/v1/object/sign/grid%20icons/gridcard.png?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV83NjNhNzI3NC04MDNmLTQyMDYtYWQwYS0xOTBhYThhOTI1Y2MiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJncmlkIGljb25zL2dyaWRjYXJkLnBuZyIsInNjb3BlIjoiZG93bmxvYWQiLCJpYXQiOjE3ODY0NTk3NzQsImV4cCI6MTgxNzk5NTc3NH0.98hpNR_AEA2CKR_sALQH8mWaJ9oMyROqr3S0CJ2BXh0' }} 
          style={{ width: '100%', height: '100%', position: 'absolute' }}
          resizeMode="contain"
        />
      </View>
      <Text style={{ fontSize: 18, color: '#000', fontFamily: 'Figtree-Medium', marginTop: -60, fontStyle: 'italic', textAlign: 'center', paddingHorizontal: 30 }}>
        Your personalized space to dump your moments
      </Text>
      <Text style={{ fontSize: 22, color: '#000', fontFamily: 'Figtree-Bold', marginTop: 12, textAlign: 'center' }}>
        Launching soon
      </Text>
    </View>
  </View>
);

const BAR_HEIGHT = 64;
const PROFILE_SIZE = 64;
const INK = '#111318';
// The blue from the splash and login glow.
const PROFILE_GRADIENT = ['#36BCFF', '#1E86FF', '#0B57FF'];

export type TabKey = 'Home' | 'Flash' | 'Grid' | 'Orders' | 'Profile';

interface Tab {
  key: Exclude<TabKey, 'Profile'>;
  label: string;
  light: ImageSourcePropType;
  bold: ImageSourcePropType;
}

// Iconly icons (see src/assets/nav/CREDITS.md): outline when idle, filled when selected.
const TABS: Tab[] = [
  { key: 'Home', label: 'Home', light: require('../assets/nav/home-light.png'), bold: require('../assets/nav/home-bold.png') },
  { key: 'Flash', label: 'Flash', light: require('../assets/nav/flash-light.png'), bold: require('../assets/nav/flash-bold.png') },
  { key: 'Orders', label: 'Orders', light: require('../assets/nav/bag-light.png'), bold: require('../assets/nav/bag-bold.png') },
  { key: 'Grid', label: 'Grid', light: require('../assets/nav/category-light.png'), bold: require('../assets/nav/category-bold.png') },
];

// The selected tab takes this many shares of the bar; every other tab takes one.
const ACTIVE_SHARE = 2.3;
const TOTAL_SHARES = TABS.length - 1 + ACTIVE_SHARE;
const PROFILE_POS = TABS.length; // past the last tab: the bubble slides off toward Profile
const LABEL_GAP = 8;

const TabButton = memo(function TabButton({
  tab,
  index,
  pos,
  active,
  onPress,
}: {
  tab: Tab;
  index: number;
  pos: Animated.Value;
  active: boolean;
  onPress: (key: TabKey) => void;
}) {
  const handlePress = useCallback(() => onPress(tab.key), [onPress, tab.key]);
  const [labelWidth, setLabelWidth] = useState(0);

  // 1 when the bubble sits on this tab, 0 once it is a whole tab away.
  const near = pos.interpolate({
    inputRange: [index - 1, index, index + 1],
    outputRange: [0, 1, 0],
    extrapolate: 'clamp',
  });
  const flex = near.interpolate({ inputRange: [0, 1], outputRange: [1, ACTIVE_SHARE] });
  const labelBox = near.interpolate({ inputRange: [0, 1], outputRange: [0, labelWidth + LABEL_GAP] });
  const idle = near.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });

  return (
    <Animated.View style={[styles.tabSlot, { flex }]}>
      <TouchableOpacity
        onPress={handlePress}
        activeOpacity={0.7}
        style={styles.tabButton}
        hitSlop={{ top: 8, bottom: 8 }}
        accessibilityRole="button"
        accessibilityLabel={tab.label}
        accessibilityState={{ selected: active }}
      >
        <View style={styles.iconBox}>
          <Animated.Image source={tab.light} style={[styles.icon, { opacity: idle }]} resizeMode="contain" />
          <Animated.Image source={tab.bold} style={[styles.icon, styles.iconOver, { opacity: near }]} resizeMode="contain" />
        </View>
        <Animated.View style={[styles.labelBox, { width: labelBox, opacity: near }]}>
          <Text style={[styles.label, labelWidth > 0 && { width: labelWidth }]} numberOfLines={1}>{tab.label}</Text>
        </Animated.View>
        {/* Measures the name once, so it can slide open to exactly its width. */}
        <Text
          style={[styles.label, styles.measure]}
          numberOfLines={1}
          onLayout={(e) => setLabelWidth(Math.ceil(e.nativeEvent.layout.width))}
        >
          {tab.label}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
});

function SolidBottomNav({ state, navigation }: any) {
  const activeTab = state.routes[state.index].name as TabKey;
  const tabIndex = TABS.findIndex((t) => t.key === activeTab);
  const target = tabIndex === -1 ? PROFILE_POS : tabIndex;

  const pos = useRef(new Animated.Value(target)).current;
  const [rowWidth, setRowWidth] = useState(0);

  useEffect(() => {
    Animated.spring(pos, {
      toValue: target,
      useNativeDriver: false, // the tabs change width, which the native driver can't animate
      friction: 8,
      tension: 70,
    }).start();
  }, [pos, target]);

  const onTabPress = useCallback(
    (key: TabKey) => {
      const isFocused = activeTab === key;
      const route = state.routes.find((r: any) => r.name === key);
      if (!route) return;

      if (!isFocused) {
        navigation.navigate(route.name);
      }
      navigation.emit({
        type: 'tabPress',
        target: route.key,
        canPreventDefault: false,
      });
    },
    [activeTab, navigation, state.routes]
  );

  const share = rowWidth / TOTAL_SHARES;
  const bubbleX = pos.interpolate({ inputRange: [0, PROFILE_POS], outputRange: [0, share * PROFILE_POS] });
  const bubbleOpacity = pos.interpolate({
    inputRange: [PROFILE_POS - 1, PROFILE_POS - 0.2],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  const profileActive = activeTab === 'Profile';

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      <View style={styles.pill}>
        <View style={styles.row} onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}>
          {rowWidth > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.bubble,
                { width: share * ACTIVE_SHARE, opacity: bubbleOpacity, transform: [{ translateX: bubbleX }] },
              ]}
            />
          )}
          {TABS.map((tab, index) => (
            <TabButton
              key={tab.key}
              tab={tab}
              index={index}
              pos={pos}
              active={activeTab === tab.key}
              onPress={onTabPress}
            />
          ))}
        </View>
      </View>

      <TouchableOpacity
        onPress={() => onTabPress('Profile')}
        activeOpacity={0.85}
        style={styles.profileShadow}
        accessibilityRole="button"
        accessibilityLabel="Profile"
        accessibilityState={{ selected: profileActive }}
      >
        <LinearGradient
          colors={PROFILE_GRADIENT}
          start={{ x: 0.15, y: 0 }}
          end={{ x: 0.85, y: 1 }}
          style={styles.profile}
        >
          <Image source={require('../assets/nav/user-bold.png')} style={styles.profileIcon} resizeMode="contain" />
        </LinearGradient>
        {/* White ring while Profile is open; a separate layer so the shadow underneath never changes. */}
        {profileActive && <View pointerEvents="none" style={styles.profileRing} />}
      </TouchableOpacity>
    </View>
  );
}

const Tab = createBottomTabNavigator();

export default function TabNavigator() {
  return (
    <Tab.Navigator
      tabBar={props => <SolidBottomNav {...props} />}
      screenOptions={{
        headerShown: false,
        animation: 'none',
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Flash" component={FlashScreen} />
      <Tab.Screen name="Orders" component={OrdersScreen} />
      <Tab.Screen name="Grid" component={GridScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 20,
    right: 20,
    bottom: 30,
    flexDirection: 'row',
    alignItems: 'center',
  },
  pill: {
    flex: 1,
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
    backgroundColor: '#EEF0F3',
    borderWidth: 1,
    borderColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 6,
    marginRight: 12,
    ...Platform.select({
      ios: {
        shadowColor: '#1B2440',
        shadowOpacity: 0.12,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 10 },
      },
      android: {
        elevation: 10,
      },
    }),
  },
  row: {
    flex: 1,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
  },
  bubble: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: (BAR_HEIGHT - 12) / 2,
    backgroundColor: '#FFFFFF',
    ...Platform.select({
      ios: {
        shadowColor: '#1B2440',
        shadowOpacity: 0.08,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 3 },
      },
      android: {
        elevation: 2,
      },
    }),
  },
  tabSlot: {
    height: '100%',
    overflow: 'hidden',
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBox: {
    width: 24,
    height: 24,
  },
  icon: {
    width: 24,
    height: 24,
    tintColor: INK,
  },
  iconOver: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  labelBox: {
    overflow: 'hidden',
    alignItems: 'flex-start',
    paddingLeft: LABEL_GAP,
  },
  label: {
    fontSize: 15,
    fontFamily: 'Figtree-Bold',
    color: INK,
  },
  measure: {
    position: 'absolute',
    opacity: 0,
    left: -1000,
  },
  profileShadow: {
    width: PROFILE_SIZE,
    height: PROFILE_SIZE,
    borderRadius: PROFILE_SIZE / 2,
    // A solid base keeps Android's shadow round (with no background it can turn square).
    backgroundColor: '#1E86FF',
    ...Platform.select({
      ios: {
        shadowColor: '#0B57FF',
        shadowOpacity: 0.35,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 8 },
      },
      android: {
        elevation: 10,
      },
    }),
  },
  profileRing: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    borderRadius: PROFILE_SIZE / 2,
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  profile: {
    flex: 1,
    borderRadius: PROFILE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  profileIcon: {
    width: 26,
    height: 26,
    tintColor: '#FFFFFF',
  },
});
