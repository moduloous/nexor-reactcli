/** One home or guest house. Booking is not open yet. */

import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList, Image, Linking, ScrollView, StatusBar, StyleSheet, TouchableOpacity, useWindowDimensions, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Feather from '@react-native-vector-icons/feather';
import { Text } from '../components/Text';
import { areaOf } from '../components/stays/StayCard';
import StayMore from '../components/stays/StayMore';
import { S, SHEET } from '../components/stays/theme';
import { fetchStayDetails, plural, rupees, Stay, StayDetails, Trip } from '../api/stays.api';
import { nightsBetween, shortDay } from '../lib/stayDates';
import { useAppStore } from '../store/useAppStore';

export default function StayDetailScreen({ route, navigation }: any) {
  const { stay, trip } = route.params as { stay: Stay; trip: Trip };
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const showAlert = useAppStore((s) => s.showAlert);
  const [photo, setPhoto] = useState(0);
  const [pastPhoto, setPastPhoto] = useState(false);
  const [more, setMore] = useState<StayDetails | 'loading' | 'failed'>('loading');
  const nights = nightsBetween(trip.checkIn, trip.checkOut);
  const photoHeight = Math.round(height * 0.5);
  const area = areaOf(stay);
  const hasMap = stay.latitude !== null && stay.longitude !== null;

  const loadMore = useCallback(() => {
    let live = true;
    setMore('loading');
    fetchStayDetails(stay.id)
      .then((d) => live && setMore(d))
      .catch(() => live && setMore('failed'));
    return () => { live = false; };
  }, [stay.id]);
  useEffect(loadMore, [loadMore]);

  // The details hold every photo; keep the ones already showing first.
  const extra = typeof more === 'object' ? more.photos : [];
  const photos = [...stay.photos, ...extra.filter((p) => !stay.photos.includes(p))];

  const openMap = () => {
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${stay.latitude},${stay.longitude}`)
      .catch(() => showAlert('Could not open the map', 'No app on this phone can open it.'));
  };
  const soon = () => showAlert('Booking opens soon', 'You will be able to book stays right here in Nexor very soon.');

  const rows: [string, string][] = [
    ['Stay', stay.kind.split(' in ')[0] || 'Stay'],
    ['Dates', `${shortDay(trip.checkIn)} – ${shortDay(trip.checkOut)}`],
    ['Guests', plural(trip.adults + trip.children, 'guest')],
  ];
  if (stay.details.length) rows.push(['Space', stay.details.join(' · ')]);
  rows.push(['Rating', stay.rating === null ? 'New listing' : `★ ${stay.rating}${stay.reviews ? `  (${plural(stay.reviews, 'review')})` : ''}`]);
  if (stay.freeCancellation) rows.push(['Cancellation', 'Free cancellation']);

  return (
    <View style={styles.container}>
      <StatusBar barStyle={pastPhoto ? 'dark-content' : 'light-content'} backgroundColor="transparent" translucent />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={100}
        onScroll={(e) => setPastPhoto(e.nativeEvent.contentOffset.y > photoHeight - insets.top - 40)}
      >
        <View style={{ height: photoHeight, backgroundColor: S.soft }}>
          <FlatList
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            data={photos}
            keyExtractor={(uri, i) => `${i}${uri}`}
            initialNumToRender={1}
            windowSize={3}
            getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
            onMomentumScrollEnd={(e) => setPhoto(Math.round(e.nativeEvent.contentOffset.x / width))}
            renderItem={({ item }) => <Image source={{ uri: item }} style={{ width, height: photoHeight }} resizeMode="cover" />}
          />
          <LinearGradient colors={['rgba(0,0,0,0.38)', 'rgba(0,0,0,0)']} style={styles.scrim} pointerEvents="none" />
          <View style={styles.photoFoot} pointerEvents="none">
            {!!area && (
              <View style={styles.area}>
                <Feather name="map-pin" size={14} color={S.ink} />
                <Text style={styles.areaText} numberOfLines={1}>{area}</Text>
              </View>
            )}
            <View style={styles.flex} />
            {photos.length > 1 && (
              <View style={styles.counter}><Text style={styles.counterText}>{photo + 1} / {photos.length}</Text></View>
            )}
          </View>
        </View>

        <LinearGradient colors={SHEET} style={[styles.sheet, { minHeight: height - photoHeight + 32 }]}>
          <Text style={styles.name}>{stay.name}</Text>

          <View style={styles.rows}>
            {rows.map(([k, v]) => (
              <View key={k} style={styles.row}>
                <Text style={styles.rowKey}>{k}</Text>
                <Text style={styles.rowValue}>{v}</Text>
              </View>
            ))}
          </View>

          {!!stay.summary && typeof more !== 'object' && <Text style={styles.summary}>{stay.summary}</Text>}

          {more === 'loading' ? <StayMore state="loading" />
            : more === 'failed' ? <StayMore state="failed" onRetry={loadMore} />
              : <StayMore state="ready" details={more} />}

          {stay.priceLines.length > 0 && (
            <View style={styles.priceBox}>
              <Text style={styles.priceTitle}>Price</Text>
              {stay.priceLines.map((p, i) => (
                <View key={i} style={styles.priceRow}>
                  <Text style={styles.priceLabel}>{p.label}</Text>
                  <Text style={[styles.priceAmount, p.amount < 0 && styles.good]}>{rupees(p.amount)}</Text>
                </View>
              ))}
              {stay.total !== null && !(stay.priceLines.length === 1 && stay.priceLines[0].amount === stay.total) && (
                <View style={[styles.priceRow, styles.totalRow]}>
                  <Text style={styles.totalLabel}>Total for {plural(nights, 'night')}</Text>
                  <Text style={styles.totalAmount}>{rupees(stay.total)}</Text>
                </View>
              )}
            </View>
          )}

          {hasMap && (
            <TouchableOpacity style={styles.mapLink} onPress={openMap} accessibilityRole="button">
              <Text style={styles.mapText}>See the area on a map</Text>
              <Feather name="arrow-up-right" size={18} color={S.ink} />
            </TouchableOpacity>
          )}
        </LinearGradient>
      </ScrollView>

      <TouchableOpacity style={[styles.back, { top: insets.top + 10 }]} onPress={() => navigation.goBack()} accessibilityLabel="Back">
        <Feather name="arrow-left" size={21} color={S.ink} />
      </TouchableOpacity>

      <View style={[styles.bar, { paddingBottom: insets.bottom + 14 }]} pointerEvents="box-none">
        <TouchableOpacity
          style={styles.book}
          activeOpacity={0.85}
          onPress={soon}
          accessibilityRole="button"
          accessibilityLabel="Booking opening soon"
          accessibilityHint="Booking is not available yet"
        >
          <Text style={styles.bookText}>Booking opening soon</Text>
          {stay.total !== null && <Text style={styles.bookPrice}>{rupees(stay.total)} for {plural(nights, 'night')}</Text>}
        </TouchableOpacity>
        {hasMap && (
          <TouchableOpacity style={styles.side} onPress={openMap} accessibilityLabel="See the area on a map">
            <Feather name="map-pin" size={20} color={S.ink} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: SHEET[SHEET.length - 1] },
  flex: { flex: 1 },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, height: 120 },
  photoFoot: { position: 'absolute', left: 18, right: 18, bottom: 48, flexDirection: 'row', alignItems: 'center' },
  area: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, borderRadius: 18, backgroundColor: S.accent, paddingHorizontal: 14, maxWidth: '70%' },
  areaText: { flexShrink: 1, fontSize: 14, fontWeight: '500', color: S.ink },
  counter: { height: 32, borderRadius: 16, backgroundColor: 'rgba(22,21,19,0.6)', paddingHorizontal: 12, justifyContent: 'center' },
  counterText: { color: S.white, fontSize: 13, fontWeight: '600' },
  back: { position: 'absolute', left: 18, width: 46, height: 46, borderRadius: 23, backgroundColor: S.white, alignItems: 'center', justifyContent: 'center' },
  sheet: { marginTop: -32, borderTopLeftRadius: 34, borderTopRightRadius: 34, paddingHorizontal: 24, paddingTop: 30 },
  name: { fontSize: 30, lineHeight: 36, fontWeight: '500', color: S.ink, letterSpacing: -0.7 },
  rows: { marginTop: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 50, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(22,21,19,0.22)' },
  rowKey: { fontSize: 15, color: '#4A5470' },
  rowValue: { flex: 1, fontSize: 15, fontWeight: '600', color: S.ink, textAlign: 'right' },
  summary: { fontSize: 15, lineHeight: 23, color: '#2B3247', marginTop: 20 },
  priceBox: { marginTop: 24, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.7)', padding: 18 },
  priceTitle: { fontSize: 17, fontWeight: '600', color: S.ink, marginBottom: 6 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 16, paddingVertical: 6 },
  priceLabel: { flex: 1, fontSize: 15, color: '#4A5470' },
  priceAmount: { fontSize: 15, fontWeight: '600', color: S.ink },
  good: { color: S.good },
  totalRow: { marginTop: 6, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(22,21,19,0.25)' },
  totalLabel: { flex: 1, fontSize: 16, fontWeight: '600', color: S.ink },
  totalAmount: { fontSize: 16, fontWeight: '700', color: S.ink },
  mapLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 56, marginTop: 16, paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(22,21,19,0.22)' },
  mapText: { fontSize: 15, fontWeight: '600', color: S.ink },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18 },
  book: { flex: 1, height: 60, borderRadius: 30, backgroundColor: S.action, alignItems: 'center', justifyContent: 'center' },
  bookText: { fontSize: 16, fontWeight: '600', color: S.white },
  bookPrice: { fontSize: 12, color: '#AEB8CC', marginTop: 1 },
  side: { width: 60, height: 60, borderRadius: 30, backgroundColor: S.white, alignItems: 'center', justifyContent: 'center' },
});
