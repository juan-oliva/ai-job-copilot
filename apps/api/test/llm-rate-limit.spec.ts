import { setTimeout as delay } from 'node:timers/promises';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Redis } from 'ioredis';
import { fakeClaudeOf } from './create-app.js';
import { ask, createLlmApp, randomIp, randomSession } from './llm-app.js';

const realUrl = process.env.REDIS_URL;
let app: NestExpressApplication;
afterEach(async () => {
  process.env.REDIS_URL = realUrl;
  await app.close();
});

async function createReadyApp() {
  app = await createLlmApp();
  const redis = app.get(Redis, { strict: false });
  while (redis.status !== 'ready') await delay(10);
}

describe('the limits on paid calls', () => {
  it.each([
    ['explanation', 10],
    ['letter', 2],
  ])('refuses one %s more than %i in a session', async (purpose, maximum) => {
    await createReadyApp();
    const session = randomSession();
    for (let call = 1; call <= maximum; call += 1) {
      expect((await ask(app, { purpose, session })).status).toBe(201);
    }
    const response = await ask(app, { purpose, session });
    expect(response.status).toBe(429);
    expect(response.body).toMatchObject({ code: 'RATE_LIMITED' });
    const retryAfter = Number(response.headers['retry-after']);
    expect(retryAfter).toBeGreaterThan(86_300);
    expect(retryAfter).toBeLessThanOrEqual(86_400);
    expect(fakeClaudeOf(app).requests).toHaveLength(maximum);

    expect((await ask(app, { purpose })).status).toBe(201);
  });

  it('refuses the 21st call from an IP address, whatever the session', async () => {
    await createReadyApp();
    const ip = randomIp();
    for (let call = 1; call <= 20; call += 1) {
      const purpose = call % 2 ? 'explanation' : 'letter';
      expect((await ask(app, { purpose, ip })).status).toBe(201);
    }
    const response = await ask(app, { ip });
    expect(response.status).toBe(429);
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(86_300);
    expect((await ask(app)).status).toBe(201);
  });

  it('are off while Redis is down', async () => {
    // Nothing listens on port 1.
    process.env.REDIS_URL = 'redis://127.0.0.1:1';
    app = await createLlmApp();
    const session = randomSession();
    for (let call = 1; call <= 11; call += 1) {
      expect((await ask(app, { session })).status).toBe(201);
    }
  });
});
