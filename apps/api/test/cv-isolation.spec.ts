import type { NestExpressApplication } from '@nestjs/platform-express';
import { createApp } from './create-app.js';
import { fixture, visitor } from './cv-client.js';

let app: NestExpressApplication;
beforeAll(async () => {
  app = await createApp();
});
afterAll(() => app.close());

describe('the CV of another session', () => {
  it.each([
    ['a visitor with a session of their own', true],
    ['a visitor without a session', false],
  ])('cannot be read or deleted by %s', async (_name, hasSession) => {
    const ana = visitor(app);
    const uploaded = await ana.upload(fixture('cv.pdf'));
    expect(uploaded.status).toBe(201);

    const other = visitor(app);
    // A rejected upload starts a session without saving a CV.
    if (hasSession) expect((await other.upload(fixture('scanned.pdf'))).status).toBe(422);
    for (const response of [await other.current(), await other.remove()]) {
      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ code: 'CV_NOT_FOUND' });
    }

    expect((await ana.current()).body).toEqual(uploaded.body);
    expect((await ana.remove()).status).toBe(204);
    expect((await ana.current()).status).toBe(404);
  });
});
