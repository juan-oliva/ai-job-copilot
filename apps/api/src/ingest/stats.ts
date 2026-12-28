import { parseArgs } from 'node:util';
import { and, gt, isNull, or } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { offers } from '../db/schema.js';
import { parseEnv } from '../env.js';
import { isInEu } from './country-map.js';
import { ROLES, roleOf } from './role-filter.js';

async function run() {
  const { values } = parseArgs({
    options: { min: { type: 'string' }, 'min-es': { type: 'string' } },
  });
  const minimum = parseMinimum('min', values.min);
  const minimumSpain = parseMinimum('min-es', values['min-es']);

  const pool = new pg.Pool({ connectionString: parseEnv(process.env).DATABASE_URL });
  const open = await drizzle(pool)
    .select({ title: offers.title, skills: offers.skills, countries: offers.countries })
    .from(offers)
    .where(
      and(isNull(offers.closedAt), or(isNull(offers.expiresAt), gt(offers.expiresAt, new Date()))),
    );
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

  if (open.length < minimum) throw new Error(`Expected at least ${minimum} open offers`);
  if (spain < minimumSpain) throw new Error(`Expected at least ${minimumSpain} open to Spain`);
}

function parseMinimum(name: string, value = '0'): number {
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
