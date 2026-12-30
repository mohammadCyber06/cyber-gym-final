import { expect, open, scenario, shot, test } from './fixtures';

scenario('2027-01-10');

test('C10 manifest, service worker, public-only cache and offline shell', async ({ browser }) => {
  const page = await open(browser, 'reception');
  await page.goto('/admin');
  await expect(page.locator('.stats')).toBeVisible();
  const manifest = await (await page.request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ name: expect.stringContaining('CYBER GYM'), display: 'standalone', start_url: '/' });
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
  expect(manifest.theme_color).toBeTruthy();
  expect(manifest.background_color).toBeTruthy();
  for (const icon of manifest.icons) expect((await page.request.get(icon.src)).ok()).toBe(true);

  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.goto('/admin/members');
  await expect(page.locator('#member-results tbody tr')).toHaveCount(8);
  await page.goto('/admin/machines');
  await expect(page.locator('.machine-card')).toHaveCount(6);
  const cached = await page.evaluate(async () => {
    const out: string[] = [];
    for (const name of await caches.keys()) {
      for (const request of await (await caches.open(name)).keys()) out.push(request.url);
    }
    return out;
  });
  const origin = new URL(page.url()).origin;
  expect(cached.length).toBeGreaterThan(5);
  for (const url of cached) {
    const u = new URL(url);
    const allowed = u.origin === origin || u.pathname.startsWith('/storage/v1/object/public/machine-images/');
    expect(allowed, `cached ${u.pathname}`).toBe(true);
    expect(u.pathname).not.toMatch(/\/(rest|auth)\//);
  }

  await page.context().setOffline(true);
  await page.goto('/admin/members');
  await expect(page.locator('#offline')).toBeVisible();
  await expect(page.locator('#member-results tbody tr')).toHaveCount(0);
  await shot(page, 'offline-shell');
  await page.context().setOffline(false);
  await page.reload();
  await expect(page.locator('#member-results tbody tr')).toHaveCount(8);
});

test('C10 install guidance for iOS and Android', async ({ browser }) => {
  const page = await open(browser, 'rana');
  await page.goto('/me/profile');
  await page.locator('#install-secondary').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Add to Home Screen');
  await expect(dialog).toContainText('iPhone');
  await expect(dialog).toContainText('Android');
  await shot(page, 'install-help');
});
