import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '@/api/client';

/** Minimal data hook: loading / error / data / reload. Errors are surfaced, never swallowed into fake data. */
export function useApi<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | Error | null>(null);
  const [loading, setLoading] = useState(true);
  const alive = useRef(true);
  const loader = useRef(load); loader.current = load;

  const reload = useCallback(async () => {
    setLoading(true);
    try { const d = await loader.current(); if (alive.current) { setData(d); setError(null); } }
    catch (e) { if (alive.current) setError(e as Error); }
    finally { if (alive.current) setLoading(false); }
  }, []);

  useEffect(() => { alive.current = true; reload(); return () => { alive.current = false; }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, error, loading, reload, setData };
}
