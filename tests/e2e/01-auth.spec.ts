import { account } from '../helpers/env';
import { expect, fillQuietly, open, signIn, test } from './fixtures';

test('C01 blank and wrong credentials show an error and create no session', async ({ browser }) => {
  const page = await open(browser, 'anon');
  await page.goto('/login/reception');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toHaveText('Enter your email and password.');
  await page.fill('input[name=email]', 'nobody@cyber.demo');
  await page.fill('input[name=password]', 'wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toHaveText('Incorrect email or password.');
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/login\/reception$/);
});

test('C01 password can be shown and hidden', async ({ browser }) => {
  const page = await open(browser, 'anon');
  await page.goto('/login/member');
  const field = page.locator('input[name=password]');
  await expect(field).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Toggle password visibility' }).click();
  await expect(field).toHaveAttribute('type', 'text');
});

test('C01 the role comes from the account, not from the chosen tab; reload, logout and back', async ({ browser }) => {
  const page = await open(browser, 'anon', { viewport: { width: 390, height: 844 } });
  await signIn(page, account('rana'), 'reception');
  await expect(page).toHaveURL(/\/me$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'My membership' })).toBeVisible();
  await page.goto('/admin/members');
  await expect(page.getByRole('heading', { name: 'This page is not available for your account.' })).toBeVisible();
  await expect(page.locator('table')).toHaveCount(0);
  await page.getByRole('link', { name: 'Go to my home page' }).click();
  await page.getByRole('button', { name: 'Sign out' }).first().click();
  await expect(page).toHaveURL(/\/login\/member$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole('heading', { name: 'My membership' })).toHaveCount(0);
});

test('C01 reception lands on the dashboard and can sign out', async ({ browser }) => {
  const page = await open(browser, 'anon');
  await page.goto('/login/reception');
  const login = account('reception');
  await fillQuietly(page, 'input[name=email]', login.email);
  await fillQuietly(page, 'input[name=password]', login.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('heading', { name: 'Club overview' })).toBeVisible();
  await page.locator('#logout').click();
  await expect(page).toHaveURL(/\/login\/reception$/);
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/login\/reception$/);
});

test('C01 the start address picks the home or the right login, and private routes stay private', async ({ browser }) => {
  const phone = await open(browser, 'anon', { viewport: { width: 390, height: 844 } });
  await phone.goto('/');
  await expect(phone).toHaveURL(/\/login\/member$/);
  const desktop = await open(browser, 'anon');
  await desktop.goto('/');
  await expect(desktop).toHaveURL(/\/login\/reception$/);
  for (const route of ['/admin/members/CG-1001', '/me/profile']) {
    await desktop.goto(route);
    await expect(desktop).toHaveURL(/\/login\//);
  }
  const staff = await open(browser, 'reception');
  await staff.goto('/');
  await expect(staff).toHaveURL(/\/admin$/);
  const member = await open(browser, 'rana');
  await member.goto('/');
  await expect(member).toHaveURL(/\/me$/);
});

test('C01/C04 public machine pages need no login; unknown addresses are safe', async ({ browser }) => {
  const page = await open(browser, 'anon');
  await page.goto('/machines/leg-press');
  await expect(page.getByRole('heading', { name: '45° leg press' })).toBeVisible();
  await expect(page).toHaveURL(/\/machines\/leg-press$/);
  await page.goto('/machines/nope');
  await expect(page.getByRole('heading', { name: 'Machine not found.' })).toBeVisible();
  await page.goto('/nowhere');
  await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible();
});

test('D03 dark is the first-use default and each role keeps its own choice', async ({ browser }) => {
  const page = await open(browser, 'anon');
  for (const route of ['/login/reception', '/login/member', '/machines/treadmill']) {
    await page.goto(route);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  }
  await page.goto('/login/reception');
  await page.getByRole('button', { name: 'Switch to light mode' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.goto('/login/member');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
