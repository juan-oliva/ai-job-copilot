import type { ErrorBody, ErrorCode } from '@copilot/shared';
import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Response } from 'express';

/** Turns everything thrown while handling a request into the shared error format. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Error');

  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const requestId = String(response.locals.requestId);
    const status = statusOf(error);
    const isServerError = status >= 500;

    if (isServerError) {
      const detail = error instanceof Error ? error.stack : String(error);
      this.logger.error(`[${requestId}] ${detail}`);
    }
    // Too late for an error body: cut the connection so the client sees a failure.
    if (response.headersSent) {
      response.destroy();
      return;
    }

    const body: ErrorBody = {
      code: codeOf(status),
      // Unexpected errors may contain internals, so their message only goes to the log.
      message: isServerError ? 'Something went wrong. Please try again.' : (error as Error).message,
      requestId,
    };
    response.status(status).json(body);
  }
}

function statusOf(error: unknown): number {
  if (error instanceof HttpException) return error.getStatus();
  // Express's body parser throws its own errors, such as 413 for a body that is too large.
  if (error instanceof Error && 'status' in error) {
    const status = Number(error.status);
    if (status >= 400 && status < 500) return status;
  }
  return HttpStatus.INTERNAL_SERVER_ERROR;
}

function codeOf(status: number): ErrorCode {
  if (status >= 500) return 'INTERNAL_ERROR';
  if (status === 404) return 'NOT_FOUND';
  return status === 410 ? 'OFFER_CLOSED' : 'INVALID_INPUT';
}
