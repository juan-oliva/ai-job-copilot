import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { Redis } from 'ioredis';
import { CodedException } from '../errors/coded.exception.js';

const WINDOW_SECONDS = 24 * 60 * 60;

@Injectable()
export class DailyLimit {
  constructor(@Inject(Redis) private readonly redis: Redis) {}

  /** Counts an attempt, for 24 hours from the first one, and throws above the maximum. */
  async use(key: string, maximum: number, rule: string): Promise<void> {
    const { count, secondsLeft } = await this.count(key);
    if (count <= maximum) return;

    const hours = Math.ceil(secondsLeft / 3600);
    throw new CodedException(
      HttpStatus.TOO_MANY_REQUESTS,
      'RATE_LIMITED',
      `${rule} Try again in ${hours} ${hours === 1 ? 'hour' : 'hours'}.`,
      secondsLeft,
    );
  }

  private async count(key: string) {
    try {
      const results = await this.redis
        .multi()
        .incr(key)
        .expire(key, WINDOW_SECONDS, 'NX')
        .ttl(key)
        .exec();
      return { count: Number(results?.[0]?.[1]), secondsLeft: Number(results?.[2]?.[1]) };
    } catch {
      // The app must work without Redis, so there is no limit while it is down.
      return { count: 0, secondsLeft: 0 };
    }
  }
}
