import { expect, open, receiptRows, resetData, scenario, shot, test, toast } from './fixtures';

test.describe.configure({ mode: 'serial' });
scenario('2027-01-10');

const stat = (page: import('@playwright/test').Page, n: number) => page.locator('.stats .stat-num').nth(n);

test('A02 expiring members are first on the dashboard, nearest first, without scrolling', async ({ browser }) => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    const page = await open(browser, 'reception', { viewport });
    await page.goto('/admin');
    const rows = page.locator('.expiring-panel tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toHaveAttribute('data-member', 'CG-1003');
    await expect(rows.nth(1)).toHaveAttribute('data-member', 'CG-1001');
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    for (const i of [0, 1]) {
      const box = (await rows.nth(i).boundingBox())!;
      expect(box.y + box.height, `row ${i} inside ${viewport.height}`).toBeLessThanOrEqual(viewport.height);
    }
    // the Renew shortcuts are not cut off inside the panel
    for (const width of [viewport.width, 1280, 1180]) {
      await page.setViewportSize({ width, height: viewport.height });
      const over = await page.locator('.expiring-panel .table-scroll').evaluate((e) => e.scrollWidth - e.clientWidth);
      expect(over, `expiring list overflow at ${width}`).toBeLessThanOrEqual(1);
    }
    await page.setViewportSize(viewport);
    await shot(page, 'dashboard-baseline');
    await page.screenshot({ path: `evidence/screens/dashboard-first-view_${viewport.width}x${viewport.height}.png` });
  }
});

test('B11 the seeded figures on 10 January', async ({ browser }) => {
  const page = await open(browser, 'reception');
  await page.goto('/admin');
  await expect(page.locator('.sim-badge')).toHaveText('Training date • simulation');
  await expect(page.getByTestId('effective-date')).toHaveText('10 Jan 2027');
  await expect(stat(page, 0)).toHaveAttribute('data-value', '6');
  await expect(stat(page, 1)).toHaveAttribute('data-value', '2');
  await expect(stat(page, 2)).toHaveAttribute('data-value', '2');
  await expect(stat(page, 3)).toHaveAttribute('data-value', '13000');
  await expect(page.getByText('Total outstanding debt: 25 JOD')).toBeVisible();
  await expect(page.locator('[data-month="2027-01"]')).toHaveAttribute('data-cents', '13000');
});

test('A03/A05 an early 30-day renewal with 20 JOD moves the last day from 15 Jan to 14 Feb', async ({ browser }) => {
  const page = await open(browser, 'reception');
  await page.goto('/admin/renew/CG-1001');
  await expect(page.getByTestId('old-end')).toHaveText('15 Jan 2027');
  await expect(page.getByTestId('new-start')).toHaveText('16 Jan 2027');
  await expect(page.getByTestId('new-end')).toHaveText('through 14 Feb 2027');
  await expect(page.getByTestId('projected-days')).toHaveText('36');
  await expect(page.locator('input[name=start]')).toHaveAttribute('readonly', '');
  await expect(page.locator('input[name=amount]')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Review & confirm' })).toBeDisabled();
  await page.fill('input[name=amount]', '20');
  await expect(page.getByTestId('new-debt')).toHaveText('\u221215.00 JOD');
  await shot(page, 'renewal-preview');
  await page.getByRole('button', { name: 'Review & confirm' }).click();
  await expect(page.getByRole('dialog')).toContainText('14 Feb 2027');
  await page.getByRole('button', { name: 'Confirm renewal' }).click();
  await toast(page, 'Renewal recorded. All paid days preserved.');
  await expect(page).toHaveURL(/\/admin\/members\/CG-1001$/);
  await expect(page.getByTestId('valid-through')).toHaveText('14 Feb 2027');
  await expect(page.getByTestId('days-remaining')).toHaveText('36');
  await expect(page.getByTestId('balance')).toHaveText('\u221215.00 JOD');
  await expect(page.locator('#receipts tbody tr[data-receipt=renewal]')).toHaveCount(1);
  await expect(page.locator('#receipts tbody tr[data-receipt=renewal]')).toContainText('20 JOD');
  await expect(page.locator('#receipts tbody tr')).toHaveCount(2);
  await shot(page, 'renewal-after');
  await page.goto('/admin');
  await expect(stat(page, 3)).toHaveAttribute('data-value', '15000');
});

test('A06 the member sees the same persisted last day and 36 days in a separate session', async ({ browser }) => {
  const rana = await open(browser, 'rana');
  await rana.goto('/me');
  await rana.reload();
  await expect(rana.getByTestId('last-valid')).toHaveText('14 Feb 2027');
  await expect(rana.locator('.dial-number')).toHaveAttribute('data-value', '36');
  await expect(rana.locator('.dial-number')).toHaveText('36');
  await expect(rana.getByTestId('debt-notice')).toContainText('15.00 JOD');
  await shot(rana, 'member-home');
});

test('B04/B10 one balance field settles the 15 without changing any date', async ({ browser }) => {
  const page = await open(browser, 'reception');
  await page.goto('/admin/members/CG-1001');
  await page.getByRole('button', { name: 'Record debt payment' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('settle-owed')).toHaveText('\u221215.00 JOD');
  await expect(dialog).toContainText('No membership dates will change.');
  const confirm = dialog.getByRole('button', { name: 'Record payment' });
  for (const bad of ['0', '15.01', '1.001']) {
    await dialog.locator('input[name=settle_amount]').fill(bad);
    await expect(confirm).toBeDisabled();
  }
  await dialog.locator('input[name=settle_amount]').fill('15');
  await expect(dialog.getByTestId('settle-remaining')).toHaveText('0.00 JOD');
  await shot(page, 'debt-settlement');
  await confirm.click();
  await toast(page, 'Debt payment recorded.');
  await expect(page.getByTestId('balance')).toHaveText('0.00 JOD');
  await expect(page.getByTestId('valid-through')).toHaveText('14 Feb 2027');
  await expect(page.getByTestId('days-remaining')).toHaveText('36');
  await expect(await receiptRows(page, 'CG-1001')).toHaveCount(3);
  await page.goto('/admin');
  await expect(stat(page, 3)).toHaveAttribute('data-value', '16500');
});

test('A04 an expired member sees both new dates, is blocked by debt, then approved at full price', async ({ browser }) => {
  resetData();
  const page = await open(browser, 'reception');
  await page.goto('/admin/renew/CG-1002');
  await expect(page.getByTestId('new-start')).toHaveText('10 Jan 2027');
  await expect(page.getByTestId('new-end')).toHaveText('through 08 Feb 2027');
  await page.fill('input[name=start]', '2027-01-12');
  await expect(page.getByTestId('new-start')).toHaveText('12 Jan 2027');
  await expect(page.getByTestId('new-end')).toHaveText('through 10 Feb 2027');
  await expect(page.getByText('This member has 15 JOD outstanding.')).toBeVisible();
  const review = page.getByRole('button', { name: 'Review & confirm' });
  await page.fill('input[name=amount]', '35');
  await expect(review).toBeDisabled();
  await page.check('input[name=approve]');
  await expect(review).toBeDisabled();
  await page.fill('textarea[name=reason]', 'Fictional approval for the training scenario');
  await page.fill('input[name=amount]', '28');
  await expect(page.locator('#renew-error')).toHaveText('Pay the full new package price to renew with existing debt: 35 JOD');
  await expect(review).toBeDisabled();
  await page.fill('input[name=amount]', '35');
  await shot(page, 'renewal-expired-override');
  await review.click();
  await expect(page.getByRole('dialog')).toContainText('Approve fully paid renewal despite existing debt?');
  await page.getByRole('button', { name: 'Confirm renewal' }).click();
  await toast(page, 'Renewal recorded.');
  await expect(page.locator('.profile-banner .status')).toHaveText('Scheduled');
  await expect(page.getByTestId('balance')).toHaveText('\u221215.00 JOD');
  await expect(page.locator('#periods')).toContainText('Approved despite debt: Fictional approval for the training scenario');
});

test('A09 one member cannot reach another member through the app', async ({ browser }) => {
  for (const [who, other] of [['rana', 'Omar'], ['omar', 'Rana']] as const) {
    const page = await open(browser, who);
    const leaked: string[] = [];
    page.on('response', async (r) => {
      if (r.url().includes('/rest/v1/') && (await r.text().catch(() => '')).includes(`${other} `)) leaked.push(r.url());
    });
    for (const route of ['/me', '/me/profile', '/me/workout', '/admin/members/CG-1001', '/admin/members/CG-1002', '/admin']) {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      await expect(page.locator('body')).not.toContainText(other);
    }
    expect(leaked).toEqual([]);
  }
});
