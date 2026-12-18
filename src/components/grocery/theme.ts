/** Grocery section colours. */
export const G = {
  ink: '#14261C',
  muted: '#5C6B62',
  green: '#14804A',
  greenDeep: '#0D5C35',
  greenSoft: '#E6F4EA',
  tile: '#F3F6F1',
  line: '#E7ECE6',
  deal: '#FFD54A',
  error: '#B3261E',
};

export const rupees = (n: number) => `₹${Number.isInteger(n) ? n.toLocaleString('en-IN') : n.toFixed(2)}`;
