import pg from 'pg';
import { Clock } from '../clock.js';
import { parseLlmEnv } from '../env.js';
import { Budget } from './budget.js';
import { ClaudeClient } from './claude-client.js';
import { LlmService } from './llm.service.js';

/** Makes one real, paid call, within the budget. */
async function run() {
  const env = parseLlmEnv(process.env);
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
  try {
    const budget = new Budget(pool, new Clock(), env);
    const llm = new LlmService(budget, new ClaudeClient(env), env.LLM_MODEL);
    const { content } = await llm.ask({
      purpose: 'ping',
      maxTokens: 1024,
      effort: 'low',
      messages: [{ role: 'user', content: 'Reply with one word: pong' }],
    });
    const text = content.map((block) => (block.type === 'text' ? block.text : '')).join('');
    console.log(`${llm.model} answered: ${text}`);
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
