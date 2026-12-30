-- A sample landlord with half a year of books, for the local test database only.
-- Sign in with peter@test.ke, joseph@test.ke (caretaker) or mercy@test.ke (tenant), password jacaranda-2028
do $$
declare
  peter uuid; joseph uuid; mercy uuid; acc uuid; b uuid; u record; t record; m date; k int; i int; this date := date_trunc('month', private.today())::date;
  names text[] := string_to_array('Grace Wanjiku,Brian Otieno,Halima Noor,James Kariuki,Peter Mutua,Faith Chebet,Mercy Achieng,Daniel Kiprop,Amina Yusuf,John Mwangi,Lucy Njeri,Kevin Ouma,Ruth Wambui,Ali Hassan,Sarah Wairimu,David Kimani,Esther Moraa,Samson Lekolool,Joy Akinyi,Paul Muriuki,Naomi Jepkorir,Victor Omondi,Zainab Ali,Collins Barasa,Irene Mumbua,George Karanja,Winnie Adhiambo,Hassan Omar,Agnes Nduta,Eric Mutiso,Beatrice Kemunto,Felix Rotich,Caro Wangari,Moses Wekesa', ',');
  sizes text[] := array['1br','1br','2br','3br','studio']; rents int[] := array[18500,18500,27000,38000,12500];
  p record; w numeric; e numeric; rows_ jsonb; bill record; owed numeric; pay uuid;
begin
  insert into auth.users (email, email_confirmed_at, pass) values ('peter@test.ke', now(), 'jacaranda-2028') returning id into peter;
  insert into auth.users (email, email_confirmed_at, pass) values ('joseph@test.ke', now(), 'jacaranda-2028') returning id into joseph;
  insert into auth.users (email, email_confirmed_at, pass) values ('mercy@test.ke', now(), 'jacaranda-2028') returning id into mercy;
  perform set_config('request.jwt.claims', json_build_object('sub', peter)::text, true);
  acc := public.create_account('Jacaranda Homes', 'Peter Njoroge', '0712 345 678');
  insert into public.members values (acc, joseph, 'caretaker', 'Joseph Kamau', 'joseph@test.ke');
  k := 0;
  for p in select * from (values (1,'Jacaranda Court','apartments','Ongata Rongai',3,5,0),(2,'Acacia Villas','bungalows','Kitengela',1,6,32000),(3,'Ridge Mansions','mansions','Karen',1,4,95000),(4,'Baobab Flats','flats','Umoja',4,3,12000),(5,'Olive House','house','Ngong',1,1,60000)) x(n,name,kind,place,floors,each,rent) loop
    insert into public.buildings (account_id, name, kind, place, water_price, power_price, wifi_price, service_name, service_fee, due_day, pay_kind, pay_number, created_at)
      values (acc, p.name, p.kind, p.place, 150, 28, 1500, 'Garbage and security', case when p.n = 4 then 500 else 0 end, 5, 'till', '000000', now() - interval '1 year' + p.n * interval '1 minute') returning id into b;
    for i in 0 .. p.floors * p.each - 1 loop
      insert into public.units (account_id, building_id, label, size, floor, rent, sort, created_at) values (acc, b,
        case p.kind when 'apartments' then chr(65 + i / p.each) || (i % p.each + 1) when 'flats' then ((i / p.each + 1) * 100 + i % p.each + 1)::text when 'house' then 'House' else (i + 1)::text end,
        case p.n when 1 then sizes[i % 5 + 1] when 2 then case when i % 3 = 0 then '3br' else '2br' end when 3 then case when i = 0 then '5br' else '4br' end when 4 then case when i % 3 = 2 then '2br' else '1br' end else '3br' end,
        i / p.each, case when p.n = 1 then rents[i % 5 + 1] when p.n = 4 and i % 3 = 2 then 17000 else p.rent end, i, now() - interval '1 year');
    end loop;
  end loop;
  i := 0;
  for u in select x.*, row_number() over (order by g.created_at, x.sort) - 1 rn from public.units x join public.buildings g on g.id = x.building_id order by g.created_at, x.sort loop
    if u.rn % 11 = 8 then continue; end if;
    i := i + 1; if i > array_length(names, 1) then exit; end if;
    insert into public.tenancies (account_id, unit_id, name, phone, email, rent, deposit, water_start, power_start, wifi, start_date)
      values (acc, u.id, names[i], '0712 000 0' || lpad((10 + i)::text, 2, '0'), case when names[i] = 'Mercy Achieng' then 'mercy@test.ke' when i % 5 = 0 then '' else 't' || i || '@test.ke' end, u.rent, u.rent, 400 + i * 7, 1800 + i * 23, i % 3 = 0, (this - make_interval(months => 5 + i % 7))::date);
  end loop;
  update public.tenancies set user_id = mercy where email = 'mercy@test.ke';
  for k in reverse 5 .. 0 loop
    m := (this - make_interval(months => k))::date;
    for b in select id from public.buildings where account_id = acc order by created_at loop
      select jsonb_agg(z) into rows_ from (
        select jsonb_build_object('unit_id', x.id, 'kind', 'water', 'value', y.water_start + (6 - k) * (5 + x.sort % 4) + 0.35 + case when k = 0 and x.sort = 2 then 7 else 0 end) z from public.units x join public.tenancies y on y.unit_id = x.id where x.building_id = b
        union all select jsonb_build_object('unit_id', x.id, 'kind', 'power', 'value', y.power_start + (6 - k) * (38 + x.sort % 9) + 0.4) from public.units x join public.tenancies y on y.unit_id = x.id where x.building_id = b) q;
      if k = 0 and (select name from public.buildings where id = b) = 'Baobab Flats' then continue; end if;
      if rows_ is null then continue; end if;
      perform public.save_readings(b, m, rows_);
      perform public.make_bills(b, m);
    end loop;
    update public.bills set issued_on = m, due_on = m + 4, created_at = m + interval '9 hours' where account_id = acc and period = m;
    for bill in select x.*, row_number() over (order by x.number) rn from public.bills x where x.account_id = acc and x.period = m order by x.number loop
      owed := private.balance(bill.tenancy_id);
      if owed <= 0 or (k = 0 and bill.rn % 7 in (1, 6)) or (k = 1 and bill.rn % 17 = 5) then continue; end if;
      pay := public.add_payment(bill.tenancy_id, case when k = 0 and bill.rn % 7 = 3 then round(owed / 2) else owed end, least(private.today(), m + (bill.rn * 5 % 19)::int), case when bill.rn % 6 = 0 then 'cash' when bill.rn % 9 = 0 then 'bank' else 'mpesa' end,
        case when bill.rn % 6 = 0 then '' else 'T' || upper(substr(md5(bill.id::text), 1, 9)) end, '', gen_random_uuid());
      update public.payments set created_at = paid_on + interval '10 hours' where id = pay;
    end loop;
    insert into public.costs (account_id, building_id, kind, note, amount, spent_on) select acc, id, 'pay', 'Caretaker', 9500, m + 1 from public.buildings where account_id = acc and name = 'Jacaranda Court';
    insert into public.costs (account_id, building_id, kind, note, amount, spent_on) select acc, id, 'water', 'Water company', 9800 + k * 300, least(m + 12, private.today()) from public.buildings where account_id = acc and name = 'Jacaranda Court';
  end loop;
  insert into public.costs (account_id, building_id, kind, note, amount, spent_on) select acc, id, 'repair', 'Pump for the tank', 6200, private.today() - 20 from public.buildings where account_id = acc and name = 'Jacaranda Court';
  insert into public.costs (account_id, building_id, kind, note, amount, spent_on) select acc, id, 'repair', 'Roof tiles', 18500, private.today() - 70 from public.buildings where account_id = acc and name = 'Acacia Villas';
  perform set_config('request.jwt.claims', json_build_object('sub', mercy)::text, true);
  select t1.* into t from public.tenancies t1 where user_id = mercy;
  perform public.send_proof(t.id, 5000, private.today(), 'mpesa', 'TLK9B2M5RT', 'TLK9B2M5RT Confirmed. Ksh5,000.00 sent to till 654321 on 28/12/26', null, 0, gen_random_uuid());
  perform public.add_issue(t.unit_id, 'water', 'Kitchen tap drips all night', null);
  perform set_config('request.jwt.claims', json_build_object('sub', peter)::text, true);
  perform public.ask_move((select x.id from public.tenancies x where x.name = 'James Kariuki'), private.today() + 30, 'New job in Nakuru');
  update public.notices set sent_at = now();
end $$;
