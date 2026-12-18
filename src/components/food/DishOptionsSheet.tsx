/** Sizes and extras for one dish, loaded when it opens. */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { Text } from '../Text';
import {
  checkDish, clearSwiggyCart, DishCheck, errorMessage, FoodLocation, getDishOptions, isSwiggyDisconnected,
} from '../../api/swiggy.api';
import {
  CartOptions, ChoiceGroup, copyOrder, Dish, DishOptions, extrasPrice, Picked, settle, sizeKey, toCartOptions, unfinished, visibleGroups, withStandIns,
} from '../../api/swiggy.mappers';
import { CustomLoader } from '../CustomLoader';

interface Props {
  dish: Dish | null;
  restaurantId: string;
  location: FoodLocation;
  onAdd: (dish: Dish, options: CartOptions, price: number) => void;
  onClose: () => void;
  onDisconnected: () => void;
}

/** Swiggy's answer for one choice of sizes; null means it refused them. */
type Quote = { copy: number; price: number; soldOut: boolean } | null;

const rule = ({ min, max, choices }: ChoiceGroup) => {
  if (min > 0) return min === max ? `Choose ${min}` : `Choose ${min}${max ? ` to ${max}` : ' or more'}`;
  return max && max < choices.length ? `Optional, up to ${max}` : 'Optional';
};

export default function DishOptionsSheet({ dish, restaurantId, location, onAdd, onClose, onDisconnected }: Props) {
  const insets = useSafeAreaInsets();
  const [options, setOptions] = useState<DishOptions | null>(null);
  const [picked, setPicked] = useState<Picked>({});
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const run = useRef(0); // ignores replies for a dish that was closed
  const touchedCart = useRef(false);

  const groups = useMemo(() => (options ? visibleGroups(options, picked) : []), [options, picked]);
  const sizes = sizeKey(groups, picked);
  const sizesPicked = !!options && !!sizes && groups.every((g) => g.field === 'addons' || picked[g.id]?.length);
  const quote = quotes[sizes];

  const fail = useCallback((e: any) => {
    if (isSwiggyDisconnected(e)) onDisconnected();
    else setError(errorMessage(e));
  }, [onDisconnected]);

  const load = useCallback(async () => {
    const mine = ++run.current;
    setOptions(null);
    setQuotes({});
    setError('');
    setNote('');
    setChecking(false);
    if (!dish) return;
    try {
      if (!location.addressId) throw new Error('no address');
      const found = await getDishOptions(restaurantId, dish, location);
      if (mine !== run.current) return;
      if (!found || (dish.hasVariants && !found.groups.some((g) => g.field !== 'addons'))) {
        setError("Swiggy didn't send the options for this dish, so it can't be added right now.");
        return;
      }
      setPicked(settle(found, {}));
      setOptions(found);
    } catch (e: any) {
      if (mine !== run.current) return;
      if (e?.message === 'no address') setError('Add a delivery address in your Swiggy account to order this dish.');
      else fail(e);
    }
  }, [dish, fail, location, restaurantId]);

  useEffect(() => { load(); }, [load]);

  const check = useCallback((want: Picked, copies: number[]): Promise<DishCheck | null> => {
    const mine = run.current;
    touchedCart.current = true;
    return checkDish(location.addressId!, restaurantId, dish!.id, groups, want, copies, () => mine === run.current);
  }, [dish, groups, location.addressId, restaurantId]);

  // Ask Swiggy for the price whenever the sizes change.
  const ask = useRef<() => Promise<void>>(async () => {});
  ask.current = async () => {
    const mine = run.current;
    const want = withStandIns(groups, picked);
    try {
      const found = await check(want, copyOrder(groups, picked));
      if (mine !== run.current) return;
      setQuotes((prev) => ({
        ...prev,
        [sizes]: found && { copy: found.copy, soldOut: found.soldOut, price: found.price - extrasPrice(groups, want) },
      }));
    } catch (e) {
      if (mine === run.current) fail(e);
    }
  };
  useEffect(() => {
    if (!sizesPicked || quote !== undefined) return;
    const timer = setTimeout(() => ask.current(), 350);
    return () => clearTimeout(timer);
  }, [quote, sizes, sizesPicked]);

  const close = () => {
    run.current += 1;
    // Don't leave a dish we only asked about in the user's Swiggy cart.
    if (touchedCart.current) clearSwiggyCart().catch(() => {});
    touchedCart.current = false;
    onClose();
  };

  const toggle = (g: ChoiceGroup, id: string) => {
    if (!options || checking) return;
    const now = picked[g.id] ?? [];
    let next: string[];
    if (g.max === 1) next = now.includes(id) && g.min === 0 ? [] : [id];
    else if (now.includes(id)) next = now.filter((x) => x !== id);
    else if (g.max && now.length >= g.max) return;
    else next = [...now, id];
    setNote('');
    setPicked(settle(options, { ...picked, [g.id]: next }));
  };

  const missing = unfinished(groups, picked);
  const waiting = sizesPicked && quote === undefined;
  const price = (quote?.price ?? options?.price ?? 0) + extrasPrice(groups, picked);

  const add = async () => {
    if (!dish || checking) return;
    const extras = groups.some((g) => g.field === 'addons' && picked[g.id]?.length);
    if (!extras && (quote || !sizes)) {
      // Nothing beyond the sizes Swiggy already priced.
      run.current += 1;
      onAdd(dish, toCartOptions(groups, picked), price);
      return;
    }
    const mine = run.current;
    setChecking(true);
    setNote('');
    try {
      const found = await check(picked, quote ? [quote.copy] : copyOrder(groups, picked));
      if (mine !== run.current) return;
      if (!found) setNote("Swiggy doesn't allow these options together. Please change one.");
      else if (found.soldOut) setNote('Swiggy says this choice is sold out.');
      else {
        run.current += 1;
        onAdd(dish, found.options, found.price);
      }
    } catch (e) {
      if (mine === run.current) {
        if (isSwiggyDisconnected(e)) onDisconnected();
        else setNote(errorMessage(e));
      }
    } finally {
      if (mine === run.current) setChecking(false);
    }
  };

  let action = `Add for ₹${Math.round(price)}`;
  if (missing) action = `Choose: ${missing.name}`;
  else if (quote === null) action = 'Not available together';
  else if (quote?.soldOut) action = 'This size is sold out';
  const blocked = !!missing || waiting || checking || quote === null || !!quote?.soldOut;

  return (
    <Modal visible={!!dish} transparent statusBarTranslucent navigationBarTranslucent animationType="slide" onRequestClose={close}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={close} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <Text style={styles.title}>{dish?.name}</Text>

        {error ? (
          <>
            <Text style={styles.message}>{error}</Text>
            <TouchableOpacity style={styles.button} onPress={load}><Text style={styles.buttonText}>Try again</Text></TouchableOpacity>
          </>
        ) : !options ? (
          <CustomLoader size={44} style={styles.spinner} />
        ) : (
          <>
            <ScrollView showsVerticalScrollIndicator={false}>
              {groups.map((g) => {
                const now = picked[g.id] ?? [];
                const single = g.max === 1;
                const full = !single && !!g.max && now.length >= g.max;
                return (
                  <View key={`${g.field}-${g.id}`} style={styles.group}>
                    <Text style={styles.groupName}>{g.name}</Text>
                    <Text style={styles.rule}>{rule(g)}</Text>
                    {g.choices.map((c) => {
                      const on = now.includes(c.id);
                      const off = !c.available || (full && !on);
                      return (
                        <TouchableOpacity
                          key={c.id}
                          style={[styles.choice, off && styles.off]}
                          disabled={off}
                          onPress={() => toggle(g, c.id)}
                          accessibilityRole={single ? 'radio' : 'checkbox'}
                          accessibilityState={{ checked: on, disabled: off }}
                        >
                          <View style={[styles.mark, single ? styles.round : styles.square, on && styles.markOn]}>
                            {on && <Feather name="check" size={14} color="#FFF" />}
                          </View>
                          <Text style={styles.choiceName}>{c.name}</Text>
                          <Text style={styles.choicePrice}>
                            {!c.available ? 'Sold out' : c.price && g.field === 'addons' ? `+ ₹${Math.round(c.price)}` : ''}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                );
              })}
            </ScrollView>
            {!!note && <Text style={styles.message}>{note}</Text>}
            <TouchableOpacity
              style={[styles.button, blocked && !waiting && !checking && styles.off]}
              disabled={blocked}
              onPress={add}
              accessibilityLabel={waiting ? 'Getting the price' : action}
            >
              {!missing && (waiting || checking) ? <CustomLoader size={26} color="#FFFFFF" /> : <Text style={styles.buttonText} numberOfLines={1}>{action}</Text>}
            </TouchableOpacity>
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(26,26,36,0.45)' },
  sheet: { marginTop: 'auto', backgroundColor: '#FFF', paddingHorizontal: 20, paddingTop: 22, maxHeight: '78%', borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  title: { fontSize: 21, fontWeight: '700', color: '#1A1A24', lineHeight: 27 },
  message: { fontSize: 15, color: '#3D3948', lineHeight: 22, marginTop: 12, marginBottom: 8 },
  spinner: { marginVertical: 48 },
  group: { marginTop: 22 },
  groupName: { fontSize: 17, fontWeight: '700', color: '#1A1A24' },
  rule: { fontSize: 13, color: '#706B82', marginTop: 2, marginBottom: 4 },
  choice: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  off: { opacity: 0.4 },
  mark: { width: 22, height: 22, borderWidth: 1.5, borderColor: '#A39EB3', alignItems: 'center', justifyContent: 'center' },
  round: { borderRadius: 11 },
  square: { borderRadius: 7 },
  markOn: { backgroundColor: '#302D3A', borderColor: '#302D3A' },
  choiceName: { flex: 1, fontSize: 15, color: '#1A1A24', lineHeight: 20 },
  choicePrice: { fontSize: 15, fontWeight: '500', color: '#1A1A24' },
  button: { height: 54, borderRadius: 27, backgroundColor: '#302D3A', alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  buttonText: { fontSize: 16, fontWeight: '700', color: '#FFF' },
});
