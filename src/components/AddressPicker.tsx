import React from 'react';
import { FlatList, Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './Text';
import type { Address } from '../api/swiggy.mappers';

interface Props {
  visible: boolean;
  addresses: Address[];
  selectedId?: string;
  onSelect: (a: Address) => void;
  onClose: () => void;
}

export default function AddressPicker({ visible, addresses, selectedId, onSelect, onClose }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <Text style={styles.title}>Deliver to</Text>
        <FlatList
          data={addresses}
          keyExtractor={(a) => a.id}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.row} onPress={() => onSelect(item)}>
              <View style={styles.rowText}>
                <Text style={styles.label}>{item.label}</Text>
                {!!item.detail && <Text style={styles.detail} numberOfLines={2}>{item.detail}</Text>}
              </View>
              {item.id === selectedId && <Feather name="check" size={20} color="#1A1A24" />}
            </TouchableOpacity>
          )}
        />
        <Text style={styles.hint}>These are your saved Swiggy addresses. Add or edit them in the Swiggy app.</Text>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { marginTop: 'auto', backgroundColor: '#FFF', paddingHorizontal: 20, paddingTop: 20, maxHeight: '65%', borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  title: { fontSize: 20, fontWeight: '700', color: '#1A1A24', marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F0EEF6' },
  rowText: { flex: 1, paddingRight: 12 },
  label: { fontSize: 15, fontWeight: '600', color: '#1A1A24' },
  detail: { fontSize: 13, color: '#706B82', marginTop: 2, lineHeight: 18 },
  hint: { fontSize: 12, color: '#706B82', marginTop: 14, lineHeight: 17 },
});
