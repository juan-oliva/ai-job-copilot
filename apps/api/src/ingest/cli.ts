import { parseArgs } from 'node:util';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { VoyageClient } from '../embeddings/voyage-client.js';
import { parseIngestEnv } from '../env.js';
import { HimalayasAdapter } from './himalayas-adapter.js';
import { ingest } from './ingest.js';
import type { JobSource } from './job-source.js';

const sources: Record<string, () => JobSource> = { himalayas: () => new HimalayasAdapter() };

async function run() {
  const { values } = parseArgs({ options: { source: { type: 'string' } } });
  const createSource = sources[values.source ?? ''];
  if (!createSource) throw new Error(`Name a source: --source=${Object.keys(sources).join('|')}`);

  const env = parseIngestEnv(process.env);
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
  // Without a listener, losing an idle connection would crash the process.
  pool.on('error', (error) => console.warn(`Postgres connection lost: ${error.message}`));
  try {
    const { status, error, ...counts } = await ingest(
      drizzle(pool),
      createSource(),
      VoyageClient.forJobs(env),
    );
    const { fetched, added, updated, closed } = counts;
    console.log(
      `Import ${status}: ${fetched} fetched, ${added} added, ${updated} updated, ${closed} closed`,
    );
    if (error) throw new Error(error);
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
