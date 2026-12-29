import { countrySchema, MAX_SEARCH_LENGTH, type Country } from '@copilot/shared';

const DEFAULT_COUNTRIES: Country[] = ['ES'];
const ALL = 'all';

export interface OfferFilters {
  q: string;
  /** Empty means every country. */
  countries: Country[];
  page: number;
}

export const NO_FILTERS: OfferFilters = { q: '', countries: [], page: 1 };

/** Reads the page's address. Anything invalid in it falls back to the default. */
export function readFilters(params: URLSearchParams): OfferFilters {
  const page = Number(params.get('page'));
  return {
    q: (params.get('q') ?? '').trim().slice(0, MAX_SEARCH_LENGTH),
    countries: readCountries(params.get('country')),
    page: Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
  };
}

export function readCountries(value: string | null): Country[] {
  if (value === ALL) return [];
  const codes = (value ?? '')
    .split(',')
    .flatMap((code) => countrySchema.safeParse(code).data ?? []);
  return codes.length > 0 ? codes : DEFAULT_COUNTRIES;
}

/** For the page's address, where a missing country means the default one. */
export function toPageParams({ q, countries, page }: OfferFilters): URLSearchParams {
  const params = toApiParams({ q, countries, page });
  if (countries.length === 0) params.set('country', ALL);
  return params;
}

/** For the API, where a missing country means every country. */
export function toApiParams({ q, countries, page }: OfferFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (countries.length > 0) params.set('country', countries.join(','));
  if (page > 1) params.set('page', String(page));
  return params;
}
