import { mkdirSync } from 'node:fs';
import { expect, open, scenario, shot, test } from './fixtures';

scenario('2027-01-10');

type Page = import('@playwright/test').Page;
const SIZES = [
  [320, 568], [360, 800], [390, 844], [430, 932], [844, 390],
  [768, 1024], [1024, 768], [1366, 768], [1440, 900], [1920, 1080],
] as const;
const PHONES = SIZES.slice(0, 5);
const FULL_SETS = ['en-dark', 'en-light', 'ar-dark'];

const SCREENS = {
  reception: [
    ['dashboard', '/admin', '.stats'],
    ['members', '/admin/members', '#member-results tbody tr'],
    ['member-add', '/admin/members/new', '#member-form'],
    ['member-profile', '/admin/members/CG-1001', '[data-testid=balance]'],
    ['member-edit', '/admin/members/CG-1001/edit', '#member-form'],
    ['renewal', '/admin/renew/CG-1001', '#renew-form'],
    ['equipment', '/admin/machines', '.machine-card'],
    ['equipment-add', '/admin/machines/new', '#machine-form'],
    ['equipment-detail', '/admin/machines/M01', '.how-list'],
    ['equipment-edit', '/admin/machines/M01/edit', '#machine-form'],
    ['weekly-editor', '/admin/workouts/CG-1001', '#week-tabs'],
    ['qr-cards', '/admin/qr', '.qr-card'],
  ],
  rana: [
    ['member-home', '/me', '.member-dial'],
    ['member-workout', '/me/workout', '#member-day-content'],
    ['member-guide', '/me/guide', '.machine-card'],
    ['member-self', '/me/profile', '#install-secondary'],
  ],
  anon: [
    ['login-reception', '/login/reception', 'form'],
    ['login-member', '/login/member', 'form'],
    ['public-machine', '/machines/leg-press', '.how-list'],
  ],
} as const;

/** Horizontal overflow, clipped controls, small touch targets and non-Western digits. */
const inspect = (page: Page, checkTargets: boolean) =>
  page.evaluate((checkTargets) => {
    const problems: string[] = [];
    const root = document.documentElement;
    const width = root.clientWidth;
    if (root.scrollWidth - width > 1) problems.push(`page scrolls sideways by ${root.scrollWidth - width}px`);
    const scrolls = (e: Element) => {
      for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return true;
      }
      return false;
    };
    const name = (e: Element) => `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} "${(e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 24)}"`;
    for (const e of document.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea')) {
      const box = e.getBoundingClientRect();
      const style = getComputedStyle(e);
      if (!box.width || !box.height || style.visibility === 'hidden' || e.closest('.sr-only, .sidebar:not(.open)')) continue;
      if ((box.right > width + 1 || box.left < -1) && !scrolls(e)) problems.push(`clipped ${name(e)}`);
      const type = (e as HTMLInputElement).type;
      const control = e.matches('button, select, textarea, .btn, input') && !['checkbox', 'radio', 'file', 'hidden'].includes(type);
      if (checkTargets && control && box.height < 43.5) problems.push(`target ${Math.round(box.height)}px ${name(e)}`);
    }
    if (root.lang === 'ar' && /[\u0660-\u0669]/.test(document.body.innerText)) problems.push('non-Western digits');
    return [...new Set(problems)];
  }, checkTargets);

for (const who of ['reception', 'rana', 'anon'] as const) {
  for (const locale of ['en', 'ar'] as const) {
    for (const theme of ['dark', 'light'] as const) {
      test(`D02/D07/A10 ${who} screens fit every viewport (${locale}, ${theme})`, async ({ browser }) => {
        test.setTimeout(600_000);
        const page = await open(browser, who, { locale, theme, viewport: { width: 1440, height: 900 } });
        const problems: string[] = [];
        for (const [screen, path, ready] of SCREENS[who]) {
          await page.setViewportSize({ width: 1440, height: 900 });
          await page.goto(path);
          await expect(page.locator(ready).first()).toBeVisible();
          await page.waitForTimeout(who === 'rana' ? 1600 : 800);
          for (const [width, height] of SIZES) {
            await page.setViewportSize({ width, height });
            await page.waitForTimeout(120);
            const found = await inspect(page, width <= 430);
            if (found.length) {
              problems.push(`${screen} ${width}x${height}: ${found.join('; ')}`);
              await shot(page, `defect-${screen}`, 'test-results/defects');
            }
            // the member bottom bar must not cover the end of the page
            if (who === 'rana') {
              const covered = await page.evaluate(() => {
                window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
                const bar = document.querySelector('.member-nav')!.getBoundingClientRect();
                const last = document.querySelector('.member-content')!.lastElementChild!;
                const end = last.getBoundingClientRect().bottom;
                window.scrollTo({ top: 0, behavior: 'instant' });
                return Math.round(end - bar.top);
              });
              if (covered > 1) problems.push(`${screen} ${width}x${height}: bottom bar covers ${covered}px`);
            }
            const full = (width === 390 || width === 1440) && FULL_SETS.includes(`${locale}-${theme}`);
            if (full || (screen === 'dashboard' && width === 1366)) await shot(page, screen);
          }
        }
        expect(problems).toEqual([]);
      });
    }
  }
}

for (const locale of ['en', 'ar'] as const) {
  test(`D07 the member hero image fills the card at every phone size (${locale})`, async ({ browser }) => {
    const page = await open(browser, 'rana', { locale });
    await page.goto('/me');
    mkdirSync('evidence/screens/hero', { recursive: true });
    for (const [width, height] of PHONES) {
      await page.setViewportSize({ width, height });
      await expect(page.locator('#entry-layer')).toBeHidden();
      await page.waitForTimeout(1500);
      const fit = await page.evaluate(async () => {
        const card = document.querySelector('.member-hero')!.getBoundingClientRect();
        const layer = document.querySelector<HTMLElement>('.member-hero .hero-athlete')!;
        const image = layer.getBoundingClientRect();
        const style = getComputedStyle(layer);
        const url = /url\("([^"]+)"\)/.exec(style.backgroundImage)?.[1] ?? '';
        const loaded = await new Promise<number>((resolve) => {
          const img = new Image();
          img.onload = () => resolve(img.naturalWidth);
          img.onerror = () => resolve(0);
          img.src = url;
        });
        const text = document.querySelector('.member-hero-content')!.getBoundingClientRect();
        return {
          covers: image.left <= card.left + 1.5 && image.right >= card.right - 1.5 && image.top <= card.top + 1.5 && image.bottom >= card.bottom - 1.5,
          asset: url.split('/').pop(),
          size: style.backgroundSize,
          loaded: loaded > 0,
          textInside: text.top >= card.top - 1 && text.bottom <= card.bottom + 1,
        };
      });
      expect(fit, `${width}x${height}`).toMatchObject({ covers: true, asset: 'member-hero.png', size: 'cover', loaded: true, textInside: true });
      await page.locator('.member-hero').screenshot({ path: `evidence/screens/hero/member-hero_${locale}_${width}x${height}.png` });
    }
  });
}
