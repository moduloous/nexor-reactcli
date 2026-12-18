import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import { Text } from '../Text';
import type { PackSize } from '../../api/swiggy.mappers';
import { useGroceryCart } from '../../store/useGroceryCart';
import { G } from './theme';

/** "Add" until the pack is in the cart, then a minus/plus control. */
export default function Stepper({ pack }: { pack: PackSize }) {
  const quantity = useGroceryCart((s) => s.lines.find((l) => l.pack.spinId === pack.spinId)?.quantity ?? 0);
  const change = useGroceryCart((s) => s.change);
  const full = pack.max !== undefined && quantity >= pack.max;
  const what = [pack.name, pack.size].filter(Boolean).join(' ');

  if (!pack.inStock && !quantity) return <Text style={styles.out}>Sold out</Text>;

  if (!quantity) {
    return (
      <TouchableOpacity style={styles.add} onPress={() => change(pack, 1)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Add ${what}`}>
        <Text style={styles.addText}>Add</Text>
      </TouchableOpacity>
    );
  }
  return (
    <View style={styles.stepper}>
      <TouchableOpacity style={styles.step} onPress={() => change(pack, -1)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Remove one ${what}`}>
        <Feather name="minus" size={15} color="#FFF" />
      </TouchableOpacity>
      <Text style={styles.quantity}>{quantity}</Text>
      <TouchableOpacity style={[styles.step, full && styles.full]} disabled={full} onPress={() => change(pack, 1)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Add one more ${what}`}>
        <Feather name="plus" size={15} color="#FFF" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  add: { height: 36, minWidth: 64, paddingHorizontal: 16, borderRadius: 12, backgroundColor: G.greenSoft, alignItems: 'center', justifyContent: 'center' },
  addText: { fontSize: 14, fontWeight: '700', color: G.green },
  stepper: { height: 36, width: 88, borderRadius: 12, backgroundColor: G.green, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  step: { width: 30, height: 36, alignItems: 'center', justifyContent: 'center' },
  full: { opacity: 0.35 },
  quantity: { fontSize: 14, fontWeight: '700', color: '#FFF' },
  out: { fontSize: 13, color: G.muted },
});
