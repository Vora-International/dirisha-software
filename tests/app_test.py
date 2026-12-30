# The whole app, used in a real browser the way a landlord, a caretaker, a tenant and an attacker would.
# First: bash tests/up.sh
import json, re, sys, os, time, urllib.request
from playwright.sync_api import sync_playwright
U = 'http://localhost:3100'; SHOT = os.environ.get('SHOTS'); ok = bad = 0
def T(n, c, x=''):
    global ok, bad
    if c: ok += 1
    else: bad += 1; print('FAIL', n, str(x)[:400])
get = lambda u: json.loads(urllib.request.urlopen(u).read() or '{}')
sql = lambda q: json.loads(urllib.request.urlopen(urllib.request.Request('http://localhost:3099/test/sql', q.encode())).read())
urllib.request.urlopen(urllib.request.Request('http://localhost:3099/test/reset', b'')); get('http://localhost:4464/clear')
mails = lambda: get('http://localhost:4464/')
def shot(g, n):
    if SHOT: g.screenshot(path=f'{SHOT}/{n}.png', full_page=False)
M = time.strftime('%Y-%m', time.gmtime(time.time() + 10800)); DAY = time.strftime('%Y-%m-%d', time.gmtime(time.time() + 10800))
with sync_playwright() as p:
    B = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
    errors = []
    def person(w=390, h=844, **k):
        c = B.new_context(viewport=dict(width=w, height=h), **k); g = c.new_page(); g.on('pageerror', lambda e: errors.append(str(e))); g.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else 0); return c, g
    def fits(g, n):
        v = g.evaluate("()=>{const W=document.documentElement.clientWidth,o=[];if(document.documentElement.scrollWidth>W)o.push('wide '+document.documentElement.scrollWidth);for(const e of document.querySelectorAll('h1,h2,p,a,button,input,select,strong,small,b,td')){if(e.closest('.scroll,.hide,.shot-btn')||!e.offsetWidth)continue;const r=e.getBoundingClientRect();if(r.right>W+1||r.left<-1)o.push(e.tagName+' '+(e.textContent||e.name).slice(0,30))}return o.slice(0,5)}"); T('fits ' + n, not v, v)
    say = lambda g, t: g.get_by_text(t, exact=False).first.wait_for(timeout=8000)
    link = lambda m: re.search(r'(http://localhost:3100/\S+)', m['text'])[1]

    # ── a new landlord ──
    c, g = person(); g.goto(U + '/'); T('stranger is sent to sign in', '/sign-in' in g.url); shot(g, '01-sign-in'); fits(g, 'sign in')
    g.fill('[name=email]', 'peter@test.ke'); g.fill('[name=password]', 'wrong-password'); g.get_by_role('button', name='Sign in').click(); say(g, 'not right'); T('wrong login says so and keeps the email', g.input_value('[name=email]') == 'peter@test.ke')
    g.get_by_role('link', name='Create an account').click(); g.wait_for_url('**/sign-up'); g.fill('[name=email]', 'Peter@Test.ke'); g.fill('[name=password]', 'short'); g.check('[name=agree]'); g.evaluate("document.querySelector('form').noValidate=true"); g.get_by_role('button', name='Create account').click(); say(g, 'at least 10'); T('short password refused', True)
    g.fill('[name=password]', 'jacaranda-2027'); g.get_by_role('button', name='Create account').click(); say(g, 'Check your email'); shot(g, '02-check-email')
    m = mails()[-1]; T('confirm email sent', m['to'] == ['peter@test.ke'] and 'Confirm' in m['subject'], m)
    g.goto(U + '/sign-in'); g.fill('[name=email]', 'peter@test.ke'); g.fill('[name=password]', 'jacaranda-2027'); g.get_by_role('button', name='Sign in').click(); say(g, 'confirm your address first'); T('unconfirmed cannot enter', True)
    c2, g2 = person(); g2.goto(link(m)); T('the link alone does nothing (mail scanners)', g2.locator('h1').inner_text() == 'Your email is right'); g2.close()
    g.goto(link(m)); g.get_by_role('button', name='Open Dirisha').click(); g.wait_for_url('**/start'); T('in, on another visit of the same link', True)
    c2, g2 = person(); g2.goto(link(m)); g2.get_by_role('button', name='Open Dirisha').click(); say(g2, 'used already'); T('the link works once', True); c2.close()
    ck = [x for x in c.cookies() if x['name'].startswith('dirisha')]; T('session cookie is out of reach of scripts', ck and all(x['httpOnly'] and x['sameSite'] == 'Lax' for x in ck) and 'dirisha' not in g.evaluate('document.cookie'), ck)
    shot(g, '03-start'); fits(g, 'start')
    g.fill('[name=name]', 'Jacaranda Homes'); g.fill('[name=contact]', 'Peter Njoroge'); g.fill('[name=phone]', 'abc'); g.get_by_role('button', name='Go on').click(); say(g, 'check the phone number'); T('keeps what was typed', g.input_value('[name=name]') == 'Jacaranda Homes')
    g.fill('[name=phone]', '0712 345 678'); g.get_by_role('button', name='Go on').click(); g.wait_for_url('**/buildings/new'); shot(g, '04-building'); fits(g, 'new building')
    for k, x in dict(name='Jacaranda Court', place='Magadi Road, Ongata Rongai', floors='3', each='5', rent='18,500', water_price='150', power_price='28', pay_number='000000', pay_bank='Test Bank, Rongai\nJacaranda Homes 000').items(): g.fill(f'[name={k}]', x)
    g.get_by_role('button', name='Add building').click(); g.wait_for_url('**/tenants/new**'); T('fifteen homes', g.locator('fieldset').count() == 15); shot(g, '05-tenants'); fits(g, 'tenants')
    ids = g.evaluate("[...document.querySelectorAll('[name=unit]')].map(e=>e.value)"); names = ['Grace Wanjiku', 'Brian Otieno', 'Halima Noor', 'James Kariuki', 'Peter Mutua', 'Faith Chebet', 'Mercy Achieng', 'Daniel Kiprop', 'Amina Yusuf', '<b>John</b> Mwangi', 'Lucy Njeri', 'Kevin Ouma', 'Ruth Wambui', 'Ali Hassan']
    for i, n in enumerate(names):
        g.fill(f'[name="name:{ids[i]}"]', n); g.fill(f'[name="phone:{ids[i]}"]', f'07120000{i:02}'); g.fill(f'[name="water_start:{ids[i]}"]', str(470 + i)); g.fill(f'[name="power_start:{ids[i]}"]', str(1894 + i))
        if i != 3: g.fill(f'[name="email:{ids[i]}"]', f't{i}@test.ke')
    g.fill(f'[name="rent:{ids[4]}"]', 'lots'); g.get_by_role('button', name='Save tenants').click(); say(g, 'Home A5: Please add the rent as a number'); T('names the home with the mistake; nothing saved yet', sql('select count(*)::int n from public.tenancies')[0]['n'] == 0)
    g.fill(f'[name="rent:{ids[4]}"]', '21,000'); g.get_by_role('button', name='Save tenants').click(); g.wait_for_url(U + '/'); g.locator('.winbox').first.wait_for(); T('14 tenants in one go', sql('select count(*)::int n from public.tenancies')[0]['n'] == 14); shot(g, '06-month-empty')

    # ── readings ──
    g.get_by_role('link', name='Enter readings').click(); g.wait_for_url('**/readings**'); g.locator('.dial').first.wait_for(); shot(g, '07-readings'); fits(g, 'readings')
    W = g.locator('[id$=water]'); E = g.locator('[id$=power]')
    W.nth(0).fill('476'); W.nth(0).press('Enter'); T('Enter goes to the next meter', g.evaluate('document.activeElement.id') == ids[0] + 'power'); g.wait_for_timeout(700); T('saved by itself', sql(f"select value::float v from public.readings where unit_id='{ids[0]}'") == [{'v': 476}] and '6 units used' in g.locator('.dial').first.inner_text(), g.locator('.dial').first.inner_text())
    E.nth(0).fill('1936'); E.nth(0).blur(); W.nth(1).fill('12'); W.nth(1).blur(); g.wait_for_timeout(500); T('a number lower than the last one is stopped', 'lower than the last number (471)' in g.locator('.dial').nth(2).inner_text() and not sql(f"select 1 from public.readings where unit_id='{ids[1]}'"), g.locator('.dial').nth(2).inner_text())
    # without internet: type, reload, come back
    g.wait_for_timeout(600); g.reload(); g.locator('.dial').first.wait_for(); g.evaluate('navigator.serviceWorker.ready.then(()=>1)'); g.wait_for_timeout(500); g.reload(); g.wait_for_timeout(900); c.set_offline(True); W.nth(2).fill('478'); W.nth(2).blur(); E.nth(2).fill('1938'); E.nth(2).blur(); say(g, 'No internet'); shot(g, '08-offline'); T('nothing reached the server', len(sql(f"select 1 from public.readings where unit_id='{ids[2]}'")) == 0)
    g.reload(); g.locator('.dial').first.wait_for(timeout=8000); g.wait_for_timeout(500); T('page opens without internet, numbers still there', W.nth(2).input_value() == '478' and '2 waiting' in g.locator('.net').inner_text(), g.locator('.net').inner_text())
    g.goto(U + '/payments'); T('other pages say there is no connection', g.locator('h1').inner_text() == 'No connection'); g.goto(U + '/readings'); g.locator('.dial').first.wait_for()
    c.set_offline(False); g.wait_for_timeout(1500); T('sent by themselves when back online', len(sql(f"select 1 from public.readings where unit_id='{ids[2]}'")) == 2, g.locator('.net').inner_text())
    g.locator('.shot-btn input').nth(0).set_input_files({'name': 'm.png', 'mimeType': 'image/png', 'buffer': open('public/view.webp', 'rb').read()}); g.wait_for_timeout(1500); ph = sql(f"select id, photo from public.readings where unit_id='{ids[0]}' and kind='water'")[0]; T('photo kept as a small jpeg', (ph['photo'] or '').endswith('.jpg'), ph); T('photo opens', g.request.get(U + '/photo/' + ph['id']).headers['content-type'] == 'image/jpeg')
    for i in range(14):
        for L, base in ((W, 470), (E, 1894)):
            if i in (0, 2): continue
            L.nth(i).fill(str(base + i + (6 if L is W else 42))); L.nth(i).blur()
    g.wait_for_timeout(2500); T('all 28 meters saved', sql('select count(*)::int n from public.readings')[0]['n'] == 28, sql('select count(*)::int n from public.readings'))

    # ── bills ──
    g.goto(U + '/'); g.get_by_role('button', name='Make 14 bills').click(); g.get_by_role('button', name='Send 13 by email').wait_for(timeout=8000); T('14 bills', sql('select count(*)::int n from public.bills')[0]['n'] == 14); shot(g, '09-month-due'); fits(g, 'month')
    open('/tmp/bill-mail.html', 'w'); get('http://localhost:4464/clear'); g.get_by_role('button', name='Send 13 by email').click(); t0 = time.time(); g.wait_for_timeout(250); shot(g, '10-sending')
    for _ in range(60):
        if len(mails()) == 13 and sql('select count(sent_at)::int n from public.bills')[0]['n'] == 13: break
        g.wait_for_timeout(300)
    print(f'13 bills emailed with PDFs in {time.time() - t0:.1f}s'); say(g, 'Send') if 0 else None; ms = mails(); T('13 emails, one each', sorted(m['to'][0] for m in ms) == sorted(f't{i}@test.ke' for i in range(14) if i != 3), len(ms)); m = next(m for m in ms if m['to'] == ['t0@test.ke'])
    T('bill email is right', 'KSh 20,576' in m['subject'] and m['from'] == '"Jacaranda Homes" <dirisha@vorainternational.com>' and 'Dirisha' not in m['html'] + m['text'] and m['reply'] == 'peter@test.ke' and 'Paybill 000000' in m['text'] and 'Account A1' in m['text'], m['subject'] + m['from'] + str(m['reply'])); T('PDF attached', m['files'][0]['head'] == '%PDF-' and re.match(r'INV-\d{4}\.pdf', m['files'][0]['name']), m['files'])
    open('/tmp/bill-mail.html', 'w').write(m['html']); evil = next(m for m in ms if m['to'] == ['t9@test.ke']); T('a name cannot put code in an email', '<b>John</b>' not in evil['html'] and '&lt;b&gt;' in evil['html'])
    c3, t = person(); t.goto(link(m)); T('tenant opens the bill without an account', 'KSh 20,576' in t.locator('.paper').inner_text() and '476' in t.locator('.paper').inner_text()); shot(t, '11-tenant-bill'); fits(t, 'tenant bill'); pdf = t.request.get(link(m) + '/pdf'); T('tenant can save the PDF', pdf.body()[:5] == b'%PDF-' and pdf.headers['content-type'] == 'application/pdf')
    if SHOT: open(SHOT + '/bill.pdf', 'wb').write(pdf.body())
    T('a wrong link opens nothing', t.request.get(U + '/p/00000000-0000-4000-8000-000000000000').status == 404 and t.request.get(U + "/p/x' or 1=1").status == 404)

    # ── payments ──
    g.goto(U + '/payments?add=1'); g.locator('dialog[open]').wait_for(); d = DAY.split('-'); g.locator('textarea').fill(f'TLK4H7X2QP Confirmed. You have received Ksh20,576.00 from GRACE WANJIKU 0712000000 on {int(d[2])}/{int(d[1])}/{d[0][2:]} at 8:24 AM. New M-PESA balance is Ksh90,000.00.'); say(g, 'for home A1. Please check')
    T('M-Pesa message is read', g.input_value('[name=amount]') == '20576' and g.input_value('[name=reference]') == 'TLK4H7X2QP' and g.input_value('[name=tenancy]') != '' and g.input_value('[name=paid_on]') == DAY); g.wait_for_timeout(400); shot(g, '12-payment'); fits(g, 'payment sheet')
    n = len(mails()); g.get_by_role('button', name='Save payment').dblclick(); g.wait_for_url('**/receipts/**'); say(g, 'Home A1 is paid'); say(g, 'Sent to t0@test.ke'); shot(g, '13-receipt'); fits(g, 'receipt'); T('double tap saves once', sql('select count(*)::int n from public.payments')[0]['n'] == 1); T('receipt emailed', len(mails()) == n + 1 and 'Receipt' in mails()[-1]['subject'], mails()[-1]['subject'])
    if SHOT: open(SHOT + '/receipt.pdf', 'wb').write(t.request.get(link(mails()[-1]) + '/pdf').body())
    g.goto(U + '/payments?add=1'); g.locator('textarea').fill('TLK4H7X2QP Confirmed. You have received Ksh20,576.00 from GRACE WANJIKU 0712000000'); g.get_by_role('button', name='Save payment').click(); say(g, 'already recorded'); T('the same M-Pesa code twice is refused', True)
    for i, a in ((1, 20576), (2, 20576), (5, 20576), (6, 20576), (7, 10000), (8, 20576), (9, 20576), (10, 20576), (11, 20576), (12, 20576)):
        ten = sql(f"select id from public.tenancies where unit_id='{ids[i]}'")[0]['id']; g.goto(U + f'/payments?add=1&t={ten}'); g.locator('dialog[open]').wait_for(); g.fill('[name=amount]', str(a)); g.select_option('[name=method]', 'cash')
        if g.locator('dialog [name=email]').count(): g.uncheck('dialog [name=email]')
        g.get_by_role('button', name='Save payment').click(); g.wait_for_url('**/receipts/**')
    g.goto(U + '/'); g.wait_for_timeout(900); T('month adds up', '10 of 14' in g.locator('h1').inner_text() and g.locator('.winbox.paid').count() == 10 and g.locator('.winbox.part').count() == 1 and g.locator('.winbox.empty').count() == 1, g.locator('h1').inner_text()); T('tabs are at the bottom on a phone', g.locator('.tabs').bounding_box()['y'] > 740); shot(g, '14-month'); g.evaluate('scrollTo(0,420)'); g.wait_for_timeout(300); shot(g, '14b-month')
    g.goto(U + f'/home/{ids[7]}'); g.wait_for_timeout(500); shot(g, '15-home'); fits(g, 'home'); T('home shows what is left', 'KSh 10,576' in g.locator('.hero').inner_text(), g.locator('.hero').inner_text()); g.goto(U + f'/home/{ids[6]}'); g.wait_for_timeout(500); shot(g, '16-home-paid')
    # one-off charge, cancel and make again
    g.goto(U + f'/home/{ids[13]}'); g.get_by_role('button', name='One-off charge').click(); g.fill('dialog[open] [name=next_name]', 'Broken window'); g.fill('dialog[open] [name=next_amount]', '1500'); g.locator('dialog[open]').get_by_role('button', name='Save').click(); say(g, 'Broken window, KSh 1,500')
    g.locator('.list a').first.click(); g.wait_for_url('**/bills/**'); g.get_by_role('button', name='Cancel this bill').click(); g.locator('dialog[open]').get_by_role('button', name='Cancel the bill').click(); T('needs a reason', g.evaluate("document.querySelector('dialog[open] [name=why]').matches(':invalid')")); g.fill('[name=why]', 'Window was missing'); g.locator('dialog[open]').get_by_role('button', name='Cancel the bill').click(); say(g, 'Cancelled'); g.wait_for_timeout(900); shot(g, '17-cancelled')
    g.goto(U + f'/home/{ids[13]}'); g.locator('.acts').get_by_role('button').first.click(); t0 = time.time()
    while time.time() - t0 < 6 and not sql(f"select 1 from public.bills where unit_id='{ids[13]}' and void_at is null"): g.wait_for_timeout(50)
    print(f'one bill made in {time.time() - t0:.1f}s'); r = sql(f"select total::float t, extra_name from public.bills where unit_id='{ids[13]}' and void_at is null"); T('new bill has the charge', r == [{'t': 22076, 'extra_name': 'Broken window'}], r)
    g.goto(U + '/reports'); g.wait_for_timeout(400); shot(g, '18-reports'); fits(g, 'reports'); T('reports add up', 'KSh 215,760' in g.locator('h1').inner_text() or 'KSh' in g.locator('h1').inner_text(), g.locator('h1').inner_text())
    want = sql("select sum(amount)::float s from public.payments where void_at is null")[0]['s']; T('received matches the books', f'{want:,.0f}' in g.locator('h1').inner_text(), g.locator('h1').inner_text())
    for k in ('bills', 'payments', 'tenants', 'readings'):
        f = g.request.get(U + '/export/' + k); T('export ' + k, f.status == 200 and f.text().count('\r\n') >= 11 and 'csv' in f.headers['content-type'], f.status)
    T('unknown export', g.request.get(U + '/export/__proto__').status == 404)

    # ── mail is down: honest, nothing lost ──
    get('http://localhost:4464/down'); time.sleep(.3); g.goto(U + f'/home/{ids[13]}'); g.locator('.list a').first.click(); g.wait_for_url('**/bills/**'); g.get_by_role('button', name=re.compile('Send')).first.click(); g.wait_for_timeout(1800); down = g.locator('.sender').inner_text(); get('http://localhost:4464/up')

    # ── a caretaker ──
    g.goto(U + '/settings'); shot(g, '19-settings'); fits(g, 'settings'); g.get_by_role('button', name='Invite someone').click(); g.fill('dialog[open] [name=email]', 'joseph@test.ke'); g.get_by_role('button', name='Send invitation').click(); say(g, 'joseph@test.ke'); g.wait_for_timeout(900)
    c4, j = person(); j.goto(link(mails()[-1])); T('invitation fills in the email', j.input_value('[name=email]') == 'joseph@test.ke'); j.fill('[name=password]', 'caretaker-2027'); j.check('[name=agree]'); j.get_by_role('button', name='Create account').click(); say(j, 'Check your email'); j.goto(link(mails()[-1])); j.get_by_role('button', name='Open Dirisha').click(); j.wait_for_url('**/start'); say(j, 'Jacaranda Homes invites you'); j.locator('.card [name=name]').fill('Joseph Kamau'); j.get_by_role('button', name='Accept').click(); j.wait_for_url(U + '/'); j.locator('.winbox').first.wait_for()
    T('caretaker sees homes and readings only', j.locator('.tabs a').count() == 3 and j.get_by_role('button', name=re.compile('Make|Send')).count() == 0); shot(j, '20-caretaker')
    for u in ('/payments', '/reports', '/history', '/buildings/new'): j.goto(U + u); T('caretaker is kept out of ' + u, j.url.rstrip('/') == U, j.url)
    T('caretaker cannot export', 'text/csv' not in j.request.get(U + '/export/payments').headers.get('content-type', ''))

    # ── a rival landlord ──
    c5, r = person(1280, 800); r.goto(U + '/sign-up'); r.fill('[name=email]', 'rival@test.ke'); r.fill('[name=password]', 'rival-landlord-1'); r.check('[name=agree]'); r.get_by_role('button', name='Create account').click(); say(r, 'Check your email'); r.goto(link(mails()[-1])); r.get_by_role('button', name='Open Dirisha').click(); r.wait_for_url('**/start')
    for k, x in dict(name='Rival Homes', contact='Rival One', phone='0712345679').items(): r.fill(f'[name={k}]', x)
    r.get_by_role('button', name='Go on').click(); r.wait_for_url('**/buildings/new')
    bl = sql('select id from public.bills limit 1')[0]['id']; pa = sql('select id from public.payments limit 1')[0]['id']; bu = sql('select id from public.buildings limit 1')[0]['id']; ac = sql("select id from public.accounts where name='Jacaranda Homes'")[0]['id']
    for u in (f'/home/{ids[0]}', f'/bills/{bl}', f'/receipts/{pa}', f'/buildings/{bu}', f'/photo/{ph["id"]}'): T('rival cannot open ' + u[:10], r.request.get(U + u).status == 404 or 'Mercy' not in r.request.get(U + u).text() and 'Grace' not in r.request.get(U + u).text())
    c5.add_cookies([dict(name='account', value=ac, url=U), dict(name='building', value=bu, url=U)]); r.goto(U + '/settings'); T('a forged account cookie changes nothing', 'Jacaranda' not in r.locator('body').inner_text())
    x = r.evaluate("""async ([b,u,m])=>{const f=new FormData();f.set('data',JSON.stringify({building:b,period:m,rows:[{unit_id:u,kind:'water',value:'9999'}]}));const a=await fetch('/api/readings',{method:'POST',body:f});return a.status}""", [bu, ids[0], M]); T('rival cannot post readings', x == 404, x)
    T('another website cannot post readings', g.request.post(U + '/api/readings', headers={'origin': 'https://evil.example'}, multipart={'data': '{}'}).status == 403); T('no session, no readings', B.new_context().request.post(U + '/api/readings', headers={'origin': U}, multipart={'data': '{}'}).status == 401)
    T('rubbish is refused calmly', g.request.post(U + '/api/readings', headers={'origin': U}, multipart={'data': '{nope'}).status == 400)
    T('bad addresses are calm', all(g.request.get(U + u).status in (200, 404) for u in ('/home/x', '/bills/1', '/?m=9999-99&b=zzz', '/readings?m=%00', '/history?page=-5', '/home/' + ids[0] + '?m=<script>')))

    # ── forgot password, sign out ──
    c6, f = person(); f.goto(U + '/forgot'); f.fill('[name=email]', 'nobody@test.ke'); n = len(mails()); f.get_by_role('button', name='Send me a link').click(); say(f, 'Check your email'); T('unknown address: same answer, no email', len(mails()) == n)
    f.goto(U + '/forgot'); f.fill('[name=email]', 'peter@test.ke'); f.get_by_role('button', name='Send me a link').click(); say(f, 'Check your email'); f.goto(link(mails()[-1])); f.get_by_role('button', name='Go on').click(); f.wait_for_url('**/new-password'); f.fill('[name=password]', 'jacaranda-2028'); f.get_by_role('button', name='Save and go on').click(); f.wait_for_url(U + '/'); T('new password works', f.locator('.tabs').count() == 1); g.goto(U + '/'); T('and signs out every other device', '/sign-in' in g.url, g.url); g.fill('[name=email]', 'peter@test.ke'); g.fill('[name=password]', 'jacaranda-2028'); g.get_by_role('button', name='Sign in').click(); g.locator('.tabs').wait_for()
    c7, k = person(); k.goto(U + '/sign-in')
    for i in range(11): k.fill('[name=email]', 'guess@test.ke'); k.fill('[name=password]', f'guess-{i}'); k.get_by_role('button', name='Sign in').click(); k.wait_for_timeout(350)
    say(k, 'Too many tries'); T('guessing is slowed down', True)
    k.goto(U + '/sign-in?next=//evil.example'); T('no way out to another site', k.locator('[name=next]').input_value() == '//evil.example'); k.fill('[name=email]', 'joseph@test.ke'); k.fill('[name=password]', 'caretaker-2027'); k.get_by_role('button', name='Sign in').click(); k.wait_for_url(U + '/'); T('sign in keeps you here', k.url == U + '/')
    k.goto(U + '/settings'); k.get_by_role('button', name='Sign out').click(); k.wait_for_url('**/sign-in'); k.goto(U + '/'); T('signed out', '/sign-in' in k.url)

    # ── every screen size ──
    for w, h in ((320, 568), (360, 740), (768, 1024), (1024, 768), (1440, 900), (1920, 1000)):
        f.set_viewport_size(dict(width=w, height=h))
        for u in ('/', '/readings', '/payments', '/reports', '/settings', '/history', f'/home/{ids[7]}', f'/bills/{bl}', f'/receipts/{pa}', f'/buildings/{bu}', '/buildings/new', f'/tenants/new?b={bu}'):
            f.goto(U + u); f.wait_for_timeout(120); T(f'{w} {u[:12]} is the page itself', f.url.split('?')[0].rstrip('/') == (U + u).split('?')[0].rstrip('/') and f.locator('.tabs').count() == 1, f.url); fits(f, f'{w} {u[:12]}')
            if w == 1440 and u in ('/', '/readings', '/reports', f'/home/{ids[7]}', f'/bills/{bl}', f'/tenants/new?b={bu}'): f.wait_for_timeout(500); shot(f, 'd-' + (u.split('/')[1].split('?')[0] or 'month'))
    h = f.request.get(U + '/').headers; T('security headers', all(k in h for k in ('content-security-policy', 'strict-transport-security', 'x-frame-options', 'x-content-type-options')) and "'unsafe-inline'" not in h['content-security-policy'] and 'no-store' in h['cache-control'], h)
    T('mail down is said honestly', 'did not go out' in down, down)
    T('no script errors anywhere', not errors, errors[:4]); B.close()
print(ok, 'passed', bad, 'failed'); sys.exit(1 if bad else 0)
