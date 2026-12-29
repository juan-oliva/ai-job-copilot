import type { Country } from '@copilot/shared';
import { and, arrayOverlaps, eq, gt, isNull, or } from 'drizzle-orm';
import { offers } from '../db/schema.js';

/** Checks the expiry date too, because the import marks offers as closed only once a day. */
export function isOpen(now = new Date()) {
  return and(isNull(offers.closedAt), or(isNull(offers.expiresAt), gt(offers.expiresAt, now)));
}

/** No countries means no filter. An offer without countries is open everywhere. */
export function isOpenTo(countries: Country[]) {
  if (countries.length === 0) return undefined;
  return or(arrayOverlaps(offers.countries, countries), eq(offers.countries, []));
}
