import { setTimeout as delay } from 'node:timers/promises';
import type Anthropic from '@anthropic-ai/sdk';
import type { Claude, ClaudeRequest } from '../src/llm/claude-client.js';

export class FakeClaude implements Claude {
  requests: ClaudeRequest[] = [];
  error: Error | null = null;
  stopReason: Anthropic.StopReason = 'end_turn';
  usage = { input_tokens: 1000, output_tokens: 500 };
  delayMs = 0;

  async send(request: ClaudeRequest): Promise<Anthropic.Message> {
    this.requests.push(request);
    await delay(this.delayMs);
    if (this.error) throw this.error;
    return {
      content: [{ type: 'text', text: 'Hello', citations: null }],
      stop_reason: this.stopReason,
      usage: this.usage,
    } as Anthropic.Message;
  }
}
