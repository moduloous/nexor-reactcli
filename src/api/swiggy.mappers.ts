/**
 * Turns Swiggy MCP responses into the few shapes our screens use.
 * Swiggy's field names vary between tools, so each lookup lists alternatives.
 */

export interface Address { id: string; label: string; detail: string }

export interface Restaurant {
  id: string;
  name: string;
  cuisines: string;
  rating: string;
  eta: string;
  /** Longest expected delivery time in minutes, e.g. 15 for "10-15 MINS" */
  etaMax: number | null;
  distance: string;
  offer: string;
  image: string | null;
  isOpen: boolean;
}

export interface Dish {
  id: string;
  name: string;
  description: string;
  price: number;
  image: string | null;
  isVeg: boolean | null;
  rating: string;
  inStock: boolean;
  /** Has sizes or variants to choose from */
  hasVariants: boolean;
  hasAddons: boolean;
}

export interface MenuSection { title: string; data: Dish[] }

const IMAGE_HOST = 'https://media-assets.swiggy.com/swiggy/image/upload/';
// Swiggy links to originals of up to 1 MB; this asks for a phone-sized copy.
const IMAGE_BASE = `${IMAGE_HOST}fl_lossy,f_auto,q_auto,w_500/`;

function pick(obj: any, ...keys: string[]): any {
  for (const k of keys) {
    const v = obj?.[k];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return undefined;
}

const str = (v: any): string => (v === undefined || v === null || typeof v === 'object' ? '' : String(v));

/** "4.3" style; leaves non-numeric values such as "NEW" alone */
function ratingText(v: any): string {
  const text = str(v);
  return /^\d+(\.\d+)?$/.test(text) ? Number(text).toFixed(1) : text;
}

export function toNumber(v: any): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v !== 'string') return undefined;
  const n = parseFloat(v.replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : undefined;
}

function imageUrl(obj: any): string | null {
  const v = str(pick(obj, 'imageUrl', 'image_url', 'image', 'cloudinaryImageId', 'imageId'));
  if (!v) return null;
  if (v.startsWith(IMAGE_HOST) && !v.includes('/upload/fl_')) return IMAGE_BASE + v.slice(IMAGE_HOST.length);
  return /^https?:/.test(v) ? v : IMAGE_BASE + v;
}

/** Strips our {success,data} envelope and MCP's text-content wrapper. */
export function unwrap(body: any): any {
  const data = body && typeof body === 'object' && 'success' in body && 'data' in body ? body.data : body;
  const text = data?.content?.[0]?.text;
  if (typeof text === 'string') {
    try { return JSON.parse(text); } catch { return data; }
  }
  return data;
}

function listFrom(raw: any, ...keys: string[]): any[] {
  if (Array.isArray(raw)) return raw;
  for (const k of keys) if (Array.isArray(raw?.[k])) return raw[k];
  return raw?.data ? listFrom(raw.data, ...keys) : [];
}

/** Swiggy can list the same thing twice, for example as an ad and a result. */
function unique<T extends { id: string }>(list: T[]): T[] {
  const seen = new Set<string>();
  return list.filter((x) => !seen.has(x.id) && !!seen.add(x.id));
}

export function toAddresses(raw: any): Address[] {
  return listFrom(raw, 'addresses')
    .map((a) => ({
      id: str(pick(a, 'id', 'addressId', 'address_id')),
      label: str(pick(a, 'addressTag', 'annotation', 'label', 'addressCategory', 'title', 'name')) || 'Address',
      detail: str(pick(a, 'displayAddress', 'fullAddress', 'addressLine', 'addressLine1', 'address', 'flatNo')),
    }))
    .filter((a) => a.id);
}

export function toRestaurants(raw: any): Restaurant[] {
  return unique(listFrom(raw, 'restaurants')
    .map((r) => {
      const cuisines = pick(r, 'cuisines', 'cuisine');
      const eta = str(pick(r, 'deliveryTimeRange', 'deliveryTime', 'eta', 'sla'));
      const km = toNumber(pick(r, 'distanceKm', 'distance'));
      const range = /(\d+)\s*-\s*(\d+)/.exec(eta);
      const etaMax = range ? Number(range[2]) : toNumber(pick(r, 'deliveryTimeMinutes')) ?? (/^\d+$/.test(eta) ? Number(eta) : null);
      const status = str(pick(r, 'availabilityStatus'));
      return {
        id: str(pick(r, 'id', 'restaurantId')),
        name: str(pick(r, 'name', 'restaurantName', 'title')) || 'Restaurant',
        cuisines: Array.isArray(cuisines) ? cuisines.join(', ') : str(cuisines),
        rating: ratingText(pick(r, 'avgRating', 'rating')),
        eta: /^\d+$/.test(eta) ? `${eta} min` : eta.replace(/\bMINS?\b/i, 'min'),
        etaMax,
        distance: km !== undefined ? `${km.toFixed(1)} km` : '',
        offer: str(pick(r, 'offer', 'discount', 'discountText')),
        image: imageUrl(r),
        isOpen: !status || status.toUpperCase() === 'OPEN',
      };
    })
    .filter((r) => r.id));
}

function toDish(raw: any): Dish | null {
  const d = raw?.card?.info || raw?.info || raw?.item || raw;
  const id = str(pick(d, 'id', 'itemId', 'menu_item_id', 'menuItemId'));
  const name = str(pick(d, 'name', 'itemName'));
  // Never invent an id: ordering by a made-up one would fail at checkout.
  if (!id || !name) return null;

  const veg = pick(d, 'isVeg', 'veg', 'is_veg');
  const classifier = str(d?.itemAttribute?.vegClassifier).toUpperCase();
  const stock = pick(d, 'inStock', 'in_stock', 'isAvailable');
  return {
    id,
    name,
    description: str(pick(d, 'description', 'itemDesc')),
    price: toNumber(pick(d, 'finalPrice', 'price', 'defaultPrice')) ?? 0,
    image: imageUrl(d),
    isVeg: veg !== undefined
      ? veg === true || veg === 1 || veg === '1'
      : classifier ? classifier === 'VEG' : null,
    rating: ratingText(pick(d, 'rating', 'avgRating')),
    inStock: stock === undefined || stock === true || stock === 1,
    hasAddons: d.hasAddons === true || (Array.isArray(d.addons) && d.addons.length > 0),
    hasVariants: d.hasVariants === true || !!d.variantsV2 || (Array.isArray(d.variations) && d.variations.length > 0),
  };
}

// ─── Dish options ─────────────────────────────────────────────────────────────

export interface Choice { id: string; name: string; price?: number; available: boolean; preselected: boolean }

export interface ChoiceGroup {
  id: string;
  name: string;
  /** Which Swiggy cart field the choice belongs in */
  field: 'variants' | 'variantsV2' | 'addons';
  min: number;
  max?: number;
  choices: Choice[];
  /** Copies of this group, one per size. Swiggy accepts only the right one. */
  copies?: ChoiceGroup[];
}

export interface DishOptions { groups: ChoiceGroup[]; price: number }

/** Chosen choice ids by group id */
export type Picked = Record<string, string[]>;

const isSize = (g: ChoiceGroup) => g.field !== 'addons';

function toChoices(list: any, sizes: boolean): Choice[] {
  const raw: any[] = Array.isArray(list) ? list : [];
  // Swiggy leaves the stock field out of sizes that are sold out.
  const tracked = sizes && raw.some((c) => pick(c, 'inStock', 'in_stock') !== undefined);
  return raw
    .map((c) => {
      const stock = pick(c, 'inStock', 'in_stock');
      return {
        id: str(pick(c, 'id', 'variationId', 'variation_id', 'choice_id')),
        name: str(c?.name),
        price: toNumber(c?.price),
        available: stock === undefined ? !tracked : stock === true || stock === 1,
        preselected: c?.default === 1 || c?.default === true,
      };
    })
    .filter((c) => c.id && c.name);
}

/** The options of one dish from a dish search, or null if it isn't there. */
export function toDishOptions(raw: any, dishId: string): DishOptions | null {
  const item = listFrom(raw, 'items', 'dishes').find((i) => str(pick(i, 'menu_item_id', 'id', 'itemId')) === dishId);
  if (!item) return null;

  const groups: ChoiceGroup[] = [];
  const add = (field: ChoiceGroup['field'], id: any, name: any, list: any, min: number, max?: number) => {
    const choices = toChoices(list, field !== 'addons');
    if (str(id) && choices.length) groups.push({ id: str(id), name: str(name) || 'Options', field, min, max, choices });
  };
  if (Array.isArray(item.variantsV2) && item.variantsV2.length) {
    item.variantsV2.forEach((g: any) => add('variantsV2', g?.groupId, g?.name, g?.variations, 1, 1));
  } else if (Array.isArray(item.variations)) {
    const ids = [...new Set(item.variations.map((v: any) => str(v?.groupId)))];
    ids.forEach((id) => add('variants', id, 'Choose one', item.variations.filter((v: any) => str(v?.groupId) === id), 1, 1));
  }
  (Array.isArray(item.addons) ? item.addons : []).forEach((g: any) => {
    const max = toNumber(g?.maxAddons) ?? 0; // 0 and -1 mean no limit
    add('addons', g?.groupId, g?.groupName ?? g?.name, g?.choices, Math.max(0, toNumber(g?.minAddons) ?? 0), max > 0 ? max : undefined);
  });
  return { groups, price: toNumber(item.price) ?? 0 };
}

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * The groups to show for the sizes picked so far. Restaurants often repeat an
 * extras group for every size: "Toppings Medium" is shown only with Medium.
 * Copies with the same name are merged if a choice is required, and left out
 * if not, because Swiggy refuses the dish when the wrong copy is sent.
 */
export function visibleGroups({ groups }: DishOptions, picked: Picked): ChoiceGroup[] {
  const sizes = groups.filter(isSize);
  const named = sizes.flatMap((g) => g.choices.map((c) => ({ name: plain(c.name), on: !!picked[g.id]?.includes(c.id) })));
  const extras = groups.filter((g) => {
    if (isSize(g)) return false;
    const about = named.filter((n) => n.name && plain(g.name).endsWith(` ${n.name}`));
    return !about.length || about.some((n) => n.on);
  });
  const sameAs = (g: ChoiceGroup) => [plain(g.name), ...g.choices.map((c) => plain(c.name)).sort()].join('|');
  const merged = new Map<string, ChoiceGroup[]>();
  extras.forEach((g) => merged.set(sameAs(g), [...(merged.get(sameAs(g)) ?? []), g]));
  return [
    ...sizes,
    ...[...merged.values()]
      .filter((copies) => copies.length === 1 || copies[0].min > 0)
      .map((copies) => (copies.length === 1 ? copies[0] : { ...copies[0], name: copies[0].name.replace(/[\s.\-_]+$/, ''), copies })),
  ];
}

/** Keeps only choices that can still be picked, and fills in default sizes. */
export function settle(options: DishOptions, picked: Picked): Picked {
  const sizes: Picked = {};
  options.groups.filter(isSize).forEach((g) => {
    const open = g.choices.filter((c) => c.available);
    const kept = open.filter((c) => picked[g.id]?.includes(c.id));
    const first = kept[0] ?? open.find((c) => c.preselected) ?? (open.length === 1 ? open[0] : undefined);
    sizes[g.id] = first ? [first.id] : [];
  });
  const next: Picked = { ...sizes };
  visibleGroups(options, sizes).filter((g) => !isSize(g)).forEach((g) => { next[g.id] = picked[g.id] ?? []; });
  return next;
}

/** The first group that still needs a choice. */
export const unfinished = (groups: ChoiceGroup[], picked: Picked) =>
  groups.find((g) => (picked[g.id]?.length ?? 0) < g.min);

const chosen = (groups: ChoiceGroup[], picked: Picked) =>
  groups.flatMap((g) => g.choices.filter((c) => picked[g.id]?.includes(c.id)).map((choice) => ({ choice, group: g })));

export const extrasPrice = (groups: ChoiceGroup[], picked: Picked) =>
  chosen(groups, picked).reduce((n, { choice, group }) => (isSize(group) ? n : n + (choice.price ?? 0)), 0);

/** Identifies the sizes picked, which decide the price. */
export const sizeKey = (groups: ChoiceGroup[], picked: Picked) =>
  groups.filter(isSize).map((g) => picked[g.id]?.[0] ?? '').join('|');

/** Required extras get a stand-in, so a size can be priced before they are picked. */
export function withStandIns(groups: ChoiceGroup[], picked: Picked): Picked {
  const next = { ...picked };
  groups.forEach((g) => {
    const now = next[g.id] ?? [];
    if (isSize(g) || now.length >= g.min) return;
    const more = g.choices.filter((c) => c.available && !now.includes(c.id)).slice(0, g.min - now.length);
    next[g.id] = [...now, ...more.map((c) => c.id)];
  });
  return next;
}

/** Which copies to try for the picked size, most likely first. */
export function copyOrder(groups: ChoiceGroup[], picked: Picked): number[] {
  const count = Math.max(1, ...groups.map((g) => g.copies?.length ?? 1));
  const size = groups.find(isSize);
  const guess = size ? size.choices.findIndex((c) => picked[size.id]?.includes(c.id)) : 0;
  const all = Array.from({ length: count }, (_, i) => i);
  return [...all.filter((i) => i === guess), ...all.filter((i) => i !== guess)];
}

export interface CartOptions { ids: string[]; label: string; send: Record<string, Record<string, unknown>[]> }

/** The chosen options in the form Swiggy's cart takes. */
export function toCartOptions(groups: ChoiceGroup[], picked: Picked, copy = 0): CartOptions {
  const send: CartOptions['send'] = {};
  const ids: string[] = [];
  const all = chosen(groups, picked);
  all.forEach(({ choice, group }) => {
    const target = group.copies?.[copy] ?? group;
    const c = target.choices.find((x) => plain(x.name) === plain(choice.name)) ?? choice;
    ids.push(c.id);
    (send[group.field] ??= []).push(
      group.field === 'variantsV2' ? { group_id: target.id, variation_id: c.id }
        : { group_id: target.id, [isSize(group) ? 'variation_id' : 'choice_id']: c.id, name: c.name, price: c.price ?? 0 },
    );
  });
  return { ids, label: all.map(({ choice }) => choice.name).join(', '), send };
}

/** One row of the food cart: a dish with one set of options. */
export interface FoodLine { key: string; dish: Dish; quantity: number; price: number; options?: CartOptions }

export function toMenu(raw: any): MenuSection[] {
  const out: MenuSection[] = [];
  const visit = (cat: any, fallback: string) => {
    const title = str(pick(cat, 'name', 'title', 'category')) || fallback;
    const data = listFrom(cat, 'items', 'itemCards', 'dishes')
      .map(toDish)
      .filter((d): d is Dish => !!d);
    if (data.length) out.push({ title, data });
    (cat?.subcategories || cat?.subCategories || []).forEach((s: any) => visit(s, title));
  };
  listFrom(raw, 'categories', 'menu').forEach((c) => visit(c, 'Menu'));
  return out;
}

/** An item as it stands in Swiggy's cart, which can differ from what we sent. */
export interface CartItem { id: string; quantity: number; available: boolean; amount?: number; menuPrice?: number; options: string[] }

export interface Bill {
  /** Set when Swiggy rejected a size or extra in the cart */
  optionIssue?: string;
  total?: number;
  lines: { label: string; amount: number }[];
  items: CartItem[];
}

function toCartItems(root: any): CartItem[] {
  return (Array.isArray(root?.items) ? root.items : []).map((i: any) => {
    const stock = pick(i, 'in_stock', 'isInStockAndAvailable', 'inStock');
    return {
      id: str(pick(i, 'menu_item_id', 'spinId', 'itemId')),
      quantity: toNumber(i?.quantity) ?? 0,
      available: stock === true || stock === 1 || stock === '1',
      amount: toNumber(i?.final_price),
      menuPrice: toNumber(i?.subtotal),
      options: [...(Array.isArray(i?.variants) ? i.variants : []), ...(Array.isArray(i?.addons) ? i.addons : [])]
        .map((o: any) => str(pick(o, 'variation_id', 'variationId', 'choice_id', 'choiceId', 'id')))
        .filter(Boolean),
    };
  });
}

/**
 * Swiggy totals a cart even when an item is sold out, and quietly lowers
 * quantities above its limit. Returns what to tell the user, or null if the
 * cart holds exactly what they asked for.
 */
export function cartProblem(bill: Bill, lines: { id: string; name: string; quantity: number; options?: string[] }[]): string | null {
  // One dish can be in the cart several times with different options.
  const wanted = [...new Set(lines.map((l) => l.id))].map((id) => {
    const same = lines.filter((l) => l.id === id);
    return { id, name: same[0].name, quantity: same.reduce((n, l) => n + l.quantity, 0) };
  });
  if (bill.optionIssue) return `Swiggy didn't accept the options you picked: ${bill.optionIssue}`;
  const problems = wanted.map((w) => {
    const matches = bill.items.filter((i) => i.id === w.id);
    const got = matches.reduce((n, i) => n + i.quantity, 0);
    if (!got || matches.some((i) => !i.available)) return `${w.name} is sold out. Remove it to continue.`;
    if (got < w.quantity) return `Swiggy only has ${got} of ${w.name}. Lower the quantity to continue.`;
    return got > w.quantity ? `Swiggy's cart has ${got} of ${w.name} instead of ${w.quantity}. Try again.` : '';
  }).filter(Boolean);
  if (!problems.length && bill.items.some((i) => !wanted.some((w) => w.id === i.id))) {
    problems.push('Your Swiggy cart has other items in it. Empty it in the Swiggy app, then try again.');
  }
  if (!problems.length) {
    const changed = lines.find((l) => l.options?.length && !findCartItem(bill, l.id, l.options));
    if (changed) problems.push(`Swiggy didn't keep the options you picked for ${changed.name}. Remove it and choose again.`);
  }
  return problems.length ? problems.join('\n') : null;
}

/** The cart item with this id that has all of these options. */
export function findCartItem(bill: Bill, id: string, options: string[] = []): CartItem | undefined {
  return bill.items.find((i) => i.id === id && options.every((o) => i.options.includes(o)) && i.options.length === options.length);
}

/** Food carts give named amounts, not lines. Shown only if they add up. */
function foodBillLines(pricing: any, total?: number) {
  const lines = [
    { label: 'Item total', amount: toNumber(pricing?.item_total) },
    { label: 'Delivery', amount: toNumber(pricing?.delivery_charge) },
    { label: 'Taxes and charges', amount: toNumber(pricing?.taxes_and_charges) },
  ].filter((l): l is { label: string; amount: number } => l.amount !== undefined);
  const sum = lines.reduce((n, l) => n + l.amount, 0);
  return total !== undefined && Math.abs(sum - total) <= 1 ? lines : [];
}

/** Finds the amount payable. Leaves total undefined rather than guessing. */
export function toBill(raw: any): Bill {
  const root = raw?.data ?? raw ?? {};
  const places = [root, root.pricing, root.bill, root.billDetails, root.bill_details, root.billBreakdown].filter(Boolean);
  let total: number | undefined;
  for (const p of places) {
    total = toNumber(pick(p, 'toPay', 'to_pay', 'amountToPay', 'totalToPay', 'grandTotal', 'order_total', 'orderTotal'))
      ?? toNumber(p?.toPay?.value) ?? toNumber(p?.toPay?.amount);
    if (total !== undefined) break;
  }
  const lineItems = places.map((p) => p.lineItems || p.line_items).find(Array.isArray) || [];
  const lines = lineItems
    .map((l: any): { label: string; amount?: number } => ({ label: str(pick(l, 'label', 'name', 'title')), amount: toNumber(pick(l, 'amount', 'value', 'price')) }))
    .filter((l): l is { label: string; amount: number } => !!l.label && l.amount !== undefined);
  return { optionIssue: str(root.modifier_issue) || undefined, total, lines: lines.length ? lines : foodBillLines(root.pricing, total), items: toCartItems(root) };
}

export function toOrderResult(raw: any): { orderId: string; pendingPayment: boolean } {
  const o = raw?.data ?? raw ?? {};
  return {
    orderId: str(pick(o, 'orderId', 'order_id', 'id')),
    pendingPayment: str(o.status).toUpperCase() === 'PENDING_PAYMENT',
  };
}

// ─── Instamart ────────────────────────────────────────────────────────────────

/** One pack size of a product; this is what goes in the cart. */
export interface PackSize {
  spinId: string;
  skuId?: string;
  name: string;
  size: string;
  price: number;
  /** Only set when higher than price */
  mrp?: number;
  image: string | null;
  inStock: boolean;
  /** The most Swiggy lets one order have */
  max?: number;
}

export interface Product { id: string; name: string; packs: PackSize[] }

export const percentOff = (p: PackSize): number =>
  p.mrp ? Math.floor(((p.mrp - p.price) / p.mrp) * 100) : 0;

export function toProducts(raw: any): Product[] {
  const products: Product[] = listFrom(raw, 'products')
    .map((p) => {
      const name = str(pick(p, 'displayName', 'name'));
      const packs = (Array.isArray(p?.variations) ? p.variations : [])
        .map((v: any): PackSize | null => {
          const spinId = str(pick(v, 'spinId'));
          const mrp = toNumber(v?.price?.mrp);
          const price = toNumber(pick(v?.price, 'offerPrice', 'mrp'));
          // Without a price we can't show an honest total, so leave it out.
          if (!spinId || !price) return null;
          const stock = pick(v, 'isInStockAndAvailable', 'inStock', 'isAvailable');
          return {
            spinId,
            skuId: str(pick(v, 'skuId')) || undefined,
            name: str(pick(v, 'displayName')) || name,
            size: str(pick(v, 'quantityDescription')),
            price,
            mrp: mrp && mrp > price ? mrp : undefined,
            image: imageUrl(v) ?? imageUrl(p),
            inStock: stock !== false,
            max: toNumber(v?.maxQuantity) || undefined,
          };
        })
        .filter((v: PackSize | null): v is PackSize => !!v);
      return { id: str(pick(p, 'productId', 'id')) || packs[0]?.spinId || '', name: name || packs[0]?.name || '', packs };
    })
    .filter((p) => p.packs.length > 0 && p.name);

  // A repeated product may bring other pack sizes, so keep those.
  const merged = new Map<string, Product>();
  for (const p of products) {
    const first = merged.get(p.id);
    if (!first) merged.set(p.id, p);
    else first.packs.push(...p.packs.filter((k) => !first.packs.some((f) => f.spinId === k.spinId)));
  }
  return [...merged.values()];
}

// ─── Scenes (events) ──────────────────────────────────────────────────────────

export interface EventCard { id: string; name: string; venue: string; date: string; price: string }
export interface EventGenre { id: string; label: string }
export interface EventDetails extends EventCard { venueId: string; address: string }
export interface Ticket { id: string; title: string; price: number; seats?: number; terms: string }
export interface Show {
  id: number;
  startsAt: number;
  label: string;
  seats?: number;
  /** How many tickets one booking may have */
  min: number;
  max?: number;
  tickets: Ticket[];
}

const joined = (...parts: any[]) => [...new Set(parts.map(str).filter(Boolean))].join(', ');

function toEvent(e: any): EventCard {
  return {
    id: str(pick(e, 'eventId', 'id')),
    name: str(pick(e, 'eventName', 'name', 'title')),
    // Search results only have a location, often in another city.
    venue: joined(e?.venueName, e?.area, e?.location),
    date: str(pick(e, 'date', 'upcomingDate')),
    price: priceText(pick(e, 'price')),
  };
}

/** Swiggy sends prices as text; a bare number still needs its currency. */
function priceText(v: any): string {
  const text = str(v).trim();
  if (!/^\d+(\.\d+)?$/.test(text)) return text;
  return Number(text) === 0 ? 'Free' : `₹${Number(text).toLocaleString('en-IN')}`;
}

export function toEvents(raw: any): EventCard[] {
  return unique(listFrom(raw, 'events', 'suggestions', 'results').map(toEvent).filter((e) => e.id && e.name));
}

export function toGenres(raw: any): EventGenre[] {
  return listFrom(raw, 'collectionChips')
    .map((c) => ({ id: str(c?.collectionIdentifier), label: str(c?.label) }))
    .filter((c) => c.id && c.label);
}

export function toEventDetails(raw: any): EventDetails | null {
  const e = raw?.data ?? raw;
  const base = toEvent(e);
  const venueId = str(e?.venueId);
  // Without a venue Swiggy's show list spans places and isn't safe to book from.
  if (!base.id || !venueId) return null;
  return { ...base, venueId, address: str(e?.formattedAddress) };
}

/** Scenes sends amounts as { units: "2500", nanos: 0 }. */
function moneyAmount(v: any): number | undefined {
  if (v === null || typeof v !== 'object') return toNumber(v);
  const units = toNumber(v.units);
  return units === undefined ? undefined : units + (toNumber(v.nanos) ?? 0) / 1e9;
}

function ticketPrice(price: any): number | undefined {
  if (price === null || typeof price !== 'object') return toNumber(price);
  return moneyAmount(price.discountedPrice) ?? moneyAmount(price.price);
}

/** Ticket terms arrive as an HTML list; returns one plain line per point. */
function plainLines(html: any): string {
  return str(html)
    .replace(/<\/(li|p|div)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
}

const onSale = (status: any) => !str(status) || /ON_SALE$/.test(str(status));

export function toShows(raw: any): { description: string; shows: Show[]; nextFrom: number | null } {
  const shows = listFrom(raw, 'days')
    .flatMap((d) => (Array.isArray(d?.eventShow) ? d.eventShow : []))
    .map((s: any): Show => ({
      id: Number(pick(s, 'id', 'showId')),
      startsAt: s?.show_time_unix,
      label: str(s?.show_time_ist),
      seats: toNumber(pick(s, 'maxAvailableInventory', 'availableSeats')),
      min: toNumber(s?.purchaseRules?.allowedCovers?.min) || 1,
      max: toNumber(s?.purchaseRules?.allowedCovers?.max) || undefined,
      tickets: (Array.isArray(s?.tickets) ? s.tickets : [])
        // An unknown price must never be presented as free.
        .filter((t: any) => pick(t, 'id', 'ticketId') && ticketPrice(t?.price) !== undefined && onSale(t?.status))
        .map((t: any) => ({
          id: str(pick(t, 'id', 'ticketId')),
          title: str(pick(t, 'name', 'ticketTitle')) || 'Ticket',
          price: ticketPrice(t.price)!,
          seats: toNumber(t?.availableInventory),
          terms: plainLines(t?.tnc),
        })),
    }))
    .filter((s) => Number.isInteger(s.id) && Number.isInteger(s.startsAt) && s.label && s.tickets.length > 0);
  return { description: str(raw?.eventInfo?.description), shows, nextFrom: toNumber(raw?.nextFrom) ?? null };
}

export interface TicketCart { key: string; isFree: boolean; total?: number }

export function toTicketCart(raw: any): TicketCart | null {
  const c = raw?.data ?? raw;
  const key = str(c?.cartKey ?? c?.cart?.cartKey);
  if (!key || !c?.checkoutMode || c.checkoutMode === 'UNAVAILABLE') return null;
  return { key, isFree: c.checkoutMode === 'FREE', total: toNumber(c?.cart?.bill?.billToPay) };
}

export interface TicketBooking { orderId: string; confirmed: boolean }

export function toBooking(raw: any): TicketBooking {
  const b = raw?.booking ?? raw?.data ?? raw;
  return { orderId: str(b?.orderId), confirmed: str(b?.status).toUpperCase() === 'CONFIRMED' };
}
