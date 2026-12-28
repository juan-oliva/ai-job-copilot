import type { Cv } from '@copilot/shared';
import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { SessionHash } from '../session/session.js';
import { CvFile, FileTooLarge } from './cv-file.interceptor.js';
import { CvsService } from './cvs.service.js';
import { UploadLimit } from './upload-limit.js';

@Controller('cvs')
export class CvsController {
  constructor(@Inject(CvsService) private readonly cvs: CvsService) {}

  @Post()
  @UseGuards(UploadLimit)
  @UseInterceptors(FileTooLarge, CvFile)
  upload(
    @SessionHash() session: string,
    @UploadedFile() file: { buffer: Buffer } | undefined,
  ): Promise<Cv> {
    if (!file) throw new BadRequestException('file: choose a PDF or DOCX');
    return this.cvs.save(session, file.buffer);
  }

  @Get('current')
  current(@SessionHash() session: string | null): Promise<Cv> {
    return this.cvs.current(session);
  }

  @Delete('current')
  @HttpCode(204)
  remove(@SessionHash() session: string | null): Promise<void> {
    return this.cvs.remove(session);
  }
}
