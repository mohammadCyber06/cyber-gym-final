import { useCallback, useEffect, useRef, useState } from 'react';

export interface Loaded<T> {
  data: T | undefined;
  error: boolean;
  loading: boolean;
  reload: () => Promise<void>;
}

/** Fetches from the server on mount, on window focus and on reconnect. Keeps the last data while refreshing. */
export function useLoad<T>(load: () => Promise<T>, key: string): Loaded<T> {
  const [state, setState] = useState<{ key: string; data?: T; error: boolean; loading: boolean }>({
    key,
    error: false,
    loading: true,
  });
  const fn = useRef(load);
  const current = useRef(key);
  const seq = useRef(0);
  useEffect(() => {
    fn.current = load;
    current.current = key;
  });

  const reload = useCallback(async () => {
    const mine = ++seq.current;
    const forKey = current.current;
    try {
      const data = await fn.current();
      if (mine === seq.current) setState({ key: forKey, data, error: false, loading: false });
    } catch {
      if (mine === seq.current) {
        setState((s) => ({ key: forKey, data: s.key === forKey ? s.data : undefined, error: true, loading: false }));
      }
    }
  }, []);

  useEffect(() => {
    void reload();
    const again = () => void reload();
    window.addEventListener('focus', again);
    window.addEventListener('online', again);
    return () => {
      window.removeEventListener('focus', again);
      window.removeEventListener('online', again);
    };
  }, [reload, key]);

  const fresh = state.key === key;
  return {
    data: fresh ? state.data : undefined,
    error: fresh && state.error,
    loading: !fresh || state.loading,
    reload,
  };
}
