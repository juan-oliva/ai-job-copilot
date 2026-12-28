import type { OfferSummary } from '@copilot/shared';

/** Himalayas' terms require both: a link back, and its own apply link unchanged. */
export function OfferLinks({ offer }: { offer: OfferSummary }) {
  return (
    <p className="offer-links">
      <a href={offer.applyUrl}>Apply</a>
      <a href={offer.sourceUrl}>View on Himalayas</a>
    </p>
  );
}
