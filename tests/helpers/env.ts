/** Shared by integration and e2e tests. Reads only public values and the ignored handoff file. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

function readEnv(name: string): string {
  const line = readFileSync('.env.local', 'utf8')
    .split(/\r?\n/)
    .find((l) => l.startsWith(`${name}=`));
  const value = line?.slice(name.length + 1).trim().replace(/^["']|["']$/g, '');
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

export const SUPABASE_URL = readEnv('VITE_SUPABASE_URL');
export const PUBLISHABLE_KEY = readEnv('VITE_SUPABASE_PUBLISHABLE_KEY');

export function testEmail(tag: string): string {
  const [local, domain] = readEnv('SEED_EMAIL_BASE').toLowerCase().split('@');
  return `${local}+cybergym-test-${tag}@${domain}`;
}

export type Account = 'reception' | 'rana' | 'omar';

export function account(name: Account): { email: string; password: string } {
  const m = new RegExp(`^\\| ${name} \\| (\\S+) \\| (\\S+) \\|`, 'm').exec(
    readFileSync('credentials.local.md', 'utf8'),
  );
  if (!m) throw new Error(`No ${name} login in credentials.local.md`);
  return { email: m[1]!, password: m[2]! };
}

export const client = (): SupabaseClient =>
  createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

export async function signedIn(name: Account): Promise<SupabaseClient> {
  const c = client();
  const { error } = await c.auth.signInWithPassword(account(name));
  if (error) throw new Error(`sign in ${name}: ${error.message}`);
  return c;
}

/** Privileged fixture work goes through the local seed script only. */
export function seedTool(...args: string[]): string {
  return execFileSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'scripts/seed.ts', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/** Read-only SQL through the linked CLI (verification only). */
export function query<T = Record<string, unknown>>(sql: string): T[] {
  const out = execFileSync(
    process.execPath,
    ['node_modules/supabase/dist/supabase.js', 'db', 'query', '--remote', '--read-only', '--output-format', 'json', sql],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const parsed = JSON.parse(out.slice(out.indexOf('{'))) as { rows?: T[]; _tag?: string };
  if (!parsed.rows) throw new Error('query failed');
  return parsed.rows;
}

export const counts = () =>
  query<{ users: number; members: number; periods: number; receipts: number; profiles: number }>(
    `select (select count(*) from auth.users)::int as users,
            (select count(*) from public.members)::int as members,
            (select count(*) from public.periods)::int as periods,
            (select count(*) from public.receipts)::int as receipts,
            (select count(*) from public.profiles)::int as profiles`,
  )[0]!;
