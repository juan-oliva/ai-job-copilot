import { z } from 'zod';

export const MAX_CV_BYTES = 5 * 1024 * 1024;
export const MAX_CV_PAGES = 10;
export const MAX_CV_CHARACTERS = 30_000;

/** What the API tells about a CV. Its text is never sent back. */
export const cvSchema = z.object({
  id: z.number(),
  skills: z.array(z.string()),
  expiresAt: z.iso.datetime(),
});

export type Cv = z.infer<typeof cvSchema>;
