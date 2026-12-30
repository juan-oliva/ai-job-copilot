import { HttpStatus } from '@nestjs/common';
import { eq, gte, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import type { Clock } from '../clock.js';
import { llmUsage } from '../db/schema.js';
import type { LlmEnv } from '../env.js';
import { CodedException } from '../errors/coded.exception.js';
import { budgetPeriod } from './budget-clock.js';
import { NANODOLLARS } from './llm-cost.js';

/** Any number works, as long as nothing else in this database locks the same one. */
const LOCK = 5_050_505;

type Row = typeof llmUsage.$inferInsert;
type NewCall = Pick<Row, 'purpose' | 'model' | 'reservedCost'>;
type Outcome = Pick<Row, 'status' | 'actualCost' | 'inputTokens' | 'outputTokens'>;

export class Budget {
  readonly limits: { day: number; month: number };
  private readonly db: NodePgDatabase;

  constructor(
    pool: pg.Pool,
    private readonly clock: Clock,
    env: Pick<LlmEnv, 'LLM_DAILY_LIMIT_USD' | 'LLM_MONTHLY_LIMIT_USD'>,
  ) {
    this.db = drizzle(pool);
    this.limits = {
      day: Math.round(env.LLM_DAILY_LIMIT_USD * NANODOLLARS),
      month: Math.round(env.LLM_MONTHLY_LIMIT_USD * NANODOLLARS),
    };
  }

  /** Sets the money aside and returns the call's ID, or throws when it doesn't fit. */
  reserve(call: NewCall): Promise<number> {
    return this.db.transaction(async (tx) => {
      // Without the lock, simultaneous calls would all see the same money as free.
      await tx.execute(sql`select pg_advisory_xact_lock(${LOCK})`);
      const now = this.clock.now();
      const spent = await spentAt(tx, now);
      if (spent.month + call.reservedCost > this.limits.month) throw limitReached('month');
      if (spent.day + call.reservedCost > this.limits.day) throw limitReached('day');

      const [row] = await tx
        .insert(llmUsage)
        .values({ ...call, createdAt: now })
        .returning({ id: llmUsage.id });
      return row!.id;
    });
  }

  async settle(id: number, outcome: Outcome): Promise<void> {
    await this.db.update(llmUsage).set(outcome).where(eq(llmUsage.id, id));
  }

  spent(): Promise<{ day: number; month: number }> {
    return spentAt(this.db, this.clock.now());
  }

  async isAvailable(): Promise<boolean> {
    const { day, month } = await this.spent();
    return day < this.limits.day && month < this.limits.month;
  }
}

async function spentAt(db: Pick<NodePgDatabase, 'select'>, now: Date) {
  const { dayStart, monthStart } = budgetPeriod(now);
  const cost = sql`coalesce(${llmUsage.actualCost}, ${llmUsage.reservedCost})`;
  const isToday = gte(llmUsage.createdAt, dayStart);
  const [row] = await db
    .select({
      day: sql`coalesce(sum(${cost}) filter (where ${isToday}), 0)`.mapWith(Number),
      month: sql`coalesce(sum(${cost}), 0)`.mapWith(Number),
    })
    .from(llmUsage)
    .where(gte(llmUsage.createdAt, monthStart));
  return row!;
}

function limitReached(period: 'day' | 'month') {
  return new CodedException(
    HttpStatus.SERVICE_UNAVAILABLE,
    'LLM_BUDGET_REACHED',
    period === 'day'
      ? "Today's spending limit for AI has been reached. Try again tomorrow."
      : "This month's spending limit for AI has been reached.",
  );
}
