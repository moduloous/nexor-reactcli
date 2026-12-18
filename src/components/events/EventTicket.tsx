import React, { memo } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '../Text';
import type { EventCard } from '../../api/swiggy.mappers';

/** Swiggy sends no event artwork, so colour and type do the work. */
const PAPERS = ['#E4DAF6', '#FBE3A9', '#CDE9F6', '#F9D3CF', '#CDEFD9'];

export const E = { ink: '#1A1A24', muted: '#5B5768', soft: '#F3F1F8', action: '#302D3A', error: '#B3261E' };

/** The same event keeps its colour on every screen. */
export function paperFor(id: string): string {
  let sum = 0;
  for (let i = 0; i < id.length; i++) sum = (sum * 31 + id.charCodeAt(i)) % 9973;
  return PAPERS[sum % PAPERS.length];
}

const DASHES = Array.from({ length: 24 }, (_, i) => i);

/** The torn line between a ticket and its stub. */
export function Perforation({ background = '#FFFFFF' }: { background?: string }) {
  return (
    <View style={styles.tear}>
      <View style={[styles.notch, styles.notchLeft, { backgroundColor: background }]} />
      <View style={styles.dashes}>
        {DASHES.map((i) => <View key={i} style={styles.dash} />)}
      </View>
      <View style={[styles.notch, styles.notchRight, { backgroundColor: background }]} />
    </View>
  );
}

function EventTicket({ event, onPress }: { event: EventCard; onPress: (event: EventCard) => void }) {
  return (
    <TouchableOpacity
      style={[styles.ticket, { backgroundColor: paperFor(event.id) }]}
      activeOpacity={0.85}
      accessibilityRole="button"
      onPress={() => onPress(event)}
    >
      <View style={styles.main}>
        <Text style={styles.name} numberOfLines={3}>{event.name}</Text>
        {!!event.venue && <Text style={styles.venue} numberOfLines={2}>{event.venue}</Text>}
      </View>
      <Perforation />
      <View style={styles.stub}>
        <Text style={styles.date} numberOfLines={2}>{event.date || 'See dates'}</Text>
        {!!event.price && <Text style={styles.price} numberOfLines={1}>{event.price}</Text>}
      </View>
    </TouchableOpacity>
  );
}

export default memo(EventTicket);

const styles = StyleSheet.create({
  ticket: { borderRadius: 24, overflow: 'hidden' },
  main: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12, minHeight: 112 },
  name: { fontSize: 24, fontWeight: '700', color: E.ink, lineHeight: 29 },
  venue: { fontSize: 14, color: E.muted, lineHeight: 20, marginTop: 6 },
  tear: { height: 20, justifyContent: 'center' },
  notch: { position: 'absolute', width: 20, height: 20, borderRadius: 10 },
  notchLeft: { left: -10 },
  notchRight: { right: -10 },
  dashes: { marginHorizontal: 22, flexDirection: 'row', justifyContent: 'space-between' },
  dash: { width: 7, height: 2, borderRadius: 1, backgroundColor: 'rgba(26,26,36,0.25)' },
  stub: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 18 },
  date: { fontSize: 15, fontWeight: '600', color: E.ink, flex: 1 },
  price: { fontSize: 17, fontWeight: '700', color: E.ink, maxWidth: '50%' },
});
