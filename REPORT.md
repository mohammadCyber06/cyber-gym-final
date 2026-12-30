# CYBER GYM — run report

| Item | Value |
|---|---|
| Live application | https://app.cyber-gym-moh.workers.dev |
| Worker | `app`, version `ff82d04e-d9ee-4b37-bc5f-6de308fe87a3` |
| Supabase project | `cyber-gym-final` (`sgzwwxtvnsbrbvufydpm`) |
| Repository | https://github.com/mohammadCyber06/cyber-gym-final |
| Date of run | 2026-12-30 |
| Logins | ignored file `credentials.local.md` (not in Git) |

## Results in short

- Nine of the ten official checks pass by automated test. **A01 (phone over cellular data) needs a person.**
- Unit 14/14, integration 26/26. All 61 acceptance tests passed on the final live version, but not in one
  uninterrupted run: the last full pass was 59/61, and both failures (a dropped network on the test machine)
  passed on rerun.
- Pending a person: phone and camera checks, Add to Home Screen, video playback on a device.
- Pending a qualified gym coach: all six machine texts and videos.

**Model note.** The approved setup was Opus (High) for planning and Sonnet (Medium) for execution. The session
switched from Opus 5.6 to Sonnet 5.6 during planning, before the plan was written. I did not change it.

## Final test runs

| Check | Command | Result |
|---|---|---|
| Clean install | `npm.cmd ci` | PASS: 278 packages from the lockfile |
| Typecheck | `npm.cmd run typecheck` | PASS |
| Lint | `npm.cmd run lint` | PASS |
| Unit | `npm.cmd test` | 14/14 passed |
| Integration (real project) | `npm.cmd run test:integration` | 26/26 passed |
| Seed rerun | `npm.cmd run seed` | PASS: 8 members, 8 periods, 8 receipts, 6 machines, 8 workout items, 3 accounts, unchanged |
| Acceptance, local build | `npm.cmd run test:e2e` | 61/61 passed (before the last two fixes) |
| Acceptance, live site | `BASE_URL=… npm.cmd run test:e2e` | Last full pass 59/61; the 2 failures were `net::ERR_NETWORK_CHANGED` on page load and passed on rerun |
| Bundle secret scan | `tsx scripts/scan-secrets.ts dist` | PASS: 9 files, no secret key, mailbox or password |

## Official ten checks

| ID | Requirement | Actual | Status | Evidence |
|---|---|---|---|---|
| A01 | Opens on a phone over cellular data | Live HTTPS routes answer 200 from this machine; no phone test | **PENDING PHYSICAL** | — |
| A02 | Expiring members first, without scrolling | Lina (CG-1003) then Rana (CG-1001), both rows inside 1440x900 and 1366x768, Renew fully visible | PASS | `evidence/screens/dashboard-first-view_*.png` |
| A03 | Early renewal adds exactly 30 days | 16 Jan – 14 Feb 2027, 36 days inclusive | PASS | `renewal-preview`, `renewal-after` |
| A04 | Expired renewal previews both dates | Default 10 Jan – 8 Feb; chosen 12 Jan – 10 Feb, scheduled; debt blocks until full payment and reason | PASS | `renewal-expired-override` |
| A05 | 20 JOD recorded once | Month 130 → 150, one 20 JOD receipt, balance −15.00 | PASS | tests `02-official` |
| A06 | Member sees the same last day | 14 Feb 2027 and 36 days in a separate session | PASS | `member-home` |
| A07 | Assigned exercise reaches the member | Tue–Thu plan appears on the matching days; opens the machine page | PASS | `weekly-editor`, `member-workout` |
| A08 | Two QR codes open the right machines | All six decoded from the live site and opened without login. Not scanned with a camera | PASS (automated); physical scan **PENDING PHYSICAL** | `evidence/qr/` |
| A09 | No access to another member | No other member's name in any response or screen; direct table and function calls denied | PASS | tests `02-official`, `business` |
| A10 | Usable at 390px | No sideways page scroll, touch targets at least 44px on phone widths | PASS (emulated) | `evidence/screens/*_390x844.webp` |

## Business and transaction checks

| ID | Actual | Status |
|---|---|---|
| B01 | 17 Dec + 30 days ends 15 Jan; 1 day on the 15th, expired on the 16th; leap and year crossings correct | PASS (unit) |
| B02 | 0, negative, 35.01, three decimals, blank and `1e1` refused with no change; 0.01, 20, 27.99, 28, 29.75, 35 give debt 34.99, 15, 7.01, 7, 5.25, 0 with 30 days | PASS (integration) |
| B03 | Debt blocks; missing reason and partial override refused; full payment with reason audited; no stacking | PASS (integration) |
| B04 | 15 settled, 15 → 10 partly settled; zero and over-balance refused; periods unchanged | PASS (integration, UI) |
| B05 | Receipt date decides the cash month only; future and too-early receipts refused | PASS (integration) |
| B06 | Double click, same-operation retry, reload during unknown outcome and two staff tabs record once | PASS (integration, UI) |
| B07 | Injected write fault rolls back everything; lost connection before and after commit resolved by operation ID | PASS (integration, UI) |
| B08 | Invalid input leaves no account or cash; two concurrent submissions make one account | PASS |
| B08 (write fault) | With a failing write injected after member, period and receipt, account creation left no auth user, profile or member; the same path without the fault created them | PASS (integration) |
| B09 | Next renewal starts after the latest booked end; a future period with a gap is not active | PASS (integration, unit) |
| B10 | Contact edit keeps periods and receipts; settlement adds one receipt | PASS (UI) |
| B11 | Live site at 10 Jan 2027: 6 active, 2 expiring, 2 expired, 130.00 JOD, 25 JOD debt | PASS, `evidence/final-check.json` |

## Screens, permissions and design

| ID | Actual | Status |
|---|---|---|
| C01 | Login errors, password toggle, role from the account not the tab, reload, logout, back button, start address | PASS |
| C02 | Row Level Security on every table; members and anonymous cannot write, set the date, upload or change roles | PASS |
| C03 | Add member with first payment; new account signs in at once from a second context; future start; duplicates refused; search and filter | PASS |
| C03a | No reservation, wrong, expired, reused, other email, forged role, anonymous and phone signup all rejected with no rows; only email auth enabled | PASS |
| C04 | Bilingual search, category, add and edit with image, bad file and URL refused, slug unchanged on rename | PASS |
| C05 | Six cards, per-machine and batch print, live HTTPS addresses | PASS |
| C06 | Independent days, save one or all seven atomically, failed save changes nothing, stale plan refused, unsaved warning | PASS |
| C07 | Today marked apart from the selected day; rest and empty states; expired member keeps access without renew or pay | PASS |
| C08 | Covered by the flows in `02`, `03`, `05` run against the live site | PASS |
| C09 | Offline banner, no false success, load errors distinct from empty results | PASS |
| C10 | Manifest, icons, service worker, static and public images only in caches, offline start, update replaces the old cache, install guidance | PASS; Add to Home Screen **PENDING PHYSICAL** |
| D00 | 100 captures of the unchanged prototype; prototype tests pass | PASS, `evidence/baseline/` |
| D01 | Side-by-side pairs for seven screens | PASS, `evidence/comparison.md` |
| D02 / D07 | 19 screens, 10 viewports, both themes and languages; hero fills the card and was inspected at phone sizes in both directions | PASS (Chromium emulation only) |
| D03 | Dark default everywhere, independent theme memory, visible focus, dialog focus and Escape | PASS |
| D04 | 48 segments, count-up, expired 0, reduced motion shows final values | PASS |
| D05 | Glow follows the mouse on both themes, clicks pass through, none for touch or reduced motion | PASS |
| D06 / D06a | English default, Arabic RTL with Western digits, drafts kept across language change, states | PASS |

## Delivery gates

| ID | Actual | Status |
|---|---|---|
| E01 | Migrations applied and up to date; `config diff` shows no declared change; seed idempotent | PASS |
| E02 | Deployed with `wrangler deploy`; `app` did not exist before the first deploy; deep links load | PASS |
| E03 | This report, `README.md`, `ASSUMPTIONS.md`, comparison, QR PDF, video list, demo and review template | PASS |
| Locked inputs | `design-reference/`, `docs/`, `RUN_PROMPT.md` unchanged since `prompt-lock` (35 file hashes match); tag not moved | PASS |
| E04 / E05 | Archive, `/export`, human review and demo | trainee, after stop |

## Defects found by testing and fixed during the run

1. Database grants missing for the seed role.
2. Navigation crashed because a scroll call's return value was used as a cleanup function.
3. Arabic crashed on "0 days" (missing plural form).
4. Sideways page scroll from a hidden table header; Arabic renewal timeline overflow at 320px.
5. Member hero text clipped on phones; header wrapped at 360px; unreadable label on the tallest chart bar.
6. Submitting the new-member form before the preview loaded showed a false "could not save".
7. Cursor glow stayed on under reduced motion (inherited from V5).
8. Search boxes under 44px; athlete's head cropped on wide heroes.
9. Login email on the edit form was not tagged for masking (caught before any screenshot was committed).
10. Offline start failed on the live host only: the host redirects `/index.html`, so the worker had cached an unusable response.
11. The Renew shortcut in the expiring list was cut off between 1180px and 1440px.

## Things that went wrong in the testing itself

- I cleared the shared test date while the first viewport run was using it. I restored it and reran the whole matrix.
- First live run of the final version: 57 passed, 4 failed. Two failures logged `net::ERR_NETWORK_CHANGED`; the two
  sign-in failures left no page snapshot, so their cause is inferred (same run, unchanged code), not proven.
  Rerunning the two affected files gave 19 passed and 2 failed with the same network error in other tests; those
  passed on their own. The next full pass gave 59 passed and 2 more of the same error, again passing on rerun.
  The previous deployed version, which differs only in the expiring-list styling, had a clean 61/61 run.
- The B08 write-fault test inserts into `auth.users` inside a transaction that is rolled back, to run the real
  provisioning trigger. The application itself never does this, and nothing persists.

## Approved differences from V5

Dashboard section order; 44px touch targets; member hero correction; outstanding debt as a line on the cash card.

## Other differences from V5

- Member hero grows with its content (minimum height instead of a fixed 190px); RTL headline is 32px.
- Compact member header at 380px and below; the renewal timeline stacks at 400px and below.
- Tighter cells and, from 1101 to 1240px, stacked panels for the expiring list.
- The chart's tallest value label has a darker colour. Arabic heroes keep text on the left (see `ASSUMPTIONS.md`).
- Removed prototype-only parts: demo login, date control, reset data, QR address input, hash routes.
- Added with existing styles: debt settlement, account fields, language switch, offline, error and install states.
- V5's renewal decided "early" from the receipt date; the specification's rule (today) is used instead.

## Not verified

- Phone over cellular data, camera scan of printed cards, Add to Home Screen, video playback on a device.
- Safari, Firefox, Edge and real Android or iOS browsers. All browser results are Playwright Chromium.
- Qualified gym coach review of the six machine texts and videos (`evidence/video-sources.md`). Required before
  real customer use.
- QR codes were decoded from the card images on the live print page, not from a re-rendered PDF.
