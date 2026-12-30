-- Dirisha: tenants with their own login, proofs of payment, repairs, moving out, files, costs,
-- notifications, reminders, and the one ledger that every dashboard and report reads.

-- ───────────────────────────── tables ─────────────────────────────

create table public.proofs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  unit_id uuid not null,
  tenancy_id uuid not null,
  amount numeric(12, 2) not null check (amount > 0 and amount <= 100000000),
  paid_on date not null,
  method text not null check (method in ('mpesa', 'airtel', 'bank', 'cash', 'other')),
  reference text not null default '' check (reference = upper(reference) and char_length(reference) <= 40),
  message text not null default '' check (char_length(message) <= 600),
  file text check (char_length(file) <= 200),
  months integer not null default 0 check (months between 0 and 12),
  state text not null default 'wait' check (state in ('wait', 'yes', 'no')),
  why text not null default '' check (char_length(why) <= 200),
  payment_id uuid references public.payments on delete set null,
  key uuid not null,
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  unique (tenancy_id, key),
  foreign key (account_id, unit_id) references public.units (account_id, id),
  foreign key (account_id, tenancy_id) references public.tenancies (account_id, id)
);
create index on public.proofs (account_id, state);

create table public.issues (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  building_id uuid not null,
  unit_id uuid not null,
  tenancy_id uuid,
  kind text not null check (kind in ('water', 'power', 'door', 'wall', 'noise', 'other')),
  body text not null check (char_length(btrim(body)) between 3 and 600),
  file text check (char_length(file) <= 200),
  state text not null default 'sent' check (state in ('sent', 'seen', 'done')),
  note text not null default '' check (char_length(note) <= 300),
  by_name text not null,
  created_by uuid,
  created_at timestamptz not null default now(),
  seen_at timestamptz,
  done_at timestamptz,
  foreign key (account_id, building_id) references public.buildings (account_id, id),
  foreign key (account_id, unit_id) references public.units (account_id, id),
  foreign key (account_id, tenancy_id) references public.tenancies (account_id, id)
);
create index on public.issues (account_id, state);

create table public.moves (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  unit_id uuid not null,
  tenancy_id uuid not null,
  leave_on date not null,
  why text not null default '' check (char_length(why) <= 200),
  state text not null default 'asked' check (state in ('asked', 'checked', 'done', 'off')),
  items jsonb not null default '[]',
  note text not null default '' check (char_length(note) <= 300),
  checked_by text not null default '',
  checked_at timestamptz,
  deposit numeric(12, 2), damage numeric(12, 2), kept numeric(12, 2), given numeric(12, 2),
  paid_ref text not null default '' check (char_length(paid_ref) <= 60),
  created_at timestamptz not null default now(),
  done_at timestamptz,
  foreign key (account_id, unit_id) references public.units (account_id, id),
  foreign key (account_id, tenancy_id) references public.tenancies (account_id, id)
);
create unique index one_move_at_a_time on public.moves (tenancy_id) where state in ('asked', 'checked');
create index on public.moves (account_id, state);

create table public.files (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  unit_id uuid not null,
  tenancy_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  path text not null unique check (char_length(path) <= 200),
  shared boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (account_id, unit_id) references public.units (account_id, id),
  foreign key (account_id, tenancy_id) references public.tenancies (account_id, id)
);
create index on public.files (tenancy_id);

create table public.costs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  building_id uuid not null,
  unit_id uuid,
  kind text not null check (kind in ('pay', 'repair', 'clean', 'water', 'power', 'wifi', 'security', 'tax', 'fee', 'other')),
  note text not null default '' check (char_length(note) <= 120),
  amount numeric(12, 2) not null check (amount > 0 and amount <= 100000000),
  spent_on date not null check (spent_on between date '2015-01-01' and date '2100-01-01'),
  void_at timestamptz,
  void_why text check (char_length(void_why) between 3 and 200),
  created_at timestamptz not null default now(),
  check ((void_at is null) = (void_why is null)),
  foreign key (account_id, building_id) references public.buildings (account_id, id),
  foreign key (account_id, unit_id) references public.units (account_id, id)
);
create index on public.costs (account_id, spent_on);

-- Charts a landlord made and wants to keep on the dashboard
create table public.charts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 60),
  spec jsonb not null check (jsonb_typeof(spec) = 'object' and pg_column_size(spec) < 2000),
  created_at timestamptz not null default now()
);
create index on public.charts (account_id);

create table public.notices (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  user_id uuid references auth.users on delete cascade,
  tenancy_id uuid references public.tenancies on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  href text not null default '/',
  mail_to text,
  at timestamptz not null default now(),
  seen_at timestamptz,
  sent_at timestamptz,
  tries smallint not null default 0
);
create index on public.notices (user_id, at desc);
create index on public.notices (at) where sent_at is null;

create table public.prefs (
  user_id uuid primary key references auth.users on delete cascade,
  off text[] not null default '{}' check (cardinality(off) <= 20),
  mail boolean not null default true
);
create table public.push_subs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  endpoint text not null unique check (char_length(endpoint) <= 800 and endpoint ~ '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)/'),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,40}$'),
  created_at timestamptz not null default now()
);
create index on public.push_subs (user_id);

-- What was said already, so that nobody hears it twice
create table private.told (key text primary key, at timestamptz not null default now());
alter table private.told enable row level security;

-- ───────────────────────────── who may see what ─────────────────────────────

create function private.my_tenancies() returns setof uuid language sql stable security definer set search_path = '' as
$$ select id from public.tenancies where user_id = (select auth.uid()) $$;

do $$ declare t text; begin
  foreach t in array array['proofs','issues','moves','files','costs','charts','notices','prefs','push_subs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
  foreach t in array array['proofs','issues','moves','files','costs','charts'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "members see" on public.%I for select to authenticated using (account_id in (select private.accounts_for(%L)))', t, case when t in ('issues') then 'see' else 'run' end);
  end loop;
  foreach t in array array['proofs','issues','moves','files','costs'] loop
    execute format('create trigger note after insert or update or delete on public.%I for each row execute function private.note()', t);
  end loop;
end $$;

create policy "managers add" on public.costs for insert to authenticated with check (account_id in (select private.accounts_for('run')));
create policy "managers cancel" on public.costs for update to authenticated using (account_id in (select private.accounts_for('run')) and void_at is null) with check (account_id in (select private.accounts_for('run')));
grant insert (account_id, building_id, unit_id, kind, note, amount, spent_on), update (void_at, void_why) on public.costs to authenticated;
create policy "managers add" on public.charts for insert to authenticated with check (account_id in (select private.accounts_for('run')));
create policy "managers remove" on public.charts for delete to authenticated using (account_id in (select private.accounts_for('run')));
grant insert (account_id, name, spec), delete on public.charts to authenticated;

create policy "yours" on public.notices for select to authenticated using (user_id = (select auth.uid()));
create policy "yours to mark" on public.notices for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, update (seen_at) on public.notices to authenticated;
create policy "yours" on public.prefs for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update on public.prefs to authenticated;
create policy "yours" on public.push_subs for select to authenticated using (user_id = (select auth.uid()));
create policy "yours to remove" on public.push_subs for delete to authenticated using (user_id = (select auth.uid()));
grant select, delete on public.push_subs to authenticated;

-- ───────────────────────────── telling people ─────────────────────────────

-- p_mail: also by email, unless the person switched emails off
create function private.tell_user(p_account uuid, p_user uuid, p_kind text, p_title text, p_body text, p_href text, p_mail boolean, p_tenancy uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare q public.prefs;
begin
  if p_user is null or p_user = auth.uid() then return; end if;
  select * into q from public.prefs where user_id = p_user;
  if p_kind = any (coalesce(q.off, '{}')) then return; end if;
  insert into public.notices (account_id, user_id, tenancy_id, kind, title, body, href, mail_to)
    values (p_account, p_user, p_tenancy, p_kind, left(p_title, 140), left(p_body, 300), p_href,
      case when p_mail and coalesce(q.mail, true) then (select email from auth.users where id = p_user) end);
end $$;

create function private.tell_team(p_account uuid, p_roles text[], p_kind text, p_title text, p_body text, p_href text, p_mail boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare m record;
begin
  for m in select user_id from public.members where account_id = p_account and role = any (p_roles) loop
    perform private.tell_user(p_account, m.user_id, p_kind, p_title, p_body, p_href, p_mail);
  end loop;
end $$;

-- A tenant with a login hears it in the app. One without a login still gets the email
create function private.tell_tenant(p_tenancy uuid, p_kind text, p_title text, p_body text, p_href text, p_mail boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tenancies;
begin
  select * into t from public.tenancies where id = p_tenancy;
  if t.user_id is not null then perform private.tell_user(t.account_id, t.user_id, p_kind, p_title, p_body, p_href, p_mail, t.id);
  elsif p_mail and t.email <> '' then
    insert into public.notices (account_id, tenancy_id, kind, title, body, href, mail_to) values (t.account_id, t.id, p_kind, left(p_title, 140), left(p_body, 300), p_href, t.email);
  end if;
end $$;

create function private.once(p_key text) returns boolean language plpgsql security definer set search_path = '' as
$$ begin insert into private.told (key) values (p_key) on conflict do nothing; return found; end $$;

create function private.ksh(n numeric) returns text language sql immutable set search_path = '' as
$$ select 'KSh ' || case when n = trunc(n) then to_char(n, 'FM999,999,999,990') else to_char(n, 'FM999,999,999,990.00') end $$;
create function private.month_name(d date) returns text language sql immutable set search_path = '' as $$ select to_char(d, 'FMMonth YYYY') $$;

create function private.on_bill() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.tell_tenant(new.tenancy_id, 'bill', 'Your bill for ' || private.month_name(new.period) || ' is ready',
    private.ksh(new.total + new.brought) || ' is due on ' || to_char(new.due_on, 'FMDD FMMonth'), '/bills', false);
  return null;
end $$;
create trigger tell after insert on public.bills for each row execute function private.on_bill();

create function private.on_payment() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.method <> 'deposit' then
    perform private.tell_tenant(new.tenancy_id, 'receipt', private.ksh(new.amount) || ' received',
      case when new.balance_after > 0 then private.ksh(new.balance_after) || ' is left to pay.' when new.balance_after < 0 then private.ksh(-new.balance_after) || ' is paid ahead.' else 'Nothing is left to pay. Thank you.' end, '/bills?k=receipts', false);
  end if;
  return null;
end $$;
create trigger tell after insert on public.payments for each row execute function private.on_payment();

create function private.all_read(p_building uuid, p_period date) returns void language plpgsql security definer set search_path = '' as $$
declare b public.buildings; missing integer; n integer;
begin
  select * into b from public.buildings where id = p_building;
  select count(*) filter (where (u.has_water and b.water_price > 0 and not exists (select 1 from public.readings r where r.unit_id = u.id and r.kind = 'water' and r.period = p_period))
      or (u.has_power and b.power_price > 0 and not exists (select 1 from public.readings r where r.unit_id = u.id and r.kind = 'power' and r.period = p_period))), count(*) into missing, n
    from public.units u where u.building_id = b.id and u.archived_at is null
      and exists (select 1 from public.tenancies t where t.unit_id = u.id and t.start_date < p_period + interval '1 month' and (t.end_date is null or t.end_date > p_period));
  if n > 0 and missing = 0 and private.once('read:' || b.id || p_period) then
    perform private.tell_team(b.account_id, array['owner','manager'], 'reading', b.name || ' is read', 'All ' || n || ' homes have their numbers for ' || private.month_name(p_period) || '. You can make the bills.', '/properties/' || b.id, false);
  end if;
end $$;

-- ───────────────────────────── tenants and their login ─────────────────────────────

-- Everything the app needs to know about the person who is signed in
create function public.who_am_i() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'members', coalesce((select jsonb_agg(jsonb_build_object('role', m.role, 'name', m.name, 'account', jsonb_build_object('id', a.id, 'name', a.name, 'contact_name', a.contact_name, 'phone', a.phone, 'email', a.email)) order by m.created_at)
      from public.members m join public.accounts a on a.id = m.account_id where m.user_id = auth.uid()), '[]'),
    'homes', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'label', u.label, 'building', b.name, 'account', a.name, 'ended', t.end_date is not null and t.end_date <= private.today()) order by t.end_date nulls first, t.start_date desc)
      from public.tenancies t join public.units u on u.id = t.unit_id join public.buildings b on b.id = u.building_id join public.accounts a on a.id = t.account_id where t.user_id = auth.uid()), '[]'),
    'unseen', (select count(*) from public.notices n where n.user_id = auth.uid() and n.seen_at is null))
$$;

-- A landlord wrote this email address for a home. The person who proved the address is theirs may open it, after saying yes
create function public.my_claims() returns table (id uuid, account text, building text, label text) language sql stable security definer set search_path = '' as $$
  select t.id, a.name, b.name, u.label from public.tenancies t join public.units u on u.id = t.unit_id join public.buildings b on b.id = u.building_id join public.accounts a on a.id = t.account_id
  join auth.users x on lower(x.email) = t.email and x.email_confirmed_at is not null
  where x.id = auth.uid() and t.user_id is null and t.end_date is null
$$;
create function public.claim_home(p_tenancy uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare t public.tenancies;
begin
  update public.tenancies x set user_id = auth.uid() from auth.users u
    where x.id = p_tenancy and x.user_id is null and x.end_date is null and u.id = auth.uid() and lower(u.email) = x.email and u.email_confirmed_at is not null returning x.* into t;
  if t.id is null then raise exception 'This home is not open for you. Ask your landlord to check your email address.'; end if;
  perform private.tell_team(t.account_id, array['owner','manager'], 'tenant', t.name || ' joined', 'Home ' || (select label from public.units where id = t.unit_id) || ' now has its own login.', '/home/' || t.unit_id, false);
  return t.id;
end $$;

create function private.my_tenancy(p_tenancy uuid) returns public.tenancies language plpgsql stable security definer set search_path = '' as $$
declare t public.tenancies;
begin
  select * into t from public.tenancies where id = p_tenancy and user_id = auth.uid();
  if t.id is null then raise exception 'You do not have access to do this.' using errcode = '42501'; end if;
  return t;
end $$;

create function public.save_my_details(p_tenancy uuid, p_phone text, p_kin text, p_show_phone boolean) returns void language plpgsql security definer set search_path = '' as $$
declare t public.tenancies := private.my_tenancy(p_tenancy);
begin
  update public.tenancies set phone = btrim(coalesce(p_phone, '')), kin = btrim(coalesce(p_kin, '')), show_phone = coalesce(p_show_phone, true) where id = t.id;
end $$;

-- ───────────────────────────── proofs of payment ─────────────────────────────

create function public.send_proof(p_tenancy uuid, p_amount numeric, p_paid_on date, p_method text, p_reference text, p_message text, p_file text, p_months integer, p_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t public.tenancies := private.my_tenancy(p_tenancy); id_ uuid; ref text := upper(regexp_replace(coalesce(p_reference, ''), '\s', '', 'g')); home text;
begin
  perform 1 from public.tenancies where id = t.id for update;
  select id into id_ from public.proofs where tenancy_id = t.id and key = p_key;
  if id_ is not null then return id_; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then raise exception 'Please check the amount.'; end if;
  if p_paid_on is null or p_paid_on > private.today() or p_paid_on < private.today() - 400 then raise exception 'Please check the date. It cannot be after today.'; end if;
  if (select count(*) from public.proofs where tenancy_id = t.id and state = 'wait') >= 5 then raise exception 'Five payments already wait for your landlord.'; end if;
  if ref <> '' and (exists (select 1 from public.payments where account_id = t.account_id and method = p_method and reference = ref and void_at is null)
    or exists (select 1 from public.proofs where account_id = t.account_id and method = p_method and reference = ref and state = 'wait')) then raise exception 'The payment % was already sent.', ref; end if;
  insert into public.proofs (account_id, unit_id, tenancy_id, amount, paid_on, method, reference, message, file, months, key)
    values (t.account_id, t.unit_id, t.id, round(p_amount, 2), p_paid_on, p_method, ref, btrim(coalesce(p_message, '')),
      case when p_file like t.account_id || '/t/' || t.id || '/%' then p_file end, coalesce(p_months, 0), p_key) returning id into id_;
  select label into home from public.units where id = t.unit_id;
  perform private.tell_team(t.account_id, array['owner','manager'], 'proof', t.name || ' sent ' || private.ksh(p_amount), 'Home ' || home || '. Please check it and confirm.', '/todo', true);
  return id_;
end $$;

create function public.answer_proof(p_proof uuid, p_yes boolean, p_amount numeric, p_why text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.proofs; pay uuid;
begin
  select * into p from public.proofs where id = p_proof for update;
  perform private.must(p.account_id, 'run');
  if p.state <> 'wait' then raise exception 'This one is already answered.'; end if;
  if p_yes then
    pay := public.add_payment(p.tenancy_id, coalesce(p_amount, p.amount), p.paid_on, p.method, p.reference, '', p.id);
    update public.proofs set state = 'yes', payment_id = pay, answered_at = now() where id = p.id;
  else
    if char_length(btrim(coalesce(p_why, ''))) not between 3 and 200 then raise exception 'Please write why, so the tenant knows what to do.'; end if;
    update public.proofs set state = 'no', why = btrim(p_why), answered_at = now() where id = p.id;
    perform private.tell_tenant(p.tenancy_id, 'receipt', private.ksh(p.amount) || ' was not confirmed', btrim(p_why), '/bills?k=receipts', true);
  end if;
  return pay;
end $$;

-- ───────────────────────────── repairs ─────────────────────────────

create function public.add_issue(p_unit uuid, p_kind text, p_body text, p_file text) returns uuid language plpgsql security definer set search_path = '' as $$
declare u public.units; t public.tenancies; mine boolean; who_ text; id_ uuid;
begin
  select * into u from public.units where id = p_unit and archived_at is null;
  select * into t from public.tenancies where unit_id = u.id and (end_date is null or end_date > private.today()) order by start_date desc limit 1;
  mine := coalesce(t.user_id = auth.uid(), false);
  if not mine then perform private.must(u.account_id, 'see'); end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 3 and 600 then raise exception 'Please write what is wrong.'; end if;
  if mine and (select count(*) from public.issues where tenancy_id = t.id and state <> 'done') >= 20 then raise exception 'You have 20 open reports. Please wait for some to be fixed.'; end if;
  who_ := case when mine then t.name else (select name from public.members where account_id = u.account_id and user_id = auth.uid()) end;
  insert into public.issues (account_id, building_id, unit_id, tenancy_id, kind, body, file, by_name, created_by, state, seen_at)
    values (u.account_id, u.building_id, u.id, t.id, p_kind, btrim(p_body), case when p_file like u.account_id || '/home/' || case when mine then t.id::text else u.id::text end || '/%' then p_file end,
      who_, auth.uid(), case when mine then 'sent' else 'seen' end, case when mine then null else now() end) returning id into id_;
  perform private.tell_team(u.account_id, array['owner','manager','caretaker'], 'issue', 'Home ' || u.label || ': ' || left(btrim(p_body), 90), 'From ' || who_ || '.', '/issues', false);
  return id_;
end $$;

create function public.set_issue(p_issue uuid, p_state text, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare i public.issues;
begin
  select * into i from public.issues where id = p_issue for update;
  perform private.must(i.account_id, 'see');
  if p_state is null or p_state not in ('seen', 'done') or i.state = 'done' or i.state = p_state then raise exception 'This report was already changed.'; end if;
  update public.issues set state = p_state, note = case when btrim(coalesce(p_note, '')) <> '' then btrim(p_note) else note end, seen_at = coalesce(seen_at, now()), done_at = case when p_state = 'done' then now() end where id = i.id;
  if i.tenancy_id is not null then
    perform private.tell_tenant(i.tenancy_id, 'issue', case p_state when 'seen' then 'Your report was seen' else 'Fixed: ' || left(i.body, 90) end, coalesce(nullif(btrim(coalesce(p_note, '')), ''), case p_state when 'seen' then left(i.body, 90) else 'Tell us if it is not.' end), '/issues', false);
  end if;
end $$;

-- ───────────────────────────── moving out and the deposit ─────────────────────────────

create function public.ask_move(p_tenancy uuid, p_on date, p_why text) returns uuid language plpgsql security definer set search_path = '' as $$
declare t public.tenancies; mine boolean; id_ uuid; home text;
begin
  select * into t from public.tenancies where id = p_tenancy;
  mine := coalesce(t.user_id = auth.uid(), false);
  if not mine then perform private.must(t.account_id, 'run'); end if;
  if t.end_date is not null then raise exception 'This tenancy has already ended.'; end if;
  if p_on is null or p_on < greatest(t.start_date, private.today() - case when mine then 0 else 60 end) or p_on > private.today() + 370 then raise exception 'Please check the day you leave.'; end if;
  if exists (select 1 from public.moves where tenancy_id = t.id and state in ('asked', 'checked')) then raise exception 'Moving out is already planned for this home.'; end if;
  insert into public.moves (account_id, unit_id, tenancy_id, leave_on, why) values (t.account_id, t.unit_id, t.id, p_on, btrim(coalesce(p_why, ''))) returning id into id_;
  select label into home from public.units where id = t.unit_id;
  perform private.tell_team(t.account_id, array['owner','manager'], 'move', t.name || ' moves out on ' || to_char(p_on, 'FMDD FMMonth'), 'Home ' || home || '. It is checked first, then you agree on the deposit.', '/todo', true);
  perform private.tell_team(t.account_id, array['caretaker'], 'move', 'Check home ' || home, t.name || ' leaves on ' || to_char(p_on, 'FMDD FMMonth') || '.', '/', false);
  if not mine then perform private.tell_tenant(t.id, 'move', 'Moving out on ' || to_char(p_on, 'FMDD FMMonth'), 'Your home is checked first. Then your deposit is settled.', '/my-home', true); end if;
  return id_;
end $$;

-- p_items: [{"what": "Broken window", "amount": 1500, "file": "..."}]. An empty list means nothing is broken
create function public.check_move(p_move uuid, p_items jsonb, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare m public.moves; x jsonb; clean jsonb := '[]'; a numeric;
begin
  select * into m from public.moves where id = p_move for update;
  perform private.must(m.account_id, 'see');
  if m.state not in ('asked', 'checked') then raise exception 'This is already closed.'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 30 then raise exception 'Please check the list.'; end if;
  for x in select * from jsonb_array_elements(p_items) loop
    begin a := round((x ->> 'amount')::numeric, 2); exception when others then a := null; end;
    if char_length(btrim(coalesce(x ->> 'what', ''))) not between 2 and 120 or a is null or a < 0 or a > 10000000 then raise exception 'Please write what is damaged and what it costs.'; end if;
    clean := clean || jsonb_build_object('what', btrim(x ->> 'what'), 'amount', a, 'file', case when x ->> 'file' like m.account_id || '/home/%' then x ->> 'file' end);
  end loop;
  update public.moves set state = 'checked', items = clean, note = left(btrim(coalesce(p_note, '')), 300), checked_at = now(),
    checked_by = coalesce((select name from public.members where account_id = m.account_id and user_id = auth.uid()), '') where id = m.id;
  perform private.tell_team(m.account_id, array['owner','manager'], 'move', 'Home ' || (select label from public.units where id = m.unit_id) || ' is checked', 'You can settle the deposit now.', '/todo', false);
  perform private.tell_tenant(m.tenancy_id, 'move', 'Your home was checked', case when jsonb_array_length(clean) = 0 then 'Nothing is damaged.' else 'See what was found.' end, '/my-home', false);
end $$;

-- What happens to the deposit: unpaid bills and damage come off, anything paid ahead comes back on top
create function private.settlement(p_move public.moves, out held numeric, out damage numeric, out owed numeric, out kept numeric, out given numeric) language plpgsql stable security definer set search_path = '' as $$
begin
  select deposit into held from public.tenancies where id = p_move.tenancy_id;
  select coalesce(sum((x ->> 'amount')::numeric), 0) into damage from jsonb_array_elements(p_move.items) x;
  owed := private.balance(p_move.tenancy_id);
  kept := least(held, greatest(owed + damage, 0));
  given := held - kept + greatest(-(owed + damage), 0);
end $$;

create function public.settle_move(p_move uuid, p_ref text) returns void language plpgsql security definer set search_path = '' as $$
declare m public.moves; s record; t public.tenancies; back numeric; n integer; bal numeric;
begin
  select * into m from public.moves where id = p_move for update;
  perform private.must(m.account_id, 'run');
  if m.state <> 'checked' then raise exception 'Check the home first.'; end if;
  perform 1 from public.accounts where id = m.account_id for update;
  select * into t from public.tenancies where id = m.tenancy_id for update;
  if t.end_date is not null then raise exception 'This tenancy has already ended.'; end if;
  select * into s from private.settlement(m);
  back := greatest(-(s.owed + s.damage), 0);
  update public.tenancies set damages = damages + s.damage, refunded = refunded + back, end_date = m.leave_on where id = t.id;
  if s.kept > 0 then
    bal := private.balance(t.id) - s.kept;
    update public.accounts set next_receipt = next_receipt + 1 where id = m.account_id returning next_receipt - 1 into n;
    insert into public.payments (account_id, tenancy_id, number, amount, paid_on, method, note, balance_after, key, recorded_by)
      values (m.account_id, t.id, n, s.kept, private.today(), 'deposit', 'Taken from the deposit', bal, m.id, auth.uid());
  end if;
  update public.moves set state = 'done', done_at = now(), deposit = s.held, damage = s.damage, kept = s.kept, given = s.given, paid_ref = left(btrim(coalesce(p_ref, '')), 60) where id = m.id;
  perform private.tell_tenant(t.id, 'move', case when s.given > 0 then private.ksh(s.given) || ' of your deposit comes back' else 'Your deposit is settled' end,
    'Deposit ' || private.ksh(s.held) || ', damage ' || private.ksh(s.damage) || ', unpaid ' || private.ksh(greatest(s.owed, 0)) || '.', '/my-home', true);
end $$;

create function public.stop_move(p_move uuid) returns void language plpgsql security definer set search_path = '' as $$
declare m public.moves; mine boolean;
begin
  select * into m from public.moves where id = p_move for update;
  select coalesce(user_id = auth.uid(), false) into mine from public.tenancies where id = m.tenancy_id;
  if mine is distinct from true then perform private.must(m.account_id, 'run'); end if;
  if m.state not in ('asked', 'checked') then raise exception 'This is already closed.'; end if;
  update public.moves set state = 'off', done_at = now() where id = m.id;
  perform private.tell_team(m.account_id, array['owner','manager','caretaker'], 'move', 'Moving out is off', 'Home ' || (select label from public.units where id = m.unit_id) || ' stays as it is.', '/', false);
end $$;

-- ───────────────────────────── files ─────────────────────────────

create function public.add_file(p_tenancy uuid, p_name text, p_path text, p_shared boolean) returns uuid language plpgsql security definer set search_path = '' as $$
declare t public.tenancies; id_ uuid;
begin
  select * into t from public.tenancies where id = p_tenancy;
  perform private.must(t.account_id, 'run');
  if p_path not like (t.account_id || case when p_shared then '/t/' else '/private/' end || t.id || '/%') then raise exception 'That file was not found.'; end if;
  if (select count(*) from public.files where tenancy_id = t.id) >= 30 then raise exception 'A home can keep up to 30 files.'; end if;
  insert into public.files (account_id, unit_id, tenancy_id, name, path, shared) values (t.account_id, t.unit_id, t.id, btrim(p_name), p_path, p_shared) returning id into id_;
  if p_shared then perform private.tell_tenant(t.id, 'file', 'New file: ' || left(btrim(p_name), 90), 'Your landlord added it to your home.', '/my-home', false); end if;
  return id_;
end $$;
create function public.remove_file(p_file uuid) returns text language plpgsql security definer set search_path = '' as $$
declare f public.files;
begin
  select * into f from public.files where id = p_file;
  perform private.must(f.account_id, 'run');
  delete from public.files where id = f.id;
  return f.path;
end $$;

-- ───────────────────────────── the one ledger ─────────────────────────────

-- Every charge of an account in the order it is paid off. from_ and to_ mark its place on the tenant's running line of money
create function private.charges(p_account uuid, p_tenancy uuid default null) returns table (tenancy_id uuid, bill_id uuid, due date, period date, amount numeric, from_ numeric, to_ numeric)
language sql stable security definer set search_path = '' as $$
  select x.tenancy_id, x.bill_id, x.due, x.period, x.amount, sum(x.amount) over w - x.amount, sum(x.amount) over w from (
    select t.id tenancy_id, null::uuid bill_id, t.start_date due, date_trunc('month', t.start_date)::date period, t.opening amount, 0 place, t.created_at made from public.tenancies t where t.account_id = p_account and (p_tenancy is null or t.id = p_tenancy) and t.opening > 0
    union all select b.tenancy_id, b.id, b.due_on, b.period, b.total, 1, b.created_at from public.bills b where b.account_id = p_account and (p_tenancy is null or b.tenancy_id = p_tenancy) and b.void_at is null and b.total > 0
    union all select t.id, null, coalesce(t.end_date, private.today()), date_trunc('month', coalesce(t.end_date, private.today()))::date, t.damages + t.refunded, 2, t.created_at from public.tenancies t where t.account_id = p_account and (p_tenancy is null or t.id = p_tenancy) and t.damages + t.refunded > 0) x
  window w as (partition by x.tenancy_id order by x.place, x.period, x.made, x.bill_id)
$$;
create function private.credits(p_account uuid, p_tenancy uuid default null) returns table (tenancy_id uuid, on_ date, from_ numeric, to_ numeric)
language sql stable security definer set search_path = '' as $$
  select x.tenancy_id, x.on_, sum(x.amount) over w - x.amount, sum(x.amount) over w from (
    select t.id tenancy_id, t.start_date on_, -t.opening amount, 0 place, t.created_at made, t.id key_ from public.tenancies t where t.account_id = p_account and (p_tenancy is null or t.id = p_tenancy) and t.opening < 0
    union all select b.tenancy_id, b.issued_on, -b.total, 1, b.created_at, b.id from public.bills b where b.account_id = p_account and (p_tenancy is null or b.tenancy_id = p_tenancy) and b.void_at is null and b.total < 0
    union all select p.tenancy_id, p.paid_on, p.amount, 1, p.created_at, p.id from public.payments p where p.account_id = p_account and (p_tenancy is null or p.tenancy_id = p_tenancy) and p.void_at is null) x
  window w as (partition by x.tenancy_id order by x.place, x.on_, x.made, x.key_)
$$;
-- Which money paid which charge, and when
create function private.parts(p_account uuid, p_tenancy uuid default null) returns table (tenancy_id uuid, bill_id uuid, from_ numeric, on_ date, amount numeric)
language sql stable security definer set search_path = '' as $$
  select c.tenancy_id, c.bill_id, c.from_, k.on_, least(c.to_, k.to_) - greatest(c.from_, k.from_)
  from private.charges(p_account, p_tenancy) c join private.credits(p_account, p_tenancy) k on k.tenancy_id = c.tenancy_id and k.from_ < c.to_ and k.to_ > c.from_
$$;

-- All homes of an account as they stand today. A caretaker gets the state, never an amount
create function public.homes_now(p_account uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare money boolean; today date := private.today();
begin
  perform private.must(p_account, 'see');
  money := exists (select 1 from private.accounts_for('run') a where a = p_account);
  return (
    with c as materialized (select ch.*, coalesce(q.paid, 0) paid from private.charges(p_account) ch left join (select tenancy_id, from_, sum(amount) paid from private.parts(p_account) group by 1, 2) q on q.tenancy_id = ch.tenancy_id and q.from_ = ch.from_),
    s as (select tenancy_id, sum(amount - paid) owed, coalesce(sum(amount - paid) filter (where due < today), 0) late, sum(paid) paid from c group by 1),
    last as (select distinct on (tenancy_id) tenancy_id, id, period, total, due_on, sent_at from public.bills where account_id = p_account and void_at is null order by tenancy_id, period desc),
    m as (select coalesce(max(period), date_trunc('month', today)::date) now_ from public.bills where account_id = p_account and void_at is null)
    select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'building', u.building_id, 'label', u.label, 'size', u.size, 'floor', u.floor,
        'tenancy', t.id, 'tenant', t.name, 'phone', case when money or t.show_phone then t.phone end, 'since', t.start_date, 'login', t.user_id is not null,
        'state', case when t.id is null then 'empty' when coalesce(s.late, 0) > 0 then 'late' when coalesce(s.owed, 0) > 0 and coalesce(l.total, 0) > s.owed then 'part' when coalesce(s.owed, 0) > 0 then 'due'
          when l.id is null then 'new' else 'paid' end,
        'moving', (select mv.leave_on from public.moves mv where mv.tenancy_id = t.id and mv.state in ('asked','checked')))
      || case when money then jsonb_build_object('rent', coalesce(t.rent, u.rent), 'owed', private.balance(t.id), 'late', coalesce(s.late, 0), 'bill', l.id, 'billed', l.period, 'total', l.total, 'sent', l.sent_at, 'email', t.email, 'deposit', t.deposit) else '{}'::jsonb end
      order by b.created_at, u.sort, u.label), '[]')
    from public.units u join public.buildings b on b.id = u.building_id and b.archived_at is null
    left join lateral (select * from public.tenancies x where x.unit_id = u.id and x.start_date <= today + 40 and (x.end_date is null or x.end_date > today) order by x.start_date desc limit 1) t on true
    left join s on s.tenancy_id = t.id left join last l on l.tenancy_id = t.id
    where u.account_id = p_account and u.archived_at is null);
end $$;

-- What the readings page needs, for anyone who may read meters: no amounts
create function public.meters(p_building uuid, p_period date) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare b public.buildings;
begin
  select * into b from public.buildings where id = p_building and archived_at is null;
  perform private.must(b.account_id, 'see');
  return (select coalesce(jsonb_agg(jsonb_build_object('unit', u.id, 'label', u.label, 'size', u.size, 'who', coalesce(t.name, 'Empty'), 'kind', k.kind,
      'last', case when st.v is not null and not exists (select 1 from public.readings r where r.unit_id = u.id and r.kind = k.kind and r.period >= date_trunc('month', t.start_date)::date and r.period < p_period) then st.v
        else (select r.value from public.readings r where r.unit_id = u.id and r.kind = k.kind and r.period < p_period order by r.period desc limit 1) end,
      'value', h.value, 'photo', h.photo is not null, 'changed', h.new_start is not null,
      'locked', h.id is not null and exists (select 1 from public.bills x where x.unit_id = u.id and x.period = p_period and x.void_at is null)) order by u.sort, u.label, k.kind desc), '[]')
    from public.units u cross join (values ('water'), ('power')) k(kind)
    left join lateral (select * from public.tenancies x where x.unit_id = u.id and x.start_date < p_period + interval '1 month' and (x.end_date is null or x.end_date > p_period) order by x.start_date desc limit 1) t on true
    cross join lateral (select case k.kind when 'water' then t.water_start else t.power_start end v) st
    left join public.readings h on h.unit_id = u.id and h.kind = k.kind and h.period = p_period
    where u.building_id = b.id and u.archived_at is null and case k.kind when 'water' then u.has_water else u.has_power end);
end $$;

-- Everything the dashboard and the reports are made of. The page filters and groups it; every number comes from here
create function public.books(p_account uuid, p_from date, p_to date) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare today date := private.today(); a date := date_trunc('month', p_from)::date; z date := (date_trunc('month', p_to) + interval '1 month')::date;
begin
  perform private.must(p_account, 'run');
  if a is null or z is null or z <= a or z - a > 1130 then raise exception 'Please choose up to three years.'; end if;
  return (
    with pt as materialized (select * from private.parts(p_account)),
    c as materialized (select ch.*, coalesce(q.paid, 0) paid, q.last_ from private.charges(p_account) ch left join (select tenancy_id, from_, sum(amount) paid, max(on_) last_ from pt group by 1, 2) q on q.tenancy_id = ch.tenancy_id and q.from_ = ch.from_)
    select jsonb_build_object('today', today, 'from', a, 'to', (z - 1),
      'buildings', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'kind', kind, 'place', place) order by created_at), '[]') from public.buildings where account_id = p_account),
      'units', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'b', building_id, 'label', label, 'size', size, 'rent', rent, 'from', (created_at at time zone 'Africa/Nairobi')::date, 'to', (archived_at at time zone 'Africa/Nairobi')::date) order by sort, label), '[]') from public.units where account_id = p_account),
      'tenants', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'u', unit_id, 'name', name, 'phone', phone, 'rent', rent, 'deposit', deposit, 'from', start_date, 'to', end_date, 'balance', private.balance(id)) order by start_date), '[]') from public.tenancies where account_id = p_account),
      'bills', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 't', b.tenancy_id, 'u', b.unit_id, 'm', to_char(b.period, 'YYYY-MM'), 'no', b.number, 'due', b.due_on, 'rent', b.rent, 'service', b.service, 'water', b.water, 'wu', coalesce(b.water_units, 0), 'power', b.power, 'pu', coalesce(b.power_units, 0), 'wifi', b.wifi, 'extra', b.extra, 'total', b.total,
          'left', coalesce(c.amount - c.paid, 0), 'settled', case when c.amount - c.paid <= 0 then c.last_ end) order by b.period, b.number), '[]')
        from public.bills b left join c on c.bill_id = b.id where b.account_id = p_account and b.void_at is null and b.period >= a and b.period < z),
      'parts', (select coalesce(jsonb_agg(jsonb_build_array(p.bill_id, p.on_, p.amount) order by p.on_), '[]') from pt p join public.bills b on b.id = p.bill_id where b.period >= a and b.period < z),
      'owe', (select coalesce(jsonb_agg(jsonb_build_object('t', c.tenancy_id, 'due', c.due, 'm', to_char(c.period, 'YYYY-MM'), 'left', c.amount - c.paid) order by c.due), '[]') from c where c.amount - c.paid > 0),
      'pays', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 't', tenancy_id, 'no', number, 'on', paid_on, 'amount', amount, 'how', method, 'ref', reference) order by paid_on, number), '[]') from public.payments where account_id = p_account and void_at is null and paid_on >= a and paid_on < z),
      'costs', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'b', building_id, 'u', unit_id, 'on', spent_on, 'kind', kind, 'note', note, 'amount', amount) order by spent_on), '[]') from public.costs where account_id = p_account and void_at is null and spent_on >= a and spent_on < z),
      'issues', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'u', unit_id, 'b', building_id, 'kind', kind, 'body', body, 'state', state, 'on', (created_at at time zone 'Africa/Nairobi')::date, 'done', (done_at at time zone 'Africa/Nairobi')::date) order by created_at), '[]') from public.issues where account_id = p_account and (state <> 'done' or (created_at >= a and created_at < z)))));
end $$;

-- What waits for a landlord or a caretaker
create function public.todo(p_account uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare money boolean;
begin
  perform private.must(p_account, 'see');
  money := exists (select 1 from private.accounts_for('run') a where a = p_account);
  return jsonb_build_object(
    'proofs', case when money then (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'unit', u.id, 'label', u.label, 'building', b.name, 'pay_kind', b.pay_kind, 'pay_number', b.pay_number, 'tenant', t.name, 'amount', p.amount, 'paid_on', p.paid_on, 'method', p.method, 'reference', p.reference, 'message', p.message, 'file', p.file, 'months', p.months, 'owed', private.balance(t.id), 'at', p.created_at) order by p.created_at), '[]')
      from public.proofs p join public.units u on u.id = p.unit_id join public.buildings b on b.id = u.building_id join public.tenancies t on t.id = p.tenancy_id where p.account_id = p_account and p.state = 'wait') else '[]'::jsonb end,
    'moves', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'unit', u.id, 'label', u.label, 'building', b.name, 'tenant', t.name, 'leave_on', m.leave_on, 'why', m.why, 'state', m.state, 'items', m.items, 'note', m.note, 'checked_by', m.checked_by)
        || case when money then (select jsonb_build_object('held', s.held, 'damage', s.damage, 'owed', s.owed, 'kept', s.kept, 'given', s.given) from private.settlement(m) s) else '{}'::jsonb end order by m.leave_on), '[]')
      from public.moves m join public.units u on u.id = m.unit_id join public.buildings b on b.id = u.building_id join public.tenancies t on t.id = m.tenancy_id where m.account_id = p_account and m.state in ('asked', 'checked')),
    'issues', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'unit', u.id, 'label', u.label, 'building', b.name, 'kind', i.kind, 'body', i.body, 'file', i.file, 'state', i.state, 'note', i.note, 'by', i.by_name, 'at', i.created_at, 'done_at', i.done_at) order by i.state = 'done', i.created_at desc), '[]')
      from public.issues i join public.units u on u.id = i.unit_id join public.buildings b on b.id = u.building_id where i.account_id = p_account and (i.state <> 'done' or i.done_at > now() - interval '30 days')));
end $$;

-- ───────────────────────────── what a tenant sees ─────────────────────────────

create function public.my_home(p_tenancy uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t public.tenancies := private.my_tenancy(p_tenancy); u public.units; b public.buildings; a public.accounts; m date := date_trunc('month', t.start_date)::date; paid jsonb;
begin
  select jsonb_object_agg(q.bill_id, q.s) into paid from (select p.bill_id, sum(p.amount) s from private.parts(t.account_id, t.id) p where p.bill_id is not null group by 1) q;
  select * into u from public.units where id = t.unit_id; select * into b from public.buildings where id = u.building_id; select * into a from public.accounts where id = t.account_id;
  return jsonb_build_object('id', t.id, 'unit', u.id, 'label', u.label, 'size', u.size, 'name', t.name, 'phone', t.phone, 'kin', t.kin, 'show_phone', t.show_phone, 'rent', t.rent, 'deposit', t.deposit, 'since', t.start_date, 'ended', t.end_date, 'wifi', t.wifi,
    'account_id', a.id, 'landlord', jsonb_build_object('name', a.name, 'phone', a.phone, 'email', a.email),
    'building', jsonb_build_object('name', b.name, 'place', b.place, 'kind', b.kind, 'pay_kind', b.pay_kind, 'pay_number', b.pay_number, 'pay_bank', b.pay_bank, 'due_day', b.due_day, 'water_price', b.water_price, 'power_price', b.power_price, 'wifi_price', b.wifi_price),
    'has_water', u.has_water and b.water_price > 0, 'has_power', u.has_power and b.power_price > 0,
    'owed', private.balance(t.id),
    'late', coalesce((select sum(c.amount) - sum(coalesce(p.paid, 0)) from private.charges(t.account_id, t.id) c left join (select from_, sum(amount) paid from private.parts(t.account_id, t.id) group by 1) p on p.from_ = c.from_ where c.due < private.today()), 0),
    'bills', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'token', x.token, 'number', x.number, 'period', x.period, 'due', x.due_on, 'total', x.total, 'brought', x.brought, 'water', x.water_units, 'power', x.power_units, 'water_cost', x.water, 'power_cost', x.power,
        'left', x.total - coalesce((paid ->> x.id::text)::numeric, 0)) order by x.period desc), '[]') from public.bills x where x.tenancy_id = t.id and x.void_at is null),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'token', x.token, 'number', x.number, 'on', x.paid_on, 'amount', x.amount, 'how', x.method, 'ref', x.reference, 'at', x.created_at) order by x.paid_on desc, x.number desc), '[]') from public.payments x where x.tenancy_id = t.id and x.void_at is null),
    'proofs', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'amount', x.amount, 'on', x.paid_on, 'state', x.state, 'why', x.why, 'ref', x.reference, 'at', x.created_at) order by x.created_at desc), '[]') from (select * from public.proofs where tenancy_id = t.id and state <> 'yes' order by created_at desc limit 10) x),
    'readings', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'period', r.period, 'value', r.value, 'photo', r.photo is not null) order by r.period desc), '[]') from public.readings r where r.unit_id = u.id and r.period >= m and (t.end_date is null or r.period < t.end_date)),
    'starts', jsonb_build_object('water', t.water_start, 'power', t.power_start),
    'issues', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'body', i.body, 'file', i.file, 'state', i.state, 'note', i.note, 'at', i.created_at, 'done_at', i.done_at) order by i.created_at desc), '[]') from public.issues i where i.tenancy_id = t.id),
    'files', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'path', f.path, 'at', f.created_at) order by f.created_at desc), '[]') from public.files f where f.tenancy_id = t.id and f.shared),
    'move', (select to_jsonb(x) - array['account_id','unit_id','tenancy_id'] from public.moves x where x.tenancy_id = t.id and x.state <> 'off' order by x.created_at desc limit 1),
    'reminders', (select coalesce(jsonb_agg(jsonb_build_object('title', n.title, 'body', n.body, 'at', n.at) order by n.at desc), '[]') from (select * from public.notices where tenancy_id = t.id and kind = 'reminder' order by at desc limit 12) n));
end $$;

-- ───────────────────────────── reminders and sending ─────────────────────────────

create function private.remind_one(p_tenancy uuid) returns void language plpgsql security definer set search_path = '' as $$
declare owed numeric := private.balance(p_tenancy); d date; acc uuid;
begin
  if owed <= 0 then return; end if;
  select account_id into acc from public.tenancies where id = p_tenancy;
  select min(c.due) into d from private.charges(acc, p_tenancy) c left join (select from_, sum(amount) paid from private.parts(acc, p_tenancy) group by 1) p on p.from_ = c.from_ where c.amount > coalesce(p.paid, 0);
  perform private.tell_tenant(p_tenancy, 'reminder', case when d < private.today() then private.ksh(owed) || ' is late' when d = private.today() then private.ksh(owed) || ' is due today' else private.ksh(owed) || ' is due on ' || to_char(d, 'FMDD FMMonth') end,
    'If you have paid already, send the message or a screenshot and it is confirmed.', '/', true);
end $$;

-- A landlord presses Remind. At most once a day for each tenant, so that nobody is flooded
create function public.remind(p_tenancies uuid[]) returns integer language plpgsql security definer set search_path = '' as $$
declare t record; n integer := 0;
begin
  if cardinality(p_tenancies) > 1000 then raise exception 'Too many at once.'; end if;
  for t in select id, account_id, email, user_id from public.tenancies where id = any (p_tenancies) loop
    perform private.must(t.account_id, 'run');
    if private.balance(t.id) > 0 and (t.user_id is not null or t.email <> '') and private.once('remind:' || t.id || private.today()) then perform private.remind_one(t.id); n := n + 1; end if;
  end loop;
  return n;
end $$;

-- Runs every morning. Safe to run twice: each stage of each bill is said once
create function public.morning() returns integer language plpgsql security definer set search_path = '' as $$
declare today date := private.today(); r record; stage text; k integer; n integer := 0;
begin
  for r in select distinct on (b.tenancy_id) b.id, b.tenancy_id, b.due_on, g.remind_before, g.remind_every from public.bills b join public.buildings g on g.id = b.building_id join public.tenancies t on t.id = b.tenancy_id
      where b.void_at is null and g.remind and g.archived_at is null and t.end_date is null and b.due_on > today - 90 and private.balance(b.tenancy_id) > 0 order by b.tenancy_id, b.period desc loop
    k := floor((today - r.due_on)::numeric / r.remind_every);
    stage := case when today < r.due_on - r.remind_before then null when today < r.due_on then 'soon' when k <= 5 then 'day' || k end;
    if stage is not null and private.once('stage:' || r.id || stage) and private.once('remind:' || r.tenancy_id || today) then perform private.remind_one(r.tenancy_id); n := n + 1; end if;
  end loop;
  -- the day after rent was due, the landlord hears who is missing
  for r in select b.building_id, g.name, g.account_id, b.period, count(*) c, sum(private.balance(b.tenancy_id)) s from public.bills b join public.buildings g on g.id = b.building_id
      where b.void_at is null and g.archived_at is null and b.due_on < today and b.due_on > today - 6 and private.balance(b.tenancy_id) > 0 group by 1, 2, 3, 4 loop
    if private.once('late:' || r.building_id || r.period) then perform private.tell_team(r.account_id, array['owner','manager'], 'late', r.c || case when r.c = 1 then ' home is' else ' homes are' end || ' late at ' || r.name, private.ksh(r.s) || ' is still to come in.', '/reports?r=owe', true); end if;
  end loop;
  -- meter day
  for r in select g.id, g.name, g.account_id from public.buildings g where g.archived_at is null and (g.water_price > 0 or g.power_price > 0) and extract(day from today) >= g.read_day
      and exists (select 1 from public.units u join public.tenancies t on t.unit_id = u.id and t.end_date is null where u.building_id = g.id and u.archived_at is null and (u.has_water or u.has_power)
        and not exists (select 1 from public.readings x where x.unit_id = u.id and x.period = date_trunc('month', today)::date)) loop
    if private.once('meter:' || r.id || to_char(today, 'YYYY-MM')) then perform private.tell_team(r.account_id, array['caretaker','manager'], 'meter', 'Time to read the meters', r.name || ' waits for its numbers.', '/readings', false); end if;
  end loop;
  delete from public.notices where at < now() - interval '180 days';
  delete from private.told where at < now() - interval '400 days';
  return n;
end $$;

-- Hands out what has not been sent yet, each notice once, also when two servers ask at the same moment
create function public.take_notices() returns jsonb language plpgsql security definer set search_path = '' as $$
declare out_ jsonb;
begin
  with x as (update public.notices set sent_at = now(), tries = tries + 1 where id in (select id from public.notices where sent_at is null order by at limit 100 for update skip locked) returning *)
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'title', x.title, 'body', x.body, 'href', x.href, 'mail', x.mail_to, 'tenant', x.tenancy_id is not null, 'login', x.user_id is not null,
      'account', jsonb_build_object('name', a.name, 'phone', a.phone, 'email', a.email), 'paper', (select b.token from public.bills b where b.tenancy_id = x.tenancy_id and b.void_at is null order by b.period desc limit 1),
      'subs', (select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'keys', jsonb_build_object('p256dh', s.p256dh, 'auth', s.auth))), '[]') from public.push_subs s where s.user_id = x.user_id and x.tries = 1))), '[]') into out_
  from x join public.accounts a on a.id = x.account_id;
  return out_;
end $$;
-- The mail server did not answer: the email waits for the next round, up to three times in all. Phones are not disturbed again
create function public.notice_failed(p_id uuid) returns void language sql security definer set search_path = '' as $$ update public.notices set sent_at = null where id = p_id and tries < 3 $$;
create function public.drop_push(p_endpoint text) returns void language sql security definer set search_path = '' as $$ delete from public.push_subs where endpoint = p_endpoint $$;
create function public.save_push(p_endpoint text, p_p256dh text, p_auth text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'You do not have access to do this.' using errcode = '42501'; end if;
  delete from public.push_subs where id in (select id from public.push_subs where user_id = auth.uid() order by created_at desc offset 9);
  insert into public.push_subs (user_id, endpoint, p256dh, auth) values (auth.uid(), p_endpoint, p_p256dh, p_auth)
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

-- Kenya's Data Protection Act: a former tenant asks, their details go and the sums stay. Their words and files go too. Answers with the files to delete
create function public.forget_tenant(p_tenancy uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare t public.tenancies; paths jsonb;
begin
  select * into t from public.tenancies where id = p_tenancy;
  perform private.must(t.account_id, 'own');
  if t.end_date is null or t.end_date > private.today() then raise exception 'This tenant still lives here. End the tenancy first.'; end if;
  select coalesce(jsonb_agg(p), '[]') into paths from (select path p from public.files where tenancy_id = t.id union select file from public.proofs where tenancy_id = t.id and file is not null union select file from public.issues where tenancy_id = t.id and file is not null) x;
  delete from public.files where tenancy_id = t.id; delete from public.notices where tenancy_id = t.id;
  update public.proofs set message = '', file = null, why = '' where tenancy_id = t.id;
  update public.issues set file = null, by_name = 'Former tenant' where tenancy_id = t.id;
  update public.moves set why = '' where tenancy_id = t.id;
  update public.tenancies set name = 'Former tenant', phone = '', email = '', kin = '', user_id = null where id = t.id;
  update public.bills set tenant_name = 'Former tenant', sent_to = null, token = gen_random_uuid() where tenancy_id = t.id;
  update public.payments set note = '', sent_to = null, token = gen_random_uuid() where tenancy_id = t.id;
  return paths;
end $$;

-- ───────────────────────────── files on disk ─────────────────────────────
-- Folders: account/private/…      managers only (contracts not shared)
--          account/t/tenancy/…    managers and that tenant (shared files, proofs of payment)
--          account/home/any/…     the whole team, and the tenant for their own reports

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('files', 'files', false, 4194304, array['image/jpeg', 'image/webp', 'image/png', 'application/pdf']) on conflict (id) do nothing;

create function private.may_file(p_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select case when cardinality(f) < 3 then false else
    f[1] in (select a::text from private.accounts_for('run') a) or (f[2] = 'home' and f[1] in (select a::text from private.accounts_for('see') a))
    or (f[2] in ('t', 'home') and exists (select 1 from public.tenancies t where t.user_id = auth.uid() and t.id::text = f[3] and t.account_id::text = f[1])) end
  from (select string_to_array(p_name, '/') f) x
$$;
create function private.may_meter(p_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.readings r join public.tenancies t on t.unit_id = r.unit_id where r.photo = p_name and t.user_id = auth.uid() and r.period >= date_trunc('month', t.start_date)::date and (t.end_date is null or r.period < t.end_date))
$$;
-- Where the photo of a reading lies, for the team and for the tenant of that time
create function public.photo_path(p_reading uuid) returns text language sql stable security definer set search_path = '' as $$
  select r.photo from public.readings r where r.id = p_reading and (r.account_id in (select private.accounts_for('see')) or private.may_meter(r.photo))
$$;
create policy "people see their files" on storage.objects for select to authenticated using (bucket_id = 'files' and private.may_file(name));
create policy "people add their files" on storage.objects for insert to authenticated with check (bucket_id = 'files' and private.may_file(name));
create policy "managers delete files" on storage.objects for delete to authenticated using (bucket_id = 'files' and (storage.foldername(name))[1] in (select a::text from private.accounts_for('run') a));
create policy "tenants see their meter photos" on storage.objects for select to authenticated using (bucket_id = 'meters' and private.may_meter(name));

-- ───────────────────────────── who may call what ─────────────────────────────

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.accounts_for(text), private.today(), private.may_file(text), private.may_meter(text), private.my_tenancies() to authenticated;
revoke execute on function public.who_am_i(), public.my_claims(), public.claim_home(uuid), public.save_my_details(uuid, text, text, boolean), public.send_proof(uuid, numeric, date, text, text, text, text, integer, uuid), public.answer_proof(uuid, boolean, numeric, text),
  public.add_issue(uuid, text, text, text), public.set_issue(uuid, text, text), public.ask_move(uuid, date, text), public.check_move(uuid, jsonb, text), public.settle_move(uuid, text), public.stop_move(uuid), public.add_file(uuid, text, text, boolean), public.remove_file(uuid),
  public.homes_now(uuid), public.meters(uuid, date), public.books(uuid, date, date), public.todo(uuid), public.my_home(uuid), public.remind(uuid[]), public.morning(), public.take_notices(), public.notice_failed(uuid), public.drop_push(text), public.save_push(text, text, text), public.photo_path(uuid), public.forget_tenant(uuid) from public, anon, authenticated;
grant execute on function public.who_am_i(), public.my_claims(), public.claim_home(uuid), public.save_my_details(uuid, text, text, boolean), public.send_proof(uuid, numeric, date, text, text, text, text, integer, uuid), public.answer_proof(uuid, boolean, numeric, text),
  public.add_issue(uuid, text, text, text), public.set_issue(uuid, text, text), public.ask_move(uuid, date, text), public.check_move(uuid, jsonb, text), public.settle_move(uuid, text), public.stop_move(uuid), public.add_file(uuid, text, text, boolean), public.remove_file(uuid),
  public.homes_now(uuid), public.meters(uuid, date), public.books(uuid, date, date), public.todo(uuid), public.my_home(uuid), public.remind(uuid[]), public.save_push(text, text, text), public.photo_path(uuid), public.forget_tenant(uuid) to authenticated;
grant execute on function public.morning(), public.take_notices(), public.notice_failed(uuid), public.drop_push(text) to service_role;
