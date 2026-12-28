import { parseDatabaseEnv, parseEnv } from './env.js';

const valid = {
  DATABASE_URL: 'postgresql://app:app@localhost:5432/app',
  REDIS_URL: 'redis://localhost:6379',
};

describe('parseEnv', () => {
  it('accepts a valid environment and defaults the port', () => {
    expect(parseEnv(valid)).toEqual({ ...valid, PORT: 3000 });
  });

  it('reads the port as a number', () => {
    expect(parseEnv({ ...valid, PORT: '8080' }).PORT).toBe(8080);
  });

  it('names a missing DATABASE_URL', () => {
    expect(() => parseEnv({ REDIS_URL: valid.REDIS_URL })).toThrow(/DATABASE_URL: missing/);
  });

  it('names every missing variable at once', () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL: missing\n.*REDIS_URL: missing/);
  });

  it('needs only the database for command-line jobs', () => {
    const { DATABASE_URL } = valid;
    expect(parseDatabaseEnv({ DATABASE_URL })).toEqual({ DATABASE_URL });
    expect(() => parseDatabaseEnv({})).toThrow(/DATABASE_URL: missing/);
  });

  it('rejects a bad value without printing it', () => {
    const parse = () => parseEnv({ ...valid, DATABASE_URL: 'mysql://app:s3cret@localhost/app' });
    expect(parse).toThrow(/DATABASE_URL: must be a postgresql:\/\/ URL/);
    expect(parse).not.toThrow(/s3cret/);
  });
});
