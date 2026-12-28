import type { SALARY_PERIODS } from '../db/schema.js';

export interface SourceJob {
  externalId: string;
  title: string;
  company: string;
  descriptionHtml: string;
  /** Country names as the source writes them. Empty means open everywhere. */
  countries: string[];
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: (typeof SALARY_PERIODS)[number] | null;
  sourceUrl: string;
  applyUrl: string;
  publishedAt: Date;
  expiresAt: Date | null;
}

export interface JobSource {
  name: string;
  /** Yields one page of jobs at a time. The same job may appear more than once. */
  fetchJobs(): AsyncIterable<SourceJob[]>;
  isClosed(externalId: string): Promise<boolean>;
}

export type Log = (message: string) => void;
