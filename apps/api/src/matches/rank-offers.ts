import type { Country } from '@copilot/shared';
import { and, asc, cosineDistance, isNotNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { offers } from '../db/schema.js';
import { offerSummary } from '../offers/offers.service.js';
import { isOpen, isOpenTo } from '../offers/open-offers.js';

interface Options {
  countries: Country[];
  limit: number;
  now: Date;
}

/** The match evaluation runs this too, so that it measures what visitors get. */
export function rankOffers(
  db: NodePgDatabase,
  embedding: number[],
  { countries, limit, now }: Options,
) {
  const distance = cosineDistance(offers.embedding, embedding);
  return db
    .select({ ...offerSummary, score: sql<number>`1 - (${distance})` })
    .from(offers)
    .where(and(isOpen(now), isOpenTo(countries), isNotNull(offers.embedding)))
    .orderBy(asc(distance), asc(offers.id))
    .limit(limit);
}
