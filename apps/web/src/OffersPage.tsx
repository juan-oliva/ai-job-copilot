import { COUNTRIES, MAX_SEARCH_LENGTH, OFFERS_PER_PAGE, type Country } from '@copilot/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useLocation, useSearchParams } from 'react-router';
import { fetchOffers } from './api';
import { countryName, countryNames, formatDate, formatSalary, shortLocation } from './format';
import { useServerContext } from './Layout';
import { LoadError } from './LoadError';
import {
  NO_FILTERS,
  readFilters,
  toApiParams,
  toPageParams,
  type OfferFilters,
} from './offer-filters';
import { OfferLinks } from './OfferLinks';
import { useTitle } from './use-title';

const SHOWN_SKILLS = 8;
const countryOptions = [...COUNTRIES].sort((a, b) => countryName(a).localeCompare(countryName(b)));

export function OffersPage() {
  useTitle('Offers');
  const server = useServerContext();
  const { search } = useLocation();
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
              const salary = formatSalary(offer);
              const hidden = offer.skills.length - SHOWN_SKILLS;
              return (
                <li key={offer.id}>
                  <h2>
                    <Link to={`/offers/${offer.id}`} state={{ search }}>
                      {offer.title}
                    </Link>
                  </h2>
                  <p>
                    {offer.company} · {shortLocation(offer.countries, filters.countries)}
                    {salary && ` · ${salary}`}
                  </p>
                  {offer.skills.length > 0 && (
                    <p className="muted">
                      {offer.skills.slice(0, SHOWN_SKILLS).join(', ')}
                      {hidden > 0 && ` and ${hidden} more`}
                    </p>
                  )}
                  <p className="muted">
                    Posted <time dateTime={offer.publishedAt}>{formatDate(offer.publishedAt)}</time>
                  </p>
                  <OfferLinks offer={offer} />
                </li>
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
  function toggle(country: Country) {
    onChange({
      countries: countries.includes(country)
        ? countries.filter((code) => code !== country)
        : [...countries, country],
    });
  }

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
      <details>
        <summary>
          Where you can work: {countryNames(countries).join(', ') || 'all countries'}
        </summary>
        <fieldset>
          <legend>Tick none to see all countries.</legend>
          {countryOptions.map((code) => (
            <label key={code}>
              <input
                type="checkbox"
                checked={countries.includes(code)}
                onChange={() => toggle(code)}
              />
              {countryName(code)}
            </label>
          ))}
        </fieldset>
      </details>
    </search>
  );
}
