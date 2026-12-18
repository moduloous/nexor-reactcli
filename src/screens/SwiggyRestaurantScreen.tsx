/** Restaurant menu. Quantities are kept here and handed to FoodCheckout. */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, SectionList, StatusBar, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { Text } from '../components/Text';
import ConnectSwiggyNotice from '../components/ConnectSwiggyNotice';
import { errorMessage, getRestaurantMenu, isSwiggyDisconnected } from '../api/swiggy.api';
import DishOptionsSheet from '../components/food/DishOptionsSheet';
import type { CartOptions, Dish, FoodLine, MenuSection } from '../api/swiggy.mappers';
import { CustomLoader } from '../components/CustomLoader';

const sectionKey = (s: MenuSection) => `${s.title}:${s.data[0].id}`;

export default function SwiggyRestaurantScreen({ route, navigation }: any) {
  const { restaurant, address, location } = route.params;
  const insets = useSafeAreaInsets();

  const [sections, setSections] = useState<MenuSection[]>([]);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error' | 'disconnected'>('loading');
  const [error, setError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const [lines, setLines] = useState<FoodLine[]>([]);
  const [choosing, setChoosing] = useState<Dish | null>(null);
  const page = useRef(1);
  const reachedEnd = useRef(false);

  const load = useCallback(async () => {
    setPhase('loading');
    page.current = 1;
    reachedEnd.current = false;
    try {
      setSections(await getRestaurantMenu(restaurant.id, location));
      setPhase('ready');
    } catch (e) {
      if (isSwiggyDisconnected(e)) return setPhase('disconnected');
      setError(errorMessage(e));
      setPhase('error');
    }
  }, [location, restaurant.id]);

  useEffect(() => { load(); }, [load]);

  // Swiggy sends the menu a few categories at a time.
  const loadMore = async () => {
    if (loadingMore || reachedEnd.current || phase !== 'ready' || !sections.length) return;
    setLoadingMore(true);
    try {
      const next = await getRestaurantMenu(restaurant.id, location, page.current + 1);
      const known = new Set(sections.map(sectionKey));
      const fresh = next.filter((s) => !known.has(sectionKey(s)));
      if (fresh.length) {
        page.current += 1;
        setSections((prev) => [...prev, ...fresh]);
      } else reachedEnd.current = true;
    } catch {
      reachedEnd.current = true;
    } finally {
      setLoadingMore(false);
    }
  };

  const put = (dish: Dish, price: number, options?: CartOptions) => {
    const key = [dish.id, ...(options?.ids ?? [])].join('|');
    setLines((prev) => (prev.some((l) => l.key === key)
      ? prev.map((l) => (l.key === key ? { ...l, quantity: l.quantity + 1 } : l))
      : [...prev, { key, dish, price, options: options?.ids.length ? options : undefined, quantity: 1 }]));
  };

  const add = (dish: Dish) => {
    if (dish.hasVariants || dish.hasAddons) setChoosing(dish);
    else put(dish, dish.price);
  };

  /** With several versions of a dish in the cart, the newest goes first. */
  const remove = (dish: Dish) => setLines((prev) => {
    const last = prev.filter((l) => l.dish.id === dish.id).pop();
    return prev.map((l) => (l === last ? { ...l, quantity: l.quantity - 1 } : l)).filter((l) => l.quantity > 0);
  });

  const closeOptions = useCallback(() => setChoosing(null), []);
  const disconnected = useCallback(() => { setChoosing(null); setPhase('disconnected'); }, []);

  const count = lines.reduce((n, l) => n + l.quantity, 0);
  const subtotal = lines.reduce((n, l) => n + l.quantity * l.price, 0);

  const renderDish = ({ item }: { item: Dish }) => {
    const quantity = lines.reduce((n, l) => (l.dish.id === item.id ? n + l.quantity : n), 0);
    const customisable = item.hasVariants || item.hasAddons;
    return (
      <View style={[styles.dish, !item.inStock && styles.soldOut]}>
        <View style={styles.dishText}>
          {item.isVeg !== null && (
            <View
              style={[styles.veg, item.isVeg ? styles.vegGreen : styles.vegRed]}
              accessibilityLabel={item.isVeg ? 'Vegetarian' : 'Non-vegetarian'}
            >
              <View style={[styles.vegDot, item.isVeg ? styles.dotGreen : styles.dotRed]} />
            </View>
          )}
          <Text style={styles.dishName}>{item.name}</Text>
          {item.price > 0 && <Text style={styles.price}>₹{Math.round(item.price)}</Text>}
          {!!item.description && <Text style={styles.description} numberOfLines={2}>{item.description}</Text>}
        </View>
        <View style={styles.dishSide}>
          {!!item.image && <Image source={{ uri: item.image }} style={styles.dishImage} resizeMode="cover" />}
          {!item.inStock ? (
            <Text style={styles.soldOutText}>Sold out</Text>
          ) : quantity === 0 ? (
            <TouchableOpacity style={styles.add} onPress={() => add(item)} accessibilityLabel={`Add ${item.name}`}>
              <Text style={styles.addText}>Add</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.stepper}>
              <TouchableOpacity style={styles.step} onPress={() => remove(item)} accessibilityLabel={`Remove one ${item.name}`}>
                <Feather name="minus" size={16} color="#FFF" />
              </TouchableOpacity>
              <Text style={styles.quantity}>{quantity}</Text>
              <TouchableOpacity style={styles.step} onPress={() => add(item)} accessibilityLabel={`Add one more ${item.name}`}>
                <Feather name="plus" size={16} color="#FFF" />
              </TouchableOpacity>
            </View>
          )}
          {customisable && item.inStock && <Text style={styles.custom}>Customisable</Text>}
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFF" />
      <TouchableOpacity style={styles.back} onPress={() => navigation.goBack()} accessibilityLabel="Back">
        <Feather name="arrow-left" size={22} color="#1A1A24" />
      </TouchableOpacity>

      {phase === 'disconnected' ? (
        <ConnectSwiggyNotice onConnect={() => navigation.replace('SwiggyConnect', { mode: 'food' })} />
      ) : phase === 'loading' ? (
        <View style={styles.center}><CustomLoader size={44} /></View>
      ) : phase === 'error' ? (
        <View style={styles.center}>
          <Text style={styles.message}>{error}</Text>
          <TouchableOpacity style={styles.retry} onPress={load}><Text style={styles.retryText}>Try again</Text></TouchableOpacity>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(d, i) => `${d.id}-${i}`}
          renderItem={renderDish}
          renderSectionHeader={({ section }) => <Text style={styles.section}>{section.title}</Text>}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + (count ? 110 : 32) }}
          showsVerticalScrollIndicator={false}
          onEndReached={loadMore}
          onEndReachedThreshold={0.6}
          ListHeaderComponent={
            <View style={styles.intro}>
              <Text style={styles.title}>{restaurant.name}</Text>
              {!!restaurant.cuisines && <Text style={styles.introMeta}>{restaurant.cuisines}</Text>}
              <Text style={styles.introMeta}>
                {[restaurant.rating && `${restaurant.rating} rating`, restaurant.eta, restaurant.distance].filter(Boolean).join(', ')}
              </Text>
            </View>
          }
          ListEmptyComponent={<Text style={styles.message}>This restaurant's menu isn't available right now.</Text>}
          ListFooterComponent={loadingMore ? <CustomLoader size={26} style={styles.more} /> : null}
        />
      )}

      {count > 0 && phase === 'ready' && (
        <TouchableOpacity
          style={[styles.cartBar, { bottom: insets.bottom + 16 }]}
          activeOpacity={0.9}
          onPress={() => navigation.navigate('FoodCheckout', { restaurant, address, lines })}
        >
          <Text style={styles.cartText}>{count} {count === 1 ? 'item' : 'items'}, ₹{Math.round(subtotal)}</Text>
          <Text style={styles.cartAction}>View cart</Text>
        </TouchableOpacity>
      )}

      <DishOptionsSheet
        dish={choosing}
        restaurantId={restaurant.id}
        location={location}
        onAdd={(dish, options, price) => { put(dish, price, options); setChoosing(null); }}
        onClose={closeOptions}
        onDisconnected={disconnected}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFF' },
  back: { width: 44, height: 44, justifyContent: 'center', marginLeft: 16 },
  intro: { paddingTop: 4, paddingBottom: 12, gap: 3 },
  title: { fontSize: 26, fontWeight: '700', color: '#1A1A24' },
  introMeta: { fontSize: 14, color: '#706B82' },
  section: { fontSize: 19, fontWeight: '700', color: '#1A1A24', marginTop: 20, marginBottom: 2 },
  dish: { flexDirection: 'row', gap: 16, paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: '#F0EEF6' },
  soldOut: { opacity: 0.5 },
  dishText: { flex: 1, gap: 4 },
  veg: { width: 16, height: 16, borderWidth: 1.5, borderRadius: 3, alignItems: 'center', justifyContent: 'center' },
  vegGreen: { borderColor: '#1E7F4F' },
  vegRed: { borderColor: '#B3261E' },
  vegDot: { width: 7, height: 7, borderRadius: 4 },
  dotGreen: { backgroundColor: '#1E7F4F' },
  dotRed: { backgroundColor: '#B3261E' },
  dishName: { fontSize: 16, fontWeight: '600', color: '#1A1A24' },
  price: { fontSize: 15, fontWeight: '500', color: '#1A1A24' },
  description: { fontSize: 13, color: '#706B82', lineHeight: 18 },
  dishSide: { width: 112, alignItems: 'center', justifyContent: 'center', gap: 8 },
  dishImage: { width: 112, height: 96, borderRadius: 14, backgroundColor: '#F3F1F8' },
  custom: { fontSize: 12, color: '#706B82' },
  soldOutText: { fontSize: 13, color: '#706B82' },
  add: { width: 100, height: 38, borderRadius: 19, backgroundColor: '#F3F1F8', alignItems: 'center', justifyContent: 'center' },
  addText: { fontSize: 15, fontWeight: '700', color: '#1A1A24' },
  stepper: {
    width: 100, height: 38, borderRadius: 19, backgroundColor: '#302D3A',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  step: { width: 36, height: 38, alignItems: 'center', justifyContent: 'center' },
  quantity: { fontSize: 15, fontWeight: '700', color: '#FFF' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  message: { fontSize: 15, color: '#3D3948', textAlign: 'center', lineHeight: 22, marginVertical: 20 },
  retry: { backgroundColor: '#302D3A', borderRadius: 24, paddingHorizontal: 28, paddingVertical: 13 },
  retryText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  more: { marginVertical: 16 },
  cartBar: {
    position: 'absolute', left: 16, right: 16, height: 60, borderRadius: 30, paddingHorizontal: 24,
    backgroundColor: '#302D3A', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  cartText: { fontSize: 15, fontWeight: '600', color: '#FFF' },
  cartAction: { fontSize: 15, fontWeight: '700', color: '#FFF' },
});
