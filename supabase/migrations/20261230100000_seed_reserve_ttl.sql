-- Lets the local seed script create an already expired authorization for the rejection test.
-- Still service_role only.

drop function public.seed_reserve(text, text, text);

create function public.seed_reserve(
  p_kind text, p_email text, p_member_number text default null, p_ttl_seconds integer default 600
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_email text := lower(btrim(p_email));
begin
  if p_kind not in ('seed_reception', 'seed_member') or p_ttl_seconds > 600 then
    raise exception 'invalid_input';
  end if;
  delete from private.reservations x where x.consumed_at is null and (x.expires_at <= now() or x.email = v_email);
  insert into private.reservations (id, kind, email, token_hash, payload, expires_at)
  values (gen_random_uuid(), p_kind, v_email, sha256(convert_to(v_token, 'UTF8')),
          jsonb_strip_nulls(jsonb_build_object('member_number', p_member_number)),
          now() + make_interval(secs => p_ttl_seconds));
  return v_token;
end $$;

revoke all on function public.seed_reserve(text, text, text, integer) from public, anon, authenticated;
grant execute on function public.seed_reserve(text, text, text, integer) to service_role;
