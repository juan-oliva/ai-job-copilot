import type { ErrorCode } from '@copilot/shared';
import { HttpException } from '@nestjs/common';

/** For errors whose code can't be told from the status alone. */
export class CodedException extends HttpException {
  constructor(
    status: number,
    readonly code: ErrorCode,
    message: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message, status);
  }
}
