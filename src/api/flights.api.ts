/** Flights. The backend decides where fares come from. */

import api from './client';

export interface Place {
  /** One airport code, or several joined with commas for a whole city */
  code: string;
  kind: 'city' | 'airport';
  city: string;
  name: string;
  country: string;
  countryCode: string;
}

export type Cabin = 'economy' | 'premium' | 'business' | 'first';

export interface FlightSearch {
  from: string;
  to: string;
  date: string;
  adults: number;
  children?: number;
  cabin?: Cabin;
}

export interface FlightStop { code: string; name: string; time: string }

export interface FlightLeg {
  from: FlightStop;
  to: FlightStop;
  minutes: number;
  airline: string;
  logo: string | null;
  number: string;
  aircraft: string;
  legroom: string;
  overnight: boolean;
  oftenLate: boolean;
}

export interface Flight {
  id: string;
  price: number;
  minutes: number;
  airlines: string[];
  logo: string | null;
  legs: FlightLeg[];
  layovers: { code: string; name: string; minutes: number; overnight: boolean }[];
  emissions: { kg: number; vsTypical: number } | null;
  recommended: boolean;
}

export interface FlightResults {
  flights: Flight[];
  prices: { lowest: number | null; level: 'low' | 'typical' | 'high' | null; typical: [number, number] | null };
  international: boolean;
}

export async function findPlaces(q: string): Promise<Place[]> {
  const res = await api.get('/flights/places', { params: { q } });
  return res.data.data;
}

export async function searchFlights(search: FlightSearch): Promise<FlightResults> {
  // Google Flights can take a while for long routes.
  const res = await api.get('/flights/search', { params: search, timeout: 70000 });
  return res.data.data;
}
