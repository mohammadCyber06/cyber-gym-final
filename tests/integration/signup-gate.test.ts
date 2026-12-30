/** C03a provisioning boundary: every unapproved signup is rejected and leaves nothing behind. */
import { randomBytes } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { PUBLISHABLE_KEY, SUPABASE_URL, client, counts, seedTool, testEmail } from '../helpers/env.js';

const run = Date.now().toString(36);
const password = `T!${randomBytes(12).toString('base64url')}`;
let before: ReturnType<typeof counts>;

const signUp = (email: string, data?: Record<string, unknown>) =>
  client().auth.signUp({ email, password, options: data ? { data } : undefined });

/** The hook answers first with its own code; the trigger surfaces as a database error. */
function expectHookRejection(res: Awaited<ReturnType<typeof signUp>>) {
  expect(res.data.user).toBeNull();
  expect(res.error?.status).toBe(403);
  expect(res.error?.message).toContain('signup_not_authorized');
}
function expectTriggerRejection(res: Awaited<ReturnType<typeof signUp>>) {
  expect(res.data.user).toBeNull();
  expect(res.error?.status).toBe(500);
  expect(res.error?.message).toContain('Database error');
}

describe('signup gate', () => {
  beforeAll(() => {
    before = counts();
  });

  it('hook: rejects a signup with no reservation', async () => {
    expectHookRejection(await signUp(testEmail(`none-${run}`)));
  });

  it('hook: rejects forged role metadata', async () => {
    expectHookRejection(
      await signUp(testEmail(`forge-${run}`), { role: 'reception', reservation: 'a'.repeat(64) }),
    );
  });

  it('trigger: rejects a wrong authorization even when the hook allows the email', async () => {
    const email = testEmail(`wrong-${run}`);
    seedTool('reserve', email);
    expectTriggerRejection(await signUp(email, { reservation: 'f'.repeat(64) }));
    expectTriggerRejection(await signUp(email));
  });

  it('rejects an expired authorization', async () => {
    const email = testEmail(`expired-${run}`);
    const token = seedTool('reserve', email, '-60');
    expectHookRejection(await signUp(email, { reservation: token }));
  });

  it('rejects a different email from the reserved one', async () => {
    const reserved = testEmail(`reserved-${run}`);
    const other = testEmail(`other-${run}`);
    const token = seedTool('reserve', reserved);
    expectHookRejection(await signUp(other, { reservation: token }));
    // with its own reservation the hook passes, and the trigger still refuses the borrowed token
    seedTool('reserve', other);
    expectTriggerRejection(await signUp(other, { reservation: token }));
  });

  it('rejects anonymous and phone signup, and reports OAuth off', async () => {
    const anon = await client().auth.signInAnonymously();
    expect(anon.data.user).toBeNull();
    expect(anon.error).toBeTruthy();
    const phone = await client().auth.signUp({ phone: '+962790000000', password });
    expect(phone.data.user).toBeNull();
    expect(phone.error).toBeTruthy();
    const settings = (await (
      await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: PUBLISHABLE_KEY } })
    ).json()) as { external: Record<string, boolean>; mailer_autoconfirm: boolean; disable_signup: boolean };
    const enabled = Object.entries(settings.external).filter(([, on]) => on).map(([name]) => name);
    expect(enabled).toEqual(['email']);
    expect(settings.mailer_autoconfirm).toBe(true);
    expect(settings.disable_signup).toBe(false);
  });

  it('left no auth user, profile, member, period or receipt', () => {
    expect(counts()).toEqual(before);
  });
});
