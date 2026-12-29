import { parseArgs } from 'node:util';
import { and, isNull } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { offers } from '../db/schema.js';
import { parseDatabaseEnv } from '../env.js';
import { isOpen } from '../offers/open-offers.js';
import { isInEu } from './country-map.js';
import { ROLES, roleOf } from './role-filter.js';

async function run() {
  const { values } = parseArgs({
    options: {
      min: { type: 'string' },
      'min-es': { type: 'string' },
      'max-missing-embeddings': { type: 'string' },
    },
  });
  const minimum = parseCount('min', values.min) ?? 0;
  const minimumSpain = parseCount('min-es', values['min-es']) ?? 0;

  const maximumMissing = parseCount('max-missing-embeddings', values['max-missing-embeddings']);

  const pool = new pg.Pool({ connectionString: parseDatabaseEnv(process.env).DATABASE_URL });
  const db = drizzle(pool);
  const open = await db
    .select({ title: offers.title, skills: offers.skills, countries: offers.countries })
    .from(offers)
    .where(isOpen());
  const missing = await db.$count(offers, and(isOpen(), isNull(offers.embedding)));
  await pool.end();

  const openTo = (test: (code: string) => boolean) =>
    open.filter(({ countries }) => countries.length === 0 || countries.some(test)).length;
  const spain = openTo((code) => code === 'ES');

  console.log('Open offers by where you can work (an offer can count more than once)');
  console.table({
    Total: open.length,
    Spain: spain,
    'Any EU country': openTo(isInEu),
    'United States': openTo((code) => code === 'US'),
    'Open everywhere': open.filter(({ countries }) => countries.length === 0).length,
  });
  console.log('Open offers by role');
  console.table(
    Object.fromEntries(
      ROLES.map((role) => [role, open.filter((offer) => roleOf(offer) === role).length]),
    ),
  );

  console.log(`Open offers without an embedding: ${missing}`);

  if (open.length < minimum) throw new Error(`Expected at least ${minimum} open offers`);
  if (spain < minimumSpain) throw new Error(`Expected at least ${minimumSpain} open to Spain`);
  if (maximumMissing !== undefined && missing > maximumMissing) {
    throw new Error(`Expected at most ${maximumMissing} open offers without an embedding`);
  }
}

function parseCount(name: string, value?: string): number | undefined {
  if (value === undefined) return undefined;
  if (!/^\d+$/.test(value)) throw new Error(`--${name} must be a whole number`);
  return Number(value);
}

try {
  await run();
} catch (error) {
  const { message, code } = error as Error & { code?: string };
  console.error(message || code);
  process.exitCode = 1;
}
