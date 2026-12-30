
# CYBER GYM

Internal gym training application. Reception manages memberships, cash, equipment and weekly workouts on
desktop; members see their own membership, training and machine guidance on their phones. One responsive,
installable web app in English and Arabic (RTL). All data is fictional.

## Architecture

- React, TypeScript, Vite, React Router, Tailwind (plus the ported V5 stylesheet in `src/styles/v5.css`).
- Supabase: Postgres, Auth and Storage. Row Level Security on every table; all writes go through
  `security definer` functions with operation IDs, so a retry never records a payment twice.
- Members are created by reception: `reserve_member` issues a single-use authorization, a Before User
  Created hook and an `auth.users` trigger reject everything else and create the account, member,
  subscription and receipt in one transaction.
- Cloudflare Workers static assets with single-page-application fallback. No server code, no secret key.

| Path | Content |
|---|---|
| `src/` | Application |
| `supabase/migrations/` | Versioned SQL schema, functions and storage policies |
| `scripts/` | Seed, test date, secret scan, QR export, baseline capture |
| `tests/` | Unit, integration (real project) and Playwright acceptance tests |
| `design-reference/`, `docs/` | Locked inputs, unchanged |
| `evidence/` | Baseline and implementation screenshots, QR cards, video sources |
| `REPORT.md` | Requirement-by-requirement results |

## Setup

Windows PowerShell 5.1, Node 20 or newer. `.env.local` (ignored) holds `VITE_SUPABASE_URL`,
`VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` and `SEED_EMAIL_BASE`. The secret key is used only
by the local seed script.

```powershell
npm.cmd ci
npx.cmd supabase db push --remote
npx.cmd supabase config diff
npx.cmd supabase config push --yes
npm.cmd run seed
npm.cmd run dev
```

`config diff` must show only the Auth settings declared in `supabase/config.jsonc` before pushing.
The seed is safe to rerun. It writes new test logins to `credentials.local.md` (ignored, never commit it).

## Test date

Production uses the real Amman date. For the documented scenarios only:

```powershell
npm.cmd run test-date -- 2027-01-10
npm.cmd run test-date -- clear
```

## Tests

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run test:integration
npm.cmd run build
npm.cmd run test:e2e
```

Integration and end-to-end tests run against the real Supabase project, one at a time, and remove what they
created. To run the acceptance tests against a deployed site set `$env:BASE_URL` to its origin first.

## Deploy

```powershell
npm.cmd run build
npx.cmd wrangler deploy
npx.cmd tsx scripts/qr-export.ts https://your-live-origin
```
