import { MAX_CV_BYTES } from '@copilot/shared';
import {
  HttpStatus,
  PayloadTooLargeException,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { catchError, throwError } from 'rxjs';
import { CodedException } from '../errors/coded.exception.js';

/** Without a storage option, multer keeps the file in memory and never writes it to disk. */
export const CvFile = FileInterceptor('file', {
  limits: { fileSize: MAX_CV_BYTES, files: 1, fields: 0 },
});

export class FileTooLarge implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler) {
    return next.handle().pipe(
      catchError((error: unknown) =>
        throwError(() =>
          // Not a CodedException, which is raised later for a CV that is too long.
          error instanceof PayloadTooLargeException
            ? new CodedException(
                HttpStatus.PAYLOAD_TOO_LARGE,
                'FILE_TOO_LARGE',
                `This file is too large. The limit is ${MAX_CV_BYTES / 1024 / 1024} MB.`,
              )
            : error,
        ),
      ),
    );
  }
}
