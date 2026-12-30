/** Thin wrappers around the app's RPCs, used by integration and e2e fixtures. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { randomBytes, randomUUID } from 'node:crypto';
import { client } from './env.js';

export async function rpc<T = Record<string, unknown>>(
  c: SupabaseClient,
  fn: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const { data, error } = await c.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export interface Quote {
  today: string;
  early: boolean;
  latest_end: string | null;
  start: string;
  end: string;
  days: number;
  price: string;
  balance: string;
  version: number;
}

export async function memberByNumber(c: SupabaseClient, number: string) {
  const { data, error } = await c.from('members').select('*').eq('member_number', number).single();
  if (error) throw new Error(error.message);
  return data as { id: string; version: number; full_name: string; auth_user_id: string | null };
}

export async function quote(c: SupabaseClient, member: string, pkg = 'p30', receipt = '2027-01-10', start?: string) {
  return rpc<Quote>(c, 'preview_renewal', {
    p_member: member,
    p_package: pkg,
    p_receipt: receipt,
    p_start: start ?? null,
  });
}

export async function renew(
  c: SupabaseClient,
  member: string,
  amount: string,
  opts: { op?: string; reason?: string; start?: string; pkg?: string; receipt?: string; quote?: Quote } = {},
) {
  const receipt = opts.receipt ?? '2027-01-10';
  const q = opts.quote ?? (await quote(c, member, opts.pkg, receipt, opts.start));
  return rpc<{ start: string; end: string; paid: string; balance: string; receipt_id: string }>(c, 'commit_renewal', {
    p_op: opts.op ?? randomUUID(),
    p_member: member,
    p_package: opts.pkg ?? 'p30',
    p_receipt: receipt,
    p_start: q.start,
    p_amount: amount,
    p_expected_version: q.version,
    p_override_reason: opts.reason ?? null,
  });
}

export interface NewMember {
  full_name: string;
  phone: string;
  email: string;
  member_number: string;
  package_id: string;
  start: string;
  receipt: string;
  amount: string;
}

/** The same two steps the app performs: reserve as reception, then sign up on an isolated client. */
export async function createMember(
  staff: SupabaseClient,
  data: NewMember,
  password = `T!${randomBytes(12).toString('base64url')}`,
  extraMetadata: Record<string, unknown> = {},
) {
  const op = randomUUID();
  const res = await rpc<{ status: string; token: string; email: string }>(staff, 'reserve_member', {
    p_op: op,
    p_data: data,
  });
  const signup = await client().auth.signUp({
    email: res.email,
    password,
    options: { data: { ...extraMetadata, reservation: res.token } },
  });
  if (signup.error) throw new Error(signup.error.message);
  return { op, password, token: res.token, userId: signup.data.user!.id };
}
