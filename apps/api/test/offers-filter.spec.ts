import { offerListSchema, offerSchema } from '@copilot/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createApp } from './create-app.js';
import { seedOffers } from './seed-offers.js';

const past = new Date('2026-01-01T00:00:00Z');
let app: NestExpressApplication;
let ids: Record<string, number>;

beforeAll(async () => {
  ids = await seedOffers('Filterable', {
    spain: { skills: ['Java', 'C++', 'Node.js'], publishedAt: new Date('2026-12-21T09:00:00Z') },
    germany: { countries: ['DE', 'GB'], skills: ['JavaScript', 'C#'] },
    anywhere: { countries: [], title: 'Filterable Front-End role' },
    usa: { countries: ['US'], company: 'Acme (Labs)' },
    closed: { closedAt: past },
    expired: { expiresAt: past },
  });
  await seedOffers(
    'Paged',
    Object.fromEntries(Array.from({ length: 21 }, (_, index) => [`offer-${index}`, {}])),
  );
  app = await createApp();
});
afterAll(() => app.close());

async function list(params: Record<string, string>) {
  const response = await request(app.getHttpServer()).get('/api/offers').query(params);
  expect(response.status).toBe(200);
  return offerListSchema.strict().parse(response.body);
}

async function find(q: string, country?: string) {
  const { offers, total } = await list({ q: `filterable ${q}`, ...(country && { country }) });
  expect(total).toBe(offers.length);
  const names = Object.keys(ids);
  return offers.map(({ id }) => names.find((name) => ids[name] === id)).sort();
}

describe('GET /offers', () => {
  it('returns only offers open to the country, or open everywhere', async () => {
    expect(await find('', 'ES')).toEqual(['anywhere', 'spain']);
    expect(await find('', 'FR')).toEqual(['anywhere']);
  });

  it('accepts several countries', async () => {
    expect(await find('', 'ES,DE')).toEqual(['anywhere', 'germany', 'spain']);
  });

  it('returns every open offer without a country, and no closed or expired ones', async () => {
    expect(await find('')).toEqual(['anywhere', 'germany', 'spain', 'usa']);
  });

  it.each([
    ['java', ['spain']],
    ['JAVASCRIPT', ['germany']],
    ['c++', ['spain']],
    ['c#', ['germany']],
    ['node', ['spain']],
    ['node.js java', ['spain']],
    ['java javascript', []],
    ['frontend', ['anywhere']],
    ['(labs)', ['usa']],
    ['.*', []],
    ["' or 1=1 --", []],
  ])('finds whole words in the title, company and skills: %s', async (q, expected) => {
    expect(await find(q)).toEqual(expected);
  });

  it('puts the newest first and splits the rest into pages of 20', async () => {
    expect((await list({ q: 'filterable' })).offers[0]?.id).toBe(ids.spain);

    const pages = await Promise.all(['1', '2', '3'].map((page) => list({ q: 'paged', page })));
    expect(pages.map(({ total }) => total)).toEqual([21, 21, 21]);
    expect(pages.map(({ offers }) => offers.length)).toEqual([20, 1, 0]);
    expect(new Set(pages.flatMap(({ offers }) => offers.map(({ id }) => id))).size).toBe(21);
  });
});

describe('GET /offers/:id', () => {
  const get = (id: number) => request(app.getHttpServer()).get(`/api/offers/${id}`);

  it('returns the full offer with its links unchanged', async () => {
    const response = await get(ids.spain!);
    expect(offerSchema.strict().parse(response.body)).toMatchObject({
      description: 'Build APIs.',
      sourceUrl: 'https://example.com/spain',
      applyUrl: 'https://example.com/spain/apply?from=api&x=1',
      publishedAt: '2026-12-21T09:00:00.000Z',
    });
  });

  it.each(['closed', 'expired'])('returns 410 for an offer that is %s', async (name) => {
    const response = await get(ids[name]!);
    expect(response.status).toBe(410);
    expect(response.body).toMatchObject({ code: 'OFFER_CLOSED' });
  });

  it('returns 404 for an offer that does not exist', async () => {
    const response = await get(2_147_483_647);
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: 'NOT_FOUND' });
  });
});
