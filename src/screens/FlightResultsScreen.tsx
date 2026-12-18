/**
 * Real one-way fares for a trip picked on the Travel screen. Booking isn't
 * connected yet, so a chosen flight says booking opens soon.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList, Image, LayoutAnimation, Modal, Pressable, StyleSheet, TouchableOpacity, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import MaterialDesignIcons from '@react-native-vector-icons/material-design-icons';
import { Text } from '../components/Text';
import FocusedStatusBar from '../components/FocusedStatusBar';
import CustomLoader from '../components/CustomLoader';
import { errorMessage } from '../api/swiggy.api';
import { Flight, FlightResults, FlightSearch, Place, searchFlights } from '../api/flights.api';

const T = {
  ink: '#1F2333',
  muted: '#5C6479',
  faint: '#98A1B4',
  line: '#E4EAF2',
  soft: '#F3F6FA',
  icy: '#AED5F5',
  charcoal: '#353A4C',
  good: '#2F7A4D',
  warn: '#B4561F',
};

type Sort = 'best' | 'cheapest' | 'fastest' | 'nonstop';
const SORTS: { key: Sort; label: string }[] = [
  { key: 'best', label: 'Best' },
  { key: 'cheapest', label: 'Cheapest' },
  { key: 'fastest', label: 'Fastest' },
  { key: 'nonstop', label: 'Non-stop' },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const hours = (min: number) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
};
/** "2027-01-07 03:35" is local time at that airport. */
const clock = (t: string) => t.slice(11, 16);
const dayOf = (t: string) => t.slice(0, 10);
const daysLater = (from: string, to: string) =>
  Math.round((Date.parse(dayOf(to)) - Date.parse(dayOf(from))) / 86400000);
const dayLabel = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return `${WEEKDAYS[new Date(y, m - 1, d).getDay()]}, ${d} ${MONTHS[m - 1]}`;
};
const many = (p: Place) => p.code.includes(',');
const placeCode = (p: Place) => (many(p) ? p.city : p.code);
const stopsLabel = (f: Flight) => {
  if (!f.layovers.length) return 'Non-stop';
  const n = f.layovers.length;
  return `${n} stop${n > 1 ? 's' : ''} · ${f.layovers.map((l) => l.code).join(', ')}`;
};

const CABIN_LABEL = { economy: 'Economy', premium: 'Premium economy', business: 'Business', first: 'First' };

export default function FlightResultsScreen({ navigation, route }: any) {
  const insets = useSafeAreaInsets();
  const { search, from, to, group }: {
    search: FlightSearch; from: Place; to: Place; group?: { kind: string; size: number } | null;
  } = route.params;

  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [results, setResults] = useState<FlightResults | null>(null);
  const [error, setError] = useState('');
  const [sort, setSort] = useState<Sort>('best');
  const [open, setOpen] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Flight | null>(null);

  const load = useCallback(async () => {
    setPhase('loading');
    try {
      setResults(await searchFlights(search));
      setPhase('ready');
    } catch (e) {
      setError(errorMessage(e));
      setPhase('error');
    }
  }, [search]);

  useEffect(() => { load(); }, [load]);

  const flights = useMemo(() => {
    const list = [...(results?.flights ?? [])];
    if (sort === 'nonstop') return list.filter((f) => !f.layovers.length).sort((a, b) => a.price - b.price);
    if (sort === 'cheapest') return list.sort((a, b) => a.price - b.price);
    if (sort === 'fastest') return list.sort((a, b) => a.minutes - b.minutes);
    return list; // Google's own order: recommended first
  }, [results, sort]);

  const travellers = search.adults + (search.children ?? 0);
  const cheapest = results?.flights.length ? Math.min(...results.flights.map((f) => f.price)) : null;

  const toggle = (id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity'));
    setOpen((o) => (o === id ? null : id));
  };

  const header = (
    <View>
      <View style={styles.summary}>
        <View style={styles.route}>
          <View style={styles.end}>
            <Text style={styles.code} numberOfLines={1}>{placeCode(from)}</Text>
            <Text style={styles.city} numberOfLines={1}>{many(from) ? 'All airports' : from.city}</Text>
          </View>
          <View style={styles.path}>
            <View style={styles.pathLine} />
            <View style={styles.pathPlane}>
              <MaterialDesignIcons name="airplane" size={18} color={T.ink} style={styles.planeIcon} />
            </View>
          </View>
          <View style={[styles.end, styles.endRight]}>
            <Text style={styles.code} numberOfLines={1}>{placeCode(to)}</Text>
            <Text style={styles.city} numberOfLines={1}>{many(to) ? 'All airports' : to.city}</Text>
          </View>
        </View>
        <Text style={styles.meta}>
          {dayLabel(search.date)} · {group ? `${group.kind} group of ${travellers}` : `${travellers} ${travellers === 1 ? 'traveller' : 'travellers'}`} · {CABIN_LABEL[search.cabin ?? 'economy']}
        </Text>
      </View>

      {results?.international && (
        <View style={styles.notice}>
          <MaterialDesignIcons name="passport" size={18} color={T.ink} />
          <Text style={styles.noticeText}>International trip: carry a valid passport and check visa rules for {to.country}.</Text>
        </View>
      )}

      {!!results?.prices.level && !!results.prices.typical && (
        <View style={styles.insight}>
          <View style={[styles.insightDot, results.prices.level === 'low' ? styles.dotLow : results.prices.level === 'high' ? styles.dotHigh : styles.dotTypical]} />
          <Text style={styles.insightText}>
            Prices are <Text style={styles.bold}>{results.prices.level}</Text> for this trip. Usually {rupees(results.prices.typical[0])}–{rupees(results.prices.typical[1])}.
          </Text>
        </View>
      )}

      <View style={styles.sorts}>
        {SORTS.map((s) => (
          <TouchableOpacity
            key={s.key}
            style={[styles.sort, sort === s.key && styles.sortOn]}
            onPress={() => setSort(s.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: sort === s.key }}
          >
            <Text style={[styles.sortText, sort === s.key && styles.sortTextOn]}>{s.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Text style={styles.count}>
        {flights.length} {flights.length === 1 ? 'flight' : 'flights'} · prices for all travellers, one way
      </Text>
    </View>
  );

  const card = ({ item: f }: { item: Flight }) => {
    const first = f.legs[0];
    const last = f.legs[f.legs.length - 1];
    const plus = daysLater(first.from.time, last.to.time);
    const expanded = open === f.id;
    return (
      <TouchableOpacity style={styles.card} activeOpacity={0.92} onPress={() => toggle(f.id)}>
        <View style={styles.cardTop}>
          <View style={styles.logoBox}>
            {f.logo ? <Image source={{ uri: f.logo }} style={styles.logo} /> : <MaterialDesignIcons name="airplane" size={18} color={T.ink} />}
          </View>
          <Text style={styles.airline} numberOfLines={1}>{f.airlines.join(' · ')}</Text>
          {f.price === cheapest
            ? <View style={styles.tag}><Text style={styles.tagText}>Cheapest</Text></View>
            : f.recommended ? <View style={[styles.tag, styles.tagSoft]}><Text style={styles.tagText}>Recommended</Text></View> : null}
        </View>

        <View style={styles.times}>
          <View>
            <Text style={styles.time}>{clock(first.from.time)}</Text>
            <Text style={styles.airport}>{first.from.code}</Text>
          </View>
          <View style={styles.middle}>
            <Text style={styles.duration}>{hours(f.minutes)}</Text>
            <View style={styles.track}>
              <View style={styles.trackLine} />
              {f.layovers.map((l) => <View key={l.code + l.minutes} style={styles.trackStop} />)}
            </View>
            <Text style={[styles.stops, !f.layovers.length && styles.nonstop]}>{stopsLabel(f)}</Text>
          </View>
          <View style={styles.arrive}>
            <Text style={styles.time}>
              {clock(last.to.time)}{plus > 0 && <Text style={styles.plus}> +{plus}</Text>}
            </Text>
            <Text style={styles.airport}>{last.to.code}</Text>
          </View>
        </View>

        <View style={styles.cardFoot}>
          <View style={styles.priceBox}>
            <Text style={styles.price}>{rupees(f.price)}</Text>
            {travellers > 1 && <Text style={styles.each}>{rupees(f.price / travellers)} per person</Text>}
          </View>
          <View style={styles.more}>
            <Text style={styles.moreText}>{expanded ? 'Hide details' : 'Details'}</Text>
            <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={T.muted} />
          </View>
        </View>

        {expanded && (
          <View style={styles.details}>
            {f.legs.map((l, i) => (
              <View key={l.number + l.from.time}>
                <View style={styles.leg}>
                  <View style={styles.legRail}>
                    <View style={styles.legDot} />
                    <View style={styles.legLine} />
                    <View style={styles.legDot} />
                  </View>
                  <View style={styles.legBody}>
                    <Text style={styles.legTime}>{clock(l.from.time)} · {l.from.name} ({l.from.code})</Text>
                    <Text style={styles.legInfo}>
                      {l.airline} {l.number} · {hours(l.minutes)}{l.aircraft ? ` · ${l.aircraft}` : ''}{l.legroom ? ` · ${l.legroom} legroom` : ''}
                    </Text>
                    {l.oftenLate && <Text style={styles.late}>Often delayed by 30+ minutes</Text>}
                    <Text style={styles.legTime}>{clock(l.to.time)} · {l.to.name} ({l.to.code})</Text>
                  </View>
                </View>
                {!!f.layovers[i] && (
                  <View style={styles.layover}>
                    <Feather name="clock" size={14} color={T.muted} />
                    <Text style={styles.layoverText}>
                      {hours(f.layovers[i].minutes)} layover in {f.layovers[i].name}{f.layovers[i].overnight ? ' · overnight' : ''}
                    </Text>
                  </View>
                )}
              </View>
            ))}
            {!!f.emissions && (
              <Text style={styles.emissions}>
                About {f.emissions.kg} kg CO₂ per person
                {f.emissions.vsTypical ? ` · ${Math.abs(f.emissions.vsTypical)}% ${f.emissions.vsTypical > 0 ? 'above' : 'below'} usual for this route` : ''}
              </Text>
            )}
            <TouchableOpacity style={styles.select} onPress={() => setChosen(f)}>
              <Text style={styles.selectText}>Select this flight</Text>
              <Feather name="arrow-right" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <FocusedStatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.bar}>
        <TouchableOpacity style={styles.round} onPress={() => navigation.goBack()} accessibilityLabel="Back">
          <Feather name="arrow-left" size={20} color={T.ink} />
        </TouchableOpacity>
        <Text style={styles.title}>Flights</Text>
        <View style={styles.roundSpace} />
      </View>

      {phase === 'loading' ? (
        <View style={styles.center}>
          <CustomLoader size={48} />
          <Text style={styles.wait}>Finding the best fares…</Text>
        </View>
      ) : phase === 'error' ? (
        <View style={styles.center}>
          <Text style={styles.message}>{error}</Text>
          <TouchableOpacity style={styles.retry} onPress={load}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={flights}
          keyExtractor={(f) => f.id}
          renderItem={card}
          ListHeaderComponent={header}
          ListEmptyComponent={
            <Text style={styles.empty}>
              {sort === 'nonstop' && results?.flights.length
                ? 'No non-stop flights on this day. Try the other options.'
                : 'No flights found for this day. Try another date.'}
            </Text>
          }
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 30 }]}
          showsVerticalScrollIndicator={false}
        />
      )}

      <Modal visible={!!chosen} transparent statusBarTranslucent navigationBarTranslucent animationType="slide" onRequestClose={() => setChosen(null)}>
        <Pressable style={styles.scrim} onPress={() => setChosen(null)} accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
          <View style={styles.grabber} />
          <View style={styles.soonIcon}><MaterialDesignIcons name="airplane" size={28} color={T.ink} /></View>
          <Text style={styles.soonTitle}>Flight booking opens soon</Text>
          {!!chosen && (
            <View style={styles.soonCard}>
              <Text style={styles.soonRoute}>
                {chosen.legs[0].from.code} {clock(chosen.legs[0].from.time)}  →  {chosen.legs[chosen.legs.length - 1].to.code} {clock(chosen.legs[chosen.legs.length - 1].to.time)}
              </Text>
              <Text style={styles.soonMeta}>{chosen.airlines.join(' · ')} · {dayLabel(search.date)}</Text>
              <Text style={styles.soonPrice}>{rupees(chosen.price)}</Text>
            </View>
          )}
          <Text style={styles.soonBody}>
            These are live fares. We're connecting Nexor to airlines so you can book this flight right here.
          </Text>
          <TouchableOpacity style={styles.sheetButton} onPress={() => setChosen(null)}>
            <Text style={styles.sheetButtonText}>Got it</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 6 },
  round: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: T.line, backgroundColor: '#FFFFFF',
  },
  roundSpace: { width: 44 },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: T.ink },
  list: { paddingHorizontal: 18 },

  summary: { marginTop: 10, padding: 18, borderRadius: 26, backgroundColor: T.soft },
  route: { flexDirection: 'row', alignItems: 'center' },
  end: { maxWidth: '38%' },
  endRight: { alignItems: 'flex-end' },
  code: { fontSize: 26, fontWeight: '700', color: T.ink },
  city: { fontSize: 12, color: T.muted, marginTop: 1 },
  path: { flex: 1, alignItems: 'center', justifyContent: 'center', marginHorizontal: 12 },
  pathLine: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1.5, borderColor: T.faint, borderStyle: 'dashed' },
  pathPlane: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  planeIcon: { transform: [{ rotate: '45deg' }] },
  meta: { fontSize: 13, color: T.muted, marginTop: 12 },

  notice: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, padding: 14, borderRadius: 18,
    backgroundColor: '#EAF4FD', borderWidth: 1, borderColor: T.icy,
  },
  noticeText: { flex: 1, fontSize: 13, lineHeight: 18, color: T.ink },
  insight: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, paddingHorizontal: 4 },
  insightDot: { width: 10, height: 10, borderRadius: 5 },
  dotLow: { backgroundColor: T.good },
  dotTypical: { backgroundColor: T.faint },
  dotHigh: { backgroundColor: T.warn },
  insightText: { flex: 1, fontSize: 13, lineHeight: 18, color: T.muted },
  bold: { fontWeight: '700', color: T.ink },

  sorts: { flexDirection: 'row', gap: 8, marginTop: 16 },
  sort: { paddingHorizontal: 16, height: 38, justifyContent: 'center', borderRadius: 19, backgroundColor: T.soft },
  sortOn: { backgroundColor: T.charcoal },
  sortText: { fontSize: 13, fontWeight: '600', color: T.ink },
  sortTextOn: { color: '#FFFFFF' },
  count: { fontSize: 12, color: T.faint, marginTop: 12, marginBottom: 10 },

  card: {
    padding: 16, borderRadius: 24, backgroundColor: '#FFFFFF', marginBottom: 12, borderWidth: 1, borderColor: '#EEF2F7',
    shadowColor: '#1F2333', shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoBox: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: T.soft, overflow: 'hidden' },
  logo: { width: 26, height: 26, resizeMode: 'contain' },
  airline: { flex: 1, fontSize: 14, fontWeight: '600', color: T.ink },
  tag: { paddingHorizontal: 10, height: 24, justifyContent: 'center', borderRadius: 12, backgroundColor: T.icy },
  tagSoft: { backgroundColor: T.soft },
  tagText: { fontSize: 11, fontWeight: '700', color: T.ink },

  times: { flexDirection: 'row', alignItems: 'center', marginTop: 14 },
  time: { fontSize: 22, fontWeight: '700', color: T.ink },
  plus: { fontSize: 12, fontWeight: '700', color: T.warn },
  airport: { fontSize: 12, color: T.muted, marginTop: 1 },
  arrive: { alignItems: 'flex-end' },
  middle: { flex: 1, alignItems: 'center', marginHorizontal: 12 },
  duration: { fontSize: 12, color: T.muted },
  track: { alignSelf: 'stretch', height: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' },
  trackLine: { position: 'absolute', left: 0, right: 0, height: 1.5, backgroundColor: T.line },
  trackStop: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: T.charcoal },
  stops: { fontSize: 12, color: T.warn },
  nonstop: { color: T.good },

  cardFoot: { flexDirection: 'row', alignItems: 'center', marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: T.soft },
  priceBox: { flex: 1 },
  price: { fontSize: 20, fontWeight: '800', color: T.ink },
  each: { fontSize: 12, color: T.muted, marginTop: 1 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  moreText: { fontSize: 13, color: T.muted, fontWeight: '500' },

  details: { marginTop: 12 },
  leg: { flexDirection: 'row', gap: 12 },
  legRail: { alignItems: 'center', paddingVertical: 5 },
  legDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: T.charcoal },
  legLine: { flex: 1, width: 1.5, backgroundColor: T.line, marginVertical: 3 },
  legBody: { flex: 1, gap: 6, paddingBottom: 4 },
  legTime: { fontSize: 13, fontWeight: '600', color: T.ink },
  legInfo: { fontSize: 12, color: T.muted },
  late: { fontSize: 12, color: T.warn },
  layover: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 10, padding: 10, borderRadius: 14, backgroundColor: T.soft,
  },
  layoverText: { flex: 1, fontSize: 12, color: T.muted },
  emissions: { fontSize: 12, color: T.faint, marginTop: 10 },
  select: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 50, borderRadius: 25,
    backgroundColor: T.ink, marginTop: 14,
  },
  selectText: { fontSize: 15, fontWeight: '600', color: '#FFFFFF' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },
  wait: { fontSize: 14, color: T.muted, marginTop: 14 },
  message: { fontSize: 15, color: T.ink, textAlign: 'center', lineHeight: 22, marginBottom: 20 },
  retry: { paddingHorizontal: 26, height: 48, justifyContent: 'center', borderRadius: 24, backgroundColor: T.ink },
  retryText: { fontSize: 15, fontWeight: '600', color: '#FFFFFF' },
  empty: { fontSize: 14, color: T.muted, textAlign: 'center', marginTop: 30, lineHeight: 20 },

  scrim: { flex: 1, backgroundColor: 'rgba(15,18,28,0.45)' },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 22, paddingTop: 10 },
  grabber: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: T.line, marginBottom: 16 },
  soonIcon: {
    alignSelf: 'center', width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center',
    backgroundColor: T.icy, marginBottom: 14,
  },
  soonTitle: { fontSize: 22, fontWeight: '700', color: T.ink, textAlign: 'center' },
  soonCard: { marginTop: 16, padding: 16, borderRadius: 20, backgroundColor: T.soft, alignItems: 'center' },
  soonRoute: { fontSize: 17, fontWeight: '700', color: T.ink },
  soonMeta: { fontSize: 13, color: T.muted, marginTop: 4 },
  soonPrice: { fontSize: 20, fontWeight: '800', color: T.ink, marginTop: 8 },
  soonBody: { fontSize: 14, lineHeight: 21, color: T.muted, textAlign: 'center', marginTop: 14 },
  sheetButton: { height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: T.ink, marginTop: 22 },
  sheetButtonText: { fontSize: 16, fontWeight: '600', color: '#FFFFFF' },
});
