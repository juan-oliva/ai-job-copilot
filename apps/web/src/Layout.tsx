import { Link, NavLink, Outlet, ScrollRestoration, useOutletContext } from 'react-router';
import { useServer } from './use-server';

type Server = ReturnType<typeof useServer>;

/** Pages ask for data only when the server is ready, so the layout alone handles a slow start. */
export const useServerContext = () => useOutletContext<Server>();

export function Layout() {
  const server = useServer();
  const { state, health, retry } = server;
  const unknown = state === 'failed' ? 'unknown' : 'checking…';

  return (
    <>
      <header>
        <nav aria-label="Main">
          <Link to="/" className="brand">
            AI Job Copilot
          </Link>
          <NavLink to="/matches">Matches</NavLink>
          <NavLink to="/offers">Offers</NavLink>
          <NavLink to="/cv">Your CV</NavLink>
        </nav>
      </header>

      <main>
        <div role="status">
          {state === 'waking' && (
            <p className="notice">
              <strong>Waking up the server.</strong> It sleeps when nobody is using it, so this can
              take about a minute.
            </p>
          )}
        </div>
        {state === 'failed' && (
          <div className="notice" role="alert">
            <p>
              <strong>The server isn’t responding.</strong> Please try again in a moment.
            </p>
            <button type="button" onClick={retry}>
              Try again
            </button>
          </div>
        )}
        <Outlet context={server} />
      </main>

      <footer>
        <ul>
          <li>API: {health?.status ?? (state === 'failed' ? 'unreachable' : 'checking…')}</li>
          <li>Database: {health?.db ?? unknown}</li>
          <li>Redis: {health?.redis ?? unknown}</li>
        </ul>
      </footer>
      <ScrollRestoration />
    </>
  );
}
