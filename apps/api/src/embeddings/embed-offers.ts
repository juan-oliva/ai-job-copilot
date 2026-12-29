import { and, asc, gt, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { offers } from '../db/schema.js';
import type { Log } from '../ingest/job-source.js';
import { isOpen } from '../offers/open-offers.js';
import type { Embedder } from './voyage-client.js';

/** Voyage takes up to 320,000 tokens at once, and the longest offers have about 5,000. */
const BATCH_SIZE = 50;

/** Embeds every open offer that has no embedding. Each batch is saved before the next starts. */
export async function embedOffers(
  db: NodePgDatabase,
  embedder: Embedder,
  { now = new Date(), log = console.log as Log } = {},
): Promise<number> {
  let embedded = 0;
  let lastId = 0;
  for (;;) {
    const batch = await db
      .select({
        id: offers.id,
        title: offers.title,
        skills: offers.skills,
        description: offers.description,
        contentHash: offers.contentHash,
      })
      .from(offers)
      .where(and(isOpen(now), isNull(offers.embedding), gt(offers.id, lastId)))
      .orderBy(asc(offers.id))
      .limit(BATCH_SIZE);
    if (batch.length === 0) break;

    const embeddings = await embedder.embed(batch.map(offerText), 'document');
    const ids = batch.map(({ id }) => id);
    const hashes = batch.map(({ contentHash }) => contentHash);
    const vectors = embeddings.map((embedding) => JSON.stringify(embedding));
    // The hash skips an offer that another import changed in the meantime.
    const { rowCount } = await db.execute(sql`
      update offers set embedding = new.embedding::vector
      from unnest(${sql.param(ids)}::int[], ${sql.param(hashes)}::text[], ${sql.param(vectors)}::text[])
        as new(id, content_hash, embedding)
      where offers.id = new.id and offers.content_hash = new.content_hash`);
    embedded += rowCount ?? 0;
    lastId = ids.at(-1)!;
    log(`Embedded ${embedded} offers`);
  }
  return embedded;
}

export function offerText({
  title,
  skills,
  description,
}: Record<'title' | 'description', string> & { skills: string[] }) {
  return [title, skills.length > 0 && `Skills: ${skills.join(', ')}`, description]
    .filter(Boolean)
    .join('\n\n');
}
