import { Inject, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import { Redis } from 'ioredis';
import pg from 'pg';
import { parseEnv } from './env.js';

/** Long enough for a healthy service, short enough that /health never hangs. */
const TIMEOUT_MS = 2000;

function createPool(url: string): pg.Pool {
  const logger = new Logger('Postgres');
  const pool = new pg.Pool({
    connectionString: url,
    connectionTimeoutMillis: TIMEOUT_MS,
    query_timeout: TIMEOUT_MS,
  });
  // Without a listener, losing an idle connection would crash the process.
  pool.on('error', (error) => logger.warn(`Connection lost: ${error.message}`));
  return pool;
}

function createRedis(url: string): Redis {
  const logger = new Logger('Redis');
  const redis = new Redis(url, {
    connectTimeout: TIMEOUT_MS,
    commandTimeout: TIMEOUT_MS,
    // Fail at once while disconnected instead of queueing; ioredis keeps reconnecting.
    enableOfflineQueue: false,
  });
  // Log changes only, not every failed reconnection attempt.
  let warned = false;
  redis.on('error', (error: Error) => {
    if (!warned) logger.warn(`Unavailable: ${error.message || error.name}`);
    warned = true;
  });
  redis.on('ready', () => {
    logger.log('Connected');
    warned = false;
  });
  return redis;
}

@Module({
  providers: [
    { provide: pg.Pool, useFactory: () => createPool(parseEnv(process.env).DATABASE_URL) },
    { provide: Redis, useFactory: () => createRedis(parseEnv(process.env).REDIS_URL) },
  ],
  exports: [pg.Pool, Redis],
})
export class ConnectionsModule implements OnApplicationShutdown {
  constructor(
    @Inject(pg.Pool) private readonly pool: pg.Pool,
    @Inject(Redis) private readonly redis: Redis,
  ) {}

  async onApplicationShutdown() {
    this.redis.disconnect();
    await this.pool.end();
  }
}
