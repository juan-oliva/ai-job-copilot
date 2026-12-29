import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { embedOffers } from '../src/embeddings/embed-offers.js';
import { ingest } from '../src/ingest/ingest.js';
import { FakeEmbedder } from './fake-embedder.js';
import { FakeSource, sourceJob } from './fake-source.js';
import { clearOffers } from './seed-offers.js';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool);
afterAll(() => pool.end());

const options = { now: new Date('2026-12-28T00:00:00Z'), log: () => {} };
let embedder: FakeEmbedder;
beforeEach(async () => {
  await clearOffers();
  embedder = new FakeEmbedder();
});
const embeddedTexts = () => embedder.requests.flatMap(({ texts }) => texts);

describe('embedding offers', () => {
  it('embeds the title, skills and description as a document', async () => {
    await ingest(db, new FakeSource('skip', [[sourceJob('a')]]), embedder, options);
    expect(embedder.requests).toEqual([
      {
        texts: ['Backend Developer\n\nSkills: Node.js\n\nBuild APIs with Node.js.'],
        inputType: 'document',
      },
    ]);
  });

  it('skips unchanged offers and embeds changed and new ones', async () => {
    const source = new FakeSource('skip', [[sourceJob('a'), sourceJob('b')]]);
    await ingest(db, source, embedder, options);
    expect(embeddedTexts()).toHaveLength(2);

    embedder.requests = [];
    await ingest(db, source, embedder, options);
    expect(embedder.requests).toEqual([]);

    source.pages = [[sourceJob('a'), sourceJob('b', { title: 'React Developer' }), sourceJob('c')]];
    await ingest(db, source, embedder, options);
    expect(embeddedTexts()).toHaveLength(2);
    expect(embeddedTexts()[0]).toMatch(/^React Developer/);
  });

  it('works in batches and skips closed offers', async () => {
    const jobs = Array.from({ length: 51 }, (_, index) => sourceJob(`job-${index}`));
    const soon = new Date('2026-12-29T00:00:00Z');
    embedder.down = true;
    const source = new FakeSource('skip', [[...jobs, sourceJob('expiring', { expiresAt: soon })]]);
    await ingest(db, source, embedder, options);

    embedder = new FakeEmbedder();
    expect(await embedOffers(db, embedder, { ...options, now: soon })).toBe(51);
    expect(embedder.requests.map(({ texts }) => texts.length)).toEqual([50, 1]);
  });
});
