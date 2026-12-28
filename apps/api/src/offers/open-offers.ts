import { and, gt, isNull, or } from 'drizzle-orm';
import { offers } from '../db/schema.js';

/** Checks the expiry date too, because the import marks offers as closed only once a day. */
export function isOpen(now = new Date()) {
  return and(isNull(offers.closedAt), or(isNull(offers.expiresAt), gt(offers.expiresAt, now)));
}
