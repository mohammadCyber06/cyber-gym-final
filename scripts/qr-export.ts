/**
 * Prints the six delivery QR cards of the deployed site to a PDF and decodes each one.
 * Usage: tsx scripts/qr-export.ts https://the-live-origin
 */
import { chromium } from '@playwright/test';
import jsQR from 'jsqr';
import { mkdirSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { account } from '../tests/helpers/env';
import { signIn } from '../tests/e2e/shared';

const origin = process.argv[2] ?? '';
if (!/^https:\/\/[^/]+$/.test(origin)) throw new Error('Pass the live HTTPS origin');

const browser = await chromium.launch();
const page = await browser.newPage({ baseURL: origin, viewport: { width: 1440, height: 900 } });
await signIn(page, account('reception'), 'reception');
await page.goto('/admin/qr');
await page.locator('.qr-card').nth(5).waitFor();
await page.waitForTimeout(1500);

const lines = ['# Delivery QR cards', '', `Generated from ${origin}. Each code was decoded from the printed card canvas and then opened without a login.`, '', '| Machine | Decoded URL | Public page |', '|---|---|---|'];
const cards = page.locator('.qr-card');
if ((await cards.count()) !== 6) throw new Error('expected six cards');
if (await page.locator('.test-label').count()) throw new Error('cards are still labelled as non-delivery');
const anonymous = await (await browser.newContext({ baseURL: origin })).newPage();
for (let i = 0; i < 6; i++) {
  const card = cards.nth(i);
  const slug = (await card.getAttribute('data-slug'))!;
  const data = await card.locator('canvas').evaluate((c) => (c as HTMLCanvasElement).toDataURL('image/png'));
  const png = PNG.sync.read(Buffer.from(data.split(',')[1]!, 'base64'));
  const url = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data;
  if (url !== `${origin}/machines/${slug}`) throw new Error(`card ${slug} decodes to ${url}`);
  await anonymous.goto(url);
  const heading = await anonymous.locator('h1').first().textContent();
  await anonymous.locator('.how-list li').first().waitFor();
  lines.push(`| ${heading} | ${url} | opened |`);
}

mkdirSync('evidence/qr', { recursive: true });
await page.emulateMedia({ media: 'print' });
await page.pdf({ path: 'evidence/qr/CYBER-GYM-QR-CARDS.pdf', format: 'A4', printBackground: true, margin: { top: '10mm', bottom: '10mm', left: '10mm', right: '10mm' } });
writeFileSync('evidence/qr/decoded.md', `${lines.join('\n')}\n`);
await browser.close();
console.log('6 cards decoded and printed to evidence/qr/CYBER-GYM-QR-CARDS.pdf');
