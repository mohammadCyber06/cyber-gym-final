/** Phase 0: capture the unchanged V5 prototype in both themes at the two reference viewports. */
import { chromium, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { serveReference } from './serve-reference.js';

const BASE = 'http://127.0.0.1:4180';
const OUT = 'evidence/baseline';
const viewports = [
  { name: '1440x900', width: 1440, height: 900 },
  { name: '390x844', width: 390, height: 844 },
];
const staffScreens: [string, string][] = [
  ['dashboard', '/staff/dashboard'],
  ['members', '/staff/members'],
  ['member-add', '/staff/members/new'],
  ['member-edit', '/staff/members/CG-1001/edit'],
  ['member-detail', '/staff/members/CG-1001'],
  ['renewal', '/staff/renew/CG-1001'],
  ['equipment', '/staff/machines'],
  ['equipment-add', '/staff/machines/new'],
  ['equipment-edit', '/staff/machines/M01/edit'],
  ['equipment-detail', '/staff/machines/M01'],
  ['workouts', '/staff/workouts/CG-1001'],
  ['qr', '/staff/qr'],
];
const memberScreens: [string, string][] = [
  ['member-home', '/member/subscription'],
  ['member-workout', '/member/workout'],
  ['member-guide', '/member/guide'],
  ['member-profile', '/member/profile'],
  ['public-machine', '/machine/M01'],
];

const settle = (page: Page) => page.waitForTimeout(1400);

async function go(page: Page, route: string) {
  await page.evaluate((r) => {
    location.hash = r;
  }, route);
  await settle(page);
}

const server = await serveReference();
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const log: string[] = ['Fixture: V5 demo data, demo date 2027-01-10, unchanged prototype.'];

for (const theme of ['dark', 'light'] as const) {
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: vp, serviceWorkers: 'block' });
    await context.addInitScript((t) => {
      localStorage.setItem('cyber-gym-theme-v3', JSON.stringify({ staff: t, member: t }));
    }, theme);
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const shot = async (name: string, fullPage = true) => {
      await page.screenshot({ path: `${OUT}/${name}_${theme}_${vp.name}.png`, fullPage });
      log.push(`${name}_${theme}_${vp.name}.png`);
    };

    await page.goto(`${BASE}/#/login/staff`);
    await settle(page);
    await shot('login-staff');
    await go(page, '/login/member');
    await shot('login-member');

    await go(page, '/login/staff');
    await page.fill('input[name=email]', 'admin@cyber.demo');
    await page.fill('input[name=password]', 'demo123');
    await page.click('.login-submit');
    await settle(page);
    for (const [name, route] of staffScreens) {
      await go(page, route);
      await shot(name);
      if (name === 'dashboard') await shot('dashboard-fold', false);
    }
    if (vp.width === 1440) {
      await go(page, '/staff/members');
      for (const [label, x, y] of [['a', 700, 380], ['b', 1150, 650]] as const) {
        await page.mouse.move(x, y, { steps: 6 });
        await page.waitForTimeout(150);
        await shot(`cursor-glow-${label}`, false);
      }
    }

    await page.evaluate(() => sessionStorage.clear());
    await page.goto(`${BASE}/#/login/member`);
    await page.reload();
    await settle(page);
    await page.fill('input[name=email]', 'rana@cyber.demo');
    await page.fill('input[name=password]', 'demo123');
    await page.click('.login-submit');
    await page.waitForTimeout(250);
    await shot('member-entrance', false);
    await settle(page);
    for (const [name, route] of memberScreens) {
      await go(page, route);
      await shot(name);
      if (name === 'member-home') await shot('member-home-fold', false);
    }
    await go(page, '/member/workout');
    await page.click('[data-member-day="Monday"]');
    await shot('member-workout-monday');
    await page.click('.full-week summary');
    await shot('member-workout-fullweek');

    log.push(`page errors ${theme} ${vp.name}: ${errors.length ? errors.join('; ') : 'none'}`);
    await context.close();
  }
}

await writeFile(`${OUT}/index.txt`, log.join('\n') + '\n');
await browser.close();
server.close();
console.log(log.filter((l) => l.startsWith('page errors')).join('\n'));
console.log(`${log.filter((l) => l.endsWith('.png')).length} screenshots`);
