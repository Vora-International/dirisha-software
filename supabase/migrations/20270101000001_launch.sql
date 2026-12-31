-- Dirisha: M-Pesa money that arrives by itself, texts to tenants, and a list of who may join.
--
-- Nothing changes for anyone until it is switched on: no till is connected, no account sends texts, and the door stays
-- open until the first person is put on the list. Safe to run once, after the two files before it.

-- ───────────────────────────── two steps ─────────────────────────────

-- Who switched on two-step sign-in must have done both steps. The app asks for the code; this makes sure that a password alone opens nothing
create function private.whole() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' or not exists (select 1 from auth.mfa_factors where user_id = (select auth.uid()) and status = 'verified')
$$;
create or replace function private.accounts_for(need text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select account_id from public.members
  where user_id = (select auth.uid()) and (select private.whole())
    and case need when 'see' then true when 'run' then role in ('owner', 'manager') else role = 'owner' end
$$;
create or replace function private.my_tenancies() returns setof uuid language sql stable security definer set search_path = '' as
$$ select id from public.tenancies where user_id = (select auth.uid()) and (select private.whole()) $$;
create or replace function private.my_tenancy(p_tenancy uuid) returns public.tenancies language plpgsql stable security definer set search_path = '' as $$
declare t public.tenancies;
begin
  select * into t from public.tenancies where id = p_tenancy and user_id = auth.uid() and private.whole();
  if t.id is null then raise exception 'You do not have access to do this.' using errcode = '42501'; end if;
  return t;
end $$;

-- ───────────────────────────── one way to write a payment ─────────────────────────────

-- What add_payment does after its checks. Also used when M-Pesa itself says that the money is there
create function private.put_payment(t public.tenancies, p_amount numeric, p_on date, p_method text, p_ref text, p_note text, p_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare id_ uuid; n integer;
begin
  perform 1 from public.accounts where id = t.account_id for update;
  select id into id_ from public.payments where account_id = t.account_id and key = p_key;
  if id_ is not null then return id_; end if;
  update public.accounts set next_receipt = next_receipt + 1 where id = t.account_id returning next_receipt - 1 into n;
  insert into public.payments (account_id, tenancy_id, number, amount, paid_on, method, reference, note, balance_after, key, recorded_by)
    values (t.account_id, t.id, n, round(p_amount, 2), p_on, p_method, p_ref, p_note, private.balance(t.id) - round(p_amount, 2), p_key, auth.uid()) returning id into id_;
  return id_;
end $$;

-- ───────────────────────────── M-Pesa ─────────────────────────────

-- A paybill or till that tells Dirisha about every payment. The token is part of the address Safaricom calls, so nobody can read it here.
-- The keys of the landlord's Safaricom app are used once, to give Safaricom that address, and are never kept
create table public.tills (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  number text not null check (number ~ '^[0-9]{5,8}$'),
  live_at timestamptz,
  last_at timestamptz,
  created_at timestamptz not null default now(),
  unique (account_id, number)
);
create unique index one_live_till on public.tills (number) where live_at is not null;

create table public.arrivals (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  number text not null,
  code text not null check (code = upper(code) and char_length(code) between 6 and 40),
  amount numeric(12, 2) not null check (amount > 0 and amount <= 100000000),
  paid_on date not null,
  ref text not null default '' check (char_length(ref) <= 60),
  name text not null default '' check (char_length(name) <= 120),
  phone text not null default '' check (char_length(phone) <= 80),
  state text not null default 'open' check (state in ('open', 'done', 'other')),
  payment_id uuid references public.payments on delete set null,
  created_at timestamptz not null default now(),
  unique (account_id, code)
);
create index on public.arrivals (account_id) where state = 'open';

alter table public.tills enable row level security;
alter table public.arrivals enable row level security;
revoke all on public.tills, public.arrivals from public, anon, authenticated;
grant select (id, account_id, number, live_at, last_at) on public.tills to authenticated;
grant select on public.arrivals to authenticated;
create policy "managers see" on public.tills for select to authenticated using (account_id in (select private.accounts_for('run')));
create policy "managers see" on public.arrivals for select to authenticated using (account_id in (select private.accounts_for('run')));

create function private.digits(t text) returns text language sql immutable set search_path = '' as $$ select regexp_replace(coalesce(t, ''), '\D', '', 'g') $$;
-- "House B2", "hse b-2" and "B02" are all home B2
create function private.door(t text) returns text language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(regexp_replace(upper(coalesce(t, '')), '\m(HOUSE|HSE|HOME|NUMBER|NO|ROOM|RM|DOOR|UNIT|APT|FLAT|SHOP|NYUMBA)\M\.?', '', 'g'), '[^A-Z0-9]', '', 'g'), '(^|[A-Z])0+(?=[0-9])', '\1', 'g') $$;

create function public.connect_till(p_account uuid, p_number text) returns uuid language plpgsql security definer set search_path = '' as $$
declare id_ uuid; n text := private.digits(p_number);
begin
  perform private.must(p_account, 'own');
  if n !~ '^[0-9]{5,8}$' then raise exception 'Please check the number. A paybill or till has 5 to 8 digits.'; end if;
  if not exists (select 1 from public.buildings where account_id = p_account and archived_at is null and private.digits(pay_number) = n) then raise exception 'Put this number on a property first.'; end if;
  insert into public.tills (account_id, number) values (p_account, n) on conflict (account_id, number) do update set number = excluded.number returning id into id_;
  return id_;
end $$;
create function public.drop_till(p_till uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.must((select account_id from public.tills where id = p_till), 'own');
  delete from public.tills where id = p_till;
end $$;
-- For our own server only: the secret part of the address, and the word that Safaricom took it
create function public.till_token(p_till uuid) returns uuid language sql stable security definer set search_path = '' as $$ select token from public.tills where id = p_till $$;
create function public.till_live(p_till uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  -- Safaricom sends the money of a number to one address. Whoever proved last that the number is theirs has it
  update public.tills set live_at = null where number = (select number from public.tills where id = p_till) and id <> p_till;
  update public.tills set live_at = now() where id = p_till;
end $$;

-- Safaricom says that money is there. Answers what became of it: done, open (nobody knows whose it is), again, unknown
create function public.money_in(p_token uuid, p_number text, p_code text, p_amount numeric, p_on date, p_ref text, p_name text, p_phone text) returns text
language plpgsql security definer set search_path = '' as $$
declare k public.tills; a public.arrivals; t public.tenancies; q public.proofs; pay uuid; c text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g')); n integer; home text;
begin
  select * into k from public.tills where token = p_token;
  if k.id is null or k.number <> private.digits(p_number) then return 'unknown'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 or char_length(c) not between 6 and 40 then return 'unknown'; end if;
  perform 1 from public.accounts where id = k.account_id for update;
  update public.tills set last_at = now() where id = k.id;
  insert into public.arrivals (account_id, number, code, amount, paid_on, ref, name, phone)
    values (k.account_id, k.number, c, round(p_amount, 2), least(coalesce(p_on, private.today()), private.today()), left(btrim(coalesce(p_ref, '')), 60), left(btrim(coalesce(p_name, '')), 120), left(btrim(coalesce(p_phone, '')), 80))
    on conflict (account_id, code) do nothing returning * into a;
  if a.id is null then return 'again'; end if;
  -- the landlord typed it in already
  select id into pay from public.payments where account_id = k.account_id and method = 'mpesa' and reference = c and void_at is null;
  if pay is not null then update public.arrivals set state = 'done', payment_id = pay where id = a.id; return 'done'; end if;
  -- the tenant sent the same code
  select * into q from public.proofs where account_id = k.account_id and method = 'mpesa' and reference = c and state = 'wait' for update;
  if q.id is not null then
    select * into t from public.tenancies where id = q.tenancy_id;
  else
    -- the account number they typed is a home that pays to this number
    select count(*) into n from public.tenancies x join public.units u on u.id = x.unit_id join public.buildings b on b.id = u.building_id
      where x.account_id = k.account_id and x.end_date is null and b.archived_at is null and private.digits(b.pay_number) = k.number and private.door(a.ref) <> '' and private.door(u.label) = private.door(a.ref);
    if n = 1 then
      select x.* into t from public.tenancies x join public.units u on u.id = x.unit_id join public.buildings b on b.id = u.building_id
        where x.account_id = k.account_id and x.end_date is null and b.archived_at is null and private.digits(b.pay_number) = k.number and private.door(u.label) = private.door(a.ref);
    elsif n = 0 and private.digits(a.phone) = regexp_replace(a.phone, '^\+', '') and char_length(private.digits(a.phone)) >= 9 then
      -- a whole phone number, not one with stars
      select count(*) into n from public.tenancies x where x.account_id = k.account_id and x.end_date is null and right(private.digits(x.phone), 9) = right(private.digits(a.phone), 9);
      if n = 1 then select * into t from public.tenancies x where x.account_id = k.account_id and x.end_date is null and right(private.digits(x.phone), 9) = right(private.digits(a.phone), 9); end if;
    end if;
  end if;
  if t.id is null then
    perform private.tell_team(k.account_id, array['owner','manager'], 'proof', private.ksh(a.amount) || ' arrived' || case when a.name <> '' then ' from ' || a.name else '' end, 'Say which home it is for.', '/todo', true);
    return 'open';
  end if;
  pay := private.put_payment(t, a.amount, a.paid_on, 'mpesa', c, '', a.id);
  if q.id is not null then update public.proofs set state = 'yes', payment_id = pay, answered_at = now() where id = q.id; end if;
  select label into home from public.units where id = t.unit_id;
  perform private.tell_team(k.account_id, array['owner','manager'], 'proof', 'Home ' || home || ' paid ' || private.ksh(a.amount), t.name || ', by M-Pesa. It is in the books.', '/home/' || t.unit_id, false);
  return 'done';
end $$;

-- A landlord says whose money it is, or that it is not rent
create function public.place_arrival(p_arrival uuid, p_tenancy uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare a public.arrivals; t public.tenancies; pay uuid;
begin
  select * into a from public.arrivals where id = p_arrival for update;
  perform private.must(a.account_id, 'run');
  if a.state = 'done' then raise exception 'This money already has a home.'; end if;
  select * into t from public.tenancies where id = p_tenancy and account_id = a.account_id;
  if t.id is null then raise exception 'Please choose a home.'; end if;
  if exists (select 1 from public.payments where account_id = a.account_id and method = 'mpesa' and reference = a.code and void_at is null) then raise exception 'The payment % is already recorded.', a.code; end if;
  pay := private.put_payment(t, a.amount, a.paid_on, 'mpesa', a.code, '', gen_random_uuid());
  update public.arrivals set state = 'done', payment_id = pay where id = a.id;
  return pay;
end $$;
create function public.other_arrival(p_arrival uuid) returns void language plpgsql security definer set search_path = '' as $$
declare a public.arrivals;
begin
  select * into a from public.arrivals where id = p_arrival for update;
  perform private.must(a.account_id, 'run');
  if a.state <> 'open' then raise exception 'This one is already answered.'; end if;
  update public.arrivals set state = 'other' where id = a.id;
end $$;

-- A payment typed by hand closes the arrival with the same code. A cancelled one opens it again, so it can go to the right home
create function private.on_payment_arrival() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.arrivals set state = 'done', payment_id = new.id where account_id = new.account_id and new.method = 'mpesa' and code = new.reference and state <> 'done';
  elsif new.void_at is not null and old.void_at is null then
    update public.arrivals set state = 'open', payment_id = null where payment_id = new.id;
  end if;
  return null;
end $$;
create trigger arrival after insert or update of void_at on public.payments for each row execute function private.on_payment_arrival();

-- A former tenant asks to be forgotten: who paid goes, the sums stay
create function private.on_forget() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.arrivals set name = '', phone = '', ref = '' where payment_id in (select id from public.payments where tenancy_id = new.id);
  update public.notices set text_to = null where tenancy_id = new.id;
  return null;
end $$;
create trigger forget after update of name on public.tenancies for each row when (new.name = 'Former tenant' and old.name <> 'Former tenant') execute function private.on_forget();

-- When a tenant sends a code that M-Pesa told us about already, it is confirmed at once
create or replace function public.send_proof(p_tenancy uuid, p_amount numeric, p_paid_on date, p_method text, p_reference text, p_message text, p_file text, p_months integer, p_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t public.tenancies := private.my_tenancy(p_tenancy); id_ uuid; said text := upper(regexp_replace(coalesce(p_reference, ''), '\s', '', 'g')); home text; a public.arrivals; pay uuid;
begin
  perform 1 from public.tenancies where id = t.id for update;
  select id into id_ from public.proofs where tenancy_id = t.id and key = p_key;
  if id_ is not null then return id_; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then raise exception 'Please check the amount.'; end if;
  if p_paid_on is null or p_paid_on > private.today() or p_paid_on < private.today() - 400 then raise exception 'Please check the date. It cannot be after today.'; end if;
  if (select count(*) from public.proofs where tenancy_id = t.id and state = 'wait') >= 5 then raise exception 'Five payments already wait for your landlord.'; end if;
  if said <> '' and (exists (select 1 from public.payments where account_id = t.account_id and method = p_method and reference = said and void_at is null)
    or exists (select 1 from public.proofs where account_id = t.account_id and method = p_method and reference = said and state = 'wait')) then raise exception 'The payment % was already sent.', said; end if;
  insert into public.proofs (account_id, unit_id, tenancy_id, amount, paid_on, method, reference, message, file, months, key)
    values (t.account_id, t.unit_id, t.id, round(p_amount, 2), p_paid_on, p_method, said, btrim(coalesce(p_message, '')),
      case when p_file like t.account_id || '/t/' || t.id || '/%' then p_file end, coalesce(p_months, 0), p_key) returning id into id_;
  if p_method = 'mpesa' and said <> '' then
    perform 1 from public.accounts where id = t.account_id for update;
    -- the amount must be the same too, so that nobody can claim a stranger's payment by guessing
    select * into a from public.arrivals where account_id = t.account_id and code = said and state = 'open' and amount = round(p_amount, 2) for update;
    if a.id is not null then
      pay := private.put_payment(t, a.amount, a.paid_on, 'mpesa', said, '', a.id);
      update public.proofs set state = 'yes', payment_id = pay, answered_at = now() where id = id_;
      return id_;
    end if;
  end if;
  select label into home from public.units where id = t.unit_id;
  perform private.tell_team(t.account_id, array['owner','manager'], 'proof', t.name || ' sent ' || private.ksh(p_amount), 'Home ' || home || '. Please check it and confirm.', '/todo', true);
  return id_;
end $$;

-- Does a payment of this tenant show up by itself?
create function public.auto_pay(p_tenancy uuid) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare t public.tenancies := private.my_tenancy(p_tenancy);
begin
  return exists (select 1 from public.units u join public.buildings b on b.id = u.building_id join public.tills k on k.account_id = b.account_id and k.number = private.digits(b.pay_number) and k.live_at is not null where u.id = t.unit_id);
end $$;

-- ───────────────────────────── texts to tenants ─────────────────────────────

alter table public.accounts add column texts boolean not null default false;
alter table public.notices add column text_to text;
create function public.set_texts(p_account uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.must(p_account, 'own');
  update public.accounts set texts = coalesce(p_on, false) where id = p_account;
end $$;

-- Bills, reminders and receipts go to the phone of the tenant too, when the landlord wants it. At most six a month for each tenant
create function private.text_for(t public.tenancies, p_kind text) returns text language sql stable security definer set search_path = '' as $$
  select case when p_kind in ('bill', 'reminder', 'receipt') and t.end_date is null and char_length(private.digits(t.phone)) between 9 and 15
      and (select texts from public.accounts where id = t.account_id)
      and (select count(*) from public.notices where tenancy_id = t.id and text_to is not null and at > now() - interval '30 days') < 6 then t.phone end
$$;
create or replace function private.tell_tenant(p_tenancy uuid, p_kind text, p_title text, p_body text, p_href text, p_mail boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tenancies; tel text;
begin
  select * into t from public.tenancies where id = p_tenancy;
  tel := private.text_for(t, p_kind);
  if t.user_id is not null then
    perform private.tell_user(t.account_id, t.user_id, p_kind, p_title, p_body, p_href, p_mail, t.id);
    -- the same notice also goes out as a text. Who switched this kind off has no notice, so no text either
    if tel is not null then
      update public.notices set text_to = tel where tenancy_id = t.id and user_id = t.user_id and kind = p_kind and at = now() and sent_at is null and text_to is null;
    end if;
  elsif tel is not null or (p_mail and t.email <> '') then
    insert into public.notices (account_id, tenancy_id, kind, title, body, href, mail_to, text_to)
      values (t.account_id, t.id, p_kind, left(p_title, 140), left(p_body, 300), p_href, case when p_mail and t.email <> '' then t.email end, tel);
  end if;
end $$;

-- Reminders reach tenants with only a phone too
create or replace function public.remind(p_tenancies uuid[]) returns integer language plpgsql security definer set search_path = '' as $$
declare t public.tenancies; n integer := 0;
begin
  if cardinality(p_tenancies) > 1000 then raise exception 'Too many at once.'; end if;
  for t in select * from public.tenancies where id = any (p_tenancies) loop
    perform private.must(t.account_id, 'run');
    if private.balance(t.id) > 0 and (t.user_id is not null or t.email <> '' or private.text_for(t, 'reminder') is not null) and private.once('remind:' || t.id || private.today()) then perform private.remind_one(t.id); n := n + 1; end if;
  end loop;
  return n;
end $$;

create or replace function public.take_notices() returns jsonb language plpgsql security definer set search_path = '' as $$
declare out_ jsonb;
begin
  with x as (update public.notices set sent_at = now(), tries = tries + 1 where id in (select id from public.notices where sent_at is null order by at limit 100 for update skip locked) returning *)
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'title', x.title, 'body', x.body, 'href', x.href, 'mail', x.mail_to, 'tenant', x.tenancy_id is not null, 'login', x.user_id is not null,
      'text', case when x.tries = 1 then x.text_to end, 'home', (select u.label from public.tenancies t join public.units u on u.id = t.unit_id where t.id = x.tenancy_id),
      'account', jsonb_build_object('name', a.name, 'phone', a.phone, 'email', a.email), 'paper', (select b.token from public.bills b where b.tenancy_id = x.tenancy_id and b.void_at is null order by b.period desc limit 1),
      'subs', (select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'keys', jsonb_build_object('p256dh', s.p256dh, 'auth', s.auth))), '[]') from public.push_subs s where s.user_id = x.user_id and x.tries = 1))), '[]') into out_
  from x join public.accounts a on a.id = x.account_id;
  return out_;
end $$;

-- ───────────────────────────── who may join ─────────────────────────────

-- Landlords we let in. While the list is empty the door is open. From the first name on, a new account needs a place on it.
-- Tenants and helpers need none: their landlord wrote their address down
create table private.guests (
  email text primary key check (email = lower(email) and char_length(email) between 5 and 160 and email like '%_@_%'),
  name text not null default '' check (char_length(name) <= 80),
  added_at timestamptz not null default now()
);
alter table private.guests enable row level security;
-- Who keeps the list. Nobody named: whoever opened the first account
create table private.staff (email text primary key check (email = lower(email)));
alter table private.staff enable row level security;

create function public.is_staff() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null and case when exists (select 1 from private.staff) then lower(u.email) in (select email from private.staff)
    else u.id = (select user_id from public.members where role = 'owner' order by created_at limit 1) end)
$$;
create function private.must_staff() returns void language plpgsql stable security definer set search_path = '' as $$
begin if not public.is_staff() then raise exception 'You do not have access to do this.' using errcode = '42501'; end if; end $$;
create function public.guests() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.must_staff();
  return (select coalesce(jsonb_agg(jsonb_build_object('email', g.email, 'name', g.name, 'at', g.added_at, 'joined', exists (select 1 from auth.users u where lower(u.email) = g.email and u.email_confirmed_at is not null),
    'homes', (select count(*) from public.members m join public.units h on h.account_id = m.account_id and h.archived_at is null where m.role = 'owner' and m.email = g.email)) order by g.added_at desc), '[]') from private.guests g);
end $$;
create function public.add_guest(p_email text, p_name text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.must_staff();
  insert into private.guests (email, name) values (lower(btrim(p_email)), btrim(coalesce(p_name, ''))) on conflict (email) do update set name = excluded.name;
end $$;
create function public.drop_guest(p_email text) returns void language plpgsql security definer set search_path = '' as $$
begin perform private.must_staff(); delete from private.guests where email = lower(btrim(p_email)); end $$;

create function public.may_join(p_email text) returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from private.guests) or exists (select 1 from private.guests where email = lower(p_email)) or exists (select 1 from auth.users where lower(email) = lower(p_email))
    or exists (select 1 from public.invites where email = lower(p_email) and expires_at > now()) or exists (select 1 from public.tenancies where lower(email) = lower(p_email) and user_id is null and end_date is null)
$$;

create or replace function public.create_account(p_name text, p_contact text, p_phone text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); mail text; id_ uuid;
begin
  select lower(email) into mail from auth.users where id = me and email_confirmed_at is not null;
  if mail is null then raise exception 'Please confirm your email first.' using errcode = '42501'; end if;
  if exists (select 1 from private.guests) and not exists (select 1 from private.guests where email = mail) and not exists (select 1 from public.members where user_id = me and role = 'owner')
    then raise exception 'New landlords join by early access. Ask for it on our website and we write to you.'; end if;
  perform pg_advisory_xact_lock(hashtext(me::text));
  if (select count(*) from public.members where user_id = me and role = 'owner') >= 5 then raise exception 'You can own up to five accounts.'; end if;
  insert into public.accounts (name, contact_name, phone, email) values (btrim(p_name), btrim(p_contact), btrim(p_phone), mail) returning id into id_;
  insert into public.members (account_id, user_id, role, name, email) values (id_, me, 'owner', btrim(p_contact), mail);
  return id_;
end $$;

-- ───────────────────────────── who may call what ─────────────────────────────

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.accounts_for(text), private.today(), private.may_file(text), private.may_meter(text), private.my_tenancies() to authenticated;
revoke execute on function public.connect_till(uuid, text), public.drop_till(uuid), public.till_token(uuid), public.till_live(uuid), public.money_in(uuid, text, text, numeric, date, text, text, text), public.place_arrival(uuid, uuid), public.other_arrival(uuid),
  public.auto_pay(uuid), public.set_texts(uuid, boolean), public.is_staff(), public.guests(), public.add_guest(text, text), public.drop_guest(text), public.may_join(text) from public, anon, authenticated;
grant execute on function public.connect_till(uuid, text), public.drop_till(uuid), public.place_arrival(uuid, uuid), public.other_arrival(uuid), public.auto_pay(uuid), public.set_texts(uuid, boolean),
  public.is_staff(), public.guests(), public.add_guest(text, text), public.drop_guest(text) to authenticated;
grant execute on function public.till_token(uuid), public.till_live(uuid), public.money_in(uuid, text, text, numeric, date, text, text, text), public.may_join(text) to service_role;
