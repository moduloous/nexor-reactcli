/** Events near the user, from Swiggy Scenes. */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler, FlatList, RefreshControl, ScrollView, StyleSheet, TouchableOpacity, View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { Text } from '../components/Text';
import { TextInput } from '../components/TextInput';
import ConnectSwiggyNotice from '../components/ConnectSwiggyNotice';
import EventTicket, { E } from '../components/events/EventTicket';
import { useOnOpen } from '../navigation/serviceTransition';
import { discoverEvents, errorMessage, forgetRecent, getGenreEvents, isSwiggyDisconnected, searchEvents } from '../api/swiggy.api';
import type { EventCard, EventGenre } from '../api/swiggy.mappers';
import { useAppStore } from '../store/useAppStore';
import FocusedStatusBar from '../components/FocusedStatusBar';
import { CustomLoader } from '../components/CustomLoader';

type Phase = 'loading' | 'ready' | 'error' | 'disconnected';

export default function EventsScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const at = useAppStore((s) => s.userLocation);
  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState('');
  const [genres, setGenres] = useState<EventGenre[]>([]);
  const [genre, setGenre] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [events, setEvents] = useState<EventCard[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const run = useRef(0); // ignore replies to an earlier choice

  const show = useCallback(async (request: () => Promise<EventCard[]>, quiet = false) => {
    const mine = ++run.current;
    if (!quiet) setPhase('loading');
    try {
      const list = await request();
      if (mine !== run.current) return;
      setEvents(list);
      setPhase('ready');
    } catch (e) {
      if (mine !== run.current) return;
      if (isSwiggyDisconnected(e)) { setPhase('disconnected'); return; }
      setError(errorMessage(e));
      setPhase('error');
    }
  }, []);

  const load = useCallback((genreId: string | null, query: string, quiet = false) => {
    if (!at) {
      setError('Turn on location and restart Nexor to see events near you.');
      setPhase('error');
      return Promise.resolve();
    }
    return show(async () => {
      if (query) return searchEvents(query, at);
      if (genreId) return getGenreEvents(genreId, at);
      const found = await discoverEvents(at);
      setGenres(found.genres);
      return found.events;
    }, quiet);
  }, [at, show]);

  useOnOpen(useCallback(() => { load(null, ''); }, [load]));

  const query = text.trim().length > 1 ? text.trim() : '';
  const searched = useRef('');
  useEffect(() => {
    if (query === searched.current) return;
    const timer = setTimeout(() => {
      searched.current = query;
      setGenre(null);
      load(null, query);
    }, query ? 450 : 0);
    return () => clearTimeout(timer);
  }, [query, load]);

  const chooseGenre = (id: string | null) => {
    searched.current = '';
    setText('');
    setGenre(id);
    load(id, '');
  };

  // Android back undoes a filter or search before leaving.
  const filtered = !!genre || !!text;
  useFocusEffect(useCallback(() => {
    if (!filtered) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      searched.current = '';
      setText('');
      setGenre(null);
      load(null, '');
      return true;
    });
    return () => sub.remove();
  }, [filtered, load]));

  const refresh = async () => {
    setRefreshing(true);
    forgetRecent();
    await load(genre, query, true);
    setRefreshing(false);
  };

  const open = useCallback((event: EventCard) => navigation.navigate('EventDetail', { event }), [navigation]);
  const usable = phase !== 'disconnected';

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <FocusedStatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      <View style={styles.header}>
        <TouchableOpacity style={styles.back} onPress={() => navigation.goBack()} accessibilityLabel="Back">
          <Feather name="arrow-left" size={22} color={E.ink} />
        </TouchableOpacity>
        <Text style={styles.title}>Events near you</Text>
      </View>

      {usable && (
        <View style={styles.search}>
          <Feather name="search" size={19} color={E.muted} />
          <TextInput
            style={styles.input}
            placeholder="Search an artist or show"
            placeholderTextColor={E.muted}
            value={text}
            onChangeText={setText}
            returnKeyType="search"
          />
          {!!text && (
            <TouchableOpacity onPress={() => setText('')} hitSlop={10} accessibilityLabel="Clear search">
              <Feather name="x" size={19} color={E.muted} />
            </TouchableOpacity>
          )}
        </View>
      )}

      {usable && genres.length > 0 && (
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.genres} keyboardShouldPersistTaps="handled">
            {[{ id: null, label: 'All' }, ...genres].map((g) => {
              const active = !query && genre === g.id;
              return (
                <TouchableOpacity
                  key={g.id ?? 'all'}
                  style={[styles.genre, active && styles.genreActive]}
                  onPress={() => chooseGenre(g.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.genreText, active && styles.genreTextActive]}>{g.label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {phase === 'disconnected' ? (
        <ConnectSwiggyNotice onConnect={() => navigation.replace('SwiggyConnect', { mode: 'events' })} />
      ) : phase === 'loading' ? (
        <View style={styles.center}><CustomLoader size={44} /></View>
      ) : phase === 'error' ? (
        <View style={styles.center}>
          <Text style={styles.message}>{error}</Text>
          {at && (
            <TouchableOpacity style={styles.retry} onPress={() => load(genre, query)}>
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={events}
          keyExtractor={(e) => e.id}
          renderItem={({ item }) => <EventTicket event={item} onPress={open} />}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[E.action]} />}
          ListEmptyComponent={
            <Text style={styles.empty}>
              {query
                ? 'No artist or show matches that name.'
                : 'Swiggy has no events listed near you right now.'}
            </Text>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFF' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, height: 56 },
  back: { width: 40, height: 48, justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '700', color: E.ink },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, marginHorizontal: 16, marginTop: 8, paddingHorizontal: 18, borderRadius: 26, backgroundColor: E.soft },
  input: { flex: 1, fontSize: 15, color: E.ink, paddingVertical: 0 },
  genres: { paddingHorizontal: 16, paddingTop: 14, gap: 8 },
  genre: { height: 40, paddingHorizontal: 18, borderRadius: 20, backgroundColor: E.soft, justifyContent: 'center' },
  genreActive: { backgroundColor: E.action },
  genreText: { fontSize: 14, fontWeight: '600', color: E.ink },
  genreTextActive: { color: '#FFF' },
  list: { paddingHorizontal: 16, paddingTop: 18, gap: 14, flexGrow: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  message: { fontSize: 15, color: E.ink, textAlign: 'center', lineHeight: 22, marginBottom: 20 },
  empty: { fontSize: 15, color: E.muted, textAlign: 'center', lineHeight: 22, marginTop: 72, paddingHorizontal: 24 },
  retry: { backgroundColor: E.action, borderRadius: 26, paddingHorizontal: 30, paddingVertical: 15 },
  retryText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
});
