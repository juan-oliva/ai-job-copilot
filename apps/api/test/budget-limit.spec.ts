import { statusSchema } from '@copilot/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { Clock } from '../src/clock.js';
import { fakeClaudeOf } from './create-app.js';
import { fixture, visitor } from './cv-client.js';
import { ask, createLlmApp, RESERVED, usageOf } from './llm-app.js';

let app: NestExpressApplication;
afterEach(() => app.close());

async function status() {
  const response = await request(app.getHttpServer()).get('/api/status');
  expect(response.status).toBe(200);
  return statusSchema.strict().parse(response.body);
}

describe('the spending limit', () => {
  it.each(['day', 'month'] as const)('refuses a call that could pass the %s', async (period) => {
    app = await createLlmApp({ [period]: RESERVED - 1 });
    const response = await ask(app);
    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({ code: 'LLM_BUDGET_REACHED' });
    expect(fakeClaudeOf(app).requests).toEqual([]);
    expect(await usageOf(app)).toEqual([]);
  });

  it('allows a call that exactly fits, and frees what it did not use', async () => {
    app = await createLlmApp({ day: RESERVED });
    fakeClaudeOf(app).usage = { input_tokens: 0, output_tokens: 0 };
    expect((await ask(app)).status).toBe(201);
    expect((await ask(app)).status).toBe(201);
  });

  it('starts again the next day in Madrid, but not within the same month', async () => {
    app = await createLlmApp({ day: RESERVED, month: 2 * RESERVED });
    fakeClaudeOf(app).error = new Error('timeout');
    const clock = app.get(Clock);
    const askAt = async (now: string) => {
      clock.now = () => new Date(now);
      return ((await ask(app)).body as { code: string }).code;
    };
    expect(await askAt('2027-01-14T22:00:00Z')).toBe('LLM_FAILED');
    expect(await askAt('2027-01-14T22:59:59Z')).toBe('LLM_BUDGET_REACHED');
    expect(await askAt('2027-01-14T23:00:00Z')).toBe('LLM_FAILED');
    expect(await askAt('2027-01-20T12:00:00Z')).toBe('LLM_BUDGET_REACHED');
    expect(await askAt('2027-01-31T23:00:00Z')).toBe('LLM_FAILED');
  });

  it('stops paid calls at $0, while matching still works', async () => {
    app = await createLlmApp({ day: 0 });
    expect(await status()).toEqual({ model: 'claude-haiku-5-5', claudeAvailable: false });
    expect((await ask(app)).status).toBe(503);
    const ana = visitor(app);
    await ana.upload(fixture('cv.pdf'));
    expect((await ana.matches()).status).toBe(200);
  });

  it('reports that Claude is available below the limits', async () => {
    app = await createLlmApp();
    expect((await status()).claudeAvailable).toBe(true);
  });
});
