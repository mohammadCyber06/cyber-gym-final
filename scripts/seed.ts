/**
 * Local-only seed and test-fixture tool. This is the only code that reads SUPABASE_SECRET_KEY.
 *
 *   seed                      idempotent seed of the fictional dataset (default)
 *   test-date <date|clear>    set or clear the shared simulated date
 *   snapshot <file>           record current rows before a test scenario
 *   restore <file>            undo only what was added or changed since the snapshot
 *   reserve <email> [ttl]     authorization for a signup rejection test (can never create an account)
 *   counts                    row counts, no personal data
 *
 * Never prints keys, passwords or the mailbox address.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { machines, members, mondayPlans, packages } from './content.js';

const FINAL_REF = 'sgzwwxtvnsbrbvufydpm';
const HANDOFF = 'credentials.local.md';

function env(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = /^([A-Z_]+)=(.*)$/.exec(line.trim());
    if (m) out[m[1]!] = m[2]!.replace(/^["']|["']$/g, '');
  }
  for (const key of ['VITE_SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SEED_EMAIL_BASE']) {
    if (!out[key]) throw new Error(`Missing ${key} in .env.local`);
  }
  if (!out.VITE_SUPABASE_URL!.includes(FINAL_REF)) throw new Error('Refusing: URL is not the final project.');
  return out;
}

const ENV = env();
const db: SupabaseClient = createClient(ENV.VITE_SUPABASE_URL!, ENV.SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

/** Returns the data of a successful Supabase response, typed as the success branch only. */
function check<R extends { data: unknown; error: { message: string } | null }>(
  res: R,
  what: string,
): Extract<R, { error: null }>['data'] {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data as Extract<R, { error: null }>['data'];
}

const fixedId = (prefix: string, n: number) =>
  `00000000-0000-4000-${prefix}-${String(n).padStart(12, '0')}`;

function alias(tag: string) {
  const [local, domain] = ENV.SEED_EMAIL_BASE!.trim().toLowerCase().split('@');
  return `${local}+cybergym-${tag}@${domain}`;
}

function readHandoff(): Record<string, string> {
  if (!existsSync(HANDOFF)) return {};
  const found: Record<string, string> = {};
  for (const line of readFileSync(HANDOFF, 'utf8').split(/\r?\n/)) {
    const m = /^\| (reception|rana|omar) \| (\S+) \| (\S+) \|/.exec(line);
    if (m) found[m[1]!] = m[3]!;
  }
  return found;
}

async function allUsers() {
  const data = check(await db.auth.admin.listUsers({ page: 1, perPage: 1000 }), 'list users');
  return data.users;
}

async function seedMachines() {
  const sheet = 'design-reference/assets/machines.png';
  const existing = check(await db.from('machines').select('slug'), 'machines') as { slug: string }[];
  for (const [i, m] of machines.entries()) {
    // 1536x1024 sheet, 3 columns x 2 rows, row-major
    const tile = await sharp(sheet)
      .extract({ left: (i % 3) * 512, top: Math.floor(i / 3) * 512, width: 512, height: 512 })
      .png()
      .toBuffer();
    const image_path = `seed/${m.slug}.png`;
    check(
      await db.storage.from('machine-images').upload(image_path, tile, { contentType: 'image/png', upsert: true }),
      `upload ${m.number}`,
    );
    if (!existing.some((e) => e.slug === m.slug)) {
      check(await db.from('machines').insert({ ...m, image_path }), `insert ${m.number}`);
    }
  }
}

async function seedMembers() {
  const rows = check(await db.from('members').select('id, member_number'), 'members') as {
    id: string;
    member_number: string;
  }[];
  for (const [i, [number, name, phone, contact, start, end, paid]] of members.entries()) {
    if (rows.some((r) => r.member_number === number)) continue;
    const id = fixedId('a000', i + 1001);
    const period = fixedId('b000', i + 1001);
    const receipt = fixedId('c000', i + 1001);
    check(
      await db.from('members').insert({
        id,
        member_number: number,
        full_name: name,
        phone,
        contact_email: contact,
        joined_on: start,
        is_seed: true,
      }),
      `member ${number}`,
    );
    check(
      await db.from('periods').insert({
        id: period,
        member_id: id,
        package_id: 'p30',
        days: 30,
        price: 35,
        start_date: start,
        end_date: end,
      }),
      `period ${number}`,
    );
    check(
      await db.from('receipts').insert({
        id: receipt,
        member_id: id,
        period_id: period,
        purpose: 'initial',
        amount: paid,
        receipt_date: start,
      }),
      `receipt ${number}`,
    );
    check(await db.from('allocations').insert({ receipt_id: receipt, period_id: period, amount: paid }), 'allocation');
  }
}

async function seedPlans() {
  const rows = check(await db.from('members').select('id, member_number'), 'members') as {
    id: string;
    member_number: string;
  }[];
  const gear = check(await db.from('machines').select('id, number'), 'machines') as { id: string; number: string }[];
  for (const [number, list] of Object.entries(mondayPlans)) {
    const member = rows.find((r) => r.member_number === number);
    if (!member) continue;
    const days = check(await db.from('workout_days').select('weekday').eq('member_id', member.id), 'days');
    if ((days as unknown[]).length) continue; // never overwrite a plan staff has edited
    check(await db.from('workout_days').insert({ member_id: member.id, weekday: 1 }), 'workout day');
    check(
      await db.from('workout_items').insert(
        list.map((n) => ({ member_id: member.id, weekday: 1, machine_id: gear.find((g) => g.number === n)!.id })),
      ),
      'workout items',
    );
  }
}

async function seedAccounts() {
  const kept = readHandoff();
  const users = await allUsers();
  const lines: string[] = [];
  const accounts = [
    { key: 'reception', kind: 'seed_reception', number: null },
    { key: 'rana', kind: 'seed_member', number: 'CG-1001' },
    { key: 'omar', kind: 'seed_member', number: 'CG-1002' },
  ];
  for (const a of accounts) {
    const email = alias(a.key);
    let password = kept[a.key];
    const existing = users.find((u) => u.email?.toLowerCase() === email);
    if (!existing) {
      password ??= `Cg!${randomBytes(12).toString('base64url')}`;
      const token = check(
        await db.rpc('seed_reserve', { p_kind: a.kind, p_email: email, p_member_number: a.number }),
        `reserve ${a.key}`,
      ) as string;
      check(
        await db.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { reservation: token },
        }),
        `create ${a.key}`,
      );
      console.log(`created ${a.key} account`);
    } else if (!password) {
      password = `Cg!${randomBytes(12).toString('base64url')}`;
      check(await db.auth.admin.updateUserById(existing.id, { password }), `reset ${a.key}`);
      console.log(`${a.key}: handoff file had no password, a new one was set`);
    } else {
      console.log(`${a.key} account exists`);
    }
    lines.push(`| ${a.key} | ${email} | ${password} |`);
  }
  writeFileSync(
    HANDOFF,
    [
      '# CYBER GYM test logins (private, ignored by Git, never commit or paste)',
      '',
      '| account | email | password |',
      '|---|---|---|',
      ...lines,
      '',
    ].join('\n'),
  );
}

async function seed() {
  check(await db.from('packages').upsert(packages, { onConflict: 'id', ignoreDuplicates: true }), 'packages');
  await seedMachines();
  await seedMembers();
  await seedPlans();
  await seedAccounts();
  await counts();
}

async function counts() {
  const tables = ['members', 'periods', 'receipts', 'machines', 'workout_items', 'operations'];
  const out: Record<string, number> = {};
  for (const t of tables) {
    const res = await db.from(t).select('*', { count: 'exact', head: true });
    if (res.error) throw new Error(res.error.message);
    out[t] = res.count ?? 0;
  }
  out.auth_users = (await allUsers()).length;
  console.log(JSON.stringify(out));
}

async function testDate(value: string) {
  if (value !== 'clear' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Use YYYY-MM-DD or clear');
  check(
    await db.from('test_clock').update({ test_date: value === 'clear' ? null : value }).eq('id', true),
    'test date',
  );
  console.log(value === 'clear' ? 'test date cleared (real Amman date)' : `test date ${value}`);
}

// Order matters for restore: children first.
const SNAPSHOT_TABLES = [
  'override_audit',
  'allocations',
  'receipts',
  'periods',
  'workout_items',
  'workout_days',
  'operations',
  'members',
  'machines',
] as const;

const KEYS: Record<(typeof SNAPSHOT_TABLES)[number], string[]> = {
  override_audit: ['id'],
  allocations: ['receipt_id', 'period_id'],
  receipts: ['id'],
  periods: ['id'],
  workout_items: ['member_id', 'weekday', 'machine_id'],
  workout_days: ['member_id', 'weekday'],
  operations: ['id'],
  members: ['id'],
  machines: ['id'],
};

type Row = Record<string, unknown>;
const keyOf = (t: keyof typeof KEYS, r: Row) => KEYS[t].map((k) => String(r[k])).join('|');

async function readAll(t: string) {
  return check(await db.from(t).select('*').limit(5000), t) as Row[];
}

async function snapshot(file: string) {
  const data: Record<string, unknown> = {};
  for (const t of SNAPSHOT_TABLES) data[t] = await readAll(t);
  data.users = (await allUsers()).map((u) => u.id);
  writeFileSync(file, JSON.stringify(data));
  console.log('snapshot saved');
}

async function restore(file: string) {
  const data = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Row[]> & { users: string[] };
  let removed = 0;
  // remove rows created after the snapshot
  for (const t of SNAPSHOT_TABLES) {
    const before = new Set(data[t]!.map((r) => keyOf(t, r)));
    for (const row of await readAll(t)) {
      if (before.has(keyOf(t, row))) continue;
      let q = db.from(t).delete();
      for (const k of KEYS[t]) q = q.eq(k, row[k] as string);
      check(await q, `delete ${t}`);
      removed++;
    }
  }
  // put changed or removed rows back, parents first
  for (const t of [...SNAPSHOT_TABLES].reverse()) {
    const rows = data[t]!;
    if (t === 'allocations' || t === 'override_audit' || t === 'operations') continue;
    if (!rows.length) continue;
    const now = new Map((await readAll(t)).map((r) => [keyOf(t, r), JSON.stringify(r)]));
    const changed = rows.filter((r) => now.get(keyOf(t, r)) !== JSON.stringify(r));
    if (changed.length) check(await db.from(t).upsert(changed, { onConflict: KEYS[t].join(',') }), `restore ${t}`);
  }
  const keep = new Set(data.users as unknown as string[]);
  let users = 0;
  for (const u of await allUsers()) {
    if (keep.has(u.id)) continue;
    check(await db.auth.admin.deleteUser(u.id), 'delete test user');
    users++;
  }
  // uploads made by tests: anything under machines/ that no machine points to
  const used = new Set((await readAll('machines')).map((m) => String(m.image_path)));
  const bucket = db.storage.from('machine-images');
  const unused = check(await bucket.list('machines', { limit: 1000 }), 'list uploads')
    .map((o) => `machines/${o.name}`)
    .filter((path) => !used.has(path));
  if (unused.length) check(await bucket.remove(unused), 'remove test uploads');
  console.log(`restored: ${removed} test rows, ${users} test users and ${unused.length} test uploads removed`);
}

async function main() {
  const [command = 'seed', arg, extra] = process.argv.slice(2);
  if (command === 'seed') await seed();
  else if (command === 'counts') await counts();
  else if (command === 'test-date' && arg) await testDate(arg);
  else if (command === 'snapshot' && arg) await snapshot(arg);
  else if (command === 'restore' && arg) await restore(arg);
  else if (command === 'reserve' && arg) {
    // a member authorization without a member number can never be completed by the trigger
    const token = check(
      await db.rpc('seed_reserve', {
        p_kind: 'seed_member',
        p_email: arg,
        p_member_number: null,
        p_ttl_seconds: extra ? Number(extra) : 600,
      }),
      'reserve',
    ) as string;
    // consumed by the calling test process only; it cannot create an account
    process.stdout.write(token);
  } else throw new Error(`unknown command ${command}`);
}

await main();
