"""The whole app in a real browser: a landlord, a caretaker, a tenant and an attacker, from signing up to moving out.
First: bash tests/up.sh"""
import io, zipfile
from kit import *

call(STACK + '/test/reset', '')
call(POST + '/clear')

with app() as B:
    # ───────────── a new landlord ─────────────
    peter = Person(B)
    g = peter.g
    peter.go('/')
    T('a stranger is not let in', '/sign-in' in g.url or '/welcome' in g.url, g.url)
    peter.go('/welcome').fits('welcome')
    T('strangers are led to early access', g.locator('a[href$="/contact"]').count() >= 1 and g.locator('a[href="/sign-up"]').count() == 0)
    peter.go('/sign-in')
    T('also from the login', g.locator('a.early').get_attribute('href').endswith('/contact'))
    peter.go('/sign-in').fill(email='peter@test.ke', password='wrong-password').press('Sign in').say('not right')
    T('a wrong login keeps the email', g.input_value('[name=email]') == 'peter@test.ke')
    peter.go('/sign-up').fill(email='Peter@Test.ke', password='short', agree=True)
    g.evaluate("document.querySelector('form').noValidate = true")
    peter.press('Create account').say('at least 10')
    T('a short password is refused', not mails())
    peter.fill(password='jacaranda-2027').press('Create account').say('Check your email')
    m = mails('peter@test.ke')[-1]
    T('the email to confirm is out', 'Confirm' in m['subject'], m['subject'])
    link = re.search(r'http://localhost:3100/confirm\S+', m['text'])[0]
    peter.go('/sign-in').fill(email='peter@test.ke', password='jacaranda-2027').press('Sign in').say('confirm your address first')
    scanner = Person(B).go(link)
    T('opening the link alone does nothing (mail scanners do that)', scanner.g.locator('h1').inner_text() == 'Your email is right')
    peter.go(link).press('Open Dirisha')
    g.wait_for_url('**/start')
    scanner.press('Open Dirisha').say('used already')
    T('the link works once', True)
    scanner.c.close()
    ck = [x for x in peter.c.cookies() if x['name'].startswith('dirisha')]
    T('scripts cannot read the login', ck and all(x['httpOnly'] and x['sameSite'] == 'Lax' for x in ck) and 'dirisha' not in g.evaluate('document.cookie'), ck)
    peter.fits('start')
    peter.fill(name='Jacaranda Homes', contact='Peter Njoroge', phone='abc').press('Go on').say('check the phone number')
    T('a mistake keeps what was typed', g.input_value('[name=name]') == 'Jacaranda Homes')
    peter.fill(phone='0712 345 678').press('Go on')
    g.wait_for_url('**/properties/new')

    # ───────────── a property with four kinds of homes ─────────────
    peter.fits('new property')
    peter.fill(name='Jacaranda Court', place='Magadi Road, Ongata Rongai', floors='2', each='4')
    plan = g.locator('.plan select')
    for i, size in enumerate(('1br', '1br', '2br', '3br')):
        plan.nth(i).select_option(size)
    peter.fill(**{'rent:1br': '18,500', 'rent:2br': '26000', 'rent:3br': '38000'})
    peter.fill(water_price='150', power_price='28', wifi_price='1500', service_fee='300', due_day='5', pay_kind='till', pay_number='654321', pay_bank='Test Bank, Rongai')
    peter.press('Add property')
    g.wait_for_url('**/tenants/new**')
    units = {u['label']: u for u in sql('select id, label, size, floor, rent::int rent from public.units')}
    T('eight homes, each with its kind and rent', sorted(units) == ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4'] and units['B4']['size'] == '3br' and units['B4']['rent'] == 38000 and units['B1']['floor'] == 1, units)
    H = {k: v['id'] for k, v in units.items()}

    # ───────────── tenants, all on one page ─────────────
    peter.fits('add tenants')
    people = dict(A1='Grace Wanjiku', A2='Brian Otieno', A3='Halima Noor', A4='James Kariuki', B1='=1+1 <b>Faith</b>', B2='Mercy Achieng', B3='Daniel Kiprop')
    for i, (home, name) in enumerate(people.items()):
        u = H[home]
        peter.fill(**{f'name:{u}': name, f'phone:{u}': f'07120000{i:02}', f'water_start:{u}': str(470 + i), f'power_start:{u}': str(1894 + i), f'deposit:{u}': str(units[home]['rent'])})
        if home != 'A4':
            peter.put(f'email:{u}', f'{home.lower()}@test.ke')
    peter.put(f'wifi:{H["A1"]}', True)
    peter.put(f'rent:{H["B2"]}', 'lots')
    peter.press('Save tenants').say('Home B2: Please add the rent')
    T('a mistake names its home, and nothing is saved by half', one('select count(*)::int from public.tenancies') == 0)
    peter.put(f'rent:{H["B2"]}', '18,500')
    peter.press('Save tenants')
    g.wait_for_url(lambda u: '/tenants/new' not in u)
    T('seven tenants in one go', one('select count(*)::int from public.tenancies') == 7)
    ten = {r['label']: r['id'] for r in sql('select u.label, t.id from public.tenancies t join public.units u on u.id = t.unit_id')}
    B1 = one('select id from public.buildings')

    # ───────────── a caretaker joins ─────────────
    peter.go('/settings').fits('settings')
    peter.sheet('Invite someone', 'Send invitation', email='joseph@test.ke', role='caretaker')
    T('the invitation is out', until(lambda: any('invites you' in m['subject'] for m in mails('joseph@test.ke'))))
    joseph = Person(B).sign_up('joseph@test.ke')
    j = joseph.g
    j.wait_for_url('**/start')
    joseph.say('Jacaranda Homes invites you')
    joseph.fill(j.locator('form').filter(has=j.get_by_role('button', name='Accept')), name='Joseph Kamau').press('Accept')
    j.wait_for_url(APP + '/')
    joseph.say('Read the meters')
    joseph.fits('caretaker home')
    T('the caretaker sees no money', 'KSh' not in joseph.text(), joseph.text()[:300])

    # ───────────── reading the meters, also without internet ─────────────
    joseph.go('/readings')
    j.locator('.dial').first.wait_for()
    joseph.fits('readings')
    W = lambda h: j.locator(f'[id="{H[h]}water"]')
    E = lambda h: j.locator(f'[id="{H[h]}power"]')
    saved = lambda h, k='water': one(f"select value::float from public.readings where unit_id = '{H[h]}' and kind = '{k}'")
    T('the tenants are named, the empty home too', all(n in joseph.text() for n in ('Grace Wanjiku', 'Mercy Achieng')))
    W('A1').fill('476')
    W('A1').press('Enter')
    T('Enter goes on to the next meter', j.evaluate('document.activeElement.id') == H['A1'] + 'power')
    T('a reading saves itself', until(lambda: saved('A1') == 476))
    joseph.say('6 units used')
    E('A1').fill('1936,5')
    E('A1').blur()
    T('a comma is fine', until(lambda: saved('A1', 'power') == 1936.5))
    W('A2').fill('12')
    W('A2').blur()
    joseph.say('lower than the last number (471)')
    T('a number that runs backwards is stopped', saved('A2') is None)
    j.reload()
    j.evaluate('navigator.serviceWorker.ready.then(() => 1)')
    j.wait_for_timeout(500)
    j.reload()
    j.wait_for_timeout(900)
    joseph.c.set_offline(True)
    W('A2').fill('477')
    W('A2').blur()
    E('A2').fill('1937')
    E('A2').blur()
    joseph.say('No internet')
    joseph.shot('offline')
    j.reload()
    j.locator('.dial').first.wait_for()
    T('the page opens without internet and still has the numbers', until(lambda: W('A2').input_value() == '477') and until(lambda: '2 waiting' in j.locator('.net').inner_text()), j.locator('.net').inner_text())
    T('nothing reached the server', saved('A2') is None)
    joseph.go('/issues')
    T('other pages say there is no connection', j.locator('h1').inner_text() == 'No connection')
    joseph.go('/readings')
    j.locator('.dial').first.wait_for()
    joseph.c.set_offline(False)
    T('back online, they go out by themselves', until(lambda: saved('A2') == 477 and saved('A2', 'power') == 1937))
    j.locator('.shot-btn input').first.set_input_files(PHOTO)
    T('a photo is kept, small', until(lambda: (one(f"select photo from public.readings where unit_id = '{H['A1']}' and kind = 'water'") or '').endswith('.jpg')))
    photo = one(f"select id from public.readings where unit_id = '{H['A1']}' and kind = 'water'")
    T('the caretaker can open it', joseph.get('/photo/' + photo).headers['content-type'] == 'image/jpeg')
    # a meter that was changed: the old one ended at 480, the new one began at 0
    W('B3').fill('3')
    W('B3').blur()
    joseph.press('New meter?')
    j.locator('.swap input').nth(0).fill('480')
    j.locator('.swap input').nth(1).fill('0')
    j.locator('.swap').get_by_role('button', name='Save').click()
    T('a new meter in the middle of a month', until(lambda: saved('B3') == 3))
    for i, h in enumerate(('A3', 'A4', 'B1', 'B2')):
        W(h).fill(str(478 + i))
        W(h).blur()
    for i, h in enumerate(('A3', 'A4', 'B1', 'B2', 'B3')):
        E(h).fill(str(1938 + i))
        E(h).blur()
    T('all meters are read', until(lambda: one('select count(*)::int from public.readings') == 14), one('select count(*)::int from public.readings'))
    T('the landlord hears it once', until(lambda: one("select count(*)::int from public.notices where kind = 'reading'") == 1))

    # ───────────── bills ─────────────
    peter.go(f'/properties/{B1}').fits('property')
    peter.press('Make 7 bills')
    T('seven bills', until(lambda: one('select count(*)::int from public.bills') == 7))
    bills = {r['label']: r for r in sql('select u.label, b.id, b.token, b.total::float total, b.water::float water, b.power::float power, b.wifi::float wifi from public.bills b join public.units u on u.id = b.unit_id')}
    T('the sum is right to the cent (worked out by hand)', bills['A1']['total'] == 18500 + 6 * 150 + 42.5 * 28 + 1500 + 300, bills['A1'])
    T('only who has Wi-Fi pays for it', bills['A2']['wifi'] == 0 and bills['A3']['total'] == 26000 + 6 * 150 + 42 * 28 + 300, bills['A3'])
    T('old and new meter are added up', bills['B3']['water'] == (480 - 476 + 3) * 150, bills['B3'])
    peter.go(f'/properties/{B1}').press('Send 6 by email')
    T('six emails, one for each address', until(lambda: one('select count(*)::int from public.bills where sent_at is not null') == 6, 20))
    m = mails('a1@test.ke')[-1]
    T('the bill arrives with its PDF, from the landlord, answers go to them', m['files'] and m['files'][0]['head'] == '%PDF-' and 'Jacaranda Homes' in m['from'] and m['reply'] == 'peter@test.ke' and '22,390' in m['text'], m)
    paper = Person(B).go('/p/' + bills['A1']['token'])
    T('a tenant opens it without an account', '22,390' in paper.text() and '654321' in paper.text())
    paper.fits('the bill')
    T('and saves the PDF', paper.get(f"/p/{bills['A1']['token']}/pdf").body()[:5] == b'%PDF-')
    T('a guessed link opens nothing', paper.get('/p/00000000-0000-4000-8000-000000000000').status == 404)

    # ───────────── payments by the landlord ─────────────
    peter.go('/payments/new').fits('add a payment')
    today = f'{NOW.tm_mday}/{NOW.tm_mon}/{NOW.tm_year % 100}'
    g.locator('textarea').fill(f'TLK4H7X2QP Confirmed. You have received Ksh22,390.00 from GRACE WANJIKU 0712000000 on {today} at 8:24 AM.')
    peter.say('for home A1')
    T('the M-Pesa message fills in the form', g.input_value('[name=amount]') == '22390' and g.input_value('[name=reference]') == 'TLK4H7X2QP' and g.input_value('[name=tenancy]') == ten['A1'])
    peter.press('Save payment')
    g.wait_for_url('**/receipts/**')
    peter.say('Home A1 is paid')
    T('the receipt goes out by email', until(lambda: any('eceipt' in m['subject'] for m in mails('a1@test.ke'))), [m['subject'] for m in mails('a1@test.ke')])
    peter.fits('receipt')
    receipt = g.url.split('/receipts/')[1].split('?')[0]
    peter.go('/payments/new').fill(tenancy=ten['A2'], amount='100', reference='TLK4H7X2QP').press('Save payment')
    T('the same M-Pesa code cannot count twice', until(lambda: g.locator('.bad').first.inner_text() != '') and one('select count(*)::int from public.payments') == 1, peter.text()[-300:])
    peter.go('/payments/new').fill(tenancy=ten['A2'], amount='10000', method='cash', reference='')
    peter.c.set_offline(True)
    peter.press('Save payment').say('no connection')
    T('a dead line keeps the form', g.input_value('[name=amount]') == '10000')
    peter.c.set_offline(False)
    peter.press('Save payment')
    g.wait_for_url('**/receipts/**')
    T('the second try saves it once', one('select count(*)::int from public.payments') == 2)
    peter.say('is left to pay')

    # ───────────── a tenant with their own login ─────────────
    peter.go(f'/home/{H["B2"]}').fits('home')
    peter.press('Invite to their own login').say('Sent to b2@test.ke')
    mercy = Person(B).sign_up('b2@test.ke')
    t = mercy.g
    t.wait_for_url('**/start')
    mercy.say('Home B2, Jacaranda Court')
    mercy.press('Yes, open my home')
    t.wait_for_url(APP + '/')
    mercy.say(', Mercy')  # the greeting goes by the clock
    due = 18500 + (481 - 475) * 150 + (1941 - 1899) * 28 + 300
    T('she sees what she owes', f'{due:,}' in mercy.text(), mercy.text()[:400])
    for path in ('/', '/bills', '/bills?k=receipts', '/bills?k=reminders', '/pay', '/issues', '/my-home', '/settings', '/notices'):
        mercy.go(path).fits('tenant ' + path)
    others = ('Grace', 'Brian', 'Halima', 'Daniel')
    for path in ('/', '/bills', '/pay', '/issues', '/my-home', '/properties', '/reports', f'/home/{H["A1"]}', f'/bills/{bills["A1"]["id"]}', f'/receipts/{receipt}', '/history', '/todo', '/readings', '/tenants/new', '/payments/new', '/costs/new', '/add', f'/properties/{B1}/edit'):
        mercy.go(path)
        T('a tenant finds no neighbour on ' + path, not any(n in mercy.text() for n in others), mercy.text()[:200])

    # she pays a part, with the message as proof
    mercy.go('/pay').press('A part')
    t.locator('textarea').fill(f'TLK9B2M5RT Confirmed. Ksh15,000.00 sent to till 999888 on {today} at 9:12 PM.')
    mercy.say('Careful: this went to 999888')
    t.locator('textarea').fill(f'TLK9B2M5RT Confirmed. Ksh15,000.00 sent to till 654321 on {today} at 9:12 PM.')
    T('the message fills in her form', t.input_value('[name=amount]') == '15,000' and t.input_value('[name=reference]') == 'TLK9B2M5RT')
    mercy.put('file', PHOTO)
    t.wait_for_timeout(400)
    mercy.press('Send the proof').say('You get a receipt when it is confirmed')
    T('nothing counts before the landlord confirms', one('select count(*)::int from public.payments') == 2)
    T('she is thanked, and told what is left', 'Asante, Mercy' in mercy.text() and f'{due - 15000:,}' in t.locator('.thanks').inner_text(), mercy.text()[-400:])
    T('the landlord gets a notice and an email', until(lambda: any('15,000' in m['subject'] + m['text'] for m in mails('peter@test.ke'))), [m['subject'] for m in mails('peter@test.ke')])
    peter.go('/todo').fits('to do')
    T('proof with its screenshot', g.locator('img.thumb').count() == 1 and until(lambda: g.locator('img.thumb').evaluate('e => e.naturalWidth') > 0))
    peter.sheet('Confirm', 'Yes, it arrived')
    T('it is a payment now, with a receipt', until(lambda: one("select amount::int from public.payments where reference = 'TLK9B2M5RT'") == 15000))
    T('the receipt reaches her', until(lambda: any('eceipt' in m['subject'] for m in mails('b2@test.ke'))), [m['subject'] for m in mails('b2@test.ke')])
    mercy.go('/')
    T('a part came in: the card says so', t.locator('.sumcard.part').count() == 1 and '15,000 paid' in t.locator('.sumcard').inner_text(), t.locator('.sumcard').inner_text())
    T('no red letter in the first weeks', t.locator('.letter').count() == 0)
    do("update public.bills set due_on = private.today() - 22")
    mercy.go('/').say('22 days late')
    mercy.say('Your tenancy may be cancelled')
    mercy.fits('red letter')
    do("update public.bills set due_on = private.today() - 21")
    mercy.go('/')
    T('the letter waits for three full weeks', t.locator('.letter').count() == 0 and '21 days late' not in mercy.text())
    T('she owes the rest', f'{due - 15000:,}' in mercy.text())
    mercy.go('/pay').press('1 year ahead')
    T('a year ahead is worked out', t.input_value('[name=amount]') == f'{due - 15000 + 12 * 18500:,}', t.input_value('[name=amount]'))
    mercy.fill(reference='TLK9B2M5XX').press('Send the proof').say('You get a receipt')
    peter.go('/todo').sheet('Not received', 'Tell the tenant', why='It is not on my phone yet')
    T('a refused proof is no payment', until(lambda: one("select state from public.proofs where reference = 'TLK9B2M5XX'") == 'no') and one('select count(*)::int from public.payments') == 3)
    mercy.go('/').say('It is not on my phone yet')

    # ───────────── repairs ─────────────
    mercy.go('/issues').press('Report something')
    mercy.fill(mercy.open, body='The kitchen tap drips all night', kind='water', file=PHOTO)
    t.wait_for_timeout(400)
    mercy.press('Send', _in=mercy.open)
    mercy.open.wait_for(state='detached')
    joseph.go('/issues').say('The kitchen tap drips all night')
    T('the caretaker sees the photo', until(lambda: j.locator('img.thumb').evaluate('e => e.naturalWidth') > 0))
    joseph.press('I have seen it')
    T('seen', until(lambda: one('select state from public.issues') == 'seen'))
    joseph.go('/issues').sheet('It is fixed', 'Mark as fixed', note='New washer in the tap')
    mercy.go('/issues').say('New washer in the tap')
    mercy.go('/notices')
    T('she heard it step by step', one("select count(*)::int from public.notices where kind = 'issue' and tenancy_id is not null") == 2, sql('select kind, title from public.notices'))

    # ───────────── files ─────────────
    peter.go(f'/home/{H["B2"]}').sheet('Add a file', 'Save file', file=PDF, name='Tenancy agreement', shared=True)
    peter.sheet('Add a file', 'Save file', file=PHOTO, name='Copy of the ID', shared=False)
    paths = {r['name']: r['path'] for r in sql('select name, path from public.files')}
    T('two files kept', len(paths) == 2, paths)
    mercy.go('/my-home').say('Tenancy agreement')
    T('she sees the shared one only', 'Copy of the ID' not in mercy.text())
    f = lambda who, name: who.get('/file?p=' + paths[name]).status
    T('and can open only that', f(mercy, 'Tenancy agreement') == 200 and f(mercy, 'Copy of the ID') == 404)
    T('the caretaker opens neither', f(joseph, 'Tenancy agreement') == 404 and f(joseph, 'Copy of the ID') == 404)
    T('the landlord opens both', f(peter, 'Tenancy agreement') == 200 and f(peter, 'Copy of the ID') == 200)
    T('a stranger opens nothing', 'pdf' not in paper.get('/file?p=' + paths['Tenancy agreement']).headers.get('content-type', ''))
    fake = {'name': 'contract.pdf', 'mimeType': 'application/pdf', 'buffer': b'<script>alert(1)</script>'}
    peter.go(f'/home/{H["B2"]}').sheet('Add a file', 'Save file', stays=True, file=fake, name='Bad')
    peter.say('Please choose a photo or a PDF')
    g.keyboard.press('Escape')

    # ───────────── reminders and notices ─────────────
    call(POST + '/clear')
    T('the morning job needs its key', paper.get('/api/cron').status == 401)
    key = {'authorization': 'Bearer cron-test'}
    do("update public.bills set due_on = private.today() - 5")
    T('good morning', paper.get('/api/cron', headers=key).status == 200)
    reminded = sorted(m['to'][0] for m in mails() if 'late' in m['subject'] and m['to'][0] != 'peter@test.ke')
    T('everyone who owes is reminded, nobody else', reminded == ['a2@test.ke', 'a3@test.ke', 'b1@test.ke', 'b2@test.ke', 'b3@test.ke'], reminded)
    T('the landlord hears who is late', any('late at Jacaranda Court' in m['subject'] for m in mails('peter@test.ke')), [m['subject'] for m in mails('peter@test.ke')])
    n = len(mails())
    paper.get('/api/cron', headers=key)
    T('twice on one morning sends nothing twice', len(mails()) == n, len(mails()) - n)
    peter.go('/reports?r=owe').press(re.compile('^Remind'), exact=False).say('reminded today already')
    do("update private.told set key = 'old:' || key where key like 'remind:%'")
    call(POST + '/down')
    peter.go(f'/home/{H["B3"]}').press('Remind').say('1 reminder is on the way')
    T('mail is down: the reminder waits', until(lambda: one("select count(*)::int from public.notices where sent_at is null and mail_to = 'b3@test.ke'") == 1))
    call(POST + '/up')
    paper.get('/api/cron', headers=key)
    T('and goes out later', until(lambda: len(mails('b3@test.ke')) == 2), len(mails('b3@test.ke')))
    # notices on the phone. The browser's own part is played by a test phone, the rest is real, also the encryption
    phone = call(POST + '/phone').decode()
    fake_push = f"""() => {{ const sub = {phone}; let on = null;
        const s = {{ endpoint: sub.endpoint, toJSON: () => sub, unsubscribe: async () => ((on = null), true) }};
        PushManager.prototype.getSubscription = async () => on; PushManager.prototype.subscribe = async () => (on = s);
        Notification.requestPermission = async () => 'granted'; Object.defineProperty(Notification, 'permission', {{ get: () => 'default' }}) }}"""
    t.add_init_script(f'({fake_push})()')
    mercy.go('/settings')
    sw = t.get_by_role('switch', name='On this device')
    until(lambda: sw.is_enabled())
    sw.click()
    T('notices on this device: on', until(lambda: one('select count(*)::int from public.push_subs') == 1), mercy.text()[-400:])
    peter.go(f'/home/{H["B2"]}').press('Remind').say('on the way')
    T('it reaches the phone, signed and encrypted', until(lambda: any('late' in x['title'] and x['signed'] for x in pushed())), pushed())
    T('and the mailbox', until(lambda: len(mails('b2@test.ke')) == 2), len(mails('b2@test.ke')))
    t.get_by_role('switch', name='Payment reminders').click()
    until(lambda: 'reminder' in (one("select off::text from public.prefs") or ''))
    do("update private.told set key = 'older:' || key where key like 'remind:%'")
    n = len(pushed()), len(mails('b2@test.ke'))
    peter.go(f'/home/{H["B2"]}').press('Remind')
    g.wait_for_timeout(1500)
    T('switched off means silence', (len(pushed()), len(mails('b2@test.ke'))) == n, (n, len(pushed()), len(mails('b2@test.ke'))))
    t.get_by_role('switch', name='Payment reminders').click()
    until(lambda: 'reminder' not in one("select off::text from public.prefs"))
    call(POST + '/gone')
    do("update private.told set key = 'oldest:' || key where key like 'remind:%'")
    peter.go(f'/home/{H["B2"]}').press('Remind').say('on the way')
    T('a phone that said no is forgotten', until(lambda: one('select count(*)::int from public.push_subs') == 0))
    d = Person(B, permissions=['notifications']).sign_in('b2@test.ke')
    d.g.evaluate('navigator.serviceWorker.ready.then(() => 1)')
    cdp, found = d.c.new_cdp_session(d.g), []
    cdp.on('ServiceWorker.workerRegistrationUpdated', lambda e: found.extend(r['registrationId'] for r in e['registrations']))
    cdp.send('ServiceWorker.enable')
    d.g.wait_for_timeout(300)
    cdp.send('ServiceWorker.deliverPushMessage', dict(origin=APP, registrationId=found[-1], data=json.dumps(dict(title='KSh 5,876 is late', body='Test', href='https://evil.example'))))
    shown = 'navigator.serviceWorker.ready.then(r => r.getNotifications()).then(l => l.map(n => [n.title, n.data.href]))'
    until(lambda: d.g.evaluate(shown))
    T('the phone shows it, and it leads only into Dirisha', d.g.evaluate(shown) == [['KSh 5,876 is late', '/']], d.g.evaluate(shown))
    d.c.close()

    # ───────────── moving out ─────────────
    mercy.go('/my-home').sheet('Ask to move out', 'Send', leave_on=DAY, why='New job in Nakuru')
    joseph.go('/').say('Homes to check')
    joseph.press('Check the home').fill(joseph.open, **{'what:0': 'Broken window', 'amount:0': '1,500', 'file:0': PHOTO})
    j.wait_for_timeout(400)
    joseph.press('The home is checked', _in=joseph.open)
    joseph.open.wait_for(state='detached')
    T('the caretaker sees no deposit', 'Deposit' not in joseph.text() and '18,500' not in joseph.text(), joseph.text()[:500])
    mercy.go('/my-home').say('Broken window')
    peter.go('/todo')
    left = due - 15000
    back = 18500 - 1500 - left
    T('deposit less damage less open bills', f'{back:,}' in peter.text(), peter.text()[:700])
    peter.sheet('Agree and close', f'I gave back KSh {back:,}', ref='TLM1A2B3C4')
    T('settled: nothing is owed on either side', until(lambda: one(f"select private.balance('{ten['B2']}')::int") == 0), one(f"select private.balance('{ten['B2']}')::int"))
    mercy.go('/my-home').say(f'{back:,}')
    T('she sees where it went', 'TLM1A2B3C4' in mercy.text())

    # ───────────── reports ─────────────
    laptop = Person(B, 1440, 900).sign_in('peter@test.ke', 'jacaranda-2027')
    l = laptop.g
    sums = sql("select coalesce(sum(total),0)::float s from public.bills where void_at is null")[0]['s']
    for name, title in dict(sum='Overview', roll='Rent roll', owe='Who owes', homes='Empty homes', use='Water and electricity', pay='Payments', cost='Costs', tenants='Tenants', repairs='Repairs', deposits='Deposits', tax='Tax guide').items():
        laptop.go('/reports').press(title)
        laptop.fits('report ' + title)
        with l.expect_download() as got:
            laptop.press('Excel file')
        z = zipfile.ZipFile(got.value.path())
        T(f'report "{title}" opens as Excel', z.testzip() is None and 'xl/workbook.xml' in z.namelist() and 'NaN' not in laptop.text(), got.value.suggested_filename)
    laptop.go('/reports?r=roll')
    T('the rent roll adds up to the bills', f'{sums:,.0f}' in laptop.text().replace('.00', '') or f'{sums:,.2f}' in laptop.text(), (sums, laptop.text()[:600]))
    l.get_by_label('Kind of home').select_option('3br')
    T('a filter by kind of home', until(lambda: 'James Kariuki' in l.locator('table').first.inner_text() and 'Grace' not in l.locator('table').first.inner_text()))
    T('the address keeps the filter', 'size=3br' in l.url)
    l.reload()
    T('also after loading again', 'Grace' not in l.locator('table').first.inner_text())
    laptop.press('Clear')
    l.get_by_label('Months', exact=True).select_option('own')
    l.get_by_label('From', exact=True).fill('2024-01')
    T('older months are fetched', until(lambda: 'from=2024-01' in l.evaluate('location.href')))
    laptop.go('/reports?r=roll')
    l.get_by_role('button', name='Home', exact=True).first.click()
    first = l.locator('tbody tr').first.inner_text()
    l.locator('th button').first.click()
    T('a table can be sorted', l.locator('tbody tr').first.inner_text() != first)
    l.get_by_role('button', name=re.compile('^Save ')).first.click()
    with l.expect_download() as got:
        l.get_by_role('button', name='CSV file').click()
    csv = open(got.value.path(), encoding='utf-8-sig').read()
    T('CSV: a name never becomes a formula', "'=1+1" in csv and '\n=1+1' not in csv and ',=1+1' not in csv, csv[:300])
    laptop.go('/costs/new').fits('add a cost')
    laptop.fill(amount='6,200', kind='repair', note='New pump for the tank').press('Save cost').say('It counts in your reports now')
    laptop.go('/reports?r=cost').say('New pump for the tank')
    l.get_by_role('button', name=re.compile(r'\d')).filter(has_text=re.compile('Dec|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov')).last.click()
    laptop.open.wait_for()
    laptop.fill(laptop.open, why='Entered twice').press('Cancel the cost', _in=laptop.open)
    laptop.open.wait_for(state='detached')
    T('a cost is cancelled, not deleted', one('select void_why from public.costs') == 'Entered twice')
    laptop.go('/reports').press('Make your own')
    l.get_by_label('Show', exact=True).select_option(index=1)
    laptop.g.get_by_label('Name', exact=True).fill('My own chart')
    laptop.press('Keep on my first page').say('on your first page now')
    laptop.go('/').say('My own chart')
    laptop.sheet('Remove', 'Remove the chart')
    T('and removed again', until(lambda: one('select count(*)::int from public.charts') == 0))

    # ───────────── one tenant as a file ─────────────
    laptop.go(f'/home/{H["A1"]}/report').say('Every month')
    laptop.fits('report of one tenant')
    T('billed and paid agree', laptop.text().count('22,390') >= 3, laptop.text()[:400])
    for as_, head in (('pdf', b'%PDF-'), ('xlsx', b'PK')):
        got = laptop.get(f'/home/{H["A1"]}/report/file?as={as_}')
        T(f'the {as_} carries the name and the home', got.body()[: len(head)] == head and 'Grace Wanjiku A1 Report' in got.headers['content-disposition'], got.headers.get('content-disposition'))
    for who, name in ((joseph, 'the caretaker'), (mercy, 'a tenant'), (paper, 'a stranger')):
        got = who.get(f'/home/{H["A1"]}/report/file?as=pdf')
        T(f'{name} gets no report', got.body()[:5] != b'%PDF-' and 'Grace' not in got.headers.get('content-disposition', ''), (got.status, got.url))

    # ───────────── the caretaker and money, everywhere ─────────────
    for path in ('/', '/properties', f'/properties/{B1}', f'/home/{H["A1"]}', f'/home/{H["A3"]}', '/readings', '/issues', '/notices', '/settings'):
        joseph.go(path).fits('caretaker ' + path)
        T('no amounts for the caretaker on ' + path, not re.search(r'KSh|22,390|28,376|18,500|26,000', j.content()), path)
    for path in ('/reports', '/todo', '/payments/new', '/costs/new', '/tenants/new', '/properties/new', f'/properties/{B1}/edit', f'/bills/{bills["A1"]["id"]}', f'/receipts/{receipt}', '/history', '/pay', '/bills', '/my-home'):
        joseph.go(path)
        T('closed to the caretaker: ' + path, not re.search(r'KSh|22,390|18,500', j.content()), j.url)

    # ───────────── another landlord tries everything ─────────────
    rival = Person(B).sign_up('rival@test.ke')
    r = rival.g
    r.wait_for_url('**/start')
    rival.fill(name='Rival Homes', contact='Rita Rival', phone='0733 000 000').press('Go on')
    r.wait_for_url('**/properties/new')
    rival.go('/').say('Add your first property')
    for path in ('/', '/reports', '/todo', '/properties', '/add', '/readings', '/issues', '/notices', '/settings', '/history', '/payments/new', '/costs/new', '/tenants/new'):
        rival.go(path).fits('empty account ' + path)
        T('an empty account is no dead end: ' + path, 'went wrong' not in rival.text().lower() and 'Jacaranda' not in rival.text().replace('Jacaranda Homes', ''), rival.text()[:200])
    for path in (f'/properties/{B1}', f'/properties/{B1}/edit', f'/home/{H["A1"]}', f'/bills/{bills["A1"]["id"]}', f'/receipts/{receipt}', f'/readings?b={B1}', f'/tenants/new?b={B1}', f'/reports?b={B1}'):
        rival.go(path)
        T('nothing for the rival on ' + path, not any(n in r.content().replace('placeholder="Jacaranda Court"', '') for n in (*others, 'Mercy Ach', 'Jacaranda Court')), (r.url, rival.text()[:200]))
    T('no report of a tenant for the rival', rival.get(f'/home/{H["A1"]}/report/file?as=pdf').status == 404 and rival.get(f'/home/{H["A1"]}/report').status == 404)
    T('no file, no photo', rival.get('/file?p=' + paths['Copy of the ID']).status == 404 and rival.get('/photo/' + photo).status == 404)
    T('no climbing out of the folder', all(rival.get('/file?p=' + x).status == 404 for x in ('../../etc/passwd', paths['Copy of the ID'] + '/../x', '%00', '')))
    send = lambda who, **k: who.g.request.post(APP + '/api/readings', multipart=dict(data=json.dumps(dict(building=B1, period=MONTH, rows=[dict(unit_id=H['B4'], kind='water', value='1')]))), **k)
    T('no readings into another account', send(rival, headers={'origin': APP}).status == 404)
    T('no readings from another website', send(joseph, headers={'origin': 'https://evil.example'}).status == 403)
    T('signing out from another website does nothing', rival.g.request.post(APP + '/sign-out', headers={'origin': 'https://evil.example'}, max_redirects=0).status == 403)
    # the forms of the landlord, sent by the rival with the landlord's numbers in them
    rival.go('/properties/new').fill(name='Acacia House', floors='1', each='1', **{'rent:1br': '9000'}, water_price='0', power_price='0').press('Add property')
    r.wait_for_url('**/tenants/new**')
    mine = one("select u.id from public.units u join public.buildings b on b.id = u.building_id where b.name = 'Acacia House'")
    rival.go(f'/home/{mine}').press('Edit home')
    r.evaluate("id => (document.querySelector('dialog[open] [name=id]').value = id)", H['A1'])
    rival.fill(rival.open, label='Stolen').press('Save', _in=rival.open)
    r.wait_for_timeout(900)
    T('a changed number in a form changes nothing', one(f"select label from public.units where id = '{H['A1']}'") == 'A1')

    # ───────────── what a page tells the browser ─────────────
    h = paper.get('/sign-in').headers
    T('security headers', "default-src 'none'" in h['content-security-policy'] and "'unsafe-inline'" not in h['content-security-policy'] and h['x-frame-options'] == 'DENY' and h['x-content-type-options'] == 'nosniff' and 'max-age' in h['strict-transport-security'] and 'x-powered-by' not in h, h)
    for path in ('/', '/settings', '/reports', '/welcome'):
        html = laptop.get(path).text()
        T('no key and no database address in the page ' + path, not re.search(r'3099|service_role|supabase|sb_secret|eyJhbGci', html), path)
    for to in ('https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)'):
        x = Person(B).go('/sign-in?next=' + to).fill(email='rival@test.ke', password='jacaranda-2028')
        x.press('Sign in')
        x.g.wait_for_url(lambda u: '/sign-in' not in u)
        T('sign in never leads to another website', x.g.url.startswith(APP), x.g.url)
        x.c.close()
    x = Person(B).go('/sign-in')
    for i in range(12):
        x.fill(email='a1@test.ke', password=f'guess-number-{i}').press('Sign in')
        until(lambda: x.g.locator('.bad').first.inner_text() != '' and x.g.locator('.form .btn').get_attribute('aria-busy') == 'false')
    T('guessing passwords is slowed down', 'Too many tries' in x.text(), x.text()[-200:])
    before = one('select count(*)::int from auth.users')
    x.go('/forgot').fill(email='nobody@test.ke').g.locator('.form .btn').click()
    x.g.wait_for_timeout(800)
    T('"forgot" does not tell who has an account', 'nobody@test.ke' in x.text() and not mails('nobody@test.ke') and one('select count(*)::int from auth.users') == before)
    x.go('/forgot').fill(email='peter@test.ke').g.locator('.form .btn').click()
    until(lambda: any('new password' in m['subject'] for m in mails('peter@test.ke')))
    link = re.search(r'http://localhost:3100/confirm\S+', [m for m in mails('peter@test.ke') if 'new password' in m['subject']][-1]['text'])[0]
    x.go(link).press('Go on')
    x.g.wait_for_url('**/new-password')
    x.fill(password='jacaranda-2028').press('Save and go on')
    x.g.wait_for_url(APP + '/')
    peter.go('/')
    T('a new password signs other phones out', until(lambda: (peter.go('/reports') and '/reports' not in g.url), 5), g.url)
    T('no script errors anywhere', not Person.errors, Person.errors[:5])
finish()
