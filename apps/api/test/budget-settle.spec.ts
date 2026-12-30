import { setTimeout as delay } from 'node:timers/promises';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Budget } from '../src/llm/budget.js';
import { ClaudeError } from '../src/llm/claude-client.js';
import { fakeClaudeOf } from './create-app.js';
import { ask, createLlmApp, RESERVED, usageOf } from './llm-app.js';

let app: NestExpressApplication;
beforeEach(async () => {
  app = await createLlmApp();
});
afterEach(() => app.close());

const spentToday = async () => (await app.get(Budget).spent()).day;

describe('settling a call', () => {
  it('replaces the reservation with the actual cost', async () => {
    expect((await ask(app)).status).toBe(201);
    expect(await usageOf(app)).toMatchObject([
      {
        purpose: 'explanation',
        model: 'claude-haiku-5-5',
        inputTokens: 1000,
        outputTokens: 500,
        reservedCost: RESERVED,
        actualCost: 350_000,
        status: 'answered',
      },
    ]);
    expect(await spentToday()).toBe(350_000);
  });

  it('counts the reserved cost while the call is running', async () => {
    fakeClaudeOf(app).delayMs = 500;
    const response = ask(app).then(({ status }) => status);
    for (let wait = 0; wait < 40 && !fakeClaudeOf(app).requests.length; wait += 1) await delay(10);
    expect(await spentToday()).toBe(RESERVED);
    expect(await response).toBe(201);
    expect(await spentToday()).toBe(350_000);
  });

  it('counts a timed-out call at its full reserved cost', async () => {
    fakeClaudeOf(app).error = new ClaudeError('No answer from Claude', false);
    const response = await ask(app);
    expect(response.status).toBe(502);
    expect(response.body).toMatchObject({ code: 'LLM_FAILED' });
    expect(await usageOf(app)).toMatchObject([{ status: 'unknown', actualCost: RESERVED }]);
    expect(await spentToday()).toBe(RESERVED);
  });

  it('counts nothing for a rejected call', async () => {
    fakeClaudeOf(app).error = new ClaudeError('Claude answered 429', true);
    const response = await ask(app);
    expect(response.status).toBe(502);
    expect(response.body).toMatchObject({ code: 'LLM_FAILED' });
    expect(await usageOf(app)).toMatchObject([{ status: 'rejected', actualCost: 0 }]);
    expect(await spentToday()).toBe(0);
  });

  it.each(['refusal', 'max_tokens'] as const)(
    'fails on %s, and counts its tokens',
    async (stop) => {
      fakeClaudeOf(app).stopReason = stop;
      expect((await ask(app)).status).toBe(502);
      expect(await usageOf(app)).toMatchObject([{ status: 'answered', actualCost: 350_000 }]);
    },
  );

  it('still answers when settling fails, and counts the full reservation', async () => {
    app.get(Budget).settle = () => Promise.reject(new Error('Postgres is down'));
    expect((await ask(app)).status).toBe(201);
    expect(await usageOf(app)).toMatchObject([{ status: 'reserved', actualCost: null }]);
    expect(await spentToday()).toBe(RESERVED);
  });
});
