import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import sharp from 'sharp';
import { expect, open, scenario, shot, test, toast } from './fixtures';

test.describe.configure({ mode: 'serial' });
scenario('2027-01-10');

type Page = import('@playwright/test').Page;
const SLUGS = ['chest-press', 'lat-pulldown', 'leg-press', 'shoulder-press', 'seated-cable-row', 'treadmill'];

async function decode(page: Page, slug: string) {
  const data = await page.locator(`.qr-card[data-slug="${slug}"] canvas`).evaluate((c) => (c as HTMLCanvasElement).toDataURL('image/png'));
  const png = PNG.sync.read(Buffer.from(data.split(',')[1]!, 'base64'));
  return jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data;
}

test('C04 bilingual search and category filter work together', async ({ browser }) => {
  const page = await open(browser, 'reception');
  await page.goto('/admin/machines');
  const cards = page.locator('#machine-results .machine-card');
  await expect(cards).toHaveCount(6);
  await shot(page, 'equipment');
  await page.fill('#machine-search', 'ضغط الأرجل');
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText('45° leg press');
  await page.fill('#machine-search', 'LEG press');
  await expect(cards).toContainText('ضغط الأرجل');
  await page.fill('#machine-search', 'cable');
  await page.getByRole('button', { name: 'Back', exact: true }).last().click();
  await expect(cards).toHaveCount(1);
  await page.getByRole('button', { name: 'Cardio' }).click();
  await expect(page.getByRole('heading', { name: 'No machines found' })).toBeVisible();
  await shot(page, 'equipment-no-results');
});

test('C05 six QR cards decode to the public address of each machine', async ({ browser }) => {
  const page = await open(browser, 'reception');
  await page.goto('/admin/qr');
  await expect(page.locator('.qr-card')).toHaveCount(6);
  const origin = new URL(page.url()).origin;
  for (const slug of SLUGS) {
    await expect.poll(() => decode(page, slug)).toBe(`${origin}/machines/${slug}`);
  }
  const live = origin.startsWith('https://');
  await expect(page.locator('#print-qr'))[live ? 'toBeEnabled' : 'toBeDisabled']();
  await expect(page.locator('.test-label')).toHaveCount(live ? 0 : 6);
  await shot(page, 'qr-cards');
  await page.goto('/admin/qr/M03');
  await expect(page.locator('.qr-card')).toHaveCount(1);
});

test('A08/C04 two machine pages open anonymously with guidance, video and a source link', async ({ browser }) => {
  const page = await open(browser, 'anon', { viewport: { width: 390, height: 844 } });
  for (const [slug, name, arabic, video, safety] of [
    ['chest-press', 'Chest press', 'ضغط الصدر', 'pxx4yRfqv1k', 2],
    ['leg-press', '45° leg press', 'ضغط الأرجل', 'q4W4_VJbKW0', 1],
  ] as const) {
    await page.goto(`/machines/${slug}`);
    await expect(page.getByRole('heading', { name })).toBeVisible();
    await expect(page.getByText(arabic)).toBeVisible();
    await expect(page.locator('.before-list li')).toHaveCount(safety);
    await expect(page.locator('.how-list li')).toHaveCount(3);
    await expect(page.locator('.coach-note')).toContainText('qualified gym coach');
    await expect(page.locator('.source-link')).toHaveAttribute('href', `https://www.youtube.com/watch?v=${video}`);
    await expect(page.locator('iframe')).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
  await shot(page, 'public-machine');
  await page.locator('.video-cover').click();
  await expect(page.locator('iframe')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/q4W4_VJbKW0?autoplay=1');
  await expect(page.locator('.source-link')).toBeVisible();
});

test('C04 add and edit equipment with an image; the address never changes', async ({ browser }) => {
  const page = await open(browser, 'reception');
  await page.goto('/admin/machines/new');
  await page.fill('input[name=name_en]', 'Test Cable Station');
  await page.fill('input[name=name_ar]', 'محطة اختبار');
  await page.fill('input[name=zone_en]', 'Test zone');
  await page.fill('input[name=zone_ar]', 'منطقة اختبار');
  await page.fill('textarea[name=before_en]', 'Ask staff first.');
  await page.fill('textarea[name=before_ar]', 'اسأل الموظف أولًا.');
  await page.fill('textarea[name=how_en]', 'One.\nTwo.');
  await page.fill('textarea[name=how_ar]', 'واحد.\nاثنان.\nثلاثة.');
  await page.fill('input[name=video_url]', 'http://example.com/video');
  await page.fill('input[name=video_source]', 'Fictional test source');
  const image = await sharp({ create: { width: 256, height: 256, channels: 3, background: '#2c3a22' } }).png().toBuffer();
  const save = page.getByRole('button', { name: 'Save equipment' });
  const error = page.locator('#machine-form > [role=alert]');

  await page.setInputFiles('input[name=image]', { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not an image') });
  await expect(error).toHaveText('Use a PNG, JPEG or WebP image up to 2 MB.');
  await page.setInputFiles('input[name=image]', { name: 'tile.png', mimeType: 'image/png', buffer: image });
  await save.click();
  await expect(error).toHaveText('How to use needs exactly three steps in each language.');
  await page.fill('textarea[name=how_en]', 'One.\nTwo.\nThree.');
  await save.click();
  await expect(error).toHaveText('Enter a valid HTTPS video URL.');
  await page.fill('input[name=video_url]', 'https://www.youtube.com/watch?v=HxsFneJFM2c');
  await shot(page, 'equipment-add');
  await save.click();
  await toast(page, 'Equipment saved.');
  await expect(page).toHaveURL(/\/admin\/machines\/M07$/);
  await expect(page.getByRole('heading', { name: 'Test Cable Station' }).first()).toBeVisible();

  await page.goto('/admin/machines/M07/edit');
  await expect(page.locator('input[name=slug]')).toHaveValue('/machines/test-cable-station');
  await page.fill('input[name=name_en]', 'Test Cable Station Renamed');
  await shot(page, 'equipment-edit');
  await page.getByRole('button', { name: 'Save equipment' }).click();
  await toast(page, 'Equipment saved.');

  const anon = await open(browser, 'anon');
  await anon.goto('/machines/test-cable-station');
  await expect(anon.getByRole('heading', { name: 'Test Cable Station Renamed' })).toBeVisible();
  await expect.poll(() => anon.locator('.large-photo img').evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBe(256);
});
