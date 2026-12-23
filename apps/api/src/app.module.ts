import { Module } from '@nestjs/common';
import { ConnectionsModule } from './connections.module.js';
import { HealthController } from './health/health.controller.js';
import { HealthService } from './health/health.service.js';

@Module({
  imports: [ConnectionsModule],
  controllers: [HealthController],
  providers: [HealthService],
})
export class AppModule {}
