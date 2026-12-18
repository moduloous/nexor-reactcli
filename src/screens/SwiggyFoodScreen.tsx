/** Food delivery home: address, search, cuisines and nearby restaurants. */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList, Image, RefreshControl, ScrollView, StyleSheet, TouchableOpacity, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { Text } from '../components/Text';
import { useOnOpen } from '../navigation/serviceTransition';
import { TextInput } from '../components/TextInput';
import AddressPicker from '../components/AddressPicker';
import ConnectSwiggyNotice from '../components/ConnectSwiggyNotice';
import {
  errorMessage, FoodLocation, forgetRecent, getSwiggyAddresses, isSwiggyDisconnected, searchSwiggyRestaurants,
} from '../api/swiggy.api';
import type { Address, Restaurant } from '../api/swiggy.mappers';
import { useAppStore } from '../store/useAppStore';
import FocusedStatusBar from '../components/FocusedStatusBar';
import { CustomLoader } from '../components/CustomLoader';

const CUISINES = ['Biryani', 'Pizza', 'South Indian', 'Burger', 'Chinese', 'Rolls', 'Thali', 'Desserts'];

type Phase = 'loading' | 'ready' | 'error' | 'disconnected';

export default function SwiggyFoodScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const userLocation = useAppStore((s) => s.userLocation);

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [address, setAddress] = useState<Address | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const requestId = useRef(0); // ignores replies to superseded searches
  const reachedEnd = useRef(false);
  const locationRef = useRef<FoodLocation | null>(null);

  const fail = useCallback((e: any) => {
    if (isSwiggyDisconnected(e)) return setPhase('disconnected');
    setError(errorMessage(e));
    setPhase('error');
  }, []);

  const search = useCallback(async (text: string) => {
    const loc = locationRef.current;
    if (!loc) return;
    const id = ++requestId.current;
    reachedEnd.current = false;
    try {
      const list = await searchSwiggyRestaurants(loc, text);
      if (id !== requestId.current) return;
      setRestaurants(list);
      setPhase('ready');
    } catch (e) {
      if (id === requestId.current) fail(e);
    }
  }, [fail]);

  const load = useCallback(async () => {
    try {
      const list = await getSwiggyAddresses();
      setAddresses(list);
      const current = list.find((a) => a.id === locationRef.current?.addressId) ?? list[0] ?? null;
      setAddress(current);
      if (current) locationRef.current = { addressId: current.id };
      else if (userLocation) locationRef.current = userLocation;
      else {
        setError('Add a delivery address in your Swiggy account to see restaurants near you.');
        setPhase('error');
        return;
      }
      await search(query.trim());
    } catch (e) {
      fail(e);
    }
  }, [fail, query, search, userLocation]);

  useOnOpen(load);

  // Debounced typing
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return; }
    const timer = setTimeout(() => {
      if (!locationRef.current) return;
      setPhase('loading');
      search(query.trim());
    }, 450);
    return () => clearTimeout(timer);
  }, [query, search]);

  const loadMore = async () => {
    const loc = locationRef.current;
    if (!loc || loadingMore || reachedEnd.current || phase !== 'ready' || !restaurants.length) return;
    const id = requestId.current;
    setLoadingMore(true);
    try {
      const next = await searchSwiggyRestaurants(loc, query.trim(), restaurants.length);
      if (id !== requestId.current) return;
      const known = new Set(restaurants.map((r) => r.id));
      const fresh = next.filter((r) => !known.has(r.id));
      if (fresh.length) setRestaurants([...restaurants, ...fresh]);
      else reachedEnd.current = true;
    } catch {
      reachedEnd.current = true;
    } finally {
      setLoadingMore(false);
    }
  };

  const chooseAddress = (a: Address) => {
    setPickerOpen(false);
    setAddress(a);
    locationRef.current = { addressId: a.id };
    setPhase('loading');
    search(query.trim());
  };

  const retry = () => { forgetRecent(); setPhase('loading'); load(); };
  const refresh = async () => { setRefreshing(true); forgetRecent(); await load(); setRefreshing(false); };

  const renderRestaurant = ({ item }: { item: Restaurant }) => (
    <TouchableOpacity
      style={[styles.card, !item.isOpen && styles.closed]}
      activeOpacity={0.8}
      disabled={!item.isOpen}
      onPress={() => navigation.navigate('SwiggyRestaurant', {
        restaurant: item, address, location: locationRef.current,
      })}
    >
      {item.image ? (
        <Image source={{ uri: item.image }} style={styles.image} resizeMode="cover" />
      ) : (
        <View style={[styles.image, styles.imageEmpty]}><Feather name="image" size={24} color="#B9B4C6" /></View>
      )}
      <View style={styles.cardBody}>
        <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
        {!!item.rating && (
          <View style={styles.inline}>
            <Feather name="star" size={13} color="#1E7F4F" />
            <Text style={styles.rating}>{item.rating}</Text>
          </View>
        )}
        {!!item.cuisines && <Text style={styles.meta} numberOfLines={1}>{item.cuisines}</Text>}
        <Text style={styles.meta}>
          {item.isOpen ? [item.eta, item.distance].filter(Boolean).join(', ') : 'Closed right now'}
        </Text>
        {!!item.offer && item.isOpen && <Text style={styles.offer} numberOfLines={1}>{item.offer}</Text>}
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <FocusedStatusBar barStyle="dark-content" backgroundColor="#FFF" />

      <View style={styles.header}>
        <TouchableOpacity style={styles.back} onPress={() => navigation.goBack()} accessibilityLabel="Back">
          <Feather name="arrow-left" size={22} color="#1A1A24" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.address} disabled={!addresses.length} onPress={() => setPickerOpen(true)}>
          <View style={styles.inline}>
            <Text style={styles.addressLabel} numberOfLines={1}>{address?.label ?? 'Food delivery'}</Text>
            {addresses.length > 0 && <Feather name="chevron-down" size={18} color="#1A1A24" />}
          </View>
          <Text style={styles.addressDetail} numberOfLines={1}>{address?.detail || 'Powered by Swiggy'}</Text>
        </TouchableOpacity>
      </View>

      {phase === 'disconnected' ? (
        <ConnectSwiggyNotice onConnect={() => navigation.replace('SwiggyConnect', { mode: 'food' })} />
      ) : (
        <>
          <View style={styles.search}>
            <Feather name="search" size={18} color="#706B82" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search restaurants or cuisines"
              placeholderTextColor="#857F95"
              value={query}
              onChangeText={setQuery}
              returnKeyType="search"
            />
            {!!query && (
              <TouchableOpacity onPress={() => setQuery('')} hitSlop={10} accessibilityLabel="Clear search">
                <Feather name="x" size={18} color="#706B82" />
              </TouchableOpacity>
            )}
          </View>

          <View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {CUISINES.map((c) => {
                const active = query === c;
                return (
                  <TouchableOpacity key={c} style={[styles.chip, active && styles.chipActive]} onPress={() => setQuery(active ? '' : c)}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{c}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {phase === 'loading' ? (
            <View style={styles.center}><CustomLoader size={44} /></View>
          ) : phase === 'error' ? (
            <View style={styles.center}>
              <Text style={styles.message}>{error}</Text>
              <TouchableOpacity style={styles.retry} onPress={retry}><Text style={styles.retryText}>Try again</Text></TouchableOpacity>
            </View>
          ) : (
            <FlatList
              data={restaurants}
              keyExtractor={(r) => r.id}
              renderItem={renderRestaurant}
              contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              onEndReached={loadMore}
              onEndReachedThreshold={0.5}
              ListHeaderComponent={restaurants.length ? (
                <Text style={styles.heading}>{query ? `Results for “${query.trim()}”` : 'Restaurants near you'}</Text>
              ) : null}
              ListEmptyComponent={
                <Text style={styles.empty}>
                  {query ? 'No restaurants match that search.' : 'No restaurants deliver here right now.'}
                </Text>
              }
              ListFooterComponent={loadingMore ? <CustomLoader size={26} style={styles.more} /> : null}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
            />
          )}
        </>
      )}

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
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10 },
  back: { width: 44, height: 44, justifyContent: 'center' },
  address: { flex: 1 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  addressLabel: { fontSize: 18, fontWeight: '700', color: '#1A1A24', flexShrink: 1 },
  addressDetail: { fontSize: 13, color: '#706B82', marginTop: 1 },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, marginHorizontal: 16, marginTop: 4,
    paddingHorizontal: 18, borderRadius: 25, backgroundColor: '#F3F1F8',
  },
  searchInput: { flex: 1, fontSize: 15, color: '#1A1A24', paddingVertical: 0 },
  chips: { paddingHorizontal: 16, paddingVertical: 14, gap: 8 },
  chip: { paddingHorizontal: 16, height: 38, justifyContent: 'center', borderRadius: 19, backgroundColor: '#F3F1F8' },
  chipActive: { backgroundColor: '#302D3A' },
  chipText: { fontSize: 14, fontWeight: '500', color: '#3D3948' },
  chipTextActive: { color: '#FFF' },
  list: { paddingHorizontal: 16 },
  heading: { fontSize: 20, fontWeight: '700', color: '#1A1A24', marginBottom: 6, marginTop: 4 },
  card: { flexDirection: 'row', paddingVertical: 12, gap: 14 },
  closed: { opacity: 0.5 },
  image: { width: 112, height: 112, borderRadius: 16, backgroundColor: '#F3F1F8' },
  imageEmpty: { alignItems: 'center', justifyContent: 'center' },
  cardBody: { flex: 1, justifyContent: 'center', gap: 3 },
  name: { fontSize: 17, fontWeight: '700', color: '#1A1A24' },
  rating: { fontSize: 14, fontWeight: '600', color: '#1E7F4F' },
  meta: { fontSize: 13, color: '#706B82' },
  offer: { fontSize: 13, fontWeight: '600', color: '#B4420B' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  message: { fontSize: 15, color: '#3D3948', textAlign: 'center', lineHeight: 22, marginBottom: 20 },
  retry: { backgroundColor: '#302D3A', borderRadius: 24, paddingHorizontal: 28, paddingVertical: 13 },
  retryText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  empty: { fontSize: 15, color: '#706B82', textAlign: 'center', marginTop: 60 },
  more: { marginVertical: 16 },
});
