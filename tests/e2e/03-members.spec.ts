import { randomUUID } from 'node:crypto';
import { testEmail } from '../helpers/env';
import { expect, fillQuietly, open, scenario, shot, signIn, test, toast } from './fixtures';

test.describe.configure({ mode: 'serial' });
scenario('2027-01-10');

const run = Date.now().toString(36);
const alpha = { number: 'CG-T901', name: 'Test Member Alpha', email: testEmail(`e2e-a-${run}`), password: `Cg-${randomUUID().slice(0, 16)}` };
const beta = { number: 'CG-T902', name: 'Test Member Beta', email: testEmail(`e2e-b-${run}`), password: `Cg-${randomUUID().slice(0, 16)}` };

type Page = import('@playwright/test').Page;
async function fillMember(page: Page, m: typeof alpha, amount: string, start?: string) {
  await page.goto('/admin/members/new');
  await page.fill('input[name=full_name]', m.name);
  await page.fill('input[name=phone]', '079 000 0001');
  await page.fill('input[name=member_number]', m.number);
  await fillQuietly(page, 'input[name=email]', m.email);
  await fillQuietly(page, 'input[name=password]', m.password);
  if (start) await page.fill('input[name=start]', start);
  await page.fill('input[name=amount]', amount);
}
const create = (page: Page) => page.getByRole('button', { name: 'Create member & account' }).click();
const memberCount = async (page: Page) => {
  await page.goto('/admin/members');
  await expect(page.locator('.count')).not.toBeEmpty();
  return Number(await page.locator('.count').textContent());
};

test('B08 invalid input is refused with no account and no cash', async ({ browser }) => {
  const page = await open(browser, 'reception');
  const before = await memberCount(page);
  await fillMember(page, alpha, '');
  await expect(page.locator('input[name=amount]')).toHaveValue('');
  for (const bad of ['0', '35.01', '20.001', '-5']) {
    await page.fill('input[name=amount]', bad);
    await create(page);
    await expect(page.locator('#member-form [role=alert]').last()).toContainText('Enter an amount between 0.01 JOD and 35 JOD');
  }
  await page.fill('input[name=amount]', '28');
  await fillQuietly(page, 'input[name=password]', 'short');
  await create(page);
  await expect(page.getByText('Use a password of 8 to 72 characters.')).toBeVisible();
  await fillQuietly(page, 'input[name=password]', alpha.password);
  await page.fill('input[name=start]', '2027-01-09');
  await create(page);
  await expect(page.locator('#initial-preview')).toContainText('The start date cannot be before today.');
  await page.fill('input[name=start]', '2027-01-10');
  await page.fill('input[name=member_number]', 'CG-1001');
  await create(page);
  await expect(page.locator('#member-form > [role=alert]')).toHaveText('This email or member number is already in use');
  expect(await memberCount(page)).toBe(before);
});

test('C03 add a member with first payment; the member signs in at once on another device', async ({ browser }) => {
  const staff = await open(browser, 'reception');
  await fillMember(staff, alpha, '28');
  await expect(staff.locator('#initial-preview')).toContainText('08 Feb 2027');
  await expect(staff.locator('#initial-preview')).toContainText('\u22127.00 JOD');
  await shot(staff, 'member-add');
  await create(staff);
  await toast(staff, 'Member and login account created');
  await expect(staff).toHaveURL(/\/admin\/members\/CG-T901$/);
  await expect(staff.getByTestId('valid-through')).toHaveText('08 Feb 2027');
  await expect(staff.getByTestId('balance')).toHaveText('\u22127.00 JOD');
  await expect(staff.locator('#receipts tbody tr')).toHaveCount(1);
  await shot(staff, 'member-profile');
  await staff.reload();
  await expect(staff.getByTestId('balance')).toHaveText('\u22127.00 JOD');

  const member = await open(browser, 'anon', { viewport: { width: 390, height: 844 } });
  await signIn(member, alpha, 'member');
  await expect(member).toHaveURL(/\/me$/);
  await expect(member.getByTestId('last-valid')).toHaveText('08 Feb 2027');
  await expect(member.locator('.dial-number')).toHaveAttribute('data-value', '30');
  await expect(member.getByTestId('debt-notice')).toContainText('7.00 JOD');
  await expect(member.getByText('No workout assigned')).toHaveCount(0);
  await member.goto('/admin');
  await expect(member.getByRole('heading', { name: 'This page is not available for your account.' })).toBeVisible();
});

test('C03 a future start is scheduled and the account still works', async ({ browser }) => {
  const staff = await open(browser, 'reception');
  await fillMember(staff, beta, '35', '2027-02-01');
  await create(staff);
  await toast(staff, 'Member and login account created');
  await expect(staff.locator('.profile-banner .status')).toHaveText('Scheduled');

  const member = await open(browser, 'anon', { viewport: { width: 390, height: 844 } });
  await signIn(member, beta, 'member');
  await expect(member.getByText('Your next membership starts on 01 Feb 2027.')).toBeVisible();
  await expect(member.locator('.dial-number')).toHaveAttribute('data-value', '0');
  await expect(member.locator('.membership-hub .status')).toHaveText('Scheduled');
});

test('C03 the same email cannot be used twice', async ({ browser }) => {
  const staff = await open(browser, 'reception');
  const before = await memberCount(staff);
  await fillMember(staff, { ...alpha, number: 'CG-T903' }, '10');
  await create(staff);
  await expect(staff.locator('#member-form > [role=alert]')).toHaveText('This email or member number is already in use');
  expect(await memberCount(staff)).toBe(before);
});

test('C03 search by name or number, filter, clear and no results', async ({ browser }) => {
  const page = await open(browser, 'reception');
  await page.goto('/admin/members');
  const rows = page.locator('#member-results tbody tr');
  await page.fill('#member-search', 'rAnA');
  await expect(rows).toHaveCount(1);
  await expect(rows).toHaveAttribute('data-member', 'CG-1001');
  await page.fill('#member-search', 'cg-1003');
  await expect(rows).toHaveAttribute('data-member', 'CG-1003');
  await page.getByRole('button', { name: 'Clear search' }).click();
  await page.selectOption('#member-filter', 'expired');
  await expect(rows).toHaveCount(2);
  await page.selectOption('#member-filter', 'scheduled');
  await expect(rows).toHaveCount(1);
  await page.selectOption('#member-filter', 'all');
  await page.fill('#member-search', 'zzzz');
  await expect(page.getByRole('heading', { name: 'No members found' })).toBeVisible();
  await shot(page, 'members-no-results');
});

test('B10 editing contact details keeps number, login, periods and receipts', async ({ browser }) => {
  const page = await open(browser, 'reception');
  await page.goto(`/admin/members/${alpha.number}/edit`);
  await expect(page.locator('input[name=member_number]')).toHaveAttribute('readonly', '');
  await expect(page.locator('input[name=login_email]')).toHaveAttribute('readonly', '');
  await page.fill('input[name=full_name]', 'Test Member Alpha Edited');
  await page.fill('input[name=contact_email]', 'alpha.contact@cyber.demo');
  await shot(page, 'member-edit');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await toast(page, 'Member details saved.');
  await expect(page.getByRole('heading', { name: 'Test Member Alpha Edited' })).toBeVisible();
  await expect(page.getByText('alpha.contact@cyber.demo').first()).toBeVisible();
  await expect(page.locator('#receipts tbody tr')).toHaveCount(1);
  await expect(page.locator('#periods tbody tr')).toHaveCount(1);
});
