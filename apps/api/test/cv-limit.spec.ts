import { setTimeout as delay } from 'node:timers/promises';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Redis } from 'ioredis';
import { createApp } from './create-app.js';
import { fixture, visitor } from './cv-client.js';

const realUrl = process.env.REDIS_URL;
let app: NestExpressApplication;
afterEach(async () => {
  process.env.REDIS_URL = realUrl;
  await app.close();
});

const junk = Buffer.from('not a CV');

describe('the upload limit', () => {
  it('refuses the 11th attempt of a session, counting failed ones', async () => {
    app = await createApp();
    const redis = app.get(Redis, { strict: false });
    while (redis.status !== 'ready') await delay(10);

    const ana = visitor(app);
    expect((await ana.upload(fixture('cv.pdf'))).status).toBe(201);
    for (let attempt = 2; attempt <= 10; attempt += 1) {
      expect((await ana.upload(junk)).status).toBe(415);
    }
    const response = await ana.upload(fixture('cv.pdf'));
    expect(response.status).toBe(429);
    expect(response.body).toMatchObject({ code: 'RATE_LIMITED' });
    const retryAfter = Number(response.headers['retry-after']);
    expect(retryAfter).toBeGreaterThan(86_300);
    expect(retryAfter).toBeLessThanOrEqual(86_400);

    expect((await ana.current()).status).toBe(200);
    expect((await visitor(app).upload(fixture('cv.pdf'))).status).toBe(201);
  });

  it('is off while Redis is down', async () => {
    // Nothing listens on port 1.
    process.env.REDIS_URL = 'redis://127.0.0.1:1';
    app = await createApp();
    const ana = visitor(app);
    for (let attempt = 1; attempt <= 11; attempt += 1) {
      expect((await ana.upload(junk)).status).toBe(415);
    }
    expect((await ana.upload(fixture('cv.pdf'))).status).toBe(201);
  });
});
