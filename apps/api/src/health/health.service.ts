import type { Health, ServiceState } from '@copilot/shared';
import { Inject, Injectable } from '@nestjs/common';
import { Redis } from 'ioredis';
import pg from 'pg';

export const COMMIT = Symbol('COMMIT');

@Injectable()
export class HealthService {
  constructor(
    @Inject(pg.Pool) private readonly pool: Pick<pg.Pool, 'query'>,
    @Inject(Redis) private readonly redis: Pick<Redis, 'ping'>,
    @Inject(COMMIT) private readonly commit: string | null,
  ) {}

  async check(): Promise<Health> {
    const [db, redis] = await Promise.all([
      stateOf(() => this.pool.query('select 1')),
      stateOf(() => this.redis.ping()),
    ]);
    const status = db === 'down' ? 'down' : redis === 'down' ? 'degraded' : 'ok';
    return { status, db, redis, commit: this.commit };
  }
}

async function stateOf(probe: () => Promise<unknown>): Promise<ServiceState> {
  try {
    await probe();
    return 'up';
  } catch {
    return 'down';
  }
}
