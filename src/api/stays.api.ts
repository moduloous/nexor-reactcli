/** Homes and guest houses. The backend decides where they come from. */

import api from './client';

export type StayType = 'home' | 'room' | 'guesthouse';

export interface Trip { checkIn: string; checkOut: string; adults: number; children: number }

export interface Stay {
  id: string;
  name: string;
  kind: string;
  summary: string;
  rating: number | null;
  reviews: number;
  photos: string[];
  total: number | null;
  totalBefore: number | null;
  priceLines: { label: string; amount: number }[];
  details: string[];
  freeCancellation: boolean;
  latitude: number | null;
  longitude: number | null;
}

export interface StaySearch extends Trip { place: string; type?: StayType; maxTotal?: number; page?: number }

export async function searchStays(search: StaySearch): Promise<{ stays: Stay[]; nextPage: number | null }> {
  const res = await api.get('/stays/search', { params: search });
  return res.data.data;
}

/** More about one stay: slower to fetch, so it is loaded once the stay is open. */
export interface StayDetails {
  id: string;
  guests: number | null;
  about: string[];
  highlights: { title: string; text: string }[];
  amenities: string[];
  missing: string[];
  rules: string[];
  host: {
    name: string;
    photo: string | null;
    superhost: boolean;
    years: number;
    rating: number | null;
    reviews: number;
    notes: string[];
  } | null;
  scores: { label: string; score: number }[];
  photos: string[];
}

export async function fetchStayDetails(id: string): Promise<StayDetails> {
  // Reading a stay's page can take up to a minute.
  const res = await api.get(`/stays/${encodeURIComponent(id)}/details`, { timeout: 75000 });
  return res.data.data;
}

export const rupees = (n: number) =>
  `${n < 0 ? '-' : ''}₹${Math.round(Math.abs(n)).toLocaleString('en-IN')}`;

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
