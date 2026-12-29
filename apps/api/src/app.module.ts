import { Module } from '@nestjs/common';
import { ConnectionsModule } from './connections.module.js';
import { Clock } from './clock.js';
import { CvsController } from './cvs/cvs.controller.js';
import { CvsService } from './cvs/cvs.service.js';
import { UploadLimit } from './cvs/upload-limit.js';
import { VoyageClient } from './embeddings/voyage-client.js';
import { parseEnv } from './env.js';
import { HealthController } from './health/health.controller.js';
import { COMMIT, HealthService } from './health/health.service.js';
import { MatchesController } from './matches/matches.controller.js';
import { MatchesService } from './matches/matches.service.js';
import { OffersCache } from './offers/offers.cache.js';
import { OffersController } from './offers/offers.controller.js';
import { OffersService } from './offers/offers.service.js';

@Module({
  imports: [ConnectionsModule],
  controllers: [CvsController, HealthController, MatchesController, OffersController],
  providers: [
    Clock,
    CvsService,
    HealthService,
    MatchesService,
    OffersCache,
    OffersService,
    UploadLimit,
    { provide: VoyageClient, useFactory: () => new VoyageClient(parseEnv(process.env)) },
    { provide: COMMIT, useFactory: () => parseEnv(process.env).RENDER_GIT_COMMIT ?? null },
  ],
})
export class AppModule {}
