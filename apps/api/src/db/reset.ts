import pg from 'pg';

const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

/** Drops the database and creates it again, empty. Refuses anything that isn't local. */
export async function resetDatabase(url: string): Promise<void> {
  const target = new URL(url);
  if (!LOCAL_HOSTS.includes(target.hostname) || target.search) {
    throw new Error('Refusing to reset: only a plain localhost DATABASE_URL can be reset.');
  }
  const name = pg.escapeIdentifier(decodeURIComponent(target.pathname.slice(1)));

  // A database can't be dropped from a connection to itself.
  target.pathname = '/postgres';
  const client = new pg.Client({ connectionString: target.href });
  await client.connect();
  try {
    await client.query(`drop database if exists ${name} with (force)`);
    await client.query(`create database ${name}`);
  } finally {
    await client.end();
  }
}
