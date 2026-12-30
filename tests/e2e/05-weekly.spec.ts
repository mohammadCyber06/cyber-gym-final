import { expect, open, resetData, scenario, shot, test, toast } from './fixtures';

test.describe.configure({ mode: 'serial' });
scenario('2027-01-11');

type Page = import('@playwright/test').Page;
const tab = (page: Page, day: number) => page.locator(`#week-tabs [data-day="${day}"]`);
const box = (page: Page, machine: string) => page.locator(`input[name=machine][value=${machine}]`);
const count = (page: Page, day: number) => expect(tab(page, day).locator('small').first());

async function editor(browser: import('@playwright/test').Browser, number = 'CG-1001') {
  const page = await open(browser, 'reception');
  await page.goto(`/admin/workouts/${number}`);
  await expect(page.locator('#week-tabs')).toBeVisible();
  return page;
}
async function choose(page: Page, day: number, ...machines: string[]) {
  await tab(page, day).click();
  for (const m of machines) await box(page, m).check();
}

test('C06 drafts survive switching days, then all seven are saved at once', async ({ browser }) => {
  const page = await editor(browser);
  await expect(tab(page, 1)).toHaveAttribute('aria-pressed', 'true');
  await choose(page, 2, 'M01', 'M04');
  await choose(page, 3, 'M03');
  await choose(page, 4, 'M05');
  await tab(page, 2).click();
  await expect(box(page, 'M01')).toBeChecked();
  await expect(box(page, 'M04')).toBeChecked();
  await expect(page.locator('.unsaved-dot')).toHaveCount(3);
  await expect(page.locator('#assigned-preview .week-card').nth(1).locator('.workout-row')).toHaveCount(2);
  await page.locator('#save-week').click();
  await toast(page, 'Weekly workout plan saved.');
  await expect(page.locator('.unsaved-dot')).toHaveCount(0);
  await page.reload();
  for (const [day, n] of [[1, 3], [2, 2], [3, 1], [4, 1], [5, 0], [6, 0], [7, 0]] as const) {
    await count(page, day).toHaveText(`${n} ex.`);
  }
  await shot(page, 'weekly-editor');
});

test('A07/C07 the member sees the same days; an exercise opens its machine', async ({ browser }) => {
  const rana = await open(browser, 'rana');
  await rana.goto('/me');
  await expect(rana.locator('.member-workout-preview .workout-row')).toHaveCount(3);
  await expect(rana.getByRole('heading', { name: /Today’s workout · Monday/ })).toBeVisible();
  await shot(rana, 'member-home-monday');
  await rana.goto('/me/workout');
  const day = (d: number) => rana.locator(`[data-member-day="${d}"]`);
  await expect(day(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(day(1)).toContainText('Today');
  const names = rana.locator('#member-day-content .workout-row b');
  await day(2).click();
  await expect(names).toHaveText(['Chest press', 'Shoulder press']);
  await expect(day(1)).toContainText('Today');
  await day(3).click();
  await expect(names).toHaveText(['45° leg press']);
  await day(4).click();
  await expect(names).toHaveText(['Seated cable row']);
  await day(7).click();
  await expect(rana.locator('#member-day-content')).toContainText('Rest day — no exercises assigned for this day.');
  await day(2).click();
  await shot(rana, 'member-workout');
  await rana.getByText('View all seven days').click();
  await expect(rana.locator('.full-week .week-card')).toHaveCount(7);
  await rana.locator('#member-day-content .workout-row').first().click();
  await expect(rana).toHaveURL(/\/machines\/chest-press$/);
  await expect(rana.getByRole('heading', { name: 'Chest press' })).toBeVisible();
});

test('C06 saving one day changes only that day and keeps the other draft', async ({ browser }) => {
  const page = await editor(browser);
  await choose(page, 5, 'M02');
  await choose(page, 6, 'M06');
  await tab(page, 5).click();
  await page.locator('#save-day').click();
  await toast(page, 'Friday workout saved.');
  await expect(tab(page, 6).locator('.unsaved-dot')).toHaveCount(1);
  await expect(tab(page, 5).locator('.unsaved-dot')).toHaveCount(0);
  const other = await editor(browser);
  await count(other, 5).toHaveText('1 ex.');
  await count(other, 6).toHaveText('0 ex.');
  await count(other, 2).toHaveText('2 ex.');
});

test('C06 leaving with unsaved days asks first', async ({ browser }) => {
  const page = await editor(browser);
  await choose(page, 7, 'M06');
  await page.selectOption('#workout-member', 'CG-1002');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Discard unsaved weekly changes?');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(/CG-1001$/);
  await expect(box(page, 'M06')).toBeChecked();
  await page.getByRole('link', { name: 'Overview' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Discard' }).click();
  await expect(page).toHaveURL(/\/admin$/);
});

test('C06 a failed full-week save changes no day', async ({ browser }) => {
  const page = await editor(browser);
  await choose(page, 6, 'M06');
  await choose(page, 7, 'M01');
  await page.route('**/rest/v1/rpc/save_workout', (route) => route.abort('connectionfailed'));
  await page.locator('#save-week').click();
  await toast(page, 'Your change was not saved. Please retry.');
  await expect(page.locator('.unsaved-dot')).toHaveCount(2);
  const other = await editor(browser);
  await count(other, 6).toHaveText('0 ex.');
  await count(other, 7).toHaveText('0 ex.');
});

test('C06 a stale plan is rejected, the draft is kept and saved after loading the latest', async ({ browser }) => {
  const first = await editor(browser);
  const second = await editor(browser);
  await choose(first, 2, 'M06');
  await choose(second, 2, 'M02');
  await second.locator('#save-day').click();
  await toast(second, 'Tuesday workout saved.');
  await first.locator('#save-day').click();
  await expect(first.getByText('This plan changed.')).toBeVisible();
  await expect(box(first, 'M06')).toBeChecked();
  await first.getByRole('button', { name: 'Load latest' }).click();
  await expect(first.getByText('This plan changed.')).toHaveCount(0);
  await expect(box(first, 'M06')).toBeChecked();
  await first.locator('#save-day').click();
  await toast(first, 'Tuesday workout saved.');
});

test('C06 clearing affects only the selected day; Omar is untouched', async ({ browser }) => {
  const page = await editor(browser);
  await tab(page, 3).click();
  await page.locator('#clear-day').click();
  await count(page, 3).toHaveText('0 ex.');
  await page.locator('#save-day').click();
  await toast(page, 'Wednesday workout saved.');
  await page.reload();
  await count(page, 3).toHaveText('0 ex.');
  await count(page, 4).toHaveText('1 ex.');
  await page.goto('/admin/workouts/CG-1002');
  await count(page, 1).toHaveText('1 ex.');
  for (const d of [2, 3, 4, 5, 6, 7]) await count(page, d).toHaveText('0 ex.');
});

test('C07 an expired member keeps access, sees only his own plan, and the empty week message', async ({ browser }) => {
  resetData();
  const omar = await open(browser, 'omar');
  await omar.goto('/me');
  await expect(omar.locator('.membership-hub .status')).toHaveText('Expired');
  await expect(omar.locator('.dial-number')).toHaveAttribute('data-value', '0');
  await expect(omar.getByText('Your membership has expired. Contact reception to renew.')).toBeVisible();
  await expect(omar.getByTestId('debt-notice')).toContainText('15.00 JOD');
  await expect(omar.getByRole('button', { name: /renew|pay/i })).toHaveCount(0);
  await expect(omar.getByRole('link', { name: /renew|pay/i })).toHaveCount(0);
  await shot(omar, 'member-home-expired');
  await omar.goto('/me/workout');
  await expect(omar.locator('#member-day-content .workout-row b')).toHaveText(['Treadmill']);

  const staff = await editor(browser, 'CG-1002');
  await tab(staff, 1).click();
  await staff.locator('#clear-day').click();
  await staff.locator('#save-day').click();
  await toast(staff, 'Monday workout saved.');
  await omar.reload();
  await expect(omar.getByRole('heading', { name: 'No workout assigned yet. Ask reception.' })).toBeVisible();
});
