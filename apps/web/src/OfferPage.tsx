import type { Offer } from '@copilot/shared';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useParams } from 'react-router';
import { ApiError, fetchOffer } from './api';
import { countryNames, formatDate, formatSalary } from './format';
import { useServerContext } from './Layout';
import { LoadError } from './LoadError';
import { OfferLinks } from './OfferLinks';
import { useTitle } from './use-title';

export function OfferPage() {
  const { id = '' } = useParams();
  const server = useServerContext();
  const location = useLocation();
  const { from = '/offers' } = (location.state ?? {}) as { from?: string };

  const { data, error } = useQuery({
    queryKey: ['offer', id],
    queryFn: (context) => fetchOffer(id, context),
    enabled: server.state === 'ready',
  });
  useTitle(data?.title ?? 'Offer');

  return (
    <>
      <p>
        <Link to={from}>← {from.startsWith('/matches') ? 'Your matches' : 'All offers'}</Link>
      </p>
      {data && <OfferDetails offer={data} />}
      {!data && !error && server.state !== 'failed' && <p>Loading the offer…</p>}
      {!data && error && <OfferError error={error} />}
    </>
  );
}

function OfferError({ error }: { error: Error }) {
  const code = error instanceof ApiError ? error.code : null;
  if (code === 'OFFER_CLOSED') return <h1>This offer is no longer open</h1>;
  if (code === 'NOT_FOUND' || code === 'INVALID_INPUT') return <h1>Offer not found</h1>;
  return <LoadError />;
}

function OfferDetails({ offer }: { offer: Offer }) {
  const names = countryNames(offer.countries);
  return (
    <article>
      <h1>{offer.title}</h1>
      <p className="lead">{offer.company}</p>
      <OfferLinks offer={offer} />
      <dl>
        <dt>Where you can work</dt>
        <dd>
          {names.length === 0 && 'Anywhere'}
          {names.length > 0 && names.length <= 10 && names.join(', ')}
          {names.length > 10 && (
            <details>
              <summary>{names.length} countries</summary>
              {names.join(', ')}
            </details>
          )}
        </dd>
        <dt>Salary</dt>
        <dd>{formatSalary(offer) ?? 'Not given'}</dd>
        <dt>Skills mentioned</dt>
        <dd>{offer.skills.join(', ') || 'None recognised'}</dd>
        <dt>Posted</dt>
        <dd>
          <time dateTime={offer.publishedAt}>{formatDate(offer.publishedAt)}</time>
        </dd>
      </dl>
      <h2>Description</h2>
      <div className="description">{offer.description}</div>
      <OfferLinks offer={offer} />
    </article>
  );
}
