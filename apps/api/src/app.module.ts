import { Module } from '@nestjs/common';
import pg from 'pg';
import { ConnectionsModule } from './connections.module.js';
import { Clock } from './clock.js';
import { CvsController } from './cvs/cvs.controller.js';
import { CvsService } from './cvs/cvs.service.js';
import { UploadLimit } from './cvs/upload-limit.js';
import { VoyageClient } from './embeddings/voyage-client.js';
import { parseEnv } from './env.js';
import { HealthController } from './health/health.controller.js';
import { COMMIT, HealthService } from './health/health.service.js';
import { DailyLimit } from './limits/daily-limit.js';
import { Budget } from './llm/budget.js';
import { ClaudeClient } from './llm/claude-client.js';
import { LlmService } from './llm/llm.service.js';
import { StatusController } from './llm/status.controller.js';
import { VisitorCalls } from './llm/visitor-calls.js';
import { MatchesController } from './matches/matches.controller.js';
import { MatchesService } from './matches/matches.service.js';
import { OffersCache } from './offers/offers.cache.js';
import { OffersController } from './offers/offers.controller.js';
import { OffersService } from './offers/offers.service.js';

@Module({
  imports: [ConnectionsModule],
  controllers: [
    CvsController,
    HealthController,
    MatchesController,
    OffersController,
    StatusController,
  ],
  providers: [
    Clock,
    CvsService,
    DailyLimit,
    HealthService,
    MatchesService,
    OffersCache,
    OffersService,
    UploadLimit,
    VisitorCalls,
    {
      provide: Budget,
      inject: [pg.Pool, Clock],
      useFactory: (pool: pg.Pool, clock: Clock) => new Budget(pool, clock, parseEnv(process.env)),
    },
    { provide: ClaudeClient, useFactory: () => new ClaudeClient(parseEnv(process.env)) },
    {
      provide: LlmService,
      inject: [Budget, ClaudeClient],
      useFactory: (budget: Budget, claude: ClaudeClient) =>
        new LlmService(budget, claude, parseEnv(process.env).LLM_MODEL),
    },
    { provide: VoyageClient, useFactory: () => new VoyageClient(parseEnv(process.env)) },
    { provide: COMMIT, useFactory: () => parseEnv(process.env).RENDER_GIT_COMMIT ?? null },
  ],
})
export class AppModule {}
