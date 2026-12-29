import { z } from 'zod';

export const EU_COUNTRIES = [
  ...([
    'AT',
    'BE',
    'BG',
    'HR',
    'CY',
    'CZ',
    'DK',
    'EE',
    'FI',
    'FR',
    'DE',
    'GR',
    'HU',
    'IE',
  ] as const),
  ...(['IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'] as const),
] as const;

/** The countries whose offers are imported, so the only ones worth filtering by. */
export const COUNTRIES = [...EU_COUNTRIES, 'US'] as const;

export const countrySchema = z.enum(COUNTRIES);
export type Country = z.infer<typeof countrySchema>;

/** Comma-separated codes, such as `ES,DE`. Left out means every country. */
export const countryListSchema = z
  .string()
  .transform((codes) => codes.split(','))
  .pipe(z.array(countrySchema))
  .transform((codes) => [...new Set(codes)].sort())
  .default([]);
