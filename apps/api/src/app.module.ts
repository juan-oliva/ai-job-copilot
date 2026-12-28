import { Module } from '@nestjs/common';
import { ConnectionsModule } from './connections.module.js';
import { parseEnv } from './env.js';
import { HealthController } from './health/health.controller.js';
import { COMMIT, HealthService } from './health/health.service.js';
import { OffersCache } from './offers/offers.cache.js';
import { OffersController } from './offers/offers.controller.js';
import { OffersService } from './offers/offers.service.js';

@Module({
  imports: [ConnectionsModule],
  controllers: [HealthController, OffersController],
  providers: [
    HealthService,
    OffersCache,
    OffersService,
    { provide: COMMIT, useFactory: () => parseEnv(process.env).RENDER_GIT_COMMIT ?? null },
  ],
})
export class AppModule {}
