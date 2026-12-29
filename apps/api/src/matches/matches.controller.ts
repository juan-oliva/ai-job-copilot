import { matchesQuerySchema, type MatchesQuery, type MatchList } from '@copilot/shared';
import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ZodPipe } from '../errors/zod.pipe.js';
import { SessionHash } from '../session/session.js';
import { MatchesService } from './matches.service.js';

@Controller('matches')
export class MatchesController {
  constructor(@Inject(MatchesService) private readonly matches: MatchesService) {}

  @Get()
  list(
    @SessionHash() session: string | null,
    @Query(new ZodPipe(matchesQuerySchema)) query: MatchesQuery,
  ): Promise<MatchList> {
    return this.matches.list(session, query);
  }
}
