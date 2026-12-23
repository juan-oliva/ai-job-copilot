import { HealthService } from './health.service.js';

const up = () => Promise.resolve();
const down = () => Promise.reject(new Error('connection refused'));

function check(db: () => Promise<unknown>, redis: () => Promise<unknown>) {
  return new HealthService({ query: db } as never, { ping: redis } as never).check();
}

describe('HealthService', () => {
  it('is ok when everything is up', async () => {
    expect(await check(up, up)).toEqual({ status: 'ok', db: 'up', redis: 'up' });
  });

  it('is degraded when only Redis is down', async () => {
    expect(await check(up, down)).toEqual({ status: 'degraded', db: 'up', redis: 'down' });
  });

  it('is down when the database is down', async () => {
    expect(await check(down, up)).toEqual({ status: 'down', db: 'down', redis: 'up' });
  });
});
