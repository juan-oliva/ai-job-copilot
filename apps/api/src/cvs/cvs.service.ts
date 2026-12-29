import type { Cv } from '@copilot/shared';
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, gt, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { Clock } from '../clock.js';
import { cvs } from '../db/schema.js';
import { EmbeddingError, VoyageClient } from '../embeddings/voyage-client.js';
import { CodedException } from '../errors/coded.exception.js';
import { extractSkills } from '../ingest/skills.js';
import { extractText } from './extract-text.js';

const LIFETIME_MS = 24 * 60 * 60 * 1000;
const summary = { id: cvs.id, skills: cvs.skills, expiresAt: cvs.expiresAt };

@Injectable()
export class CvsService {
  private readonly db: NodePgDatabase;
  private readonly logger = new Logger('Embeddings');

  constructor(
    @Inject(pg.Pool) pool: pg.Pool,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(VoyageClient) private readonly voyage: VoyageClient,
  ) {
    this.db = drizzle(pool);
  }

  /** Replaces the session's CV, but only once the new file has been read. */
  async save(session: string, file: Buffer): Promise<Cv> {
    const text = await extractText(file);
    const skills = extractSkills(text);
    const expiresAt = new Date(this.clock.now().getTime() + LIFETIME_MS);

    const [saved] = await this.db.transaction(async (tx) => {
      // Two uploads at once from one session would otherwise both insert.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${session}, 0))`);
      // Not an update: anything made from the old CV has to go with it.
      await tx.delete(cvs).where(eq(cvs.sessionHash, session));
      return tx
        .insert(cvs)
        .values({ sessionHash: session, text, skills, expiresAt })
        .returning(summary);
    });
    const cv = toCv(saved);
    // The CV is kept if this fails, and asking for matches tries again.
    await this.embed(cv.id, text);
    return cv;
  }

  async current(session: string | null): Promise<Cv> {
    if (!session) throw notFound();
    const [cv] = await this.db.select(summary).from(cvs).where(this.isCurrent(session));
    return toCv(cv);
  }

  async remove(session: string | null): Promise<void> {
    if (!session) throw notFound();
    const { rowCount } = await this.db.delete(cvs).where(this.isCurrent(session));
    if (rowCount === 0) throw notFound();
  }

  async forMatching(session: string | null): Promise<{ skills: string[]; embedding: number[] }> {
    if (!session) throw notFound();
    const [cv] = await this.db
      .select({ id: cvs.id, text: cvs.text, skills: cvs.skills, embedding: cvs.embedding })
      .from(cvs)
      .where(this.isCurrent(session));
    if (!cv) throw notFound();
    const embedding = cv.embedding ?? (await this.embed(cv.id, cv.text));
    if (!embedding) {
      throw new CodedException(
        HttpStatus.BAD_GATEWAY,
        'EMBEDDINGS_FAILED',
        'Your CV couldn’t be matched right now. It is saved, so you can try again without uploading it.',
      );
    }
    return { skills: cv.skills, embedding };
  }

  /** Null when Voyage fails. */
  private async embed(id: number, text: string): Promise<number[] | null> {
    try {
      const [embedding] = await this.voyage.embed([text], 'query');
      await this.db.update(cvs).set({ embedding }).where(eq(cvs.id, id));
      return embedding!;
    } catch (error) {
      if (!(error instanceof EmbeddingError)) throw error;
      this.logger.warn(`CV not embedded: ${error.message}`);
      return null;
    }
  }

  /** Checks the time too, because the purge runs only once an hour. */
  private isCurrent(session: string) {
    return and(eq(cvs.sessionHash, session), gt(cvs.expiresAt, this.clock.now()));
  }
}

function toCv(row: { id: number; skills: string[]; expiresAt: Date | null } | undefined): Cv {
  if (!row?.expiresAt) throw notFound();
  return { id: row.id, skills: row.skills, expiresAt: row.expiresAt.toISOString() };
}

function notFound() {
  return new CodedException(
    HttpStatus.NOT_FOUND,
    'CV_NOT_FOUND',
    'There is no CV here. It may have been deleted after 24 hours.',
  );
}
