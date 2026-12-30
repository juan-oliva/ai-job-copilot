import type { Status } from '@copilot/shared';
import { Controller, Get, Inject } from '@nestjs/common';
import { Budget } from './budget.js';
import { LlmService } from './llm.service.js';

@Controller('status')
export class StatusController {
  constructor(
    @Inject(Budget) private readonly budget: Budget,
    @Inject(LlmService) private readonly llm: LlmService,
  ) {}

  @Get()
  async get(): Promise<Status> {
    return { model: this.llm.model, claudeAvailable: await this.budget.isAvailable() };
  }
}
