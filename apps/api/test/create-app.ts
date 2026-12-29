import type { Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from '../src/app.module.js';
import { VoyageClient } from '../src/embeddings/voyage-client.js';
import { configureApp } from '../src/configure-app.js';
import { FakeEmbedder } from './fake-embedder.js';

/** Starts the real app with a fake Voyage, and extra controllers for a test if needed. */
export async function createApp(controllers: Type[] = []): Promise<NestExpressApplication> {
  const module = await Test.createTestingModule({ imports: [AppModule], controllers })
    .overrideProvider(VoyageClient)
    .useValue(new FakeEmbedder())
    .compile();
  const app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  // Listening once here avoids supertest opening a new port for each request.
  return app.listen(0, '127.0.0.1').then(() => app);
}

export const fakeEmbedderOf = (app: NestExpressApplication) =>
  app.get<unknown>(VoyageClient) as FakeEmbedder;
