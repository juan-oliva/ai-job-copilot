import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { Request, Response } from 'express';
import { DailyLimit } from '../limits/daily-limit.js';
import { startSession } from '../session/session.js';

const MAX_UPLOADS = 10;

/** Runs before the file is read, so it counts failed attempts too. */
@Injectable()
export class UploadLimit implements CanActivate {
  constructor(@Inject(DailyLimit) private readonly limit: DailyLimit) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const session = startSession(http.getRequest<Request>(), http.getResponse<Response>());
    const rule = `You can upload ${MAX_UPLOADS} times a day.`;
    await this.limit.use(`uploads:${session}`, MAX_UPLOADS, rule);
    return true;
  }
}
