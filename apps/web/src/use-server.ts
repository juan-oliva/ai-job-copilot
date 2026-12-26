import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { fetchHealth } from './api';

const POLL_MS = 3000;
const WAKING_AFTER_MS = 1000;
const GIVE_UP_AFTER_MS = 120_000;

type Wait = 'checking' | 'waking' | 'failed';

export function useServer() {
  const [attempt, setAttempt] = useState(0);
  const [wait, setWait] = useState<Wait>('checking');

  const { data: health } = useQuery({
    // A new key per attempt drops a request that is still hanging.
    queryKey: ['health', attempt],
    queryFn: fetchHealth,
    enabled: wait !== 'failed',
    retry: false,
    staleTime: Infinity,
    refetchInterval: ({ state }) => (isReady(state.data) ? false : POLL_MS),
    refetchIntervalInBackground: true,
  });
  const ready = isReady(health);

  useEffect(() => {
    if (ready) return;
    const waking = setTimeout(() => setWait('waking'), WAKING_AFTER_MS);
    const failed = setTimeout(() => setWait('failed'), GIVE_UP_AFTER_MS);
    return () => {
      clearTimeout(waking);
      clearTimeout(failed);
    };
  }, [attempt, ready]);

  function retry() {
    setWait('checking');
    setAttempt(attempt + 1);
  }

  return { state: ready ? ('ready' as const) : wait, health, retry };
}

function isReady(health: { status: string } | undefined) {
  return health !== undefined && health.status !== 'down';
}
