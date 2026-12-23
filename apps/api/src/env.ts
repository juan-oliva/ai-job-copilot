import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, error: 'must be a postgresql:// URL' }),
  REDIS_URL: z.url({ protocol: /^rediss?$/, error: 'must be a redis:// URL' }),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
});

export type Env = z.infer<typeof envSchema>;

/** Reads the environment, or throws one error naming every variable that needs fixing. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;

  const problems = result.error.issues.map((issue) => {
    const name = String(issue.path[0]);
    // Only the name and the rule are printed: values may contain passwords.
    return `  ${name}: ${source[name] === undefined ? 'missing' : issue.message}`;
  });
  throw new Error(`Invalid environment variables:\n${problems.join('\n')}\nSee .env.example.`);
}
