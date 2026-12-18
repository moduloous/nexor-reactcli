/**
 * swiggy.api.ts
 * All Swiggy-related API calls — OAuth connect + food/grocery data from the MCP backend.
 */

import api from './client';
import { sha256 } from 'js-sha256';
import base64 from 'base-64';
import { useAppStore } from '../store/useAppStore';
import {
  Address, Bill, CartOptions, ChoiceGroup, DishOptions, EventCard, EventDetails, EventGenre, MenuSection, Picked, Product, Restaurant, TicketBooking, TicketCart,
  findCartItem, toAddresses, toBill, toBooking, toCartOptions, toDishOptions, toEventDetails, toEvents, toGenres, toMenu, toOrderResult, toProducts,
  toRestaurants, toShows, toTicketCart, unwrap,
} from './swiggy.mappers';

// ─── PKCE Helpers ──────────────────────────────────────────────────────────────

function generateRandomString(length: number): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

function generateCodeChallenge(verifier: string): string {
  const hashArray = sha256.array(verifier);
  const hashString = String.fromCharCode.apply(null, hashArray);
  return base64
    .encode(hashString)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

// We use localhost because Swiggy accepts it for native clients. The WebView
// intercepts this address before it loads.
export const SWIGGY_REDIRECT_URI = 'http://localhost:3000/api/swiggy/callback';

/** Generate the Swiggy OAuth URL for the in-app WebView */
export function getSwiggyOAuthUrl() {
  const codeVerifier = generateRandomString(64);
  const state = generateRandomString(24);
  const params = new URLSearchParams({
    client_id: 'nexor',
    redirect_uri: SWIGGY_REDIRECT_URI,
    response_type: 'code',
    code_challenge: generateCodeChallenge(codeVerifier),
    code_challenge_method: 'S256',
    scope: 'mcp:tools',
    state,
  });
  return { authUrl: `https://mcp.swiggy.com/auth/authorize?${params.toString()}`, codeVerifier, state };
}

/** Exchange authorization code for token; the backend stores it for this user */
export async function exchangeSwiggyToken(code: string, codeVerifier: string) {
  await api.post('/swiggy/auth/token', { code, codeVerifier, redirectUri: SWIGGY_REDIRECT_URI });
  forgetRecent();
}

/** 'unknown' when the backend can't be reached, so callers don't nag the user */
export async function fetchSwiggyStatus(): Promise<'unknown' | 'connected' | 'disconnected'> {
  try {
    const res = await api.get('/swiggy/auth/status');
    return unwrap(res.data)?.connected ? 'connected' : 'disconnected';
  } catch {
    return 'unknown';
  }
}

// ─── Errors ────────────────────────────────────────────────────────────────────

/** True when the Swiggy link is missing or has expired (also updates the store) */
export function isSwiggyDisconnected(e: any): boolean {
  const gone = e?.response?.data?.message === 'SWIGGY_NOT_CONNECTED';
  if (gone) useAppStore.getState().setSwiggyStatus('disconnected');
  return gone;
}

export function errorMessage(e: any): string {
  const msg = e?.response?.data?.message;
  if (typeof msg === 'string' && msg) return msg;
  if (!e?.response) return "Can't reach Nexor right now. Check your connection and try again.";
  return 'Something went wrong. Please try again.';
}

// ─── Recent answers ────────────────────────────────────────────────────────────

// Swiggy limits how often each account may call it, so going back and forth
// between screens reuses what was just loaded. Carts and orders never do.
const KEEP_FOR = 5 * 60 * 1000;
const recent = new Map<string, { at: number; answer: Promise<any> }>();

function browse<T>(path: string, params: object, read: (raw: any) => T): Promise<T> {
  // The session is part of the key, so accounts never see each other's data.
  const key = [useAppStore.getState().accessToken, path, JSON.stringify(params)].join(' ');
  const known = recent.get(key);
  if (known && Date.now() - known.at < KEEP_FOR) return known.answer;
  const answer = api.get(path, { params }).then((res) => read(unwrap(res.data)));
  recent.set(key, { at: Date.now(), answer });
  answer.catch(() => { if (recent.get(key)?.answer === answer) recent.delete(key); });
  return answer;
}

/** For pull to refresh, and when another account connects. */
export const forgetRecent = () => recent.clear();

// ─── Food Delivery ─────────────────────────────────────────────────────────────

/** A saved Swiggy address, or plain coordinates for browsing without one */
export interface FoodLocation { addressId?: string; lat?: number; lng?: number }

export async function getSwiggyAddresses(): Promise<Address[]> {
  return browse('/swiggy/food/addresses', {}, toAddresses);
}

export async function searchSwiggyRestaurants(loc: FoodLocation, query = '', offset = 0): Promise<Restaurant[]> {
  return browse('/swiggy/food/restaurants', { ...loc, query, offset }, toRestaurants);
}

export async function getRestaurantMenu(restaurantId: string, loc: FoodLocation, page = 1): Promise<MenuSection[]> {
  return browse(`/swiggy/food/restaurants/${restaurantId}/menu`, { ...loc, page }, toMenu);
}

/**
 * Sizes and extras only come with a dish search inside the restaurant. The
 * search finds nothing for names with notes in brackets, so leave those out.
 */
export async function getDishOptions(restaurantId: string, dish: { id: string; name: string }, loc: FoodLocation): Promise<DishOptions | null> {
  const name = dish.name.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim() || dish.name;
  const shorter = name.split(' ').slice(0, 3).join(' ');
  for (const query of [...new Set([name, shorter])]) {
    const found = await browse('/swiggy/food/dishes', { ...loc, query, restaurantId }, (raw) => raw);
    const options = toDishOptions(found, dish.id);
    if (options) return options;
  }
  return null;
}

// There is one Swiggy cart, so changes to it must never overlap: a late price
// check could otherwise replace the dishes someone is about to order.
let cartWork: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = cartWork.then(work, work);
  cartWork = next.catch(() => {});
  return next;
}

interface FoodItem { itemId: string; quantity: number; variants?: object[]; variantsV2?: object[]; addons?: object[] }

/** `wanted` is asked when its turn comes, so an outdated change is skipped. */
export function updateSwiggyCart(
  addressId: string, restaurantId: string, items: FoodItem[], wanted: () => boolean = () => true,
): Promise<Bill | null> {
  return inTurn(async () => (!wanted() ? null : toBill(unwrap((await api.post('/swiggy/food/cart', { addressId, restaurantId, items })).data))));
}

export function clearSwiggyCart(): Promise<void> {
  return inTurn(async () => { await api.post('/swiggy/food/cart/clear'); });
}

export interface DishCheck { copy: number; options: CartOptions; price: number; soldOut: boolean }

/**
 * Puts one dish in the Swiggy cart to learn whether its options go together
 * and what they cost; the prices beside the options are not reliable. Returns
 * null if Swiggy refuses the combination.
 */
export async function checkDish(
  addressId: string, restaurantId: string, dishId: string, groups: ChoiceGroup[], picked: Picked, copies: number[],
  wanted: () => boolean,
): Promise<DishCheck | null> {
  for (const copy of copies) {
    if (!wanted()) return null;
    const options = toCartOptions(groups, picked, copy);
    let bill: Bill | null = null;
    try {
      bill = await updateSwiggyCart(addressId, restaurantId, [{ itemId: dishId, quantity: 1, ...options.send }], wanted);
    } catch (e: any) {
      if (e?.response?.status !== 422) throw e; // 422 is Swiggy saying no
    }
    const item = bill && !bill.optionIssue ? findCartItem(bill, dishId, options.ids) : undefined;
    if (item?.menuPrice !== undefined) return { copy, options, price: item.menuPrice, soldOut: !item.available };
  }
  return null;
}

export async function getSwiggyBill(addressId: string, restaurantName: string): Promise<Bill> {
  const res = await api.get('/swiggy/food/cart', { params: { addressId, restaurantName } });
  return toBill(unwrap(res.data));
}

export async function placeSwiggyOrder(addressId: string, paymentMethod: string) {
  const res = await api.post('/swiggy/food/orders', { addressId, paymentMethod });
  return toOrderResult(unwrap(res.data));
}

export async function trackSwiggyOrder(orderId: string) {
  const res = await api.get(`/swiggy/food/orders/${encodeURIComponent(orderId)}/track`);
  return unwrap(res.data);
}

// ─── Instamart ────────────────────────────────────────────────────────────────

export async function searchInstamartProducts(addressId: string, query: string): Promise<Product[]> {
  return browse('/swiggy/instamart/products', { addressId, query }, toProducts);
}

export async function updateInstamartCart(
  selectedAddressId: string,
  items: { spinId: string; skuId?: string; quantity: number }[],
): Promise<Bill> {
  return toBill(unwrap((await api.post('/swiggy/instamart/cart', { selectedAddressId, items })).data));
}

export async function getInstamartBill(): Promise<Bill> {
  const res = await api.get('/swiggy/instamart/cart');
  return toBill(unwrap(res.data));
}

export async function placeInstamartOrder(addressId: string, paymentMethod: string) {
  const res = await api.post('/swiggy/instamart/orders', { addressId, paymentMethod });
  return toOrderResult(unwrap(res.data));
}

// ─── Scenes (events) ──────────────────────────────────────────────────────────

export interface Coordinates { lat: number; lng: number }

export interface TicketSelection extends Coordinates {
  venueId: string;
  showId: number;
  ticketId: string;
  showTime: number;
  guestCount: number;
}

export async function discoverEvents(at: Coordinates): Promise<{ events: EventCard[]; genres: EventGenre[] }> {
  return browse('/swiggy/scenes/events', at, (raw) => ({ events: toEvents(raw), genres: toGenres(raw) }));
}

export async function getGenreEvents(genreId: string, at: Coordinates): Promise<EventCard[]> {
  const res = await api.get(`/swiggy/scenes/collections/${encodeURIComponent(genreId)}`, { params: at });
  return toEvents(unwrap(res.data));
}

/** Matches artist and show names only, across every city. */
export async function searchEvents(query: string, at: Coordinates): Promise<EventCard[]> {
  const res = await api.get('/swiggy/scenes/search', { params: { query, ...at } });
  return toEvents(unwrap(res.data));
}

export async function getEventDetails(eventId: string, at: Coordinates): Promise<EventDetails | null> {
  const res = await api.get(`/swiggy/scenes/events/${encodeURIComponent(eventId)}`, { params: at });
  return toEventDetails(unwrap(res.data));
}

export async function getEventShows(eventId: string, venueId: string, at: Coordinates, from?: number) {
  const res = await api.get(`/swiggy/scenes/events/${encodeURIComponent(eventId)}/shows`, {
    params: { venueId, ...at, from },
  });
  return toShows(unwrap(res.data));
}

export async function createTicketCart(selection: TicketSelection): Promise<TicketCart | null> {
  return toTicketCart(unwrap((await api.post('/swiggy/scenes/cart', selection)).data));
}

export async function bookFreeTickets(cartKey: string, selection: TicketSelection): Promise<TicketBooking> {
  return toBooking(unwrap((await api.post('/swiggy/scenes/bookings', { cartKey, ...selection })).data));
}

export async function getTicketBooking(orderId: string): Promise<TicketBooking> {
  return toBooking(unwrap((await api.get(`/swiggy/scenes/bookings/${encodeURIComponent(orderId)}`)).data));
}
