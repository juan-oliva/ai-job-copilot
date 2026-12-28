import { cvSchema } from '@copilot/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import pg from 'pg';
import request from 'supertest';
import { cvs } from '../src/db/schema.js';
import { createApp } from './create-app.js';
import { cookieOf, fixture, visitor } from './cv-client.js';

const SKILLS = [
  ...['TypeScript', 'React', 'Angular', 'Node.js', 'NestJS'],
  ...['PostgreSQL', 'Redis', 'Docker', 'Playwright'],
];
const DAY_MS = 24 * 60 * 60 * 1000;

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool);
let app: NestExpressApplication;
beforeAll(async () => {
  app = await createApp();
});
afterAll(async () => {
  await app.close();
  await pool.end();
});

describe('uploading a CV', () => {
  it.each(['cv.pdf', 'cv.docx'])('reads the skills of %s', async (name) => {
    const ana = visitor(app);
    const before = Date.now();
    const response = await ana.upload(fixture(name), name);
    expect(response.status).toBe(201);
    const cv = cvSchema.strict().parse(response.body);
    expect(cv.skills).toEqual(SKILLS);
    expect(Date.parse(cv.expiresAt)).toBeGreaterThanOrEqual(before + DAY_MS);
    expect(Date.parse(cv.expiresAt)).toBeLessThanOrEqual(Date.now() + DAY_MS);

    expect((await ana.current()).body).toEqual(cv);
  });

  it('goes by the content of the file, not its name', async () => {
    const response = await visitor(app).upload(fixture('cv.docx'), 'cv.pdf');
    expect(response.status).toBe(201);
  });

  it('protects the session cookie and stores only its hash', async () => {
    const response = await visitor(app).upload(fixture('cv.pdf'));
    const cookie = cookieOf(response.headers);
    expect(cookie).toMatch(/; HttpOnly/);
    expect(cookie).toMatch(/; Secure/);
    expect(cookie).toMatch(/; SameSite=Lax/);
    expect(cookie).toMatch(/Max-Age=86400;/);

    const { id } = cvSchema.parse(response.body);
    const [row] = await db.select().from(cvs).where(eq(cvs.id, id));
    expect(row?.sessionHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row?.text).toContain('Ana Example');
  });

  it('replaces the CV of the session', async () => {
    const ana = visitor(app);
    const first = cvSchema.parse((await ana.upload(fixture('cv.pdf'))).body);
    const second = cvSchema.parse((await ana.upload(fixture('cv.docx'))).body);
    expect(second.id).not.toBe(first.id);
    expect(await db.$count(cvs, eq(cvs.id, first.id))).toBe(0);
  });

  it('keeps the current CV when the new file is rejected', async () => {
    const ana = visitor(app);
    const first = await ana.upload(fixture('cv.pdf'));
    expect((await ana.upload(fixture('scanned.pdf'))).status).toBe(422);
    expect((await ana.current()).body).toEqual(first.body);
  });

  it('keeps one CV when a session uploads two at once', async () => {
    const ana = visitor(app);
    await ana.upload(fixture('cv.pdf'));
    const responses = await Promise.all([
      ana.upload(fixture('cv.pdf')),
      ana.upload(fixture('cv.docx')),
    ]);
    expect(responses.map(({ status }) => status)).toEqual([201, 201]);
    expect((await ana.current()).status).toBe(200);
  });

  it('returns 400 without a file', async () => {
    const response = await request(app.getHttpServer()).post('/api/cvs');
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'INVALID_INPUT' });
  });
});
