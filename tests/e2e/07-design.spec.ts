import { expect, open, scenario, shot, test } from './fixtures';

test.describe.configure({ mode: 'serial' });
scenario('2027-01-10');

type Page = import('@playwright/test').Page;
const glow = (page: Page) =>
  page.evaluate(() => {
    const style = getComputedStyle(document.body, '::after');
    return {
      lit: document.body.classList.contains('cursor-lit'),
      shown: style.content !== 'none' && style.display !== 'none',
      x: document.body.style.getPropertyValue('--cursor-x'),
      y: document.body.style.getPropertyValue('--cursor-y'),
      events: style.pointerEvents,
      image: style.backgroundImage,
    };
  });

test('D05 the glow follows the mouse on both themes and does not block clicks', async ({ browser }) => {
  for (const theme of ['dark', 'light'] as const) {
    const page = await open(browser, 'reception', { theme });
    await page.goto('/admin');
    await expect(page.locator('.stats')).toBeVisible();
    await page.waitForTimeout(1200);
    for (const [i, x, y] of [[1, 420, 210], [2, 1100, 560]] as const) {
      await page.mouse.move(x, y, { steps: 4 });
      await expect.poll(async () => (await glow(page)).x).toBe(`${x}px`);
      const state = await glow(page);
      expect(state).toMatchObject({ lit: true, shown: true, y: `${y}px`, events: 'none' });
      expect(state.image).toContain(`at ${x}px ${y}px`);
      const clip = { x: x - 4, y: y - 4, width: 8, height: 8 };
      const withGlow = await page.screenshot({ clip });
      await page.screenshot({ path: `evidence/screens/glow-position-${i}_${theme}_1440x900.png` });
      await page.evaluate(() => document.body.classList.remove('cursor-lit'));
      expect((await page.screenshot({ clip })).equals(withGlow), `glow visible at ${x},${y} (${theme})`).toBe(false);
    }
    const link = page.getByRole('link', { name: 'Members' }).first();
    await link.hover();
    await expect.poll(async () => (await glow(page)).lit).toBe(true);
    await link.click();
    await expect(page).toHaveURL(/\/admin\/members$/);
  }
});

test('D05 no glow for touch or reduced motion', async ({ browser }) => {
  const still = await open(browser, 'reception', { reducedMotion: 'reduce' });
  await still.goto('/admin');
  await still.mouse.move(500, 300, { steps: 3 });
  await still.waitForTimeout(200);
  expect((await glow(still)).shown).toBe(false);

  const page = await open(browser, 'reception');
  await page.goto('/admin');
  await expect(page.locator('.stats')).toBeVisible();
  await page.evaluate(() =>
    window.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'touch', clientX: 200, clientY: 200 })),
  );
  await page.waitForTimeout(200);
  expect((await glow(page)).lit).toBe(false);
});

test('D04 the dial has 48 segments, counts up after a short entrance, and skips both for reduced motion', async ({ browser }) => {
  const moving = await open(browser, 'rana');
  await moving.goto('/me');
  await expect(moving.locator('#entry-layer')).toHaveClass(/entering/);
  await expect(moving.locator('#entry-layer')).toBeHidden();
  await expect(moving.locator('.dial-tick')).toHaveCount(48);
  await expect(moving.locator('.dial-number')).toHaveText('6');
  expect(await moving.locator('.dial-tick.filled').count()).toBeGreaterThan(0);
  await expect(moving.locator('.membership-hub .status')).toHaveText('Expiring soon');

  const still = await open(browser, 'rana', { reducedMotion: 'reduce' });
  await still.goto('/me');
  await expect(still.locator('.dial-number')).toBeVisible();
  expect(await still.locator('.dial-number').textContent()).toBe('6');
  await expect(still.locator('#entry-layer')).toBeHidden();
  await shot(still, 'member-home-reduced-motion');
});

test('D06a Arabic keeps an unsaved Add Member draft, route and theme, and persists', async ({ browser }) => {
  const page = await open(browser, 'reception', { theme: 'light' });
  await page.goto('/admin/members/new');
  await page.fill('input[name=full_name]', 'Draft Person');
  await page.fill('input[name=member_number]', 'CG-T950');
  await page.fill('input[name=start]', '2027-01-12');
  await page.fill('input[name=amount]', '28');
  await page.locator('[data-lang-toggle]').first().click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page).toHaveURL(/\/admin\/members\/new$/);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('input[name=full_name]')).toHaveValue('Draft Person');
  await expect(page.locator('input[name=member_number]')).toHaveValue('CG-T950');
  await expect(page.locator('input[name=start]')).toHaveValue('2027-01-12');
  await expect(page.locator('input[name=amount]')).toHaveValue('28');
  await expect(page.locator('#initial-preview')).toContainText('2027');
  await expect(page.locator('#initial-preview')).not.toContainText(/[\u0660-\u0669]/);
  const sidebar = (await page.locator('.sidebar').boundingBox())!;
  expect(sidebar.x).toBeGreaterThan(720);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
});

test('D06a Arabic keeps unsaved weekly days and searches both names', async ({ browser }) => {
  const page = await open(browser, 'reception');
  await page.goto('/admin/workouts/CG-1001');
  await page.locator('#week-tabs [data-day="3"]').click();
  await page.locator('input[name=machine][value=M02]').check();
  await page.locator('[data-lang-toggle]').first().click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('#week-tabs [data-day="3"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('input[name=machine][value=M02]')).toBeChecked();
  await expect(page.locator('.unsaved-dot')).toHaveCount(1);

  const rana = await open(browser, 'rana', { locale: 'ar' });
  await rana.goto('/me/guide');
  const cards = rana.locator('.machine-card');
  await expect(cards).toHaveCount(6);
  for (const word of ['leg press', 'ضغط الأرجل']) {
    await rana.locator('#machine-search').fill(word);
    await expect(cards).toHaveCount(1);
  }
  await rana.locator('#machine-search').fill('zzzz');
  await expect(cards).toHaveCount(0);
  await cards.first().waitFor({ state: 'detached' });
  await rana.locator('#machine-search').fill('');
  await cards.filter({ hasText: 'ضغط الصدر' }).click();
  await expect(rana.locator('.how-list li')).toHaveCount(3);
  await expect(rana.locator('.how-list li').first()).toContainText(/[\u0621-\u064a]/);
});

test('D03 keyboard: visible focus, dialog holds focus and closes with Escape', async ({ browser }) => {
  const page = await open(browser, 'anon');
  await page.goto('/login/reception');
  await page.locator('input[name=email]').focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('input[name=password]')).toBeFocused();
  await page.keyboard.press('Tab');
  const ring = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
  expect(ring).not.toBe('none');
  const unnamed = await page.evaluate(() =>
    [...document.querySelectorAll('input,button,select,textarea')].filter(
      (e) => !(e as HTMLInputElement).labels?.length && !e.getAttribute('aria-label') && !e.textContent?.trim(),
    ).length,
  );
  expect(unnamed).toBe(0);
  expect(await page.locator('img:not([alt])').count()).toBe(0);

  const staff = await open(browser, 'reception');

  await staff.goto('/admin/members/CG-1002');
  const opener = staff.getByRole('button', { name: 'Record debt payment' });
  await opener.click();
  const dialog = staff.getByRole('dialog');
  for (let i = 0; i < 8; i++) {
    await staff.keyboard.press('Tab');
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  }
  await staff.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('D06 an unavailable video still offers the source link', async ({ browser }) => {
  const page = await open(browser, 'anon', { viewport: { width: 390, height: 844 } });
  await page.route('https://www.youtube-nocookie.com/**', (route) => route.abort());
  await page.goto('/machines/treadmill');
  await page.locator('.video-cover').click();
  await expect(page.locator('.source-link')).toBeVisible();
});
