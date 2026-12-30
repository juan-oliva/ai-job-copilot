import { z } from 'zod';

export const statusSchema = z.object({
  model: z.string(),
  claudeAvailable: z.boolean(),
});

export type Status = z.infer<typeof statusSchema>;
