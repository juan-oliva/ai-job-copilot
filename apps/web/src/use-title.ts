import { useEffect } from 'react';

const SITE = 'AI Job Copilot';

export function useTitle(page?: string) {
  useEffect(() => {
    document.title = page ? `${page} · ${SITE}` : SITE;
  }, [page]);
}
