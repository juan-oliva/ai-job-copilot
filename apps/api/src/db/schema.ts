import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  vector,
} from 'drizzle-orm/pg-core';

export const SALARY_PERIODS = ['hourly', 'weekly', 'fortnightly', 'monthly', 'annual'] as const;

export const EMBEDDING_DIMENSIONS = 1024;

const time = (name: string) => timestamp(name, { withTimezone: true });

export const offers = pgTable(
  'offers',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    source: text().notNull(),
    externalId: text('external_id').notNull(),
    title: text().notNull(),
    company: text().notNull(),
    description: text().notNull(),
    /** ISO country codes where the job can be done. Empty means open everywhere. */
    countries: text().array().notNull(),
    skills: text().array().notNull(),
    salaryMin: integer('salary_min'),
    salaryMax: integer('salary_max'),
    salaryCurrency: text('salary_currency'),
    salaryPeriod: text('salary_period', { enum: SALARY_PERIODS }),
    sourceUrl: text('source_url').notNull(),
    applyUrl: text('apply_url').notNull(),
    publishedAt: time('published_at').notNull(),
    expiresAt: time('expires_at'),
    closedAt: time('closed_at'),
    /** Covers everything but the dates, so unchanged offers aren't embedded again. */
    contentHash: text('content_hash').notNull(),
    embedding: vector({ dimensions: EMBEDDING_DIMENSIONS }),
  },
  (table) => [
    unique('offers_source_external_id').on(table.source, table.externalId),
    check(
      'offers_salary_period',
      sql`${table.salaryPeriod} in ('hourly', 'weekly', 'fortnightly', 'monthly', 'annual')`,
    ),
  ],
);

export const cvs = pgTable(
  'cvs',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    sessionHash: text('session_hash').unique('cvs_session_hash'),
    text: text().notNull(),
    skills: text().array().notNull(),
    embedding: vector({ dimensions: EMBEDDING_DIMENSIONS }),
    isSample: boolean('is_sample').notNull().default(false),
    expiresAt: time('expires_at'),
  },
  (table) => [
    // Only the sample CV may have no owner and no end date.
    check(
      'cvs_owner_and_expiry',
      sql`${table.isSample} or (${table.sessionHash} is not null and ${table.expiresAt} is not null)`,
    ),
  ],
);

export const llmUsage = pgTable(
  'llm_usage',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    createdAt: time('created_at').notNull(),
    purpose: text({ enum: ['explanation', 'letter', 'ping'] }).notNull(),
    model: text().notNull(),
    inputTokens: integer('input_tokens'),
    outputTokens: integer('output_tokens'),
    /** Costs are whole billionths of a dollar, so that they add up exactly. */
    reservedCost: bigint('reserved_cost', { mode: 'number' }).notNull(),
    /** Empty until the call ends. Until then, the reserved cost counts as spent. */
    actualCost: bigint('actual_cost', { mode: 'number' }),
    status: text({ enum: ['reserved', 'answered', 'rejected', 'unknown'] })
      .notNull()
      .default('reserved'),
  },
  (table) => [
    check(
      'llm_usage_status',
      sql`${table.status} in ('reserved', 'answered', 'rejected', 'unknown')`,
    ),
  ],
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
