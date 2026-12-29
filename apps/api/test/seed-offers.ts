import { drizzle } from 'drizzle-orm/node-postgres';
import { Redis } from 'ioredis';
import pg from 'pg';
import { offers } from '../src/db/schema.js';

type NewOffer = typeof offers.$inferInsert;

/** Every title starts with the given word, so tests can tell their offers from other files'. */
export async function seedOffers(word: string, list: Record<string, Partial<NewOffer>>) {
  // Lists cached by an earlier run would hide the new offers.
  const redis = new Redis(process.env.REDIS_URL!);
  await redis.flushdb();
  redis.disconnect();

  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const rows = await drizzle(pool)
    .insert(offers)
    .values(
      Object.entries(list).map(([name, overrides]) => ({
        source: word,
        externalId: name,
        title: `${word} ${name}`,
        company: 'Example',
        description: 'Build APIs.',
        countries: ['ES'],
        skills: [],
        sourceUrl: `https://example.com/${name}`,
        applyUrl: `https://example.com/${name}/apply?from=api&x=1`,
        publishedAt: new Date('2026-12-20T09:00:00Z'),
        contentHash: 'hash',
        ...overrides,
      })),
    )
    .returning({ id: offers.id, name: offers.externalId });
  await pool.end();
  return Object.fromEntries(rows.map(({ name, id }) => [name, id]));
}

/** For tests that need to know every offer in the database. */
export async function clearOffers() {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  await drizzle(pool).delete(offers);
  await pool.end();
}
