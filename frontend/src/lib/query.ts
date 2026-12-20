import { useCallback, useEffect, useRef, useState } from 'react';
import type { AsyncStatus } from '../types/api';
import { ApiRequestError } from './api';

type UseAsyncResourceOptions = {
  /** When false, the resource is not fetched. Defaults to true. */
  enabled?: boolean;
};

type UseAsyncResourceResult<T> = {
  data: T | undefined;
  status: AsyncStatus;
  error: string | null;
  reload: () => void;
  setData: (value: T | undefined | ((current: T | undefined) => T | undefined)) => void;
};

function toMessage(error: unknown): string {
  if (error instanceof ApiRequestError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}

/** Generic load/error/reload hook for feature pages. */
export function useAsyncResource<T>(
  loader: () => Promise<T>,
  deps: unknown[],
  options: UseAsyncResourceOptions = {}
): UseAsyncResourceResult<T> {
  const { enabled = true } = options;
  const [data, setData] = useState<T | undefined>(undefined);
  const [status, setStatus] = useState<AsyncStatus>(enabled ? 'loading' : 'idle');
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const depsKey = JSON.stringify(deps);

  useEffect(() => {
    if (!enabled) {
      setStatus('idle');
      return;
    }

    let cancelled = false;
    setStatus('loading');
    setError(null);

    void loaderRef
      .current()
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(toMessage(err));
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, reloadKey, depsKey]);

  const reload = useCallback(() => {
    setReloadKey((value) => value + 1);
  }, []);

  return { data, status, error, reload, setData };
}
