import type Anthropic from '@anthropic-ai/sdk';
import { HttpStatus, Logger } from '@nestjs/common';
import { CodedException } from '../errors/coded.exception.js';
import type { Budget } from './budget.js';
import { ClaudeError, type Claude, type ClaudeRequest } from './claude-client.js';
import { costOf, highestCost, type Model } from './llm-cost.js';

export interface Call extends Omit<ClaudeRequest, 'model'> {
  purpose: 'explanation' | 'letter' | 'ping';
}

/** Every call to Claude goes through here. A visitor's goes through `VisitorCalls` first. */
export class LlmService {
  private readonly logger = new Logger('Claude');

  constructor(
    private readonly budget: Budget,
    private readonly claude: Claude,
    readonly model: Model,
  ) {}

  /** Returns only complete answers: a refusal or a cut-off answer throws. */
  async ask({ purpose, ...request }: Call): Promise<Anthropic.Message> {
    const { model } = this;
    const { system, messages, maxTokens } = request;
    const reservedCost = highestCost(model, { system, messages }, maxTokens);
    const id = await this.budget.reserve({ purpose, model, reservedCost });

    let answer: Anthropic.Message;
    try {
      answer = await this.claude.send({ ...request, model });
    } catch (error) {
      const isFree = error instanceof ClaudeError && error.isFree;
      await this.settle(id, {
        status: isFree ? 'rejected' : 'unknown',
        actualCost: isFree ? 0 : reservedCost,
      });
      throw this.failed((error as Error).message);
    }

    const { input_tokens: inputTokens, output_tokens: outputTokens } = answer.usage;
    await this.settle(id, {
      status: 'answered',
      actualCost: costOf(model, inputTokens, outputTokens),
      inputTokens,
      outputTokens,
    });
    if (answer.stop_reason !== 'end_turn') throw this.failed(`Stopped: ${answer.stop_reason}`);
    return answer;
  }

  private async settle(...[id, outcome]: Parameters<Budget['settle']>) {
    try {
      await this.budget.settle(id, outcome);
    } catch {
      this.logger.error(`Call ${id} was not settled, so its reserved cost counts as spent`);
    }
  }

  private failed(reason: string) {
    this.logger.warn(reason);
    return new CodedException(
      HttpStatus.BAD_GATEWAY,
      'LLM_FAILED',
      'Claude could not answer. Please try again.',
    );
  }
}
