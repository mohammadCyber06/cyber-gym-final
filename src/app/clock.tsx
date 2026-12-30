import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { LoadError, Loading } from '../components/ui';
import { supabase } from '../lib/supabase';
import { useLoad } from '../lib/useLoad';

export interface Clock {
  today: string;
  simulated: boolean;
}

const Context = createContext<Clock | null>(null);

async function load(): Promise<Clock> {
  const { data, error } = await supabase.rpc('app_clock');
  if (error) throw error;
  return data as Clock;
}

/** The effective Amman date comes from the server, refreshed on navigation and focus. */
export function ClockProvider({ children }: { children: ReactNode }) {
  const { key } = useLocation();
  const { data, error, reload } = useLoad(load, 'clock');
  useEffect(() => {
    void reload();
  }, [key, reload]);
  if (!data) return error ? <LoadError retry={reload} /> : <Loading />;
  return <Context.Provider value={data}>{children}</Context.Provider>;
}

export function useClock() {
  const value = useContext(Context);
  if (!value) throw new Error('ClockProvider missing');
  return value;
}
