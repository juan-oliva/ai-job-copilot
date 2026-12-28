import { lte } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { cvs } from '../db/schema.js';

/** The sample CV has no expiry date, so it never matches. */
export async function purgeExpiredCvs(db: NodePgDatabase, now = new Date()): Promise<number> {
  const { rowCount } = await db.delete(cvs).where(lte(cvs.expiresAt, now));
  return rowCount ?? 0;
}
