import type { NestExpressApplication } from '@nestjs/platform-express';
import { createApp } from './create-app.js';
import { fixture, visitor } from './cv-client.js';

let app: NestExpressApplication;
beforeAll(async () => {
  app = await createApp();
});
afterAll(() => app.close());

it('returns CV_NO_TEXT for a scanned PDF and saves nothing', async () => {
  const ana = visitor(app);
  const response = await ana.upload(fixture('scanned.pdf'));
  expect(response.status).toBe(422);
  expect(response.body).toMatchObject({ code: 'CV_NO_TEXT' });
  expect((await ana.current()).status).toBe(404);
});
