import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { parseIngestEnv } from '../env.js';
import { embedOffers } from './embed-offers.js';
import { VoyageClient } from './voyage-client.js';

async function run() {
  const env = parseIngestEnv(process.env);
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
  // Without a listener, losing an idle connection would crash the process.
  pool.on('error', (error) => console.warn(`Postgres connection lost: ${error.message}`));
  try {
    const embedded = await embedOffers(drizzle(pool), VoyageClient.forJobs(env));
    console.log(`Backfill finished: ${embedded} offers embedded`);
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
