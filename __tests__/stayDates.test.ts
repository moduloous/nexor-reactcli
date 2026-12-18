import { addDays, monthsFrom, nextWeekend, nightsBetween, pickDay, shortDay } from '../src/lib/stayDates';

test('moves across months and years', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(nightsBetween('2027-02-27', '2027-03-02')).toBe(3);
  expect(shortDay('2027-01-05')).toBe('5 Jan');
});

test('suggests the coming Friday to Sunday', () => {
  expect(nextWeekend(new Date(2026, 11, 17))).toEqual({ checkIn: '2026-12-18', checkOut: '2026-12-20' });
  expect(nextWeekend(new Date(2026, 11, 18)).checkIn).toBe('2026-12-25');
});

test('puts days under the right weekday', () => {
  const [december, january] = monthsFrom(new Date(2026, 11, 17), 2);
  expect(december.cells.slice(0, 2)).toEqual([null, '2026-12-01']); // a Tuesday
  expect(december.cells).toHaveLength(32);
  expect(january.title).toBe('January 2027');
});

test('a tap finishes the stay or starts a new one', () => {
  expect(pickDay('2027-01-05', '2027-01-01', null).checkOut).toBe('2027-01-05');
  expect(pickDay('2027-01-05', '2027-01-01', '2027-01-03')).toEqual({ checkIn: '2027-01-05', checkOut: null });
  expect(pickDay('2027-01-01', '2027-01-01', null).checkOut).toBeNull();
  expect(pickDay('2027-03-01', '2027-01-01', null)).toEqual({ checkIn: '2027-03-01', checkOut: null });
});
