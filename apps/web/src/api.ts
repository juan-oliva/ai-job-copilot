import {
  cvSchema,
  errorBodySchema,
  healthSchema,
  matchListSchema,
  offerListSchema,
  offerSchema,
  type Cv,
  type ErrorCode,
  type Health,
  type MatchList,
  type Offer,
  type OfferList,
} from '@copilot/shared';

type Context = { signal: AbortSignal };

/** An error the API explained, as opposed to a failed connection. */
export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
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

export async function fetchMatches(search: string, context: Context): Promise<MatchList> {
  return matchListSchema.parse(await getJson(`/api/matches?${search}`, context));
}

/** Null means that this visitor has no CV, or that it has expired. */
export async function fetchCv(context: Context): Promise<Cv | null> {
  try {
    return cvSchema.parse(await getJson('/api/cvs/current', context));
  } catch (error) {
    if (error instanceof ApiError && error.code === 'CV_NOT_FOUND') return null;
    throw error;
  }
}

export async function uploadCv(file: File): Promise<Cv> {
  const body = new FormData();
  body.append('file', file);
  return cvSchema.parse(await getJson('/api/cvs', { method: 'POST', body }));
}

export async function deleteCv(): Promise<void> {
  const response = await fetch('/api/cvs/current', { method: 'DELETE' });
  if (response.ok) return;
  const error = await toError(response);
  // Already gone, for example deleted in another tab.
  if (error.code !== 'CV_NOT_FOUND') throw error;
}

async function getJson(url: string, options: RequestInit): Promise<unknown> {
  const response = await fetch(url, options);
  if (!response.ok) throw await toError(response);
  return response.json();
}

async function toError(response: Response): Promise<ApiError> {
  const { code, message } = errorBodySchema.parse(await response.json());
  return new ApiError(code, message);
}
