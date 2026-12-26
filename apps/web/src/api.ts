import { healthSchema, type Health } from '@copilot/shared';

export async function fetchHealth({ signal }: { signal: AbortSignal }): Promise<Health> {
  const response = await fetch('/api/health', { signal });
  // A 503 also carries a health report. Render's HTML loading page fails to parse here.
  return healthSchema.parse(await response.json());
}
