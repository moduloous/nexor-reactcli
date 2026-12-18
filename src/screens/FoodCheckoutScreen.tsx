/**
 * Food checkout. Copies the chosen dishes into the user's Swiggy cart, shows
 * Swiggy's own bill, and places the order only on an explicit tap.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StatusBar, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { Text } from '../components/Text';
import {
  errorMessage, getSwiggyBill, isSwiggyDisconnected, placeSwiggyOrder, updateSwiggyCart,
} from '../api/swiggy.api';
import { Address, Bill, cartProblem, findCartItem, FoodLine } from '../api/swiggy.mappers';
import { useAppStore } from '../store/useAppStore';
import { CustomLoader } from '../components/CustomLoader';

const rupees = (n: number) => `₹${Number.isInteger(n) ? n : n.toFixed(2)}`;

export default function FoodCheckoutScreen({ route, navigation }: any) {
  const { restaurant, address, lines } = route.params as {
    restaurant: { id: string; name: string };
    address: Address | null;
    lines: FoodLine[];
  };
  const insets = useSafeAreaInsets();
  const showAlert = useAppStore((s) => s.showAlert);

  const [bill, setBill] = useState<Bill | null>(null);
  const [error, setError] = useState('');
  const [placing, setPlacing] = useState(false);
  const submitted = useRef(false); // blocks a second order from a double tap

  const prepare = useCallback(async () => {
    setError('');
    setBill(null);
    if (!address) {
      setError('Add a delivery address in your Swiggy account, then try again.');
      return;
    }
    try {
      // This replaces whatever was in the cart, and answers with the bill.
      let next = await updateSwiggyCart(address.id, restaurant.id, lines.map((l) => ({ itemId: l.dish.id, quantity: l.quantity, ...l.options?.send })));
      if (next?.total === undefined) next = await getSwiggyBill(address.id, restaurant.name);
      if (next.total === undefined) {
        setError("Swiggy didn't return a total for this order, so it can't be placed from Nexor yet.");
        return;
      }
      const problem = cartProblem(next, lines.map((l) => ({ id: l.dish.id, name: l.dish.name, quantity: l.quantity, options: l.options?.ids })));
      if (problem) setError(problem);
      else setBill(next);
    } catch (e) {
      if (isSwiggyDisconnected(e)) navigation.replace('SwiggyConnect', { mode: 'food' });
      else setError(errorMessage(e));
    }
  }, [address, lines, navigation, restaurant.id, restaurant.name]);

  useEffect(() => { prepare(); }, [prepare]);

  const placeOrder = async () => {
    if (!address || !bill || submitted.current) return;
    submitted.current = true;
    setPlacing(true);
    try {
      const { orderId, pendingPayment } = await placeSwiggyOrder(address.id, 'Cash');
      navigation.popToTop();
      if (pendingPayment) {
        showAlert('Payment needed', 'Swiggy is waiting for payment, so this order is not placed yet. Please finish it in the Swiggy app.');
      } else if (orderId) {
        navigation.navigate('OrderTracking', { orderId, source: 'swiggy' });
      } else {
        showAlert('Order placed', `Swiggy has your order from ${restaurant.name}.`);
      }
    } catch (e: any) {
      const status = e?.response?.status;
      if (status === 422 || status === 400 || status === 403 || status === 429) {
        // Swiggy refused it, so nothing was placed and retrying is safe.
        submitted.current = false;
        showAlert('Order not placed', isSwiggyDisconnected(e) ? 'Your Swiggy connection expired. Connect again to order.' : errorMessage(e));
      } else {
        // No clear answer: it may have gone through. Don't invite a duplicate.
        navigation.popToTop();
        showAlert('Check your order', "We couldn't confirm whether Swiggy received this order. Check your orders in the Swiggy app before ordering again.");
      }
    } finally {
      setPlacing(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFF" />
      <TouchableOpacity style={styles.back} onPress={() => navigation.goBack()} disabled={placing} accessibilityLabel="Back">
        <Feather name="arrow-left" size={22} color="#1A1A24" />
      </TouchableOpacity>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{restaurant.name}</Text>

        {lines.map(({ key, dish, quantity, price, options }) => (
          <View key={key} style={styles.row}>
            <View style={styles.itemText}>
              <Text style={styles.item}>{quantity} × {dish.name}</Text>
              {!!options && <Text style={styles.detail}>{options.label}</Text>}
            </View>
            <Text style={styles.amount}>{rupees((bill && findCartItem(bill, dish.id, options?.ids)?.amount) ?? price * quantity)}</Text>
          </View>
        ))}

        <Text style={styles.heading}>Deliver to</Text>
        <Text style={styles.label}>{address?.label ?? 'No saved address'}</Text>
        {!!address?.detail && <Text style={styles.detail}>{address.detail}</Text>}

        <Text style={styles.heading}>Payment</Text>
        <Text style={styles.label}>Cash on delivery</Text>

        <Text style={styles.heading}>Bill</Text>
        {error ? (
          <>
            <Text style={styles.error}>{error}</Text>
            <TouchableOpacity style={styles.retry} onPress={prepare}><Text style={styles.retryText}>Try again</Text></TouchableOpacity>
          </>
        ) : !bill ? (
          <View style={styles.loading}>
            <CustomLoader size={26} />
            <Text style={styles.detail}>Getting the final price from Swiggy</Text>
          </View>
        ) : (
          <>
            {bill.lines.map((l, i) => (
              <View key={i} style={styles.row}>
                <Text style={styles.detail}>{l.label}</Text>
                <Text style={styles.detail}>{rupees(l.amount)}</Text>
              </View>
            ))}
            <View style={styles.row}>
              <Text style={styles.total}>To pay</Text>
              <Text style={styles.total}>{rupees(bill.total!)}</Text>
            </View>
          </>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <TouchableOpacity style={[styles.place, (!bill || placing) && styles.placeOff]} disabled={!bill || placing} onPress={placeOrder}>
          {placing
            ? <CustomLoader size={26} color="#FFFFFF" />
            : <Text style={styles.placeText}>{bill ? `Place order, pay ${rupees(bill.total!)} cash` : 'Place order'}</Text>}
        </TouchableOpacity>
        <Text style={styles.footnote}>Fulfilled by Swiggy</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFF' },
  back: { width: 44, height: 44, justifyContent: 'center', marginLeft: 16 },
  content: { paddingHorizontal: 16, paddingBottom: 32 },
  title: { fontSize: 26, fontWeight: '700', color: '#1A1A24', marginBottom: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, gap: 16 },
  itemText: { flex: 1 },
  item: { fontSize: 15, color: '#1A1A24' },
  amount: { fontSize: 15, fontWeight: '500', color: '#1A1A24' },
  heading: { fontSize: 18, fontWeight: '700', color: '#1A1A24', marginTop: 28, marginBottom: 6 },
  label: { fontSize: 15, fontWeight: '500', color: '#1A1A24' },
  detail: { fontSize: 14, color: '#706B82', lineHeight: 20 },
  total: { fontSize: 18, fontWeight: '700', color: '#1A1A24' },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  error: { fontSize: 14, color: '#B3261E', lineHeight: 20 },
  retry: { alignSelf: 'flex-start', marginTop: 12, backgroundColor: '#F3F1F8', borderRadius: 20, paddingHorizontal: 20, paddingVertical: 11 },
  retryText: { fontSize: 14, fontWeight: '700', color: '#1A1A24' },
  footer: { paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#F0EEF6' },
  place: { height: 56, borderRadius: 28, backgroundColor: '#302D3A', alignItems: 'center', justifyContent: 'center' },
  placeOff: { opacity: 0.4 },
  placeText: { fontSize: 16, fontWeight: '700', color: '#FFF' },
  footnote: { fontSize: 12, color: '#706B82', textAlign: 'center', marginTop: 8 },
});
