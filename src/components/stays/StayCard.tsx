import React, { memo } from 'react';
import { Image, StyleSheet, TouchableOpacity, View } from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import { Text } from '../Text';
import { plural, rupees, Stay } from '../../api/stays.api';
import { S } from './theme';

/** "Flat in Calangute" gives "Calangute". */
export const areaOf = (stay: Stay) => stay.kind.split(' in ').slice(1).join(' in ');

export function Rating({ stay }: { stay: Stay }) {
  const label = stay.rating === null
    ? 'New listing'
    : `Rated ${stay.rating} out of 5, ${plural(stay.reviews, 'review')}`;
  return (
    <View style={styles.rating} accessible accessibilityLabel={label}>
      <Text style={styles.star}>★</Text>
      <Text style={styles.ratingText}>{stay.rating === null ? 'New' : stay.rating}</Text>
    </View>
  );
}

function StayCard({ stay, nights, onPress }: { stay: Stay; nights: number; onPress: (stay: Stay) => void }) {
  const line = [stay.kind, stay.details[0]].filter(Boolean).join(' • ');
  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.92} accessibilityRole="button" onPress={() => onPress(stay)}>
      <View style={styles.photo}>
        <Feather name="image" size={28} color={S.muted} />
        {!!stay.photos[0] && <Image source={{ uri: stay.photos[0] }} style={StyleSheet.absoluteFill} resizeMode="cover" />}
        <View style={styles.ratingSpot}><Rating stay={stay} /></View>
      </View>
      <Text style={styles.name} numberOfLines={1}>{stay.name}</Text>
      {!!line && <Text style={styles.line} numberOfLines={1}>{line}</Text>}
      <View style={styles.price}>
        {stay.total !== null ? (
          <Text style={styles.priceText}>
            {rupees(stay.total / nights)} / night
            <Text style={styles.priceTotal}>  ·  {rupees(stay.total)} for {plural(nights, 'night')}</Text>
          </Text>
        ) : <Text style={styles.priceText}>See details</Text>}
      </View>
    </TouchableOpacity>
  );
}

export default memo(StayCard);

const styles = StyleSheet.create({
  card: { backgroundColor: S.accent, borderRadius: 34, padding: 10, paddingBottom: 12 },
  photo: { height: 216, borderRadius: 26, overflow: 'hidden', backgroundColor: S.soft, alignItems: 'center', justifyContent: 'center' },
  ratingSpot: { position: 'absolute', top: 12, left: 12 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: S.white, borderRadius: 16, paddingHorizontal: 11, height: 32 },
  star: { fontSize: 15, color: S.star },
  ratingText: { fontSize: 14, fontWeight: '600', color: S.ink },
  name: { fontSize: 20, fontWeight: '600', color: S.ink, marginTop: 14, marginHorizontal: 8, letterSpacing: -0.3 },
  line: { fontSize: 14, color: '#2E3C5C', marginTop: 3, marginHorizontal: 8 },
  price: { height: 52, borderRadius: 26, backgroundColor: S.action, alignItems: 'center', justifyContent: 'center', marginTop: 14, paddingHorizontal: 16 },
  priceText: { fontSize: 16, fontWeight: '600', color: S.white },
  priceTotal: { fontSize: 14, fontWeight: '400', color: '#AEB8CC' },
});
