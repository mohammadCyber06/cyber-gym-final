# Assumptions

1. Arabic heroes keep their text over the dark left side (RTL text inside it), because the athlete is at the right of the photo and the photo must not be flipped.
2. Non-interactive Supabase pushes use `--yes`; the database fault test runs inside one rolled-back transaction and leaves no schema change.
3. Where V5 had no screen (settlement, login errors, offline, install help) the existing panel, modal and notice styles are reused.
