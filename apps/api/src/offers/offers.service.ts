import { OFFERS_PER_PAGE, type Offer, type OfferList, type OffersQuery } from '@copilot/shared';
import { GoneException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, arrayOverlaps, desc, eq, or, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { offers } from '../db/schema.js';
import { OffersCache } from './offers.cache.js';
import { isOpen } from './open-offers.js';
import { searchPatterns } from './search-words.js';

const summary = {
  id: offers.id,
  title: offers.title,
  company: offers.company,
  countries: offers.countries,
  skills: offers.skills,
  salaryMin: offers.salaryMin,
  salaryMax: offers.salaryMax,
  salaryCurrency: offers.salaryCurrency,
  salaryPeriod: offers.salaryPeriod,
  sourceUrl: offers.sourceUrl,
  applyUrl: offers.applyUrl,
  publishedAt: offers.publishedAt,
};
const searchedText = sql`concat_ws(' ', ${offers.title}, ${offers.company}, array_to_string(${offers.skills}, ' '))`;

@Injectable()
export class OffersService {
  private readonly db: NodePgDatabase;

  constructor(
    @Inject(pg.Pool) pool: pg.Pool,
    @Inject(OffersCache) private readonly cache: OffersCache,
  ) {
    this.db = drizzle(pool);
  }

  async list({ q, country, page }: OffersQuery): Promise<OfferList> {
    const patterns = searchPatterns(q);
    const key = `offers:${JSON.stringify([patterns, country, page])}`;
    const cached = await this.cache.get(key);
    if (cached) return cached;

    const where = and(
      isOpen(),
      country.length > 0
        ? or(arrayOverlaps(offers.countries, country), eq(offers.countries, []))
        : undefined,
      ...patterns.map((pattern) => sql`${searchedText} ~* ${pattern}`),
    );
    const [rows, total] = await Promise.all([
      this.db
        .select(summary)
        .from(offers)
        .where(where)
        // The ID keeps the order fixed between pages when dates are equal.
        .orderBy(desc(offers.publishedAt), desc(offers.id))
        .limit(OFFERS_PER_PAGE)
        .offset((page - 1) * OFFERS_PER_PAGE),
      this.db.$count(offers, where),
    ]);
    const list = { offers: rows.map(withIsoDate), total };
    void this.cache.set(key, list);
    return list;
  }

  async get(id: number): Promise<Offer> {
    const [row] = await this.db
      .select({
        ...summary,
        description: offers.description,
        open: sql<boolean>`${isOpen()}`,
      })
      .from(offers)
      .where(eq(offers.id, id));
    if (!row) throw new NotFoundException('Offer not found');
    const { open, ...offer } = row;
    if (!open) throw new GoneException('This offer is no longer open');
    return withIsoDate(offer);
  }
}

function withIsoDate<T extends { publishedAt: Date }>(row: T) {
  return { ...row, publishedAt: row.publishedAt.toISOString() };
}
