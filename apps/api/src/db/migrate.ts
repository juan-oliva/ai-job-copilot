import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

const migrationsFolder = join(import.meta.dirname, '../../drizzle');

/** Applies the migrations that haven't run yet and returns how many there were. */
export async function migrateDatabase(url: string): Promise<number> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const before = await countApplied(client);
    await migrate(drizzle(client), { migrationsFolder });
    return (await countApplied(client)) - before;
  } finally {
    await client.end();
  }
}

/** Drizzle records each applied migration in its own table, which a new database lacks. */
async function countApplied(client: pg.Client): Promise<number> {
  const table = 'drizzle.__drizzle_migrations';
  const { rows } = await client.query<{ found: boolean }>(
    'select to_regclass($1) is not null as found',
    [table],
  );
  if (!rows[0]?.found) return 0;
  const result = await client.query<{ count: number }>(`select count(*)::int from ${table}`);
  return result.rows[0]?.count ?? 0;
}
