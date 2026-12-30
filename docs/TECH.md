# TECH  (fixed for everyone, do not change)

- One web app for desktop and mobile: React, TypeScript, Vite,
  React Router, Tailwind CSS. Installable as a PWA.
- Routes: /admin for reception, /me for members,
  /machines/:slug is public and needs no login.
- Supabase (free plan) for database, auth and storage.
  All schema changes are SQL files in supabase/migrations,
  applied with: npx supabase db push --remote
- Row Level Security is ON for every table. A member can read only
  their own data. Only the reception role can write.
- The browser uses only VITE_SUPABASE_URL and
  VITE_SUPABASE_PUBLISHABLE_KEY. The secret key is read from
  .env.local by the local seed script only. Never commit it,
  print it, or send it to the browser.
- The seed script creates 1 reception and 2 member test users with
  confirmed emails, plus everything in docs/CONTENT.md.
- Dates are stored as DATE in time zone Asia/Amman. Currency is JOD.
- Deploy to Cloudflare Workers static assets with
  npx wrangler deploy, using single-page-application fallback so
  that /machines/leg-press opens directly.
- QR codes contain the live site URL. A slug never changes.
- Use Playwright for screenshots and for the acceptance tests.
- No paid services and nothing that needs a card.
