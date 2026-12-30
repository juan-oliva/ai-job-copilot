import { createHash } from 'node:crypto';
import type Anthropic from '@anthropic-ai/sdk';
import { createParamDecorator, Inject, Injectable, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { DailyLimit } from '../limits/daily-limit.js';
import { LlmService, type Call } from './llm.service.js';

const MAX_PER_SESSION = { explanation: 10, letter: 2 };
const MAX_PER_IP = 20;

export interface Visitor {
  session: string;
  ipHash: string;
}

type VisitorCall = Call & { purpose: keyof typeof MAX_PER_SESSION };

/** Calls Claude for a visitor, within the daily limits of their session and IP address. */
@Injectable()
export class VisitorCalls {
  constructor(
    @Inject(DailyLimit) private readonly limit: DailyLimit,
    @Inject(LlmService) private readonly llm: LlmService,
  ) {}

  async ask({ session, ipHash }: Visitor, call: VisitorCall): Promise<Anthropic.Message> {
    const { purpose } = call;
    const maximum = MAX_PER_SESSION[purpose];
    await this.limit.use(
      `${purpose}s:${session}`,
      maximum,
      `You can ask for ${maximum} ${purpose}s a day.`,
    );
    await this.limit.use(
      `llm-ip:${ipHash}`,
      MAX_PER_IP,
      `Your network can ask for ${MAX_PER_IP} explanations and letters a day.`,
    );
    return this.llm.ask(call);
  }
}

/** Vercel sets this header itself. Someone calling Render directly can fake it. */
export const IpHash = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const request = context.switchToHttp().getRequest<Request>();
  const ip = request.get('x-vercel-forwarded-for') ?? request.ip ?? '';
  return createHash('sha256').update(ip).digest('hex');
});
