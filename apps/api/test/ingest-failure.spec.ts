import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { ingestRuns, offers } from '../src/db/schema.js';
import { HimalayasAdapter } from '../src/ingest/himalayas-adapter.js';
import { ingest } from '../src/ingest/ingest.js';
import { FakeEmbedder } from './fake-embedder.js';
import { FakeSource, sourceJob } from './fake-source.js';
import { himalayasJob, jobsPage } from './himalayas-job.js';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool);
afterAll(() => pool.end());
const embedder = new FakeEmbedder();

const log = () => {};
const now = new Date('2026-12-28T00:00:00Z');

/** Answers with the given responses, then fails for good. */
function failingAfter(...responses: Response[]) {
  return new HimalayasAdapter({
    log,
    sleep: () => Promise.resolve(),
    fetch: () => Promise.resolve(responses.shift() ?? new Response('', { status: 503 })),
  });
}

describe('a failing import', () => {
  it('marks the run failed after three 5xx errors and keeps every offer', async () => {
    const other = 'https://himalayas.app/companies/example/jobs/other';
    const first = failingAfter(jobsPage(himalayasJob()));
    await ingest(db, first, embedder, { now, log });

    const second = failingAfter(jobsPage(himalayasJob({ guid: other })));
    const run = await ingest(db, second, embedder, { now, log });
    expect(run).toMatchObject({ status: 'failed', fetched: 1, added: 1, closed: 0 });
    expect(run.error).toBe('Himalayas answered 503, 3 times in a row');
    expect(run.endedAt).not.toBeNull();

    const [logged] = await db.select().from(ingestRuns).where(eq(ingestRuns.id, run.id));
    expect(logged).toEqual(run);
    const rows = await db.select().from(offers).where(eq(offers.source, 'himalayas'));
    expect(rows).toHaveLength(2);
    expect(rows.every((offer) => offer.closedAt === null)).toBe(true);
  });

  it('still closes expired offers', async () => {
    const source = new FakeSource('failure', [[sourceJob('expiring')]]);
    await ingest(db, source, embedder, { now, log });
    source.pages = [];
    const run = await ingest(db, source, embedder, { now: new Date('2027-02-02T00:00:00Z'), log });
    expect(run).toMatchObject({
      status: 'failed',
      error: 'The source returned no jobs',
      closed: 1,
    });
  });

  it('logs a database error without the query or the offer text', async () => {
    const source = new FakeSource('failure', [[sourceJob('bad', { title: 'Backend\0Developer' })]]);
    const run = await ingest(db, source, embedder, { now, log });
    expect(run.status).toBe('failed');
    expect(run.error).toMatch(/invalid byte sequence/);
    expect(run.error).not.toMatch(/insert into|Node\.js/);
  });
});
