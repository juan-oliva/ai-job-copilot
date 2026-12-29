import type { Country, OfferSummary } from '@copilot/shared';
import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { formatDate, formatSalary, shortLocation } from './format';
import { OfferLinks } from './OfferLinks';

interface Props {
  offer: OfferSummary;
  countries: Country[];
  rank?: number;
  children: ReactNode;
}

export function OfferCard({ offer, countries, rank, children }: Props) {
  const { pathname, search } = useLocation();
  const salary = formatSalary(offer);
  return (
    <li>
      <h2>
        {rank !== undefined && `${rank}. `}
        <Link to={`/offers/${offer.id}`} state={{ from: pathname + search }}>
          {offer.title}
        </Link>
      </h2>
      <p>
        {offer.company} · {shortLocation(offer.countries, countries)}
        {salary && ` · ${salary}`}
      </p>
      {children}
      <p className="muted">
        Posted <time dateTime={offer.publishedAt}>{formatDate(offer.publishedAt)}</time>
      </p>
      <OfferLinks offer={offer} />
    </li>
  );
}
