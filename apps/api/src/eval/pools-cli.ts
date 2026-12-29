import { inArray, notInArray, and, desc, eq, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { offers } from '../db/schema.js';
import { offerText } from '../embeddings/embed-offers.js';
import { VoyageClient, type Embedder } from '../embeddings/voyage-client.js';
import { parseIngestEnv } from '../env.js';
import { rankOffers } from '../matches/rank-offers.js';
import { isOpen, isOpenTo } from '../offers/open-offers.js';
import { fingerprint, POOL_SIZE, readCvs, readPools, SETS, writePools } from './eval-data.js';
import type { EvalCv, Pool } from './eval-data.js';
import { keywordScore, offerKeywords } from './keyword-search.js';

const SOURCE = 'himalayas';
const TOP = 10;

/** A CV that already has a pool keeps its offers, so its labels stay valid. */
async function buildPool(
  db: NodePgDatabase,
  embedder: Embedder,
  cv: EvalCv,
  existing: Pool | undefined,
): Promise<Pool> {
  const [embedding] = await embedder.embed([cv.text], 'query');
  const ids =
    existing?.offers.map(({ id }) => id) ?? (await chooseOffers(db, embedding!, cv.terms));

  const rows = await db
    .select({
      id: offers.externalId,
      title: offers.title,
      skills: offers.skills,
      description: offers.description,
      keywords: offerKeywords(cv.terms),
    })
    .from(offers)
    .where(and(eq(offers.source, SOURCE), inArray(offers.externalId, ids)))
    // Alphabetical, so the file doesn't show which method picked an offer.
    .orderBy(offers.externalId);
  if (rows.length !== POOL_SIZE) {
    throw new Error(`${cv.name}: ${rows.length} of its ${POOL_SIZE} offers are in the database`);
  }
  const embeddings = await embedder.embed(rows.map(offerText), 'document');
  return {
    fingerprint: fingerprint(cv),
    embedding: embedding!,
    offers: rows.map(({ id, keywords }, index) => ({
      id,
      keywords,
      embedding: embeddings[index]!,
    })),
  };
}

/** The top 10 of each method, topped up at random. */
async function chooseOffers(db: NodePgDatabase, embedding: number[], terms: string[]) {
  const now = new Date();
  const eligible = and(eq(offers.source, SOURCE), isOpen(now), isOpenTo(['ES']));
  const byMeaning = await rankOffers(db, embedding, { countries: ['ES'], limit: TOP, now });
  const byKeywords = await db
    .select({ id: offers.id })
    .from(offers)
    .where(eligible)
    .orderBy(desc(keywordScore(offerKeywords(terms), terms)), offers.id)
    .limit(TOP);
  const picked = [...new Set([...byMeaning, ...byKeywords].map(({ id }) => id))];
  const random = await db
    .select({ id: offers.id })
    .from(offers)
    .where(and(eligible, notInArray(offers.id, picked)))
    .orderBy(sql`random()`)
    .limit(POOL_SIZE - picked.length);

  const rows = await db
    .select({ id: offers.externalId })
    .from(offers)
    .where(inArray(offers.id, [...picked, ...random.map(({ id }) => id)]));
  return rows.map(({ id }) => id);
}

async function run() {
  const env = parseIngestEnv(process.env);
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
  const db = drizzle(pool);
  const embedder = VoyageClient.forJobs(env);
  try {
    for (const set of SETS) {
      const existing = readPools(set);
      const cvs = await readCvs(set);
      const pools = await Promise.all(
        cvs.map(async (cv) => [cv.name, await buildPool(db, embedder, cv, existing[cv.name])]),
      );
      if (cvs.length === 0) continue;
      writePools(set, Object.fromEntries(pools) as Record<string, Pool>);
      cvs.forEach(({ name }) => console.log(`${name}: ${existing[name] ? 'updated' : 'created'}`));
    }
  } finally {
    await pool.end();
  }
}

try {
  await run();
} catch (error) {
  // Drizzle's own message is the query, which includes the CV's words; the reason is in its cause.
  const { message, code } = ((error as Error).cause ?? error) as Error & { code?: string };
  console.error(message || code);
  process.exitCode = 1;
}
