-- Dirisha: homes, tenants, meter readings, bills and payments.
--
-- Rules this file keeps, whatever the app does:
--   1. A person sees an account only if they are a member of it (row level security on every table).
--   2. Bills, payments and readings can be read but never written directly. They change only through the functions below.
--   3. A bill or a payment is never deleted or edited. It is cancelled, with a reason, and stays in the books.
--   4. Every change is noted in public.events.

create schema private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

create function private.today() returns date language sql stable set search_path = '' as
$$ select (now() at time zone 'Africa/Nairobi')::date $$;

-- ───────────────────────────── tables ─────────────────────────────

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  contact_name text not null check (char_length(btrim(contact_name)) between 2 and 80),
  phone text not null check (phone ~ '^\+?[0-9 ()-]{9,20}$'),
  email text not null check (char_length(email) between 5 and 160 and email like '%_@_%'),
  next_bill integer not null default 1,
  next_receipt integer not null default 1,
  created_at timestamptz not null default now()
);

create table public.members (
  account_id uuid not null references public.accounts on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('owner', 'manager', 'caretaker')),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  email text not null,
  created_at timestamptz not null default now(),
  primary key (account_id, user_id)
);
create index on public.members (user_id);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  email text not null check (email = lower(email) and char_length(email) between 5 and 160 and email like '%_@_%'),
  role text not null check (role in ('manager', 'caretaker')),
  expires_at timestamptz not null default now() + interval '14 days',
  created_at timestamptz not null default now(),
  unique (account_id, email)
);
create index on public.invites (email);

create table public.buildings (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  place text not null default '' check (char_length(place) <= 120),
  water_price numeric(10, 2) not null default 0 check (water_price >= 0),
  power_price numeric(10, 2) not null default 0 check (power_price >= 0),
  service_name text not null default 'Service charge' check (char_length(btrim(service_name)) between 2 and 40),
  service_fee numeric(12, 2) not null default 0 check (service_fee >= 0),
  due_day integer not null default 5 check (due_day between 1 and 28),
  pay_kind text not null default '' check (pay_kind in ('', 'paybill', 'till', 'phone')),
  pay_number text not null default '' check (pay_number ~ '^[0-9+ ]{0,20}$'),
  pay_bank text not null default '' check (char_length(pay_bank) <= 200),
  bill_note text not null default '' check (char_length(bill_note) <= 240),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (account_id, id)
);

create table public.units (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  building_id uuid not null,
  label text not null check (char_length(btrim(label)) between 1 and 20),
  rent numeric(12, 2) not null check (rent >= 0),
  has_water boolean not null default true,
  has_power boolean not null default true,
  sort integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (account_id, id),
  foreign key (account_id, building_id) references public.buildings (account_id, id)
);
create unique index units_label on public.units (building_id, lower(label)) where archived_at is null;
create index on public.units (account_id, building_id);

create table public.tenancies (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  unit_id uuid not null,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  phone text not null default '' check (phone ~ '^(\+?[0-9 ()-]{9,20})?$'),
  email text not null default '' check (email = '' or (char_length(email) between 5 and 160 and email like '%_@_%')),
  rent numeric(12, 2) not null check (rent >= 0),
  deposit numeric(12, 2) not null default 0 check (deposit >= 0),
  opening numeric(12, 2) not null default 0,
  water_start numeric(12, 2) check (water_start >= 0),
  power_start numeric(12, 2) check (power_start >= 0),
  next_name text not null default '' check (char_length(next_name) <= 60),
  next_amount numeric(12, 2) not null default 0,
  start_date date not null,
  end_date date check (end_date >= start_date),
  created_at timestamptz not null default now(),
  unique (account_id, id),
  foreign key (account_id, unit_id) references public.units (account_id, id)
);
create unique index one_tenant_now on public.tenancies (unit_id) where end_date is null;
create index on public.tenancies (account_id, unit_id);

create table public.readings (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  unit_id uuid not null,
  kind text not null check (kind in ('water', 'power')),
  period date not null check (period = date_trunc('month', period)::date),
  value numeric(12, 2) not null check (value >= 0),
  -- When a meter was changed: the last number on the old one and the first on the new one
  old_end numeric(12, 2) check (old_end >= 0),
  new_start numeric(12, 2) check (new_start >= 0),
  photo text check (char_length(photo) <= 200),
  read_by uuid,
  read_at timestamptz not null default now(),
  unique (unit_id, kind, period),
  check ((old_end is null) = (new_start is null)),
  check (new_start is null or value >= new_start),
  foreign key (account_id, unit_id) references public.units (account_id, id)
);
create index on public.readings (account_id, period);

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  building_id uuid not null,
  unit_id uuid not null,
  tenancy_id uuid not null,
  number integer not null,
  period date not null check (period = date_trunc('month', period)::date),
  issued_on date not null,
  due_on date not null,
  tenant_name text not null,
  rent numeric(12, 2) not null default 0,
  service_name text not null default '',
  service numeric(12, 2) not null default 0,
  water_from numeric(12, 2), water_to numeric(12, 2), water_units numeric(12, 2), water_price numeric(10, 2),
  water numeric(12, 2) not null default 0,
  power_from numeric(12, 2), power_to numeric(12, 2), power_units numeric(12, 2), power_price numeric(10, 2),
  power numeric(12, 2) not null default 0,
  extra_name text not null default '',
  extra numeric(12, 2) not null default 0,
  total numeric(12, 2) not null generated always as (rent + service + water + power + extra) stored,
  brought numeric(12, 2) not null default 0,
  token uuid not null unique default gen_random_uuid(),
  sent_at timestamptz,
  sent_to text,
  void_at timestamptz,
  void_why text,
  created_at timestamptz not null default now(),
  unique (account_id, number),
  foreign key (account_id, building_id) references public.buildings (account_id, id),
  foreign key (account_id, unit_id) references public.units (account_id, id),
  foreign key (account_id, tenancy_id) references public.tenancies (account_id, id)
);
create unique index one_bill_a_month on public.bills (tenancy_id, period) where void_at is null;
create index on public.bills (account_id, period);
create index on public.bills (building_id, period);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  tenancy_id uuid not null,
  number integer not null,
  amount numeric(12, 2) not null check (amount > 0 and amount <= 100000000),
  paid_on date not null,
  method text not null check (method in ('mpesa', 'airtel', 'bank', 'cash', 'other')),
  reference text not null default '' check (reference = upper(reference) and char_length(reference) <= 40),
  note text not null default '' check (char_length(note) <= 200),
  balance_after numeric(12, 2) not null,
  key uuid not null,
  token uuid not null unique default gen_random_uuid(),
  sent_at timestamptz,
  sent_to text,
  void_at timestamptz,
  void_why text,
  recorded_by uuid,
  created_at timestamptz not null default now(),
  unique (account_id, number),
  unique (account_id, key),
  foreign key (account_id, tenancy_id) references public.tenancies (account_id, id)
);
create unique index one_reference on public.payments (account_id, method, reference) where void_at is null and reference <> '';
create index on public.payments (tenancy_id);
create index on public.payments (account_id, paid_on);

create table public.events (
  id bigint generated always as identity primary key,
  account_id uuid not null references public.accounts on delete cascade,
  at timestamptz not null default now(),
  user_id uuid,
  who text not null,
  what text not null,
  about text not null default ''
);
create index on public.events (account_id, at desc);

-- ───────────────────────────── who may do what ─────────────────────────────

create function private.accounts_for(need text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select account_id from public.members
  where user_id = (select auth.uid())
    and case need when 'see' then true when 'run' then role in ('owner', 'manager') else role = 'owner' end
$$;
revoke all on function private.accounts_for(text) from public, anon;
grant execute on function private.accounts_for(text) to authenticated;

create function private.must(p_account uuid, need text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_account is null or not exists (select 1 from private.accounts_for(need) a where a = p_account) then
    raise exception 'You do not have access to do this.' using errcode = '42501';
  end if;
end $$;
revoke all on function private.must(uuid, text) from public, anon;

do $$ declare t text; begin
  foreach t in array array['accounts','members','invites','buildings','units','tenancies','readings','bills','payments','events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "members see" on public.%I for select to authenticated using (%s in (select private.accounts_for(%L)))',
      t, case t when 'accounts' then 'id' else 'account_id' end, case t when 'invites' then 'own' when 'events' then 'run' else 'see' end);
  end loop;
  foreach t in array array['buildings','units','tenancies'] loop
    execute format('create policy "managers add" on public.%I for insert to authenticated with check (account_id in (select private.accounts_for(''run'')))', t);
    execute format('create policy "managers change" on public.%I for update to authenticated using (account_id in (select private.accounts_for(''run''))) with check (account_id in (select private.accounts_for(''run'')))', t);
  end loop;
end $$;

create policy "owners change" on public.accounts for update to authenticated
  using (id in (select private.accounts_for('own'))) with check (id in (select private.accounts_for('own')));
grant update (name, contact_name, phone, email) on public.accounts to authenticated;

create policy "owners change" on public.members for update to authenticated
  using (account_id in (select private.accounts_for('own'))) with check (account_id in (select private.accounts_for('own')));
create policy "owners remove, or leave yourself" on public.members for delete to authenticated
  using (account_id in (select private.accounts_for('own')) or user_id = (select auth.uid()));
grant update (role, name) on public.members to authenticated;
grant delete on public.members to authenticated;

create policy "owners invite" on public.invites for insert to authenticated with check (account_id in (select private.accounts_for('own')));
create policy "owners take back" on public.invites for delete to authenticated using (account_id in (select private.accounts_for('own')));
grant insert (account_id, email, role), delete on public.invites to authenticated;

grant insert (account_id, name, place, water_price, power_price, service_name, service_fee, due_day, pay_kind, pay_number, pay_bank, bill_note),
      update (name, place, water_price, power_price, service_name, service_fee, due_day, pay_kind, pay_number, pay_bank, bill_note, archived_at)
  on public.buildings to authenticated;
grant insert (account_id, building_id, label, rent, has_water, has_power, sort),
      update (label, rent, has_water, has_power, sort, archived_at)
  on public.units to authenticated;
grant insert (account_id, unit_id, name, phone, email, rent, deposit, opening, water_start, power_start, start_date),
      update (name, phone, email, rent, deposit, next_name, next_amount, end_date)
  on public.tenancies to authenticated;

-- ───────────────────────────── guards ─────────────────────────────

create function private.keep_an_owner() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.accounts where id = old.account_id for update;
  if found and old.role = 'owner' and not exists (
    select 1 from public.members where account_id = old.account_id and role = 'owner') then
    raise exception 'An account needs at least one owner.';
  end if;
  return null;
end $$;
create trigger keep_an_owner after update of role or delete on public.members for each row execute function private.keep_an_owner();

create function private.invite_limit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.members where account_id = new.account_id) + (select count(*) from public.invites where account_id = new.account_id) >= 25 then
    raise exception 'An account can have up to 25 people.';
  end if;
  if exists (select 1 from public.members where account_id = new.account_id and lower(email) = new.email) then
    raise exception 'This person is already in the account.';
  end if;
  return new;
end $$;
create trigger invite_limit before insert on public.invites for each row execute function private.invite_limit();

create function private.tenancy_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.tenancies t where t.unit_id = new.unit_id and t.id <> new.id
      and daterange(t.start_date, t.end_date, '[)') && daterange(new.start_date, new.end_date, '[)')) then
    raise exception 'Another tenant is in this home on those dates.';
  end if;
  if tg_op = 'UPDATE' and old.end_date is not null and new.end_date is null then
    raise exception 'A tenancy that has ended stays ended. Add the tenant again instead.';
  end if;
  return new;
end $$;
create trigger tenancy_guard before insert or update of end_date on public.tenancies for each row execute function private.tenancy_guard();

create function private.archive_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.archived_at is not null and old.archived_at is null then
    if tg_table_name = 'units' and exists (select 1 from public.tenancies where unit_id = new.id and end_date is null) then
      raise exception 'A tenant still lives in this home. End the tenancy first.';
    end if;
    if tg_table_name = 'buildings' and exists (select 1 from public.units u join public.tenancies t on t.unit_id = u.id where u.building_id = new.id and t.end_date is null) then
      raise exception 'This building still has tenants. End their tenancies first.';
    end if;
  end if;
  return new;
end $$;
create trigger archive_guard before update of archived_at on public.units for each row execute function private.archive_guard();
create trigger archive_guard before update of archived_at on public.buildings for each row execute function private.archive_guard();

-- The history. It names what changed, never the private details themselves
create function private.note() returns trigger language plpgsql security definer set search_path = '' as $$
declare r jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end); o jsonb; changed text; acc uuid := (r ->> 'account_id')::uuid; subject text;
begin
  if not exists (select 1 from public.accounts where id = acc) then return null; end if;
  if tg_op = 'UPDATE' then
    o := to_jsonb(old);
    select string_agg(replace(key, '_', ' '), ', ' order by key) into changed from jsonb_each(r) e where e.value is distinct from o -> e.key;
    if changed is null then return null; end if;
  end if;
  subject := case tg_table_name
    when 'buildings' then r ->> 'name'
    when 'units' then 'Home ' || (r ->> 'label')
    when 'members' then r ->> 'email'
    when 'invites' then r ->> 'email'
    when 'bills' then 'INV-' || lpad(r ->> 'number', 4, '0')
    when 'payments' then 'RCT-' || lpad(r ->> 'number', 4, '0')
    else (select 'Home ' || label from public.units where id = (r ->> 'unit_id')::uuid) end;
  insert into public.events (account_id, user_id, who, what, about) values (acc, auth.uid(),
    coalesce((select name from public.members where account_id = acc and user_id = auth.uid()), 'Dirisha'),
    case when tg_table_name in ('bills', 'payments') and tg_op = 'UPDATE' and changed like '%void at%' then 'cancelled: ' || coalesce(r ->> 'void_why', '')
         when tg_table_name in ('bills', 'payments') and tg_op = 'UPDATE' and changed like '%sent at%' then 'sent by email'
         else case tg_table_name when 'units' then 'home' when 'tenancies' then 'tenant' when 'readings' then (r ->> 'kind') || ' reading' when 'members' then 'team member' else rtrim(tg_table_name, 's') end
           || case tg_op when 'INSERT' then ' added' when 'DELETE' then ' removed' else ' changed: ' || changed end end,
    subject);
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['members','invites','buildings','units','tenancies','readings','bills','payments'] loop
    execute format('create trigger note after insert or update or delete on public.%I for each row execute function private.note()', t);
  end loop;
end $$;

-- ───────────────────────────── accounts and team ─────────────────────────────

create function public.create_account(p_name text, p_contact text, p_phone text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); mail text; id_ uuid;
begin
  select lower(email) into mail from auth.users where id = me and email_confirmed_at is not null;
  if mail is null then raise exception 'Please confirm your email first.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext(me::text));
  if (select count(*) from public.members where user_id = me and role = 'owner') >= 5 then raise exception 'You can own up to five accounts.'; end if;
  insert into public.accounts (name, contact_name, phone, email) values (btrim(p_name), btrim(p_contact), btrim(p_phone), mail) returning id into id_;
  insert into public.members (account_id, user_id, role, name, email) values (id_, me, 'owner', btrim(p_contact), mail);
  return id_;
end $$;

create function public.my_invites() returns table (id uuid, account text, role text)
language sql stable security definer set search_path = '' as $$
  select i.id, a.name, i.role from public.invites i join public.accounts a on a.id = i.account_id
  join auth.users u on lower(u.email) = i.email and u.email_confirmed_at is not null
  where u.id = auth.uid() and i.expires_at > now()
$$;

create function public.accept_invite(p_invite uuid, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare i public.invites; mail text;
begin
  select lower(email) into mail from auth.users where id = auth.uid() and email_confirmed_at is not null;
  delete from public.invites where id = p_invite and email = mail and expires_at > now() returning * into i;
  if i.id is null then raise exception 'This invitation is no longer open. Ask for a new one.'; end if;
  insert into public.members (account_id, user_id, role, name, email) values (i.account_id, auth.uid(), i.role, btrim(p_name), mail);
  return i.account_id;
end $$;

create function public.close_account(p_account uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.must(p_account, 'own');
  delete from public.accounts where id = p_account and name = btrim(p_name);
  if not found then raise exception 'The name does not match, so nothing was deleted.'; end if;
end $$;

-- ───────────────────────────── readings ─────────────────────────────

-- Takes many readings at once and answers for each, so that one wrong number does not hold back the rest
create function public.save_readings(p_building uuid, p_period date, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare acc uuid; x jsonb; u public.units; out_ jsonb := '[]'; err text; v numeric; prev numeric; nxt numeric; k text; oe numeric; ns numeric; t public.tenancies; began numeric;
begin
  select account_id into acc from public.buildings where id = p_building and archived_at is null;
  perform private.must(acc, 'see');
  if p_period is null or p_period <> date_trunc('month', p_period)::date or p_period not between private.today() - 400 and private.today() + 40 then raise exception 'Please choose a month close to today.'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 1000 then raise exception 'Too many readings at once.'; end if;
  for x in select * from jsonb_array_elements(p_rows) loop
    err := null; k := x ->> 'kind';
    begin
      v := round((x ->> 'value')::numeric, 2); oe := (x ->> 'old_end')::numeric; ns := (x ->> 'new_start')::numeric;
      select * into u from public.units where id = (x ->> 'unit_id')::uuid and building_id = p_building and archived_at is null for update;
      if u.id is null then err := 'This home was not found.';
      elsif k is null or k not in ('water', 'power') or not (case k when 'water' then u.has_water else u.has_power end) then err := 'This home has no such meter.';
      elsif v is null or v < 0 or v > 99999999 then err := 'Please check the number.';
      elsif exists (select 1 from public.bills b join public.readings r on r.unit_id = b.unit_id and r.period = b.period and r.kind = k where b.unit_id = u.id and b.period = p_period and b.void_at is null)
        then err := 'This month is already billed. Cancel the bill to change the reading.';
      else
        select r.value into prev from public.readings r where r.unit_id = u.id and r.kind = k and r.period < p_period order by r.period desc limit 1;
        -- In a tenant's first month, counting begins at the number on the meter when they moved in
        select * into t from public.tenancies where unit_id = u.id and start_date < p_period + interval '1 month' and (end_date is null or end_date > p_period) order by start_date desc limit 1;
        began := case k when 'water' then t.water_start else t.power_start end;
        if began is not null and not exists (select 1 from public.readings r where r.unit_id = u.id and r.kind = k and r.period >= date_trunc('month', t.start_date)::date and r.period < p_period) then prev := began; end if;
        select coalesce(r.old_end, r.value) into nxt from public.readings r where r.unit_id = u.id and r.kind = k and r.period > p_period order by r.period limit 1;
        if (oe is null) <> (ns is null) or (ns is not null and (v < ns or oe < coalesce(prev, 0))) then err := 'Please check the old and new meter numbers.';
        elsif ns is null and prev is not null and v < prev then err := 'This is lower than the last number (' || trim_scale(prev) || ').';
        elsif nxt is not null and v > nxt then err := 'This is higher than the month after it (' || trim_scale(nxt) || ').';
        else
          insert into public.readings as r (account_id, unit_id, kind, period, value, old_end, new_start, photo, read_by)
            values (acc, u.id, k, p_period, v, oe, ns, case when x ->> 'photo' like acc || '/%' then x ->> 'photo' end, auth.uid())
          on conflict (unit_id, kind, period) do update set value = excluded.value, old_end = excluded.old_end, new_start = excluded.new_start,
            photo = coalesce(excluded.photo, r.photo), read_by = excluded.read_by, read_at = now();
        end if;
      end if;
    exception when invalid_text_representation or numeric_value_out_of_range or check_violation then err := 'Please check the number.';
    end;
    out_ := out_ || jsonb_build_object('unit_id', x ->> 'unit_id', 'kind', k, 'ok', err is null, 'error', err);
  end loop;
  return out_;
end $$;

-- ───────────────────────────── bills ─────────────────────────────

create function private.balance(p_tenancy uuid) returns numeric language sql stable security definer set search_path = '' as $$
  select t.opening + coalesce((select sum(total) from public.bills where tenancy_id = t.id and void_at is null), 0)
                   - coalesce((select sum(amount) from public.payments where tenancy_id = t.id and void_at is null), 0)
  from public.tenancies t where t.id = p_tenancy
$$;
revoke all on function private.balance(uuid) from public, anon, authenticated;

-- What a meter used up to a month: from, to, units. Null "from" means this is the first number we have
create function private.usage(p_tenancy public.tenancies, p_kind text, p_period date, out v_from numeric, out v_to numeric, out v_units numeric, out v_found boolean)
language plpgsql stable security definer set search_path = '' as $$
declare r public.readings; start_ numeric := case p_kind when 'water' then p_tenancy.water_start else p_tenancy.power_start end; m date := date_trunc('month', p_tenancy.start_date)::date;
begin
  select * into r from public.readings where unit_id = p_tenancy.unit_id and kind = p_kind and period = p_period;
  v_found := r.id is not null; if not v_found then return; end if;
  v_to := r.value;
  if start_ is not null and not exists (select 1 from public.readings where unit_id = r.unit_id and kind = p_kind and period >= m and period < p_period)
    then v_from := start_;
    else select value into v_from from public.readings where unit_id = r.unit_id and kind = p_kind and period < p_period order by period desc limit 1;
  end if;
  v_units := case when r.new_start is not null then greatest(r.old_end - coalesce(v_from, r.old_end), 0) + r.value - r.new_start
                  else greatest(r.value - coalesce(v_from, r.value), 0) end;
  v_from := coalesce(v_from, r.value);
end $$;
revoke all on function private.usage(public.tenancies, text, date) from public, anon, authenticated;

-- Makes the bills of one month for a building, or for some of its homes. Safe to run again: a home is billed once a month
create function public.make_bills(p_building uuid, p_period date, p_units uuid[] default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b public.buildings; u public.units; t public.tenancies; w record; e record; n integer; out_ jsonb := '[]'; res text; today date := private.today();
begin
  select * into b from public.buildings where id = p_building and archived_at is null;
  perform private.must(b.account_id, 'run');
  if p_period is null or p_period <> date_trunc('month', p_period)::date or p_period not between today - 400 and today + 40 then raise exception 'Please choose a month close to today.'; end if;
  perform 1 from public.accounts where id = b.account_id for update;
  for u in select * from public.units where building_id = b.id and archived_at is null and (p_units is null or id = any (p_units)) order by sort, label loop
    select * into t from public.tenancies where unit_id = u.id and start_date < p_period + interval '1 month' and (end_date is null or end_date > p_period) order by start_date desc limit 1;
    if t.id is null then continue; end if;
    select * into w from private.usage(t, 'water', p_period); select * into e from private.usage(t, 'power', p_period);
    if exists (select 1 from public.bills where tenancy_id = t.id and period = p_period and void_at is null) then res := 'already';
    elsif u.has_water and b.water_price > 0 and not w.v_found then res := 'no water reading';
    elsif u.has_power and b.power_price > 0 and not e.v_found then res := 'no electricity reading';
    else
      update public.accounts set next_bill = next_bill + 1 where id = b.account_id returning next_bill - 1 into n;
      insert into public.bills (account_id, building_id, unit_id, tenancy_id, number, period, issued_on, due_on, tenant_name, rent, service_name, service,
          water_from, water_to, water_units, water_price, water, power_from, power_to, power_units, power_price, power, extra_name, extra, brought)
        values (b.account_id, b.id, u.id, t.id, n, p_period, today, greatest(p_period + b.due_day - 1, today), t.name, t.rent, b.service_name, b.service_fee,
          case when u.has_water then w.v_from end, case when u.has_water then w.v_to end, case when u.has_water then w.v_units end, case when u.has_water and w.v_found then b.water_price end,
          case when u.has_water then round(coalesce(w.v_units, 0) * b.water_price, 2) else 0 end,
          case when u.has_power then e.v_from end, case when u.has_power then e.v_to end, case when u.has_power then e.v_units end, case when u.has_power and e.v_found then b.power_price end,
          case when u.has_power then round(coalesce(e.v_units, 0) * b.power_price, 2) else 0 end,
          case when t.next_amount <> 0 then t.next_name else '' end, t.next_amount, private.balance(t.id));
      if t.next_amount <> 0 then update public.tenancies set next_name = '', next_amount = 0 where id = t.id; end if;
      res := 'made';
    end if;
    out_ := out_ || jsonb_build_object('unit_id', u.id, 'label', u.label, 'result', res);
  end loop;
  return out_;
end $$;

create function public.cancel_bill(p_bill uuid, p_why text) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bills;
begin
  select * into b from public.bills where id = p_bill for update;
  perform private.must(b.account_id, 'run');
  if char_length(btrim(coalesce(p_why, ''))) not between 3 and 200 then raise exception 'Please write why.'; end if;
  if b.void_at is not null then raise exception 'This bill is already cancelled.'; end if;
  if exists (select 1 from public.bills where tenancy_id = b.tenancy_id and period > b.period and void_at is null) then raise exception 'A later bill counts on this one. Cancel the later bill first.'; end if;
  update public.bills set void_at = now(), void_why = btrim(p_why) where id = b.id;
end $$;

-- ───────────────────────────── payments ─────────────────────────────

create function public.add_payment(p_tenancy uuid, p_amount numeric, p_paid_on date, p_method text, p_reference text, p_note text, p_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t public.tenancies; id_ uuid; n integer; ref text := upper(regexp_replace(coalesce(p_reference, ''), '\s', '', 'g'));
begin
  select * into t from public.tenancies where id = p_tenancy;
  perform private.must(t.account_id, 'run');
  perform 1 from public.accounts where id = t.account_id for update;
  select id into id_ from public.payments where account_id = t.account_id and key = p_key;   -- the same tap twice
  if id_ is not null then return id_; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then raise exception 'Please check the amount.'; end if;
  if p_paid_on is null or p_paid_on > private.today() or p_paid_on < date '2015-01-01' then raise exception 'Please check the date. It cannot be after today.'; end if;
  if ref <> '' and exists (select 1 from public.payments where account_id = t.account_id and method = p_method and reference = ref and void_at is null) then
    raise exception 'The payment % is already recorded.', ref; end if;
  update public.accounts set next_receipt = next_receipt + 1 where id = t.account_id returning next_receipt - 1 into n;
  insert into public.payments (account_id, tenancy_id, number, amount, paid_on, method, reference, note, balance_after, key, recorded_by)
    values (t.account_id, t.id, n, round(p_amount, 2), p_paid_on, p_method, ref, btrim(coalesce(p_note, '')), private.balance(t.id) - round(p_amount, 2), p_key, auth.uid())
    returning id into id_;
  return id_;
end $$;

create function public.cancel_payment(p_payment uuid, p_why text) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.payments;
begin
  select * into p from public.payments where id = p_payment for update;
  perform private.must(p.account_id, 'run');
  if char_length(btrim(coalesce(p_why, ''))) not between 3 and 200 then raise exception 'Please write why.'; end if;
  if p.void_at is not null then raise exception 'This payment is already cancelled.'; end if;
  update public.payments set void_at = now(), void_why = btrim(p_why) where id = p.id;
end $$;

create function public.mark_sent(p_kind text, p_id uuid, p_to text) returns void
language plpgsql security definer set search_path = '' as $$
declare acc uuid;
begin
  if p_kind = 'bill' then select account_id into acc from public.bills where id = p_id; else select account_id into acc from public.payments where id = p_id; end if;
  perform private.must(acc, 'run');
  if p_kind = 'bill' then update public.bills set sent_at = now(), sent_to = left(p_to, 160) where id = p_id;
  else update public.payments set sent_at = now(), sent_to = left(p_to, 160) where id = p_id; end if;
end $$;

-- Kenya's Data Protection Act: when a former tenant asks, their details go and the sums stay
create function public.forget_tenant(p_tenancy uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tenancies;
begin
  select * into t from public.tenancies where id = p_tenancy;
  perform private.must(t.account_id, 'own');
  if t.end_date is null or t.end_date > private.today() then raise exception 'This tenant still lives here. End the tenancy first.'; end if;
  update public.tenancies set name = 'Former tenant', phone = '', email = '' where id = t.id;
  update public.bills set tenant_name = 'Former tenant', sent_to = null, token = gen_random_uuid() where tenancy_id = t.id;
  update public.payments set note = '', sent_to = null, token = gen_random_uuid() where tenancy_id = t.id;
end $$;

-- ───────────────────────────── views of the month ─────────────────────────────

create function public.month_view(p_building uuid, p_period date)
returns table (unit_id uuid, label text, unit_rent numeric, tenancy_id uuid, tenant text, phone text, email text, bill_id uuid, bill_number integer, total numeric, sent_at timestamptz, owed numeric, state text)
language sql stable security invoker set search_path = '' as $$
  select u.id, u.label, u.rent, t.id, t.name, t.phone, t.email, b.id, b.number, b.total, b.sent_at, o.owed,
    case when t.id is null then 'empty' when b.id is null then 'open' when o.owed <= 0 then 'paid' when o.owed < b.total then 'part' else 'due' end
  from public.units u
  left join lateral (select * from public.tenancies x where x.unit_id = u.id and x.start_date < p_period + interval '1 month' and (x.end_date is null or x.end_date > p_period) order by x.start_date desc limit 1) t on true
  left join public.bills b on b.tenancy_id = t.id and b.period = p_period and b.void_at is null
  left join lateral (select t.opening + coalesce((select sum(y.total) from public.bills y where y.tenancy_id = t.id and y.void_at is null and y.period <= p_period), 0)
    - coalesce((select sum(z.amount) from public.payments z where z.tenancy_id = t.id and z.void_at is null), 0) as owed) o on true
  where u.building_id = p_building and u.archived_at is null
  order by u.sort, u.label
$$;

create function public.balances(p_account uuid)
returns table (tenancy_id uuid, unit_id uuid, building_id uuid, building text, label text, tenant text, phone text, email text, ended date, balance numeric)
language sql stable security invoker set search_path = '' as $$
  select t.id, u.id, g.id, g.name, u.label, t.name, t.phone, t.email, t.end_date,
    t.opening + coalesce((select sum(total) from public.bills b where b.tenancy_id = t.id and b.void_at is null), 0)
              - coalesce((select sum(amount) from public.payments p where p.tenancy_id = t.id and p.void_at is null), 0)
  from public.tenancies t join public.units u on u.id = t.unit_id join public.buildings g on g.id = u.building_id
  where t.account_id = p_account order by g.name, u.sort, u.label, t.start_date desc
$$;

create function public.month_totals(p_account uuid, p_building uuid, p_from date, p_to date)
returns table (period date, rent numeric, service numeric, water numeric, power numeric, extra numeric, billed numeric, received numeric)
language sql stable security invoker set search_path = '' as $$
  select m::date, coalesce(b.rent, 0), coalesce(b.service, 0), coalesce(b.water, 0), coalesce(b.power, 0), coalesce(b.extra, 0), coalesce(b.total, 0), coalesce(p.amount, 0)
  from generate_series(p_from::timestamp, p_to::timestamp, interval '1 month') m
  left join lateral (select sum(x.rent) rent, sum(x.service) service, sum(x.water) water, sum(x.power) power, sum(x.extra) extra, sum(x.total) total
    from public.bills x where x.account_id = p_account and (p_building is null or x.building_id = p_building) and x.period = m::date and x.void_at is null) b on true
  left join lateral (select sum(y.amount) amount from public.payments y join public.tenancies t on t.id = y.tenancy_id join public.units u on u.id = t.unit_id
    where y.account_id = p_account and (p_building is null or u.building_id = p_building) and y.void_at is null and y.paid_on >= m::date and y.paid_on < (m + interval '1 month')::date) p on true
  order by 1 desc
$$;

-- What a tenant sees when they open the link in their message. The token is the key: 122 random bits, one per paper
create function public.open_paper(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('kind', 'bill', 'account', jsonb_build_object('name', a.name, 'phone', a.phone, 'email', a.email), 'building', jsonb_build_object('name', g.name, 'place', g.place, 'pay_kind', g.pay_kind, 'pay_number', g.pay_number, 'pay_bank', g.pay_bank, 'bill_note', g.bill_note),
      'home', u.label, 'owed', private.balance(b.tenancy_id), 'paper', to_jsonb(b) - array['id','account_id','building_id','unit_id','tenancy_id','token','sent_to','sent_at','created_at','void_why'])
  from public.bills b join public.accounts a on a.id = b.account_id join public.buildings g on g.id = b.building_id join public.units u on u.id = b.unit_id where b.token = p_token
  union all
  select jsonb_build_object('kind', 'receipt', 'account', jsonb_build_object('name', a.name, 'phone', a.phone, 'email', a.email), 'building', jsonb_build_object('name', g.name, 'place', g.place),
      'home', u.label, 'owed', private.balance(p.tenancy_id), 'paper', (to_jsonb(p) - array['id','account_id','tenancy_id','token','key','note','recorded_by','sent_to','sent_at','created_at','void_why']) || jsonb_build_object('tenant_name', t.name))
  from public.payments p join public.accounts a on a.id = p.account_id join public.tenancies t on t.id = p.tenancy_id join public.units u on u.id = t.unit_id join public.buildings g on g.id = u.building_id where p.token = p_token
$$;

-- ───────────────────────────── slowing down guessers ─────────────────────────────

create table private.tries (key text not null, at timestamptz not null default now());
create index on private.tries (key, at);
alter table private.tries enable row level security;
create function public.allow(p_key text, p_max integer, p_seconds integer) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext(p_key));
  delete from private.tries where at < now() - interval '1 day';
  if (select count(*) from private.tries where key = p_key and at > now() - make_interval(secs => p_seconds)) >= p_max then return false; end if;
  insert into private.tries (key) values (p_key);
  return true;
end $$;

-- ───────────────────────────── who may call what ─────────────────────────────

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.create_account(text, text, text), public.my_invites(), public.accept_invite(uuid, text), public.close_account(uuid, text),
  public.save_readings(uuid, date, jsonb), public.make_bills(uuid, date, uuid[]), public.cancel_bill(uuid, text),
  public.add_payment(uuid, numeric, date, text, text, text, uuid), public.cancel_payment(uuid, text), public.mark_sent(text, uuid, text), public.forget_tenant(uuid),
  public.month_view(uuid, date), public.balances(uuid), public.month_totals(uuid, uuid, date, date) to authenticated;
grant execute on function public.open_paper(uuid) to anon, authenticated;
grant execute on function public.allow(text, integer, integer) to service_role;

-- ───────────────────────────── meter photos ─────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('meters', 'meters', false, 2097152, array['image/jpeg', 'image/webp']) on conflict (id) do nothing;
create policy "members see meter photos" on storage.objects for select to authenticated
  using (bucket_id = 'meters' and (storage.foldername(name))[1] in (select a::text from private.accounts_for('see') a));
create policy "members add meter photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'meters' and (storage.foldername(name))[1] in (select a::text from private.accounts_for('see') a));
