import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from './Text';

/** Shown in place of the catalogue when Swiggy isn't linked or has expired. */
export default function ConnectSwiggyNotice({ onConnect }: { onConnect: () => void }) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Connect Swiggy to continue</Text>
      <Text style={styles.body}>
        Food, groceries and events come from Swiggy. Sign in once and we'll keep you connected.
      </Text>
      <TouchableOpacity style={styles.button} onPress={onConnect}>
        <Text style={styles.buttonText}>Connect Swiggy</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  title: { fontSize: 20, fontWeight: '700', color: '#1A1A24', marginBottom: 8, textAlign: 'center' },
  body: { fontSize: 14, color: '#706B82', lineHeight: 21, textAlign: 'center', marginBottom: 24 },
  button: { backgroundColor: '#302D3A', borderRadius: 26, paddingHorizontal: 32, paddingVertical: 15 },
  buttonText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
});
