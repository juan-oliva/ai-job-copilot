import {
  offerIdSchema,
  offersQuerySchema,
  type Offer,
  type OfferList,
  type OffersQuery,
} from '@copilot/shared';
import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { ZodPipe } from '../errors/zod.pipe.js';
import { OffersService } from './offers.service.js';

@Controller('offers')
export class OffersController {
  constructor(@Inject(OffersService) private readonly offers: OffersService) {}

  @Get()
  list(@Query(new ZodPipe(offersQuerySchema)) query: OffersQuery): Promise<OfferList> {
    return this.offers.list(query);
  }

  @Get(':id')
  get(@Param('id', new ZodPipe(offerIdSchema)) id: number): Promise<Offer> {
    return this.offers.get(id);
  }
}
