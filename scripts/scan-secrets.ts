/** Looks for the seed mailbox, the secret key and test passwords in files. Never prints a value. */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const envText = readFileSync('.env.local', 'utf8');
const read = (name: string) =>
  new RegExp(`^${name}=(.*)$`, 'm').exec(envText)?.[1]?.trim().replace(/^["']|["']$/g, '') ?? '';

const needles: [string, string][] = [];
const mailbox = read('SEED_EMAIL_BASE').toLowerCase();
if (mailbox) needles.push(['mailbox', mailbox], ['mailbox alias', `${mailbox.split('@')[0]}+`]);
if (read('SUPABASE_SECRET_KEY')) needles.push(['secret key', read('SUPABASE_SECRET_KEY').toLowerCase()]);
if (existsSync('credentials.local.md')) {
  for (const m of readFileSync('credentials.local.md', 'utf8').matchAll(/^\| (?:reception|rana|omar) \| \S+ \| (\S+) \|/gm)) {
    needles.push(['test password', m[1]!.toLowerCase()]);
  }
}
if (!needles.length) throw new Error('nothing to scan for');

const walk = (path: string): string[] =>
  statSync(path).isDirectory() ? readdirSync(path).flatMap((n) => walk(join(path, n))) : [path];

const args = process.argv.slice(2);
const files = args.length
  ? args.flatMap(walk)
  : execFileSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACMR'], { encoding: 'utf8' }).split('\n').filter(Boolean);

let hits = 0;
for (const file of files) {
  const text = readFileSync(file).toString('latin1').toLowerCase();
  const found = [...new Set(needles.filter(([, value]) => text.includes(value)).map(([kind]) => kind))];
  if (/sb_secret_[a-z0-9_-]{10,}/.test(text)) found.push('secret key pattern');
  if (found.length) {
    hits++;
    console.log(`FOUND in ${file}: ${found.join(', ')}`);
  }
}
console.log(`scanned ${files.length} files, ${hits} with findings`);
process.exit(hits ? 1 : 0);
