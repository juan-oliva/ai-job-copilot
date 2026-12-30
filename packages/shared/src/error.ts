import { z } from 'zod';

export const errorCodeSchema = z.enum([
  'INVALID_INPUT',
  'NOT_FOUND',
  'CV_NOT_FOUND',
  'OFFER_CLOSED',
  'FILE_TOO_LARGE',
  'CV_TOO_LONG',
  'UNSUPPORTED_FILE',
  'CV_NO_TEXT',
  'CV_ENCRYPTED',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
  'EMBEDDINGS_FAILED',
  'LLM_FAILED',
  'LLM_BUDGET_REACHED',
]);

/** The body of every error response. `requestId` finds the matching line in the logs. */
export const errorBodySchema = z.object({
  code: errorCodeSchema,
  message: z.string(),
  requestId: z.string(),
});

export type ErrorCode = z.infer<typeof errorCodeSchema>;
export type ErrorBody = z.infer<typeof errorBodySchema>;
