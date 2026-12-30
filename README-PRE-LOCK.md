# CYBER GYM — Review package (before the One Run)

This is the six-file preparation, not the implemented or deployed app. Do not start the run yet if any preflight item below is outstanding.

## Required six files
- RUN_PROMPT.md — sole master prompt to give Claude Code.
- docs/SPEC.md — functionality, permissions and business rules.
- docs/DESIGN.md — every screen, palette, behaviors, accessibility and V5 fidelity.
- docs/CONTENT.md — fictional seed content, six machines/videos, packages and weekday fixtures.
- docs/ACCEPTANCE.md — official ten checks plus runnable acceptance scenarios and evidence rules.
- docs/TECH.md — verbatim fixed stack supplied by manager; do not modify.

design-reference/ is the user's V5 source and original generated assets, copied without changes. Its local demo credentials are not production accounts. Its prototype payment and persistence logic is not production policy; SPEC and RUN_PROMPT define the approved financial and security behavior, not changes to the visual layout. docs/screens/ now contains 13 actual user-supplied screenshots (see its README). No screenshots have been fabricated.

## Review these explicit decisions before locking
1. **Review decision — positive cash range:** To satisfy the official 20 JOD check directly, this revision replaces the previously discussed 80% minimum with any positive cash from 0.01 JOD to the package price (no overpayment or zero). A normal 20-on-35 renewal gives 30 days, 15 debt and exactly +20 monthly cash. Do not accumulate a second debt. If existing debt, reception must settle it first or approve a fully paid new renewal with reason. The trainee accepted this revised amount rule before prompt-lock. No synthetic QA fixture.
2. Only reception has write access. Debt is displayed as one signed total, settled via one payment field. Partial settlements allowed; no overpayments. No separate admin role.
3. Add Member now REQUIRES initial subscription and a real immediately working member login with admin-entered email/password. Exactly three initial accounts are seeded; later staff-created accounts are additional. Fixed TECH still permits secret key ONLY in local seed script. The selected design uses the documented Supabase Auth Before User Created hook, guarded auth.users trigger and reception-authorized reservation (SPEC S02), no additional runtime secret or service. Verify this design during the final One Run before dependent features, including successful new member login, default gated signup, no partial rows, and continued reception session. The trainee has elected to skip the optional additional warm-up test. The manager has approved the project Auth configuration for this internal training (confirmed 2026-12-30): email confirmation disabled, not proof of mailbox ownership; email/password signup allowed only with server-side staff authorization, hook/trigger active first; other signup methods disabled. The run applies it automatically from `supabase/config.jsonc` and must prove that unauthorized signups are rejected. Manual hook activation is a fallback only if automatic configuration fails and the One Run rules permit it; otherwise report the blocker rather than using a weaker fallback.
4. The deployed app uses the real Amman date and has no date control, preset or scenario button. Only the local seed script can set the shared test date used for the Jan 10/11 2027 acceptance fixtures; it is cleared before freeze. Original 35/60/85 JOD package prices, exact V5 member/receipt/machine/weekly seed values preserved (flat seed workouts become Monday-only). Additional multi-day tests created through UI. Official A03/A05/A06 use the same direct 20 JOD renewal from an unchanged baseline. Two-decimal precision, receipt date separate from business start, oldest-first debt allocation internally.
5. Dark mode is first-use default for all. Light selectable. Full English default / Arabic second UI locale (RTL) including translated machine guidance; preserve V5 HTML structure/styles/animations/images in React migration, not a redesign. Source videos and guidance require qualified coach review; actual playback not verified.
6. 13 actual user screenshots included. All are dark mode; exact CSS viewport unknown. Phase 0 requires clean actual baseline captures in both themes and target viewports before implementation, including missing screens. Physical device/QR checks follow deployment.

### Official Supabase documentation for provisioning
- Before User Created Hook (SQL hook and reject rules): https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook
- Auth Hooks availability and permission model: https://supabase.com/docs/guides/auth/auth-hooks
- User management and auth.users trigger: https://supabase.com/docs/guides/auth/managing-user-data
- Authentication configuration / Confirm Email: https://supabase.com/docs/guides/auth/general-configuration

The Supabase Auth Hooks documentation lists Before User Created on Free and Pro; SQL hook support is documented. This confirms plan eligibility, not actual project configuration or atomic provisioning behavior. The user reports the basic warm-up is complete: real Supabase 3-machine read, deployed Worker, physical phone opened. Claude reported 8/8 local and deployed warm-up tests. That did NOT verify the additional member-account provisioning flow; the trainee elected to skip the optional extra warm-up test and verify it during the final One Run; document actual results. No final-project changes were performed while preparing this package. If the final project does not support the required behavior under TECH, mark blocked.

## Prepare accounts and tools (human, before the run)
Use work email, own free GitHub / Supabase / Cloudflare accounts, company-provided Claude Code plan and manager's model/effort. The manager sets the same model, effort and assignment duration for everyone; do not independently choose them. Approved setup (confirmed 2026-12-30): Opus at High effort for planning, Sonnet at Medium effort for implementation, one session, one plan approval. Two distinct Supabase projects, warm-up and final (never mix data). No credit card or paid infrastructure. Keep manager out of Owner/Admin membership unless separately authorized. Install Node.js >=20, Git, GitHub CLI, Cursor, Claude Code. Run warm-up in different folder/repository/project, read three device names from Supabase and deploy, open on physical phone. Fix warm-up freely. User reports the basic warm-up opens on phone. The optional additional warm-up provisioning check is waived by the trainee; final-run verification remains mandatory. Do not initiate final run until preflight complete.

Commands from the assignment, written for Windows PowerShell (`npm.cmd`/`npx.cmd` are the same tools as `npm`/`npx`; auth logins may be interactive). `supabase init` and `supabase link` are already done in this folder; do not repeat them.
```powershell
node -v
git --version
claude --version
gh auth status
npx.cmd supabase login
npx.cmd supabase projects list
npx.cmd wrangler login
npx.cmd playwright install chromium
```
Setup checked on 2026-12-30: the private, empty GitHub repository mohammadCyber06/cyber-gym-final exists and is set as `origin`; this folder is linked to final Supabase project ref sgzwwxtvnsbrbvufydpm. Warm-up project ref bdaouwbfjcjmmivmzpnd is NOT final. The final Worker name is `app` (no Worker with that name existed on 2026-12-30; the run checks again before its first deploy). Expected URL https://app.cyber-gym-moh.workers.dev; use the actual deployed URL. The warm-up Worker `cyber-gym-warmup` must never be overwritten. Include the Supabase scaffold in the pre-lock commit; verify no credentials included. Do not apply schema or build app before the run. In final folder create local ignored .env.local with actual values. Placeholder names in .env.example only. VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY for browser; SUPABASE_SECRET_KEY only local seed script; SEED_EMAIL_BASE (the controlled Gmail address without a +tag) only local seed/test scripts. Never paste secrets into Claude prompt/chat, print or commit. Fresh test credentials delivered via ignored local handoff, not in Git. If setup commands fail, fix before lock or consult manager.

## Pre-lock checklist
- Read all six docs against original assignment; use a separate review chat asking Claude to identify missing/ambiguous requirements without implementing code.
- Manager decisions are resolved: Auth settings, model and effort setup and one plan approval are confirmed (2026-12-30). Review supplied screenshots and verify navigation of V5, dark/light, weekly selector and pointer spotlight. Review all six video URLs, channel/publisher and same-type device match, with coach where possible (CONTENT C04). All six titles and channels were confirmed from YouTube metadata on 2026-12-30; playback, machine match and coach review remain PENDING. Watch all six before lock and resolve any broken sources.
- Confirm correct repo, branch, remote, final Supabase project, linked Cloudflare account, .gitignore, actual ignored .env.local, manager model/effort.
- Add no real personal information, credentials, logs, private env file. Check staged paths and diff by inspection without printing secrets.
- When the six documents/design/screens are fully reviewed, perform one initial commit and tag. The local repository, `main` branch and `origin` remote already exist, so do not run `git init` or `git remote add` again, and do not overwrite tags. Verify branch/remote and check tag does not exist.

```powershell
git remote -v
git branch --show-current
git tag --list prompt-lock
git check-ignore .env.local
git add -A
git diff --cached --check
git status --short
# Review staged paths/diff: no secrets, no .env.local or local credential handoff.
git commit -m "Lock CYBER GYM one-run specification and design"
git tag prompt-lock
git push -u origin main
git push origin prompt-lock
git status --porcelain
git rev-parse HEAD
git rev-parse 'prompt-lock^{commit}'
git ls-remote origin refs/tags/prompt-lock
```
If reviewer requires a different branch or setup, adapt before lock only. Never force push, overwrite or move tag. Actual initial tag must point to exact locked input commit and be pushed before starting Claude.

## One Run
Open Claude Code in final folder, in a terminal. Before pasting anything, set the approved model setup with these session commands: `/model opus`, `/effort high`, `/model sonnet`, `/effort medium`, `/model opusplan`. Then switch to plan mode with Shift+Tab. Approve the finished plan once. Claude Code saves effort per model, but its documentation does not state that the level switches automatically when execution starts, so check that Sonnet shows Medium and correct it with `/effort medium` if needed; that is not a new prompt. Give **whole RUN_PROMPT.md once** (e.g. paste complete text into Claude Code; the prompt directs it to read all files). During run approve intended in-project commands, no manual edit or “fix this” prompt. On usage limit type only continue; on interrupted internet/laptop resume same session with /resume then continue. For an unanswerable question, shortest answer based on locked files and log it. External outage rerun only manager approval with identical locked prompt. No new tasks. Agent implements, validates and integrates in phases; commits and pushes meaningful verified checkpoints during the same run. Multiple commits are compatible with the assignment's single-run rule, which requires one initial prompt-lock commit and the LAST commit tagged v1.0-final, not one implementation commit. Do not manually commit changes during the run. Agent releases only in the final deployment phase, tests actual HTTPS, commits/pushes final evidence and tag, then stops.
After actual deploy, final commit tagged v1.0-final, URL printed and agent stops: immediately archive GitHub repo, export full session /export run.txt, check no keys, hand in links/accounts privately/screenshot comparisons/QR/video sources/review/10-minute demo. No extra commit, code/CSS/text/database edit or deployment after stop. Human may use UI as normal. If it fails, hand in honest analysis rather than repairing.


## Earlier package review (revision 4 — historical record)
- Compared the six documents to the supplied bilingual original assignment (what to build, setup, prompt, grading and hand-in). Traceability and exact rubric weights are in ACCEPTANCE F/G. The original task’s embedded 10-rule prompt checker is a text-presence heuristic only. The previous RUN_PROMPT scored 9/10 alone (only exact color token absent); all six files scored 10/10. Revision 4 adds the actual V5 design token anchors, clarifies live QR timing, transaction outcomes, repeatable isolated test scenarios and the B10 cash assertion. Actual checker rerun: RUN_PROMPT.md alone 10/10; all six files together 10/10. The unchanged V5 tests also passed again. This is not a Claude execution or a live acceptance test. This is coverage review, not application execution or a passing grade.
- V5 source assets and 13 supplied WebP reference images preserved byte-for-byte; TECH unchanged. Unchanged V5 node test.js passed its business-rule, route-template, theme, dial, QR shape, weekly migration and member navigation checks. This is prototype evidence only (not real browser/production tests). No new app, repository, migration or deployment created here.
- The open items from that revision are replaced by the current readiness checklist below.


## Current status (pre-lock review of 2026-12-30)
Applied: approved dashboard order, real Amman date with a local-script-only test date, V5 navigation labels, plus-address logins, automatic Auth configuration, per-day and full-week workout saves, responsive fit and member-home hero correction. Payment, debt, renewal, date, authorization and transaction rules are preserved. TECH.md, V5 source, screenshots and assets are unchanged.

Readiness checklist (tick only what has actually been done):
- [x] Manager approved the Auth settings, Opus High / Sonnet Medium, and one plan approval.
- [x] Final repository, Supabase link and Worker name identified.
- [x] Video titles and channels confirmed from metadata.
- [x] `SEED_EMAIL_BASE` added to `.env.local`; all four variables present; Supabase URL contains sgzwwxtvnsbrbvufydpm.
- [x] `claude --version` works in the terminal used for the run; approved model and effort set.
- [x] All six videos played and matched to their machines by a person.
- [ ] Qualified coach review (required before real customer use).
- [x] Trainee approved the final documents; staged files reviewed for secrets.
- [ ] Initial commit and `prompt-lock` tag pushed.

Read-only `supabase config diff` on 2026-12-30 recognized the hook for the final project and showed only four declared changes: email confirmation off, 8-character minimum password, hook enabled, and hook address. Nothing was pushed.

Provable only during the run: that `supabase config push` activates the hook on the hosted project, and that Supabase accepts the plus-addresses.
