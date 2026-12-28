import { offerListSchema, type OfferList } from '@copilot/shared';
import { Inject, Injectable } from '@nestjs/common';
import { Redis } from 'ioredis';

const TTL_SECONDS = 600;

/** Failures count as a miss. The Redis connection already logs when it goes down. */
@Injectable()
export class OffersCache {
  constructor(@Inject(Redis) private readonly redis: Pick<Redis, 'get' | 'set'>) {}

  async get(key: string): Promise<OfferList | null> {
    try {
      const saved = await this.redis.get(key);
      return saved === null ? null : offerListSchema.parse(JSON.parse(saved));
    } catch {
      return null;
    }
  }

  async set(key: string, list: OfferList): Promise<void> {
    await this.redis.set(key, JSON.stringify(list), 'EX', TTL_SECONDS).catch(() => {});
  }
}
