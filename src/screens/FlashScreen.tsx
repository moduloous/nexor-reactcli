/**
 * Flash: dishes from Swiggy kitchens close enough to arrive in about 15 minutes.
 *
 * Swiggy has no "fastest first" option for every address, so this searches a
 * few popular cravings, keeps the restaurants whose delivery window ends by
 * FLASH_MINUTES, and reads their menus. Each dish is sorted into a craving by
 * what it is (see dishKinds), not by which search found its restaurant: a
 * "dessert" search also finds KFC. A Swiggy cart holds one restaurant, so
 * the bag does too.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Animated, Image, StyleSheet, TouchableOpacity, useWindowDimensions, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { Text } from '../components/Text';
import { TextInput } from '../components/TextInput';
import { CustomLoader } from '../components/CustomLoader';
import FocusedStatusBar from '../components/FocusedStatusBar';
import AddressPicker from '../components/AddressPicker';
import ConnectSwiggyNotice from '../components/ConnectSwiggyNotice';
import DishOptionsSheet from '../components/food/DishOptionsSheet';
import { useOnOpen } from '../navigation/serviceTransition';
import {
  errorMessage, FoodLocation, forgetRecent, getRestaurantMenu, getSwiggyAddresses, isSwiggyDisconnected,
  searchSwiggyRestaurants,
} from '../api/swiggy.api';
import type { Address, CartOptions, Dish, FoodLine, MenuSection, Restaurant } from '../api/swiggy.mappers';
import { useAppStore } from '../store/useAppStore';
import { DishKind, dishKinds } from '../components/food/dishKinds';

const FLASH_MINUTES = 15;
const ALMOST_MINUTES = 20;
/** Calls at once: Swiggy limits how fast one account may call it. */
const PARALLEL = 2;
/** Menus fetched up front; more are fetched when a craving needs them. */
const FIRST_MENUS = 8;
const DISHES_PER_KITCHEN = 4;
/** In a chosen craving, more of each kitchen's matching dishes. */
const CRAVING_DISHES_PER_KITCHEN = 6;

/** `search` is what we ask Swiggy, to find kitchens likely to have the craving. */
const CRAVINGS: { key: DishKind; label: string; search: string }[] = [
  { key: 'drinks', label: 'Drinks', search: 'coffee' },
  { key: 'burger', label: 'Burgers', search: 'burger' },
  { key: 'biryani', label: 'Biryani', search: 'biryani' },
  { key: 'dessert', label: 'Desserts', search: 'dessert' },
  { key: 'chinese', label: 'Chinese', search: 'chinese' },
  { key: 'sandwich', label: 'Sandwiches', search: 'sandwich' },
  { key: 'pizza', label: 'Pizza', search: 'pizza' },
  { key: 'rolls', label: 'Rolls', search: 'rolls' },
];

const C = {
  ink: '#1F2333',
  muted: '#5C6479',
  faint: '#98A1B4',
  soft: '#EDF4FC',
  card: '#F4F5F7',
  line: '#DCE6F2',
  charcoal: '#353A4C',
  veg: '#2F7A4D',
  nonVeg: '#C2412D',
};
/** The plate behind the cravings, and the floor the dish cards sit on. */
const PLATE_GREY = '#F1F3F6';
const BOLT = require('../assets/nav/flash-bold.png');
const BAG = require('../assets/nav/bag-bold.png');

/** The bottom tab bar floats this far above the screen's bottom edge. */
const TAB_BAR_TOP = 30 + 64;

type Kitchen = Restaurant & { cravings: string[] };
type SortedDish = Dish & { kinds: DishKind[] };
/** Every orderable dish with a photo, sorted into cravings, plus the few shown under All. */
type KitchenMenu = { dishes: SortedDish[]; picks: SortedDish[] };
type FlashDish = Dish & { kitchen: Kitchen };
type Phase = 'loading' | 'ready' | 'error' | 'disconnected';
type Bag = { kitchen: Kitchen; lines: FoodLine[] } | null;

const km = (r: Restaurant) => parseFloat(r.distance) || 99;
const fastestFirst = (a: Kitchen, b: Kitchen) => (a.etaMax ?? 99) - (b.etaMax ?? 99) || km(a) - km(b);
const isFlash = (r: Restaurant) => (r.etaMax ?? 99) <= FLASH_MINUTES;
const cleanName = (name: string) => name.replace(/\s*\(Ad\)\s*$/, '');

/** Swiggy puts the recipient's name before the address ("Name: #12, Street…"). */
const shortDetail = (detail: string) => detail.replace(/^[^:#\d]{1,40}:\s*/, '').trim();

/**
 * Reads a menu once: each orderable dish with a photo, sorted by what it is.
 * A dish listed in several sections ("Recommended" and "Veg Pizza") is judged
 * by all of them. Best-sellers come first.
 */
function readMenu(sections: MenuSection[]): KitchenMenu {
  const best = (s: MenuSection) => Number(/recommend|best/i.test(s.title));
  const ordered = [...sections].sort((a, b) => best(b) - best(a));
  const shelves = new Map<string, string[]>();
  for (const s of sections) for (const d of s.data) shelves.set(d.id, [...(shelves.get(d.id) ?? []), s.title]);
  const dishes: SortedDish[] = [];
  for (const s of ordered) {
    for (const d of s.data) {
      if (!d.image || !d.inStock || d.price <= 0 || dishes.some((o) => o.id === d.id)) continue;
      dishes.push({ ...d, kinds: dishKinds(d.name, (shelves.get(d.id) ?? []).join(' | ')) });
    }
  }
  return { dishes, picks: dishes.slice(0, DISHES_PER_KITCHEN) };
}

export default function FlashScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const userLocation = useAppStore((s) => s.userLocation);

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [address, setAddress] = useState<Address | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [kitchens, setKitchens] = useState<Map<string, Kitchen>>(new Map());
  const [menus, setMenus] = useState<Map<string, KitchenMenu>>(new Map());
  const [busy, setBusy] = useState(false);
  const [craving, setCraving] = useState<DishKind | null>(null);
  const [query, setQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [bag, setBag] = useState<Bag>(null);
  const [choosing, setChoosing] = useState<FlashDish | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState('');

  const run = useRef(0); // ignores replies from a superseded load
  const locationRef = useRef<FoodLocation | null>(null);
  const requested = useRef(new Set<string>()); // kitchens whose menu was asked for
  const queue = useRef<(() => Promise<void>)[]>([]);
  const workers = useRef(0);

  /** Runs queued Swiggy calls, at most PARALLEL at a time. */
  const pump = useCallback(() => {
    const id = run.current;
    while (workers.current < PARALLEL && queue.current.length) {
      workers.current++;
      setBusy(true);
      (async () => {
        for (let task = queue.current.shift(); task; task = queue.current.shift()) {
          if (id !== run.current) break;
          await task();
        }
        workers.current--;
        if (!workers.current) setBusy(false);
      })();
    }
  }, []);

  const fetchMenu = useCallback((kitchen: Kitchen, first = false) => {
    if (requested.current.has(kitchen.id)) return;
    requested.current.add(kitchen.id);
    const id = run.current;
    const task = async () => {
      try {
        const sections = await getRestaurantMenu(kitchen.id, locationRef.current!);
        if (id === run.current) setMenus((prev) => new Map(prev).set(kitchen.id, readMenu(sections)));
      } catch (e) {
        if (id === run.current && isSwiggyDisconnected(e)) setPhase('disconnected');
      }
    };
    // Menus jump the queue so dishes appear while the other searches finish.
    if (first) queue.current.unshift(task); else queue.current.push(task);
    pump();
  }, [pump]);

  const searchAll = useCallback((loc: FoodLocation) => {
    const id = ++run.current;
    queue.current = [];
    requested.current = new Set();
    setKitchens(new Map());
    setMenus(new Map());
    let answered = 0;
    let pending = CRAVINGS.length;
    let lastError: any = null;
    const found = new Map<string, Kitchen>();

    const done = () => {
      if (--pending || id !== run.current) return;
      if (!answered && lastError) {
        if (!isSwiggyDisconnected(lastError)) {
          setError(errorMessage(lastError));
          setPhase('error');
        }
        return;
      }
      // Few kitchens make it in 15 minutes: borrow from the next-fastest.
      if ([...found.values()].filter(isFlash).length < 4) {
        [...found.values()].sort(fastestFirst).slice(0, 4).forEach((k) => fetchMenu(k));
      }
      setPhase('ready');
    };

    for (const c of CRAVINGS) {
      queue.current.push(async () => {
        if (id !== run.current) return;
        try {
          const list = await searchSwiggyRestaurants(loc, c.search);
          if (id !== run.current) return;
          answered++;
          for (const r of list) {
            if (!r.isOpen || r.etaMax == null || r.etaMax > ALMOST_MINUTES) continue;
            const had = found.get(r.id);
            const kitchen = { ...r, cravings: had ? [...had.cravings, c.key] : [c.key] };
            found.set(r.id, kitchen);
            if (isFlash(r) && requested.current.size < FIRST_MENUS) fetchMenu(kitchen, true);
          }
          setKitchens(new Map(found));
        } catch (e) {
          if (id !== run.current) return;
          lastError = e;
          if (isSwiggyDisconnected(e)) { queue.current = []; setPhase('disconnected'); }
        } finally {
          done();
        }
      });
    }
    pump();
  }, [fetchMenu, pump]);

  const load = useCallback(async () => {
    try {
      const list = await getSwiggyAddresses();
      setAddresses(list);
      const current = list.find((a) => a.id === locationRef.current?.addressId) ?? list[0] ?? null;
      setAddress(current);
      if (current) locationRef.current = { addressId: current.id };
      else if (userLocation) locationRef.current = userLocation;
      else {
        setError('Add a delivery address in your Swiggy account to see kitchens near you.');
        setPhase('error');
        return;
      }
      searchAll(locationRef.current);
    } catch (e) {
      if (isSwiggyDisconnected(e)) return setPhase('disconnected');
      setError(errorMessage(e));
      setPhase('error');
    }
  }, [searchAll, userLocation]);

  useOnOpen(load);

  const chooseAddress = (a: Address) => {
    setPickerOpen(false);
    if (a.id === address?.id) return;
    setAddress(a);
    setCraving(null);
    setBag(null);
    locationRef.current = { addressId: a.id };
    setPhase('loading');
    searchAll(locationRef.current);
  };

  const retry = () => { forgetRecent(); setPhase('loading'); load(); };

  const pickCraving = (key: DishKind | null) => {
    setCraving(key);
    if (!key) return;
    // Read the menus of the kitchens Swiggy found for this craving, if not yet read.
    [...kitchens.values()]
      .filter((k) => k.cravings.includes(key))
      .sort(fastestFirst)
      .slice(0, 4)
      .forEach((k) => fetchMenu(k, true));
  };

  // ─── Dishes on show ──────────────────────────────────────────────────────────

  const dishes = useMemo(() => {
    const text = query.trim().toLowerCase();
    const perKitchen: FlashDish[][] = [];
    for (const kitchen of [...kitchens.values()].sort(fastestFirst)) {
      const menu = menus.get(kitchen.id);
      if (!menu) continue;
      // Any kitchen can have the craving: Andhra Vindu, found for "chinese", makes biryani too.
      const shown = craving
        ? menu.dishes.filter((d) => d.kinds.includes(craving)).slice(0, CRAVING_DISHES_PER_KITCHEN)
        : menu.picks;
      const list = shown
        .filter((d) => !vegOnly || d.isVeg === true)
        .filter((d) => !text || `${d.name} ${kitchen.name}`.toLowerCase().includes(text))
        .map((d) => ({ ...d, kitchen }));
      if (list.length) perKitchen.push(list);
    }
    // Take turns between kitchens so the grid isn't one restaurant at a time.
    const out: FlashDish[] = [];
    for (let i = 0; perKitchen.some((l) => i < l.length); i++) {
      for (const l of perKitchen) if (i < l.length) out.push(l[i]);
    }
    return out;
  }, [kitchens, menus, craving, query, vegOnly]);

  /** Each craving's photo is one of its own dishes, and a craving shows once it has one. */
  const cravingImages = useMemo(() => {
    const out: Partial<Record<DishKind, string>> = {};
    for (const kitchen of [...kitchens.values()].sort(fastestFirst)) {
      for (const d of menus.get(kitchen.id)?.dishes ?? []) {
        for (const k of d.kinds) if (!out[k] && d.image) out[k] = d.image;
      }
    }
    return out;
  }, [kitchens, menus]);

  // ─── Bag ─────────────────────────────────────────────────────────────────────

  const put = (dish: FlashDish, price: number, options?: CartOptions) => {
    const key = [dish.id, ...(options?.ids ?? [])].join('|');
    const { kitchen, ...plain } = dish;
    setBag((prev) => {
      const lines = prev?.kitchen.id === kitchen.id ? prev.lines : [];
      return {
        kitchen,
        lines: lines.some((l) => l.key === key)
          ? lines.map((l) => (l.key === key ? { ...l, quantity: l.quantity + 1 } : l))
          : [...lines, { key, dish: plain, price, options: options?.ids.length ? options : undefined, quantity: 1 }],
      };
    });
  };

  const addNow = (dish: FlashDish) => {
    if (dish.hasVariants || dish.hasAddons) setChoosing(dish);
    else put(dish, dish.price);
  };

  const add = (dish: FlashDish) => {
    if (bag && bag.lines.length && bag.kitchen.id !== dish.kitchen.id) {
      Alert.alert(
        'Start a new bag?',
        `Your bag has food from ${cleanName(bag.kitchen.name)}. Each order comes from one kitchen, so adding this will empty it.`,
        [
          { text: 'Keep my bag', style: 'cancel' },
          { text: 'Start new bag', onPress: () => { setBag(null); addNow(dish); } },
        ],
      );
      return;
    }
    addNow(dish);
  };

  /** With several versions of a dish in the bag, the newest goes first. */
  const remove = (dish: FlashDish) => setBag((prev) => {
    if (!prev) return prev;
    const last = prev.lines.filter((l) => l.dish.id === dish.id).pop();
    const lines = prev.lines
      .map((l) => (l === last ? { ...l, quantity: l.quantity - 1 } : l))
      .filter((l) => l.quantity > 0);
    return lines.length ? { ...prev, lines } : null;
  });

  const quantityOf = (dish: FlashDish) => (bag?.kitchen.id === dish.kitchen.id
    ? bag.lines.reduce((n, l) => (l.dish.id === dish.id ? n + l.quantity : n), 0)
    : 0);
  const count = bag?.lines.reduce((n, l) => n + l.quantity, 0) ?? 0;
  const subtotal = bag?.lines.reduce((n, l) => n + l.quantity * l.price, 0) ?? 0;

  const checkout = () => {
    if (!bag) return;
    navigation.navigate('FoodCheckout', { restaurant: bag.kitchen, address, lines: bag.lines });
  };

  const closeOptions = useCallback(() => setChoosing(null), []);
  const disconnected = useCallback(() => { setChoosing(null); setPhase('disconnected'); }, []);

  // ─── Cravings, on a gentle arc ───────────────────────────────────────────────

  const scrollX = useRef(new Animated.Value(0)).current;
  const cravingScroll = useRef<any>(null);
  const ITEM = 84;
  const SIDE = width / 2 - ITEM / 2; // lets the first and last craving reach the middle
  const R = width * 0.75; // the plate's radius
  const allImage = useMemo(() => {
    for (const menu of menus.values()) if (menu.picks[0]?.image) return menu.picks[0].image;
    return null;
  }, [menus]);

  const centreOn = (index: number) => cravingScroll.current?.scrollTo({ x: index * ITEM, animated: true });

  // "All" sits third, with cravings either side, and starts in the middle of the plate.
  // A craving shows once one of its dishes is found, or while kitchens Swiggy found for it are still unread.
  const shownCravings = CRAVINGS.filter((c) => cravingImages[c.key]
    || [...kitchens.values()].some((k) => k.cravings.includes(c.key) && !menus.has(k.id)));
  const allAt = Math.min(2, shownCravings.length);
  const cravingList = [
    ...shownCravings.slice(0, allAt),
    { key: null as DishKind | null, label: 'All' },
    ...shownCravings.slice(allAt),
  ];
  const touched = useRef(false); // once the person scrolls the row, leave it where they put it
  useEffect(() => {
    if (!touched.current) cravingScroll.current?.scrollTo({ x: allAt * ITEM, animated: false });
  }, [allAt]);

  const renderCraving = (key: DishKind | null, label: string, index: number) => {
    const active = craving === key;
    // Each craving rides the plate's rim: d is its distance from the middle of the screen.
    const centre = index * ITEM; // the scroll offset that puts it in the middle
    const ds = [-0.95, -0.7, -0.45, -0.2, 0, 0.2, 0.45, 0.7, 0.95].map((k) => k * R);
    const inputRange = ds.map((d) => centre + d);
    const lift = scrollX.interpolate({
      inputRange,
      outputRange: ds.map((d) => R - Math.sqrt(R * R - d * d)),
      extrapolate: 'clamp',
    });
    const scale = scrollX.interpolate({
      inputRange: [centre - ITEM * 2, centre - ITEM, centre, centre + ITEM, centre + ITEM * 2],
      outputRange: [0.86, 0.92, 1.1, 0.92, 0.86],
      extrapolate: 'clamp',
    });
    const image = key
      ? cravingImages[key] ?? [...kitchens.values()].find((k) => k.cravings.includes(key) && k.image)?.image ?? null
      : allImage;
    return (
      <Animated.View key={label} style={[styles.craving, { transform: [{ translateY: lift }] }]}>
        <TouchableOpacity
          style={styles.cravingTap}
          onPress={() => { touched.current = true; pickCraving(key); centreOn(index); }}
          activeOpacity={0.8}
          accessibilityState={{ selected: active }}
        >
          <Animated.View style={[styles.cravingCircle, { transform: [{ scale }] }]}>
            {image
              ? <Image source={{ uri: image }} style={styles.cravingImage} />
              : <Image source={BOLT} style={styles.allBolt} />}
          </Animated.View>
          <Text style={[styles.cravingLabel, active && styles.cravingLabelActive]}>{label}</Text>
          <View style={[styles.cravingBar, active && styles.cravingBarActive]} />
        </TouchableOpacity>
      </Animated.View>
    );
  };

  // ─── Dish cards ──────────────────────────────────────────────────────────────

  const renderDish = (d: FlashDish) => {
    const quantity = quantityOf(d);
    return (
      <View key={`${d.kitchen.id}:${d.id}`} style={styles.card}>
        <View style={styles.plateWrap}>
          <Image source={{ uri: d.image! }} style={styles.plate} />
        </View>
        <View style={styles.badge}>
          <Image source={BOLT} style={styles.badgeBolt} />
          <Text style={styles.badgeText}>{d.kitchen.eta}</Text>
        </View>
        <View style={styles.nameRow}>
          {d.isVeg !== null && (
            <View style={[styles.veg, d.isVeg ? styles.vegLine : styles.nonVegLine]}>
              <View style={[styles.vegDot, d.isVeg ? styles.vegFill : styles.nonVegFill]} />
            </View>
          )}
          <Text style={styles.dishName} numberOfLines={2}>{d.name}</Text>
        </View>
        <Text style={styles.kitchen} numberOfLines={1}>{cleanName(d.kitchen.name)}</Text>
        <View style={styles.priceRow}>
          <Text style={styles.price}>
            <Text style={styles.rupee}>₹ </Text>{Math.round(d.price)}
          </Text>
          {quantity === 0 ? (
            <TouchableOpacity style={styles.plus} onPress={() => add(d)} accessibilityLabel={`Add ${d.name}`} hitSlop={8}>
              <Feather name="plus" size={18} color={C.ink} />
            </TouchableOpacity>
          ) : (
            <View style={styles.stepper}>
              <TouchableOpacity onPress={() => remove(d)} accessibilityLabel={`Remove one ${d.name}`} hitSlop={8}>
                <Feather name="minus" size={16} color="#FFFFFF" />
              </TouchableOpacity>
              <Text style={styles.stepCount}>{quantity}</Text>
              <TouchableOpacity onPress={() => add(d)} accessibilityLabel={`Add one more ${d.name}`} hitSlop={8}>
                <Feather name="plus" size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          )}
        </View>
        {(d.hasVariants || d.hasAddons) && <Text style={styles.custom}>Customisable</Text>}
      </View>
    );
  };

  const grid = () => {
    if (phase === 'loading' || (!dishes.length && busy)) {
      return (
        <View style={styles.center}>
          <CustomLoader size={44} />
          <Text style={styles.loadingText}>Finding kitchens close to you…</Text>
        </View>
      );
    }
    if (phase === 'error') {
      return (
        <View style={styles.center}>
          <Text style={styles.message}>{error}</Text>
          <TouchableOpacity style={styles.retry} onPress={retry}><Text style={styles.retryText}>Try again</Text></TouchableOpacity>
        </View>
      );
    }
    if (!dishes.length) {
      return (
        <View style={styles.center}>
          <Text style={styles.message}>
            {query || vegOnly
              ? 'Nothing matches that right now.'
              : craving
              ? `No ${CRAVINGS.find((c) => c.key === craving)?.label.toLowerCase()} can reach you in 15 minutes right now.`
              : 'No kitchen near you can make it in 15 minutes right now. Try again in a little while.'}
          </Text>
        </View>
      );
    }
    const left = dishes.filter((_, i) => i % 2 === 0);
    const right = dishes.filter((_, i) => i % 2 === 1);
    return (
      <>
        <View style={styles.grid}>
          <View style={styles.column}>{left.map(renderDish)}</View>
          <View style={[styles.column, styles.columnRight]}>{right.map(renderDish)}</View>
        </View>
        {busy && (
          <View style={styles.more}>
            <CustomLoader size={26} />
            <Text style={styles.moreText}>Finding more dishes…</Text>
          </View>
        )}
      </>
    );
  };

  if (phase === 'disconnected') {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <FocusedStatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <ConnectSwiggyNotice onConnect={() => navigation.navigate('SwiggyConnect', { mode: 'food' })} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <FocusedStatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <Animated.ScrollView
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Delivery to · bag */}
        <View style={styles.top}>
          <TouchableOpacity style={styles.deliver} disabled={!addresses.length} onPress={() => setPickerOpen(true)}>
            <View style={styles.roundIcon}><Feather name="truck" size={18} color={C.ink} /></View>
            <View style={styles.deliverText}>
              <Text style={styles.deliverLabel}>Delivery to</Text>
              <View style={styles.inline}>
                <Text style={styles.deliverAddress} numberOfLines={1}>
                  {address ? [address.label, shortDetail(address.detail)].filter(Boolean).join(' · ') : 'Your location'}
                </Text>
                {addresses.length > 1 && <Feather name="chevron-down" size={14} color={C.ink} />}
              </View>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.roundIcon}
            onPress={checkout}
            disabled={!count}
            accessibilityLabel={count ? `Bag, ${count} items` : 'Bag is empty'}
          >
            <Image source={BAG} style={styles.bagIcon} />
            {count > 0 && <View style={styles.bagDot} />}
          </TouchableOpacity>
        </View>

        {/* Heading */}
        <Text style={styles.heading}>
          Hungry? <Text style={styles.headingLight}>Eat in 15 min.</Text>
        </Text>

        {/* Search · veg filter */}
        <View style={styles.searchRow}>
          <View style={styles.search}>
            <Feather name="search" size={18} color={C.faint} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search for fast food…"
              placeholderTextColor={C.faint}
              value={query}
              onChangeText={setQuery}
              returnKeyType="search"
            />
            {!!query && (
              <TouchableOpacity onPress={() => setQuery('')} hitSlop={10} accessibilityLabel="Clear search">
                <Feather name="x" size={18} color={C.faint} />
              </TouchableOpacity>
            )}
          </View>
          <TouchableOpacity
            style={[styles.filter, vegOnly && styles.filterOn]}
            onPress={() => setVegOnly((v) => !v)}
            accessibilityLabel={vegOnly ? 'Showing veg only. Show everything' : 'Show veg only'}
          >
            <Feather name="sliders" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
        {vegOnly && (
          <View style={styles.vegNote}>
            <View style={[styles.veg, styles.vegLine]}><View style={[styles.vegDot, styles.vegFill]} /></View>
            <Text style={styles.vegNoteText}>Showing veg dishes only</Text>
          </View>
        )}

        {/* Cravings, on a round plate */}
        <View style={styles.cravingStage}>
          <View style={[styles.plateDisc, { width: R * 2, height: R * 2, borderRadius: R, left: width / 2 - R }]} />
          <Animated.ScrollView
            ref={cravingScroll}
            horizontal
            style={styles.cravingRow}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: SIDE }}
            snapToInterval={ITEM}
            decelerationRate="fast"
            onScrollBeginDrag={() => { touched.current = true; }}
            onContentSizeChange={() => {
              if (!touched.current) cravingScroll.current?.scrollTo({ x: allAt * ITEM, animated: false });
            }}
            scrollEventThrottle={16}
            onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: true })}
          >
            {cravingList.map((c, i) => renderCraving(c.key, c.label, i))}
          </Animated.ScrollView>
        </View>

        <View style={[styles.floor, { paddingBottom: insets.bottom + TAB_BAR_TOP + (count ? 110 : 40) }]}>{grid()}</View>
      </Animated.ScrollView>

      {/* Items selected */}
      {count > 0 && bag && (
        <TouchableOpacity
          style={[styles.bagBar, { bottom: insets.bottom + TAB_BAR_TOP + 12 }]}
          activeOpacity={0.92}
          onPress={checkout}
          accessibilityLabel={`${count} ${count === 1 ? 'item' : 'items'} selected, ₹${Math.round(subtotal)}. Go to checkout`}
        >
          <View style={styles.bagBarText}>
            <Text style={styles.bagBarTitle}>{count} {count === 1 ? 'item' : 'items'} selected</Text>
            <Text style={styles.bagBarKitchen} numberOfLines={1}>from {cleanName(bag.kitchen.name)}</Text>
          </View>
          <Text style={styles.bagBarTotal}>
            <Text style={styles.bagBarRupee}>₹ </Text>{Math.round(subtotal)}
          </Text>
          <View style={styles.bagBarButton}>
            <Image source={BAG} style={styles.bagBarIcon} />
          </View>
        </TouchableOpacity>
      )}

      <AddressPicker
        visible={pickerOpen}
        addresses={addresses}
        selectedId={address?.id}
        onSelect={chooseAddress}
        onClose={() => setPickerOpen(false)}
      />
      {!!locationRef.current && (
        <DishOptionsSheet
          dish={choosing}
          restaurantId={choosing?.kitchen.id ?? ''}
          location={locationRef.current}
          onAdd={(dish, options, price) => {
            if (choosing) put({ ...choosing, ...dish, kitchen: choosing.kitchen }, price, options);
            setChoosing(null);
          }}
          onClose={closeOptions}
          onDisconnected={disconnected}
        />
      )}
    </View>
  );
}

const PLATE = 118;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 4 },

  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 10, gap: 12 },
  deliver: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  roundIcon: {
    width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: C.line, backgroundColor: '#FFFFFF',
  },
  deliverText: { flex: 1 },
  deliverLabel: { fontSize: 12, color: C.faint },
  deliverAddress: { fontSize: 14, fontWeight: '600', color: C.ink, flexShrink: 1 },
  bagIcon: { width: 20, height: 20, tintColor: C.ink },
  bagDot: {
    position: 'absolute', top: 10, right: 10, width: 9, height: 9, borderRadius: 5,
    backgroundColor: C.nonVeg, borderWidth: 1.5, borderColor: '#FFFFFF',
  },

  heading: { fontSize: 34, lineHeight: 40, fontWeight: '700', color: C.ink, paddingHorizontal: 20, marginTop: 18 },
  headingLight: { fontWeight: '300', color: C.muted },

  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, marginTop: 16 },
  search: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, height: 52,
    paddingHorizontal: 18, borderRadius: 26, backgroundColor: C.card,
  },
  searchInput: { flex: 1, fontSize: 15, color: C.ink, paddingVertical: 0 },
  filter: {
    width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: C.charcoal,
  },
  filterOn: { backgroundColor: C.veg },
  vegNote: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 24, marginTop: 10 },
  vegNoteText: { fontSize: 13, fontWeight: '600', color: C.veg },

  page: { flexGrow: 1 },
  cravingStage: { height: 150, marginTop: 10, overflow: 'hidden' },
  cravingRow: { height: 150 },
  plateDisc: { position: 'absolute', top: 36, backgroundColor: PLATE_GREY },
  floor: { flexGrow: 1, backgroundColor: PLATE_GREY },
  craving: { width: 84, alignItems: 'center' },
  cravingTap: { alignItems: 'center' },
  cravingCircle: {
    width: 62, height: 62, borderRadius: 31, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    backgroundColor: '#FFFFFF', borderWidth: 3, borderColor: '#FFFFFF',
    shadowColor: '#1F2333', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4,
  },
  cravingImage: { width: '100%', height: '100%' },
  allBolt: { width: 24, height: 24, tintColor: C.ink },
  cravingLabel: { fontSize: 12, color: C.muted, marginTop: 6 },
  cravingLabelActive: { fontWeight: '700', color: C.ink },
  cravingBar: { width: 18, height: 3, borderRadius: 2, marginTop: 5, backgroundColor: 'transparent' },
  cravingBarActive: { backgroundColor: C.ink },

  grid: { flexDirection: 'row', paddingHorizontal: 14, gap: 12, paddingTop: 6 },
  column: { flex: 1, gap: 14 },
  columnRight: { paddingTop: 44 },
  card: {
    backgroundColor: '#FFFFFF', borderRadius: 28, paddingHorizontal: 14, paddingBottom: 14,
    marginTop: PLATE / 2 - 6,
  },
  plateWrap: {
    alignSelf: 'center', marginTop: -PLATE / 2 + 6, width: PLATE, height: PLATE, borderRadius: PLATE / 2,
    backgroundColor: '#FFFFFF', padding: 4,
    shadowColor: '#1F2333', shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 6,
  },
  plate: { width: '100%', height: '100%', borderRadius: PLATE / 2 },
  badge: {
    flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start', marginTop: 10,
    paddingHorizontal: 8, height: 22, borderRadius: 11, backgroundColor: C.charcoal,
  },
  badgeBolt: { width: 10, height: 10, tintColor: '#FFFFFF' },
  badgeText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  nameRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 8 },
  veg: { width: 13, height: 13, borderWidth: 1.5, borderRadius: 3, alignItems: 'center', justifyContent: 'center', marginTop: 3 },
  vegLine: { borderColor: C.veg },
  nonVegLine: { borderColor: C.nonVeg },
  vegDot: { width: 5, height: 5, borderRadius: 3 },
  vegFill: { backgroundColor: C.veg },
  nonVegFill: { backgroundColor: C.nonVeg },
  dishName: { flex: 1, fontSize: 15, lineHeight: 19, fontWeight: '700', color: C.ink },
  kitchen: { fontSize: 12, color: C.faint, marginTop: 3 },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  price: { fontSize: 22, fontWeight: '500', color: C.ink },
  rupee: { fontSize: 14, fontWeight: '700', color: C.muted },
  plus: {
    width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: C.line, backgroundColor: PLATE_GREY,
  },
  stepper: {
    flexDirection: 'row', alignItems: 'center', gap: 10, height: 34, paddingHorizontal: 10,
    borderRadius: 17, backgroundColor: C.charcoal,
  },
  stepCount: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  custom: { fontSize: 11, color: C.faint, marginTop: 6 },

  center: { alignItems: 'center', paddingHorizontal: 32, paddingTop: 40 },
  loadingText: { fontSize: 14, color: C.muted, marginTop: 14 },
  message: { fontSize: 15, color: C.ink, textAlign: 'center', lineHeight: 22, marginBottom: 20 },
  retry: { backgroundColor: C.charcoal, borderRadius: 24, paddingHorizontal: 28, paddingVertical: 13 },
  retryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  more: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 22 },
  moreText: { fontSize: 13, color: C.muted },

  bagBar: {
    position: 'absolute', left: 20, right: 20, height: 68, borderRadius: 34, backgroundColor: C.charcoal,
    flexDirection: 'row', alignItems: 'center', paddingLeft: 24, paddingRight: 8, gap: 12,
    shadowColor: '#1F2333', shadowOpacity: 0.25, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 12,
  },
  bagBarText: { flex: 1 },
  bagBarTitle: { fontSize: 15, fontWeight: '600', color: '#FFFFFF' },
  bagBarKitchen: { fontSize: 12, color: 'rgba(255,255,255,0.6)', marginTop: 1 },
  bagBarTotal: { fontSize: 20, fontWeight: '600', color: '#FFFFFF' },
  bagBarRupee: { fontSize: 13, color: 'rgba(255,255,255,0.6)' },
  bagBarButton: {
    width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF',
  },
  bagBarIcon: { width: 22, height: 22, tintColor: C.charcoal },
});
