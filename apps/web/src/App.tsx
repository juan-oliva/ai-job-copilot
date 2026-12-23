import { useQuery } from '@tanstack/react-query';
import { fetchHealth } from './api';

export function App() {
  const { data, isError } = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    refetchInterval: 3000,
    retry: false,
  });

  // After a failed refetch React Query keeps the old data, which would be out of date here.
  const health = isError ? undefined : data;
  const waiting = isError ? 'unknown' : 'checking…';

  return (
    <main>
      <h1>AI Job Copilot</h1>
      <ul aria-live="polite">
        <li>API: {health?.status ?? (isError ? 'unreachable' : 'checking…')}</li>
        <li>Database: {health?.db ?? waiting}</li>
        <li>Redis: {health?.redis ?? waiting}</li>
      </ul>
    </main>
  );
}
