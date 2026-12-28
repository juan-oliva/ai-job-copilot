import type { JobSource, SourceJob } from '../src/ingest/job-source.js';

export function sourceJob(externalId: string, overrides: Partial<SourceJob> = {}): SourceJob {
  return {
    externalId,
    title: 'Backend Developer',
    company: 'Example',
    descriptionHtml: '<p>Build APIs with Node.js.</p>',
    countries: ['Spain'],
    salaryMin: 30,
    salaryMax: 40,
    salaryCurrency: 'EUR',
    salaryPeriod: 'hourly',
    sourceUrl: `https://example.com/${externalId}`,
    applyUrl: `https://example.com/${externalId}/apply`,
    publishedAt: new Date('2026-12-20T09:00:00Z'),
    expiresAt: new Date('2027-02-01T00:00:00Z'),
    ...overrides,
  };
}

/** Each test file uses its own name, because they share one database. */
export class FakeSource implements JobSource {
  closed: string[] = [];
  checked: string[] = [];

  constructor(
    readonly name: string,
    public pages: SourceJob[][],
  ) {}

  // eslint-disable-next-line @typescript-eslint/require-await
  async *fetchJobs() {
    yield* this.pages;
  }

  isClosed(externalId: string) {
    this.checked.push(externalId);
    return Promise.resolve(this.closed.includes(externalId));
  }
}
