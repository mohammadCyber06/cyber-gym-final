/**
 * Database behaviour against the real project at test date 2027-01-10:
 * provisioning (B08, C03a), privacy (A09, C02), renewal and cash (A03, B02-B07, B09), weekly plans (C06).
 * Only rows created here are removed afterwards.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { client, counts, query, seedTool, signedIn, testEmail } from '../helpers/env.js';
import { createMember, memberByNumber, quote, renew, rpc, type NewMember } from '../helpers/rpc.js';

const SNAPSHOT = 'test-results/integration-snapshot.json';
const run = Date.now().toString(36).toUpperCase().slice(-6);

let staff: SupabaseClient;
let rana: SupabaseClient;
let omar: SupabaseClient;
const ids: Record<string, string> = {};

const sum = (rows: { amount: number }[]) => rows.reduce((a, r) => a + Math.round(r.amount * 100), 0) / 100;

async function januaryCash() {
  const { data } = await staff.from('receipts').select('amount').gte('receipt_date', '2027-01-01').lte('receipt_date', '2027-01-10');
  return sum(data as { amount: number }[]);
}
async function outstanding() {
  const periods = (await staff.from('periods').select('price')).data as { price: number }[];
  const allocations = (await staff.from('allocations').select('amount')).data as { amount: number }[];
  return Math.round((sum(periods.map((p) => ({ amount: p.price }))) - sum(allocations)) * 100) / 100;
}
const restore = () => seedTool('restore', SNAPSHOT);

const newMember = (suffix: string, over: Partial<NewMember> = {}): NewMember => ({
  full_name: `Test ${suffix}`,
  phone: '079 000 0000',
  email: testEmail(`${run}-${suffix}`.toLowerCase()),
  member_number: `CG-T${run}${suffix}`,
  package_id: 'p30',
  start: '2027-01-10',
  receipt: '2027-01-10',
  amount: '28',
  ...over,
});

beforeAll(async () => {
  mkdirSync('test-results', { recursive: true });
  seedTool('test-date', '2027-01-10');
  seedTool('snapshot', SNAPSHOT);
  [staff, rana, omar] = await Promise.all([signedIn('reception'), signedIn('rana'), signedIn('omar')]);
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) ids[n] = (await memberByNumber(staff, `CG-100${n}`)).id;
});

afterAll(() => {
  restore();
  seedTool('test-date', 'clear');
});

describe('B11 baseline', () => {
  it('has 130 JOD January cash, 25 JOD outstanding, effective date simulated', async () => {
    expect(await januaryCash()).toBe(130);
    expect(await outstanding()).toBe(25);
    expect(await rpc(staff, 'app_clock')).toEqual({ today: '2027-01-10', simulated: true });
  });
});

describe('A09 / C02 privacy and write boundaries', () => {
  it('anonymous reads machines only', async () => {
    const anon = client();
    for (const table of ['members', 'profiles', 'periods', 'receipts', 'allocations', 'override_audit', 'operations', 'workout_days', 'workout_items', 'test_clock']) {
      const res = await anon.from(table).select('*');
      expect(res.error?.code, table).toBe('42501');
    }
    const machines = await anon.from('machines').select('slug, name_en');
    expect(machines.data?.length).toBe(6);
    // internal columns are not granted
    expect((await anon.from('machines').select('version')).error?.code).toBe('42501');
    for (const fn of ['app_clock', 'my_balance', 'preview_renewal', 'reserve_member']) {
      expect((await anon.rpc(fn)).error, fn).toBeTruthy();
    }
  });

  it('a member sees only their own rows, in both directions', async () => {
    for (const [me, mine, other] of [[rana, ids[1], ids[2]], [omar, ids[2], ids[1]]] as const) {
      const members = (await me.from('members').select('id')).data!;
      expect(members).toEqual([{ id: mine }]);
      expect((await me.from('members').select('*').eq('id', other)).data).toEqual([]);
      const periods = (await me.from('periods').select('member_id')).data!;
      expect(periods.every((p) => p.member_id === mine)).toBe(true);
      expect((await me.from('workout_items').select('*').eq('member_id', other)).data).toEqual([]);
      expect((await me.from('receipts').select('*')).data).toEqual([]);
      expect((await me.from('allocations').select('*')).data).toEqual([]);
      expect((await me.from('override_audit').select('*')).data).toEqual([]);
      expect((await me.from('profiles').select('user_id')).data?.length).toBe(1);
    }
    expect(await rpc(rana, 'my_balance')).toBe(0);
    expect(await rpc(omar, 'my_balance')).toBe(15);
  });

  it('a member cannot write tables, call staff functions, set the date, upload or change roles', async () => {
    const attempts = [
      rana.from('members').update({ full_name: 'x' }).eq('id', ids[1]),
      rana.from('receipts').insert({ member_id: ids[1], purpose: 'settlement', amount: 1, receipt_date: '2027-01-10' }),
      rana.from('periods').delete().eq('member_id', ids[1]),
      rana.from('profiles').update({ role: 'reception' }).neq('role', ''),
      rana.from('workout_items').delete().eq('member_id', ids[1]),
      rana.from('test_clock').update({ test_date: '2030-01-01' }).eq('id', true),
      staff.from('test_clock').update({ test_date: '2030-01-01' }).eq('id', true),
      staff.from('receipts').insert({ member_id: ids[1], purpose: 'settlement', amount: 1, receipt_date: '2027-01-10' }),
    ];
    for (const a of attempts) expect((await a).error?.code).toBe('42501');
    for (const [fn, args] of [
      ['preview_renewal', { p_member: ids[2], p_package: 'p30', p_receipt: '2027-01-10', p_start: null }],
      ['commit_settlement', { p_op: randomUUID(), p_member: ids[1], p_amount: '1', p_receipt: '2027-01-10', p_expected_version: 1 }],
      ['save_workout', { p_op: randomUUID(), p_member: ids[1], p_days: [{ weekday: 1, expected_version: 1, machines: [] }] }],
      ['reserve_member', { p_op: randomUUID(), p_data: newMember('X') }],
      ['operation_status', { p_op: randomUUID() }],
    ] as const) {
      expect((await rana.rpc(fn, args)).error?.message, fn).toBe('forbidden');
    }
    const png = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    expect((await rana.storage.from('machine-images').upload(`x-${run}.png`, png)).error).toBeTruthy();
    expect((await client().storage.from('machine-images').upload(`y-${run}.png`, png)).error).toBeTruthy();
    expect((await rana.storage.from('machine-images').list('seed')).data).toEqual([]);
    expect((await client().storage.from('machine-images').list('seed')).data).toEqual([]);
  });

  it('every table has row level security', () => {
    const off = query(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname in ('public','private') and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(off).toEqual([]);
  });
});

describe('B08 / C03 account plus initial subscription', () => {
  it('rejects invalid input before any reservation', async () => {
    const before = counts();
    const cases: [Partial<NewMember>, string][] = [
      [{ amount: '0' }, 'invalid_amount'],
      [{ amount: '-5' }, 'invalid_amount'],
      [{ amount: '28.001' }, 'invalid_amount'],
      [{ amount: '35.01' }, 'overpayment'],
      [{ member_number: 'CG-1001' }, 'duplicate_number'],
      [{ member_number: 'cg-1001' }, 'duplicate_number'],
      [{ member_number: 'XX-1' }, 'invalid_number'],
      [{ start: '2027-01-09' }, 'start_past'],
      [{ receipt: '2027-01-11' }, 'receipt_future'],
      [{ full_name: ' ' }, 'name_required'],
      [{ email: 'not-an-email' }, 'invalid_email'],
      [{ package_id: 'p45' }, 'invalid_package'],
    ];
    for (const [over, code] of cases) {
      await expect(createMember(staff, newMember('V', over)), code).rejects.toThrow(code);
    }
    // blank and short passwords are refused by Auth, leaving nothing behind
    await expect(createMember(staff, newMember('P'), 'short')).rejects.toThrow();
    expect(counts()).toEqual(before);
  });

  it('creates account, member, period, receipt and debt once; the member can log in at once', async () => {
    const data = newMember('A');
    const before = counts();
    const made = await createMember(staff, data, undefined, { role: 'reception' });
    const after = counts();
    expect(after).toEqual({
      users: before.users + 1,
      members: before.members + 1,
      periods: before.periods + 1,
      receipts: before.receipts + 1,
      profiles: before.profiles + 1,
    });

    // staff session is untouched
    expect((await staff.from('members').select('id')).data!.length).toBe(before.members + 1);

    const own = client();
    const login = await own.auth.signInWithPassword({ email: data.email, password: made.password });
    expect(login.error).toBeNull();
    const profile = (await own.from('profiles').select('role')).data!;
    expect(profile).toEqual([{ role: 'member' }]); // forged role metadata ignored
    const members = (await own.from('members').select('id, member_number')).data!;
    expect(members.map((m) => m.member_number)).toEqual([data.member_number]);
    ids.a = members[0]!.id;
    expect((await own.from('periods').select('start_date, end_date')).data).toEqual([
      { start_date: '2027-01-10', end_date: '2027-02-08' },
    ]);
    expect(await rpc(own, 'my_balance')).toBe(7);

    // retrying the same operation reports the committed result, it does not create again
    const again = await rpc<{ status: string }>(staff, 'reserve_member', { p_op: made.op, p_data: data });
    expect(again.status).toBe('committed');
    expect((await rpc<{ status: string }>(staff, 'operation_status', { p_op: made.op })).status).toBe('committed');

    // reused authorization is worthless, for the same or another email
    for (const email of [data.email, testEmail(`${run}-reuse`.toLowerCase())]) {
      const reuse = await client().auth.signUp({ email, password: made.password, options: { data: { reservation: made.token } } });
      expect(reuse.data.session).toBeNull();
      expect(reuse.error).toBeTruthy();
    }
    await expect(createMember(staff, { ...newMember('D'), email: data.email })).rejects.toThrow('duplicate_email');
    expect(counts()).toEqual(after);
  });

  it('creates a scheduled member who can already log in', async () => {
    const data = newMember('S', { start: '2027-01-20', amount: '35' });
    const made = await createMember(staff, data);
    const own = client();
    expect((await own.auth.signInWithPassword({ email: data.email, password: made.password })).error).toBeNull();
    expect((await own.from('periods').select('start_date')).data).toEqual([{ start_date: '2027-01-20' }]);
  });

  it('two concurrent submissions create one account', async () => {
    const data = newMember('C', { amount: '35' });
    const before = counts();
    const results = await Promise.allSettled([createMember(staff, data), createMember(staff, data)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(counts().users).toBe(before.users + 1);
    expect(counts().members).toBe(before.members + 1);
  });
});

describe('B03 debt override and no accumulation', () => {
  it('blocks, then allows only a full payment with a reason, then normal rules after clearing', async () => {
    const id = ids.a!; // owes 7
    const before = counts();
    await expect(renew(staff, id, '35')).rejects.toThrow('debt_block');
    await expect(renew(staff, id, '35', { reason: '  ' })).rejects.toThrow('debt_block');
    await expect(renew(staff, id, '28', { reason: 'Promised' })).rejects.toThrow('override_requires_full');
    await expect(renew(staff, id, '29.75', { reason: 'Promised' })).rejects.toThrow('override_requires_full');
    expect(counts()).toEqual(before);

    const ok = await renew(staff, id, '35', { reason: 'Paid in full, settling next week' });
    expect(ok.balance).toBe('7.00');
    const audit = (await staff.from('override_audit').select('*').eq('member_id', id)).data!;
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ previous_balance: 7, projected_balance: 7, reason: 'Paid in full, settling next week' });
    expect(audit[0].actor).toBeTruthy();

    const v = (await memberByNumber(staff, `CG-T${run}A`)).version;
    const settled = await rpc<{ balance: string }>(staff, 'commit_settlement', {
      p_op: randomUUID(), p_member: id, p_amount: '7', p_receipt: '2027-01-10', p_expected_version: v,
    });
    expect(settled.balance).toBe('0.00');
    expect((await renew(staff, id, '28')).balance).toBe('7.00');
  });
});

describe('B02 cash range on independent debt-free records', () => {
  it('rejects zero, overpayment, negative and bad precision without changes', async () => {
    restore();
    const before = counts();
    for (const [amount, code] of [['0', 'invalid_amount'], ['35.01', 'overpayment'], ['-1', 'invalid_amount'], ['20.005', 'invalid_amount'], ['', 'invalid_amount'], ['1e1', 'invalid_amount']]) {
      await expect(renew(staff, ids[1]!, amount!), amount).rejects.toThrow(code);
    }
    expect(counts()).toEqual(before);
  });

  it('accepts 0.01 to the full price and grants all 30 days', async () => {
    const cases = [
      [3, '0.01', '34.99'], [4, '20', '15.00'], [5, '27.99', '7.01'],
      [6, '28', '7.00'], [8, '29.75', '5.25'], [1, '35', '0.00'],
    ] as const;
    for (const [n, amount, balance] of cases) {
      const res = await renew(staff, ids[n]!, amount);
      expect(res.balance, amount).toBe(balance);
      expect((Date.parse(res.end) - Date.parse(res.start)) / 86_400_000).toBe(29);
    }
    restore();
  });
});

describe('A03 / A05 / A06 shared renewal scenario', () => {
  const op = randomUUID();

  it('previews and records 20 JOD early renewal exactly once', async () => {
    const q = await quote(staff, ids[1]!);
    expect(q).toMatchObject({ early: true, latest_end: '2027-01-15', start: '2027-01-16', end: '2027-02-14', balance: '0.00' });
    const [first, second] = await Promise.all([
      renew(staff, ids[1]!, '20', { op, quote: q }),
      renew(staff, ids[1]!, '20', { op, quote: q }),
    ]);
    expect(second).toEqual(first);
    expect(await renew(staff, ids[1]!, '20', { op, quote: q })).toEqual(first);
    expect(await januaryCash()).toBe(150);
    expect((await staff.from('receipts').select('*').eq('member_id', ids[1]!).eq('purpose', 'renewal')).data).toHaveLength(1);
    expect(await rpc(rana, 'my_balance')).toBe(15);
    expect((await rana.from('periods').select('end_date').order('end_date', { ascending: false })).data![0]!.end_date).toBe('2027-02-14');
  });

  it('refuses a stale preview from a second tab', async () => {
    const q = await quote(staff, ids[4]!);
    const results = await Promise.allSettled([renew(staff, ids[4]!, '35', { quote: q }), renew(staff, ids[4]!, '35', { quote: q })]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(String((results.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason)).toContain('stale_preview');
  });

  it('B04 settles the 15 without touching periods; partial settlement for Omar; rejects zero and over', async () => {
    const periods = (await staff.from('periods').select('*').in('member_id', [ids[1]!, ids[2]!]).order('id')).data;
    const pay = async (n: number, amount: string, receipt = '2027-01-10') =>
      rpc<{ balance: string }>(staff, 'commit_settlement', {
        p_op: randomUUID(), p_member: ids[n], p_amount: amount, p_receipt: receipt,
        p_expected_version: (await memberByNumber(staff, `CG-100${n}`)).version,
      });
    const cash = await januaryCash();
    await expect(pay(2, '0')).rejects.toThrow('invalid_amount');
    await expect(pay(2, '15.01')).rejects.toThrow('over_balance');
    await expect(pay(2, '5', '2027-01-11')).rejects.toThrow('receipt_future');
    await expect(pay(2, '5', '2026-11-30')).rejects.toThrow('receipt_before_purchase');
    expect((await pay(1, '15')).balance).toBe('0.00');
    expect((await pay(2, '10')).balance).toBe('5.00');
    await expect(pay(1, '1')).rejects.toThrow('no_debt');
    expect(await januaryCash()).toBe(cash + 25);
    expect((await staff.from('periods').select('*').in('member_id', [ids[1]!, ids[2]!]).order('id')).data).toEqual(periods);
  });
});

describe('B05 / B09 dates', () => {
  it('receipt date controls cash month only; expired start is selectable and scheduled', async () => {
    restore();
    const cash = await januaryCash();
    await expect(renew(staff, ids[6]!, '35', { receipt: '2027-01-11' })).rejects.toThrow('receipt_future');
    const q = await quote(staff, ids[6]!);
    expect(q).toMatchObject({ early: false, start: '2027-01-10', end: '2027-02-08' });
    await expect(quote(staff, ids[6]!, 'p30', '2027-01-10', '2027-01-09')).rejects.toThrow('start_past');
    const res = await renew(staff, ids[6]!, '35', { start: '2027-01-12', receipt: '2026-12-31' });
    expect(res).toMatchObject({ start: '2027-01-12', end: '2027-02-10' });
    expect(await januaryCash()).toBe(cash); // December receipt
    // early renewal of the scheduled member starts after the latest booked end, whatever is requested
    const next = await quote(staff, ids[6]!, 'p30', '2027-01-10', '2027-01-10');
    expect(next).toMatchObject({ early: true, start: '2027-02-11' });
    await expect(renew(staff, ids[6]!, '35', { quote: { ...next, start: '2027-01-10' } })).rejects.toThrow('stale_preview');
  });
});

describe('B07 transaction fault', () => {
  it('rolls back every dependent write when a write fails before commit', () => {
    const before = counts();
    const versionBefore = query(`select version from public.members where member_number = 'CG-1001'`);
    // one transaction: temporary failing trigger, real RPC as reception, then roll everything back
    const out = runRolledBack(`
      create function private.zz_fault() returns trigger language plpgsql as $f$ begin raise exception 'injected_fault'; end $f$;
      create trigger zz_fault before insert on public.allocations for each row execute function private.zz_fault();
      select set_config('request.jwt.claims', json_build_object('sub', (select user_id from public.profiles where role = 'reception' limit 1), 'role', 'authenticated')::text, true);
      do $t$
      declare m public.members; msg text := 'no error';
      begin
        select * into m from public.members where member_number = 'CG-1001';
        begin
          perform public.commit_renewal(gen_random_uuid(), m.id, 'p30', '2027-01-10', '2027-01-16', '20', m.version, null);
        exception when others then msg := sqlerrm;
        end;
        if msg <> 'injected_fault' then raise exception 'unexpected: %', msg; end if;
        if exists (select 1 from public.periods where member_id = m.id and start_date = '2027-01-16')
           or (select version from public.members where id = m.id) <> m.version then
          raise exception 'partial write survived';
        end if;
      end $t$;
    `);
    expect(out).not.toContain('partial write');
    expect(counts()).toEqual(before);
    expect(query(`select version from public.members where member_number = 'CG-1001'`)).toEqual(versionBefore);
    expect(query(`select count(*)::int as n from pg_trigger where tgname = 'zz_fault'`)).toEqual([{ n: 0 }]);
  });
});

describe('B08 transaction fault during account creation', () => {
  it('leaves no auth user, profile, member, period or cash when a later write fails', () => {
    const before = counts();
    const number = `CG-T${run}F`;
    const email = `fault-${run.toLowerCase()}@cyber.demo`;
    const data = JSON.stringify({ ...newMember('F'), email, member_number: number });
    // Test only, inside one rolled-back transaction: the insert stands in for the Auth server so that
    // the real provisioning trigger runs. The application never inserts into auth.users.
    const signUp = `
      r := public.reserve_member(gen_random_uuid(), '${data}'::jsonb);
      insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
      values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', '${email}',
              jsonb_build_object('reservation', r ->> 'token'));`;
    const out = runRolledBack(`
      select set_config('request.jwt.claims', json_build_object('sub', (select user_id from public.profiles where role = 'reception' limit 1), 'role', 'authenticated')::text, true);
      do $c$
      declare r jsonb; v_id uuid := gen_random_uuid(); msg text := 'no error';
      begin
        begin
          ${signUp}
          if not exists (select 1 from public.members where auth_user_id = v_id and member_number = '${number}') then
            raise exception 'control created nothing';
          end if;
          raise exception 'control_ok';
        exception when others then msg := sqlerrm;
        end;
        if msg <> 'control_ok' then raise exception 'control failed: %', msg; end if;
      end $c$;
      create function private.zz_fault() returns trigger language plpgsql as $f$ begin raise exception 'injected_fault'; end $f$;
      create trigger zz_fault before insert on public.allocations for each row execute function private.zz_fault();
      do $t$
      declare r jsonb; v_id uuid := gen_random_uuid(); msg text := 'no error';
      begin
        begin
          ${signUp}
        exception when others then msg := sqlerrm;
        end;
        if msg <> 'injected_fault' then raise exception 'unexpected: %', msg; end if;
        if exists (select 1 from auth.users where id = v_id)
           or exists (select 1 from public.profiles where user_id = v_id)
           or exists (select 1 from public.members where member_number = '${number}') then
          raise exception 'partial write survived';
        end if;
      end $t$;
    `);
    expect(out).not.toContain('partial write');
    expect(counts()).toEqual(before);
    expect(query(`select count(*)::int as n from pg_trigger where tgname = 'zz_fault'`)).toEqual([{ n: 0 }]);
  });
});

describe('C06 weekly plan saves', () => {
  it('saves one day or all seven atomically with per-day versions', async () => {
    const machines = (await staff.from('machines').select('id, number')).data!;
    const m = (n: string) => machines.find((x) => x.number === n)!.id;
    const load = async () => {
      const days = (await staff.from('workout_days').select('weekday, version').eq('member_id', ids[1]!)).data!;
      const items = (await staff.from('workout_items').select('weekday, machine_id').eq('member_id', ids[1]!)).data!;
      return Array.from({ length: 7 }, (_, i) => ({
        weekday: i + 1,
        expected_version: days.find((d) => d.weekday === i + 1)?.version ?? 0,
        machines: items.filter((x) => x.weekday === i + 1).map((x) => x.machine_id).sort(),
      }));
    };
    const save = (p_days: unknown, p_op = randomUUID()) => rpc(staff, 'save_workout', { p_op, p_member: ids[1], p_days });
    const omarBefore = (await omar.from('workout_items').select('weekday, machine_id')).data;

    const week = await load();
    week[1]!.machines = [m('M01'), m('M04')].sort();
    week[2]!.machines = [m('M03')];
    week[3]!.machines = [m('M05')];
    await save(week);
    let now = await load();
    expect(now.map((d) => d.machines)).toEqual(week.map((d) => d.machines));

    // save only Friday
    await save([{ ...now[4]!, machines: [m('M06')] }]);
    const afterFriday = await load();
    expect(afterFriday[4]!.machines).toEqual([m('M06')]);
    expect(afterFriday.filter((d) => d.weekday !== 5)).toEqual(now.filter((d) => d.weekday !== 5));

    // failure on the last day of a full-week save changes nothing
    now = afterFriday;
    const bad = now.map((d) => ({ ...d, machines: [m('M02')] }));
    bad[6] = { ...bad[6]!, machines: [randomUUID()] };
    await expect(save(bad)).rejects.toThrow();
    expect(await load()).toEqual(now);
    await expect(save([{ ...now[0]!, expected_version: 99 }])).rejects.toThrow('stale_preview');
    await expect(save([{ ...now[0]!, machines: [m('M01'), m('M01')] }])).rejects.toThrow('duplicate_machine');
    expect((await omar.from('workout_items').select('weekday, machine_id')).data).toEqual(omarBefore);
    expect((await rana.from('workout_items').select('machine_id').eq('weekday', 5)).data).toEqual([{ machine_id: m('M06') }]);
  });
});

import { execFileSync } from 'node:child_process';

/** Runs statements inside one transaction that is always rolled back. */
function runRolledBack(sql: string): string {
  return execFileSync(
    process.execPath,
    ['node_modules/supabase/dist/supabase.js', 'db', 'query', '--remote', '--yes', `begin; ${sql} rollback;`],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
}
