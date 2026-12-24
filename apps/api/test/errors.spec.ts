import { errorBodySchema } from '@copilot/shared';
import { Controller, Get, Query } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request, { type Response } from 'supertest';
import { z } from 'zod';
import { ZodPipe } from '../src/errors/zod.pipe.js';
import { createApp } from './create-app.js';

const querySchema = z.object({ page: z.coerce.number().int().min(1) });

/** No real route takes input yet, so the tests bring their own. */
@Controller('probe')
class ProbeController {
  @Get('input')
  input(@Query(new ZodPipe(querySchema)) query: z.infer<typeof querySchema>) {
    return query;
  }

  @Get('crash')
  crash() {
    throw new Error('password=s3cret');
  }
}

let app: NestExpressApplication;
beforeAll(async () => {
  app = await createApp([ProbeController]);
});
afterAll(() => app.close());

const api = () => request(app.getHttpServer());

function expectError(response: Response, status: number, code: string) {
  expect(response.status).toBe(status);
  const body = errorBodySchema.strict().parse(response.body);
  expect(body.code).toBe(code);
  expect(body.requestId).toBe(response.headers['x-request-id']);
  return body;
}

describe('errors', () => {
  it('returns NOT_FOUND for an unknown route', async () => {
    expectError(await api().get('/api/nope'), 404, 'NOT_FOUND');
  });

  it('returns INVALID_INPUT and names the bad parameter', async () => {
    const body = expectError(await api().get('/api/probe/input?page=0'), 400, 'INVALID_INPUT');
    expect(body.message).toMatch(/^page: /);
  });

  it('passes valid input on, converted by the schema', async () => {
    const response = await api().get('/api/probe/input?page=2');
    expect(response.body).toEqual({ page: 2 });
  });

  it('returns INVALID_INPUT for malformed JSON', async () => {
    const response = await api().post('/api/nope').type('json').send('{"broken":');
    expectError(response, 400, 'INVALID_INPUT');
  });

  it('keeps the status of a body that is too large', async () => {
    const response = await api()
      .post('/api/nope')
      .send({ text: 'x'.repeat(200_000) });
    expectError(response, 413, 'INVALID_INPUT');
  });

  it('hides the details of an unexpected error', async () => {
    const response = await api().get('/api/probe/crash');
    expectError(response, 500, 'INTERNAL_ERROR');
    expect(response.text).not.toContain('s3cret');
  });

  it('gives every request its own ID', async () => {
    const [first, second] = await Promise.all([api().get('/api/nope'), api().get('/api/nope')]);
    expect(first.headers['x-request-id']).not.toBe(second.headers['x-request-id']);
  });
});
