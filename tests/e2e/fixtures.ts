import { expect, test as base, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { seedTool, type Account } from '../helpers/env';

import { BASELINE, fillQuietly, signIn, stateFile } from './shared';

export { expect };

export { BASELINE, fillQuietly, signIn, stateFile };

export interface OpenOptions {
  viewport?: { width: number; height: number };
  locale?: 'en' | 'ar';
  theme?: 'dark' | 'light';
  reducedMotion?: 'reduce' | 'no-preference';
}

const contexts: BrowserContext[] = [];
const errors: string[] = [];

/** Every test closes its browser contexts and fails on any uncaught page error. */
export const test = base.extend<{ hygiene: void }>({
  hygiene: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      await use();
      await Promise.all(contexts.splice(0).map((c) => c.close()));
      expect(errors.splice(0), 'uncaught page errors').toEqual([]);
    },
    { auto: true },
  ],
});

/** A separate browser context per person, as separate devices would be. */
export async function open(browser: Browser, who: Account | 'anon', options: OpenOptions = {}) {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: options.viewport ?? (who === 'rana' || who === 'omar' ? { width: 390, height: 844 } : { width: 1440, height: 900 }),
    reducedMotion: options.reducedMotion,
    storageState: who === 'anon' ? undefined : stateFile(who),
  });
  contexts.push(context);
  await context.addInitScript(
    ([locale, theme]) => {
      if (window.top !== window) return; // not inside the video frame
      // only as a starting value, so a toggle made in the test survives a reload
      if (locale && !sessionStorage.getItem('e2e-prefs')) localStorage.setItem('cyber-gym-lang', locale);
      if (theme && !sessionStorage.getItem('e2e-prefs')) localStorage.setItem('cyber-gym-theme-v3', JSON.stringify({ staff: theme, member: theme }));
      sessionStorage.setItem('e2e-prefs', '1');
    },
    [options.locale, options.theme],
  );
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  return page;
}

/** Sets the shared test date for one spec file and puts every record back afterwards. */
export function scenario(date: string) {
  test.beforeAll(() => {
    seedTool('test-date', date);
  });
  test.afterAll(() => {
    seedTool('restore', BASELINE);
    seedTool('test-date', 'clear');
  });
}

export const resetData = () => seedTool('restore', BASELINE);

/** Evidence screenshot as WebP, with login email addresses blurred. */
export async function shot(page: Page, name: string, folder = 'evidence/screens') {
  mkdirSync(folder, { recursive: true });
  await page.addStyleTag({ content: '[data-private=email],input[name=email]{filter:blur(9px)!important}' });
  // let entrance animations and count-ups finish
  await page.waitForTimeout(1500);
  const size = page.viewportSize()!;
  const theme = await page.evaluate(() => document.documentElement.dataset.theme);
  const locale = await page.evaluate(() => document.documentElement.lang);
  const png = await page.screenshot({ fullPage: true, animations: 'disabled' });
  await sharp(png).webp({ quality: 80 }).toFile(`${folder}/${name}_${locale}_${theme}_${size.width}x${size.height}.webp`);
}

export const noOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

export const toast = (page: Page, text: string | RegExp) => expect(page.locator('#toast')).toContainText(text);

export async function receiptRows(page: Page, number: string) {
  await page.goto(`/admin/members/${number}`);
  await expect(page.getByTestId('balance')).toBeVisible();
  return page.locator('#receipts tbody tr');
}
