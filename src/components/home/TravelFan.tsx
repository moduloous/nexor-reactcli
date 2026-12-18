/**
 * Three travel cards fanned out on Home. The middle card is in front; tapping a
 * side card brings it to the middle. "Book Now" opens Travel.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import MaterialDesignIcons from '@react-native-vector-icons/material-design-icons';
import { Text } from '../Text';
import type { Place } from '../../api/flights.api';

interface Pick { name: string; where: string; image: any; place: Place }

const PICKS: Pick[] = [
  { name: 'Andaman', where: 'Havelock, India', image: require('../../assets/stays/andaman.jpg'),
    place: { code: 'IXZ', kind: 'city', city: 'Andaman Islands', name: 'Andaman & Nicobar', country: 'India', countryCode: 'IN' } },
  { name: 'Santorini', where: 'Oia, Greece', image: require('../../assets/stays/santorini.jpg'),
    place: { code: 'JTR', kind: 'airport', city: 'Santorini', name: 'Santorini', country: 'Greece', countryCode: 'GR' } },
  { name: 'Bhutan', where: 'Paro, Bhutan', image: require('../../assets/stays/bhutan.jpg'),
    place: { code: 'PBH', kind: 'airport', city: 'Bhutan', name: 'Paro', country: 'Bhutan', countryCode: 'BT' } },
];

const INK = '#1F2333';

// Where each slot sits: left, middle (front), right.
const SLOTS = [
  { x: -1, rotate: -9, scale: 0.84, y: 18 },
  { x: 0, rotate: 0, scale: 1, y: 0 },
  { x: 1, rotate: 9, scale: 0.84, y: 18 },
];

export default function TravelFan({ onBook }: { onBook: (to: Place) => void }) {
  const { width } = useWindowDimensions();
  const cardW = Math.min(width * 0.5, 220);
  const cardH = cardW * 1.42;
  const spread = Math.min(width * 0.24, 108);

  // slotOf[i] = which slot card i is in.
  const [slotOf, setSlotOf] = useState([0, 1, 2]);
  const anims = useRef(PICKS.map((_, i) => new Animated.Value(i))).current;

  useEffect(() => {
    Animated.parallel(
      anims.map((a, i) =>
        Animated.timing(a, { toValue: slotOf[i], duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ),
    ).start();
  }, [slotOf, anims]);

  const bringForward = (i: number) => {
    const s = slotOf[i];
    if (s === 1) return;
    const front = slotOf.indexOf(1);
    setSlotOf((cur) => cur.map((v, k) => (k === i ? 1 : k === front ? s : v)));
  };

  const range = [0, 1, 2];
  // Front card drawn last.
  const order = PICKS.map((_, i) => i).sort((a, b) => (slotOf[a] === 1 ? 1 : 0) - (slotOf[b] === 1 ? 1 : 0));

  return (
    <View style={[styles.stage, { height: cardH + 56 }]}>
      {order.map((i) => {
        const p = PICKS[i];
        const a = anims[i];
        const front = slotOf[i] === 1;
        return (
          <Animated.View
            key={p.name}
            style={[
              styles.card,
              { width: cardW, height: cardH, left: (width - 40 - cardW) / 2 },
              {
                transform: [
                  { translateX: a.interpolate({ inputRange: range, outputRange: SLOTS.map((s) => s.x * spread) }) },
                  { translateY: a.interpolate({ inputRange: range, outputRange: SLOTS.map((s) => s.y) }) },
                  { rotate: a.interpolate({ inputRange: range, outputRange: SLOTS.map((s) => `${s.rotate}deg`) }) },
                  { scale: a.interpolate({ inputRange: range, outputRange: SLOTS.map((s) => s.scale) }) },
                ],
              },
            ]}
          >
            <Pressable style={styles.fill} onPress={() => (front ? onBook(p.place) : bringForward(i))} accessibilityLabel={p.name}>
              <View style={styles.photoWrap}>
                <Image source={p.image} style={styles.photo} resizeMode="cover" />
                <View style={styles.badge}><Text style={styles.badgeText}>Top rated</Text></View>
              </View>
              <View style={styles.plane}>
                <MaterialDesignIcons name="airplane" size={20} color="#FFFFFF" />
              </View>
              <View style={styles.meta}>
                <Text style={styles.name} numberOfLines={1}>{p.name}</Text>
                <Text style={styles.where} numberOfLines={1}>{p.where}</Text>
              </View>
              <TouchableOpacity style={styles.book} onPress={() => onBook(p.place)} activeOpacity={0.85}>
                <Text style={styles.bookText}>Book Now</Text>
              </TouchableOpacity>
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { marginTop: 18 },
  card: {
    position: 'absolute', top: 14, borderRadius: 26, backgroundColor: '#FFFFFF', padding: 8,
    shadowColor: '#1F2333', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 10,
  },
  fill: { flex: 1 },
  photoWrap: { flex: 1, borderRadius: 20, overflow: 'hidden', backgroundColor: '#EEF2F7' },
  photo: { width: '100%', height: '100%' },
  badge: {
    position: 'absolute', top: 10, left: 10, paddingHorizontal: 10, height: 24, borderRadius: 12,
    justifyContent: 'center', backgroundColor: 'rgba(31,35,51,0.55)',
  },
  badgeText: { fontSize: 10, fontWeight: '600', color: '#FFFFFF' },
  // The round plane button sits in a notch at the top-right corner, like the reference.
  plane: {
    position: 'absolute', top: -2, right: -2, width: 46, height: 46, borderRadius: 23, backgroundColor: INK,
    alignItems: 'center', justifyContent: 'center', borderWidth: 5, borderColor: '#FFFFFF',
  },
  meta: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6, paddingHorizontal: 6, paddingTop: 10 },
  name: { fontSize: 17, fontWeight: '600', color: INK, flexShrink: 1 },
  where: { fontSize: 10, color: '#6B7280', marginBottom: 2 },
  book: { height: 40, borderRadius: 20, backgroundColor: INK, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  bookText: { fontSize: 13, fontWeight: '600', color: '#FFFFFF' },
});
