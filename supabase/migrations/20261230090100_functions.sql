-- Business operations, provisioning gate and auth.users trigger.
-- Errors are raised with a short code as the message; the client translates them.

create function private.effective_today() returns date
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select c.test_date from public.test_clock c),
    (now() at time zone 'Asia/Amman')::date
  )
$$;

create function private.require_reception() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.is_reception() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

-- Exact decimal input: more than two decimals is rejected, never rounded.
create function private.parse_amount(p text) returns numeric
language plpgsql immutable set search_path = '' as $$
begin
  if p is null or p !~ '^[0-9]{1,7}(\.[0-9]{1,2})?$' then
    raise exception 'invalid_amount';
  end if;
  return p::numeric(10, 2);
end $$;

create function private.member_balance(p_member uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(p.price - coalesce(a.paid, 0)), 0)::numeric(10, 2)
  from public.periods p
  left join lateral (
    select sum(x.amount) as paid from public.allocations x where x.period_id = p.id
  ) a on true
  where p.member_id = p_member
$$;

-- Returns the stored result of an already committed operation, or null.
create function private.prior_result(p_op uuid, p_kind text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r public.operations;
begin
  if p_op is null then raise exception 'invalid_input'; end if;
  select * into r from public.operations where id = p_op;
  if not found then return null; end if;
  if r.actor <> auth.uid() or r.kind <> p_kind then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return r.result;
end $$;

-- ---------------------------------------------------------------- reads

create function public.app_clock() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'today', private.effective_today(),
    'simulated', exists (select 1 from public.test_clock c where c.test_date is not null)
  )
$$;

create function public.my_balance() returns numeric
language sql stable security definer set search_path = '' as $$
  select private.member_balance(private.my_member_id())
$$;

create function public.operation_status(p_op uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_actor uuid := private.require_reception();
  r public.operations;
begin
  select * into r from public.operations where id = p_op and actor = v_actor;
  if found then
    return jsonb_build_object('status', 'committed', 'kind', r.kind, 'result', r.result);
  end if;
  if exists (
    select 1 from private.reservations x
    where x.id = p_op and x.actor = v_actor and x.consumed_at is null and x.expires_at > now()
  ) then
    return jsonb_build_object('status', 'pending');
  end if;
  return jsonb_build_object('status', 'not_found');
end $$;

-- ---------------------------------------------------------------- renewal

create function private.renewal_quote(p_member uuid, p_package text, p_receipt date, p_start date)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := private.effective_today();
  m public.members;
  k public.packages;
  v_latest date;
  v_early boolean;
  v_start date;
begin
  select * into m from public.members where id = p_member;
  if not found then raise exception 'not_found'; end if;
  select * into k from public.packages where id = p_package;
  if not found then raise exception 'invalid_package'; end if;
  if p_receipt is null then raise exception 'invalid_date'; end if;
  if p_receipt > v_today then raise exception 'receipt_future'; end if;

  select max(end_date) into v_latest from public.periods where member_id = p_member;
  -- Early renewal is decided by the effective date, never by the receipt date.
  v_early := v_latest is not null and v_latest >= v_today;
  v_start := case when v_early then v_latest + 1 else coalesce(p_start, v_today) end;
  if v_start < v_today then raise exception 'start_past'; end if;
  if v_start > v_today + 3650 then raise exception 'invalid_date'; end if;

  return jsonb_build_object(
    'today', v_today,
    'early', v_early,
    'latest_end', v_latest,
    'start', v_start,
    'end', v_start + k.days - 1,
    'days', k.days,
    'price', k.price::text,
    'balance', private.member_balance(p_member)::text,
    'version', m.version
  );
end $$;

create function public.preview_renewal(p_member uuid, p_package text, p_receipt date, p_start date)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_reception();
  return private.renewal_quote(p_member, p_package, p_receipt, p_start);
end $$;

create function public.commit_renewal(
  p_op uuid, p_member uuid, p_package text, p_receipt date, p_start date,
  p_amount text, p_expected_version integer, p_override_reason text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := private.require_reception();
  v_prior jsonb;
  m public.members;
  q jsonb;
  v_amount numeric(10, 2);
  v_price numeric(10, 2);
  v_balance numeric(10, 2);
  v_reason text := nullif(btrim(coalesce(p_override_reason, '')), '');
  v_period uuid;
  v_receipt uuid;
  v_new_debt numeric(10, 2);
  v_result jsonb;
begin
  v_prior := private.prior_result(p_op, 'renewal');
  if v_prior is not null then return v_prior; end if;

  select * into m from public.members where id = p_member for update;
  if not found then raise exception 'not_found'; end if;
  -- A concurrent retry of the same intent may have committed while we waited for the lock.
  v_prior := private.prior_result(p_op, 'renewal');
  if v_prior is not null then return v_prior; end if;

  if m.version is distinct from p_expected_version then raise exception 'stale_preview'; end if;
  q := private.renewal_quote(p_member, p_package, p_receipt, p_start);
  if p_start is distinct from (q ->> 'start')::date then
    raise exception 'stale_preview';
  end if;

  v_amount := private.parse_amount(p_amount);
  v_price := (q ->> 'price')::numeric;
  v_balance := (q ->> 'balance')::numeric;
  if v_amount <= 0 then raise exception 'invalid_amount'; end if;
  if v_amount > v_price then raise exception 'overpayment'; end if;
  if v_balance > 0 then
    -- No debt accumulation: an override needs a reason and the full new price.
    if v_reason is null then raise exception 'debt_block'; end if;
    if length(v_reason) > 500 then raise exception 'invalid_input'; end if;
    if v_amount <> v_price then raise exception 'override_requires_full'; end if;
  end if;

  insert into public.periods (member_id, package_id, days, price, start_date, end_date, operation_id)
  values (p_member, p_package, (q ->> 'days')::int, v_price, (q ->> 'start')::date, (q ->> 'end')::date, p_op)
  returning id into v_period;

  insert into public.receipts (member_id, period_id, purpose, amount, receipt_date, operation_id, recorded_by)
  values (p_member, v_period, 'renewal', v_amount, p_receipt, p_op, v_actor)
  returning id into v_receipt;

  insert into public.allocations (receipt_id, period_id, amount) values (v_receipt, v_period, v_amount);

  v_new_debt := v_price - v_amount;
  if v_balance > 0 then
    insert into public.override_audit
      (member_id, period_id, actor, effective_date, previous_balance, projected_balance, reason, operation_id)
    values (p_member, v_period, v_actor, (q ->> 'today')::date, v_balance, v_balance + v_new_debt, v_reason, p_op);
  end if;

  update public.members set version = version + 1 where id = p_member;

  v_result := jsonb_build_object(
    'member_id', p_member, 'period_id', v_period, 'receipt_id', v_receipt,
    'start', q ->> 'start', 'end', q ->> 'end',
    'paid', v_amount::text, 'balance', (v_balance + v_new_debt)::numeric(10, 2)::text
  );
  insert into public.operations (id, actor, kind, result) values (p_op, v_actor, 'renewal', v_result);
  return v_result;
end $$;

-- ---------------------------------------------------------------- debt settlement

create function public.commit_settlement(
  p_op uuid, p_member uuid, p_amount text, p_receipt date, p_expected_version integer
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := private.require_reception();
  v_today date := private.effective_today();
  v_prior jsonb;
  m public.members;
  v_amount numeric(10, 2);
  v_balance numeric(10, 2);
  v_oldest_receipt date;
  v_receipt uuid;
  v_left numeric(10, 2);
  v_part numeric(10, 2);
  r record;
  v_result jsonb;
begin
  v_prior := private.prior_result(p_op, 'settlement');
  if v_prior is not null then return v_prior; end if;

  select * into m from public.members where id = p_member for update;
  if not found then raise exception 'not_found'; end if;
  v_prior := private.prior_result(p_op, 'settlement');
  if v_prior is not null then return v_prior; end if;

  if m.version is distinct from p_expected_version then raise exception 'stale_preview'; end if;
  v_balance := private.member_balance(p_member);
  if v_balance <= 0 then raise exception 'no_debt'; end if;
  v_amount := private.parse_amount(p_amount);
  if v_amount <= 0 then raise exception 'invalid_amount'; end if;
  if v_amount > v_balance then raise exception 'over_balance'; end if;
  if p_receipt is null then raise exception 'invalid_date'; end if;
  if p_receipt > v_today then raise exception 'receipt_future'; end if;

  select rc.receipt_date into v_oldest_receipt
  from public.periods p
  join public.receipts rc on rc.period_id = p.id
  where p.member_id = p_member
    and p.price > coalesce((select sum(a.amount) from public.allocations a where a.period_id = p.id), 0)
  order by p.start_date
  limit 1;
  if p_receipt < v_oldest_receipt then raise exception 'receipt_before_purchase'; end if;

  insert into public.receipts (member_id, period_id, purpose, amount, receipt_date, operation_id, recorded_by)
  values (p_member, null, 'settlement', v_amount, p_receipt, p_op, v_actor)
  returning id into v_receipt;

  v_left := v_amount;
  for r in
    select p.id, p.price - coalesce((select sum(a.amount) from public.allocations a where a.period_id = p.id), 0) as due
    from public.periods p
    where p.member_id = p_member
    order by p.start_date
  loop
    exit when v_left <= 0;
    continue when r.due <= 0;
    v_part := least(r.due, v_left);
    insert into public.allocations (receipt_id, period_id, amount) values (v_receipt, r.id, v_part);
    v_left := v_left - v_part;
  end loop;

  update public.members set version = version + 1 where id = p_member;

  v_result := jsonb_build_object(
    'member_id', p_member, 'receipt_id', v_receipt,
    'paid', v_amount::text, 'balance', (v_balance - v_amount)::numeric(10, 2)::text
  );
  insert into public.operations (id, actor, kind, result) values (p_op, v_actor, 'settlement', v_result);
  return v_result;
end $$;

-- ---------------------------------------------------------------- member contacts

create function public.update_member(
  p_op uuid, p_member uuid, p_name text, p_phone text, p_contact_email text, p_expected_version integer
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := private.require_reception();
  v_prior jsonb;
  m public.members;
  v_result jsonb;
begin
  v_prior := private.prior_result(p_op, 'update_member');
  if v_prior is not null then return v_prior; end if;
  select * into m from public.members where id = p_member for update;
  if not found then raise exception 'not_found'; end if;
  v_prior := private.prior_result(p_op, 'update_member');
  if v_prior is not null then return v_prior; end if;
  if m.version is distinct from p_expected_version then raise exception 'stale_preview'; end if;
  if btrim(coalesce(p_name, '')) = '' then raise exception 'name_required'; end if;
  if btrim(coalesce(p_phone, '')) = '' then raise exception 'phone_required'; end if;
  if coalesce(p_contact_email, '') !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'invalid_email';
  end if;

  update public.members
  set full_name = btrim(p_name), phone = btrim(p_phone), contact_email = btrim(p_contact_email),
      version = version + 1
  where id = p_member;

  v_result := jsonb_build_object('member_id', p_member);
  insert into public.operations (id, actor, kind, result) values (p_op, v_actor, 'update_member', v_result);
  return v_result;
end $$;

-- ---------------------------------------------------------------- weekly workouts

-- p_days: [{"weekday":1,"expected_version":0,"machines":["uuid", ...]}], one day or all seven.
create function public.save_workout(p_op uuid, p_member uuid, p_days jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := private.require_reception();
  v_prior jsonb;
  d jsonb;
  v_day smallint;
  v_current integer;
  v_machines uuid[];
  v_versions jsonb := '{}'::jsonb;
  v_result jsonb;
begin
  v_prior := private.prior_result(p_op, 'workout');
  if v_prior is not null then return v_prior; end if;
  perform 1 from public.members where id = p_member for update;
  if not found then raise exception 'not_found'; end if;
  v_prior := private.prior_result(p_op, 'workout');
  if v_prior is not null then return v_prior; end if;

  if jsonb_typeof(p_days) <> 'array' or jsonb_array_length(p_days) not in (1, 7) then
    raise exception 'invalid_input';
  end if;
  if (select count(distinct x ->> 'weekday') from jsonb_array_elements(p_days) x) <> jsonb_array_length(p_days) then
    raise exception 'invalid_input';
  end if;

  for d in select * from jsonb_array_elements(p_days) loop
    v_day := (d ->> 'weekday')::smallint;
    if v_day is null or v_day not between 1 and 7 then raise exception 'invalid_input'; end if;
    select version into v_current from public.workout_days where member_id = p_member and weekday = v_day;
    if coalesce(v_current, 0) is distinct from (d ->> 'expected_version')::integer then
      raise exception 'stale_preview';
    end if;
    select coalesce(array_agg(value::uuid), '{}') into v_machines
    from jsonb_array_elements_text(d -> 'machines');
    if cardinality(v_machines) <> (select count(distinct u) from unnest(v_machines) u) then
      raise exception 'duplicate_machine';
    end if;

    insert into public.workout_days (member_id, weekday, version) values (p_member, v_day, 1)
    on conflict (member_id, weekday) do update
      set version = public.workout_days.version + 1, updated_at = now();
    delete from public.workout_items where member_id = p_member and weekday = v_day;
    insert into public.workout_items (member_id, weekday, machine_id)
    select p_member, v_day, u from unnest(v_machines) u;
    v_versions := v_versions || jsonb_build_object(v_day::text, coalesce(v_current, 0) + 1);
  end loop;

  v_result := jsonb_build_object('member_id', p_member, 'versions', v_versions);
  insert into public.operations (id, actor, kind, result) values (p_op, v_actor, 'workout', v_result);
  return v_result;
end $$;

-- ---------------------------------------------------------------- machines

create function private.text_lines(p jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(btrim(value) order by ord) filter (where btrim(value) <> ''), '{}')
  from jsonb_array_elements_text(coalesce(p, '[]'::jsonb)) with ordinality as t(value, ord)
$$;

create function public.save_machine(p_op uuid, p_id uuid, p_data jsonb, p_expected_version integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := private.require_reception();
  v_prior jsonb;
  m public.machines;
  v_id uuid;
  v_slug text;
  v_base text;
  v_number text;
  n integer := 1;
  v_before_en text[] := private.text_lines(p_data -> 'before_en');
  v_before_ar text[] := private.text_lines(p_data -> 'before_ar');
  v_how_en text[] := private.text_lines(p_data -> 'how_en');
  v_how_ar text[] := private.text_lines(p_data -> 'how_ar');
  v_image text := p_data ->> 'image_path';
  v_url text := btrim(coalesce(p_data ->> 'video_url', ''));
  v_result jsonb;
begin
  v_prior := private.prior_result(p_op, 'machine');
  if v_prior is not null then return v_prior; end if;
  -- serialize numbering and slug assignment
  perform pg_advisory_xact_lock(hashtext('cyber-gym-machines'));
  v_prior := private.prior_result(p_op, 'machine');
  if v_prior is not null then return v_prior; end if;

  if btrim(coalesce(p_data ->> 'name_en', '')) = '' or btrim(coalesce(p_data ->> 'name_ar', '')) = ''
     or btrim(coalesce(p_data ->> 'zone_en', '')) = '' or btrim(coalesce(p_data ->> 'zone_ar', '')) = ''
     or btrim(coalesce(p_data ->> 'video_source', '')) = ''
     or coalesce(p_data ->> 'category', '') not in ('Chest', 'Back', 'Legs', 'Shoulders', 'Cardio') then
    raise exception 'required_fields';
  end if;
  if cardinality(v_before_en) not between 1 and 2 or cardinality(v_before_ar) not between 1 and 2 then
    raise exception 'before_lines';
  end if;
  if cardinality(v_how_en) <> 3 or cardinality(v_how_ar) <> 3 then raise exception 'how_steps'; end if;
  if v_url !~ '^https://[^[:space:]<>"]+$' then raise exception 'invalid_url'; end if;
  if v_image is null or not exists (
    select 1 from storage.objects o where o.bucket_id = 'machine-images' and o.name = v_image
  ) then
    raise exception 'image_required';
  end if;

  if p_id is null then
    v_base := trim(both '-' from regexp_replace(lower(p_data ->> 'name_en'), '[^a-z0-9]+', '-', 'g'));
    if v_base = '' then v_base := 'machine'; end if;
    v_slug := v_base;
    while exists (select 1 from public.machines where slug = v_slug) loop
      n := n + 1;
      v_slug := v_base || '-' || n;
    end loop;
    select 'M' || lpad((coalesce(max(substring(number from 2)::int), 0) + 1)::text, 2, '0')
      into v_number from public.machines;
    insert into public.machines (number, slug, name_en, name_ar, category, zone_en, zone_ar, image_path,
      before_en, before_ar, how_en, how_ar, video_url, video_source)
    values (v_number, v_slug, btrim(p_data ->> 'name_en'), btrim(p_data ->> 'name_ar'), p_data ->> 'category',
      btrim(p_data ->> 'zone_en'), btrim(p_data ->> 'zone_ar'), v_image,
      v_before_en, v_before_ar, v_how_en, v_how_ar, v_url, btrim(p_data ->> 'video_source'))
    returning id into v_id;
  else
    select * into m from public.machines where id = p_id for update;
    if not found then raise exception 'not_found'; end if;
    if m.version is distinct from p_expected_version then raise exception 'stale_preview'; end if;
    -- number and slug are never changed, so printed QR cards stay valid
    update public.machines set
      name_en = btrim(p_data ->> 'name_en'), name_ar = btrim(p_data ->> 'name_ar'),
      category = p_data ->> 'category', zone_en = btrim(p_data ->> 'zone_en'), zone_ar = btrim(p_data ->> 'zone_ar'),
      image_path = v_image, before_en = v_before_en, before_ar = v_before_ar, how_en = v_how_en, how_ar = v_how_ar,
      video_url = v_url, video_source = btrim(p_data ->> 'video_source'), version = version + 1
    where id = p_id;
    v_id := p_id;
    v_slug := m.slug;
  end if;

  v_result := jsonb_build_object('machine_id', v_id, 'slug', v_slug);
  insert into public.operations (id, actor, kind, result) values (p_op, v_actor, 'machine', v_result);
  return v_result;
end $$;

-- ---------------------------------------------------------------- account provisioning

create function private.initial_quote(p_package text, p_start date, p_receipt date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := private.effective_today();
  k public.packages;
begin
  select * into k from public.packages where id = p_package;
  if not found then raise exception 'invalid_package'; end if;
  if p_start is null or p_receipt is null then raise exception 'invalid_date'; end if;
  if p_start < v_today then raise exception 'start_past'; end if;
  if p_start > v_today + 3650 then raise exception 'invalid_date'; end if;
  if p_receipt > v_today then raise exception 'receipt_future'; end if;
  return jsonb_build_object('today', v_today, 'start', p_start, 'end', p_start + k.days - 1,
    'days', k.days, 'price', k.price::text);
end $$;

create function public.preview_new_member(p_package text, p_start date, p_receipt date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_reception();
  return private.initial_quote(p_package, p_start, p_receipt);
end $$;

-- Reception authorizes exactly one account creation. The password is never sent here.
create function public.reserve_member(p_op uuid, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := private.require_reception();
  v_prior jsonb;
  v_email text := lower(btrim(coalesce(p_data ->> 'email', '')));
  v_number text := upper(btrim(coalesce(p_data ->> 'member_number', '')));
  v_amount numeric(10, 2);
  q jsonb;
  v_token text;
  v_payload jsonb;
begin
  v_prior := private.prior_result(p_op, 'create_member');
  if v_prior is not null then
    return jsonb_build_object('status', 'committed', 'result', v_prior);
  end if;

  if btrim(coalesce(p_data ->> 'full_name', '')) = '' then raise exception 'name_required'; end if;
  if length(p_data ->> 'full_name') > 120 then raise exception 'invalid_input'; end if;
  if btrim(coalesce(p_data ->> 'phone', '')) = '' then raise exception 'phone_required'; end if;
  if length(p_data ->> 'phone') > 40 then raise exception 'invalid_input'; end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or length(v_email) > 254 then
    raise exception 'invalid_email';
  end if;
  if v_number !~ '^CG-[A-Z0-9]{1,20}$' then raise exception 'invalid_number'; end if;

  q := private.initial_quote(p_data ->> 'package_id', (p_data ->> 'start')::date, (p_data ->> 'receipt')::date);
  v_amount := private.parse_amount(p_data ->> 'amount');
  if v_amount <= 0 then raise exception 'invalid_amount'; end if;
  if v_amount > (q ->> 'price')::numeric then raise exception 'overpayment'; end if;

  -- drop expired authorizations and this actor's own earlier attempt for the same person
  delete from private.reservations x
  where x.consumed_at is null
    and (x.expires_at <= now()
         or (x.actor = v_actor and (x.id = p_op or x.email = v_email
             or upper(x.payload ->> 'member_number') = v_number)));

  if exists (select 1 from auth.users u where lower(u.email) = v_email) then
    raise exception 'duplicate_email';
  end if;
  if exists (select 1 from public.members m where upper(m.member_number) = v_number) then
    raise exception 'duplicate_number';
  end if;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_payload := jsonb_build_object(
    'full_name', btrim(p_data ->> 'full_name'), 'phone', btrim(p_data ->> 'phone'),
    'member_number', v_number, 'package_id', p_data ->> 'package_id',
    'start', q ->> 'start', 'receipt', p_data ->> 'receipt',
    'amount', v_amount::text, 'price', q ->> 'price'
  );
  begin
    insert into private.reservations (id, kind, actor, email, token_hash, payload, expires_at)
    values (p_op, 'member', v_actor, v_email, sha256(convert_to(v_token, 'UTF8')), v_payload,
            now() + interval '10 minutes');
  exception when unique_violation then
    raise exception 'duplicate_pending';
  end;

  return jsonb_build_object('status', 'reserved', 'token', v_token, 'email', v_email);
end $$;

-- Bootstrap authorizations for the three seeded accounts. service_role only.
create function public.seed_reserve(p_kind text, p_email text, p_member_number text default null)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_email text := lower(btrim(p_email));
begin
  if p_kind not in ('seed_reception', 'seed_member') then raise exception 'invalid_input'; end if;
  delete from private.reservations x where x.consumed_at is null and (x.expires_at <= now() or x.email = v_email);
  insert into private.reservations (id, kind, email, token_hash, payload, expires_at)
  values (gen_random_uuid(), p_kind, v_email, sha256(convert_to(v_token, 'UTF8')),
          jsonb_strip_nulls(jsonb_build_object('member_number', p_member_number)), now() + interval '10 minutes');
  return v_token;
end $$;

-- Before User Created hook: no signup without a live reservation for that email.
create function private.before_user_created(event jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  v_email text := lower(btrim(coalesce(event -> 'user' ->> 'email', '')));
begin
  if v_email <> '' and exists (
    select 1 from private.reservations x
    where x.email = v_email and x.consumed_at is null and x.expires_at > now()
  ) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'signup_not_authorized'));
end $$;

grant usage on schema private to supabase_auth_admin;
revoke all on function private.before_user_created(jsonb) from public, anon, authenticated;
grant execute on function private.before_user_created(jsonb) to supabase_auth_admin;
grant select on private.reservations to supabase_auth_admin;
create policy reservations_hook_read on private.reservations for select to supabase_auth_admin using (true);

-- Fails closed on its own: any auth.users insert without a matching token is rolled back.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(coalesce(new.email, '')));
  v_token text := coalesce(new.raw_user_meta_data ->> 'reservation', '');
  r private.reservations;
  p jsonb;
  v_member uuid;
  v_period uuid;
  v_receipt uuid;
  v_today date := private.effective_today();
  v_start date;
  v_days integer;
  v_price numeric(10, 2);
  v_amount numeric(10, 2);
begin
  select * into r from private.reservations x
  where x.email = v_email and x.consumed_at is null and x.expires_at > now()
    and x.token_hash = sha256(convert_to(v_token, 'UTF8'))
  for update;
  if not found or v_email = '' or new.phone is not null then
    raise exception 'signup_not_authorized';
  end if;
  p := r.payload;

  if r.kind = 'seed_reception' then
    insert into public.profiles (user_id, role) values (new.id, 'reception');
  elsif r.kind = 'seed_member' then
    insert into public.profiles (user_id, role) values (new.id, 'member');
    update public.members set auth_user_id = new.id, login_email = v_email
    where member_number = p ->> 'member_number' and is_seed and auth_user_id is null;
    if not found then raise exception 'signup_not_authorized'; end if;
  else
    -- the authorizing staff account must still be reception
    if not exists (select 1 from public.profiles s where s.user_id = r.actor and s.role = 'reception') then
      raise exception 'signup_not_authorized';
    end if;
    v_start := (p ->> 'start')::date;
    v_amount := (p ->> 'amount')::numeric;
    select days, price into v_days, v_price from public.packages where id = p ->> 'package_id';
    if v_price is distinct from (p ->> 'price')::numeric or v_start < v_today
       or (p ->> 'receipt')::date > v_today or v_amount <= 0 or v_amount > v_price then
      raise exception 'stale_preview';
    end if;

    insert into public.profiles (user_id, role) values (new.id, 'member');
    insert into public.members (member_number, full_name, phone, contact_email, login_email, auth_user_id, joined_on)
    values (p ->> 'member_number', p ->> 'full_name', p ->> 'phone', v_email, v_email, new.id, v_today)
    returning id into v_member;
    insert into public.periods (member_id, package_id, days, price, start_date, end_date, operation_id)
    values (v_member, p ->> 'package_id', v_days, v_price, v_start, v_start + v_days - 1, r.id)
    returning id into v_period;
    insert into public.receipts (member_id, period_id, purpose, amount, receipt_date, operation_id, recorded_by)
    values (v_member, v_period, 'initial', v_amount, (p ->> 'receipt')::date, r.id, r.actor)
    returning id into v_receipt;
    insert into public.allocations (receipt_id, period_id, amount) values (v_receipt, v_period, v_amount);
    insert into public.operations (id, actor, kind, result)
    values (r.id, r.actor, 'create_member', jsonb_build_object(
      'member_id', v_member, 'period_id', v_period, 'receipt_id', v_receipt,
      'start', v_start, 'end', v_start + v_days - 1,
      'paid', v_amount::text, 'balance', (v_price - v_amount)::numeric(10, 2)::text));
  end if;

  update private.reservations set consumed_at = now(), auth_user_id = new.id where id = r.id;
  return new;
end $$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger cyber_gym_new_user
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------- execute grants

revoke all on function
  private.effective_today(), private.require_reception(), private.parse_amount(text),
  private.member_balance(uuid), private.prior_result(uuid, text),
  private.renewal_quote(uuid, text, date, date), private.initial_quote(text, date, date),
  private.text_lines(jsonb)
  from public, anon, authenticated;

revoke all on function
  public.app_clock(), public.my_balance(), public.operation_status(uuid),
  public.preview_renewal(uuid, text, date, date),
  public.commit_renewal(uuid, uuid, text, date, date, text, integer, text),
  public.commit_settlement(uuid, uuid, text, date, integer),
  public.update_member(uuid, uuid, text, text, text, integer),
  public.save_workout(uuid, uuid, jsonb),
  public.save_machine(uuid, uuid, jsonb, integer),
  public.preview_new_member(text, date, date),
  public.reserve_member(uuid, jsonb),
  public.seed_reserve(text, text, text)
  from public, anon, authenticated;

grant execute on function
  public.app_clock(), public.my_balance(), public.operation_status(uuid),
  public.preview_renewal(uuid, text, date, date),
  public.commit_renewal(uuid, uuid, text, date, date, text, integer, text),
  public.commit_settlement(uuid, uuid, text, date, integer),
  public.update_member(uuid, uuid, text, text, text, integer),
  public.save_workout(uuid, uuid, jsonb),
  public.save_machine(uuid, uuid, jsonb, integer),
  public.preview_new_member(text, date, date),
  public.reserve_member(uuid, jsonb)
  to authenticated;

grant execute on function public.seed_reserve(text, text, text) to service_role;
