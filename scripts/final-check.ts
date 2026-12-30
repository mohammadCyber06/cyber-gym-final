/**
 * Confirms the seeded baseline (B11) on a deployed site at 10 January 2027, then clears the test
 * date and confirms the site is back on the real Amman date with no simulation badge.
 * Usage: tsx scripts/final-check.ts https://the-live-origin
 */
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { signIn } from '../tests/e2e/shared';
import { account, counts, query, seedTool } from '../tests/helpers/env';

const origin = process.argv[2] ?? '';
const browser = await chromium.launch();
const page = await browser.newPage({ baseURL: origin, viewport: { width: 1440, height: 900 } });

const read = async () => {
  await page.goto('/admin');
  await page.locator('.stats').waitFor();
  await page.waitForTimeout(1500);
  return {
    date: await page.getByTestId('effective-date').textContent(),
    simulationBadge: await page.locator('.sim-badge').count(),
    activeExpiringExpiredCashCents: await page.locator('.stats .stat-num').evaluateAll((all) => all.map((e) => Number(e.getAttribute('data-value')))),
    debtLine: (await page.getByText(/Total outstanding debt/).textContent())?.trim(),
    expiring: await page.locator('.expiring-panel tbody tr').evaluateAll((all) => all.map((e) => e.getAttribute('data-member'))),
  };
};

try {
  seedTool('test-date', '2027-01-10');
  await signIn(page, account('reception'), 'reception');
  const baseline = await read();
  seedTool('test-date', 'clear');
  const real = await read();
  await page.screenshot({ path: 'evidence/screens/final-real-date_1440x900.png' });
  const result = { origin, baseline, real, records: counts(), testDate: query('select test_date from public.test_clock') };
  writeFileSync('evidence/final-check.json', `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify(result, null, 1));
} finally {
  seedTool('test-date', 'clear');
  await browser.close();
}
