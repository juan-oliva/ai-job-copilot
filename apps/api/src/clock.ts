import { Injectable } from '@nestjs/common';

/** Tests replace `now` to move through time. */
@Injectable()
export class Clock {
  now(): Date {
    return new Date();
  }
}
