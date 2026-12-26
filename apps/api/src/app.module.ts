import { Module } from '@nestjs/common';
import { ConnectionsModule } from './connections.module.js';
import { parseEnv } from './env.js';
import { HealthController } from './health/health.controller.js';
import { COMMIT, HealthService } from './health/health.service.js';

@Module({
  imports: [ConnectionsModule],
  controllers: [HealthController],
  providers: [
    HealthService,
    { provide: COMMIT, useFactory: () => parseEnv(process.env).RENDER_GIT_COMMIT ?? null },
  ],
})
export class AppModule {}
