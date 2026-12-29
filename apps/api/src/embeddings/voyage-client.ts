import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { EMBEDDING_DIMENSIONS } from '../db/schema.js';

export const EMBEDDING_MODEL = 'voyage-4';

const answerSchema = z.object({
  data: z.array(
    z.object({ index: z.number(), embedding: z.array(z.number()).length(EMBEDDING_DIMENSIONS) }),
  ),
});

export type InputType = 'query' | 'document';

export interface Embedder {
  embed(texts: string[], inputType: InputType): Promise<number[][]>;
}

/** Its message never includes Voyage's answer, which could repeat the text of a CV. */
export class EmbeddingError extends Error {}

interface Credentials {
  VOYAGE_API_KEY: string;
  VOYAGE_URL: string;
}

interface Options {
  attempts?: number;
  timeoutMs?: number;
  retryWaitMs?: number;
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
  sleep?: (ms: number) => Promise<unknown>;
}

type Result = { embeddings: number[][] } | { problem: string; canRetry: boolean };

export class VoyageClient implements Embedder {
  private readonly options: Required<Options>;

  /** The defaults suit a visitor who is waiting for the answer. */
  constructor(
    private readonly credentials: Credentials,
    options: Options = {},
  ) {
    this.options = {
      attempts: 2,
      timeoutMs: 5000,
      retryWaitMs: 300,
      fetch: (url, init) => fetch(url, init),
      sleep: delay,
      ...options,
    };
  }

  /** Waits long enough for a limit per minute to pass. */
  static forJobs(credentials: Credentials) {
    return new VoyageClient(credentials, { attempts: 4, timeoutMs: 60_000, retryWaitMs: 15_000 });
  }

  /** Returns one embedding per text, in the same order. */
  async embed(texts: string[], inputType: InputType): Promise<number[][]> {
    const { attempts, retryWaitMs, sleep } = this.options;
    for (let attempt = 1; ; attempt++) {
      const result = await this.request(texts, inputType);
      if ('embeddings' in result) return result.embeddings;
      if (!result.canRetry || attempt === attempts) throw new EmbeddingError(result.problem);
      await sleep(retryWaitMs * attempt);
    }
  }

  private async request(texts: string[], inputType: InputType): Promise<Result> {
    const { VOYAGE_API_KEY, VOYAGE_URL } = this.credentials;
    let body: string;
    try {
      const response = await this.options.fetch(`${VOYAGE_URL}/embeddings`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${VOYAGE_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: EMBEDDING_MODEL,
          input: texts,
          input_type: inputType,
          output_dimension: EMBEDDING_DIMENSIONS,
        }),
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
      const { status } = response;
      if (status !== 200) {
        return { problem: `Voyage answered ${status}`, canRetry: status === 429 || status >= 500 };
      }
      body = await response.text();
    } catch (error) {
      return { problem: `Voyage unreachable: ${(error as Error).name}`, canRetry: true };
    }

    const embeddings = parseAnswer(body);
    if (!embeddings || embeddings.length !== texts.length) {
      return { problem: 'Voyage sent an unexpected answer', canRetry: false };
    }
    return { embeddings };
  }
}

function parseAnswer(body: string): number[][] | null {
  try {
    const { data } = answerSchema.parse(JSON.parse(body));
    return data.sort((a, b) => a.index - b.index).map(({ embedding }) => embedding);
  } catch {
    return null;
  }
}
