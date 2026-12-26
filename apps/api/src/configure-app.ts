import type { INestApplication } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { ErrorFilter } from './errors/error.filter.js';
import { assignRequestId } from './errors/request-id.js';

export function configureApp(app: INestApplication) {
  app.setGlobalPrefix('api');
  // Registered before Nest's body parsers, so their errors have a request ID too.
  app.use(assignRequestId, preventCaching);
  app.useGlobalFilters(new ErrorFilter());
  app.enableShutdownHooks();
}

function preventCaching(_request: Request, response: Response, next: NextFunction) {
  response.setHeader('Cache-Control', 'no-store');
  next();
}
