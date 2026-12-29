import type { MatchesQuery, MatchList } from '@copilot/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, cosineDistance, isNotNull, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { Clock } from '../clock.js';
import { CvsService } from '../cvs/cvs.service.js';
import { offers } from '../db/schema.js';
import { offerSummary, withIsoDate } from '../offers/offers.service.js';
import { isOpen, isOpenTo } from '../offers/open-offers.js';

@Injectable()
export class MatchesService {
  private readonly db: NodePgDatabase;

  constructor(
    @Inject(pg.Pool) pool: pg.Pool,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(CvsService) private readonly cvs: CvsService,
  ) {
    this.db = drizzle(pool);
  }

  async list(session: string | null, { country, limit }: MatchesQuery): Promise<MatchList> {
    const cv = await this.cvs.forMatching(session);
    const distance = cosineDistance(offers.embedding, cv.embedding);
    const rows = await this.db
      .select({ ...offerSummary, score: sql<number>`1 - (${distance})` })
      .from(offers)
      .where(and(isOpen(this.clock.now()), isOpenTo(country), isNotNull(offers.embedding)))
      .orderBy(asc(distance), asc(offers.id))
      .limit(limit);
    return {
      matches: rows.map((row) => ({
        ...withIsoDate(row),
        matchingSkills: row.skills.filter((skill) => cv.skills.includes(skill)),
      })),
    };
  }
}
