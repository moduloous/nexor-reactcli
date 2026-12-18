import { cartProblem, percentOff, toBill, toBooking, toEventDetails, toEvents, toShows, toTicketCart, toMenu, toOrderResult, toProducts, toRestaurants, unwrap } from '../src/api/swiggy.mappers';
import { cartTotals, useGroceryCart } from '../src/store/useGroceryCart';

test('unwraps our envelope and MCP text content', () => {
  expect(unwrap({ success: true, data: [1] })).toEqual([1]);
  expect(unwrap({ success: true, data: { content: [{ type: 'text', text: '{"a":1}' }] } })).toEqual({ a: 1 });
});

test('closed restaurants are not orderable', () => {
  const [a, b] = toRestaurants([
    { id: 1, name: 'A', availabilityStatus: 'OPEN', distanceKm: 2, deliveryTime: 30 },
    { id: 2, name: 'B', availabilityStatus: 'CLOSED' },
  ]);
  expect(a).toMatchObject({ id: '1', isOpen: true, distance: '2.0 km', eta: '30 min' });
  expect(b.isOpen).toBe(false);
});

test('flattens nested menu categories and drops dishes without an id', () => {
  const menu = toMenu({ categories: [
    { name: 'Mains', items: [{ id: 'd1', name: 'Dal', price: 120, isVeg: true }, { name: 'No id' }] },
    { name: 'Breads', subcategories: [{ name: 'Naan', items: [{ id: 'd2', name: 'Butter', price: '₹40', hasVariants: true }] }] },
  ] });
  expect(menu.map((s) => [s.title, s.data.length])).toEqual([['Mains', 1], ['Naan', 1]]);
  expect(menu[1].data[0]).toMatchObject({ price: 40, hasVariants: true });
});

test('an unknown bill has no total rather than a guess', () => {
  expect(toBill({ items: [{ price: 10 }] }).total).toBeUndefined();
  expect(toBill({ pricing: { toPay: 245.5 } }).total).toBe(245.5);
});

test('pending payment is not a placed order', () => {
  expect(toOrderResult({ status: 'PENDING_PAYMENT', orderId: 9 })).toEqual({ orderId: '9', pendingPayment: true });
});

test('products keep every priced pack size and only real discounts', () => {
  const [p, ...rest] = toProducts({ products: [
    { productId: 'p1', displayName: 'Milk', variations: [
      { spinId: 's1', quantityDescription: '500 ml', price: { mrp: 40, offerPrice: 30 } },
      { spinId: 's2', quantityDescription: '1 L', price: { mrp: 60, offerPrice: 60 } },
      { spinId: 's3', price: {} },
    ] },
    { productId: 'p2', displayName: 'No sizes', variations: [] },
  ] });
  expect(rest).toEqual([]);
  expect(p.packs.map((k) => [k.spinId, k.price, k.mrp, percentOff(k)])).toEqual([['s1', 30, 40, 25], ['s2', 60, undefined, 0]]);
});

test('a repeated product shows once with all its sizes', () => {
  const item = (spinId: string) => ({ productId: 'p', displayName: 'Milk', variations: [{ spinId, price: { mrp: 10 } }] });
  const list = toProducts({ products: [item('a'), item('a'), item('b')] });
  expect(list.map((p) => p.packs.map((k) => k.spinId))).toEqual([['a', 'b']]);
});

test('grocery cart totals and removal', () => {
  const pack = { spinId: 's1', name: 'Milk', size: '', price: 30, mrp: 40, image: null, inStock: true };
  const { change } = useGroceryCart.getState();
  change(pack, 1); change(pack, 1);
  expect(cartTotals(useGroceryCart.getState().lines)).toEqual({ count: 2, total: 60, saved: 20 });
  change(pack, -1); change(pack, -1);
  expect(useGroceryCart.getState().lines).toEqual([]);
});

test('events keep their price wording and need a venue to be bookable', () => {
  const events = toEvents({ events: [
    { eventId: 'e1', eventName: 'Open Mic', venueName: 'Cafe', area: 'Indiranagar', date: 'Sat, 10 Jan', price: '₹299 onwards' },
    { eventId: 'e2', eventName: 'Jam', price: '0' },
    { eventName: 'No id' },
  ] });
  expect(events.map((e) => [e.id, e.venue, e.price])).toEqual([['e1', 'Cafe, Indiranagar', '₹299 onwards'], ['e2', '', 'Free']]);
  expect(toEventDetails({ eventId: 'e1', eventName: 'Open Mic' })).toBeNull();
});

test('a ticket without a price is dropped rather than shown as free', () => {
  const { shows } = toShows({ days: [{ eventShow: [
    { showId: 1, show_time_unix: 10, show_time_ist: 'Sat, 7:30 pm', tickets: [{ ticketId: 't1', price: 0 }, { ticketId: 't2' }] },
    { showId: 2, show_time_ist: 'no time', tickets: [{ ticketId: 't3', price: 5 }] },
  ] }] });
  expect(shows.map((s) => [s.id, s.tickets.map((t) => t.id)])).toEqual([[1, ['t1']]]);
});

test('reads the show format Swiggy really sends', () => {
  const money = (units: string) => ({ currencyCode: 'INR', units, nanos: 0 });
  const { shows: [s] } = toShows({ days: [{ eventShow: [{
    id: '100462514', show_time_unix: 1798036200, show_time_ist: 'Wed, 23 Dec, 8:00 pm', maxAvailableInventory: 90,
    purchaseRules: { allowedCovers: { min: 1, max: 10 } },
    tickets: [
      { id: '1', name: 'Pass', availableInventory: 70, price: { price: money('3000'), discountedPrice: money('2500') }, tnc: '<ul><li>One person</li><li>Cover ₹1000</li></ul>', status: 'ENTITIES_DISCOVERY_STATE_ON_SALE' },
      { id: '2', name: 'Later', price: { price: money('0') }, status: 'ENTITIES_DISCOVERY_STATE_COMING_SOON' },
      { id: '3', name: 'No amount', price: { price: { currencyCode: 'INR' } } },
    ],
  }] }] });
  expect(s).toMatchObject({ id: 100462514, seats: 90, max: 10 });
  expect(s.tickets).toEqual([{ id: '1', title: 'Pass', price: 2500, seats: 70, terms: 'One person\nCover ₹1000' }]);
});

test('a cart that differs from the order is never payable', () => {
  const food = (in_stock: number) => toBill({ statusCode: 8, data: {
    items: [{ menu_item_id: 7, quantity: 1, final_price: 189, in_stock }],
    pricing: { item_total: 189, delivery_charge: 45, taxes_and_charges: 29.68, to_pay: 264 },
  } });
  const dish = [{ id: '7', name: 'Biryani', quantity: 1 }];
  expect(food(1)).toMatchObject({ total: 264, lines: [{ amount: 189 }, { amount: 45 }, { amount: 29.68 }] });
  expect(cartProblem(food(1), dish)).toBeNull();
  expect(cartProblem(food(0), dish)).toContain('sold out');
  expect(cartProblem(food(1), [])).toContain('other items');

  const grocery = toBill({ items: [{ spinId: 's', quantity: 1, isInStockAndAvailable: true }], billBreakdown: { toPay: { value: '₹108' }, lineItems: [{ label: 'Item Total', value: '₹39.00' }] } });
  expect(grocery.total).toBe(108);
  expect(cartProblem(grocery, [{ id: 's', name: 'Bread', quantity: 4 }])).toContain('only has 1');
});

test('asks Swiggy for phone-sized photos', () => {
  const [r] = toRestaurants([{ id: 1, name: 'A', imageUrl: 'https://media-assets.swiggy.com/swiggy/image/upload/abc', deliveryTimeRange: '35-40 MINS' }]);
  expect(r.image).toMatch(/upload\/fl_lossy.*\/abc$/);
  expect(r.eta).toBe('35-40 min');
});

test('only a FREE checkout counts as free, and only CONFIRMED as booked', () => {
  expect(toTicketCart({ cartKey: 'c', checkoutMode: 'UPI', cart: { bill: { billToPay: 0 } } })?.isFree).toBe(false);
  expect(toTicketCart({ cartKey: 'c', checkoutMode: 'UNAVAILABLE' })).toBeNull();
  expect(toBooking({ orderId: 'o', status: 'PROCESSING' }).confirmed).toBe(false);
  expect(toBooking({ booking: { orderId: 'o', status: 'CONFIRMED' } }).confirmed).toBe(true);
});
