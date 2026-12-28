import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { SALARY_PERIODS } from '../db/schema.js';
import type { JobSource, Log, SourceJob } from './job-source.js';

const API = 'https://himalayas.app/jobs/api';
const TERMS = [
  'typescript',
  'javascript',
  'react',
  'node.js',
  'ai engineer',
  'full stack developer',
  'frontend developer',
  'backend developer',
];
const SEARCHES = [
  ...TERMS.map((q) => ({ params: { q, country: 'ES' }, maxPages: 100 })),
  ...TERMS.map((q) => ({ params: { q, sort: 'recent' }, maxPages: 15 })),
];

const REQUEST_INTERVAL_MS = 1000;
const REQUEST_TIMEOUT_MS = 30_000;
const MAX_FAILURES = 3;
const MAX_RATE_LIMITS = 5;
const DEFAULT_RATE_LIMIT_WAIT_MS = 60_000;
const MAX_RATE_LIMIT_WAIT_MS = 10 * 60_000;
const MAX_POSTGRES_INTEGER = 2_147_483_647;

// Postgres text can't hold null characters.
const text = z.string().transform((value) => value.replaceAll('\u0000', '').trim());
const requiredText = text.pipe(z.string().min(1));
const httpsUrl = z.url({ protocol: /^https$/ });
const time = z.number().transform((seconds) => new Date(seconds * 1000));
const salary = z
  .number()
  .positive()
  .max(MAX_POSTGRES_INTEGER)
  .transform(Math.round)
  .nullish()
  .catch(null);

const jobSchema = z
  .object({
    guid: httpsUrl,
    title: requiredText,
    companyName: requiredText,
    description: requiredText,
    locationRestrictions: z.array(z.string()).nullish(),
    minSalary: salary,
    maxSalary: salary,
    currency: text.nullish(),
    salaryPeriod: z.enum(SALARY_PERIODS).nullish().catch(null),
    applicationLink: httpsUrl,
    pubDate: time,
    expiryDate: time.nullish(),
  })
  .transform((job): SourceJob => {
    const hasSalary = job.minSalary != null || job.maxSalary != null;
    return {
      externalId: job.guid,
      title: job.title,
      company: job.companyName,
      descriptionHtml: job.description,
      countries: job.locationRestrictions ?? [],
      salaryMin: job.minSalary ?? null,
      salaryMax: job.maxSalary ?? null,
      salaryCurrency: hasSalary ? (job.currency ?? null) : null,
      salaryPeriod: hasSalary ? (job.salaryPeriod ?? null) : null,
      sourceUrl: job.guid,
      applyUrl: job.applicationLink,
      publishedAt: job.pubDate,
      expiresAt: job.expiryDate ?? null,
    };
  });

const pageSchema = z.object({ jobs: z.array(z.unknown()) });

interface Options {
  log?: Log;
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
  sleep?: (ms: number) => Promise<unknown>;
}

export class HimalayasAdapter implements JobSource {
  readonly name = 'himalayas';
  private readonly log: Log;
  private readonly fetch: NonNullable<Options['fetch']>;
  private readonly sleep: NonNullable<Options['sleep']>;
  private nextRequestAt = 0;

  constructor(options: Options = {}) {
    this.log = options.log ?? console.log;
    this.fetch = options.fetch ?? fetch;
    this.sleep = options.sleep ?? delay;
  }

  async *fetchJobs() {
    for (const { params, maxPages } of SEARCHES) {
      this.log(`Searching ${Object.values(params).join(', ')}`);
      for (let page = 1; page <= maxPages; page++) {
        const jobs = await this.fetchPage({ ...params, page: String(page) });
        // Himalayas can return short pages midway, so only an empty one is the end.
        if (jobs.length === 0) break;
        yield jobs;
      }
    }
  }

  async isClosed(externalId: string): Promise<boolean> {
    const { status } = await this.request(API + new URL(externalId).pathname);
    return status === 410;
  }

  private async fetchPage(params: Record<string, string>): Promise<SourceJob[]> {
    const query = new URLSearchParams({ ...params, ai_training: 'hide' });
    const { status, body } = await this.request(`${API}/search?${query.toString()}`);
    if (status !== 200) throw new Error(`Himalayas answered ${status} to a search`);

    const { jobs } = pageSchema.parse(JSON.parse(body));
    const valid = jobs.flatMap((job) => {
      const result = jobSchema.safeParse(job);
      if (result.success) return [result.data];
      const fields = result.error.issues.map((issue) => issue.path.join('.'));
      this.log(`Skipped a job with invalid ${fields.join(', ')}`);
      return [];
    });
    if (jobs.length > 0 && valid.length === 0) {
      throw new Error('Himalayas returned a page with no valid jobs; its format may have changed');
    }
    return valid;
  }

  private async request(url: string): Promise<{ status: number; body: string }> {
    let failures = 0;
    let rateLimits = 0;
    for (;;) {
      await this.waitForTurn();
      let problem: string;
      try {
        const response = await this.fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
        if (response.status === 429) {
          if (++rateLimits > MAX_RATE_LIMITS) throw new RateLimitError('still rate limited');
          const wait = retryAfterMs(response.headers.get('retry-after'));
          if (wait > MAX_RATE_LIMIT_WAIT_MS) throw new RateLimitError('asked for too long a wait');
          this.log(`Rate limited, waiting ${Math.ceil(wait / 1000)} s`);
          await this.sleep(wait);
          continue;
        }
        if (response.status < 500) return { status: response.status, body: await response.text() };
        problem = `answered ${response.status}`;
      } catch (error) {
        if (error instanceof RateLimitError) throw error;
        problem = `failed: ${(error as Error).message}`;
      }
      if (++failures === MAX_FAILURES) {
        throw new Error(`Himalayas ${problem}, ${MAX_FAILURES} times in a row`);
      }
      this.log(`Himalayas ${problem}, retrying`);
      await this.sleep(2000 * failures);
    }
  }

  private async waitForTurn() {
    const wait = this.nextRequestAt - Date.now();
    if (wait > 0) await this.sleep(wait);
    this.nextRequestAt = Date.now() + REQUEST_INTERVAL_MS;
  }
}

class RateLimitError extends Error {
  constructor(problem: string) {
    super(`Himalayas ${problem}`);
  }
}

/** The header holds either seconds or a date. */
function retryAfterMs(header: string | null): number {
  if (!header) return DEFAULT_RATE_LIMIT_WAIT_MS;
  const seconds = Number(header);
  const wait = Number.isNaN(seconds) ? Date.parse(header) - Date.now() : seconds * 1000;
  return Number.isNaN(wait) ? DEFAULT_RATE_LIMIT_WAIT_MS : Math.max(wait, 0);
}
