import { MAX_SEARCH_LENGTH, OFFERS_PER_PAGE } from '@copilot/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { fetchOffers } from './api';
import { CountryPicker } from './CountryPicker';
import { useServerContext } from './Layout';
import { LoadError } from './LoadError';
import {
  NO_FILTERS,
  readFilters,
  toApiParams,
  toPageParams,
  type OfferFilters,
} from './offer-filters';
import { OfferCard } from './OfferCard';
import { useTitle } from './use-title';

const SHOWN_SKILLS = 8;

export function OffersPage() {
  useTitle('Offers');
  const server = useServerContext();
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const apiSearch = toApiParams(filters).toString();

  const { data, isError, isPlaceholderData } = useQuery({
    queryKey: ['offers', apiSearch],
    queryFn: (context) => fetchOffers(apiSearch, context),
    enabled: server.state === 'ready',
    placeholderData: keepPreviousData,
  });

  /** Any new filter starts again from the first page. */
  function change(changes: Partial<OfferFilters>) {
    setParams(toPageParams({ ...filters, page: 1, ...changes }), {
      preventScrollReset: true,
      // Without this, a ticked checkbox briefly flips back.
      flushSync: true,
    });
  }
  const pageLink = (page: number) => `?${toPageParams({ ...filters, page }).toString()}`;
  const lastPage = Math.max(1, Math.ceil((data?.total ?? 0) / OFFERS_PER_PAGE));
  const hasFilters = filters.q !== '' || filters.countries.length > 0;

  return (
    <>
      <h1>Remote developer offers</h1>
      <Filters filters={filters} onChange={change} />

      {isError && <LoadError />}
      {!data && !isError && server.state !== 'failed' && <p>Loading offers…</p>}
      {data && (
        <div aria-busy={isPlaceholderData}>
          <p role="status">
            {data.total === 0
              ? 'No offers match.'
              : `${data.total.toLocaleString('en')} ${data.total === 1 ? 'offer' : 'offers'}, newest first`}
          </p>
          {data.total === 0 && hasFilters && (
            <button type="button" onClick={() => change(NO_FILTERS)}>
              Clear filters
            </button>
          )}

          <ul className="offers">
            {data.offers.map((offer) => {
              const hidden = offer.skills.length - SHOWN_SKILLS;
              return (
                <OfferCard key={offer.id} offer={offer} countries={filters.countries}>
                  {offer.skills.length > 0 && (
                    <p className="muted">
                      {offer.skills.slice(0, SHOWN_SKILLS).join(', ')}
                      {hidden > 0 && ` and ${hidden} more`}
                    </p>
                  )}
                </OfferCard>
              );
            })}
          </ul>

          {(lastPage > 1 || filters.page > 1) && (
            <nav aria-label="Pages" className="pages">
              {filters.page > 1 && (
                <Link to={pageLink(Math.min(filters.page - 1, lastPage))}>Previous</Link>
              )}
              <span>
                Page {filters.page} of {lastPage}
              </span>
              {filters.page < lastPage && <Link to={pageLink(filters.page + 1)}>Next</Link>}
            </nav>
          )}
        </div>
      )}
    </>
  );
}

interface FiltersProps {
  filters: OfferFilters;
  onChange: (changes: Partial<OfferFilters>) => void;
}

function Filters({ filters: { q, countries }, onChange }: FiltersProps) {
  return (
    <search>
      <form
        className="search"
        onSubmit={(event) => {
          event.preventDefault();
          onChange({ q: (new FormData(event.currentTarget).get('q') as string).trim() });
        }}
      >
        <label htmlFor="q">Title, company or skill</label>
        {/* The key resets the text when the address changes, such as with the back button. */}
        <input
          key={q}
          id="q"
          name="q"
          type="search"
          defaultValue={q}
          maxLength={MAX_SEARCH_LENGTH}
        />
        <button type="submit">Search</button>
      </form>
      <CountryPicker countries={countries} onChange={(next) => onChange({ countries: next })} />
    </search>
  );
}
