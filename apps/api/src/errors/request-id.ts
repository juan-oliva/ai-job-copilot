import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

/** Gives each request an ID, sent back in a header and in any error body. */
export function assignRequestId(_request: Request, response: Response, next: NextFunction) {
  const requestId = randomUUID();
  response.locals.requestId = requestId;
  response.setHeader('X-Request-Id', requestId);
  next();
}
