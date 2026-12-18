import React, { useEffect } from 'react';
import { View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import TabNavigator from './TabNavigator';
import { HomeSurface, serviceScreenOptions, withServiceTransition } from './serviceTransition';
import LoginScreen from '../screens/LoginScreen';
import MedicinesScreen from '../screens/MedicinesScreen';
import EventsScreen from '../screens/EventsScreen';
import EventDetailScreen from '../screens/EventDetailScreen';
import StaysScreen from '../screens/StaysScreen';
import TravelScreen from '../screens/TravelScreen';
import FlightResultsScreen from '../screens/FlightResultsScreen';
import StayDetailScreen from '../screens/StayDetailScreen';
import CategoryComingSoonScreen from '../screens/CategoryComingSoonScreen';
import AllMedicinesScreen from '../screens/AllMedicinesScreen';
import CartScreen from '../screens/CartScreen';
import PrescriptionOrderScreen from '../screens/PrescriptionOrderScreen';
import OrderTrackingScreen from '../screens/OrderTrackingScreen';
import OrderDetailsScreen from '../screens/OrderDetailsScreen';
import SwiggyCallbackScreen from '../screens/SwiggyCallbackScreen';
import SwiggyConnectScreen from '../screens/SwiggyConnectScreen';
import SwiggyFoodScreen from '../screens/SwiggyFoodScreen';
import SwiggyGroceryScreen from '../screens/SwiggyGroceryScreen';
import GroceryCartScreen from '../screens/GroceryCartScreen';
import SwiggyRestaurantScreen from '../screens/SwiggyRestaurantScreen';
import FoodCheckoutScreen from '../screens/FoodCheckoutScreen';
import { fetchSwiggyStatus } from '../api/swiggy.api';
import { hasAnsweredSwiggyPrompt, markSwiggyPromptAnswered } from '../lib/swiggyPrompt';
import { useAppStore } from '../store/useAppStore';
import { supabase } from '../lib/supabase';
import { CustomAlertModal } from '../components/CustomAlertModal';
import { CustomLoader } from '../components/CustomLoader';

const Stack = createNativeStackNavigator();

// Opened from the home tiles, so they share its surface while opening.
const Medicines = withServiceTransition(MedicinesScreen);
const SwiggyFood = withServiceTransition(SwiggyFoodScreen);
const SwiggyGrocery = withServiceTransition(SwiggyGroceryScreen);
const Events = withServiceTransition(EventsScreen);
const Stays = withServiceTransition(StaysScreen);
const Travel = withServiceTransition(TravelScreen);
const CategoryComingSoon = withServiceTransition(CategoryComingSoonScreen);

const Home = () => <HomeSurface><TabNavigator /></HomeSurface>;

/** Deep-link config — maps nexor:// URIs to named screens */
const linking = {
  prefixes: ['nexor://'],
  config: {
    screens: {
      // Swiggy OAuth callback: nexor://swiggy/callback?code=xxx
      SwiggyCallback: 'swiggy/callback',
      Main: 'main',
    },
  },
};

function LoadingScreen() {
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FFFFFF' }}>
      <CustomLoader size={60} />
    </View>
  );
}

export default function RootNavigator() {
  const isAuthenticated = useAppStore((state) => state.isAuthenticated);
  const isLoading = useAppStore((state) => state.isLoading);
  const setAuth = useAppStore((state) => state.setAuth);
  const logout = useAppStore((state) => state.logout);
  const setLoading = useAppStore((state) => state.setLoading);
  const userId = useAppStore((state) => state.user?.id);
  const swiggyGate = useAppStore((state) => state.swiggyGate);

  // Learn whether Swiggy is linked; after a login, offer the one-time step.
  useEffect(() => {
    if (!userId) return;
    const store = useAppStore.getState;
    const stillHere = () => store().user?.id === userId;

    const statusRequest = fetchSwiggyStatus().then((status) => {
      // Don't let a slow reply overwrite a connection made in the meantime.
      if (stillHere() && store().swiggyStatus === 'unknown') store().setSwiggyStatus(status);
      return status;
    });

    if (store().swiggyGate === 'checking') {
      // The hosted backend can take ~50s to wake, so don't hold login for it.
      const timeout = new Promise<'unknown'>((resolve) => setTimeout(() => resolve('unknown'), 6000));
      Promise.all([Promise.race([statusRequest, timeout]), hasAnsweredSwiggyPrompt(userId)]).then(
        ([status, answered]) => {
          if (!stillHere() || store().swiggyGate !== 'checking') return;
          store().setSwiggyGate(status === 'disconnected' && !answered ? 'prompt' : 'none');
        },
      );
    }
  }, [userId]);

  const closeSwiggyPrompt = () => {
    if (userId) markSwiggyPromptAnswered(userId);
    useAppStore.getState().setSwiggyGate('none');
  };

  useEffect(() => {
    // Check for existing session on app startup
    setLoading(true);
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        setAuth(session.access_token, session.refresh_token ?? '', {
          id: session.user.id,
          email: session.user.email ?? '',
          name: session.user.email?.split('@')[0] || 'User',
          phone: '',
        });
      }
      setLoading(false);
    });

    // Listen to future auth changes (token refresh, logout, etc.)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (session) {
          setAuth(session.access_token, session.refresh_token ?? '', {
            id: session.user.id,
            email: session.user.email ?? '',
            name: session.user.email?.split('@')[0] || 'User',
            phone: '',
          });
        } else {
          logout();
        }
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  return (
    <>
      <NavigationContainer linking={linking}>
        <Stack.Navigator
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: '#FFFFFF' },
            animation: 'fade_from_bottom',
          }}
        >
          {isLoading || (isAuthenticated && swiggyGate === 'checking') ? (
            <Stack.Screen name="Loading" component={LoadingScreen} />
          ) : isAuthenticated && swiggyGate === 'prompt' ? (
            <Stack.Screen name="SwiggyOnboarding" options={{ animation: 'fade' }}>
              {(props) => <SwiggyConnectScreen {...props} onFinish={closeSwiggyPrompt} />}
            </Stack.Screen>
          ) : isAuthenticated ? (
            <>
              <Stack.Screen name="Main" component={Home} />
              <Stack.Screen
                name="Medicines"
                component={Medicines}
                options={serviceScreenOptions}
              />
              <Stack.Screen
                name="PrescriptionOrder"
                component={PrescriptionOrderScreen}
                options={{ contentStyle: { backgroundColor: '#F9F8FC' } }}
              />
              <Stack.Screen
                name="AllMedicines"
                component={AllMedicinesScreen}
                options={{ contentStyle: { backgroundColor: '#FFFFFF' } }}
              />
              <Stack.Screen
                name="CategoryComingSoon"
                component={CategoryComingSoon}
                options={serviceScreenOptions}
              />
              <Stack.Screen
                name="Cart"
                component={CartScreen}
                options={{ contentStyle: { backgroundColor: '#F9F8FC' } }}
              />
              <Stack.Screen
                name="OrderTracking"
                component={OrderTrackingScreen}
                options={{ contentStyle: { backgroundColor: '#FFF' } }}
              />
              <Stack.Screen
                name="OrderDetails"
                component={OrderDetailsScreen}
                options={{ contentStyle: { backgroundColor: '#F9F8FC' } }}
              />
              {/* ── Swiggy Screens ─────────────────────────────────────── */}
              {/* OAuth deep-link callback */}
              <Stack.Screen
                name="SwiggyCallback"
                component={SwiggyCallbackScreen}
                options={{ contentStyle: { backgroundColor: '#0D0D0D' }, animation: 'fade' }}
              />
              {/* Reconnect, opened only when the user taps "Connect Swiggy" */}
              <Stack.Screen
                name="SwiggyConnect"
                component={SwiggyConnectScreen}
                options={{ contentStyle: { backgroundColor: '#1A0A00' } }}
              />
              {/* Live food delivery */}
              <Stack.Screen
                name="SwiggyFood"
                component={SwiggyFood}
                options={serviceScreenOptions}
              />
              {/* Live grocery / Instamart */}
              <Stack.Screen
                name="SwiggyGrocery"
                component={SwiggyGrocery}
                options={serviceScreenOptions}
              />
              {/* Restaurant menu + ordering */}
              <Stack.Screen
                name="SwiggyRestaurant"
                component={SwiggyRestaurantScreen}
                options={{ contentStyle: { backgroundColor: '#FAFAFA' } }}
              />
              <Stack.Screen name="FoodCheckout" component={FoodCheckoutScreen} />
              {/* Swiggy Scenes */}
              <Stack.Screen name="Events" component={Events} options={serviceScreenOptions} />
              <Stack.Screen name="EventDetail" component={EventDetailScreen} />
              <Stack.Screen name="Stays" component={Stays} options={serviceScreenOptions} />
              <Stack.Screen name="Travel" component={Travel} options={serviceScreenOptions} />
              <Stack.Screen name="StayDetail" component={StayDetailScreen} />
              <Stack.Screen name="FlightResults" component={FlightResultsScreen} />
              <Stack.Screen name="GroceryCart" component={GroceryCartScreen} />
            </>
          ) : (
            <Stack.Screen name="Login" component={LoginScreen} />
          )}
        </Stack.Navigator>
      </NavigationContainer>
      <CustomAlertModal />
    </>
  );
}
