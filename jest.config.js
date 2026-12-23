/** Unit tests only. The code is ESM because NestJS 12 is, so ts-jest runs in ESM mode. */
export default {
  testEnvironment: 'node',
  roots: ['<rootDir>/apps/api/src', '<rootDir>/packages/shared/src'],
  testMatch: ['**/*.spec.ts'],
  extensionsToTreatAsEsm: ['.ts'],
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  transform: {
    '^.+\\.ts$': ['ts-jest', { useESM: true, tsconfig: '<rootDir>/apps/api/tsconfig.json' }],
  },
};
