import { eq } from 'drizzle-orm';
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

const NAME = 'idempotent';
const options = { now: new Date('2026-12-28T00:00:00Z'), log: () => {} };
const embedding = Array.from({ length: 1024 }, () => 0.5);
const saved = () =>
  db.select().from(offers).where(eq(offers.source, NAME)).orderBy(offers.externalId);

beforeEach(() => db.delete(offers).where(eq(offers.source, NAME)));

describe('importing the same offers twice', () => {
  it('creates no duplicates and keeps embeddings', async () => {
    const source = new FakeSource(NAME, [[sourceJob('a'), sourceJob('b')], [sourceJob('a')]]);
    const first = await ingest(db, source, embedder, options);
    expect(first).toMatchObject({ status: 'succeeded', fetched: 2, added: 2, updated: 0 });
    await db.update(offers).set({ embedding }).where(eq(offers.source, NAME));

    const second = await ingest(db, source, embedder, options);
    expect(second).toMatchObject({ status: 'succeeded', fetched: 2, added: 0, updated: 0 });
    const rows = await saved();
    expect(rows.map((offer) => offer.externalId)).toEqual(['a', 'b']);
    expect(rows.every((offer) => offer.embedding !== null)).toBe(true);
  });

  it('updates a changed offer and replaces its embedding', async () => {
    const source = new FakeSource(NAME, [[sourceJob('a')]]);
    await ingest(db, source, embedder, options);
    await db.update(offers).set({ embedding }).where(eq(offers.source, NAME));

    source.pages = [[sourceJob('a', { title: 'Senior Backend Developer' })]];
    expect(await ingest(db, source, embedder, options)).toMatchObject({ added: 0, updated: 1 });
    const [offer] = await saved();
    expect(offer?.title).toBe('Senior Backend Developer');
    expect(offer?.embedding).toHaveLength(1024);
    expect(offer?.embedding).not.toEqual(embedding);
  });

  it('takes a new expiry date without counting it as a change', async () => {
    const source = new FakeSource(NAME, [[sourceJob('a')]]);
    await ingest(db, source, embedder, options);
    const expiresAt = new Date('2027-03-01T00:00:00Z');
    source.pages = [[sourceJob('a', { expiresAt })]];
    expect(await ingest(db, source, embedder, options)).toMatchObject({ added: 0, updated: 0 });
    expect(await saved()).toMatchObject([{ expiresAt }]);
  });

  it('saves plain text, country codes, skills and the salary period', async () => {
    await ingest(db, new FakeSource(NAME, [[sourceJob('a')]]), embedder, options);
    expect(await saved()).toMatchObject([
      {
        description: 'Build APIs with Node.js.',
        countries: ['ES'],
        skills: ['Node.js'],
        salaryPeriod: 'hourly',
      },
    ]);
  });

  it('leaves out unrelated jobs, other regions and countries it cannot recognise', async () => {
    const messages: string[] = [];
    const source = new FakeSource(NAME, [
      [
        sourceJob('role', { title: 'Accountant' }),
        sourceJob('region', { countries: ['Brazil'] }),
        sourceJob('unknown', { countries: ['Atlantis'] }),
        sourceJob('partly-unknown', { countries: ['Atlantis', 'Spain'] }),
        sourceJob('everywhere', { countries: [] }),
      ],
    ]);
    const run = await ingest(db, source, embedder, {
      ...options,
      log: (text) => messages.push(text),
    });
    expect(run).toMatchObject({ status: 'succeeded', fetched: 5, added: 2 });
    const rows = await saved();
    expect(rows.map((offer) => [offer.externalId, offer.countries])).toEqual([
      ['everywhere', []],
      ['partly-unknown', ['ES']],
    ]);
    expect(messages).toContain('Unknown countries: Atlantis');
  });
});
