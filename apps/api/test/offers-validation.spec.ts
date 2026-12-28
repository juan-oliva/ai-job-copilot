import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createApp } from './create-app.js';

let app: NestExpressApplication;
beforeAll(async () => {
  app = await createApp();
});
afterAll(() => app.close());

describe('invalid offer requests', () => {
  it.each([
    ['an unknown country', '?country=XX', /^country/],
    ['a country outside the target regions', '?country=GB', /^country/],
    ['a lowercase country', '?country=es', /^country/],
    ['one bad country among good ones', '?country=ES,XX', /^country/],
    ['an empty country', '?country=', /^country/],
    ['a repeated parameter', '?country=ES&country=DE', /^country/],
    ['page zero', '?page=0', /^page/],
    ['a page that is not a number', '?page=two', /^page/],
    ['a search that is too long', `?q=${'x'.repeat(101)}`, /^q/],
    ['a null character', '?q=a%00b', /^q/],
    ['an ID that is not a number', '/abc', /./],
    ['an ID too large for the database', '/2147483648', /./],
  ])('returns 400 for %s', async (_name, path, message) => {
    const response = await request(app.getHttpServer()).get(`/api/offers${path}`);
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      code: 'INVALID_INPUT',
      message: expect.stringMatching(message) as string,
    });
  });
});
