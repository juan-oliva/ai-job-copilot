import { z } from 'zod';

const serviceState = z.enum(['up', 'down']);

export const healthSchema = z.object({
  status: z.enum(['ok', 'degraded', 'down']),
  db: serviceState,
  redis: serviceState,
  commit: z.string().nullable(),
});

export type ServiceState = z.infer<typeof serviceState>;
export type Health = z.infer<typeof healthSchema>;
