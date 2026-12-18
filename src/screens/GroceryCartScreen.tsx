/**
 * Grocery cart and checkout. Copies the cart to Swiggy, shows Swiggy's own
 * bill, and places the order only on an explicit tap.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, ScrollView, StatusBar, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { Text } from '../components/Text';
import Stepper from '../components/grocery/Stepper';
import { G, rupees } from '../components/grocery/theme';
import {
  errorMessage, getInstamartBill, isSwiggyDisconnected, placeInstamartOrder, updateInstamartCart,
} from '../api/swiggy.api';
import { Address, Bill, cartProblem } from '../api/swiggy.mappers';
import { cartTotals, useGroceryCart } from '../store/useGroceryCart';
import { useAppStore } from '../store/useAppStore';
import { CustomLoader } from '../components/CustomLoader';

export default function GroceryCartScreen({ route, navigation }: any) {
  const address = route.params.address as Address;
  const insets = useSafeAreaInsets();
  const showAlert = useAppStore((s) => s.showAlert);
  const lines = useGroceryCart((s) => s.lines);
  const clear = useGroceryCart((s) => s.clear);
  const { saved } = cartTotals(lines);

  const [bill, setBill] = useState<Bill | null>(null);
  const [error, setError] = useState('');
  const [placing, setPlacing] = useState(false);
  const submitted = useRef(false); // blocks a second order from a double tap
  const billRun = useRef(0);
  // Cart writes go one after another, so Swiggy always ends on the latest one.
  const writes = useRef<Promise<unknown>>(Promise.resolve());

  const price = useCallback(() => {
    const run = ++billRun.current;
    setError('');
    setBill(null);
    writes.current = writes.current.then(async () => {
      if (run !== billRun.current) return;
      try {
        // Swiggy answers with the new bill.
        let next = await updateInstamartCart(
          address.id,
          lines.map(({ pack, quantity }) => ({ spinId: pack.spinId, skuId: pack.skuId, quantity })),
        );
        if (next.total === undefined) next = await getInstamartBill();
        if (run !== billRun.current) return;
        if (next.total === undefined) {
          setError("Swiggy didn't return a total for this order, so it can't be placed from Nexor yet.");
        } else {
          const problem = cartProblem(next, lines.map(({ pack, quantity }) => ({ id: pack.spinId, name: pack.name, quantity })));
          if (problem) setError(problem);
          else setBill(next);
        }
      } catch (e) {
        if (run !== billRun.current) return;
        if (isSwiggyDisconnected(e)) navigation.replace('SwiggyConnect', { mode: 'grocery' });
        else setError(errorMessage(e));
      }
    });
  }, [address.id, lines, navigation]);

  useEffect(() => {
    // The old bill is wrong as soon as a quantity changes.
    billRun.current += 1;
    setBill(null);
    if (submitted.current) return;
    if (!lines.length) {
      navigation.goBack();
      return;
    }
    const timer = setTimeout(price, 500);
    return () => clearTimeout(timer);
  }, [lines, navigation, price]);

  const placeOrder = async () => {
    if (!bill || submitted.current) return;
    submitted.current = true;
    setPlacing(true);
    try {
      const { orderId, pendingPayment } = await placeInstamartOrder(address.id, 'Cash');
      navigation.popToTop();
      if (pendingPayment) {
        showAlert('Payment needed', 'Swiggy is waiting for payment, so this order is not placed yet. Please finish it in the Swiggy app.');
      } else {
        clear();
        showAlert('Order placed', `Swiggy has your grocery order${orderId ? ` (${orderId})` : ''}. You can follow it in the Swiggy app.`);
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
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      <View style={styles.header}>
        <TouchableOpacity style={styles.back} onPress={() => navigation.goBack()} disabled={placing} accessibilityLabel="Back">
          <Feather name="arrow-left" size={22} color={G.ink} />
        </TouchableOpacity>
        <Text style={styles.title}>Your cart</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View pointerEvents={placing ? 'none' : 'auto'}>
          {lines.map(({ pack, quantity }) => (
            <View key={pack.spinId} style={styles.line}>
              <View style={styles.photo}>
                {pack.image && <Image source={{ uri: pack.image }} style={styles.image} resizeMode="contain" />}
              </View>
              <View style={styles.lineText}>
                <Text style={styles.name} numberOfLines={2}>{pack.name}</Text>
                {!!pack.size && <Text style={styles.detail}>{pack.size}</Text>}
                <Text style={styles.linePrice}>{rupees(pack.price * quantity)}</Text>
              </View>
              <Stepper pack={pack} />
            </View>
          ))}
        </View>

        <View style={styles.panel}>
          <Text style={styles.heading}>Deliver to {address.label}</Text>
          {!!address.detail && <Text style={styles.detail}>{address.detail}</Text>}
        </View>

        <View style={styles.panel}>
          <Text style={styles.heading}>Bill</Text>
          {error ? (
            <>
              <Text style={styles.error}>{error}</Text>
              <TouchableOpacity style={styles.retry} onPress={price}><Text style={styles.retryText}>Try again</Text></TouchableOpacity>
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
                <Text style={styles.total}>To pay in cash</Text>
                <Text style={styles.total}>{rupees(bill.total!)}</Text>
              </View>
              {saved > 0 && <Text style={styles.saved}>You save {rupees(saved)} on MRP</Text>}
            </>
          )}
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity style={[styles.place, (!bill || placing) && styles.placeOff]} disabled={!bill || placing} onPress={placeOrder}>
          {placing
            ? <CustomLoader size={26} color="#FFFFFF" />
            : <Text style={styles.placeText}>{bill ? `Place order, pay ${rupees(bill.total!)} cash` : 'Place order'}</Text>}
        </TouchableOpacity>
        <Text style={styles.footnote}>Fulfilled by Swiggy Instamart</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFF' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, height: 56 },
  back: { width: 40, height: 48, justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '700', color: G.ink },
  content: { paddingHorizontal: 16, paddingBottom: 28 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  photo: { width: 72, height: 72, borderRadius: 18, backgroundColor: G.tile, alignItems: 'center', justifyContent: 'center' },
  image: { width: 56, height: 56 },
  lineText: { flex: 1, gap: 2 },
  name: { fontSize: 15, fontWeight: '600', color: G.ink, lineHeight: 20 },
  linePrice: { fontSize: 15, fontWeight: '700', color: G.ink },
  detail: { fontSize: 14, color: G.muted, lineHeight: 20 },
  panel: { marginTop: 16, backgroundColor: G.tile, borderRadius: 22, padding: 18 },
  heading: { fontSize: 17, fontWeight: '700', color: G.ink, marginBottom: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, gap: 16 },
  total: { fontSize: 17, fontWeight: '700', color: G.ink },
  saved: { fontSize: 14, fontWeight: '600', color: G.green, marginTop: 4 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  error: { fontSize: 14, color: G.error, lineHeight: 20 },
  retry: { alignSelf: 'flex-start', marginTop: 12, backgroundColor: '#FFF', borderRadius: 14, paddingHorizontal: 18, paddingVertical: 11 },
  retryText: { fontSize: 14, fontWeight: '700', color: G.ink },
  footer: { paddingHorizontal: 16, paddingTop: 12 },
  place: { height: 56, borderRadius: 20, backgroundColor: G.green, alignItems: 'center', justifyContent: 'center' },
  placeOff: { opacity: 0.4 },
  placeText: { fontSize: 16, fontWeight: '700', color: '#FFF' },
  footnote: { fontSize: 12, color: G.muted, textAlign: 'center', marginTop: 8 },
});
