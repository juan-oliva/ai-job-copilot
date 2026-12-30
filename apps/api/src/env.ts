import { z } from 'zod';
import { MODELS } from './llm/llm-cost.js';

const databaseEnvSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, error: 'must be a postgresql:// URL' }),
});
const ingestEnvSchema = databaseEnvSchema.extend({
  VOYAGE_API_KEY: z.string().min(1, 'must not be empty'),
  /** Tests point this at a fake server. */
  VOYAGE_URL: z.url({ protocol: /^https?$/ }).default('https://api.voyageai.com/v1'),
});
const llmEnv = {
  ANTHROPIC_API_KEY: z.string().min(1, 'must not be empty'),
  /** Tests point this at a fake server. */
  ANTHROPIC_BASE_URL: z.url({ protocol: /^https?$/ }).default('https://api.anthropic.com'),
  LLM_MODEL: z
    .enum(MODELS, { error: `must be one of ${MODELS.join(', ')}` })
    .default('claude-haiku-5-5'),
  LLM_DAILY_LIMIT_USD: z.coerce.number().min(0).default(0.5),
  LLM_MONTHLY_LIMIT_USD: z.coerce.number().min(0).default(5),
};
const llmEnvSchema = databaseEnvSchema.extend(llmEnv);
const envSchema = ingestEnvSchema.extend({
  ...llmEnv,
  REDIS_URL: z.url({ protocol: /^rediss?$/, error: 'must be a redis:// URL' }),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  RENDER_GIT_COMMIT: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;
export type LlmEnv = z.infer<typeof llmEnvSchema>;

type Source = Record<string, string | undefined>;

export function parseEnv(source: Source): Env {
  return parse(envSchema, source);
}

/** For command-line jobs, which run where there is no Redis. */
export function parseIngestEnv(source: Source) {
  return parse(ingestEnvSchema, source);
}

/** For command-line jobs that call Claude. */
export function parseLlmEnv(source: Source): LlmEnv {
  return parse(llmEnvSchema, source);
}

export function parseDatabaseEnv(source: Source) {
  return parse(databaseEnvSchema, source);
}

function parse<T>(schema: z.ZodType<T>, source: Source): T {
  const result = schema.safeParse(source);
  if (result.success) return result.data;

  const problems = result.error.issues.map((issue) => {
    const name = String(issue.path[0]);
    // Only the name and the rule are printed: values may contain passwords.
    return `  ${name}: ${source[name] === undefined ? 'missing' : issue.message}`;
  });
  throw new Error(`Invalid environment variables:\n${problems.join('\n')}\nSee .env.example.`);
}
