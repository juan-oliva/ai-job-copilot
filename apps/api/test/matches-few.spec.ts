import type { NestExpressApplication } from '@nestjs/platform-express';
import { createApp } from './create-app.js';
import { fixture, visitor } from './cv-client.js';
import { fakeEmbedding } from './fake-embedding.js';
import { clearOffers, seedOffers } from './seed-offers.js';

let app: NestExpressApplication;
beforeAll(async () => {
  await clearOffers();
  const embedding = fakeEmbedding('TypeScript');
  const names = (word: string, length: number) =>
    Object.fromEntries(Array.from({ length }, (_, index) => [`${word}-${index}`, { embedding }]));
  await seedOffers('Few', names('spain', 3));
  await seedOffers(
    'Many',
    Object.fromEntries(
      Object.entries(names('usa', 12)).map(([name, offer]) => [
        name,
        { ...offer, countries: ['US'] },
      ]),
    ),
  );
  app = await createApp();
});
afterAll(() => app.close());

it.each([
  ['PT', 0],
  ['ES', 3],
  ['US', 10],
])('returns up to 10 of the offers open to %s: %i', async (country, count) => {
  const ana = visitor(app);
  await ana.upload(fixture('cv.pdf'));
  const response = await ana.matches({ country });
  expect(response.status).toBe(200);
  expect((response.body as { matches: unknown[] }).matches).toHaveLength(count);
});
