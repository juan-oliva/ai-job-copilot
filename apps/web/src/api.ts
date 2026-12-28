import {
  errorBodySchema,
  healthSchema,
  offerListSchema,
  offerSchema,
  type ErrorCode,
  type Health,
  type Offer,
  type OfferList,
} from '@copilot/shared';

type Context = { signal: AbortSignal };

/** An error the API explained, as opposed to a failed connection. */
export class ApiError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}

export async function fetchHealth({ signal }: Context): Promise<Health> {
  const response = await fetch('/api/health', { signal });
  // A 503 also carries a health report. Render's HTML loading page fails to parse here.
  return healthSchema.parse(await response.json());
}

export async function fetchOffers(search: string, context: Context): Promise<OfferList> {
  return offerListSchema.parse(await getJson(`/api/offers?${search}`, context));
}

export async function fetchOffer(id: string, context: Context): Promise<Offer> {
  return offerSchema.parse(await getJson(`/api/offers/${encodeURIComponent(id)}`, context));
}

async function getJson(url: string, { signal }: Context): Promise<unknown> {
  const response = await fetch(url, { signal });
  const body: unknown = await response.json();
  if (!response.ok) throw new ApiError(errorBodySchema.parse(body).code);
  return body;
}
