import {
  HttpStatus,
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Redis } from 'ioredis';
import { CodedException } from '../errors/coded.exception.js';
import { startSession } from '../session/session.js';

const MAX_UPLOADS = 10;
const WINDOW_SECONDS = 24 * 60 * 60;

/** Runs before the file is read. Counts every attempt, for 24 hours from the first one. */
@Injectable()
export class UploadLimit implements CanActivate {
  constructor(@Inject(Redis) private readonly redis: Redis) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const session = startSession(http.getRequest<Request>(), http.getResponse<Response>());
    const { uploads, secondsLeft } = await this.count(`uploads:${session}`);
    if (uploads <= MAX_UPLOADS) return true;

    const hours = Math.ceil(secondsLeft / 3600);
    throw new CodedException(
      HttpStatus.TOO_MANY_REQUESTS,
      'RATE_LIMITED',
      `You can upload ${MAX_UPLOADS} times a day. Try again in ${hours} ${hours === 1 ? 'hour' : 'hours'}.`,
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
      return { uploads: Number(results?.[0]?.[1]), secondsLeft: Number(results?.[2]?.[1]) };
    } catch {
      // Uploads must work without Redis, so there is no limit while it is down.
      return { uploads: 0, secondsLeft: 0 };
    }
  }
}
