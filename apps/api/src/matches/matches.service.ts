import type { MatchesQuery, MatchList } from '@copilot/shared';
import { Inject, Injectable } from '@nestjs/common';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { Clock } from '../clock.js';
import { CvsService } from '../cvs/cvs.service.js';
import { withIsoDate } from '../offers/offers.service.js';
import { rankOffers } from './rank-offers.js';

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
    const rows = await rankOffers(this.db, cv.embedding, {
      countries: country,
      limit,
      now: this.clock.now(),
    });
    return {
      matches: rows.map((row) => ({
        ...withIsoDate(row),
        matchingSkills: row.skills.filter((skill) => cv.skills.includes(skill)),
      })),
    };
  }
}
