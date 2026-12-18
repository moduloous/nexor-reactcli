/** White pages and five blues, shared by every Stays screen. */
export const BLUE = {
  icy: '#AED5F5',
  azure: '#367ADF',
  sky: '#4FACE5',
  french: '#394988',
  charcoal: '#353A4C',
};

export const S = {
  page: '#FFFFFF',
  ink: '#1F2333',
  muted: '#5C6479',
  faint: '#98A1B4',
  soft: '#EDF4FC', // a pale wash of icy blue for chips, fields and buttons
  line: '#DCE6F2',
  action: BLUE.charcoal,
  good: '#2F7A4D',
  white: '#FFFFFF',
  accent: BLUE.icy,
  star: BLUE.azure,
};

/** The place cards take the blues in turn, each with text that reads well on it. */
export const SHADES: { colors: [string, string]; title: string; body: string }[] = [
  { colors: [BLUE.icy, '#C4E1F8'], title: '#2A64BE', body: BLUE.charcoal },
  { colors: [BLUE.azure, '#4C8BE6'], title: '#FFFFFF', body: '#E3EEFC' },
  { colors: [BLUE.sky, '#68BAEB'], title: BLUE.charcoal, body: '#24293A' },
  { colors: [BLUE.french, '#4757A0'], title: BLUE.icy, body: '#D8E5F6' },
  { colors: [BLUE.charcoal, '#434A60'], title: BLUE.sky, body: '#D5DBE6' },
];

/** The detail page's sheet. */
export const SHEET = [BLUE.icy, '#C9E3F8', '#E8F2FC'];
