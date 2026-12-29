import { createHash } from 'node:crypto';
import {
  and,
  eq,
  getTableColumns,
  gt,
  inArray,
  isNull,
  lte,
  notInArray,
  or,
  sql,
} from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ingestRuns, offers } from '../db/schema.js';
import { embedOffers } from '../embeddings/embed-offers.js';
import type { Embedder } from '../embeddings/voyage-client.js';
import { isOpenToTargetCountries, mapCountries } from './country-map.js';
import { htmlToText } from './html-to-text.js';
import type { JobSource, Log, SourceJob } from './job-source.js';
import { roleOf } from './role-filter.js';
import { extractSkills } from './skills.js';

const MAX_CLOSED_CHECKS = 300;

type Run = typeof ingestRuns.$inferSelect;
type NewOffer = typeof offers.$inferInsert;

/** Never throws because of the source or Voyage: a failure is recorded in the returned run. */
export async function ingest(
  db: NodePgDatabase,
  source: JobSource,
  embedder: Embedder,
  { now = new Date(), log = console.log as Log } = {},
): Promise<Run> {
  const [run] = await db.insert(ingestRuns).values({ source: source.name }).returning();
  const seen = new Set<string>();
  const unknownCountries = new Set<string>();
  const counts = { added: 0, updated: 0, closed: 0 };
  let error: string | null = null;

  try {
    for await (const page of source.fetchJobs()) {
      const jobs = page.filter(({ externalId }) => !seen.has(externalId) && seen.add(externalId));
      const batch = jobs.flatMap((job) => toOffer(source.name, job, now, unknownCountries) ?? []);
      const saved = await saveOffers(db, source.name, batch);
      counts.added += saved.added;
      counts.updated += saved.updated;
    }
    if (seen.size === 0) throw new Error('The source returned no jobs');
    counts.closed += await closeMissing(db, source, seen, now);
  } catch (caught) {
    error = reasonOf(caught);
  }
  if (unknownCountries.size > 0) log(`Unknown countries: ${[...unknownCountries].join('; ')}`);
  counts.closed += await closeExpired(db, source.name, now);
  try {
    await embedOffers(db, embedder, { now, log });
  } catch (caught) {
    error ??= reasonOf(caught);
  }

  const [finished] = await db
    .update(ingestRuns)
    .set({
      ...counts,
      fetched: seen.size,
      error,
      status: error === null ? 'succeeded' : 'failed',
      endedAt: new Date(),
    })
    .where(eq(ingestRuns.id, run!.id))
    .returning();
  return finished!;
}

function reasonOf(error: unknown): string {
  // Drizzle's own message repeats the whole query, descriptions included.
  const { message, cause } = error as Error;
  return cause instanceof Error ? cause.message : message;
}

function toOffer(source: string, job: SourceJob, now: Date, unknown: Set<string>): NewOffer | null {
  if (job.expiresAt && job.expiresAt <= now) return null;

  const countries = mapCountries(job.countries);
  countries.unknown.forEach((name) => unknown.add(name));
  // With no recognised country, the empty list would wrongly mean "open everywhere".
  if (job.countries.length > 0 && countries.codes.length === 0) return null;
  if (!isOpenToTargetCountries(countries.codes)) return null;

  const { title, company, sourceUrl, applyUrl, salaryMin, salaryMax } = job;
  const { salaryCurrency, salaryPeriod } = job;
  const description = htmlToText(job.descriptionHtml);
  const skills = extractSkills(`${title}\n${description}`);
  if (!description || !roleOf({ title, skills })) return null;

  const content = {
    ...{ title, company, description, countries: countries.codes, skills, sourceUrl, applyUrl },
    ...{ salaryMin, salaryMax, salaryCurrency, salaryPeriod },
  };
  return {
    ...content,
    source,
    externalId: job.externalId,
    publishedAt: job.publishedAt,
    expiresAt: job.expiresAt,
    contentHash: createHash('sha256').update(JSON.stringify(content)).digest('hex'),
  };
}

async function saveOffers(db: NodePgDatabase, source: string, batch: NewOffer[]) {
  if (batch.length === 0) return { added: 0, updated: 0 };
  const ids = batch.map((offer) => offer.externalId);
  const existing = await db
    .select({ externalId: offers.externalId, contentHash: offers.contentHash })
    .from(offers)
    .where(and(eq(offers.source, source), inArray(offers.externalId, ids)));
  const hashes = new Map(existing.map((offer) => [offer.externalId, offer.contentHash]));

  const columns = getTableColumns(offers);
  const incoming = Object.fromEntries(
    Object.keys(batch[0]!).map((key) => {
      const { name } = columns[key as keyof typeof columns];
      return [key, sql`excluded.${sql.identifier(name)}`];
    }),
  );
  await db
    .insert(offers)
    .values(batch)
    .onConflictDoUpdate({
      target: [offers.source, offers.externalId],
      set: {
        ...incoming,
        closedAt: null,
        embedding: sql`case when ${offers.contentHash} = excluded.content_hash then ${offers.embedding} end`,
      },
    });

  return {
    added: batch.length - hashes.size,
    updated: batch.filter((offer) => {
      const hash = hashes.get(offer.externalId);
      return hash !== undefined && hash !== offer.contentHash;
    }).length,
  };
}

/** Asks the source about open offers that the searches no longer return. */
async function closeMissing(db: NodePgDatabase, source: JobSource, seen: Set<string>, now: Date) {
  const missing = await db
    .select({ id: offers.id, externalId: offers.externalId })
    .from(offers)
    .where(
      and(
        eq(offers.source, source.name),
        isNull(offers.closedAt),
        or(isNull(offers.expiresAt), gt(offers.expiresAt, now)),
        notInArray(offers.externalId, [...seen]),
      ),
    )
    // Random, so that every offer is checked sooner or later.
    .orderBy(sql`random()`)
    .limit(MAX_CLOSED_CHECKS);

  let closed = 0;
  for (const offer of missing) {
    if (!(await source.isClosed(offer.externalId))) continue;
    await db.update(offers).set({ closedAt: now }).where(eq(offers.id, offer.id));
    closed++;
  }
  return closed;
}

async function closeExpired(db: NodePgDatabase, source: string, now: Date): Promise<number> {
  const { rowCount } = await db
    .update(offers)
    .set({ closedAt: now })
    .where(and(eq(offers.source, source), isNull(offers.closedAt), lte(offers.expiresAt, now)));
  return rowCount ?? 0;
}
