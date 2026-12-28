import { z } from 'zod';

export const errorCodeSchema = z.enum([
  'INVALID_INPUT',
  'NOT_FOUND',
  'OFFER_CLOSED',
  'INTERNAL_ERROR',
]);

/** The body of every error response. `requestId` finds the matching line in the logs. */
export const errorBodySchema = z.object({
  code: errorCodeSchema,
  message: z.string(),
  requestId: z.string(),
});

export type ErrorCode = z.infer<typeof errorCodeSchema>;
export type ErrorBody = z.infer<typeof errorBodySchema>;
