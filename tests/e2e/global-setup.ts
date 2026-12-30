import { chromium, type FullConfig } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { account, seedTool } from '../helpers/env';
import { BASELINE, signIn, stateFile } from './shared';

/** Remembers the clean database once, and signs the three seed accounts in once (rate limits). */
export default async function setup(config: FullConfig) {
  mkdirSync('test-results/auth', { recursive: true });
  seedTool('test-date', 'clear');
  seedTool('snapshot', BASELINE);
  const browser = await chromium.launch();
  const baseURL = config.projects[0]!.use.baseURL!;
  for (const who of ['reception', 'rana', 'omar'] as const) {
    const context = await browser.newContext({ baseURL });
    const page = await context.newPage();
    await signIn(page, account(who), who === 'reception' ? 'reception' : 'member');
    await context.storageState({ path: stateFile(who) });
    await context.close();
  }
  await browser.close();
}
