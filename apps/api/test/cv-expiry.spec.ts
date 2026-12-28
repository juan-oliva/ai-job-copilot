import { cvSchema } from '@copilot/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { Clock } from '../src/clock.js';
import { purgeExpiredCvs } from '../src/cvs/purge.js';
import { cvs } from '../src/db/schema.js';
import { createApp } from './create-app.js';
import { fixture, visitor } from './cv-client.js';

const DAY_MS = 24 * 60 * 60 * 1000;
// In the past, so that purging at these times leaves the CVs of other tests alone.
const UPLOADED = Date.parse('2026-01-10T09:00:00Z');

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool);
let app: NestExpressApplication;
let now: number;
beforeEach(async () => {
  now = UPLOADED;
  app = await createApp();
  app.get(Clock).now = () => new Date(now);
});
afterEach(() => app.close());
afterAll(() => pool.end());

describe('a CV after 24 hours', () => {
  it('is refused from exactly 24 hours, before any purge', async () => {
    const ana = visitor(app);
    await ana.upload(fixture('cv.pdf'));

    now = UPLOADED + DAY_MS - 1;
    expect((await ana.current()).status).toBe(200);
    now = UPLOADED + DAY_MS;
    const response = await ana.current();
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: 'CV_NOT_FOUND' });
    expect((await ana.remove()).status).toBe(404);
  });

  it('is removed by the purge, which leaves current CVs and the sample', async () => {
    const response = await visitor(app).upload(fixture('cv.pdf'));
    const { id } = cvSchema.parse(response.body);
    const [sample] = await db
      .insert(cvs)
      .values({ text: 'Sample', skills: [], isSample: true })
      .returning();

    await purgeExpiredCvs(db, new Date(UPLOADED + DAY_MS - 1));
    expect(await db.$count(cvs, eq(cvs.id, id))).toBe(1);
    expect(await purgeExpiredCvs(db, new Date(UPLOADED + DAY_MS))).toBeGreaterThanOrEqual(1);
    expect(await db.$count(cvs, eq(cvs.id, id))).toBe(0);
    expect(await db.$count(cvs, eq(cvs.id, sample!.id))).toBe(1);
  });
});
