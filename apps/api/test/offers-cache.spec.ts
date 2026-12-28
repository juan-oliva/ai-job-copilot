import { setTimeout as delay } from 'node:timers/promises';
import { offerListSchema } from '@copilot/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Redis } from 'ioredis';
import pg from 'pg';
import request from 'supertest';
import { offers } from '../src/db/schema.js';
import { createApp } from './create-app.js';
import { seedOffers } from './seed-offers.js';

const NAME = 'Cacheable';
const realUrl = process.env.REDIS_URL;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool);
afterAll(() => pool.end());

let app: NestExpressApplication;
beforeEach(async () => {
  await db.delete(offers).where(eq(offers.source, NAME));
  await seedOffers(NAME, { one: {}, two: {} });
});
afterEach(async () => {
  process.env.REDIS_URL = realUrl;
  await app.close();
});

async function total() {
  const response = await request(app.getHttpServer()).get(`/api/offers?q=${NAME}&country=ES`);
  expect(response.status).toBe(200);
  return offerListSchema.parse(response.body).total;
}

async function startWithRedis() {
  app = await createApp();
  const redis = app.get(Redis, { strict: false });
  while (redis.status !== 'ready') await delay(10);
  return redis;
}

const deleteOne = () => db.delete(offers).where(eq(offers.externalId, 'one'));

describe('the offers cache', () => {
  it('answers a repeated request from Redis for up to 10 minutes', async () => {
    const redis = await startWithRedis();
    expect(await total()).toBe(2);
    await deleteOne();
    expect(await total()).toBe(2);

    const [key] = await redis.keys('offers:*');
    const seconds = await redis.ttl(key!);
    expect(seconds).toBeGreaterThan(590);
    expect(seconds).toBeLessThanOrEqual(600);
  });

  it('ignores a saved list it cannot read', async () => {
    const redis = await startWithRedis();
    await total();
    await deleteOne();
    const [key] = await redis.keys('offers:*');
    await redis.set(key!, '{"offers":"old format"}');
    expect(await total()).toBe(1);
  });

  it('loads offers from Postgres when Redis is down', async () => {
    // Nothing listens on port 1.
    process.env.REDIS_URL = 'redis://127.0.0.1:1';
    app = await createApp();
    expect(await total()).toBe(2);
    await deleteOne();
    expect(await total()).toBe(1);
  });
});
