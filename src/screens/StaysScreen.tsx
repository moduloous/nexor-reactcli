/** Find a home or guest house: pick a place, dates and guests, then browse. */

import React, { useCallback, useRef, useState } from 'react';
import {
  BackHandler, FlatList, Image, ImageSourcePropType, Keyboard, ScrollView, StyleSheet, TouchableOpacity, View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Feather from '@react-native-vector-icons/feather';
import { Text } from '../components/Text';
import { TextInput } from '../components/TextInput';
import StayCard from '../components/stays/StayCard';
import TripSheet from '../components/stays/TripSheet';
import { S, SHADES } from '../components/stays/theme';
import { errorMessage } from '../api/swiggy.api';
import { plural, rupees, searchStays, Stay, StayType, Trip } from '../api/stays.api';
import { nextWeekend, nightsBetween, shortDay } from '../lib/stayDates';
import { useAppStore } from '../store/useAppStore';
import FocusedStatusBar from '../components/FocusedStatusBar';
import { CustomLoader } from '../components/CustomLoader';

type Mood = 'beach' | 'hills' | 'heritage' | 'city';
interface Place { name: string; region: string; query: string; note: string; moods: Mood[]; photo: ImageSourcePropType }

// Nothing is fetched until a place is chosen: every search has a cost.
// The photos are CC0 or public domain; see src/assets/stays/CREDITS.md.
const PLACES: Place[] = [
  { name: 'Goa', region: 'India', query: 'Goa, India', note: 'Beach shacks & long sunsets', moods: ['beach'], photo: require('../assets/stays/goa.jpg') },
  { name: 'Coorg', region: 'Karnataka', query: 'Coorg, Karnataka', note: 'Coffee estates & misty hills', moods: ['hills'], photo: require('../assets/stays/coorg.jpg') },
  { name: 'Wayanad', region: 'Kerala', query: 'Wayanad, Kerala', note: 'Forest stays & quiet lakes', moods: ['hills'], photo: require('../assets/stays/wayanad.jpg') },
  { name: 'Pondicherry', region: 'Puducherry', query: 'Puducherry, India', note: 'French streets by the sea', moods: ['beach', 'heritage'], photo: require('../assets/stays/pondicherry.jpg') },
  { name: 'Ooty', region: 'Tamil Nadu', query: 'Ooty, Tamil Nadu', note: 'Tea gardens & cool air', moods: ['hills'], photo: require('../assets/stays/ooty.jpg') },
  { name: 'Jaipur', region: 'Rajasthan', query: 'Jaipur, Rajasthan', note: 'Palaces, forts & bazaars', moods: ['heritage', 'city'], photo: require('../assets/stays/jaipur.jpg') },
  { name: 'Manali', region: 'Himachal', query: 'Manali, Himachal Pradesh', note: 'Rivers & snowy peaks', moods: ['hills'], photo: require('../assets/stays/manali.jpg') },
  { name: 'Bengaluru', region: 'Karnataka', query: 'Bengaluru, Karnataka', note: 'Cafés, gardens & nightlife', moods: ['city'], photo: require('../assets/stays/bengaluru.jpg') },
];
const MOODS: { id: Mood | 'all'; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'beach', label: 'Beach vibes' }, { id: 'hills', label: 'Hills & forests' },
  { id: 'heritage', label: 'Heritage' }, { id: 'city', label: 'City breaks' },
];
const TYPES: { id: StayType; label: string }[] = [
  { id: 'home', label: 'Entire home' }, { id: 'room', label: 'Private room' }, { id: 'guesthouse', label: 'Guest house' },
];
const BUDGETS = [2000, 5000, 10000]; // a night
const CARD = 190;
const SHOWN = 126; // how much of a card shows above the next one

interface Search { place: string; trip: Trip; type?: StayType; budget?: number }
type Phase = 'choose' | 'loading' | 'ready' | 'error';

const request = ({ place, trip, type, budget }: Search, page: number) => searchStays({
  place,
  ...trip,
  type,
  maxTotal: budget && budget * nightsBetween(trip.checkIn, trip.checkOut),
  page,
});

export default function StaysScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const user = useAppStore((s) => s.user);
  const [text, setText] = useState('');
  const [label, setLabel] = useState('');
  const [mood, setMood] = useState<Mood | 'all'>('all');
  const [search, setSearch] = useState<Search>(() => ({ place: '', trip: { ...nextWeekend(), adults: 2, children: 0 } }));
  const [phase, setPhase] = useState<Phase>('choose');
  const [error, setError] = useState('');
  const [stays, setStays] = useState<Stay[]>([]);
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const run = useRef(0); // ignore replies to an earlier search

  const { trip, type, budget } = search;
  const nights = nightsBetween(trip.checkIn, trip.checkOut);
  const firstWord = user?.name?.trim().split(/\s+/)[0] ?? '';
  // A username such as "sam_91" makes an odd greeting; only greet by a real name.
  const firstName = /^\p{L}[\p{L}'-]*$/u.test(firstWord) ? firstWord[0].toUpperCase() + firstWord.slice(1) : '';
  const tripText = `${shortDay(trip.checkIn)} – ${shortDay(trip.checkOut)} · ${plural(trip.adults + trip.children, 'guest')}`;

  const find = async (change: Partial<Search>) => {
    const next = { ...search, ...change };
    setSearch(next);
    if (!next.place) return;
    Keyboard.dismiss();
    const mine = ++run.current;
    setLoadingMore(false);
    setMoreFailed(false);
    setPhase('loading');
    try {
      const found = await request(next, 1);
      if (mine !== run.current) return;
      setStays(found.stays);
      setNextPage(found.nextPage);
      setPhase('ready');
    } catch (e) {
      if (mine !== run.current) return;
      setError(errorMessage(e));
      setPhase('error');
    }
  };

  const more = async () => {
    if (!nextPage || loadingMore) return;
    const mine = run.current;
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      const found = await request(search, nextPage);
      if (mine !== run.current) return;
      setStays((now) => {
        const known = new Set(now.map((s) => s.id));
        return [...now, ...found.stays.filter((s) => !known.has(s.id))];
      });
      setNextPage(found.nextPage);
    } catch {
      if (mine === run.current) setMoreFailed(true);
    }
    if (mine === run.current) setLoadingMore(false);
  };

  const startOver = useCallback(() => {
    run.current++;
    setText('');
    setSearch((s) => ({ place: '', trip: s.trip }));
    setPhase('choose');
  }, []);

  // Back returns to the places before leaving Stays.
  const searching = phase !== 'choose';
  useFocusEffect(useCallback(() => {
    if (!searching) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { startOver(); return true; });
    return () => sub.remove();
  }, [searching, startOver]));

  const choose = (p: Place) => { setText(''); setLabel(p.name); find({ place: p.query }); };
  const submit = () => {
    const typed = text.trim();
    if (typed.length < 2) return;
    setLabel(typed);
    setText('');
    find({ place: typed });
  };
  const open = useCallback((stay: Stay) => navigation.navigate('StayDetail', { stay, trip }), [navigation, trip]);
  const editTrip = () => { Keyboard.dismiss(); setEditing(true); };

  const chip = (key: string, title: string, active: boolean, onPress: () => void) => (
    <TouchableOpacity
      key={key}
      style={[styles.chip, active && styles.chipActive]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{title}</Text>
    </TouchableOpacity>
  );

  const back = (
    <TouchableOpacity style={styles.round} onPress={() => (searching ? startOver() : navigation.goBack())} accessibilityLabel="Back">
      <Feather name="arrow-left" size={21} color={S.ink} />
    </TouchableOpacity>
  );

  const shown = PLACES.filter((p) => mood === 'all' || p.moods.includes(mood));

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <FocusedStatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

      {!searching ? (
        <ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            {back}
            <View style={styles.hello}>
              <View style={styles.avatar}>
                {user?.avatar
                  ? <Image source={{ uri: user.avatar }} style={StyleSheet.absoluteFill} />
                  : <Text style={styles.avatarText}>{(firstWord[0] ?? 'N').toUpperCase()}</Text>}
              </View>
              <Text style={styles.helloText} numberOfLines={1}>{firstName ? `Hey, ${firstName}` : 'Hey there'}</Text>
            </View>
            <View style={styles.flex} />
            <TouchableOpacity style={styles.round} onPress={editTrip} accessibilityLabel={`Dates and guests, ${tripText}`}>
              <Feather name="calendar" size={19} color={S.ink} />
            </TouchableOpacity>
          </View>

          <Text style={styles.headline}>Ready to escape{'\n'}the ordinary?</Text>

          <View style={styles.search}>
            <Feather name="search" size={19} color={S.muted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Any city, town or area"
              placeholderTextColor={S.faint}
              value={text}
              onChangeText={setText}
              onSubmitEditing={submit}
              returnKeyType="search"
              maxLength={80}
            />
            {text.trim().length > 1 && (
              <TouchableOpacity style={styles.go} onPress={submit} accessibilityRole="button" accessibilityLabel="Search stays">
                <Feather name="arrow-right" size={19} color={S.white} />
              </TouchableOpacity>
            )}
          </View>
          <TouchableOpacity style={styles.trip} onPress={editTrip} accessibilityRole="button" accessibilityLabel={`Change dates and guests, ${tripText}`}>
            <Text style={styles.tripText}>{tripText}</Text>
            <Text style={styles.change}>Change</Text>
          </TouchableOpacity>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {MOODS.map((m) => chip(m.id, m.label, mood === m.id, () => setMood(m.id)))}
          </ScrollView>

          <View style={styles.stack}>
            {shown.map((p, i) => {
              const shade = SHADES[PLACES.indexOf(p) % SHADES.length];
              return (
                <TouchableOpacity
                  key={p.name}
                  activeOpacity={0.94}
                  onPress={() => choose(p)}
                  accessibilityRole="button"
                  accessibilityLabel={`${p.name}, ${p.region}. ${p.note}`}
                  style={[
                    styles.placeWrap,
                    i > 0 && { marginTop: SHOWN - CARD },
                    { transform: [{ rotate: i % 2 ? '1.2deg' : '-1.2deg' }] },
                  ]}
                >
                  <LinearGradient colors={shade.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.place}>
                    <View style={styles.placeText}>
                      <Text style={[styles.placeName, { color: shade.title }]} numberOfLines={1}>{p.name},</Text>
                      <Text style={[styles.placeRegion, { color: shade.title }]} numberOfLines={1}>{p.region}</Text>
                      <Text style={[styles.placeNote, { color: shade.body }]} numberOfLines={2}>{p.note}</Text>
                      <View style={styles.placeGo}>
                        <Text style={styles.placeGoText}>See stays</Text>
                        <Feather name="arrow-up-right" size={15} color={S.ink} />
                      </View>
                    </View>
                    <Image source={p.photo} style={styles.placePhoto} resizeMode="cover" />
                  </LinearGradient>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>
      ) : (
        <>
          <View style={styles.header}>
            {back}
            <TouchableOpacity style={styles.where} onPress={startOver} accessibilityRole="button" accessibilityLabel={`${label}. Choose another place`}>
              <Feather name="map-pin" size={15} color={S.ink} />
              <Text style={styles.whereText} numberOfLines={1}>{label}</Text>
              <Feather name="chevron-down" size={17} color={S.ink} />
            </TouchableOpacity>
            {phase === 'ready' && stays.length > 0 && (
              <View style={styles.count}>
                <Text style={styles.countText}>{stays.length}{nextPage ? '+' : ''} stays</Text>
              </View>
            )}
          </View>

          <TextInput
            style={styles.bigInput}
            placeholder="Search places..."
            placeholderTextColor={S.faint}
            value={text}
            onChangeText={setText}
            onSubmitEditing={submit}
            returnKeyType="search"
            maxLength={80}
          />

          <View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
              <TouchableOpacity style={[styles.chip, styles.tripChip]} onPress={editTrip} accessibilityRole="button" accessibilityLabel={`Change dates and guests, ${tripText}`}>
                <Feather name="calendar" size={15} color={S.ink} />
                <Text style={styles.chipText}>{tripText}</Text>
              </TouchableOpacity>
              {TYPES.map((t) => chip(t.id, t.label, type === t.id, () => find({ type: type === t.id ? undefined : t.id })))}
              {BUDGETS.map((b) => chip(`b${b}`, `Under ${rupees(b)}`, budget === b, () => find({ budget: budget === b ? undefined : b })))}
            </ScrollView>
          </View>

          {phase === 'loading' ? (
            <View style={styles.center}><CustomLoader size={44} /></View>
          ) : phase === 'error' ? (
            <View style={styles.center}>
              <Text style={styles.message}>{error}</Text>
              <TouchableOpacity style={styles.button} onPress={() => find({})}><Text style={styles.buttonText}>Try again</Text></TouchableOpacity>
            </View>
          ) : (
            <FlatList
              data={stays}
              keyExtractor={(s) => s.id}
              renderItem={({ item }) => <StayCard stay={item} nights={nights} onPress={open} />}
              contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 32 }]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              initialNumToRender={3}
              ListEmptyComponent={
                <Text style={styles.empty}>
                  {type || budget ? `No stays in ${label} match these filters.` : `No stays found in ${label} for these dates.`}
                </Text>
              }
              ListFooterComponent={nextPage && stays.length ? (
                <View style={styles.more}>
                  {moreFailed && <Text style={styles.moreError}>Could not load more stays.</Text>}
                  {loadingMore ? <CustomLoader size={26} /> : (
                    <TouchableOpacity style={styles.button} onPress={more}><Text style={styles.buttonText}>Show more stays</Text></TouchableOpacity>
                  )}
                </View>
              ) : null}
            />
          )}
        </>
      )}

      {editing && (
        <TripSheet
          trip={trip}
          onClose={() => setEditing(false)}
          onDone={(next) => {
            setEditing(false);
            const changed = (Object.keys(next) as (keyof Trip)[]).some((k) => next[k] !== trip[k]);
            if (changed) find({ trip: next });
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: S.page },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingTop: 10, height: 66 },
  round: { width: 46, height: 46, borderRadius: 23, backgroundColor: S.soft, alignItems: 'center', justifyContent: 'center' },
  hello: { flexDirection: 'row', alignItems: 'center', gap: 9, height: 46, borderRadius: 23, backgroundColor: S.accent, paddingLeft: 5, paddingRight: 16, maxWidth: '58%' },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: S.action, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: S.white, fontSize: 15, fontWeight: '700' },
  helloText: { flexShrink: 1, fontSize: 15, fontWeight: '500', color: S.ink },
  headline: { fontSize: 35, lineHeight: 41, fontWeight: '500', color: S.ink, letterSpacing: -0.8, paddingHorizontal: 20, marginTop: 22 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 56, borderRadius: 28, backgroundColor: S.soft, marginHorizontal: 18, marginTop: 22, paddingLeft: 20, paddingRight: 8 },
  searchInput: { flex: 1, fontSize: 16, color: S.ink, paddingVertical: 0 },
  go: { width: 42, height: 42, borderRadius: 21, backgroundColor: S.action, alignItems: 'center', justifyContent: 'center' },
  trip: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 22, marginTop: 12, height: 32 },
  tripText: { flex: 1, fontSize: 14, color: S.muted },
  change: { fontSize: 14, fontWeight: '600', color: S.ink, textDecorationLine: 'underline' },
  chips: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 4, gap: 8 },
  chip: { height: 40, paddingHorizontal: 17, borderRadius: 20, backgroundColor: S.soft, justifyContent: 'center' },
  chipActive: { backgroundColor: S.action },
  chipText: { fontSize: 14, fontWeight: '500', color: S.ink },
  chipTextActive: { color: S.white },
  tripChip: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: S.accent },
  stack: { paddingHorizontal: 18, paddingTop: 22 },
  placeWrap: {
    borderRadius: 30,
    backgroundColor: S.page,
    elevation: 6,
    shadowColor: '#1E3A66',
    shadowOpacity: 0.16,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: -4 },
  },
  place: { height: CARD, borderRadius: 30, flexDirection: 'row', padding: 14, gap: 12 },
  placeText: { flex: 1, paddingTop: 6, paddingLeft: 6 },
  placeName: { fontSize: 25, lineHeight: 29, fontWeight: '600', color: S.ink, letterSpacing: -0.5 },
  placeRegion: { fontSize: 25, lineHeight: 29, fontWeight: '400', color: S.ink, letterSpacing: -0.5 },
  placeNote: { fontSize: 14, lineHeight: 19, marginTop: 8 },
  placeGo: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: 'auto', height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.85)', paddingHorizontal: 13 },
  placeGoText: { fontSize: 13, fontWeight: '600', color: S.ink },
  placePhoto: { width: '46%', height: '100%', borderRadius: 22 },
  where: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 46, borderRadius: 23, backgroundColor: S.accent, paddingHorizontal: 16, flexShrink: 1 },
  whereText: { flexShrink: 1, fontSize: 15, fontWeight: '500', color: S.ink },
  count: { height: 46, borderRadius: 23, backgroundColor: S.soft, paddingHorizontal: 16, justifyContent: 'center' },
  countText: { fontSize: 15, fontWeight: '500', color: S.ink },
  bigInput: { fontSize: 34, fontWeight: '400', color: S.ink, letterSpacing: -0.8, paddingHorizontal: 20, paddingVertical: 6, marginTop: 14 },
  list: { paddingHorizontal: 18, paddingTop: 16, gap: 18, flexGrow: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  message: { fontSize: 15, color: S.ink, textAlign: 'center', lineHeight: 22, marginBottom: 20 },
  empty: { fontSize: 15, color: S.muted, textAlign: 'center', lineHeight: 22, marginTop: 72, paddingHorizontal: 24 },
  more: { alignItems: 'center', minHeight: 54, justifyContent: 'center' },
  moreError: { fontSize: 14, color: S.muted, marginBottom: 12 },
  button: { backgroundColor: S.action, borderRadius: 26, paddingHorizontal: 30, paddingVertical: 15 },
  buttonText: { color: S.white, fontSize: 15, fontWeight: '600' },
});
