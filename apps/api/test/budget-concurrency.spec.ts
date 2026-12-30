import type { NestExpressApplication } from '@nestjs/platform-express';
import { fakeClaudeOf } from './create-app.js';
import { ask, createLlmApp, RESERVED, usageOf } from './llm-app.js';

let app: NestExpressApplication;
afterAll(() => app.close());

it('lets exactly 5 of 20 simultaneous requests through with budget for 5', async () => {
  app = await createLlmApp({ day: 5 * RESERVED });
  // Slower than all the reservations, so no call gives money back before the last one.
  fakeClaudeOf(app).delayMs = 1000;

  const responses = await Promise.all(Array.from({ length: 20 }, () => ask(app)));
  const statuses = responses.map(({ status }) => status);
  expect(statuses.filter((status) => status === 201)).toHaveLength(5);
  expect(statuses.filter((status) => status === 503)).toHaveLength(15);
  expect(fakeClaudeOf(app).requests).toHaveLength(5);
  expect(await usageOf(app)).toHaveLength(5);
});
