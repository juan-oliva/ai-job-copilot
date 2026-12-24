import type { Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';

/** Starts the real app, with extra controllers for a test if needed. */
export async function createApp(controllers: Type[] = []): Promise<NestExpressApplication> {
  const module = await Test.createTestingModule({ imports: [AppModule], controllers }).compile();
  const app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  // Listening once here avoids supertest opening a new port for each request.
  return app.listen(0, '127.0.0.1').then(() => app);
}
