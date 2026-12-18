/** Calendar days as YYYY-MM-DD text, so time zones never shift a date. */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MAX_NIGHTS = 30;

export const toDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const parts = (day: string) => day.split('-').map(Number) as [number, number, number];

export function addDays(day: string, count: number): string {
  const [y, m, d] = parts(day);
  return toDay(new Date(y, m - 1, d + count));
}

export function nightsBetween(from: string, to: string): number {
  const [y1, m1, d1] = parts(from);
  const [y2, m2, d2] = parts(to);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

/** The coming Friday to Sunday */
export function nextWeekend(now = new Date()): { checkIn: string; checkOut: string } {
  const checkIn = addDays(toDay(now), (5 - now.getDay() + 7) % 7 || 7);
  return { checkIn, checkOut: addDays(checkIn, 2) };
}

export function shortDay(day: string): string {
  const [, m, d] = parts(day);
  return `${d} ${MONTHS[m - 1].slice(0, 3)}`;
}

export interface Month { key: string; title: string; cells: (string | null)[] }

/** Months to show, each padded so its first day sits under the right weekday (Monday first). */
export function monthsFrom(now: Date, count: number): Month[] {
  return Array.from({ length: count }, (_, i) => {
    const first = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const blanks = (first.getDay() + 6) % 7;
    const start = toDay(first);
    return {
      key: start,
      title: `${MONTHS[first.getMonth()]} ${first.getFullYear()}`,
      cells: [...Array(blanks).fill(null), ...Array.from({ length: days }, (_d, n) => addDays(start, n))],
    };
  });
}

/** What a tap on a day means: start again, or finish the stay. */
export function pickDay(day: string, checkIn: string, checkOut: string | null): { checkIn: string; checkOut: string | null } {
  if (checkOut || day <= checkIn || nightsBetween(checkIn, day) > MAX_NIGHTS) return { checkIn: day, checkOut: null };
  return { checkIn, checkOut: day };
}
