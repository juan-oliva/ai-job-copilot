import { matchListSchema } from '@copilot/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { createApp, fakeEmbedderOf } from './create-app.js';
import { fixture, visitor } from './cv-client.js';
import { fakeEmbedding } from './fake-embedding.js';
import { clearOffers, seedOffers } from './seed-offers.js';

const past = new Date('2026-01-01T00:00:00Z');
const good = 'TypeScript React Angular Node NestJS PostgreSQL Redis Docker Playwright';
const embedding = fakeEmbedding(good);

let app: NestExpressApplication;
let ids: Record<string, number>;
let ana: ReturnType<typeof visitor>;
beforeAll(async () => {
  await clearOffers();
  ids = await seedOffers('Matchable', {
    poor: { embedding: fakeEmbedding('Kotlin Android payroll') },
    best: { embedding, skills: ['React', 'Kafka', 'TypeScript'] },
    middling: { embedding: fakeEmbedding('TypeScript React Kotlin Android payroll') },
    anywhere: { embedding: fakeEmbedding(`${good} payroll`), countries: [] },
    germany: { embedding, countries: ['DE'] },
    closed: { embedding, closedAt: past },
    expired: { embedding, expiresAt: past },
    'not-embedded': {},
  });
  app = await createApp();
  ana = visitor(app);
  await ana.upload(fixture('cv.pdf'));
});
afterAll(() => app.close());

async function find(query: Record<string, string>) {
  const response = await ana.matches(query);
  expect(response.status).toBe(200);
  const { matches } = matchListSchema.strict().parse(response.body);
  const names = matches.map(({ id }) => Object.keys(ids).find((name) => ids[name] === id));
  return { matches, names };
}

describe('GET /matches', () => {
  it('puts the best first, leaving out closed and ineligible offers', async () => {
    const { matches, names } = await find({ country: 'ES' });
    expect(names).toEqual(['best', 'anywhere', 'middling', 'poor']);
    const scores = matches.map(({ score }) => score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(scores[0]).toBeGreaterThan(scores[3]!);
  });

  it('names the skills that the CV and the offer share', async () => {
    const { matches } = await find({ country: 'ES' });
    expect(matches[0]?.matchingSkills).toEqual(['React', 'TypeScript']);
  });

  it('accepts several countries, and none means every country', async () => {
    expect((await find({ country: 'DE' })).names).toEqual(['germany', 'anywhere']);
    expect((await find({ country: 'DE,ES' })).names).toHaveLength(5);
    expect((await find({})).names).toHaveLength(5);
  });

  it('applies the limit after ranking', async () => {
    expect((await find({ country: 'ES', limit: '2' })).names).toEqual(['best', 'anywhere']);
  });

  it('embeds the CV once, as a query', () => {
    expect(fakeEmbedderOf(app).requests).toMatchObject([{ inputType: 'query' }]);
  });

  it.each([
    ['country', 'XX'],
    ['limit', '0'],
    ['limit', '51'],
  ])('rejects %s=%s', async (name, value) => {
    const response = await ana.matches({ [name]: value });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('returns 404 without a CV, and after it is deleted', async () => {
    const ben = visitor(app);
    expect((await ben.matches()).body).toMatchObject({ code: 'CV_NOT_FOUND' });
    await ben.upload(fixture('cv.docx'));
    expect((await ben.matches()).status).toBe(200);
    await ben.remove();
    const response = await ben.matches();
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: 'CV_NOT_FOUND' });
  });
});
