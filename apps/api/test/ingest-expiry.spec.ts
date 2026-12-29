import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { offers } from '../src/db/schema.js';
import { ingest } from '../src/ingest/ingest.js';
import { FakeEmbedder } from './fake-embedder.js';
import { FakeSource, sourceJob } from './fake-source.js';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool);
afterAll(() => pool.end());
const embedder = new FakeEmbedder();

const NAME = 'expiry';
const before = new Date('2027-01-31T23:59:59Z');
const expiry = new Date('2027-02-01T00:00:00Z');
const later = new Date('2027-04-01T00:00:00Z');
const log = () => {};

const closedAt = async (externalId: string) => {
  const [offer] = await db
    .select()
    .from(offers)
    .where(and(eq(offers.source, NAME), eq(offers.externalId, externalId)));
  return offer?.closedAt;
};

let source: FakeSource;
beforeEach(async () => {
  await db.delete(offers).where(eq(offers.source, NAME));
  source = new FakeSource(NAME, [
    [sourceJob('expiring'), sourceJob('staying', { expiresAt: later })],
  ]);
  await ingest(db, source, embedder, { now: before, log });
});

describe('closing offers', () => {
  it('closes an offer from its exact expiry time', async () => {
    expect(await closedAt('expiring')).toBeNull();
    const run = await ingest(db, source, embedder, { now: expiry, log });
    expect(run).toMatchObject({ status: 'succeeded', closed: 1 });
    expect(await closedAt('expiring')).toEqual(expiry);
    expect(await closedAt('staying')).toBeNull();
  });

  it('closes a missing offer only if the source says it is closed', async () => {
    source.pages = [[sourceJob('new', { expiresAt: later })]];
    source.closed = ['expiring'];
    const run = await ingest(db, source, embedder, { now: before, log });
    expect(source.checked.sort()).toEqual(['expiring', 'staying']);
    expect(run).toMatchObject({ added: 1, closed: 1 });
    expect(await closedAt('expiring')).toEqual(before);
    expect(await closedAt('staying')).toBeNull();
  });

  it('opens an offer again when it returns with a new expiry date', async () => {
    await ingest(db, source, embedder, { now: expiry, log });
    source.pages = [[sourceJob('expiring', { expiresAt: later })]];
    await ingest(db, source, embedder, { now: expiry, log });
    expect(await closedAt('expiring')).toBeNull();
  });
});
