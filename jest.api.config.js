import unit from './jest.config.js';

/** API tests against real Postgres and Redis. */
export default {
  ...unit,
  roots: ['<rootDir>/apps/api/test'],
  // All the files share one database, so they run one after another.
  maxWorkers: 1,
};
