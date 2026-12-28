import { z } from 'zod';
import { countrySchema } from './country.js';

export const OFFERS_PER_PAGE = 20;
export const MAX_SEARCH_LENGTH = 100;

const MAX_POSTGRES_INTEGER = 2_147_483_647;
export const offerIdSchema = z.coerce.number().int().min(1).max(MAX_POSTGRES_INTEGER);

export const offersQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(MAX_SEARCH_LENGTH)
    // Postgres text can't hold null characters.
    .refine((text) => !text.includes('\0'), 'must not contain null characters')
    .default(''),
  /** Comma-separated codes, such as `ES,DE`. Left out means every country. */
  country: z
    .string()
    .transform((codes) => codes.split(','))
    .pipe(z.array(countrySchema))
    .transform((codes) => [...new Set(codes)].sort())
    .default([]),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

export const offerSummarySchema = z.object({
  id: z.number(),
  title: z.string(),
  company: z.string(),
  /** Any ISO country codes, not only the ones to filter by. Empty means open everywhere. */
  countries: z.array(z.string()),
  skills: z.array(z.string()),
  salaryMin: z.number().nullable(),
  salaryMax: z.number().nullable(),
  salaryCurrency: z.string().nullable(),
  salaryPeriod: z.enum(['hourly', 'weekly', 'fortnightly', 'monthly', 'annual']).nullable(),
  sourceUrl: z.string(),
  applyUrl: z.string(),
  publishedAt: z.iso.datetime(),
});

export const offerSchema = offerSummarySchema.extend({ description: z.string() });

export const offerListSchema = z.object({
  offers: z.array(offerSummarySchema),
  total: z.number(),
});

export type OffersQuery = z.infer<typeof offersQuerySchema>;
export type OfferSummary = z.infer<typeof offerSummarySchema>;
export type Offer = z.infer<typeof offerSchema>;
export type OfferList = z.infer<typeof offerListSchema>;
