import { healthSchema, type Health } from '@copilot/shared';

export async function fetchHealth({ signal }: { signal: AbortSignal }): Promise<Health> {
  const response = await fetch('/api/health', { signal });
  // A 503 also carries a health report, so the body is read whatever the HTTP status.
  return healthSchema.parse(await response.json());
}
