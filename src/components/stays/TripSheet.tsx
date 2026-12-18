/** Dates and guests for a stay. */

import React, { memo, useCallback, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { Text } from '../Text';
import { plural, Trip } from '../../api/stays.api';
import { Month, monthsFrom, nightsBetween, pickDay, shortDay, toDay } from '../../lib/stayDates';
import { S } from './theme';

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

interface MonthProps { month: Month; today: string; checkIn: string; checkOut: string | null; onPick: (day: string) => void }

const MonthGrid = memo(({ month, today, checkIn, checkOut, onPick }: MonthProps) => (
  <View style={styles.month}>
    <Text style={styles.monthTitle}>{month.title}</Text>
    <View style={styles.grid}>
      {month.cells.map((day, i) => {
        if (!day) return <View key={`blank${i}`} style={styles.cell} />;
        const past = day < today;
        const end = day === checkIn || day === checkOut;
        const between = !!checkOut && day > checkIn && day < checkOut;
        return (
          <TouchableOpacity
            key={day}
            style={styles.cell}
            disabled={past}
            onPress={() => onPick(day)}
            accessibilityRole="button"
            accessibilityLabel={shortDay(day)}
            accessibilityState={{ disabled: past, selected: end || between }}
          >
            <View style={[styles.day, between && styles.between, end && styles.end]}>
              <Text style={[styles.dayText, past && styles.past, end && styles.endText]}>{Number(day.slice(8))}</Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  </View>
));

function Counter({ label, note, value, min, max, onChange }: {
  label: string; note: string; value: number; min: number; max: number; onChange: (n: number) => void;
}) {
  const button = (icon: 'minus' | 'plus', next: number, off: boolean) => (
    <TouchableOpacity
      style={[styles.step, off && styles.stepOff]}
      disabled={off}
      onPress={() => onChange(next)}
      accessibilityRole="button"
      accessibilityLabel={`${icon === 'plus' ? 'More' : 'Fewer'} ${label.toLowerCase()}`}
    >
      <Feather name={icon} size={18} color={S.action} />
    </TouchableOpacity>
  );
  return (
    <View style={styles.counter}>
      <View style={styles.counterText}>
        <Text style={styles.counterLabel}>{label}</Text>
        <Text style={styles.counterNote}>{note}</Text>
      </View>
      {button('minus', value - 1, value <= min)}
      <Text style={styles.count}>{value}</Text>
      {button('plus', value + 1, value >= max)}
    </View>
  );
}

/** Mount it only while open, so it always starts from the current trip. */
export default function TripSheet({ trip, onClose, onDone }: { trip: Trip; onClose: () => void; onDone: (trip: Trip) => void }) {
  const insets = useSafeAreaInsets();
  const [dates, setDates] = useState<{ checkIn: string; checkOut: string | null }>(trip);
  const [adults, setAdults] = useState(trip.adults);
  const [children, setChildren] = useState(trip.children);
  const { months, today } = useMemo(() => {
    const now = new Date();
    return { months: monthsFrom(now, 12), today: toDay(now) };
  }, []);
  const pick = useCallback((day: string) => setDates((d) => pickDay(day, d.checkIn, d.checkOut)), []);
  const { checkIn, checkOut } = dates;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={[StyleSheet.absoluteFill, styles.backdrop]} onPress={onClose} accessibilityLabel="Close" />
        <View style={styles.sheet}>
          <View style={styles.head}>
            <Text style={styles.title}>
              {shortDay(checkIn)}{checkOut ? ` to ${shortDay(checkOut)}` : ''}
            </Text>
            <TouchableOpacity onPress={onClose} hitSlop={12} accessibilityLabel="Close">
              <Feather name="x" size={24} color={S.ink} />
            </TouchableOpacity>
          </View>
          <View style={styles.week}>{WEEK.map((d, i) => <Text key={i} style={styles.weekDay}>{d}</Text>)}</View>
          <FlatList
            style={styles.months}
            data={months}
            keyExtractor={(m) => m.key}
            extraData={dates}
            initialNumToRender={2}
            windowSize={5}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => (
              <MonthGrid month={item} today={today} checkIn={checkIn} checkOut={checkOut} onPick={pick} />
            )}
          />
          <View style={[styles.foot, { paddingBottom: insets.bottom + 16 }]}>
            <Counter label="Adults" note="13 and older" value={adults} min={1} max={16} onChange={setAdults} />
            <Counter label="Children" note="2 to 12" value={children} min={0} max={15} onChange={setChildren} />
            <TouchableOpacity
              style={[styles.done, !checkOut && styles.doneOff]}
              disabled={!checkOut}
              onPress={() => checkOut && onDone({ checkIn, checkOut, adults, children })}
              accessibilityRole="button"
            >
              <Text style={styles.doneText}>
                {checkOut ? `Use ${plural(nightsBetween(checkIn, checkOut), 'night')}` : 'Choose check-out'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  backdrop: { backgroundColor: 'rgba(10,24,30,0.5)' },
  sheet: { marginTop: 'auto', height: '88%', backgroundColor: '#FFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 22, paddingBottom: 14 },
  title: { fontSize: 22, fontWeight: '700', color: S.ink },
  week: { flexDirection: 'row', paddingHorizontal: 16, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: S.line },
  weekDay: { flex: 1, textAlign: 'center', fontSize: 13, color: S.muted },
  months: { flex: 1 },
  month: { paddingHorizontal: 16, paddingTop: 18 },
  monthTitle: { fontSize: 16, fontWeight: '700', color: S.ink, marginLeft: 8, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.28%', height: 46, justifyContent: 'center' },
  day: { height: 40, alignItems: 'center', justifyContent: 'center' },
  between: { backgroundColor: S.soft },
  end: { backgroundColor: S.action, borderRadius: 20 },
  dayText: { fontSize: 15, color: S.ink },
  endText: { color: '#FFF', fontWeight: '700' },
  past: { color: '#B4C0C5' },
  foot: { paddingHorizontal: 20, paddingTop: 8, borderTopWidth: 1, borderTopColor: S.line },
  counter: { flexDirection: 'row', alignItems: 'center', height: 64 },
  counterText: { flex: 1 },
  counterLabel: { fontSize: 16, fontWeight: '600', color: S.ink },
  counterNote: { fontSize: 13, color: S.muted, marginTop: 1 },
  step: { width: 44, height: 44, borderRadius: 22, backgroundColor: S.soft, alignItems: 'center', justifyContent: 'center' },
  stepOff: { opacity: 0.4 },
  count: { width: 44, textAlign: 'center', fontSize: 16, fontWeight: '700', color: S.ink },
  done: { height: 54, borderRadius: 27, backgroundColor: S.action, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  doneOff: { opacity: 0.45 },
  doneText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
});
