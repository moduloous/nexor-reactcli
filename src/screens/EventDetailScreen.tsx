/** One event: pick a show and tickets, then book if they are free. */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, StatusBar, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { Text } from '../components/Text';
import { E, paperFor, Perforation } from '../components/events/EventTicket';
import {
  bookFreeTickets, createTicketCart, errorMessage, getEventDetails, getEventShows, getTicketBooking,
  isSwiggyDisconnected, TicketSelection,
} from '../api/swiggy.api';
import type { EventCard, EventDetails, Show, Ticket, TicketBooking } from '../api/swiggy.mappers';
import { useAppStore } from '../store/useAppStore';
import { CustomLoader } from '../components/CustomLoader';

const MAX_TICKETS = 20; // Swiggy's limit per booking
const money = (n: number) => (n === 0 ? 'Free' : `₹${n.toLocaleString('en-IN')}`);

export default function EventDetailScreen({ route, navigation }: any) {
  const card = route.params.event as EventCard;
  const insets = useSafeAreaInsets();
  const at = useAppStore((s) => s.userLocation);
  const showAlert = useAppStore((s) => s.showAlert);

  const [event, setEvent] = useState<EventDetails | null>(null);
  const [description, setDescription] = useState('');
  const [shows, setShows] = useState<Show[]>([]);
  const [nextFrom, setNextFrom] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const [show, setShow] = useState<Show | null>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [guests, setGuests] = useState(1);

  const [pricing, setPricing] = useState(false);
  const [review, setReview] = useState<{ key: string; selection: TicketSelection } | null>(null);
  const [placing, setPlacing] = useState(false);
  const [booking, setBooking] = useState<TicketBooking | null>(null);
  const submitted = useRef(false); // blocks a second booking from a double tap

  const reconnect = useCallback(() => navigation.replace('SwiggyConnect', { mode: 'events' }), [navigation]);

  const load = useCallback(async () => {
    if (!at) return;
    setLoading(true);
    setError('');
    try {
      const details = await getEventDetails(card.id, at);
      if (!details) throw new Error('no venue');
      setEvent(details);
      const found = await getEventShows(details.id, details.venueId, at);
      setDescription(found.description);
      setShows(found.shows);
      setNextFrom(found.nextFrom);
    } catch (e: any) {
      if (isSwiggyDisconnected(e)) { reconnect(); return; }
      setError(e?.message === 'no venue' ? "Swiggy hasn't shared a venue for this event yet." : errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [at, card.id, reconnect]);

  useEffect(() => { load(); }, [load]);

  const loadMore = async () => {
    if (!event || !at || !nextFrom || loadingMore) return;
    setLoadingMore(true);
    try {
      const found = await getEventShows(event.id, event.venueId, at, nextFrom);
      setShows((prev) => [...prev, ...found.shows.filter((s) => !prev.some((p) => p.id === s.id))]);
      setNextFrom(found.shows.length ? found.nextFrom : null);
      if (!found.shows.length) showAlert('No later dates', 'These are all the shows Swiggy has listed for the next month.');
    } catch (e) {
      showAlert("Couldn't load more dates", errorMessage(e));
    } finally {
      setLoadingMore(false);
    }
  };

  const chooseShow = (s: Show) => {
    setShow(s);
    setTicket(s.tickets.length === 1 && !noneLeft(s.tickets[0]) ? s.tickets[0] : null);
    setGuests(s.min);
  };
  const least = show?.min ?? 1;
  const most = Math.min(MAX_TICKETS, show?.max ?? MAX_TICKETS, show?.seats ?? MAX_TICKETS, ticket?.seats ?? MAX_TICKETS);
  const noneLeft = (t: Ticket) => t.seats !== undefined && t.seats < 1;
  const soldOut = (s: Show) => (s.seats !== undefined && s.seats < 1) || s.tickets.every(noneLeft);

  const reviewBooking = async () => {
    if (!event || !show || !ticket || !at || pricing) return;
    const selection: TicketSelection = {
      venueId: event.venueId, showId: show.id, ticketId: ticket.id, showTime: show.startsAt, guestCount: guests,
      lat: at.lat, lng: at.lng,
    };
    setPricing(true);
    try {
      const cart = await createTicketCart(selection);
      if (!cart) showAlert("Can't book these tickets", 'Swiggy says this selection is unavailable. Please pick another show.');
      else if (!cart.isFree) showAlert('These tickets are not free', 'Swiggy now charges for this selection. Paid booking is not available in Nexor yet.');
      else setReview({ key: cart.key, selection });
    } catch (e) {
      if (isSwiggyDisconnected(e)) reconnect();
      else showAlert("Can't book these tickets", errorMessage(e));
    } finally {
      setPricing(false);
    }
  };

  const confirm = async () => {
    if (!review || submitted.current) return;
    submitted.current = true;
    setPlacing(true);
    try {
      const placed = await bookFreeTickets(review.key, review.selection);
      if (!placed.orderId) throw new Error('unclear');
      setBooking(placed);
      setReview(null);
    } catch (e: any) {
      setReview(null);
      const status = e?.response?.status;
      if (status === 422 || status === 400 || status === 403 || status === 429) {
        // Swiggy refused it, so nothing was booked and trying again is safe.
        submitted.current = false;
        showAlert('Tickets not booked', isSwiggyDisconnected(e) ? 'Your Swiggy connection expired. Connect again to book.' : errorMessage(e));
      } else {
        // No clear answer: it may have gone through. Don't invite a duplicate.
        navigation.goBack();
        showAlert('Check your booking', "We couldn't confirm whether Swiggy booked these tickets. Check your bookings in the Swiggy app before trying again.");
      }
    } finally {
      setPlacing(false);
    }
  };

  // A new booking can take a moment to be confirmed.
  const pendingId = booking && !booking.confirmed ? booking.orderId : null;
  useEffect(() => {
    if (!pendingId) return;
    let checks = 0;
    const timer = setInterval(async () => {
      if (++checks >= 10) clearInterval(timer);
      try {
        const latest = await getTicketBooking(pendingId);
        if (latest.confirmed) setBooking({ orderId: pendingId, confirmed: true });
      } catch { /* the next check may succeed */ }
    }, 4000);
    return () => clearInterval(timer);
  }, [pendingId]);

  const paper = paperFor(card.id);
  const venue = event?.venue || card.venue;

  const renderBooked = () => booking && (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
      <Text style={styles.bookedTitle}>{booking.confirmed ? 'Your tickets are booked' : 'Waiting for Swiggy to confirm'}</Text>
      {!booking.confirmed && <Text style={styles.body}>This usually takes a moment. You can also check your bookings in the Swiggy app.</Text>}
      <View style={[styles.hero, styles.booked, { backgroundColor: paper }]}>
        <View style={styles.heroTop}>
          <Text style={styles.name}>{card.name}</Text>
          <Text style={styles.place}>{venue}</Text>
        </View>
        <Perforation />
        <View style={styles.heroBottom}>
          <Text style={styles.strong}>{show?.label}</Text>
          <Text style={styles.place}>{guests} × {ticket?.title}</Text>
          <Text style={styles.place}>Booking {booking.orderId}</Text>
        </View>
      </View>
      <TouchableOpacity style={styles.primary} onPress={() => navigation.popToTop()}>
        <Text style={styles.primaryText}>Done</Text>
      </TouchableOpacity>
    </ScrollView>
  );

  const renderEvent = () => (
    <>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, { backgroundColor: paper }]}>
          <View style={styles.heroTop}>
            <Text style={styles.name}>{card.name}</Text>
          </View>
          <Perforation />
          <View style={styles.heroBottom}>
            {!!venue && <Text style={styles.strong}>{venue}</Text>}
            {!!event?.address && <Text style={styles.place}>{event.address}</Text>}
          </View>
        </View>

        {!!description && <Text style={styles.body}>{description}</Text>}

        {loading ? (
          <CustomLoader size={44} style={styles.spinner} />
        ) : error ? (
          <View style={styles.problem}>
            <Text style={styles.body}>{error}</Text>
            <TouchableOpacity style={styles.secondary} onPress={load}><Text style={styles.secondaryText}>Try again</Text></TouchableOpacity>
          </View>
        ) : !shows.length ? (
          <Text style={styles.body}>No shows are open for booking in the next month.</Text>
        ) : (
          <>
            <Text style={styles.heading}>Pick a show</Text>
            <View style={styles.shows}>
              {shows.map((s) => {
                const active = show?.id === s.id;
                const gone = soldOut(s);
                return (
                  <TouchableOpacity
                    key={s.id}
                    style={[styles.show, active && styles.active, gone && styles.gone]}
                    disabled={gone}
                    onPress={() => chooseShow(s)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active, disabled: gone }}
                  >
                    <Text style={[styles.showText, active && styles.activeText]}>{s.label}</Text>
                    {gone && <Text style={styles.place}>Sold out</Text>}
                  </TouchableOpacity>
                );
              })}
            </View>
            {!!nextFrom && (
              <TouchableOpacity style={styles.more} onPress={loadMore} disabled={loadingMore}>
                {loadingMore ? <CustomLoader size={26} /> : <Text style={styles.moreText}>Show later dates</Text>}
              </TouchableOpacity>
            )}

            {show && (
              <>
                <Text style={styles.heading}>Tickets</Text>
                {show.tickets.map((t) => {
                  const active = ticket?.id === t.id;
                  return (
                    <TouchableOpacity
                      key={t.id}
                      style={[styles.ticket, active && styles.ticketActive, noneLeft(t) && styles.gone]}
                      disabled={noneLeft(t)}
                      onPress={() => { setTicket(t); setGuests(least); }}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: active }}
                    >
                      <View style={[styles.radio, active && styles.radioOn]}>{active && <View style={styles.dot} />}</View>
                      <View style={styles.ticketText}>
                        <Text style={styles.ticketTitle}>{t.title}</Text>
                        {active && !!t.terms && <Text style={styles.place}>{t.terms}</Text>}
                      </View>
                      <Text style={styles.strong}>{noneLeft(t) ? 'Sold out' : money(t.price)}</Text>
                    </TouchableOpacity>
                  );
                })}
              </>
            )}

            {ticket && (
              <View style={styles.guests}>
                <Text style={[styles.ticketTitle, styles.ticketText]}>How many?</Text>
                <TouchableOpacity style={[styles.step, guests <= least && styles.gone]} disabled={guests <= least} onPress={() => setGuests(guests - 1)} accessibilityLabel="One fewer ticket">
                  <Feather name="minus" size={18} color={E.ink} />
                </TouchableOpacity>
                <Text style={styles.count}>{guests}</Text>
                <TouchableOpacity style={[styles.step, guests >= most && styles.gone]} disabled={guests >= most} onPress={() => setGuests(guests + 1)} accessibilityLabel="One more ticket">
                  <Feather name="plus" size={18} color={E.ink} />
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
      </ScrollView>

      {ticket && (
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          {ticket.price > 0 ? (
            <>
              <Text style={styles.strong}>{guests} × {ticket.title}, {money(ticket.price * guests)}</Text>
              <Text style={styles.place}>Paid tickets can't be booked in Nexor yet. You can book this one in the Swiggy app.</Text>
            </>
          ) : (
            <TouchableOpacity style={[styles.primary, pricing && styles.gone]} disabled={pricing} onPress={reviewBooking}>
              {pricing ? <CustomLoader size={26} color="#FFFFFF" /> : <Text style={styles.primaryText}>Review {guests} free {guests === 1 ? 'ticket' : 'tickets'}</Text>}
            </TouchableOpacity>
          )}
        </View>
      )}
    </>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      <View style={styles.header}>
        {!booking && (
          <TouchableOpacity style={styles.back} onPress={() => navigation.goBack()} accessibilityLabel="Back">
            <Feather name="arrow-left" size={22} color={E.ink} />
          </TouchableOpacity>
        )}
      </View>
      {booking ? renderBooked() : renderEvent()}

      <Modal
        visible={!!review}
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        animationType="slide"
        onRequestClose={() => { if (!placing) setReview(null); }}
      >
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} disabled={placing} onPress={() => setReview(null)} accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <Text style={styles.sheetTitle}>Book {guests === 1 ? 'this ticket' : `these ${guests} tickets`}?</Text>
          <Text style={styles.strong}>{card.name}</Text>
          <Text style={styles.body}>{show?.label}{'\n'}{venue}{'\n'}{guests} × {ticket?.title}, free</Text>
          <TouchableOpacity style={[styles.primary, placing && styles.gone]} disabled={placing} onPress={confirm}>
            {placing ? <CustomLoader size={26} color="#FFFFFF" /> : <Text style={styles.primaryText}>Book for free</Text>}
          </TouchableOpacity>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFF' },
  header: { height: 52, paddingHorizontal: 16, justifyContent: 'center' },
  back: { width: 40, height: 48, justifyContent: 'center' },
  content: { paddingHorizontal: 16, paddingBottom: 28 },
  hero: { borderRadius: 28, overflow: 'hidden' },
  heroTop: { paddingHorizontal: 22, paddingTop: 28, paddingBottom: 18, gap: 6 },
  heroBottom: { paddingHorizontal: 22, paddingTop: 10, paddingBottom: 22, gap: 4 },
  name: { fontSize: 32, fontWeight: '700', color: E.ink, lineHeight: 38 },
  strong: { fontSize: 16, fontWeight: '700', color: E.ink, lineHeight: 22 },
  place: { fontSize: 14, color: E.muted, lineHeight: 20 },
  body: { fontSize: 15, color: E.muted, lineHeight: 23, marginTop: 16 },
  heading: { fontSize: 20, fontWeight: '700', color: E.ink, marginTop: 28, marginBottom: 12 },
  spinner: { marginTop: 48 },
  problem: { alignItems: 'flex-start', gap: 14 },
  shows: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  show: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 18, backgroundColor: E.soft },
  active: { backgroundColor: E.action },
  activeText: { color: '#FFF' },
  gone: { opacity: 0.45 },
  showText: { fontSize: 14, fontWeight: '600', color: E.ink },
  more: { alignSelf: 'flex-start', height: 44, justifyContent: 'center', marginTop: 6 },
  moreText: { fontSize: 14, fontWeight: '700', color: E.ink, textDecorationLine: 'underline' },
  ticket: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 18, backgroundColor: E.soft, marginBottom: 8, borderWidth: 2, borderColor: E.soft },
  ticketActive: { borderColor: E.action },
  ticketText: { flex: 1, gap: 4 },
  ticketTitle: { fontSize: 15, fontWeight: '600', color: E.ink, lineHeight: 21 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#9B95A8', alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: E.action },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: E.action },
  guests: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  step: { width: 44, height: 44, borderRadius: 22, backgroundColor: E.soft, alignItems: 'center', justifyContent: 'center' },
  count: { width: 48, textAlign: 'center', fontSize: 18, fontWeight: '700', color: E.ink },
  footer: { paddingHorizontal: 16, paddingTop: 12, gap: 2 },
  primary: { height: 56, borderRadius: 28, backgroundColor: E.action, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  primaryText: { fontSize: 16, fontWeight: '700', color: '#FFF' },
  secondary: { height: 48, borderRadius: 24, paddingHorizontal: 24, backgroundColor: E.soft, justifyContent: 'center' },
  secondaryText: { fontSize: 15, fontWeight: '700', color: E.ink },
  bookedTitle: { fontSize: 28, fontWeight: '700', color: E.ink, lineHeight: 34 },
  booked: { marginTop: 24, marginBottom: 20 },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(26,26,36,0.45)' },
  sheet: { marginTop: 'auto', backgroundColor: '#FFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 24 },
  sheetTitle: { fontSize: 22, fontWeight: '700', color: E.ink, marginBottom: 14 },
});
