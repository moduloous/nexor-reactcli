/**
 * Sorts a dish into Flash's cravings by what the dish is: its name first,
 * then the menu section it sits in. A restaurant that turns up in a Swiggy
 * search for "biryani" also sells sweets, so the restaurant alone can't say.
 */

export type DishKind = 'drinks' | 'burger' | 'biryani' | 'dessert' | 'chinese' | 'sandwich' | 'pizza' | 'rolls';

interface Rule {
  /** In the dish's own name. */
  name: RegExp;
  /** In the title of the menu section the dish is listed under. */
  section?: RegExp;
  /** Never this kind, whatever the name or section says. */
  not?: RegExp;
}

/** Meat, rice and other savoury words: none of these is a dessert or a drink. */
const SAVOURY = /\b(chicken|mutton|lamb|fish|prawns?|egg|keema|paneer|veg(etable)?s?|aloo|potato|fries|rice|noodles?|biry?ani|pizza|burger|wrap|roll|sandwich|curry|masala|chilli|manchurian|tikka|kebab|soup|salad|meal|combo|thali)\b/i;

/** Sides and sauces belong to no craving: a "Momo Dip" isn't Chinese food on its own. */
// Only items that are the side itself: "Momo Dip", "Extra Cheese", not "Pizza with Hot Sauce" or "Extra Crunchy Whopper".
const EXTRAS = /^(extra|add[- ]?on)\s+(cheese|sauce|dip|mayo|patty|topping)|^[^,+]*\b(dips?|sauces?|mayo(nnaise)?|ketchup|chutney|raita|seasoning|sachet)\s*(\([^)]*\)|\[[^\]]*\])?\s*\.?$/i;

const RULES: Record<DishKind, Rule> = {
  drinks: {
    name: /\b(coffee|cappuccino|latte|espresso|americano|mocha|macchiato|frapp[eé]|cold brew|flat white|cortado|tea|chai|shakes?|milk ?shakes?|smoothies?|juices?|lassi|mojitos?|lemonade|nimbu|soda|cooler|iced tea|thick shake|frappuccino|hot chocolate|buttermilk|chaas|badam milk|beverages?|drinks?|coke|pepsi|sprite|thums ?up|fanta|7 ?up|mirinda|water)\b/i,
    section: /\b(coffee|beverages?|drinks?|shakes?|juices?|mocktails?|coolers?)\b/i,
    // "Coffee cake" and "coffee lover's pancakes" are desserts; a burger with a coke is a meal.
    not: new RegExp(`${SAVOURY.source}|\\+|\\bwith\\b|\\b(cakes?|pancakes?|waffles?|cookies?|brownies?|pastry|mousse|ice ?cream)\\b`, 'i'),
  },
  burger: {
    name: /\b(burgers?|whopper|mc ?(chicken|veggie|aloo tikki|spicy))\b/i,
    section: /\bburgers?\b/i,
    not: /\bpizza\b(?!\s*puff)/i, // Domino's "Burger Pizza" is a pizza
  },
  biryani: {
    name: /\b(biry?ani|biriyani|biriani|briyani)\b/i,
    section: /\bbiry?ani|biriyani\b/i,
  },
  dessert: {
    name: /\b(cakes?|cheesecake|pastry|pastries|brownies?|cookies?|donuts?|doughnuts?|muffins?|cupcakes?|mousse|pudding|tiramisu|ice ?creams?|sundae|kulfi|falooda|gulab jamun|jamun|rasmalai|ras ?malai|rasgulla|rasgolla|halwa|kheer|payasam|jalebi|laddoo?|ladoo|barfi|burfi|peda|mysore pak|kaju katli|sweets?|waffles?|pancakes?|crepes?|choco ?lava|lava cake|chocolate|blondie|macarons?|truffle|tart|mithai|shrikhand|basundi|rabdi|rabri)\b/i,
    section: /\b(desserts?|sweets?|cakes?|pastr(y|ies)|ice ?creams?|bakery treats|mithai)\b/i,
    not: /\b(chicken|mutton|lamb|fish|prawns?|keema|biry?ani|noodles?|fried rice|manchurian|chilli|kebab|tikka|curry|pizza|burger|wrap|sweet ?(and|&|n) ?sour|sweet chilli|sweet corn|corn)\b/i,
  },
  chinese: {
    name: /\b(noodles?|hakka|chow ?mein|chopsuey|chop suey|manchurian|fried rice|schezwan|szechuan|sichuan|chilli (chicken|paneer|potato|mushroom|fish|prawns?|baby corn|gobi)|momos?|dim ?sums?|dumplings?|wontons?|spring rolls?|kung pao|hunan|sweet (and|&|n) sour|hot (and|&) sour|thukpa|ramen|bao)\b/i,
    section: /\b(chinese|noodles?|fried rice|momos?|dim ?sums?|oriental|indo[- ]chinese|asian)\b/i,
    // Bakery snacks with a Chinese filling: "Chilli Paneer Plait", "Egg Manchurian Bun".
    not: /\b(plait|buns?|puffs?|samosa|croissant|pizza|biry?ani)\b/i,
  },
  sandwich: {
    name: /\b(sandwich(es)?|sandwhich|panini|subs?|club|toastie|grilled cheese)\b/i,
    section: /\b(sandwich(es)?|subs?|paninis?)\b/i,
    // Waffle and ice-cream "sandwiches" are desserts.
    not: /\b(subzi|sabzi|waffle|ice ?cream|cookie|nutella|choco(late)?|kitkat|oreo)\b/i,
  },
  pizza: {
    name: /\b(pizzas?|margherita|pizzetta|calzone)\b/i,
    section: /\bpizzas?\b/i,
    not: /\b(samosa|puffs?|pizza ?pocket|bread)\b/i,
  },
  rolls: {
    name: /\b(rolls?|wraps?|kathi|kati|frankie|shawarma|shawarama|burrito|quesadilla)\b/i,
    section: /\b(rolls?|wraps?|shawarma|burritos?)\b/i,
    // Spring rolls are Chinese; swiss, cinnamon and cake rolls are desserts.
    // Burrito bowls are rice; kaju and gajak rolls are sweets; shawarma pizzas are pizza.
    not: /\b(spring|swiss|cinnamon|cake|sushi)\s+rolls?\b|\b(bowl|kaju|gajak|pizza)\b/i,
  },
};

/** The cravings a dish belongs to. Usually one, sometimes none. */
export function dishKinds(name: string, section = ''): DishKind[] {
  const out: DishKind[] = [];
  if (EXTRAS.test(name) && !/\bwith\b/i.test(name)) return out;
  for (const kind of Object.keys(RULES) as DishKind[]) {
    const rule = RULES[kind];
    if (rule.not?.test(name)) continue;
    if (rule.name.test(name) || (rule.section?.test(section) ?? false)) out.push(kind);
  }
  // A dish named as one thing beats a section that says another:
  // "Chicken Burger" in a "Desserts & Shakes" section is a burger.
  const named = out.filter((k) => RULES[k].name.test(name));
  const placed = out.filter((k) => RULES[k].section?.test(section));
  // Chilli and manchurian turn up in fusion dishes, so Chinese gives way:
  // "Chilli Chicken Biryani" is a biryani, "Chilli Paneer Sizzle" under Veg Pizza is a pizza.
  if (named.includes('chinese')) {
    const other = named.filter((k) => k !== 'chinese');
    if (other.length) return other;
    const shelf = placed.filter((k) => k !== 'chinese');
    if (shelf.length) return shelf;
  }
  return named.length ? named : out;
}
