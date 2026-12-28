import { Link } from 'react-router';
import { useTitle } from './use-title';

export function NotFoundPage() {
  useTitle('Page not found');
  return (
    <>
      <h1>Page not found</h1>
      <p>
        <Link to="/offers">Browse offers</Link>
      </p>
    </>
  );
}
