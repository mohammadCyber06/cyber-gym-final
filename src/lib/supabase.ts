import { createClient } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from './env';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

/** A separate client that stores nothing, so creating a member never replaces the staff session. */
export const signupClient = () =>
  createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'cg-signup' },
  });

export const imageUrl = (path: string) => supabase.storage.from('machine-images').getPublicUrl(path).data.publicUrl;
