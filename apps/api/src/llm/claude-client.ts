import Anthropic, { APIError, type ClientOptions } from '@anthropic-ai/sdk';
import type { LlmEnv } from '../env.js';
import type { Model } from './llm-cost.js';

/** Vercel gives up on a request after 120 seconds. */
const TIMEOUT_MS = 60_000;

export interface ClaudeRequest {
  model: Model;
  maxTokens: number;
  effort: 'low' | 'medium';
  system?: string;
  messages: Anthropic.MessageParam[];
}

export interface Claude {
  send(request: ClaudeRequest): Promise<Anthropic.Message>;
}

/** Its message never includes Claude's own, which could repeat the text of a CV. */
export class ClaudeError extends Error {
  constructor(
    message: string,
    /** False when Claude may have done the work, and so may charge for it. */
    readonly isFree: boolean,
  ) {
    super(message);
  }
}

export class ClaudeClient implements Claude {
  private readonly anthropic: Anthropic;

  constructor(
    env: Pick<LlmEnv, 'ANTHROPIC_API_KEY' | 'ANTHROPIC_BASE_URL'>,
    options: Pick<ClientOptions, 'fetch' | 'timeout'> = {},
  ) {
    this.anthropic = new Anthropic({
      apiKey: env.ANTHROPIC_API_KEY,
      baseURL: env.ANTHROPIC_BASE_URL,
      timeout: TIMEOUT_MS,
      // Every attempt can be charged, and the budget reserves the cost of only one.
      maxRetries: 0,
      ...options,
    });
  }

  async send({ model, maxTokens, effort, system, messages }: ClaudeRequest) {
    try {
      return await this.anthropic.messages.create({
        model,
        max_tokens: maxTokens,
        output_config: { effort },
        messages,
        ...(system !== undefined && { system }),
      });
    } catch (error) {
      throw toClaudeError(error);
    }
  }
}

function toClaudeError(error: unknown): ClaudeError {
  if (!(error instanceof APIError) || error.status === undefined) {
    return new ClaudeError(`No answer from Claude: ${(error as Error).constructor.name}`, false);
  }
  const { status, type, requestID } = error as APIError<number>;
  // 408 and 499 mean that the request was cut off, perhaps after the work was done.
  const isRejected = status >= 400 && status < 500 && status !== 408 && status !== 499;
  const isOverloaded = status === 529;
  return new ClaudeError(
    `Claude answered ${status} ${type ?? ''} (request ${requestID ?? 'unknown'})`,
    isRejected || isOverloaded,
  );
}
