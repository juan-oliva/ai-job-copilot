import type { INestApplication } from '@nestjs/common';
import { ErrorFilter } from './errors/error.filter.js';
import { assignRequestId } from './errors/request-id.js';

/** Settings shared by the real server and the API tests. */
export function configureApp(app: INestApplication) {
  app.setGlobalPrefix('api');
  // Registered before Nest's body parsers, so their errors have a request ID too.
  app.use(assignRequestId);
  app.useGlobalFilters(new ErrorFilter());
  app.enableShutdownHooks();
}
