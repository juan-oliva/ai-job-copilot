import { inspect } from 'node:util';
import { Logger, type LoggerService } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { strToU8, zipSync } from 'fflate';
import pg from 'pg';
import { createApp } from './create-app.js';
import { fixture, visitor } from './cv-client.js';

const SECRET = 'Ana Example';
const lines: string[] = [];
const record = (...values: unknown[]) => {
  lines.push(values.map((value) => (typeof value === 'string' ? value : inspect(value))).join(' '));
};
const recorder: LoggerService = { log: record, warn: record, error: record };

const methods = ['log', 'info', 'warn', 'error', 'debug'] as const;
const originals = { ...console };

let app: NestExpressApplication;
beforeAll(async () => {
  // Libraries write to the console directly.
  for (const method of methods) console[method] = record;
  app = await createApp();
  Logger.overrideLogger(recorder);
});
afterAll(async () => {
  Object.assign(console, originals);
  await app.close();
});
beforeEach(() => {
  lines.length = 0;
});

const logged = () => lines.join('\n');

describe('the logs', () => {
  it('leave out the text of a CV that is read', async () => {
    expect((await visitor(app).upload(fixture('cv.pdf'), `${SECRET}.pdf`)).status).toBe(201);
    expect(logged()).not.toContain(SECRET);
  });

  it.each([
    ['PDF', Buffer.from(`%PDF-1.7\n1 0 obj\n(${SECRET}) Tj\n<< /${SECRET}`)],
    [
      'DOCX',
      Buffer.from(zipSync({ 'word/document.xml': strToU8(`<w:document><${SECRET}></w:p>`) })),
    ],
  ])('leave out the text of a damaged %s, but say that reading failed', async (_type, file) => {
    expect((await visitor(app).upload(file)).status).toBe(415);
    expect(logged()).toContain('Unreadable file');
    expect(logged()).not.toContain(SECRET);
  });

  it('leave out the text when the database refuses to save it', async () => {
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
    await pool.query('alter table cvs add constraint refuse check (false) not valid');
    try {
      const response = await visitor(app).upload(fixture('cv.pdf'));
      expect(response.status).toBe(500);
      expect(response.text).not.toContain(SECRET);
    } finally {
      await pool.query('alter table cvs drop constraint refuse');
      await pool.end();
    }
    expect(logged()).toMatch(/Failed query: insert into "cvs"[^]*violates check constraint/);
    expect(logged()).not.toContain(SECRET);
  });
});
