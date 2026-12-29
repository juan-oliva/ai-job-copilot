import { parseArgs } from 'node:util';
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { offers } from '../db/schema.js';
import { parseDatabaseEnv } from '../env.js';
import { rankOffers } from '../matches/rank-offers.js';
import { fingerprint, hasPools, POOL_SIZE, readCvs, readLabels, readPools } from './eval-data.js';
import type { EvalCv, Pool, SetName } from './eval-data.js';
import { keywordScore } from './keyword-search.js';
import { precisionAtK } from './precision-at-k.js';

const K = 5;

async function run() {
  const { values } = parseArgs({ options: { ranker: { type: 'string', default: 'app' } } });
  const { ranker } = values;
  if (ranker !== 'app' && ranker !== 'reversed')
    throw new Error('--ranker must be app or reversed');

  const pool = new pg.Pool({ connectionString: parseDatabaseEnv(process.env).DATABASE_URL });
  const db = drizzle(pool);
  const rows: { cv: string; app: number; keywords: number; good: number }[] = [];
  try {
    for (const set of chooseSets()) {
      const pools = readPools(set);
      const labels = readLabels(set);
      for (const cv of await readCvs(set)) {
        const saved = pools[cv.name];
        if (saved?.fingerprint !== fingerprint(cv)) {
          throw new Error(
            `${cv.name}: the saved embeddings are missing or out of date. Run npm run eval:pools.`,
          );
        }
        const isGood = (id: string) => {
          const label = labels[cv.name]?.[id];
          if (label === undefined) throw new Error(`${cv.name}: labels are missing`);
          return label;
        };
        const byApp = await appScores(db, saved);
        const byKeywords = await keywordScores(db, cv, saved);
        const precision = (scores: Map<string, number>) =>
          precisionAtK(
            saved.offers.map(({ id }) => ({ score: scores.get(id)!, good: isGood(id) })),
            K,
          );
        const sign = ranker === 'reversed' ? -1 : 1;
        rows.push({
          cv: cv.name,
          app: precision(new Map([...byApp].map(([id, score]) => [id, score * sign]))),
          keywords: precision(byKeywords),
          good: saved.offers.filter(({ id }) => isGood(id)).length,
        });
      }
    }
  } finally {
    await pool.end();
  }

  const average = (key: 'app' | 'keywords') =>
    rows.reduce((sum, row) => sum + row[key], 0) / rows.length;
  const app = average('app');
  const keywords = average('keywords');
  const name = ranker === 'app' ? 'App' : 'App, reversed';
  console.log(`Precision@${K}: the share of good offers in the top ${K} of ${POOL_SIZE}`);
  console.table(
    Object.fromEntries(
      rows.map((row) => [
        row.cv,
        {
          [name]: row.app.toFixed(2),
          'Keyword search': row.keywords.toFixed(2),
          'Good offers': row.good,
        },
      ]),
    ),
  );
  console.log(`Average: ${name} ${app.toFixed(3)}, keyword search ${keywords.toFixed(3)}`);
  // The margin ignores rounding, which could otherwise turn a tie into a win.
  if (app - keywords < 1e-9) throw new Error('The ranking does not beat keyword search.');
}

function chooseSets(): SetName[] {
  const choice = process.env.EVAL_SET;
  if (choice !== undefined && choice !== 'public') throw new Error('EVAL_SET can only be public');
  if (choice === 'public') return ['eval'];
  if (hasPools('private')) return ['eval', 'private'];
  console.log('There is no private set here, so only the public CVs are checked.');
  return ['eval'];
}

/** Runs the app's own query over a database that holds only this pool. */
async function appScores(db: NodePgDatabase, saved: Pool): Promise<Map<string, number>> {
  await db.delete(offers);
  const inserted = await db
    .insert(offers)
    .values(
      saved.offers.map(({ id, embedding }) => ({
        ...{ source: 'eval', externalId: id, title: '', company: '', description: '' },
        ...{ countries: [], skills: [], sourceUrl: '', applyUrl: '', contentHash: '' },
        ...{ publishedAt: new Date(), embedding },
      })),
    )
    .returning({ id: offers.id, externalId: offers.externalId });
  const names = new Map(inserted.map(({ id, externalId }) => [id, externalId]));
  const ranked = await rankOffers(db, saved.embedding, {
    countries: ['ES'],
    limit: POOL_SIZE,
    now: new Date(),
  });
  if (ranked.length !== POOL_SIZE) throw new Error('The ranking left out some offers.');
  // The position, not the score, because the order is what visitors see.
  return new Map(ranked.map(({ id }, position) => [names.get(id)!, -position]));
}

async function keywordScores(db: NodePgDatabase, cv: EvalCv, saved: Pool) {
  const ids = saved.offers.map(({ id }) => id);
  const keywords = saved.offers.map((offer) => offer.keywords);
  const { rows } = await db.execute<{ id: string; score: number }>(sql`
    select id, ${keywordScore(sql`keywords`, cv.terms)} as score
    from unnest(${sql.param(ids)}::text[], ${sql.param(keywords)}::text[]) as offer(id, keywords)`);
  return new Map(rows.map(({ id, score }) => [id, score]));
}

try {
  await run();
} catch (error) {
  // Drizzle's own message is the query, which includes the CV's words; the reason is in its cause.
  const { message, code } = ((error as Error).cause ?? error) as Error & { code?: string };
  console.error(message || code);
  process.exitCode = 1;
}
