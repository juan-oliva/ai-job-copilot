const EU = [
  ...['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE'],
  ...['IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'],
];
const TARGET_COUNTRIES = new Set([...EU, 'US']);

/** Names that differ from the ones built into Node. */
const ALIASES: Record<string, string> = {
  'Bonaire, Sint Eustatius and Saba': 'BQ',
  'Brunei Darussalam': 'BN',
  'Cabo Verde': 'CV',
  Congo: 'CG',
  'Congo, The Democratic Republic of the': 'CD',
  'Czech Republic': 'CZ',
  'Falkland Islands (Malvinas)': 'FK',
  'Heard Island and McDonald Islands': 'HM',
  'Holy See (Vatican City State)': 'VA',
  'Hong Kong': 'HK',
  "Lao People's Democratic Republic": 'LA',
  Macao: 'MO',
  'Micronesia, Federated States of': 'FM',
  Myanmar: 'MM',
  'Palestine, State of': 'PS',
  Pitcairn: 'PN',
  'Russian Federation': 'RU',
  'Saint Helena, Ascension and Tristan da Cunha': 'SH',
  'Saint Martin (French part)': 'MF',
  'Saint Vincent and the Grenadines': 'VC',
  'Sint Maarten (Dutch part)': 'SX',
  'South Georgia and the South Sandwich Islands': 'GS',
  'Syrian Arab Republic': 'SY',
  Turkey: 'TR',
  'United States Minor Outlying Islands': 'UM',
  'Virgin Islands, British': 'VG',
  'Virgin Islands, U.S.': 'VI',
  'Wallis and Futuna': 'WF',
};

const codesByName = buildCodesByName();

export function mapCountries(names: string[]): { codes: string[]; unknown: string[] } {
  const codes = new Set<string>();
  const unknown: string[] = [];
  for (const name of names) {
    const code = codesByName.get(normalize(name));
    if (code) codes.add(code);
    else unknown.push(name);
  }
  return { codes: [...codes].sort(), unknown };
}

/** An empty list means open everywhere. */
export function isOpenToTargetCountries(codes: string[]): boolean {
  return codes.length === 0 || codes.some((code) => TARGET_COUNTRIES.has(code));
}

export function isInEu(code: string): boolean {
  return EU.includes(code);
}

function buildCodesByName(): Map<string, string> {
  const names = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
  const notCountries = ['EU', 'EZ', 'QO', 'UN', 'ZZ'];
  const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  const result = new Map<string, string>();
  for (const code of letters.flatMap((first) => letters.map((second) => first + second))) {
    // Node also knows retired codes; this turns UK into GB and FX into FR.
    const current = new Intl.Locale(`und-${code}`).region;
    const name = names.of(code);
    if (name && current && !notCountries.includes(code)) result.set(normalize(name), current);
  }
  for (const [name, code] of Object.entries(ALIASES)) result.set(normalize(name), code);
  return result;
}

function normalize(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replaceAll('’', "'")
    .replaceAll('&', 'and')
    .replace(/\bSt\.?(?= )/g, 'Saint')
    .trim()
    .toLowerCase();
}
