import { sql } from 'drizzle-orm';
import { check, integer, pgTable, text, timestamp, unique, vector } from 'drizzle-orm/pg-core';

const time = (name: string) => timestamp(name, { withTimezone: true });

export const offers = pgTable(
  'offers',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    source: text().notNull(),
    externalId: text('external_id').notNull(),
    title: text().notNull(),
    company: text().notNull(),
    /** Plain text, never HTML. */
    description: text().notNull(),
    /** ISO country codes where the job can be done. Empty means open everywhere. */
    countries: text().array().notNull(),
    skills: text().array().notNull(),
    salaryMin: integer('salary_min'),
    salaryMax: integer('salary_max'),
    salaryCurrency: text('salary_currency'),
    sourceUrl: text('source_url').notNull(),
    applyUrl: text('apply_url').notNull(),
    publishedAt: time('published_at').notNull(),
    expiresAt: time('expires_at'),
    /** Null while the offer is open. */
    closedAt: time('closed_at'),
    /** Changes when the offer does, so unchanged offers aren't embedded again. */
    contentHash: text('content_hash').notNull(),
    /** Null until Voyage has embedded the offer. */
    embedding: vector({ dimensions: 1024 }),
  },
  (table) => [unique('offers_source_external_id').on(table.source, table.externalId)],
);

export const ingestRuns = pgTable(
  'ingest_runs',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    source: text().notNull(),
    startedAt: time('started_at').notNull().defaultNow(),
    endedAt: time('ended_at'),
    status: text({ enum: ['running', 'succeeded', 'failed'] })
      .notNull()
      .default('running'),
    fetched: integer().notNull().default(0),
    added: integer().notNull().default(0),
    updated: integer().notNull().default(0),
    closed: integer().notNull().default(0),
    error: text(),
  },
  (table) => [
    check('ingest_runs_status', sql`${table.status} in ('running', 'succeeded', 'failed')`),
  ],
);
