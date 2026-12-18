import React from 'react';
import { Modal, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../Text';
import { percentOff, Product } from '../../api/swiggy.mappers';
import Stepper from './Stepper';
import { G, rupees } from './theme';

export default function SizeSheet({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!product} transparent statusBarTranslucent navigationBarTranslucent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <Text style={styles.title}>{product?.name}</Text>
        <ScrollView>
          {product?.packs.map((pack) => (
            <View key={pack.spinId} style={styles.row}>
              <View style={styles.text}>
                <Text style={styles.size}>{pack.size || pack.name}</Text>
                <View style={styles.prices}>
                  <Text style={styles.price}>{rupees(pack.price)}</Text>
                  {!!pack.mrp && <Text style={styles.mrp}>{rupees(pack.mrp)}</Text>}
                  {percentOff(pack) >= 5 && <Text style={styles.off}>{percentOff(pack)}% off</Text>}
                </View>
              </View>
              <Stepper pack={pack} />
            </View>
          ))}
        </ScrollView>
        <TouchableOpacity style={styles.done} onPress={onClose}><Text style={styles.doneText}>Done</Text></TouchableOpacity>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(10,25,16,0.45)' },
  sheet: { marginTop: 'auto', backgroundColor: '#FFF', paddingHorizontal: 20, paddingTop: 22, maxHeight: '70%', borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  title: { fontSize: 20, fontWeight: '700', color: G.ink, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14 },
  text: { flex: 1, paddingRight: 12, gap: 2 },
  size: { fontSize: 15, fontWeight: '600', color: G.ink },
  prices: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  price: { fontSize: 15, color: G.ink },
  mrp: { fontSize: 13, color: G.muted, textDecorationLine: 'line-through' },
  off: { fontSize: 13, fontWeight: '600', color: G.green },
  done: { height: 52, borderRadius: 18, backgroundColor: G.green, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  doneText: { fontSize: 16, fontWeight: '700', color: '#FFF' },
});
