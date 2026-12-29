import { createServer } from 'node:http';
import { json } from 'node:stream/consumers';
import { Redis } from 'ioredis';
import pg from 'pg';
import { fakeEmbedding } from '../apps/api/test/fake-embedding.js';

/**
 * Adds invented offers and starts a fake Voyage. Runs once the servers are up, so the database is
 * already reset. Playwright calls the returned function at the end.
 */
export default async function seed() {
  const redis = new Redis('redis://localhost:6379/2');
  // Lists cached by an earlier run would hide the new offers.
  await redis.flushdb();
  redis.disconnect();

  const offers: { title: string; company: string; countries: string[]; closedAt?: Date }[] = [
    { title: 'TypeScript Developer', company: 'Northwind', countries: ['ES', 'PT'] },
    { title: 'Berlin Platform Engineer', company: 'Contoso', countries: ['DE'] },
    { title: 'Closed Role', company: 'Contoso', countries: ['ES'], closedAt: new Date() },
    ...Array.from({ length: 21 }, (_, index) => ({
      title: `Paged Role ${index + 1}`,
      company: 'Fabrikam',
      countries: ['US'],
    })),
  ];
  const pool = new pg.Pool({ connectionString: 'postgresql://app:app@localhost:5432/app_e2e' });
  for (const [index, { title, company, countries, closedAt }] of offers.entries()) {
    const url = `https://himalayas.app/companies/example/jobs/${index}`;
    await pool.query(
      `insert into offers (source, external_id, title, company, description, countries, skills,
         salary_min, salary_max, salary_currency, salary_period, source_url, apply_url,
         published_at, closed_at, content_hash, embedding)
       values ('e2e', $1, $2, $3, $4, $5, $6, 40000, 50000, 'EUR', 'annual', $1, $7, $8, $9, 'hash', $10)`,
      [
        ...[url, title, company, 'First line.\n<b>Not bold</b>', countries, ['TypeScript']],
        ...[`${url}?from=api&ref=a%20b`, new Date('2026-12-20T09:00:00Z'), closedAt],
        JSON.stringify(fakeEmbedding(title)),
      ],
    );
  }
  await pool.end();

  const voyage = createServer((request, response) => {
    void json(request).then((body) => {
      const { input } = body as { input: string[] };
      const data = input.map((text, index) => ({ index, embedding: fakeEmbedding(text) }));
      response.setHeader('Content-Type', 'application/json').end(JSON.stringify({ data }));
    });
  });
  await new Promise<void>((resolve) => voyage.listen(3101, resolve));
  return () => new Promise((resolve) => voyage.close(resolve));
}
