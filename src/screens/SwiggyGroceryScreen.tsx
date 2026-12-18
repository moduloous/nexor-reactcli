/** Grocery home: address, search, categories, live deals and product shelves. */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler, FlatList, Image, RefreshControl, ScrollView, StyleSheet, TouchableOpacity, useWindowDimensions, View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { Text } from '../components/Text';
import { useOnOpen } from '../navigation/serviceTransition';
import { TextInput } from '../components/TextInput';
import AddressPicker from '../components/AddressPicker';
import ConnectSwiggyNotice from '../components/ConnectSwiggyNotice';
import ProductCard from '../components/grocery/ProductCard';
import SizeSheet from '../components/grocery/SizeSheet';
import { G, rupees } from '../components/grocery/theme';
import { errorMessage, forgetRecent, getSwiggyAddresses, isSwiggyDisconnected, searchInstamartProducts } from '../api/swiggy.api';
import { Address, percentOff, Product } from '../api/swiggy.mappers';
import { useAppStore } from '../store/useAppStore';
import { cartTotals, useGroceryCart } from '../store/useGroceryCart';
import FocusedStatusBar from '../components/FocusedStatusBar';
import { CustomLoader } from '../components/CustomLoader';

const CATEGORIES = [
  { title: 'Vegetables', query: 'vegetables' },
  { title: 'Fruits', query: 'fruits' },
  { title: 'Dairy', query: 'milk' },
  { title: 'Bakery', query: 'bread' },
  { title: 'Snacks', query: 'snacks' },
  { title: 'Drinks', query: 'juice' },
];

type Phase = 'loading' | 'ready' | 'error' | 'disconnected';

const bestOff = (p: Product) => Math.max(...p.packs.filter((k) => k.inStock).map(percentOff), 0);

export default function SwiggyGroceryScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gridWidth = (width - 32 - 14) / 2;

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [address, setAddress] = useState<Address | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  /** Keyed by category query; missing while that shelf is still loading */
  const [shelves, setShelves] = useState<Record<string, Product[]>>({});
  const [text, setText] = useState('');
  const [results, setResults] = useState<{ title: string; products: Product[] | null; error?: string } | null>(null);
  const [sizing, setSizing] = useState<Product | null>(null);

  const lines = useGroceryCart((s) => s.lines);
  const clearCart = useGroceryCart((s) => s.clear);
  const showAlert = useAppStore((s) => s.showAlert);
  const { count, total, saved } = cartTotals(lines);

  const shelfRun = useRef(0); // ignore replies for a previous address
  const searchRun = useRef(0);

  const fail = useCallback((e: any) => {
    if (isSwiggyDisconnected(e)) return setPhase('disconnected');
    setError(errorMessage(e));
    setPhase('error');
  }, []);

  const loadShelves = useCallback(async (addressId: string) => {
    const run = ++shelfRun.current;
    const queue = [...CATEGORIES];
    let loaded = 0;
    let lastError: any;
    const worker = async () => {
      for (let c = queue.shift(); c; c = queue.shift()) {
        const { query } = c;
        let products: Product[] = [];
        try {
          products = await searchInstamartProducts(addressId, query);
          loaded += 1;
        } catch (e) {
          lastError = e;
          if (isSwiggyDisconnected(e)) queue.length = 0;
        }
        if (run !== shelfRun.current) return;
        setShelves((prev) => ({ ...prev, [query]: products }));
      }
    };
    // Two at a time: quick to fill without flooding Swiggy.
    await Promise.all([worker(), worker()]);
    if (run === shelfRun.current && !loaded && lastError) fail(lastError);
  }, [fail]);

  const load = useCallback(async () => {
    try {
      const list = await getSwiggyAddresses();
      setAddresses(list);
      if (!list.length) {
        setError('Add a delivery address in your Swiggy account to shop for groceries.');
        setPhase('error');
        return;
      }
      const current = list.find((a) => a.id === address?.id) ?? list[0];
      setAddress(current);
      setPhase('ready');
      await loadShelves(current.id);
    } catch (e) {
      fail(e);
    }
  }, [address?.id, fail, loadShelves]);

  useOnOpen(load);

  const search = useCallback(async (title: string, query: string) => {
    if (!address) return;
    const run = ++searchRun.current;
    setResults({ title, products: null });
    try {
      const products = await searchInstamartProducts(address.id, query);
      if (run === searchRun.current) setResults({ title, products });
    } catch (e) {
      if (run !== searchRun.current) return;
      if (isSwiggyDisconnected(e)) setPhase('disconnected');
      else setResults({ title, products: [], error: errorMessage(e) });
    }
  }, [address]);

  const closeResults = useCallback(() => {
    searchRun.current += 1;
    setResults(null);
    setText('');
  }, []);

  // Android back leaves the results first, then the screen.
  const showingResults = !!results;
  useFocusEffect(useCallback(() => {
    if (!showingResults) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { closeResults(); return true; });
    return () => sub.remove();
  }, [showingResults, closeResults]));

  // Search as you type, once typing pauses.
  useEffect(() => {
    const q = text.trim();
    if (q.length < 2) return;
    const timer = setTimeout(() => search(`Results for “${q}”`, q), 450);
    return () => clearTimeout(timer);
  }, [text, search]);

  const openCategory = (c: { title: string; query: string }) => {
    const ready = shelves[c.query];
    setText('');
    if (ready?.length) {
      searchRun.current += 1;
      setResults({ title: c.title, products: ready });
    } else search(c.title, c.query);
  };

  const chooseAddress = (a: Address) => {
    setPickerOpen(false);
    if (a.id === address?.id) return;
    // Stock and prices belong to the store serving the old address.
    if (count) {
      clearCart();
      showAlert('Cart emptied', 'Items and prices depend on the delivery address, so please add them again.');
    }
    closeResults();
    setShelves({});
    setAddress(a);
    setPhase('ready');
    loadShelves(a.id);
  };

  const deals = useMemo(() => {
    const seen = new Set<string>();
    return Object.values(shelves)
      .flat()
      .filter((p) => bestOff(p) >= 10 && !seen.has(p.id) && !!seen.add(p.id))
      .sort((a, b) => bestOff(b) - bestOff(a));
  }, [shelves]);
  const shelvesDone = CATEGORIES.every((c) => shelves[c.query]);

  const back = () => (results ? closeResults() : navigation.goBack());
  const retry = () => { forgetRecent(); setPhase('loading'); load(); };
  const refresh = async () => { setRefreshing(true); forgetRecent(); await load(); setRefreshing(false); };
  const bottomSpace = insets.bottom + (count ? 112 : 32);

  const renderHome = () => (
    <ScrollView
      contentContainerStyle={{ paddingBottom: bottomSpace }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[G.green]} />}
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories}>
        {CATEGORIES.map((c) => {
          const photo = shelves[c.query]?.find((p) => p.packs[0].image)?.packs[0].image;
          return (
            <TouchableOpacity key={c.query} style={styles.category} onPress={() => openCategory(c)} accessibilityRole="button">
              <View style={styles.categoryPhoto}>
                {photo && <Image source={{ uri: photo }} style={styles.categoryImage} resizeMode="cover" />}
              </View>
              <Text style={styles.categoryName}>{c.title}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {shelvesDone && deals.length > 0 && (
        <TouchableOpacity
          activeOpacity={0.9}
          accessibilityRole="button"
          onPress={() => { searchRun.current += 1; setResults({ title: 'Biggest savings', products: deals }); }}
        >
          <LinearGradient colors={[G.green, G.greenDeep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
            <View style={styles.heroText}>
              <Text style={styles.heroTitle}>Up to {bestOff(deals[0])}% off</Text>
              <Text style={styles.heroBody}>{deals.length} {deals.length === 1 ? 'item' : 'items'} below MRP right now</Text>
              <View style={styles.heroButton}><Text style={styles.heroButtonText}>See deals</Text></View>
            </View>
            <View style={styles.heroPhotos}>
              {deals.filter((d) => d.packs[0].image).slice(0, 2).reverse().map((d, i, shown) => (
                <View key={d.id} style={[styles.heroPhoto, i < shown.length - 1 && styles.heroPhotoBack]}>
                  <Image source={{ uri: d.packs[0].image! }} style={styles.heroImage} resizeMode="cover" />
                </View>
              ))}
            </View>
          </LinearGradient>
        </TouchableOpacity>
      )}

      {CATEGORIES.map((c) => {
        const products = shelves[c.query];
        if (products && !products.length) return null;
        return (
          <View key={c.query} style={styles.shelf}>
            <View style={styles.shelfHead}>
              <Text style={styles.heading}>{c.title}</Text>
              {products && (
                <TouchableOpacity onPress={() => openCategory(c)} hitSlop={12} accessibilityLabel={`See all ${c.title}`}>
                  <Text style={styles.seeAll}>See all</Text>
                </TouchableOpacity>
              )}
            </View>
            {products ? (
              <FlatList
                horizontal
                data={products.slice(0, 10)}
                keyExtractor={(p) => p.id}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.shelfRow}
                renderItem={({ item }) => <ProductCard product={item} width={154} onChooseSize={setSizing} />}
              />
            ) : (
              <View style={styles.shelfRow}>
                {[0, 1, 2].map((i) => <View key={i} style={styles.placeholder} />)}
              </View>
            )}
          </View>
        );
      })}
      {shelvesDone && CATEGORIES.every((c) => !shelves[c.query].length) && phase === 'ready' && (
        <Text style={styles.empty}>No groceries are available at this address right now.</Text>
      )}
    </ScrollView>
  );

  const renderResults = () => results && (
    <FlatList
      data={results.products ?? []}
      key="grid"
      numColumns={2}
      keyExtractor={(p) => p.id}
      columnWrapperStyle={styles.gridRow}
      contentContainerStyle={[styles.grid, { paddingBottom: bottomSpace }]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      renderItem={({ item }) => <ProductCard product={item} width={gridWidth} onChooseSize={setSizing} />}
      ListHeaderComponent={<Text style={[styles.heading, styles.gridHeading]}>{results.title}</Text>}
      ListEmptyComponent={
        results.products === null
          ? <CustomLoader size={44} style={styles.spinner} />
          : <Text style={styles.empty}>{results.error ?? 'Nothing matches that. Try a simpler word, like “rice”.'}</Text>
      }
    />
  );

  return (
    <View style={styles.container}>
      <FocusedStatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

      <LinearGradient colors={['#CDEBD3', '#FFFFFF']} style={[styles.top, { paddingTop: insets.top + 6 }]}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.back} onPress={back} accessibilityLabel="Back">
            <Feather name="arrow-left" size={22} color={G.ink} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.address} disabled={!addresses.length} onPress={() => setPickerOpen(true)}>
            <View style={styles.addressRow}>
              <Text style={styles.addressLabel} numberOfLines={1}>{address ? `Deliver to ${address.label}` : 'Groceries'}</Text>
              {addresses.length > 0 && <Feather name="chevron-down" size={18} color={G.ink} />}
            </View>
            <Text style={styles.addressDetail} numberOfLines={1}>{address?.detail || 'Powered by Swiggy Instamart'}</Text>
          </TouchableOpacity>
        </View>

        {phase !== 'disconnected' && (
          <View style={styles.search}>
            <Feather name="search" size={19} color={G.green} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search milk, atta, tomatoes"
              placeholderTextColor={G.muted}
              value={text}
              onChangeText={(t: string) => { setText(t); if (!t) closeResults(); }}
              returnKeyType="search"
            />
            {!!text && (
              <TouchableOpacity onPress={closeResults} hitSlop={10} accessibilityLabel="Clear search">
                <Feather name="x" size={19} color={G.muted} />
              </TouchableOpacity>
            )}
          </View>
        )}
      </LinearGradient>

      {phase === 'disconnected' ? (
        <ConnectSwiggyNotice onConnect={() => navigation.replace('SwiggyConnect', { mode: 'grocery' })} />
      ) : phase === 'loading' ? (
        <View style={styles.center}><CustomLoader size={44} /></View>
      ) : phase === 'error' ? (
        <View style={styles.center}>
          <Text style={styles.message}>{error}</Text>
          <TouchableOpacity style={styles.retry} onPress={retry}><Text style={styles.retryText}>Try again</Text></TouchableOpacity>
        </View>
      ) : results ? renderResults() : renderHome()}

      {count > 0 && phase === 'ready' && (
        <TouchableOpacity
          style={[styles.cart, { bottom: insets.bottom + 12 }]}
          activeOpacity={0.92}
          accessibilityRole="button"
          onPress={() => navigation.navigate('GroceryCart', { address })}
        >
          <View style={styles.thumbs}>
            {lines.slice(-3).map(({ pack }, i) => (
              <View key={pack.spinId} style={[styles.thumb, i > 0 && styles.thumbOverlap]}>
                {pack.image && <Image source={{ uri: pack.image }} style={styles.thumbImage} resizeMode="contain" />}
              </View>
            ))}
          </View>
          <View style={styles.cartText}>
            <Text style={styles.cartTotal}>{count} {count === 1 ? 'item' : 'items'}, {rupees(total)}</Text>
            {saved > 0 && <Text style={styles.cartSaved}>You save {rupees(saved)}</Text>}
          </View>
          <View style={styles.cartButton}><Text style={styles.cartButtonText}>View cart</Text></View>
        </TouchableOpacity>
      )}

      <SizeSheet product={sizing} onClose={() => setSizing(null)} />
      <AddressPicker
        visible={pickerOpen}
        addresses={addresses}
        selectedId={address?.id}
        onSelect={chooseAddress}
        onClose={() => setPickerOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFF' },
  top: { paddingHorizontal: 16, paddingBottom: 12 },
  header: { flexDirection: 'row', alignItems: 'center' },
  back: { width: 40, height: 48, justifyContent: 'center' },
  address: { flex: 1 },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  addressLabel: { fontSize: 20, fontWeight: '700', color: G.ink, flexShrink: 1 },
  addressDetail: { fontSize: 13, color: G.muted, marginTop: 1 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, marginTop: 12, paddingHorizontal: 16, borderRadius: 18, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#D5E6D9' },
  searchInput: { flex: 1, fontSize: 15, color: G.ink, paddingVertical: 0 },

  categories: { paddingHorizontal: 16, paddingTop: 8, gap: 12 },
  category: { width: 78, alignItems: 'center', gap: 7 },
  categoryPhoto: { width: 78, height: 78, borderRadius: 24, backgroundColor: G.greenSoft, overflow: 'hidden' },
  categoryImage: { width: '100%', height: '100%' },
  categoryName: { fontSize: 13, fontWeight: '600', color: G.ink },

  hero: { marginHorizontal: 16, marginTop: 24, borderRadius: 26, padding: 20, minHeight: 156, flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  heroText: { flex: 1, gap: 4 },
  heroTitle: { fontSize: 26, fontWeight: '700', color: '#FFF', lineHeight: 31 },
  heroBody: { fontSize: 14, color: '#D7EEDF' },
  heroButton: { alignSelf: 'flex-start', marginTop: 10, backgroundColor: G.deal, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 9 },
  heroButtonText: { fontSize: 14, fontWeight: '700', color: G.ink },
  heroPhotos: { width: 128, height: 112 },
  heroPhoto: { position: 'absolute', right: 0, bottom: 0, width: 84, height: 84, borderRadius: 22, backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '6deg' }] },
  heroPhotoBack: { right: 50, bottom: 28, transform: [{ rotate: '-8deg' }] },
  heroImage: { width: 76, height: 76, borderRadius: 18 },

  shelf: { marginTop: 28 },
  shelfHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, marginBottom: 12 },
  heading: { fontSize: 20, fontWeight: '700', color: G.ink },
  seeAll: { fontSize: 14, fontWeight: '600', color: G.green },
  shelfRow: { flexDirection: 'row', paddingHorizontal: 16, gap: 14 },
  placeholder: { width: 154, height: 142, borderRadius: 20, backgroundColor: G.tile },

  grid: { paddingHorizontal: 16, paddingTop: 8 },
  gridHeading: { marginBottom: 14 },
  gridRow: { gap: 14, marginBottom: 24 },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  spinner: { marginTop: 80 },
  message: { fontSize: 15, color: G.ink, textAlign: 'center', lineHeight: 22, marginBottom: 20 },
  empty: { fontSize: 15, color: G.muted, textAlign: 'center', lineHeight: 22, marginTop: 60, paddingHorizontal: 24 },
  retry: { backgroundColor: G.green, borderRadius: 18, paddingHorizontal: 28, paddingVertical: 14 },
  retryText: { color: '#FFF', fontSize: 15, fontWeight: '700' },

  cart: { position: 'absolute', left: 12, right: 12, height: 68, borderRadius: 24, paddingLeft: 14, paddingRight: 10, backgroundColor: G.green, flexDirection: 'row', alignItems: 'center' },
  thumbs: { flexDirection: 'row' },
  thumb: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#FFF', borderWidth: 2, borderColor: G.green, alignItems: 'center', justifyContent: 'center' },
  thumbOverlap: { marginLeft: -16 },
  thumbImage: { width: 28, height: 28 },
  cartText: { flex: 1, paddingHorizontal: 12 },
  cartTotal: { fontSize: 15, fontWeight: '700', color: '#FFF' },
  cartSaved: { fontSize: 13, color: '#D7EEDF' },
  cartButton: { height: 48, borderRadius: 16, paddingHorizontal: 18, backgroundColor: '#FFF', justifyContent: 'center' },
  cartButtonText: { fontSize: 15, fontWeight: '700', color: G.greenDeep },
});
