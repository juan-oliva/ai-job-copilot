import { parseArgs } from 'node:util';
import { desc } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { Clock } from '../clock.js';
import { llmUsage } from '../db/schema.js';
import { parseLlmEnv } from '../env.js';
import { Budget } from './budget.js';
import { formatCost, NANODOLLARS } from './llm-cost.js';

async function run() {
  const { values } = parseArgs({
    options: { last: { type: 'string', default: '10' }, 'max-cost': { type: 'string' } },
  });
  if (!/^[1-9]\d*$/.test(values.last)) throw new Error('--last must be a whole number above 0');
  const last = Number(values.last);
  const maxCost = values['max-cost'];
  if (maxCost !== undefined && !/^\d+(\.\d+)?$/.test(maxCost)) {
    throw new Error('--max-cost must be a number of dollars');
  }

  const env = parseLlmEnv(process.env);
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
  try {
    const budget = new Budget(pool, new Clock(), env);
    const { day, month } = await budget.spent();
    console.log(`Today:      ${formatCost(day)} of ${formatCost(budget.limits.day)}`);
    console.log(`This month: ${formatCost(month)} of ${formatCost(budget.limits.month)}`);

    const rows = await drizzle(pool).select().from(llmUsage).orderBy(desc(llmUsage.id)).limit(last);
    const calls = rows.map((row) => ({ ...row, cost: row.actualCost ?? row.reservedCost }));
    console.table(
      calls.map((call) => ({
        time: call.createdAt.toISOString(),
        purpose: call.purpose,
        model: call.model,
        input: call.inputTokens,
        output: call.outputTokens,
        reserved: formatCost(call.reservedCost),
        cost: formatCost(call.cost),
        status: call.status,
      })),
    );

    if (maxCost === undefined) return;
    if (calls.length < last) throw new Error(`Expected ${last} calls, found ${calls.length}`);
    const total = calls.reduce((sum, { cost }) => sum + cost, 0);
    if (total > Number(maxCost) * NANODOLLARS) {
      throw new Error(`Expected at most $${maxCost}, but these calls cost ${formatCost(total)}`);
    }
  } finally {
    await pool.end();
  }
}

try {
  await run();
} catch (error) {
  // Drizzle's own message is the query; the reason is in its cause.
  const { message, code } = ((error as Error).cause ?? error) as Error & { code?: string };
  console.error(message || code);
  process.exitCode = 1;
}
