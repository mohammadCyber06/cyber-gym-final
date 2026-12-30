import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Member } from '../lib/data';
import { clearOps } from '../lib/operations';
import { supabase } from '../lib/supabase';

export type Role = 'reception' | 'member';
export type AuthState =
  | { status: 'loading' }
  | { status: 'out' }
  | { status: 'error' }
  | { status: 'in'; userId: string; email: string; role: Role; member: Member | null };

interface AuthApi {
  state: AuthState;
  signIn: (email: string, password: string) => Promise<{ role: Role; member: Member | null }>;
  signOut: () => Promise<void>;
  retry: () => void;
}

const Context = createContext<AuthApi | null>(null);

/** The role always comes from the trusted profiles table, never from the chosen login tab. */
async function identify(userId: string) {
  const profile = await supabase.from('profiles').select('role').eq('user_id', userId).maybeSingle();
  if (profile.error) throw profile.error;
  const role = (profile.data?.role ?? null) as Role | null;
  if (!role) return null;
  let member: Member | null = null;
  if (role === 'member') {
    const res = await supabase.from('members').select('*').eq('auth_user_id', userId).maybeSingle();
    if (res.error) throw res.error;
    member = res.data as Member | null;
    if (!member) return null;
  }
  return { role, member };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const known = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    const resolve = async (userId: string, email: string) => {
      try {
        const who = await identify(userId);
        if (!alive) return;
        if (!who) {
          await supabase.auth.signOut({ scope: 'local' });
          return;
        }
        known.current = userId;
        setState({ status: 'in', userId, email, ...who });
      } catch {
        if (alive) setState({ status: 'error' });
      }
    };
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // Supabase forbids calling the client from inside this callback.
      setTimeout(() => {
        if (!alive) return;
        if (!session) {
          known.current = null;
          setState({ status: 'out' });
        } else if (event === 'INITIAL_SESSION' || session.user.id !== known.current) {
          void resolve(session.user.id, session.user.email ?? '');
        }
      }, 0);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [attempt]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    const who = await identify(data.user.id);
    if (!who) {
      await supabase.auth.signOut({ scope: 'local' });
      throw new Error('no_role');
    }
    known.current = data.user.id;
    setState({ status: 'in', userId: data.user.id, email: data.user.email ?? '', ...who });
    return who;
  }, []);

  const signOut = useCallback(async () => {
    clearOps();
    known.current = null;
    await supabase.auth.signOut({ scope: 'local' });
    setState({ status: 'out' });
  }, []);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  return <Context.Provider value={{ state, signIn, signOut, retry }}>{children}</Context.Provider>;
}

export function useAuth() {
  const value = useContext(Context);
  if (!value) throw new Error('AuthProvider missing');
  return value;
}
