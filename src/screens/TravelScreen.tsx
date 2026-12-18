/**
 * Travel: flights, buses and trains in one search. Stays covers hotels.
 *
 * Flights show live fares from anywhere to anywhere. Buses and trains aren't
 * connected yet, so searching shows what was asked for and says booking is on
 * its way, the same way Stays does.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Alert, Animated, Easing, FlatList, Image, Modal, Pressable, ScrollView, StyleSheet, TouchableOpacity, View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Feather from '@react-native-vector-icons/feather';
import MaterialDesignIcons from '@react-native-vector-icons/material-design-icons';
import { Text } from '../components/Text';
import { TextInput } from '../components/TextInput';
import FocusedStatusBar from '../components/FocusedStatusBar';
import CustomLoader from '../components/CustomLoader';
import { Cabin, Place, findPlaces } from '../api/flights.api';
import { addDays, toDay } from '../lib/stayDates';

type Mode = 'flights' | 'buses' | 'trains';

const T = {
  ink: '#1F2333',
  muted: '#5C6479',
  faint: '#98A1B4',
  line: '#E4EAF2',
  soft: '#F3F6FA',
  highlight: '#AED5F5', // Icy Blue: marks the mode in the headline, never a button
  charcoal: '#353A4C',
};

const MODES: Record<Mode, {
  label: string; word: string; icon: string; button: string; art: any;
}> = {
  flights: { label: 'Flights', word: 'Flight', icon: 'airplane', button: 'Search flights', art: require('../assets/travel/flights.png') },
  buses: { label: 'Buses', word: 'Bus', icon: 'bus-side', button: 'Search buses', art: require('../assets/travel/buses.png') },
  trains: { label: 'Trains', word: 'Train', icon: 'train', button: 'Search trains', art: require('../assets/travel/trains.png') },
};
const MODE_KEYS = Object.keys(MODES) as Mode[];

interface City { name: string; state: string; code?: string; serves: Mode[] }

/** Cities we offer, with the airport code where there is one. */
const CITIES: City[] = [
  { name: 'Bengaluru', state: 'Karnataka', code: 'BLR', serves: ['flights', 'buses', 'trains'] },
  { name: 'Mumbai', state: 'Maharashtra', code: 'BOM,NMI', serves: ['flights', 'buses', 'trains'] },
  { name: 'Delhi', state: 'Delhi', code: 'DEL', serves: ['flights', 'buses', 'trains'] },
  { name: 'Chennai', state: 'Tamil Nadu', code: 'MAA', serves: ['flights', 'buses', 'trains'] },
  { name: 'Hyderabad', state: 'Telangana', code: 'HYD', serves: ['flights', 'buses', 'trains'] },
  { name: 'Kolkata', state: 'West Bengal', code: 'CCU', serves: ['flights', 'buses', 'trains'] },
  { name: 'Goa', state: 'Goa', code: 'GOI,GOX', serves: ['flights', 'buses', 'trains'] },
  { name: 'Kochi', state: 'Kerala', code: 'COK', serves: ['flights', 'buses', 'trains'] },
  { name: 'Pune', state: 'Maharashtra', code: 'PNQ', serves: ['flights', 'buses', 'trains'] },
  { name: 'Ahmedabad', state: 'Gujarat', code: 'AMD', serves: ['flights', 'buses', 'trains'] },
  { name: 'Jaipur', state: 'Rajasthan', code: 'JAI', serves: ['flights', 'buses', 'trains'] },
  { name: 'Udaipur', state: 'Rajasthan', code: 'UDR', serves: ['flights', 'buses', 'trains'] },
  { name: 'Lucknow', state: 'Uttar Pradesh', code: 'LKO', serves: ['flights', 'buses', 'trains'] },
  { name: 'Varanasi', state: 'Uttar Pradesh', code: 'VNS', serves: ['flights', 'buses', 'trains'] },
  { name: 'Chandigarh', state: 'Chandigarh', code: 'IXC', serves: ['flights', 'buses', 'trains'] },
  { name: 'Coimbatore', state: 'Tamil Nadu', code: 'CJB', serves: ['flights', 'buses', 'trains'] },
  { name: 'Thiruvananthapuram', state: 'Kerala', code: 'TRV', serves: ['flights', 'buses', 'trains'] },
  { name: 'Mangaluru', state: 'Karnataka', code: 'IXE', serves: ['flights', 'buses', 'trains'] },
  { name: 'Mysuru', state: 'Karnataka', code: 'MYQ', serves: ['flights', 'buses', 'trains'] },
  { name: 'Pondicherry', state: 'Puducherry', code: 'PNY', serves: ['flights', 'buses', 'trains'] },
  { name: 'Manali', state: 'Himachal Pradesh', code: 'KUU', serves: ['flights', 'buses'] },
  { name: 'Srinagar', state: 'Jammu & Kashmir', code: 'SXR', serves: ['flights', 'buses', 'trains'] },
  { name: 'Ooty', state: 'Tamil Nadu', serves: ['buses', 'trains'] },
  { name: 'Coorg', state: 'Karnataka', serves: ['buses'] },
  // Getaways. Some have no airport of their own, so flights go to the nearest one.
  { name: 'Andaman Islands', state: 'Andaman & Nicobar', code: 'IXZ', serves: ['flights'] },
  { name: 'Leh Ladakh', state: 'Ladakh', code: 'IXL', serves: ['flights', 'buses'] },
  { name: 'Shimla', state: 'Himachal Pradesh', code: 'IXC', serves: ['flights', 'buses', 'trains'] },
  { name: 'Spiti Valley', state: 'Himachal Pradesh', code: 'KUU', serves: ['flights', 'buses'] },
  { name: 'Ziro Valley', state: 'Arunachal Pradesh', code: 'HGI', serves: ['flights', 'buses'] },
  { name: 'Shillong', state: 'Meghalaya', code: 'SHL,GAU', serves: ['flights', 'buses'] },
  { name: 'Gokarna', state: 'Karnataka', code: 'GOX,GOI', serves: ['flights', 'buses', 'trains'] },
  { name: 'Hampi', state: 'Karnataka', code: 'HBX', serves: ['flights', 'buses', 'trains'] },
];

const india = (c: City): Place => ({
  code: c.code ?? '', kind: 'city', city: c.name, name: c.state, country: 'India', countryCode: 'IN',
});
const placeOf = (name: string) => india(CITIES.find((c) => c.name === name)!);
const reaches = (p: Place, mode: Mode) =>
  mode === 'flights' ? !!p.code : p.countryCode === 'IN' && (CITIES.find((c) => c.name === p.city)?.serves.includes(mode) ?? true);

const abroad = (code: string, city: string, country: string, countryCode: string, kind: Place['kind'] = 'airport'): Place =>
  ({ code, kind, city, name: kind === 'city' ? 'All airports' : city, country, countryCode });

/** Ready to pick before typing anything. */
const POPULAR_ABROAD: Place[] = [
  abroad('DXB', 'Dubai', 'United Arab Emirates', 'AE'),
  abroad('SIN', 'Singapore', 'Singapore', 'SG'),
  abroad('BKK,DMK', 'Bangkok', 'Thailand', 'TH', 'city'),
  abroad('DPS', 'Bali', 'Indonesia', 'ID'),
  abroad('MLE', 'Malé', 'Maldives', 'MV'),
  abroad('KUL', 'Kuala Lumpur', 'Malaysia', 'MY'),
  abroad('KTM', 'Kathmandu', 'Nepal', 'NP'),
  abroad('CMB', 'Colombo', 'Sri Lanka', 'LK'),
  abroad('LHR,LGW,STN,LTN,LCY', 'London', 'United Kingdom', 'GB', 'city'),
  abroad('CDG,ORY', 'Paris', 'France', 'FR', 'city'),
  abroad('JFK,EWR,LGA', 'New York', 'United States', 'US', 'city'),
  abroad('SYD', 'Sydney', 'Australia', 'AU'),
];

interface Escape { to: Place; tag: string; line: string; image: any; where?: string }

/** Getaways for the cards. The photos are free to use: see assets/stays/CREDITS.md. */
const ESCAPES: Escape[] = [
  { to: placeOf('Andaman Islands'), tag: 'Islands', line: 'Turquoise lagoons, coral reefs and the white sand of Radhanagar.', image: require('../assets/stays/andaman.jpg') },
  { to: { ...placeOf('Srinagar'), city: 'Kashmir' }, where: 'Srinagar · Jammu & Kashmir', tag: 'Valleys', line: 'Shikara rides on Dal Lake and meadows in Gulmarg and Pahalgam.', image: require('../assets/stays/kashmir.jpg') },
  { to: placeOf('Leh Ladakh'), tag: 'High desert', line: 'High passes, old monasteries and the deep blue of Pangong Lake.', image: require('../assets/stays/leh.jpg') },
  { to: placeOf('Goa'), tag: 'Beaches', line: 'Golden sand, sunsets and seafood shacks by the sea.', image: require('../assets/stays/goa.jpg') },
  { to: placeOf('Shimla'), tag: 'Hills', line: 'Snowy ridges, the Mall Road and the toy train. Flights land in Chandigarh.', image: require('../assets/stays/shimla.jpg') },
  { to: placeOf('Spiti Valley'), tag: 'Hidden gem', line: 'Cliff-top monasteries and starry skies in a quiet cold desert.', image: require('../assets/stays/spiti.jpg') },
  { to: placeOf('Ziro Valley'), tag: 'Hidden gem', line: 'Apatani villages, rice fields and pine hills, far from the crowds.', image: require('../assets/stays/ziro.jpg') },
  { to: { ...placeOf('Shillong'), city: 'Meghalaya' }, where: 'Shillong · Meghalaya', tag: 'Hidden gem', line: 'Living root bridges, waterfalls and crystal-clear rivers.', image: require('../assets/stays/meghalaya.jpg') },
  { to: placeOf('Gokarna'), tag: 'Hidden gem', line: 'Quiet cliffside beaches like Om and Half Moon, without the Goa rush.', image: require('../assets/stays/gokarna.jpg') },
  { to: placeOf('Hampi'), tag: 'Hidden gem', line: 'Boulder hills, river coracles and the ruins of Vijayanagara.', image: require('../assets/stays/hampi.jpg') },
];
const spot = (code: string, city: string, name: string, country: string, countryCode: string): Place =>
  ({ code, kind: code.includes(',') ? 'city' : 'airport', city, name, country, countryCode });
const ABROAD: Escape[] = [
  { to: spot('HND,NRT', 'Japan', 'Tokyo · All airports', 'Japan', 'JP'), where: 'Tokyo · Japan', tag: 'Culture', line: 'Mount Fuji, temple towns and neon Tokyo nights.', image: require('../assets/stays/japan.jpg') },
  { to: spot('PBH', 'Bhutan', 'Paro', 'Bhutan', 'BT'), where: 'Paro · Bhutan', tag: 'Himalaya', line: 'The Tiger\'s Nest, mountain dzongs and quiet valleys.', image: require('../assets/stays/bhutan.jpg') },
  { to: spot('JTR', 'Santorini', 'Santorini', 'Greece', 'GR'), where: 'Oia · Greece', tag: 'Sea view', line: 'White villages on cliffs above the Aegean Sea.', image: require('../assets/stays/santorini.jpg') },
  { to: spot('NAP', 'Amalfi Coast', 'Naples', 'Italy', 'IT'), where: 'Positano · Italy', tag: 'Sea view', line: 'Pastel towns tumbling down to the Mediterranean. Fly to Naples.', image: require('../assets/stays/amalfi.jpg') },
  { to: spot('DBV', 'Dubrovnik', 'Dubrovnik', 'Croatia', 'HR'), where: 'Dubrovnik · Croatia', tag: 'Sea view', line: 'Old stone walls wrapped around a deep blue Adriatic bay.', image: require('../assets/stays/dubrovnik.jpg') },
  { to: spot('FAO', 'Algarve', 'Faro', 'Portugal', 'PT'), where: 'Lagos · Portugal', tag: 'Sea view', line: 'Golden sea cliffs, hidden coves and Atlantic sunsets.', image: require('../assets/stays/algarve.jpg') },
  { to: POPULAR_ABROAD[0], tag: 'Skylines', line: 'Desert skylines, souks and the world\'s tallest tower.', image: require('../assets/stays/dubai.jpg') },
  { to: POPULAR_ABROAD[3], tag: 'Temples', line: 'Lake temples, rice terraces and surf beaches.', image: require('../assets/stays/bali.jpg') },
  { to: POPULAR_ABROAD[4], tag: 'Islands', line: 'Turquoise lagoons and overwater villas.', image: require('../assets/stays/maldives.jpg') },
  { to: POPULAR_ABROAD[1], tag: 'City lights', line: 'Marina Bay lights, hawker food and garden domes.', image: require('../assets/stays/singapore.jpg') },
  { to: POPULAR_ABROAD[8], tag: 'Classic', line: 'Tower Bridge, museums and a walk along the Thames.', image: require('../assets/stays/london.jpg') },
];

interface Tour {
  id: string; title: string; to: Place; where: string; days: number; nights: number;
  about: string; best: string; group: string; plan: string[]; image: any;
}

/** Ready-made group trips. Prices come from tour partners, so none are shown yet. */
const TOURS: Tour[] = [
  {
    id: 'goa', title: 'Goa Beach Escape', to: placeOf('Goa'), where: 'Goa, India', days: 3, nights: 2,
    about: 'North Goa beaches by day, sunset at Chapora Fort and an evening in the old Latin Quarter.',
    best: 'Nov–Feb', group: '6–20', image: require('../assets/stays/goa.jpg'),
    plan: ['Arrive, Baga and Calangute beaches, beach shack dinner', 'Old Goa churches, Fontainhas walk, Chapora Fort sunset', 'Morning at Anjuna flea market, fly home'],
  },
  {
    id: 'jaipur', title: 'Royal Jaipur', to: placeOf('Jaipur'), where: 'Rajasthan, India', days: 3, nights: 2,
    about: 'Amber Fort, the City Palace and Hawa Mahal, with bazaar shopping and a Rajasthani thali night.',
    best: 'Oct–Mar', group: '6–25', image: require('../assets/stays/jaipur.jpg'),
    plan: ['Arrive, Hawa Mahal and Johari Bazaar', 'Amber Fort, Jal Mahal, City Palace and Jantar Mantar', 'Nahargarh sunrise, fly home'],
  },
  {
    id: 'manali', title: 'Manali Mountain Trail', to: placeOf('Manali'), where: 'Himachal Pradesh, India', days: 4, nights: 3,
    about: 'Old Manali cafés, Solang Valley snow and a day trip toward Atal Tunnel and Sissu.',
    best: 'Mar–Jun', group: '6–18', image: require('../assets/stays/manali.jpg'),
    plan: ['Fly to Kullu, drive to Manali, Mall Road', 'Solang Valley and snow activities', 'Atal Tunnel and Sissu day trip', 'Hadimba Temple, drive back and fly home'],
  },
  {
    id: 'coorg', title: 'Coorg Coffee Hills', to: placeOf('Coorg'), where: 'Karnataka, India', days: 3, nights: 2,
    about: 'A coffee estate stay with plantation walks, Abbey Falls and sunrise at Mandalpatti.',
    best: 'Oct–Mar', group: '6–20', image: require('../assets/stays/coorg.jpg'),
    plan: ['Drive in, estate stay, plantation walk', 'Mandalpatti sunrise, Abbey Falls, Raja\'s Seat', 'Golden Temple at Bylakuppe, head home'],
  },
  {
    id: 'dubai', title: 'Dubai City Lights', to: POPULAR_ABROAD[0], where: 'Dubai, UAE', days: 4, nights: 3,
    about: 'Burj Khalifa views, a desert safari with dinner and an evening at the old souks.',
    best: 'Nov–Mar', group: '6–20', image: require('../assets/stays/dubai.jpg'),
    plan: ['Arrive, Dubai Marina walk', 'Burj Khalifa, Dubai Mall and the fountain show', 'Desert safari with dinner', 'Gold and Spice Souks by abra, fly home'],
  },
  {
    id: 'bali', title: 'Bali Temples & Terraces', to: POPULAR_ABROAD[3], where: 'Bali, Indonesia', days: 5, nights: 4,
    about: 'Ubud rice terraces, the lake temple at Bratan and sunset at Uluwatu cliffs.',
    best: 'Apr–Oct', group: '6–16', image: require('../assets/stays/bali.jpg'),
    plan: ['Arrive, Seminyak beach', 'Ubud, Tegallalang rice terraces', 'Ulun Danu Bratan lake temple', 'Uluwatu cliffs and Kecak dance at sunset', 'Free morning, fly home'],
  },
  {
    id: 'maldives', title: 'Maldives Island Break', to: POPULAR_ABROAD[4], where: 'Maldives', days: 4, nights: 3,
    about: 'Lagoon snorkelling, a sandbank picnic and a sunset dolphin cruise.',
    best: 'Nov–Apr', group: '4–12', image: require('../assets/stays/maldives.jpg'),
    plan: ['Arrive in Malé, speedboat to the island', 'Snorkelling and a sandbank picnic', 'Sunset dolphin cruise', 'Speedboat back, fly home'],
  },
];
const TOUR_W = 250;

/** Group travel: who's going, and how many. */
const GROUP_KINDS = ['Friends', 'Family', 'Colleagues', 'Wedding', 'School trip'];
const LIVE_FARES_UP_TO = 9;
const GROUP_MAX = 40;

const SKY = ['#5DB9F6', '#6AB6F5', '#86BEF6', '#B9D9FA', '#E6F1FD', '#FFFFFF'];
const SKY_STOPS = [0, 0.25, 0.5, 0.72, 0.88, 1];

const FLIGHT_CLASSES = ['Economy', 'Premium economy', 'Business', 'First'];
const CABINS: Cabin[] = ['economy', 'premium', 'business', 'first'];
const TRAIN_CLASSES = ['Sleeper', '3A', '2A', '1A', 'Chair car'];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dateParts = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return { weekday: WEEKDAYS[new Date(y, m - 1, d).getDay()], date: d, month: MONTHS[m - 1] };
};
const dayLabel = (day: string) => { const p = dateParts(day); return `${p.weekday}, ${p.date} ${p.month}`; };


const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

type Sheet = null | 'from' | 'to' | 'date' | 'who' | 'soon' | 'group' | 'groupSoon' | 'tour';
interface Group { kind: string; size: number }

export default function TravelScreen({ navigation, route }: any) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const [mode, setMode] = useState<Mode>('flights');
  // Empty until the traveller picks: nothing is assumed about where they are.
  const [from, setFrom] = useState<Place | null>(null);
  const [to, setTo] = useState<Place | null>(null);
  // Opened from a Home card: start with that place as the destination.
  const asked: Place | undefined = route?.params?.to;
  useEffect(() => {
    if (asked) setTo(asked);
  }, [asked]);
  const [date, setDate] = useState(() => addDays(toDay(new Date()), 1));
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [flightClass, setFlightClass] = useState(FLIGHT_CLASSES[0]);
  const [trainClass, setTrainClass] = useState(TRAIN_CLASSES[1]);
  const [saved, setSaved] = useState<string[]>([]);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [group, setGroup] = useState<Group | null>(null);
  const [tour, setTour] = useState<Tour | null>(null);
  const tourX = useRef(new Animated.Value(0)).current;
  const [draft, setDraft] = useState<Group>({ kind: GROUP_KINDS[0], size: 6 });

  const m = MODES[mode];
  const travellers = group && mode === 'flights' ? group.size : adults + children;
  const who = mode === 'flights'
    ? group ? `${group.kind} · ${plural(group.size, 'traveller')}` : `${plural(travellers, 'Traveller')} · ${flightClass}`
    : mode === 'trains'
    ? `${plural(travellers, 'Passenger')} · ${trainClass}`
    : plural(travellers, 'Seat');

  // A place that this mode doesn't reach becomes the same city in India, or is cleared.
  const fit = (p: Place | null, next: Mode): Place | null => {
    if (!p) return null;
    const known = CITIES.find((c) => c.name === p.city);
    if (known && reaches(india(known), next)) return india(known);
    return reaches(p, next) ? p : null;
  };
  const pickMode = (next: Mode) => {
    setMode(next);
    setFrom(fit(from, next));
    setTo(fit(to, next));
  };

  const search = () => {
    if (!from) { setSheet('from'); return; }
    if (!to) { setSheet('to'); return; }
    if (from.city === to.city && from.code === to.code) {
      Alert.alert('Same place twice', 'Pick where you are going.');
      return;
    }
    if (mode !== 'flights') { setSheet('soon'); return; }
    // Airlines price ten or more seats on request, not online.
    if (group && group.size > LIVE_FARES_UP_TO) { setSheet('groupSoon'); return; }
    navigation.navigate('FlightResults', {
      from, to, group,
      search: {
        from: from.code, to: to.code, date,
        adults: group ? group.size : adults,
        ...(!group && children ? { children } : {}),
        cabin: CABINS[FLIGHT_CLASSES.indexOf(flightClass)],
      },
    });
  };

  const swap = () => { setFrom(to); setTo(from); spin(); };

  // ─── Motion: artwork cross-fades between modes, the vehicle floats on its trail ─

  const fades = useRef(MODE_KEYS.map((k) => new Animated.Value(k === 'flights' ? 1 : 0))).current;
  useEffect(() => {
    Animated.parallel(MODE_KEYS.map((k, i) => Animated.timing(fades[i], {
      toValue: k === mode ? 1 : 0, duration: 450, easing: Easing.out(Easing.quad), useNativeDriver: true,
    }))).start();
  }, [mode, fades]);

  const drift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(drift, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(drift, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [drift]);

  const turn = useRef(new Animated.Value(0)).current;
  const spin = () => {
    turn.setValue(0);
    Animated.timing(turn, { toValue: 1, duration: 380, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }).start();
  };

  const scrollY = useRef(new Animated.Value(0)).current;
  const artW = width * 0.66;
  const artH = artW * (990 / 780);

  // ─── Pieces ──────────────────────────────────────────────────────────────────

  /** Flights show the airport code, or the city when it means all its airports. */
  const big = (p: Place) => (mode === 'flights' && p.code && !p.code.includes(',') ? p.code : p.city);
  const small = (p: Place) => {
    if (mode !== 'flights') return p.countryCode === 'IN' ? p.name : p.country;
    if (p.code.includes(',')) return p.countryCode === 'IN' ? 'All airports' : `All airports · ${p.country}`;
    return p.countryCode === 'IN' ? p.city : `${p.city}, ${p.country}`;
  };

  const place = (label: string, p: Place | null, onPress: () => void) => (
    <TouchableOpacity
      style={styles.place}
      onPress={onPress}
      accessibilityLabel={p ? `${label}: ${p.city}. Change` : `${label}: choose a place`}
    >
      <Text style={styles.fieldLabel}>{label}</Text>
      {p ? (
        <>
          <Text style={styles.placeCode} numberOfLines={1} adjustsFontSizeToFit>{big(p)}</Text>
          <Text style={styles.placeName} numberOfLines={1}>{small(p)}</Text>
        </>
      ) : (
        <>
          <Text style={[styles.placeCode, styles.placeEmpty]} numberOfLines={1}>{label === 'From' ? 'Where from?' : 'Where to?'}</Text>
          <Text style={styles.placeName} numberOfLines={1}>{mode === 'flights' ? 'City or airport' : 'City'}</Text>
        </>
      )}
    </TouchableOpacity>
  );

  /** Group tours: the card in the middle is full size, its neighbours sit back. */
  const sidePad = (width - TOUR_W) / 2;
  const tours = (
    <Animated.ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={TOUR_W}
      decelerationRate="fast"
      contentContainerStyle={[styles.tours, { paddingHorizontal: sidePad }]}
      onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: tourX } } }], { useNativeDriver: true })}
      scrollEventThrottle={16}
    >
      {TOURS.map((tr, i) => {
        const at = [(i - 1) * TOUR_W, i * TOUR_W, (i + 1) * TOUR_W];
        const scale = tourX.interpolate({ inputRange: at, outputRange: [0.84, 1, 0.84], extrapolate: 'clamp' });
        const lift = tourX.interpolate({ inputRange: at, outputRange: [18, 0, 18], extrapolate: 'clamp' });
        const fade = tourX.interpolate({ inputRange: at, outputRange: [0.75, 1, 0.75], extrapolate: 'clamp' });
        return (
          <Animated.View key={tr.id} style={[styles.tourSlot, { opacity: fade, transform: [{ translateY: lift }, { scale }] }]}>
            <Pressable style={styles.tour} onPress={() => { setTour(tr); setSheet('tour'); }} accessibilityLabel={`${tr.title}, ${tr.days} days ${tr.nights} nights`}>
              <View style={styles.tourPhotoBox}>
                <Image source={tr.image} style={styles.tourPhoto} />
                <View style={styles.tourStay}>
                  <Text style={styles.tourStayText}>{tr.days}D · {tr.nights}N</Text>
                </View>
              </View>
              <Text style={styles.tourTitle} numberOfLines={1}>{tr.title}</Text>
              <View style={styles.tourWhere}>
                <MaterialDesignIcons name="map-marker" size={14} color={T.ink} />
                <Text style={styles.tourWhereText} numberOfLines={1}>{tr.where}</Text>
              </View>
              <Text style={styles.tourLabel}>Description</Text>
              <Text style={styles.tourAbout} numberOfLines={3}>{tr.about}</Text>
              <View style={styles.tourStats}>
                {[['Duration', `${tr.days}D ${tr.nights}N`], ['Best time', tr.best], ['Group', tr.group]].map(([k, v]) => (
                  <View key={k} style={styles.tourStat}>
                    <Text style={styles.tourStatKey}>{k}</Text>
                    <Text style={styles.tourStatValue}>{v}</Text>
                  </View>
                ))}
              </View>
              <View style={styles.tourFoot}>
                <View>
                  <Text style={styles.tourPriceKey}>Group price</Text>
                  <Text style={styles.tourPrice}>On request</Text>
                </View>
                <View style={styles.tourGo}>
                  <MaterialDesignIcons name="airplane" size={20} color="#FFFFFF" />
                </View>
              </View>
            </Pressable>
          </Animated.View>
        );
      })}
    </Animated.ScrollView>
  );

  /** Round place photos, like stories: a quick way to set where you are going. */
  const stories = (list: Escape[]) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stories}>
      {list.map((e) => {
        const on = to?.city === e.to.city;
        return (
          <TouchableOpacity key={e.to.city} style={styles.story} onPress={() => setTo(e.to)} accessibilityLabel={`Go to ${e.to.city}`}>
            <View style={[styles.storyRing, on && styles.storyRingOn]}>
              <Image source={e.image} style={styles.storyImage} />
            </View>
            <Text style={[styles.storyName, on && styles.storyNameOn]} numberOfLines={1}>{e.to.city}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );

  const escapes = ESCAPES.filter((e) => e.to.city !== from?.city && reaches(e.to, mode));
  const abroadEscapes = ABROAD.filter((e) => e.to.city !== from?.city);

  return (
    <View style={styles.container}>
      <FocusedStatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Home's sky, moving with the page */}
      <Animated.View
        style={[styles.sky, {
          height: insets.top + 560,
          transform: [{ translateY: scrollY.interpolate({ inputRange: [-200, 0, 10000], outputRange: [0, 0, -10000], extrapolate: 'clamp' }) }],
        }]}
        pointerEvents="none"
      >
        <LinearGradient colors={SKY} locations={SKY_STOPS} style={StyleSheet.absoluteFill} />
      </Animated.View>

      {/* Artwork sits behind the page and drifts up slower than it scrolls */}
      <Animated.View
        style={[styles.art, {
          top: insets.top + 36, width: artW, height: artH,
          transform: [{ translateY: scrollY.interpolate({ inputRange: [-200, 0, 600], outputRange: [60, 0, -240], extrapolate: 'clamp' }) }],
        }]}
        pointerEvents="none"
      >
        {MODE_KEYS.map((k, i) => (
          <Animated.Image key={k} source={MODES[k].art} style={[styles.artImage, { opacity: fades[i] }]} resizeMode="contain" />
        ))}
      </Animated.View>

      <Animated.ScrollView
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: insets.top, paddingBottom: insets.bottom + 120 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.top}>
          <TouchableOpacity style={styles.round} onPress={() => navigation.goBack()} accessibilityLabel="Back">
            <Feather name="arrow-left" size={20} color={T.ink} />
          </TouchableOpacity>
        </View>

        {/* Headline */}
        <View style={styles.hero}>
          <View style={styles.trail} pointerEvents="none">
            <View style={styles.trailArc} />
            <Animated.View
              style={[styles.vehicle, {
                transform: [
                  { translateY: drift.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) },
                  { translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [0, 4] }) },
                  { rotate: mode === 'flights' ? '-18deg' : '0deg' },
                ],
              }]}
            >
              <MaterialDesignIcons name={m.icon as any} size={34} color={T.charcoal} />
            </Animated.View>
          </View>
          <Text style={styles.headline}>Smart</Text>
          <View style={styles.headlineRow}>
            <Text style={styles.headline}>Travel </Text>
            <View style={styles.mark}><Text style={styles.headline}>{m.word}</Text></View>
          </View>
          <Text style={styles.headline}>Booking</Text>
          <Text style={styles.lede}>Flights across the world, buses and trains across India, in one place.</Text>
        </View>

        {/* Modes */}
        <View style={styles.modes}>
          {MODE_KEYS.map((k) => {
            const on = k === mode;
            return (
              <TouchableOpacity
                key={k}
                style={[styles.mode, on && styles.modeOn]}
                onPress={() => pickMode(k)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
              >
                <View style={[styles.modeIcon, on && styles.modeIconOn]}>
                  <MaterialDesignIcons name={MODES[k].icon as any} size={15} color={on ? T.ink : T.charcoal} />
                </View>
                <Text style={[styles.modeText, on && styles.modeTextOn]}>{MODES[k].label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Search card */}
        <View style={styles.card}>
          <View style={styles.route}>
            {place('From', from, () => setSheet('from'))}
            <View style={styles.routeMid}>
              <View style={styles.routeLine} />
              <Animated.View style={{ transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }}>
                <TouchableOpacity style={styles.swap} onPress={swap} accessibilityLabel="Swap from and to">
                  <MaterialDesignIcons name="swap-horizontal" size={20} color={T.ink} />
                </TouchableOpacity>
              </Animated.View>
            </View>
            <View style={styles.placeRight}>{place('To', to, () => setSheet('to'))}</View>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <TouchableOpacity style={styles.field} onPress={() => setSheet('date')} accessibilityLabel={`Date: ${dayLabel(date)}. Change`}>
              <Text style={styles.fieldLabel}>{mode === 'flights' ? 'Departure' : 'Journey date'}</Text>
              <View style={styles.fieldValue}>
                <Feather name="calendar" size={15} color={T.muted} />
                <Text style={styles.fieldText}>{dayLabel(date)}</Text>
              </View>
            </TouchableOpacity>
            <View style={styles.rowDivider} />
            <TouchableOpacity style={styles.field} onPress={() => { if (group && mode === 'flights') { setDraft(group); setSheet('group'); } else setSheet('who'); }} accessibilityLabel={`${who}. Change`}>
              <Text style={styles.fieldLabel}>{mode === 'buses' ? 'Seats' : 'Travellers'}</Text>
              <View style={styles.fieldValue}>
                <Feather name="users" size={15} color={T.muted} />
                <Text style={styles.fieldText} numberOfLines={1}>{who}</Text>
              </View>
            </TouchableOpacity>
          </View>
        </View>

        {/* Group travel */}
        {mode === 'flights' && (
          <TouchableOpacity style={styles.group} activeOpacity={0.9} onPress={() => { setDraft(group ?? draft); setSheet('group'); }}>
            <View style={styles.faces}>
              {['account', 'account-outline', 'account'].map((icon, i) => (
                <View key={i} style={[styles.face, i > 0 && styles.faceOverlap, i === 1 && styles.faceMid]}>
                  <MaterialDesignIcons name={icon as any} size={18} color={i === 1 ? '#FFFFFF' : T.ink} />
                </View>
              ))}
            </View>
            <View style={styles.groupText}>
              <Text style={styles.groupTitle}>{group ? `${group.kind} trip · ${group.size} travellers` : 'Group travel'}</Text>
              <Text style={styles.groupSub} numberOfLines={1}>
                {group ? 'Tap to change or travel solo' : 'Friends, family or a team: fly together'}
              </Text>
            </View>
            <Feather name="chevron-right" size={20} color={T.muted} />
          </TouchableOpacity>
        )}

        {/* Group tours */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>Group tours</Text>
          <Text style={styles.sectionSub}>Ready-made trips for friends, family and teams</Text>
        </View>
        {tours}

        {/* Escapes */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>{from ? `Escapes from ${from.city}` : 'Popular escapes'}</Text>
        </View>
        {stories(mode === 'flights' ? [...escapes, ...abroadEscapes] : escapes)}
        <EscapeStack
          key={`in-${mode}-${from?.city ?? ''}`}
          list={escapes}
          action={mode === 'flights' ? 'Fly here' : 'Go here'}
          chosen={to?.city}
          saved={saved}
          onPick={setTo}
          onSave={(k) => setSaved((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]))}
        />
        {mode === 'flights' && (
          <>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Go international</Text>
            </View>
            <EscapeStack
              key={`abroad-${from?.city ?? ''}`}
              list={abroadEscapes}
              action="Fly here"
              chosen={to?.city}
              saved={saved}
              onPick={setTo}
              onSave={(k) => setSaved((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]))}
            />
          </>
        )}
      </Animated.ScrollView>

      {/* Keeps scrolled text from running under the clock */}
      <Animated.View
        style={[styles.statusCover, {
          height: insets.top,
          opacity: scrollY.interpolate({ inputRange: [0, 240], outputRange: [0, 1], extrapolate: 'clamp' }),
        }]}
        pointerEvents="none"
      />

      {/* Search */}
      <View style={[styles.cta, { bottom: insets.bottom + 18 }]}>
        <TouchableOpacity
          style={styles.ctaButton}
          activeOpacity={0.9}
          onPress={search}
          accessibilityLabel={from && to ? `${m.button} from ${from.city} to ${to.city} on ${dayLabel(date)}` : m.button}
        >
          <View style={styles.ctaIcon}><MaterialDesignIcons name={m.icon as any} size={22} color={T.ink} /></View>
          <Text style={styles.ctaText}>{m.button}</Text>
          <View style={styles.chevrons}>
            <Feather name="chevron-right" size={18} color="rgba(31,35,51,0.25)" />
            <Feather name="chevron-right" size={18} color="rgba(31,35,51,0.5)" style={styles.chevron} />
            <Feather name="chevron-right" size={18} color={T.ink} style={styles.chevron} />
          </View>
        </TouchableOpacity>
      </View>

      {/* Sheets */}
      <BottomSheet visible={sheet === 'from' || sheet === 'to'} onClose={() => setSheet(null)} tall>
        <PlacePicker
          title={sheet === 'from' ? 'Travelling from' : 'Going to'}
          mode={mode}
          current={sheet === 'from' ? from : to}
          other={sheet === 'from' ? to : from}
          onPick={(p) => { if (sheet === 'from') setFrom(p); else setTo(p); setSheet(null); }}
        />
      </BottomSheet>

      <BottomSheet visible={sheet === 'date'} onClose={() => setSheet(null)}>
        <Text style={styles.sheetTitle}>{mode === 'flights' ? 'Departure date' : 'Journey date'}</Text>
        <DateStrip value={date} onPick={(d) => { setDate(d); setSheet(null); }} />
      </BottomSheet>

      <BottomSheet visible={sheet === 'who'} onClose={() => setSheet(null)}>
        <Text style={styles.sheetTitle}>{mode === 'buses' ? 'Seats' : 'Travellers'}</Text>
        <Stepper
          label={mode === 'buses' ? 'Seats' : 'Adults'}
          note={mode === 'buses' ? undefined : '12 years and above'}
          value={adults}
          min={1}
          max={9 - children}
          onChange={setAdults}
        />
        {mode !== 'buses' && (
          <Stepper label="Children" note="2 to 11 years" value={children} min={0} max={9 - adults} onChange={setChildren} />
        )}
        {mode !== 'buses' && (
          <>
            <Text style={styles.sheetSub}>Class</Text>
            <View style={styles.classes}>
              {(mode === 'flights' ? FLIGHT_CLASSES : TRAIN_CLASSES).map((c) => {
                const on = c === (mode === 'flights' ? flightClass : trainClass);
                return (
                  <TouchableOpacity
                    key={c}
                    style={[styles.classChip, on && styles.classChipOn]}
                    onPress={() => (mode === 'flights' ? setFlightClass(c) : setTrainClass(c))}
                  >
                    <Text style={[styles.classText, on && styles.classTextOn]}>{c}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        )}
        <TouchableOpacity style={styles.sheetButton} onPress={() => setSheet(null)}>
          <Text style={styles.sheetButtonText}>Done</Text>
        </TouchableOpacity>
      </BottomSheet>

      <BottomSheet visible={sheet === 'group'} onClose={() => setSheet(null)}>
        <Text style={styles.sheetTitle}>Group travel</Text>
        <Text style={styles.sheetSub}>Who's going?</Text>
        <View style={styles.classes}>
          {GROUP_KINDS.map((k) => (
            <TouchableOpacity key={k} style={[styles.classChip, draft.kind === k && styles.classChipOn]} onPress={() => setDraft({ ...draft, kind: k })}>
              <Text style={[styles.classText, draft.kind === k && styles.classTextOn]}>{k}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Stepper
          label="Travellers"
          note={draft.size > LIVE_FARES_UP_TO ? 'Group fare on request' : 'Live fares for the whole group'}
          value={draft.size}
          min={2}
          max={GROUP_MAX}
          onChange={(size) => setDraft({ ...draft, size })}
        />
        <Text style={styles.groupNote}>
          {draft.size > LIVE_FARES_UP_TO
            ? `Airlines price groups of 10 or more on request. We'll show your trip and open group requests soon.`
            : 'You will see live fares for all seats together, and the price per person.'}
        </Text>
        <TouchableOpacity style={styles.sheetButton} onPress={() => { setGroup(draft); setSheet(null); }}>
          <Text style={styles.sheetButtonText}>Travel as a group</Text>
        </TouchableOpacity>
        {!!group && (
          <TouchableOpacity style={styles.soloLink} onPress={() => { setGroup(null); setSheet(null); }}>
            <Text style={styles.soloText}>Travel solo instead</Text>
          </TouchableOpacity>
        )}
      </BottomSheet>

      <BottomSheet visible={sheet === 'groupSoon'} onClose={() => setSheet(null)}>
        <View style={styles.soonIcon}><MaterialDesignIcons name="account-group" size={28} color={T.ink} /></View>
        <Text style={styles.soonTitle}>Group requests open soon</Text>
        <View style={styles.summary}>
          <Text style={styles.summaryRoute}>{from?.city}  →  {to?.city}</Text>
          <Text style={styles.summaryMeta}>{dayLabel(date)} · {group?.kind} · {group ? plural(group.size, 'traveller') : ''}</Text>
        </View>
        <Text style={styles.soonBody}>
          Airlines quote groups of 10 or more on request, often cheaper than single seats. For now, search with 9 or fewer to see live fares.
        </Text>
        <TouchableOpacity style={styles.sheetButton} onPress={() => setSheet(null)}>
          <Text style={styles.sheetButtonText}>Got it</Text>
        </TouchableOpacity>
      </BottomSheet>

      <BottomSheet visible={sheet === 'tour'} onClose={() => setSheet(null)} tall>
        {!!tour && (
          <ScrollView showsVerticalScrollIndicator={false}>
            <Image source={tour.image} style={styles.tourSheetPhoto} />
            <Text style={styles.sheetTitle}>{tour.title}</Text>
            <Text style={styles.tourSheetMeta}>{tour.where} · {tour.days} days, {tour.nights} nights · groups of {tour.group}</Text>
            <Text style={styles.tourAboutWide}>{tour.about}</Text>
            <Text style={styles.sheetSub}>Day by day</Text>
            {tour.plan.map((step, i) => (
              <View key={i} style={styles.day}>
                <View style={styles.dayBadge}><Text style={styles.dayBadgeText}>{i + 1}</Text></View>
                <Text style={styles.dayText}>{step}</Text>
              </View>
            ))}
            <View style={styles.summary}>
              <Text style={styles.summaryMeta}>Group prices come from tour partners and open soon. You can already check live flight fares for your group.</Text>
            </View>
            <TouchableOpacity
              style={styles.sheetButton}
              onPress={() => {
                if (mode !== 'flights') pickMode('flights');
                setTo(tour.to);
                if (!group) setDraft({ kind: GROUP_KINDS[0], size: 6 });
                setSheet(group ? null : 'group');
              }}
            >
              <Text style={styles.sheetButtonText}>Check flights for the group</Text>
            </TouchableOpacity>
          </ScrollView>
        )}
      </BottomSheet>

      <BottomSheet visible={sheet === 'soon'} onClose={() => setSheet(null)}>
        <View style={styles.soonIcon}><MaterialDesignIcons name={m.icon as any} size={28} color={T.ink} /></View>
        <Text style={styles.soonTitle}>{m.word} booking opens soon</Text>
        <View style={styles.summary}>
          <Text style={styles.summaryRoute}>{from?.city}  →  {to?.city}</Text>
          <Text style={styles.summaryMeta}>{dayLabel(date)} · {who}</Text>
        </View>
        <Text style={styles.soonBody}>
          We're connecting Nexor to {mode === 'buses' ? 'bus operators' : 'Indian Railways partners'} so
          you can see live fares and book right here. Your search is ready for when it opens.
        </Text>
        <TouchableOpacity style={styles.sheetButton} onPress={() => setSheet(null)}>
          <Text style={styles.sheetButtonText}>Got it</Text>
        </TouchableOpacity>
      </BottomSheet>
    </View>
  );
}

// ─── Small parts ───────────────────────────────────────────────────────────────

/**
 * Flights: type any city or airport in the world. Buses and trains: Indian
 * cities, or whatever the user types.
 */
function PlacePicker({ title, mode, current, other, onPick }: {
  title: string; mode: Mode; current: Place | null; other: Place | null; onPick: (p: Place) => void;
}) {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Place[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const q = query.trim();

  useEffect(() => {
    if (mode !== 'flights' || q.length < 2) { setFound(null); setBusy(false); return; }
    let live = true;
    setBusy(true);
    const wait = setTimeout(() => {
      findPlaces(q)
        .then((list) => { if (live) { setFound(list); setFailed(false); } })
        .catch(() => { if (live) setFailed(true); })
        .finally(() => { if (live) setBusy(false); });
    }, 250);
    return () => { live = false; clearTimeout(wait); };
  }, [q, mode]);

  const same = (p: Place) => !!other && p.city === other.city && p.code === other.code;

  type Row = { header: string } | { place: Place; typed?: boolean };
  const rows: Row[] = [];
  if (mode === 'flights') {
    if (q.length >= 2) {
      (found ?? []).filter((p) => !same(p)).forEach((place) => rows.push({ place }));
    } else {
      rows.push({ header: 'Popular in India' });
      CITIES.filter((c) => c.code).slice(0, 10).map(india).filter((p) => !same(p)).forEach((place) => rows.push({ place }));
      rows.push({ header: 'International' });
      POPULAR_ABROAD.filter((p) => !same(p)).forEach((place) => rows.push({ place }));
    }
  } else {
    const low = q.toLowerCase();
    const list = CITIES.filter((c) => c.serves.includes(mode) && c.name !== other?.city
      && `${c.name} ${c.state}`.toLowerCase().includes(low)).map(india);
    list.forEach((place) => rows.push({ place }));
    if (q.length >= 2 && !list.some((p) => p.city.toLowerCase() === low)) {
      const name = q.replace(/\b\w/g, (ch) => ch.toUpperCase());
      rows.push({ place: { code: '', kind: 'city', city: name, name: 'India', country: 'India', countryCode: 'IN' }, typed: true });
    }
  }

  return (
    <>
      <Text style={styles.sheetTitle}>{title}</Text>
      <View style={styles.sheetSearch}>
        <Feather name="search" size={17} color={T.faint} />
        <TextInput
          style={styles.sheetInput}
          placeholder={mode === 'flights' ? 'Any city or airport in the world' : 'Search or type a city'}
          placeholderTextColor={T.faint}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          autoFocus
        />
        {busy && <CustomLoader size={22} />}
      </View>
      {failed && <Text style={styles.pickerNote}>Couldn't search places. Check your connection.</Text>}
      {mode === 'flights' && q.length >= 2 && found && !found.length && !busy && (
        <Text style={styles.pickerNote}>No airports match “{q}”. Try the city's name.</Text>
      )}
      <FlatList
        data={rows}
        keyExtractor={(r, i) => ('header' in r ? `h${r.header}` : `${r.place.code}|${r.place.city}|${i}`)}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item: r }) => {
          if ('header' in r) return <Text style={styles.pickerHeader}>{r.header}</Text>;
          const p = r.place;
          const on = !!current && p.city === current.city && p.code === current.code;
          const abroadPlace = p.countryCode !== 'IN';
          return (
            <TouchableOpacity style={styles.cityRow} onPress={() => onPick(p)}>
              <View style={styles.cityIcon}>
                <MaterialDesignIcons
                  name={r.typed ? 'pencil-outline' : mode === 'flights' ? (p.kind === 'city' ? 'city-variant-outline' : 'airplane') : 'map-marker-outline'}
                  size={18}
                  color={T.ink}
                />
              </View>
              <View style={styles.cityText}>
                <Text style={styles.cityName} numberOfLines={1}>{r.typed ? `Use “${p.city}”` : p.city}</Text>
                <Text style={styles.cityState} numberOfLines={1}>
                  {r.typed ? 'Not in our list yet: we will search for it'
                    : mode === 'flights'
                    ? (p.kind === 'city' && p.code.includes(',') ? 'All airports' : p.name) + (abroadPlace ? ` · ${p.country}` : '')
                    : p.name}
                </Text>
              </View>
              {mode === 'flights' && !!p.code && (
                <Text style={styles.cityCode} numberOfLines={1}>{p.code.split(',').slice(0, 2).join(' ')}{p.code.split(',').length > 2 ? '…' : ''}</Text>
              )}
              {on && <Feather name="check" size={18} color={T.ink} style={styles.cityCheck} />}
            </TouchableOpacity>
          );
        }}
      />
    </>
  );
}

function BottomSheet({ visible, onClose, tall, children }: {
  visible: boolean; onClose: () => void; tall?: boolean; children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, tall && styles.sheetTall, { paddingBottom: insets.bottom + 20 }]}>
        <View style={styles.grabber} />
        {children}
      </View>
    </Modal>
  );
}

function DateStrip({ value, onPick }: { value: string; onPick: (day: string) => void }) {
  const today = toDay(new Date());
  const days = useMemo(() => Array.from({ length: 60 }, (_, i) => addDays(today, i)), [today]);
  const start = Math.max(0, days.indexOf(value) - 1);
  return (
    <FlatList
      horizontal
      data={days}
      keyExtractor={(d) => d}
      initialScrollIndex={start}
      getItemLayout={(_, i) => ({ length: 72, offset: 22 + 72 * i, index: i })}
      showsHorizontalScrollIndicator={false}
      style={styles.dateList}
      contentContainerStyle={styles.dates}
      renderItem={({ item }) => {
        const p = dateParts(item);
        const on = item === value;
        return (
          <TouchableOpacity style={[styles.date, on && styles.dateOn]} onPress={() => onPick(item)} accessibilityLabel={dayLabel(item)}>
            <Text style={[styles.dateWeek, on && styles.dateTextOn]}>{item === today ? 'Today' : p.weekday}</Text>
            <Text style={[styles.dateNum, on && styles.dateTextOn]}>{p.date}</Text>
            <Text style={[styles.dateMonth, on && styles.dateTextOn]}>{p.month}</Text>
          </TouchableOpacity>
        );
      }}
    />
  );
}

function Stepper({ label, note, value, min, max, onChange }: {
  label: string; note?: string; value: number; min: number; max: number; onChange: (n: number) => void;
}) {
  return (
    <View style={styles.stepRow}>
      <View style={styles.stepText}>
        <Text style={styles.stepLabel}>{label}</Text>
        {!!note && <Text style={styles.stepNote}>{note}</Text>}
      </View>
      <TouchableOpacity
        style={[styles.stepButton, value <= min && styles.stepOff]}
        disabled={value <= min}
        onPress={() => onChange(value - 1)}
        accessibilityLabel={`Fewer ${label.toLowerCase()}`}
      >
        <Feather name="minus" size={16} color={T.ink} />
      </TouchableOpacity>
      <Text style={styles.stepValue}>{value}</Text>
      <TouchableOpacity
        style={[styles.stepButton, value >= max && styles.stepOff]}
        disabled={value >= max}
        onPress={() => onChange(value + 1)}
        accessibilityLabel={`More ${label.toLowerCase()}`}
      >
        <Feather name="plus" size={16} color={T.ink} />
      </TouchableOpacity>
    </View>
  );
}


/**
 * Places as a stack of cards. Swipe the top one left or right and it flies off,
 * then slides in at the back of the stack.
 */
function EscapeStack({ list, action, chosen, saved, onPick, onSave }: {
  list: Escape[];
  action: string;
  chosen?: string;
  saved: string[];
  onPick: (p: Place) => void;
  onSave: (key: string) => void;
}) {
  const { width } = useWindowDimensions();
  const cardW = Math.min(width - 64, 360);
  const cardH = Math.round(cardW * 1.3);
  const [top, setTop] = useState(0);
  const pan = useRef(new Animated.ValueXY()).current;
  const back = useRef(new Animated.Value(1)).current;
  const busy = useRef(false);
  const count = list.length;

  const fly = (dir: number, vy = 0) => {
    busy.current = true;
    Animated.timing(pan, {
      toValue: { x: dir * (width + 80), y: vy * 60 },
      duration: 230,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start(() => {
      setTop((i) => (i + 1) % Math.max(count, 1));
      pan.setValue({ x: 0, y: 0 });
      back.setValue(0);
      Animated.timing(back, { toValue: 1, duration: 260, useNativeDriver: false }).start();
      busy.current = false;
    });
  };

  const responder = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => !busy.current && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) => pan.setValue({ x: g.dx, y: g.dy * 0.25 }),
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) > 100 || Math.abs(g.vx) > 0.8) fly(g.dx > 0 ? 1 : -1, g.vy);
      else Animated.spring(pan, { toValue: { x: 0, y: 0 }, friction: 6, useNativeDriver: false }).start();
    },
    onPanResponderTerminate: () => Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start(),
  })).current;

  if (!count) return null;

  // How far the top card has travelled: the cards behind move up as it goes.
  const progress = pan.x.interpolate({ inputRange: [-width, 0, width], outputRange: [1, 0, 1], extrapolate: 'clamp' });
  const depths = Math.min(3, count);
  const LAYOUT = [
    { rotate: 0, x: 0, y: 0, scale: 1 },
    { rotate: 6, x: 24, y: 14, scale: 0.95 },
    { rotate: -6, x: -24, y: 28, scale: 0.9 },
  ];
  const step = (d: number, k: 'rotate' | 'x' | 'y' | 'scale') =>
    progress.interpolate({ inputRange: [0, 1], outputRange: [LAYOUT[d][k], LAYOUT[Math.max(d - 1, 0)][k]] });

  const cards = Array.from({ length: depths }, (_, d) => d).reverse().map((d) => {
    const e = list[(top + d) % count];
    const key = e.to.city;
    const liked = saved.includes(key);
    const on = chosen === key;
    const isTop = d === 0;
    const motion = isTop
      ? {
          transform: [
            { translateX: pan.x },
            { translateY: pan.y },
            { rotate: pan.x.interpolate({ inputRange: [-width, 0, width], outputRange: ['-14deg', '0deg', '14deg'] }) },
          ],
        }
      : {
          opacity: d === depths - 1 && count > 2 ? back : 1,
          transform: [
            { translateX: step(d, 'x') },
            { translateY: step(d, 'y') },
            { rotate: step(d, 'rotate').interpolate({ inputRange: [-10, 10], outputRange: ['-10deg', '10deg'] }) },
            { scale: step(d, 'scale') },
          ],
        };
    return (
      <Animated.View
        key={key}
        style={[styles.escCard, { width: cardW, height: cardH }, motion]}
        {...(isTop ? responder.panHandlers : {})}
        pointerEvents={isTop ? 'auto' : 'none'}
      >
        <View style={styles.escClip}>
          <Image source={e.image} style={styles.cardPhoto} resizeMode="cover" />
          <LinearGradient
            colors={['rgba(20,24,36,0.25)', 'rgba(20,24,36,0)', 'rgba(20,24,36,0.15)', 'rgba(20,24,36,0.85)']}
            locations={[0, 0.25, 0.5, 1]}
            style={styles.cardShade}
          />
          <View style={styles.cardTop}>
            <View style={styles.cardTag}><Text style={styles.cardTagText}>{e.tag}</Text></View>
            <TouchableOpacity
              style={styles.cardHeart}
              onPress={() => onSave(key)}
              accessibilityLabel={liked ? `Remove ${key} from saved` : `Save ${key}`}
            >
              <MaterialDesignIcons name={liked ? 'heart' : 'heart-outline'} size={20} color={liked ? '#E5484D' : T.ink} />
            </TouchableOpacity>
          </View>
          <View style={styles.cardBottom}>
            <View style={styles.cardNameRow}>
              <Text style={styles.cardName} numberOfLines={1}>{key}</Text>
              <MaterialDesignIcons name="check-decagram" size={20} color="#FFFFFF" />
            </View>
            <Text style={styles.cardWhere} numberOfLines={1}>
              {e.where ?? (e.to.countryCode === 'IN' ? `${e.to.name} · India` : e.to.country)}
            </Text>
            <Text style={styles.cardLine} numberOfLines={2}>{e.line}</Text>
            <View style={styles.cardFoot}>
              <TouchableOpacity style={[styles.cardGo, on && styles.cardGoOn]} onPress={() => onPick(e.to)}>
                <MaterialDesignIcons name={on ? 'check' : 'arrow-top-right'} size={17} color={on ? '#FFFFFF' : T.ink} />
                <Text style={[styles.cardGoText, on && styles.cardGoTextOn]}>{on ? 'Going here' : action}</Text>
              </TouchableOpacity>
              <Text style={styles.cardCount}>{(top % count) + 1} / {count}</Text>
            </View>
          </View>
        </View>
      </Animated.View>
    );
  });

  return (
    <View style={styles.stack}>
      <View style={[styles.stackArea, { height: cardH + 44 }]}>{cards}</View>
      <View style={styles.stackHint}>
        <View style={styles.dots}>
          {list.map((e, i) => <View key={e.to.city} style={[styles.dot, i === top % count && styles.dotOn]} />)}
        </View>
      </View>
      <View style={styles.stackHint}>
        <Feather name="chevrons-left" size={14} color={T.faint} />
        <Text style={styles.stackHintText}>Swipe for the next place</Text>
        <Feather name="chevrons-right" size={14} color={T.faint} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },

  art: { position: 'absolute', right: 0 },
  statusCover: { position: 'absolute', left: 0, right: 0, top: 0, backgroundColor: 'rgba(255,255,255,0.94)' },
  artImage: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
  top: { flexDirection: 'row', paddingHorizontal: 20, paddingTop: 8 },
  round: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.85)', borderWidth: 1, borderColor: T.line,
  },

  hero: { paddingHorizontal: 22, paddingTop: 26 },
  trail: { position: 'absolute', left: 150, top: 6, width: 150, height: 62, overflow: 'hidden' },
  trailArc: {
    position: 'absolute', left: 0, top: 22, width: 250, height: 250, borderRadius: 125,
    borderWidth: 1.5, borderColor: 'rgba(53,58,76,0.35)', borderStyle: 'dashed',
  },
  vehicle: { position: 'absolute', right: 4, top: 2 },
  headline: { fontSize: 42, lineHeight: 50, fontWeight: '500', color: T.ink, letterSpacing: -0.5 },
  headlineRow: { flexDirection: 'row', alignItems: 'center' },
  mark: { backgroundColor: 'rgba(255,255,255,0.8)', borderRadius: 12, paddingHorizontal: 8, marginLeft: -2 },
  tours: { paddingVertical: 14 },
  lede: { fontSize: 15, lineHeight: 21, color: T.muted, marginTop: 14, width: '62%' },

  modes: { flexDirection: 'row', gap: 8, paddingHorizontal: 22, marginTop: 22 },
  mode: {
    flexDirection: 'row', alignItems: 'center', gap: 7, height: 42, paddingLeft: 5, paddingRight: 14,
    borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.8)', borderWidth: 1, borderColor: T.line,
  },
  modeOn: { backgroundColor: T.charcoal, borderColor: T.charcoal },
  modeIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: T.soft },
  modeIconOn: { backgroundColor: '#FFFFFF' },
  modeText: { fontSize: 14, fontWeight: '600', color: T.ink },
  modeTextOn: { color: '#FFFFFF' },

  card: {
    marginHorizontal: 18, marginTop: 22, padding: 18, borderRadius: 30, backgroundColor: '#FFFFFF',
    borderWidth: 1, borderColor: '#EEF2F7',
    shadowColor: '#1F2333', shadowOpacity: 0.1, shadowRadius: 22, shadowOffset: { width: 0, height: 10 }, elevation: 8,
  },
  route: { flexDirection: 'row', alignItems: 'center' },
  place: { paddingVertical: 4 },
  placeRight: { flex: 1, alignItems: 'flex-end' },
  fieldLabel: { fontSize: 12, color: T.faint, fontWeight: '500' },
  placeCode: { fontSize: 30, lineHeight: 36, fontWeight: '700', color: T.ink, marginTop: 2 },
  placeEmpty: { fontSize: 22, color: T.faint, fontWeight: '600' },
  placeName: { fontSize: 13, color: T.muted },
  routeMid: { flex: 1, alignItems: 'center', justifyContent: 'center', marginHorizontal: 8 },
  routeLine: {
    position: 'absolute', left: 0, right: 0, top: '50%', borderTopWidth: 1.5, borderColor: T.line, borderStyle: 'dashed',
  },
  swap: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: T.line,
  },
  divider: { height: 1, backgroundColor: T.line, marginVertical: 14 },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowDivider: { width: 1, alignSelf: 'stretch', backgroundColor: T.line, marginHorizontal: 12 },
  field: { flex: 1 },
  fieldValue: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 6 },
  fieldText: { fontSize: 14, fontWeight: '600', color: T.ink, flexShrink: 1 },

  sectionHead: { paddingHorizontal: 22, marginTop: 28, marginBottom: 12 },
  sectionTitle: { fontSize: 19, fontWeight: '700', color: T.ink },
  stories: { paddingHorizontal: 18, gap: 14, paddingBottom: 14 },
  story: { width: 70, alignItems: 'center' },
  storyRing: { width: 70, height: 70, borderRadius: 35, padding: 3, borderWidth: 2, borderColor: T.highlight, backgroundColor: '#FFFFFF' },
  storyRingOn: { borderColor: T.charcoal },
  storyImage: { width: '100%', height: '100%', borderRadius: 32 },
  storyName: { fontSize: 12, color: T.muted, marginTop: 6 },
  storyNameOn: { color: T.ink, fontWeight: '700' },

  stack: { alignItems: 'center', marginTop: 6 },
  stackArea: { width: '100%', alignItems: 'center' },
  escCard: {
    position: 'absolute', top: 0, borderRadius: 34, backgroundColor: T.soft,
    shadowColor: '#1F2333', shadowOpacity: 0.22, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 8,
  },
  escClip: { flex: 1, borderRadius: 34, overflow: 'hidden', borderWidth: 4, borderColor: '#FFFFFF' },
  cardPhoto: { ...StyleSheet.absoluteFill, width: undefined, height: undefined },
  cardShade: { ...StyleSheet.absoluteFill },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 },
  cardTag: { paddingHorizontal: 14, height: 32, justifyContent: 'center', borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.92)' },
  cardTagText: { fontSize: 12, fontWeight: '700', color: T.ink },
  cardHeart: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.92)' },
  cardBottom: { position: 'absolute', left: 20, right: 20, bottom: 20 },
  cardNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardName: { fontSize: 30, fontWeight: '800', color: '#FFFFFF', flexShrink: 1 },
  cardWhere: { fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  cardLine: { fontSize: 14, lineHeight: 20, color: 'rgba(255,255,255,0.92)', marginTop: 8 },
  cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 },
  cardGo: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 42, paddingHorizontal: 18, borderRadius: 21, backgroundColor: '#FFFFFF' },
  cardGoOn: { backgroundColor: T.charcoal },
  cardGoText: { fontSize: 14, fontWeight: '700', color: T.ink },
  cardGoTextOn: { color: '#FFFFFF' },
  cardCount: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.85)' },
  stackHint: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14 },
  stackHintText: { fontSize: 12, color: T.faint },
  dots: { flexDirection: 'row', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#D5DCE6' },
  dotOn: { width: 18, backgroundColor: T.charcoal },

  group: {
    flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 18, marginTop: 14, padding: 14, borderRadius: 24,
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#EEF2F7',
    shadowColor: '#1F2333', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3,
  },
  faces: { flexDirection: 'row' },
  face: {
    width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
    backgroundColor: T.highlight, borderWidth: 2, borderColor: '#FFFFFF',
  },
  faceOverlap: { marginLeft: -12 },
  faceMid: { backgroundColor: T.charcoal },
  groupText: { flex: 1 },
  groupTitle: { fontSize: 15, fontWeight: '700', color: T.ink },
  groupSub: { fontSize: 12, color: T.muted, marginTop: 2 },
  groupNote: { fontSize: 13, lineHeight: 19, color: T.muted, marginTop: 6 },
  soloLink: { alignSelf: 'center', paddingVertical: 14 },
  soloText: { fontSize: 14, fontWeight: '600', color: T.muted },
  sky: { position: 'absolute', left: 0, right: 0, top: 0 },
  sectionSub: { fontSize: 13, color: T.muted, marginTop: 2 },

  tourSlot: { width: TOUR_W, alignItems: 'center' },
  tour: {
    width: TOUR_W - 16, padding: 10, borderRadius: 30, backgroundColor: '#FFFFFF',
    shadowColor: '#1F2333', shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 8,
  },
  tourPhotoBox: { borderRadius: 24, overflow: 'hidden' },
  tourPhoto: { width: '100%', height: 150 },
  tourStay: {
    position: 'absolute', left: 10, top: 10, paddingHorizontal: 10, height: 26, justifyContent: 'center',
    borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.94)',
  },
  tourStayText: { fontSize: 12, fontWeight: '700', color: T.ink },
  tourTitle: { fontSize: 18, fontWeight: '800', color: T.ink, marginTop: 12, marginHorizontal: 6 },
  tourWhere: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4, marginHorizontal: 6 },
  tourWhereText: { fontSize: 12, color: T.muted, flexShrink: 1 },
  tourLabel: { fontSize: 13, fontWeight: '700', color: T.ink, marginTop: 10, marginHorizontal: 6 },
  tourAbout: { fontSize: 12, lineHeight: 17, color: T.muted, marginTop: 3, marginHorizontal: 6, minHeight: 51 },
  tourStats: { flexDirection: 'row', marginTop: 12, marginHorizontal: 6 },
  tourStat: { flex: 1, alignItems: 'center' },
  tourStatKey: { fontSize: 12, fontWeight: '600', color: T.ink },
  tourStatValue: { fontSize: 13, fontWeight: '700', color: '#367ADF', marginTop: 3 },
  tourFoot: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 14, marginHorizontal: 6, marginBottom: 4 },
  tourPriceKey: { fontSize: 11, color: T.faint },
  tourPrice: { fontSize: 18, fontWeight: '800', color: T.ink, marginTop: 1 },
  tourGo: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: T.ink },
  tourSheetPhoto: { width: '100%', height: 180, borderRadius: 24, marginBottom: 14 },
  tourSheetMeta: { fontSize: 13, color: T.muted, marginTop: -6 },
  tourAboutWide: { fontSize: 14, lineHeight: 21, color: T.ink, marginTop: 12 },
  day: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 12 },
  dayBadge: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: T.highlight },
  dayBadgeText: { fontSize: 13, fontWeight: '800', color: T.ink },
  dayText: { flex: 1, fontSize: 14, lineHeight: 20, color: T.ink, paddingTop: 4 },

  cta: { position: 'absolute', left: 18, right: 18 },
  ctaButton: {
    flexDirection: 'row', alignItems: 'center', height: 68, borderRadius: 34, paddingLeft: 8, paddingRight: 22,
    backgroundColor: '#C0D2E0',
    shadowColor: '#1F2333', shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 12,
  },
  ctaIcon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  ctaText: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: T.ink },
  chevrons: { flexDirection: 'row' },
  chevron: { marginLeft: -8 },

  scrim: { flex: 1, backgroundColor: 'rgba(15,18,28,0.45)' },
  sheet: {
    backgroundColor: '#FFFFFF', borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 22, paddingTop: 10,
  },
  sheetTall: { height: '78%' },
  grabber: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: T.line, marginBottom: 16 },
  sheetTitle: { fontSize: 22, fontWeight: '700', color: T.ink, marginBottom: 14 },
  sheetSub: { fontSize: 14, fontWeight: '700', color: T.ink, marginTop: 18, marginBottom: 10 },
  sheetSearch: {
    flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, paddingHorizontal: 16, borderRadius: 25,
    backgroundColor: T.soft, marginBottom: 8,
  },
  sheetInput: { flex: 1, fontSize: 15, color: T.ink, paddingVertical: 0 },
  sheetButton: { height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: T.ink, marginTop: 22 },
  sheetButtonText: { fontSize: 16, fontWeight: '600', color: '#FFFFFF' },

  cityRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: T.soft },
  cityIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: T.soft },
  cityText: { flex: 1 },
  cityName: { fontSize: 15, fontWeight: '600', color: T.ink },
  cityState: { fontSize: 12, color: T.muted, marginTop: 1 },
  cityCode: { fontSize: 13, fontWeight: '700', color: T.muted },
  cityCheck: { marginLeft: 8 },
  pickerHeader: { fontSize: 13, fontWeight: '700', color: T.muted, marginTop: 14, marginBottom: 2, letterSpacing: 0.3 },
  pickerNote: { fontSize: 13, color: T.muted, marginVertical: 8 },

  dateList: { marginHorizontal: -22 },
  dates: { gap: 8, paddingBottom: 4, paddingHorizontal: 22 },
  date: {
    width: 64, height: 86, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
    backgroundColor: T.soft,
  },
  dateOn: { backgroundColor: T.ink },
  dateWeek: { fontSize: 12, color: T.muted },
  dateNum: { fontSize: 22, fontWeight: '700', color: T.ink, marginVertical: 1 },
  dateMonth: { fontSize: 12, color: T.muted },
  dateTextOn: { color: '#FFFFFF' },

  stepRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 14 },
  stepText: { flex: 1 },
  stepLabel: { fontSize: 16, fontWeight: '600', color: T.ink },
  stepNote: { fontSize: 12, color: T.muted, marginTop: 2 },
  stepButton: {
    width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: T.line, backgroundColor: '#FFFFFF',
  },
  stepOff: { opacity: 0.35 },
  stepValue: { width: 22, textAlign: 'center', fontSize: 17, fontWeight: '700', color: T.ink },
  classes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  classChip: { paddingHorizontal: 16, height: 40, justifyContent: 'center', borderRadius: 20, backgroundColor: T.soft },
  classChipOn: { backgroundColor: T.charcoal },
  classText: { fontSize: 14, fontWeight: '500', color: T.ink },
  classTextOn: { color: '#FFFFFF' },

  soonIcon: {
    alignSelf: 'center', width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center',
    backgroundColor: T.highlight, marginBottom: 14,
  },
  soonTitle: { fontSize: 22, fontWeight: '700', color: T.ink, textAlign: 'center' },
  summary: { marginTop: 16, padding: 16, borderRadius: 20, backgroundColor: T.soft, alignItems: 'center' },
  summaryRoute: { fontSize: 18, fontWeight: '700', color: T.ink },
  summaryMeta: { fontSize: 13, color: T.muted, marginTop: 4 },
  soonBody: { fontSize: 14, lineHeight: 21, color: T.muted, textAlign: 'center', marginTop: 14 },
});
