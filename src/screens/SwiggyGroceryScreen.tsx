/**
 * SwiggyGroceryScreen
 *
 * Grocery / Instamart experience powered by Swiggy MCP.
 * Searches and displays Instamart products directly.
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  TextInput,
  StatusBar,
  Dimensions,
  Image,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from 'react-native-vector-icons/Feather';
import { getSwiggyAddresses, searchInstamartProducts, getInstamartCart, updateInstamartCart, placeInstamartOrder } from '../api/swiggy.api';

const { width } = Dimensions.get('window');
const ORANGE = '#FF5200';
const GREEN = '#00A676';
const PRIMARY = '#E8F8F3';

// Grocery category quick-filters
const FILTERS = [
  { id: 'milk', label: '🥛 Milk' },
  { id: 'fruits', label: '🍎 Fruits' },
  { id: 'vegetables', label: '🥦 Vegetables' },
  { id: 'dairy', label: '🧀 Dairy' },
  { id: 'snacks', label: '🍿 Snacks' },
  { id: 'beverages', label: '🧃 Beverages' },
];

export default function SwiggyGroceryScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();

  const [addresses, setAddresses] = useState<any[]>([]);
  const [selectedAddress, setSelectedAddress] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [query, setQuery] = useState('milk'); // Default query
  const [activeFilter, setActiveFilter] = useState('milk');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [cart, setCart] = useState<any[]>([]);
  const [placing, setPlacing] = useState(false);

  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    if (selectedAddress) loadProducts(selectedAddress.id || selectedAddress.address_id, query);
  }, [selectedAddress]);

  async function loadData() {
    try {
      setLoading(true);
      setError(null);
      const addrResult = await getSwiggyAddresses();
      const addrList: any[] = addrResult?.content?.[0]?.text
        ? JSON.parse(addrResult.content[0].text)
        : addrResult?.addresses ?? addrResult?.data ?? [];
      setAddresses(addrList);
      if (addrList.length > 0) {
        setSelectedAddress(addrList[0]);
        await loadProducts(addrList[0].id || addrList[0].address_id, query);
      }
    } catch (e: any) {
      setError(e.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }

  async function loadProducts(addressId: string, q: string) {
    if (!q) return;
    try {
      setLoading(true);
      setError(null);
      const result = await searchInstamartProducts(addressId, q);
      const raw = result?.content?.[0]?.text ? JSON.parse(result.content[0].text) : result;
      const list = raw?.products || raw?.data?.products || [];
      setProducts(list);
    } catch (e: any) {
      setError(e.message || 'Failed to load products');
    } finally {
      setLoading(false);
    }
  }

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    if (selectedAddress) {
      await loadProducts(selectedAddress.id || selectedAddress.address_id, query);
    } else {
      await loadData();
    }
    setRefreshing(false);
  }, [selectedAddress, query]);

  function handleSearch(text: string) {
    setQuery(text);
  }

  function submitSearch() {
    if (selectedAddress && query) loadProducts(selectedAddress.id || selectedAddress.address_id, query);
  }

  function handleFilter(filterId: string) {
    setActiveFilter(filterId);
    setQuery(filterId);
    if (selectedAddress) loadProducts(selectedAddress.id || selectedAddress.address_id, filterId);
  }

  // -- CART LOGIC --

  function getQty(spinId: string) {
    return cart.find((i) => i.spinId === spinId)?.quantity || 0;
  }

  function addItem(variant: any) {
    setCart((prev) => {
      const existing = prev.find((i) => i.spinId === variant.spinId);
      if (existing) {
        return prev.map((i) =>
          i.spinId === variant.spinId ? { ...i, quantity: i.quantity + 1 } : i,
        );
      }
      return [...prev, { spinId: variant.spinId, skuId: variant.skuId, name: variant.displayName, price: variant.price?.offerPrice || variant.price?.mrp || 0, quantity: 1 }];
    });
  }

  function removeItem(spinId: string) {
    setCart((prev) => {
      const existing = prev.find((i) => i.spinId === spinId);
      if (!existing) return prev;
      if (existing.quantity === 1) return prev.filter((i) => i.spinId !== spinId);
      return prev.map((i) =>
        i.spinId === spinId ? { ...i, quantity: i.quantity - 1 } : i,
      );
    });
  }

  const cartTotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  async function handlePlaceOrder() {
    if (cart.length === 0 || !selectedAddress) return;

    Alert.alert(
      'Confirm Instamart Order',
      `Place order for ₹${cartTotal.toFixed(0)}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Place Order',
          style: 'default',
          onPress: async () => {
            try {
              setPlacing(true);
              const addrId = selectedAddress.id || selectedAddress.address_id;

              // Sync cart
              await updateInstamartCart(
                addrId,
                cart.map((i) => ({ spinId: i.spinId, skuId: i.skuId, quantity: i.quantity })),
              );

              // Place the order
              const result = await placeInstamartOrder('COD');

              const orderId =
                result?.content?.[0]?.text
                  ? JSON.parse(result.content[0].text)?.orderId
                  : result?.orderId ?? result?.data?.orderId;

              Alert.alert('🎉 Instamart Order Placed!', `Your groceries are on the way.`, [
                {
                  text: 'Track Order',
                  onPress: () => {
                    navigation.navigate('OrderTracking', { orderId, source: 'swiggy' });
                  },
                },
                { text: 'OK', onPress: () => { setCart([]); loadProducts(addrId, query); } },
              ]);
            } catch (e: any) {
              Alert.alert('Order Failed', e.message || 'Could not place order. Please try again.');
            } finally {
              setPlacing(false);
            }
          },
        },
      ],
    );
  }

  function renderProduct({ item }: { item: any }) {
    if (!item.variations || item.variations.length === 0) return null;
    const v = item.variations[0];
    const name = v.displayName || item.displayName || 'Product';
    const price = v.price?.offerPrice || v.price?.mrp || 0;
    const img = v.imageUrl || null;
    const qtyDesc = v.quantityDescription || '';
    const spinId = v.spinId;
    const currentQty = getQty(spinId);

    return (
      <View style={styles.productCard}>
        {img ? (
          <Image source={{ uri: img }} style={styles.productImage} resizeMode="contain" />
        ) : (
          <View style={[styles.productImage, styles.productImagePlaceholder]}>
            <Text style={{ fontSize: 40 }}>🛒</Text>
          </View>
        )}

        <View style={styles.productBody}>
          <Text style={styles.productName} numberOfLines={2}>{name}</Text>
          {!!qtyDesc && <Text style={styles.productQtyDesc}>{qtyDesc}</Text>}
          <View style={styles.priceRow}>
            <Text style={styles.productPrice}>₹{price}</Text>
            
            {currentQty > 0 ? (
              <View style={styles.qtyControls}>
                <TouchableOpacity onPress={() => removeItem(spinId)} style={styles.qtyBtn}>
                  <Feather name="minus" size={14} color={ORANGE} />
                </TouchableOpacity>
                <Text style={styles.qtyText}>{currentQty}</Text>
                <TouchableOpacity onPress={() => addItem(v)} style={styles.qtyBtn}>
                  <Feather name="plus" size={14} color={ORANGE} />
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity style={styles.addBtn} onPress={() => addItem(v)}>
                <Text style={styles.addBtnText}>ADD</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFF" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Feather name="arrow-left" size={20} color="#1A1A24" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Instamart</Text>
          <View style={styles.poweredPill}>
            <View style={styles.dot} />
            <Text style={styles.poweredText}>Powered by Swiggy</Text>
          </View>
        </View>
        <View style={{ width: 40 }} />
      </View>

      {/* Address */}
      {addresses.length > 0 && (
        <View style={styles.addressBar}>
          <Feather name="map-pin" size={13} color={ORANGE} />
          <Text style={styles.addressText} numberOfLines={1}>
            {selectedAddress?.addressLine1 ?? selectedAddress?.flatNo ?? selectedAddress?.title ?? 'Your Location'}
          </Text>
          <Feather name="chevron-down" size={13} color="#AAA" />
        </View>
      )}

      {/* Search */}
      <View style={styles.searchRow}>
        <Feather name="search" size={16} color="#999" style={{ marginRight: 10 }} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search groceries, vegetables, dairy…"
          placeholderTextColor="#BBB"
          value={query}
          onChangeText={handleSearch}
          onSubmitEditing={submitSearch}
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={() => handleSearch('')}>
            <Feather name="x" size={16} color="#999" />
          </TouchableOpacity>
        )}
      </View>

      {/* Filters */}
      <FlatList
        horizontal
        data={FILTERS}
        keyExtractor={(f) => f.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterList}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={[styles.filterPill, activeFilter === item.id && styles.filterPillActive]}
            onPress={() => handleFilter(item.id)}
          >
            <Text style={[styles.filterText, activeFilter === item.id && styles.filterTextActive]}>
              {item.label}
            </Text>
          </TouchableOpacity>
        )}
      />

      {/* Content */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={ORANGE} />
          <Text style={styles.loadingText}>Finding products…</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorEmoji}>😕</Text>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={submitSearch}>
            <Text style={styles.retryText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : products.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.errorEmoji}>🛒</Text>
          <Text style={styles.errorText}>No products found for "{query}"</Text>
        </View>
      ) : (
        <FlatList
          data={products}
          keyExtractor={(item, i) => String(item.productId ?? i)}
          renderItem={renderProduct}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          numColumns={2}
          columnWrapperStyle={styles.storeRow}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ORANGE} />}
        />
      )}

      {/* Cart Bar */}
      {cartItemCount > 0 && (
        <View style={[styles.cartBarWrap, { paddingBottom: insets.bottom || 16 }]}>
          <View style={styles.cartBar}>
            <View>
              <Text style={styles.cartItemsCount}>
                {cartItemCount} item{cartItemCount > 1 ? 's' : ''} added
              </Text>
              <Text style={styles.cartTotal}>₹{cartTotal.toFixed(0)}</Text>
            </View>
            <TouchableOpacity
              style={styles.checkoutBtn}
              onPress={handlePlaceOrder}
              disabled={placing}
            >
              {placing ? (
                <ActivityIndicator color="#FFF" size="small" />
              ) : (
                <>
                  <Text style={styles.checkoutBtnText}>Checkout</Text>
                  <Feather name="chevron-right" size={16} color="#FFF" />
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

const CARD_W = (width - 48) / 2;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAFAFA' },
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingBottom: 12,
    backgroundColor: '#FFF', borderBottomWidth: 1, borderBottomColor: '#F0EEF6',
  },
  backBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: '#F5F5F8', alignItems: 'center', justifyContent: 'center',
  },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '700', color: '#1A1A24' },
  poweredPill: {
    flexDirection: 'row', alignItems: 'center', marginTop: 3,
    backgroundColor: PRIMARY, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: GREEN, marginRight: 5 },
  poweredText: { fontSize: 10, fontWeight: '700', color: GREEN },
  addressBar: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 10,
    backgroundColor: '#FFF', borderBottomWidth: 1, borderBottomColor: '#F0EEF6', gap: 6,
  },
  addressText: { flex: 1, fontSize: 13, color: '#333', fontWeight: '500' },
  searchRow: {
    flexDirection: 'row', alignItems: 'center',
    marginHorizontal: 16, marginTop: 12, marginBottom: 4,
    backgroundColor: '#FFF', borderRadius: 14,
    paddingHorizontal: 14, paddingVertical: 10,
    borderWidth: 1, borderColor: '#EEE',
    shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 4, elevation: 2,
  },
  searchInput: { flex: 1, fontSize: 14, color: '#1A1A24' },
  filterList: { paddingHorizontal: 16, paddingVertical: 10 },
  filterPill: {
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, marginRight: 8,
    backgroundColor: '#F3F1F8', borderWidth: 1, borderColor: '#E8E4F0',
  },
  filterPillActive: { backgroundColor: ORANGE, borderColor: ORANGE },
  filterText: { fontSize: 12, fontWeight: '600', color: '#555' },
  filterTextActive: { color: '#FFF' },
  list: { paddingHorizontal: 16, paddingBottom: 100 },
  storeRow: { justifyContent: 'space-between', marginBottom: 16 },
  productCard: {
    width: CARD_W, backgroundColor: '#FFF', borderRadius: 12,
    overflow: 'hidden', padding: 8,
    shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  productImage: { width: '100%', height: 100, borderRadius: 8, marginBottom: 8 },
  productImagePlaceholder: { backgroundColor: '#F8F8F8', alignItems: 'center', justifyContent: 'center' },
  productBody: { flex: 1 },
  productName: { fontSize: 13, fontWeight: '600', color: '#1A1A24', marginBottom: 4, height: 34 },
  productQtyDesc: { fontSize: 11, color: '#888', marginBottom: 8 },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto' },
  productPrice: { fontSize: 13, fontWeight: '700', color: '#1A1A24' },
  addBtn: {
    backgroundColor: '#FFF', borderWidth: 1, borderColor: ORANGE,
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8,
  },
  addBtnText: { color: ORANGE, fontSize: 12, fontWeight: '700' },
  qtyControls: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#FFF', borderWidth: 1, borderColor: ORANGE,
    borderRadius: 8, overflow: 'hidden',
  },
  qtyBtn: { paddingHorizontal: 8, paddingVertical: 6, backgroundColor: '#FFF' },
  qtyText: { fontSize: 12, fontWeight: '700', color: ORANGE, paddingHorizontal: 4 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  loadingText: { marginTop: 14, fontSize: 14, color: '#999' },
  errorEmoji: { fontSize: 48, marginBottom: 12 },
  errorText: { fontSize: 15, color: '#666', textAlign: 'center', marginBottom: 20 },
  retryBtn: { paddingHorizontal: 28, paddingVertical: 12, borderRadius: 24, backgroundColor: ORANGE },
  retryText: { fontSize: 14, fontWeight: '700', color: '#FFF' },
  cartBarWrap: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: '#FFF',
    borderTopWidth: 1, borderTopColor: '#EEE',
    paddingHorizontal: 16, paddingTop: 12,
  },
  cartBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: GREEN, borderRadius: 16, paddingHorizontal: 20, paddingVertical: 14,
  },
  cartItemsCount: { fontSize: 12, color: '#E8F8F3', fontWeight: '500', marginBottom: 2 },
  cartTotal: { fontSize: 16, color: '#FFF', fontWeight: '700' },
  checkoutBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  checkoutBtnText: { fontSize: 16, fontWeight: '700', color: '#FFF' },
});
