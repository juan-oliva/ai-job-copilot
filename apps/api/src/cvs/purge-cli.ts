import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { parseDatabaseEnv } from '../env.js';
import { purgeExpiredCvs } from './purge.js';

async function run() {
  const pool = new pg.Pool({ connectionString: parseDatabaseEnv(process.env).DATABASE_URL });
  // Without a listener, losing an idle connection would crash the process.
  pool.on('error', (error) => console.warn(`Postgres connection lost: ${error.message}`));
  try {
    console.log(`Expired CVs deleted: ${await purgeExpiredCvs(drizzle(pool))}`);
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
