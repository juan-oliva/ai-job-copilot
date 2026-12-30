import { parseDatabaseEnv, parseEnv, parseIngestEnv } from './env.js';

const valid = {
  DATABASE_URL: 'postgresql://app:app@localhost:5432/app',
  REDIS_URL: 'redis://localhost:6379',
  VOYAGE_API_KEY: 'key',
  ANTHROPIC_API_KEY: 'key',
};

describe('parseEnv', () => {
  it('accepts a valid environment and defaults the port', () => {
    expect(parseEnv(valid)).toEqual({
      ...valid,
      PORT: 3000,
      VOYAGE_URL: 'https://api.voyageai.com/v1',
      ANTHROPIC_BASE_URL: 'https://api.anthropic.com',
      LLM_MODEL: 'claude-haiku-5-5',
      LLM_DAILY_LIMIT_USD: 0.5,
      LLM_MONTHLY_LIMIT_USD: 5,
    });
  });

  it('reads the port as a number', () => {
    expect(parseEnv({ ...valid, PORT: '8080' }).PORT).toBe(8080);
  });

  it('names a missing DATABASE_URL', () => {
    expect(() => parseEnv({ ...valid, DATABASE_URL: undefined })).toThrow(/DATABASE_URL: missing/);
  });

  it('names every missing variable at once', () => {
    expect(() => parseEnv({})).toThrow(
      /DATABASE_URL: missing\n.*VOYAGE_API_KEY: missing\n.*ANTHROPIC_API_KEY: missing\n.*REDIS_URL: missing/,
    );
  });

  it('needs only the database for command-line jobs', () => {
    const { DATABASE_URL } = valid;
    expect(parseDatabaseEnv({ DATABASE_URL })).toEqual({ DATABASE_URL });
    expect(() => parseDatabaseEnv({})).toThrow(/DATABASE_URL: missing/);
  });

  it('needs the database and Voyage, but no Redis, for the import', () => {
    expect(parseIngestEnv({ ...valid, REDIS_URL: undefined }).VOYAGE_API_KEY).toBe('key');
    expect(() => parseIngestEnv({ DATABASE_URL: valid.DATABASE_URL })).toThrow(
      /VOYAGE_API_KEY: missing/,
    );
  });

  it('rejects a bad value without printing it', () => {
    const parse = () => parseEnv({ ...valid, DATABASE_URL: 'mysql://app:s3cret@localhost/app' });
    expect(parse).toThrow(/DATABASE_URL: must be a postgresql:\/\/ URL/);
    expect(parse).not.toThrow(/s3cret/);
  });
});
