import { himalayasJob, jobsPage } from '../../test/himalayas-job.js';
import { HimalayasAdapter } from './himalayas-adapter.js';

type Reply = Response | Error;

function setUp(...replies: Reply[]) {
  const urls: URL[] = [];
  const waits: number[] = [];
  const messages: string[] = [];
  const adapter = new HimalayasAdapter({
    log: (message) => messages.push(message),
    sleep: (ms) => Promise.resolve(waits.push(ms)),
    fetch: (url) => {
      urls.push(new URL(url));
      const reply = replies.shift() ?? jobsPage();
      return reply instanceof Error ? Promise.reject(reply) : Promise.resolve(reply);
    },
  });
  const firstPage = async () => (await adapter.fetchJobs().next()).value;
  // Pacing waits are at most one second; the rest come from the server's answers.
  const longWaits = () => waits.filter((ms) => ms > 1000);
  return { adapter, urls, waits, messages, firstPage, longWaits };
}

const status = (code: number, headers?: Record<string, string>) =>
  new Response('', { status: code, headers });

describe('HimalayasAdapter', () => {
  it('converts a job', async () => {
    const [job] = (await setUp(jobsPage(himalayasJob())).firstPage()) ?? [];
    expect(job).toEqual({
      externalId: 'https://himalayas.app/companies/example/jobs/frontend-developer',
      title: 'Frontend Developer',
      company: 'Example',
      descriptionHtml: '<p>Build our web app with <b>React</b> and TypeScript.</p>',
      countries: ['Spain'],
      salaryMin: 40_000,
      salaryMax: 50_000,
      salaryCurrency: 'EUR',
      salaryPeriod: 'annual',
      sourceUrl: 'https://himalayas.app/companies/example/jobs/frontend-developer',
      applyUrl: 'https://himalayas.app/companies/example/jobs/frontend-developer?from=api',
      publishedAt: new Date(1_798_000_000_000),
      expiresAt: new Date(4_000_000_000_000),
    });
  });

  it('pages until an empty page, hides AI training gigs and searches Spain first', async () => {
    const { adapter, urls } = setUp(jobsPage(himalayasJob()), jobsPage(himalayasJob()));
    let pages = 0;
    for await (const jobs of adapter.fetchJobs()) pages += jobs.length;
    expect(pages).toBe(2);
    const queries = urls.map((url) => Object.fromEntries(url.searchParams));
    const spain = { q: 'typescript', country: 'ES', ai_training: 'hide' };
    expect(queries.slice(0, 3)).toEqual(['1', '2', '3'].map((page) => ({ ...spain, page })));
    expect(queries[3]).toMatchObject({ q: 'javascript', page: '1' });
    expect(queries.at(-1)).toMatchObject({ q: 'backend developer', sort: 'recent' });
  });

  it('spaces requests one second apart', async () => {
    const { adapter, waits } = setUp();
    await adapter.isClosed('https://himalayas.app/companies/a/jobs/b');
    await adapter.isClosed('https://himalayas.app/companies/a/jobs/b');
    expect(waits).toHaveLength(1);
    expect(waits[0]).toBeGreaterThan(900);
  });

  it('waits as long as a 429 asks, in seconds or as a date', async () => {
    const date = new Date(Date.now() + 90_000).toUTCString();
    const { firstPage, longWaits } = setUp(
      status(429, { 'retry-after': '7' }),
      status(429, { 'retry-after': date }),
      status(429),
      jobsPage(himalayasJob()),
    );
    expect(await firstPage()).toHaveLength(1);
    const [seconds, untilDate, unspecified] = longWaits();
    expect(seconds).toBe(7000);
    expect(untilDate).toBeGreaterThan(80_000);
    expect(untilDate).toBeLessThanOrEqual(90_000);
    expect(unspecified).toBe(60_000);
  });

  it('gives up when a 429 asks for hours or never ends', async () => {
    const hours = setUp(status(429, { 'retry-after': '7200' }));
    await expect(hours.firstPage()).rejects.toThrow('too long a wait');
    const endless = setUp(...Array.from({ length: 6 }, () => status(429)));
    await expect(endless.firstPage()).rejects.toThrow('still rate limited');
  });

  it('recovers from two failures but not three', async () => {
    const two = setUp(status(500), new Error('socket closed'), jobsPage(himalayasJob()));
    expect(await two.firstPage()).toHaveLength(1);
    const three = setUp(status(500), status(502), status(503), jobsPage(himalayasJob()));
    await expect(three.firstPage()).rejects.toThrow('answered 503, 3 times in a row');
    expect(three.urls).toHaveLength(3);
  });

  it('does not retry a rejected search', async () => {
    const { firstPage, urls } = setUp(status(400));
    await expect(firstPage()).rejects.toThrow('answered 400');
    expect(urls).toHaveLength(1);
  });

  it('skips invalid jobs, including unsafe links', async () => {
    const { firstPage, messages } = setUp(
      jobsPage(
        himalayasJob({ applicationLink: 'javascript:alert(1)' }),
        { title: 1 },
        himalayasJob(),
      ),
    );
    expect(await firstPage()).toHaveLength(1);
    expect(messages).toContain('Skipped a job with invalid applicationLink');
  });

  it('fails when a whole page is invalid', async () => {
    const { firstPage } = setUp(jobsPage({ name: 'new format' }));
    await expect(firstPage()).rejects.toThrow('format may have changed');
  });

  it('drops the currency and period when there is no salary', async () => {
    const { firstPage } = setUp(jobsPage(himalayasJob({ minSalary: null, maxSalary: 0 })));
    expect(await firstPage()).toMatchObject([
      { salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null },
    ]);
  });

  it.each([
    [200, false],
    [404, false],
    [410, true],
  ])('treats a job check answered with %i as closed: %s', async (code, closed) => {
    const { adapter, urls } = setUp(status(code));
    expect(await adapter.isClosed('https://himalayas.app/companies/a/jobs/b')).toBe(closed);
    expect(urls[0]?.href).toBe('https://himalayas.app/jobs/api/companies/a/jobs/b');
  });
});
