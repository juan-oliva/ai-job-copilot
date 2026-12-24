import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { migrateDatabase } from '../src/db/migrate.js';
import { resetDatabase } from '../src/db/reset.js';
import { ingestRuns, offers } from '../src/db/schema.js';

const url = process.env.DATABASE_URL!;
const pool = new pg.Pool({ connectionString: url });
const db = drizzle(pool);
afterAll(() => pool.end());

const offer: typeof offers.$inferInsert = {
  source: 'test',
  externalId: 'database-spec',
  title: 'Backend developer',
  company: 'Example',
  description: 'Build APIs.',
  countries: ['ES'],
  skills: ['TypeScript'],
  sourceUrl: 'https://example.com/job',
  applyUrl: 'https://example.com/apply',
  publishedAt: new Date('2026-12-24T09:00:00Z'),
  contentHash: 'hash',
  embedding: Array.from({ length: 1024 }, (_, index) => index / 1024),
};

describe('database', () => {
  it('applies nothing when the migrations have already run', async () => {
    expect(await migrateDatabase(url)).toBe(0);
  });

  it('stores an offer and its embedding', async () => {
    const [saved] = await db.insert(offers).values(offer).returning();
    expect(saved).toMatchObject({ countries: ['ES'], closedAt: null });
    expect(saved?.embedding).toHaveLength(1024);
  });

  it('rejects the same offer from the same source twice', async () => {
    const twice = { ...offer, externalId: 'twice' };
    await expect(db.insert(offers).values([twice, twice])).rejects.toMatchObject({
      cause: { constraint: 'offers_source_external_id' },
    });
  });

  it('starts an import run as running with zero counts', async () => {
    const [run] = await db.insert(ingestRuns).values({ source: 'test' }).returning();
    expect(run).toMatchObject({ status: 'running', fetched: 0, endedAt: null });
  });

  it.each([
    'postgresql://app:app@db.example.com/app',
    'postgresql://app:app@localhost/app?host=db.example.com',
  ])('refuses to reset a database that is not local: %s', async (remote) => {
    await expect(resetDatabase(remote)).rejects.toThrow(/Refusing to reset/);
  });
});
