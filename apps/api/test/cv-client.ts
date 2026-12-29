import { readFileSync } from 'node:fs';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';

export const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url));

/** One visitor. Sends the cookie by hand, because supertest won't send a Secure one over HTTP. */
export function visitor(app: NestExpressApplication) {
  let cookie = '';
  const server = app.getHttpServer();
  return {
    async upload(file: Buffer, name = 'cv.pdf') {
      const response = await request(server)
        .post('/api/cvs')
        .set('Cookie', cookie)
        .attach('file', file, name);
      cookie = cookieOf(response.headers).split(';')[0]!;
      return response;
    },
    current: () => request(server).get('/api/cvs/current').set('Cookie', cookie),
    matches: (query: Record<string, string> = {}) =>
      request(server).get('/api/matches').query(query).set('Cookie', cookie),
    remove: () => request(server).delete('/api/cvs/current').set('Cookie', cookie),
  };
}

export function cookieOf(headers: Record<string, unknown>): string {
  return (headers['set-cookie'] as string[] | undefined)?.[0] ?? '';
}
