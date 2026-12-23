import { z } from 'zod';

const serviceState = z.enum(['up', 'down']);

export const healthSchema = z.object({
  /** `degraded`: Redis is down but the API still works. `down`: no database. */
  status: z.enum(['ok', 'degraded', 'down']),
  db: serviceState,
  redis: serviceState,
});

export type ServiceState = z.infer<typeof serviceState>;
export type Health = z.infer<typeof healthSchema>;
