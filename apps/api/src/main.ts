import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';
import { parseEnv, type Env } from './env.js';

function readEnvOrExit(): Env {
  try {
    return parseEnv(process.env);
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }
}

const env = readEnvOrExit();
const app = await NestFactory.create(AppModule);
configureApp(app);
await app.listen(env.PORT);
