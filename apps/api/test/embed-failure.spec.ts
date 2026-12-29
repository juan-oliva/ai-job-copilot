import type { NestExpressApplication } from '@nestjs/platform-express';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { offers } from '../src/db/schema.js';
import { ingest } from '../src/ingest/ingest.js';
import { createApp, fakeEmbedderOf } from './create-app.js';
import { fixture, visitor } from './cv-client.js';
import { FakeEmbedder } from './fake-embedder.js';
import { FakeSource, sourceJob } from './fake-source.js';
import { clearOffers } from './seed-offers.js';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool);
let app: NestExpressApplication;
beforeAll(async () => {
  await clearOffers();
  app = await createApp();
});
afterAll(async () => {
  await app.close();
  await pool.end();
});

describe('when Voyage is down', () => {
  it('keeps the CV, answers 502, then matches without a new upload', async () => {
    const voyage = fakeEmbedderOf(app);
    voyage.down = true;
    const ana = visitor(app);
    expect((await ana.upload(fixture('cv.pdf'))).status).toBe(201);

    const response = await ana.matches();
    expect(response.status).toBe(502);
    expect(response.body).toMatchObject({
      code: 'EMBEDDINGS_FAILED',
      message: expect.stringContaining('try again') as string,
    });
    expect((await ana.current()).status).toBe(200);

    voyage.down = false;
    expect((await ana.matches()).status).toBe(200);
  });

  it('keeps imported offers, marks the run failed and embeds them next time', async () => {
    const embedder = new FakeEmbedder();
    const source = new FakeSource('embed-failure', [[sourceJob('a')]]);
    const options = { now: new Date('2026-12-28T00:00:00Z'), log: () => {} };
    embedder.down = true;
    const failed = await ingest(db, source, embedder, options);
    expect(failed).toMatchObject({ status: 'failed', added: 1, error: 'Voyage answered 503' });
    expect(await db.select().from(offers)).toMatchObject([{ embedding: null, closedAt: null }]);

    embedder.down = false;
    expect(await ingest(db, source, embedder, options)).toMatchObject({ status: 'succeeded' });
    expect((await db.select().from(offers))[0]?.embedding).toHaveLength(1024);

    embedder.down = true;
    source.pages = [[sourceJob('a', { title: 'React Developer' })]];
    await ingest(db, source, embedder, options);
    expect(await db.select().from(offers)).toMatchObject([{ embedding: null }]);
  });
});
