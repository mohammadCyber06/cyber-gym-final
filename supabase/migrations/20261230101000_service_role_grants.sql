-- This project does not grant new tables to API roles by default.
-- The local seed script (service_role) needs table access for fixtures; no browser code holds that key.

grant select, insert, update, delete on public.profiles, public.members, public.packages, public.periods,
  public.receipts, public.allocations, public.override_audit, public.operations, public.machines,
  public.workout_days, public.workout_items, public.test_clock to service_role;
