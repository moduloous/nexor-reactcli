import { create } from 'zustand';
import type { PackSize } from '../api/swiggy.mappers';

export interface CartLine { pack: PackSize; quantity: number }

interface GroceryCart {
  lines: CartLine[];
  change: (pack: PackSize, by: number) => void;
  clear: () => void;
}

/** Shared by the grocery screen and its cart. */
export const useGroceryCart = create<GroceryCart>((set) => ({
  lines: [],
  change: (pack, by) =>
    set(({ lines }) => {
      const existing = lines.find((l) => l.pack.spinId === pack.spinId);
      if (!existing) return by > 0 ? { lines: [...lines, { pack, quantity: by }] } : { lines };
      return {
        lines: lines
          .map((l) => (l === existing ? { ...l, quantity: l.quantity + by } : l))
          .filter((l) => l.quantity > 0),
      };
    }),
  clear: () => set({ lines: [] }),
}));

export function cartTotals(lines: CartLine[]) {
  return lines.reduce(
    (t, { pack, quantity }) => ({
      count: t.count + quantity,
      total: t.total + pack.price * quantity,
      saved: t.saved + ((pack.mrp ?? pack.price) - pack.price) * quantity,
    }),
    { count: 0, total: 0, saved: 0 },
  );
}
