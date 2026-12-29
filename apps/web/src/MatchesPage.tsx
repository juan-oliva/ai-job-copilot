import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { ApiError, fetchMatches } from './api';
import { CountryPicker } from './CountryPicker';
import { useServerContext } from './Layout';
import { LoadError } from './LoadError';
import { NO_FILTERS, readCountries, toApiParams, toPageParams } from './offer-filters';
import { OfferCard } from './OfferCard';
import { useTitle } from './use-title';

export function MatchesPage() {
  useTitle('Your matches');
  const server = useServerContext();
  const [params, setParams] = useSearchParams();
  const countries = readCountries(params.get('country'));
  const search = toApiParams({ ...NO_FILTERS, countries }).toString();

  const { data, error, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey: ['matches', search],
    queryFn: (context) => fetchMatches(search, context),
    enabled: server.state === 'ready',
    placeholderData: keepPreviousData,
  });
  const code = error instanceof ApiError ? error.code : null;
  // An expired CV must hide the matches made from it.
  const matches = error ? undefined : data?.matches;

  if (code === 'CV_NOT_FOUND') {
    return (
      <>
        <h1>Your best matches</h1>
        <p>Upload your CV first, and the offers that fit it best will appear here.</p>
        <Link to="/cv" className="button">
          Upload your CV
        </Link>
      </>
    );
  }
  return (
    <>
      <h1>Your best matches</h1>
      <p>Ranked by how close each offer’s text is in meaning to your CV.</p>
      <CountryPicker
        countries={countries}
        onChange={(next) =>
          setParams(toPageParams({ ...NO_FILTERS, countries: next }), {
            preventScrollReset: true,
            // Without this, a ticked checkbox briefly flips back.
            flushSync: true,
          })
        }
      />

      {code === 'EMBEDDINGS_FAILED' && (
        <div className="notice" role="alert">
          <p>{error?.message}</p>
          <button type="button" onClick={() => void refetch()} disabled={isFetching}>
            Try again
          </button>
        </div>
      )}
      {error && code !== 'EMBEDDINGS_FAILED' && <LoadError what="Your matches" />}
      {!matches && !error && server.state !== 'failed' && <p>Finding your best matches…</p>}
      {matches && (
        <div aria-busy={isPlaceholderData}>
          <p role="status">
            {matches.length === 0
              ? 'No open offers for these countries. Try adding another one.'
              : `${matches.length} ${matches.length === 1 ? 'offer' : 'offers'}, best match first`}
          </p>
          <ol className="offers">
            {matches.map((match, index) => (
              <OfferCard key={match.id} offer={match} countries={countries} rank={index + 1}>
                <p className="muted">
                  {match.matchingSkills.length > 0
                    ? `Matching skills: ${match.matchingSkills.join(', ')}`
                    : 'No skills in common that we recognise'}
                </p>
              </OfferCard>
            ))}
          </ol>
        </div>
      )}
    </>
  );
}
