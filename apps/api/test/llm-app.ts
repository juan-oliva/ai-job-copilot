import { randomBytes } from 'node:crypto';
import { Controller, Inject, Param, Post } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import request from 'supertest';
import { llmUsage } from '../src/db/schema.js';
import { highestCost, NANODOLLARS } from '../src/llm/llm-cost.js';
import { IpHash, VisitorCalls } from '../src/llm/visitor-calls.js';
import { SessionHash } from '../src/session/session.js';
import { createApp } from './create-app.js';

const messages = [{ role: 'user' as const, content: 'Hello' }];
const maxTokens = 1000;

/** What the budget sets aside for each call of the test route. */
export const RESERVED = highestCost('claude-haiku-5-5', { messages }, maxTokens);

@Controller('test')
class TestController {
  constructor(@Inject(ModuleRef) private readonly module: ModuleRef) {}

  @Post(':purpose')
  async ask(
    @SessionHash() session: string,
    @IpHash() ipHash: string,
    @Param('purpose') purpose: 'explanation' | 'letter',
  ) {
    const calls = this.module.get(VisitorCalls, { strict: false });
    await calls.ask({ session, ipHash }, { purpose, maxTokens, effort: 'low', messages });
    return {};
  }
}

/** An app without past calls, whose limits are in billionths of a dollar. */
export async function createLlmApp(limits: { day?: number; month?: number } = {}) {
  const { day = NANODOLLARS, month = NANODOLLARS } = limits;
  process.env.LLM_DAILY_LIMIT_USD = String(day / NANODOLLARS);
  process.env.LLM_MONTHLY_LIMIT_USD = String(month / NANODOLLARS);
  const app = await createApp([TestController]);
  await drizzle(app.get(pg.Pool, { strict: false })).delete(llmUsage);
  return app;
}

export const usageOf = (app: NestExpressApplication) =>
  drizzle(app.get(pg.Pool, { strict: false }))
    .select()
    .from(llmUsage)
    .orderBy(llmUsage.id);

export const randomIp = () => [...randomBytes(4)].join('.');
export const randomSession = () => randomBytes(32).toString('base64url');

export function ask(
  app: NestExpressApplication,
  { purpose = 'explanation', session = randomSession(), ip = randomIp() } = {},
) {
  return request(app.getHttpServer())
    .post(`/api/test/${purpose}`)
    .set('Cookie', `session=${session}`)
    .set('X-Vercel-Forwarded-For', ip);
}
