import { createServer, type AddressInfo, type Socket } from 'node:net';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createApp } from './create-app.js';

const realUrl = process.env.DATABASE_URL;
let app: NestExpressApplication | undefined;

async function getHealth(databaseUrl = realUrl) {
  process.env.DATABASE_URL = databaseUrl;
  app = await createApp();
  const start = performance.now();
  const response = await request(app.getHttpServer()).get('/api/health');
  return { response, ms: performance.now() - start };
}

afterEach(async () => {
  process.env.DATABASE_URL = realUrl;
  delete process.env.RENDER_GIT_COMMIT;
  await app?.close();
  app = undefined;
});

describe('GET /health', () => {
  it('returns 200 when the database is up', async () => {
    const { response } = await getHealth();
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ db: 'up', commit: null });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('returns the deployed commit', async () => {
    process.env.RENDER_GIT_COMMIT = 'abc123';
    const { response } = await getHealth();
    expect(response.body).toMatchObject({ commit: 'abc123' });
  });

  it('returns 503 when the database refuses connections', async () => {
    // Nothing listens on port 1.
    const { response, ms } = await getHealth('postgresql://app:app@127.0.0.1:1/app');
    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({ status: 'down', db: 'down' });
    expect(ms).toBeLessThan(5000);
  });

  it('returns 503 within 5 seconds when the database accepts connections but never answers', async () => {
    const sockets: Socket[] = [];
    const silent = createServer((socket) => sockets.push(socket));
    await new Promise<void>((resolve) => silent.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = silent.address() as AddressInfo;
      const { response, ms } = await getHealth(`postgresql://app:app@127.0.0.1:${port}/app`);
      expect(response.status).toBe(503);
      expect(response.body).toMatchObject({ status: 'down', db: 'down' });
      expect(ms).toBeLessThan(5000);
    } finally {
      sockets.forEach((socket) => socket.destroy());
      silent.close();
    }
  });
});
