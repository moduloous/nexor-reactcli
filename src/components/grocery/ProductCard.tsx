import React, { memo } from 'react';
import { Image, StyleSheet, TouchableOpacity, View } from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import { Text } from '../Text';
import { percentOff, Product } from '../../api/swiggy.mappers';
import Stepper from './Stepper';
import { G, rupees } from './theme';

interface Props { product: Product; width: number; onChooseSize: (p: Product) => void }

function ProductCard({ product, width, onChooseSize }: Props) {
  const pack = product.packs.find((p) => p.inStock) ?? product.packs[0];
  const off = percentOff(pack);
  const manySizes = product.packs.length > 1;

  return (
    <View style={{ width }}>
      <View style={[styles.photo, { height: width * 0.92 }]}>
        {pack.image ? (
          <Image source={{ uri: pack.image }} style={styles.image} resizeMode="cover" />
        ) : (
          <Feather name="shopping-bag" size={28} color="#B5C2B8" />
        )}
        {off >= 5 && <View style={styles.badge}><Text style={styles.badgeText}>{off}% off</Text></View>}
      </View>

      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={2}>{product.name}</Text>
        {manySizes ? (
          <TouchableOpacity style={styles.sizes} onPress={() => onChooseSize(product)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Choose a size of ${product.name}`}>
            <Text style={styles.sizeLink} numberOfLines={1}>{pack.size || 'Choose size'}</Text>
            <Feather name="chevron-down" size={14} color={G.green} />
          </TouchableOpacity>
        ) : (
          <Text style={styles.size} numberOfLines={1}>{pack.size}</Text>
        )}
      </View>

      <View style={styles.bottom}>
        <View style={styles.prices}>
          <Text style={styles.price}>{rupees(pack.price)}</Text>
          {!!pack.mrp && <Text style={styles.mrp}>{rupees(pack.mrp)}</Text>}
        </View>
        <Stepper pack={pack} />
      </View>
    </View>
  );
}

export default memo(ProductCard);

const styles = StyleSheet.create({
  photo: { borderRadius: 20, backgroundColor: G.tile, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  badge: { position: 'absolute', top: 10, left: 10, backgroundColor: G.deal, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: '700', color: G.ink },
  // Room for a two-line name, so prices stay level across a row.
  info: { height: 62, marginTop: 10 },
  name: { fontSize: 15, fontWeight: '600', color: G.ink, lineHeight: 20 },
  size: { fontSize: 13, color: G.muted, height: 18, marginTop: 2 },
  sizes: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 18, marginTop: 2 },
  sizeLink: { fontSize: 13, fontWeight: '500', color: G.green, flexShrink: 1 },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, height: 40 },
  prices: { flexShrink: 1 },
  price: { fontSize: 16, fontWeight: '700', color: G.ink },
  mrp: { fontSize: 12, color: G.muted, textDecorationLine: 'line-through' },
});
