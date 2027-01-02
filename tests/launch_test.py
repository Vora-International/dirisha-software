"""What came with the launch: M-Pesa that confirms itself, texts, lists of tenants, who may join, two steps, the copy.
First: bash tests/up.sh, then load tests/seed.sql (see README)."""
import io, urllib.error, zipfile
from kit import *

outbox = lambda: json.loads(call(STACK + '/test/outbox'))
code = lambda key: json.loads(call(STACK + '/test/code', key))


def paid(url, **k):
    body = {'TransactionType': 'Pay Bill', 'TransID': 'TLZ1AB2CD3', 'TransTime': time.strftime('%Y%m%d%H%M%S', NOW), 'TransAmount': '1000.00', 'BusinessShortCode': '654321', 'BillRefNumber': '', 'MSISDN': '2547 ***** 126', 'FirstName': 'JOHN', **k}
    try:
        return urllib.request.urlopen(urllib.request.Request(url, json.dumps(body).encode(), {'Content-Type': 'application/json'})).status
    except urllib.error.HTTPError as e:
        return e.code


def money(label, b='Jacaranda Court'):
    return one(f"select coalesce(sum(p.amount), 0)::int from public.payments p join public.tenancies t on t.id = p.tenancy_id join public.units u on u.id = t.unit_id join public.buildings b on b.id = u.building_id where u.label = '{label}' and b.name = '{b}' and p.void_at is null")


with app() as B:
    do("update public.buildings set pay_kind = 'paybill', pay_number = '654 321' where name = 'Jacaranda Court'")
    do("update public.buildings set pay_kind = 'till', pay_number = '777001' where name <> 'Jacaranda Court'")
    peter = Person(B, 1440, 900).sign_in('peter@test.ke')
    g = peter.g

    # ───────────── light is the main look ─────────────
    night = Person(B, color_scheme='dark').go('/welcome')
    T('light, also on a dark phone', night.g.evaluate('getComputedStyle(document.documentElement).colorScheme') == 'light')

    # ───────────── connecting a paybill ─────────────
    peter.go('/settings').fits('settings')
    row = g.locator('button.row', has_text='654321')
    row.click()
    peter.fill(peter.open, key='wrong-key-123', secret='wrong-secret').press('Connect', _in=peter.open)
    peter.say('does not know these keys')
    T('wrong keys connect nothing', one('select count(*)::int from public.tills where live_at is not null') == 0)
    peter.fill(peter.open, key='right-key-1', secret='right-secret-1').press('Connect', _in=peter.open)
    peter.open.wait_for(state='detached', timeout=10000)
    said = [x for x in outbox() if x['to'] == 'safaricom'][-1]
    url = said['ConfirmationURL']
    T('Safaricom got our address', said['ShortCode'] == '654321' and '/api/paid/' in url and 'mpesa' not in url.lower(), said)
    T('the number is on', 'On' in g.locator('button.row', has_text='654321').inner_text())
    T('the keys are nowhere', 'right-secret-1' not in json.dumps(sql('select * from public.tills')))
    T('nobody can read the secret part', peter.g.evaluate("document.documentElement.outerHTML").count(url.split('/')[-2]) == 0)

    # ───────────── money arrives ─────────────
    before = money('B2')
    T('the question before a payment is answered', paid(url.replace('/in', '/ask')) == 200 and money('B2') == before)
    T('the account number finds the home', paid(url, TransID='TLZ000001A', TransAmount='1200.00', BillRefNumber='hse b-02') == 200 and money('B2') == before + 1200, money('B2'))
    T('told twice, counted once', paid(url, TransID='TLZ000001A', TransAmount='1200.00', BillRefNumber='hse b-02') == 200 and money('B2') == before + 1200)
    T('a wrong address gets nothing', paid(APP + '/api/paid/00000000-0000-4000-8000-000000000000/in', TransID='TLZ00000XX', BillRefNumber='B2') == 404)
    T('another number gets nothing', paid(url, TransID='TLZ00000XY', BusinessShortCode='111111', BillRefNumber='B2') == 404)
    T('nonsense gets nothing', paid(url, TransAmount='-5') == 400 and paid(url, TransID='') == 400)
    T('no money from any of these', money('B2') == before + 1200)

    T('nobody knows whose it is', paid(url, TransID='TLZ000002B', TransAmount='777.00', BillRefNumber='rent', FirstName='DANIEL', LastName='KIPROP') == 200)
    peter.go('/').say('without a home')
    peter.go('/todo').say('whose is it?')
    peter.fits('to do with an arrival')
    card = g.locator('article', has_text='whose is it?')
    T('the likely home is chosen', 'Daniel Kiprop' in card.locator('select').evaluate('e => e.selectedOptions[0].textContent'), card.inner_text()[:300])
    b3 = money('B3')
    peter.press('Put it there', _in=card)
    T('it is in the books of that home', until(lambda: money('B3') == b3 + 777), money('B3'))
    paid(url, TransID='TLZ000003C', TransAmount='50', BillRefNumber='')
    peter.go('/todo').sheet('This is not rent', 'It is not rent')
    T('not rent: gone, and counts nowhere', until(lambda: one("select state from public.arrivals where code = 'TLZ000003C'") == 'other'))

    # a tenant sends the code, before or after M-Pesa does
    mercy = Person(B).sign_in('mercy@test.ke')
    mercy.go('/pay').say('This number tells us by itself')
    paid(url, TransID='TLZ000004D', TransAmount='900', BillRefNumber='x')
    b2 = money('B2')
    mercy.press('Another amount') if mercy.g.get_by_role('button', name='Another amount').count() else mercy.press('A part')
    mercy.fill(amount='900', reference='TLZ000004D').press('Send the proof')
    T('money that waited is confirmed at once', until(lambda: money('B2') == b2 + 900) and one("select state from public.proofs where reference = 'TLZ000004D'") == 'yes')
    mercy.go('/pay')
    mercy.press('Another amount') if mercy.g.get_by_role('button', name='Another amount').count() else mercy.press('A part')
    mercy.fill(amount='800', reference='TLZ000005E').press('Send the proof')
    mercy.g.wait_for_selector('.thanks')
    T('a proof waits for M-Pesa', money('B2') == b2 + 900)
    paid(url, TransID='TLZ000005E', TransAmount='800', BillRefNumber='nothing')
    T('and is confirmed when it says so', until(lambda: money('B2') == b2 + 1700) and one("select state from public.proofs where reference = 'TLZ000005E'") == 'yes')
    # a payment that went to the wrong home is cancelled, and comes back to be placed
    pay = one("select id from public.payments where reference = 'TLZ000002B'")
    do(f"update public.payments set void_at = now(), void_why = 'Wrong home' where id = '{pay}'")
    T('a cancelled one asks again whose it is', one("select state from public.arrivals where code = 'TLZ000002B'") == 'open')

    # ───────────── texts ─────────────
    n = len(outbox())
    do("update public.tenancies set phone = '0700 000 009' where name = 'Daniel Kiprop'")
    peter.go('/settings')
    peter.press('Turn on', _in=g.locator('section', has_text='Texts to tenants'))
    T('texts are on', until(lambda: one("select texts from public.accounts limit 1")))
    paid(url, TransID='TLZ000006F', TransAmount='100', BillRefNumber='B2')
    T('a receipt goes to WhatsApp', until(lambda: any(x.get('by') == 'whatsapp' and 'KSh 100 received' in x['words'][1] for x in outbox()[n:])), outbox()[n:])
    paid(url, TransID='TLZ000007G', TransAmount='100', BillRefNumber='B3')
    T('without WhatsApp the SMS takes over', until(lambda: any(x.get('by') == 'sms' and x['to'] == '+254700000009' and '/p/' in x['message'] and x['from'] == 'DIRISHA' for x in outbox()[n:])), outbox()[n:])
    for i in range(12):
        paid(url, TransID=f'TLZ10000{i:02}', TransAmount='10', BillRefNumber='B3')
    time.sleep(1.5)
    many = [x for x in outbox()[n:] if x.get('by') == 'sms' and x['to'] == '+254700000009']
    T('at most six texts a month', len(many) == 6, len(many))

    # ───────────── a list of tenants ─────────────
    yard = one("select id from public.buildings where name = 'Olive House'")
    peter.go(f'/tenants/new?b={yard}')
    peter.fits('add tenants')
    label = one(f"select label from public.units where building_id = '{yard}'")
    book = io.BytesIO()
    with zipfile.ZipFile(book, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('xl/worksheets/sheet1.xml', f'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>House</t></is></c><c r="B1" t="inlineStr"><is><t>Tenant name</t></is></c><c r="C1" t="inlineStr"><is><t>Phone</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>{label}</t></is></c><c r="B2" t="inlineStr"><is><t>Wambui Nyokabi</t></is></c><c r="C2"><v>712345999</v></c></row><row r="3"><c r="A3" t="inlineStr"><is><t>Z9</t></is></c><c r="B3" t="inlineStr"><is><t>Lost Person</t></is></c></row></sheetData></worksheet>')
    g.locator('.fill > summary').click()
    g.locator('.fill input[type=file]').set_input_files({'name': 'tenants.xlsx', 'mimeType': 'application/octet-stream', 'buffer': book.getvalue()})
    peter.say('1 tenant is filled in')
    peter.say('Lost Person (Z9)')
    T('nothing is saved before Save', one("select count(*)::int from public.tenancies where name = 'Wambui Nyokabi'") == 0)
    peter.press('Save tenants')
    T('the tenant from the file lives here', until(lambda: one("select phone from public.tenancies where name = 'Wambui Nyokabi'") == '0712345999'), one("select phone from public.tenancies where name = 'Wambui Nyokabi'"))

    # ───────────── a copy of everything ─────────────
    got = peter.get('/settings/copy')
    names = zipfile.ZipFile(io.BytesIO(got.body())).read('xl/workbook.xml').decode()
    T('the owner takes a copy', all(x in names for x in ('Homes', 'Tenants', 'Bills', 'Payments', 'Meters')), names[:300])
    joseph = Person(B).sign_in('joseph@test.ke')
    T('nobody else does', joseph.get('/settings/copy').status == 404 and mercy.get('/settings/copy').body()[:2] != b'PK')

    # ───────────── who may join ─────────────
    stranger = Person(B).go('/sign-up').fill(email='new@test.ke', password='jacaranda-2028', agree=True)
    stranger.press('Create account').say('has no invitation yet')
    T('closed even before anybody is on the list', one("select count(*)::int from auth.users where email = 'new@test.ke'") == 0)
    T('only we see the list', mercy.get('/early').status == 404 and joseph.get('/early').status == 404)
    peter.go('/early').say('The door is closed')
    peter.fits('early access')
    peter.fill(email='landlady@test.ke', name='Amina Yusuf').press('Let them in')
    T('she gets an email', until(lambda: any('place on Dirisha is ready' in m['subject'] for m in mails('landlady@test.ke'))))
    stranger.press('Create account').say('has no invitation yet')
    T('a stranger gets no account', one("select count(*)::int from auth.users where email = 'new@test.ke'") == 0)
    amina = Person(B).sign_up('landlady@test.ke')
    amina.say('set up your homes')
    amina.fill(name='Amina Homes', contact='Amina Yusuf', phone='0711 222 333').press('Go on')
    amina.g.wait_for_url('**/properties/new')
    T('she opens her account', one("select count(*)::int from public.accounts where name = 'Amina Homes'") == 1)
    T('she does not see the list', amina.get('/early').status == 404)
    do("insert into auth.users (email, pass, email_confirmed_at) values ('sneaky@test.ke', 'jacaranda-2028', now())")
    sneaky = Person(B).sign_in('sneaky@test.ke')
    sneaky.fill(name='Sneaky', contact='Sneaky', phone='0711 222 333').press('Go on').say('join by early access')

    # ───────────── two steps ─────────────
    peter.go('/settings')
    peter.press('Two-step sign-in Off').press('Start', _in=peter.open)
    peter.open.locator('.scan').wait_for()
    key = peter.open.locator('.key').inner_text().strip()
    peter.fill(peter.open, code='000000').press('Turn it on', _in=peter.open)
    peter.say('not right')
    peter.fill(peter.open, code=code(key)).press('Turn it on', _in=peter.open)
    peter.open.wait_for(state='detached', timeout=10000)
    peter.g.get_by_role('button', name='Two-step sign-in On', exact=True).wait_for()
    thief = Person(B).go('/sign-in').fill(email='peter@test.ke', password='jacaranda-2028').press('Sign in')
    thief.say('Your code')
    thief.fits('your code')
    for path in ('/', '/reports', '/settings', '/start', '/new-password'):
        thief.go(path)
        T('the password alone does not open ' + path, '/two-step' in thief.g.url, thief.g.url)
    T('nor a file', thief.get('/settings/copy').body()[:2] != b'PK')
    thief.go('/two-step').fill(code='123456').press('Go on').say('not right')
    thief.fill(code=code(key)).press('Go on')
    thief.g.wait_for_url(APP + '/')
    T('the code does', 'Peter' in thief.text())
    peter.press('Two-step sign-in On').fill(peter.open, code=code(key)).press('Turn off', _in=peter.open)
    T('and it can be switched off', until(lambda: one('select count(*)::int from auth.mfa_factors') == 0))

    # search engines see the welcome page and nothing else
    out = Person(B)
    front, door, bill = out.get('/welcome'), out.get('/sign-in'), out.get('/p/' + one('select token from public.bills limit 1'))
    T('the welcome page may be found', 'x-robots-tag' not in front.headers and 'content="index, follow"' in front.text())
    T('the login and the bills may not', all('noindex' in r.headers.get('x-robots-tag', '') and r.status == 200 for r in (door, bill)))
    T('robots, sitemap and picture are open', 'Sitemap: ' in out.get('/robots.txt').text() and '/welcome</loc>' in out.get('/sitemap.xml').text() and out.get('/share.jpg').headers['content-type'] == 'image/jpeg')

    T('no errors in any browser', not Person.errors, Person.errors[:4])
finish()
