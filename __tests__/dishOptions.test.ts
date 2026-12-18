import {
  cartProblem, copyOrder, extrasPrice, settle, toBill, toCartOptions, toDishOptions, unfinished, visibleGroups, withStandIns,
} from '../src/api/swiggy.mappers';

// Both are cut down from real Swiggy replies.
const pizza = { items: [{ menu_item_id: '22976346', price: 119, priceModel: 'combination',
  variantsV2: [
    { groupId: 'crust', name: 'Crust', variations: [{ id: 'hand', name: 'New Hand Tossed', inStock: 1, default: 1, dependsOn: { groupId: 'size', variationId: 'r' } }] },
    { groupId: 'size', name: 'Size', variations: [{ id: 'r', name: 'Regular', inStock: 1, default: 1 }, { id: 'm', name: 'Medium', inStock: 1 }] },
  ],
  addons: ['Regular', 'Medium'].map((n) => ({ groupId: n, groupName: `Veg Toppings ${n}`, maxAddons: -1, choices: [{ id: `o${n}`, name: 'Olive', price: 35 }] })),
}] };
const sides = (id: string, groupName: string, min?: number) => ({ groupId: id, groupName, minAddons: min, maxAddons: 1, choices: [{ id: `${id}-raita`, name: 'Only Mint Raita', price: 0 }, { id: `${id}-jamun`, name: 'Only Gulab Jamun', price: 10 }] });
const biryani = { items: [{ menu_item_id: '1', price: 369,
  variantsV2: [{ groupId: 'p', name: 'Select Portion Size', variations: [
    { id: 'half', name: 'Half Kg', default: 1 }, { id: 'mid', name: '750 gms', price: 60, inStock: 1 }, { id: 'kg', name: '1 Kg', price: 430, inStock: 1 },
  ] }],
  addons: [sides('a', 'Choose Accompaniment-.', 1), sides('b', 'Choose Accompaniment', 1), sides('c', 'Choose Accompaniment.', 1), sides('e', 'Add an Egg'), sides('f', 'Add an Egg-')],
}] };

test('every crust goes with every size, and toppings follow the size', () => {
  const o = toDishOptions(pizza, '22976346')!;
  const start = settle(o, {});
  expect(visibleGroups(o, start).map((g) => g.name)).toEqual(['Crust', 'Size', 'Veg Toppings Regular']);
  const medium = settle(o, { ...start, Regular: ['oRegular'], size: ['m'] });
  expect(medium).toEqual({ crust: ['hand'], size: ['m'], Medium: [] });
  const groups = visibleGroups(o, medium);
  const full = { ...medium, Medium: ['oMedium'] };
  expect(extrasPrice(groups, full)).toBe(35);
  expect(toCartOptions(groups, full)).toEqual({ ids: ['hand', 'm', 'oMedium'], label: 'New Hand Tossed, Medium, Olive', send: {
    variantsV2: [{ group_id: 'crust', variation_id: 'hand' }, { group_id: 'size', variation_id: 'm' }],
    addons: [{ group_id: 'Medium', choice_id: 'oMedium', name: 'Olive', price: 35 }],
  } });
});

test('a required side is asked once and sent from the copy for that size', () => {
  const o = toDishOptions(biryani, '1')!;
  expect(o.groups[0].choices.map((c) => c.available)).toEqual([false, true, true]);
  const start = settle(o, {});
  expect(start.p).toEqual([]); // the default is sold out, so the user picks
  const kg = settle(o, { p: ['kg'] });
  const groups = visibleGroups(o, kg);
  expect(groups.map((g) => g.name)).toEqual(['Select Portion Size', 'Choose Accompaniment']);
  expect(unfinished(groups, kg)?.name).toBe('Choose Accompaniment');
  expect(copyOrder(groups, kg)).toEqual([2, 0, 1]);
  const ready = withStandIns(groups, kg);
  expect(toCartOptions(groups, ready, 2).send.addons).toMatchObject([{ group_id: 'c', choice_id: 'c-raita' }]);
  expect(toCartOptions(groups, { ...kg, a: ['a-jamun'] }, 1).ids).toEqual(['kg', 'b-jamun']);
});

test('reads the older size format, and a dish that is not there', () => {
  const o = toDishOptions({ items: [{ menu_item_id: 1, price: 100, variations: [{ id: 'h', groupId: 'g', name: 'Half' }, { id: 'f', groupId: 'g', name: 'Full' }] }] }, '1')!;
  expect(toCartOptions(o.groups, { g: ['f'] }).send.variants).toMatchObject([{ group_id: 'g', variation_id: 'f' }]);
  expect(toDishOptions({ items: [] }, '1')).toBeNull();
});

test('an order is stopped when Swiggy changes the chosen options', () => {
  const bill = (ids: string[], issue?: string) => toBill({ data: { modifier_issue: issue, pricing: { to_pay: 9 }, items: [
    { menu_item_id: 7, quantity: 1, in_stock: 1, variants: ids.map((variation_id) => ({ variation_id })) },
    { menu_item_id: 7, quantity: 2, in_stock: 1, variants: [{ variation_id: 'm' }] },
  ] } });
  const lines = [{ id: '7', name: 'Pizza', quantity: 1, options: ['l'] }, { id: '7', name: 'Pizza', quantity: 2, options: ['m'] }];
  expect(cartProblem(bill(['l']), lines)).toBeNull();
  expect(cartProblem(bill(['z']), lines)).toContain("didn't keep the options");
  expect(cartProblem(bill(['l'], 'Invalid add-on'), lines)).toContain('Invalid add-on');
});
