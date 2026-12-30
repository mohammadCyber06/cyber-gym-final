import { expect, open, resetData, scenario, shot, test, toast } from './fixtures';

test.describe.configure({ mode: 'serial' });
scenario('2027-01-10');
test.beforeEach(() => {
  resetData();
});

type Page = import('@playwright/test').Page;
const RPC = '**/rest/v1/rpc/commit_renewal';
const receipts = async (browser: import('@playwright/test').Browser) => {
  const page = await open(browser, 'reception');
  await page.goto('/admin/members/CG-1001');
  await expect(page.getByTestId('balance')).toBeVisible();
  return page.locator('#receipts tbody tr');
};
async function prepare(page: Page) {
  await page.goto('/admin/renew/CG-1001');
  await page.fill('input[name=amount]', '20');
  await page.getByRole('button', { name: 'Review & confirm' }).click();
}
const confirm = (page: Page) => page.getByRole('button', { name: 'Confirm renewal' }).click();

test('B06 a slow save disables the button, so a double submit records once', async ({ browser }) => {
  const page = await open(browser, 'reception');
  let calls = 0;
  await page.route(RPC, async (route) => {
    calls++;
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await prepare(page);
  await page.getByRole('button', { name: 'Confirm renewal' }).dblclick();
  await expect(page.locator('#renew-form button[type=submit]')).toBeDisabled();
  await toast(page, 'Renewal recorded.');
  expect(calls).toBe(1);
  await expect(await receipts(browser)).toHaveCount(2);
});

test('B07 connection lost after the server saved: checked, reported saved, not repeated', async ({ browser }) => {
  const page = await open(browser, 'reception');
  await page.route(RPC, async (route) => {
    await route.fetch();
    await route.abort('connectionfailed');
  });
  const checks: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/rpc/operation_status')) checks.push(r.url());
  });
  await prepare(page);
  await confirm(page);
  await toast(page, 'Renewal recorded.');
  expect(checks.length).toBeGreaterThan(0);
  await expect(page).toHaveURL(/\/admin\/members\/CG-1001$/);
  await expect(await receipts(browser)).toHaveCount(2);
});

test('B07 connection lost before the server: not saved, and the retry uses the same operation', async ({ browser }) => {
  const page = await open(browser, 'reception');
  const ids: string[] = [];
  await page.route(RPC, async (route) => {
    ids.push((route.request().postDataJSON() as { p_op: string }).p_op);
    if (ids.length === 1) await route.abort('connectionfailed');
    else await route.continue();
  });
  await prepare(page);
  await confirm(page);
  await toast(page, 'Your change was not saved. Please retry.');
  await expect(page.locator('input[name=amount]')).toHaveValue('20');
  await page.getByRole('button', { name: 'Review & confirm' }).click();
  await confirm(page);
  await toast(page, 'Renewal recorded.');
  expect(ids).toHaveLength(2);
  expect(ids[1]).toBe(ids[0]);
  await expect(await receipts(browser)).toHaveCount(2);
});

test('B06 reload while the outcome is unknown recovers the saved result without paying again', async ({ browser }) => {
  const page = await open(browser, 'reception');
  let saved!: () => void;
  const done = new Promise<void>((r) => (saved = r));
  await page.route(RPC, async (route) => {
    await route.fetch();
    saved(); // committed, but the page never hears back
  });
  await prepare(page);
  await confirm(page);
  await done;
  const pending = await page.evaluate(() => sessionStorage.getItem('cg-pending-ops'));
  expect(pending).toMatch(/^\["[0-9a-f-]{36}"\]$/);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.reload();
  await toast(page, 'Your change was saved.');
  expect(await page.evaluate(() => sessionStorage.getItem('cg-pending-ops'))).toBe('[]');
  await expect(await receipts(browser)).toHaveCount(2);
});

test('C09 offline: banner shown, nothing sent, no false success', async ({ browser }) => {
  const page = await open(browser, 'reception');
  let calls = 0;
  page.on('request', (r) => {
    if (r.url().includes('/rpc/commit_renewal')) calls++;
  });
  await prepare(page);
  await page.context().setOffline(true);
  await expect(page.locator('#offline')).toHaveText('You’re offline. Reconnect to load or save your data.');
  await confirm(page);
  await toast(page, 'You’re offline.');
  await expect(page.locator('input[name=amount]')).toHaveValue('20');
  await shot(page, 'offline');
  expect(calls).toBe(0);
  await page.context().setOffline(false);
  await expect(page.locator('#offline')).toHaveCount(0);
  await expect(await receipts(browser)).toHaveCount(1);
});

test('C09 a data failure shows an error with retry, not an empty result', async ({ browser }) => {
  const page = await open(browser, 'reception');
  let fail = true;
  await page.route('**/rest/v1/members*', (route) => (fail ? route.abort('connectionfailed') : route.continue()));
  await page.goto('/admin/members');
  await expect(page.getByRole('heading', { name: 'Could not load your data.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No members found' })).toHaveCount(0);
  await shot(page, 'load-error');
  fail = false;
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.locator('#member-results tbody tr')).toHaveCount(8);
});
