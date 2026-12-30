/** Helpers without test hooks, usable from global setup. */
import type { Page } from '@playwright/test';
import type { Account } from '../helpers/env';

export const BASELINE = 'test-results/e2e-baseline.json';
export const stateFile = (who: Account) => `test-results/auth/${who}.json`;

/** Sets a secret field without the value appearing in any test log. */
export async function fillQuietly(page: Page, selector: string, value: string) {
  await page.locator(selector).evaluate((element, v) => {
    const input = element as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, v);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

export async function signIn(page: Page, login: { email: string; password: string }, via: 'reception' | 'member') {
  await page.goto(`/login/${via}`);
  await fillQuietly(page, 'input[name=email]', login.email);
  await fillQuietly(page, 'input[name=password]', login.password);
  await page.locator('button[type=submit]').click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}
