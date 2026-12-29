import { z } from 'zod';
import { countryListSchema } from './country.js';
import { offerSummarySchema } from './offer.js';

export const matchesQuerySchema = z.object({
  country: countryListSchema,
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export const matchSchema = offerSummarySchema.extend({
  /** Cosine similarity. Good for ordering, but not a percentage of fit. */
  score: z.number(),
  /** Skills that both the CV and the offer mention. */
  matchingSkills: z.array(z.string()),
});

export const matchListSchema = z.object({ matches: z.array(matchSchema) });

export type MatchesQuery = z.infer<typeof matchesQuerySchema>;
export type Match = z.infer<typeof matchSchema>;
export type MatchList = z.infer<typeof matchListSchema>;
