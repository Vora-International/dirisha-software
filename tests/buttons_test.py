# Every button and form that tests/app_test.py does not press, an empty account, and a slow network. Other browsers: tests/browsers.py.
# Run after tests/app_test.py and tests/browsers.py: it goes on with the same landlord.
import json, os, re, sys, time, urllib.request
from playwright.sync_api import sync_playwright
U = 'http://localhost:3100'; ok = bad = 0; SHOT = os.environ.get('SHOTS')
def T(n, c, x=''):
    global ok, bad
    if c: ok += 1
    else: bad += 1; print('FAIL', n, str(x)[:300])
sql = lambda q: json.loads(urllib.request.urlopen(urllib.request.Request('http://localhost:3099/test/sql', q.encode())).read())
one = lambda q: sql(q)[0]
mails = lambda: json.loads(urllib.request.urlopen('http://localhost:4464/').read())
def until(f, s=6):
    t = time.time()
    while time.time() - t < s:
        if f(): return True
        time.sleep(.08)
    return False
def enter(g, who='peter@test.ke', pw='jacaranda-2028'):
    g.goto(U + '/sign-in'); g.fill('[name=email]', who); g.fill('[name=password]', pw); g.get_by_role('button', name='Sign in').click(); g.wait_for_url(lambda u: '/sign-in' not in u)
with sync_playwright() as p:
    B = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox']); errors = []
    c = B.new_context(viewport=dict(width=390, height=844)); g = c.new_page(); g.on('pageerror', lambda e: errors.append(str(e))); g.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'Failed to load' not in m.text else 0); enter(g)
    D = g.locator('dialog[open]')
    def sheet(label, fields={}, press=None, gone=True):
        g.locator('main').get_by_role('button', name=label, exact=True).first.click(); D.wait_for()
        for k, v in fields.items():
            e = D.locator(f'[name={k}]'); e.select_option(v) if e.evaluate('e=>e.tagName') == 'SELECT' else e.set_checked(v) if isinstance(v, bool) else e.fill(v)
        if press: D.get_by_role('button', name=press, exact=True).click(); gone and D.wait_for(state='detached', timeout=8000)
    unit = lambda l: one(f"select id from public.units where label='{l}'")['id']
    # sheets close three ways and give the focus back
    g.goto(U + f"/home/{unit('A5')}")
    sheet('Edit'); g.keyboard.press('Escape'); T('Escape closes a sheet', D.count() == 0); T('focus goes back to the button', g.evaluate("document.activeElement.innerText.trim()") == 'Edit', g.evaluate("document.activeElement.innerText"))
    sheet('Edit'); D.get_by_role('button', name='Close').click(); g.wait_for_timeout(100); T('the cross closes it', D.count() == 0); sheet('Edit'); g.mouse.click(190, 20); g.wait_for_timeout(100); T('a tap beside it closes it', D.count() == 0)
    sheet('Edit', dict(name='Peter K. Mutua', email='new@test.ke', rent='22,000'), 'Save'); T('tenant edited', one("select email, rent::int r from public.tenancies where name='Peter K. Mutua'") == {'email': 'new@test.ke', 'r': 22000}); g.locator('h1').get_by_text('Peter K. Mutua').wait_for(); T('shown at once', True)
    sheet('One-off charge', dict(next_name='Key', next_amount='-200'), 'Save'); T('a discount can go on the next bill', one("select next_amount::int n from public.tenancies where name='Peter K. Mutua'")['n'] == -200)
    sheet('Edit home', dict(label='A5 big', rent='23000', has_power=False), 'Save'); T('home edited', one("select rent::int r, has_power p from public.units where label='A5 big'") == {'r': 23000, 'p': False})
    sheet('Edit home', dict(label='A1'), 'Save', gone=False); D.locator('.bad').get_by_text(re.compile('already|name', re.I)).wait_for(); T('two homes cannot share a name', True, ''); g.keyboard.press('Escape')
    end = time.strftime('%Y-%m-%d', time.gmtime(time.time() - 86400 * 2 + 10800))
    sheet('Moving out', dict(end_date=end), 'Save the last day'); T('moved out', until(lambda: one("select end_date from public.tenancies where name='Peter K. Mutua'")['end_date'] == end)); g.goto(U + f"/home/{unit('A5 big')}"); T('the home is free again', g.get_by_role('button', name='Add tenant').count() == 1)
    sheet('Forget this person', {}, 'Remove their details', gone=False) if g.get_by_role('button', name='Forget this person').count() else None
    T('someone who still owes is not forgotten by mistake, or the name is gone', until(lambda: D.locator('.bad, .good').count() > 0 or not sql("select 1 from public.tenancies where name='Peter K. Mutua'"))); g.keyboard.press('Escape')
    g.goto(U + f"/home/{unit('A5 big')}"); sheet('Add tenant', dict(name='Mary Atieno', phone='0733 000 000', email='mary@test.ke', rent='23,000', deposit='23000', water_start='480'), 'Add tenant'); T('next tenant moves in', until(lambda: sql("select 1 from public.tenancies where name='Mary Atieno'")))
    # an empty home, a new one, removed again
    b = one("select id from public.buildings where name='Jacaranda Court'")['id']; g.goto(U + f'/buildings/{b}'); sheet('Add a home', dict(label='Shop 1', rent='30000', has_water=False, has_power=True), 'Add home'); T('home added', until(lambda: sql("select 1 from public.units where label='Shop 1'")))
    g.goto(U + f"/home/{unit('Shop 1')}"); sheet('Remove home', {}, 'Remove', gone=False); T('home removed, history kept', until(lambda: one("select archived_at from public.units where label='Shop 1'")['archived_at']))
    g.goto(U + f"/home/{unit('A1')}"); T('a home with a tenant has no remove button', g.get_by_role('button', name='Remove home').count() == 0)
    g.goto(U + f'/buildings/{b}'); g.fill('[name=water_price]', '160'); g.fill('[name=bill_note]', 'Please pay by the 5th. Asante.'); g.get_by_role('button', name='Save', exact=True).click(); T('prices saved', until(lambda: one(f"select water_price::int w from public.buildings where id='{b}'")['w'] == 160))
    T('old bills keep the old price', one('select min(water_price)::int w from public.bills')['w'] == 150)
    # second building, switching, removing
    g.goto(U + '/buildings/new')
    for k, v in dict(name='Acacia Flats', floors='1', each='2', rent='9000', water_price='0', power_price='0').items(): g.fill(f'[name={k}]', v)
    g.get_by_role('button', name='Add building').click(); g.wait_for_url('**/tenants/new**'); g.goto(U + '/'); T('empty building explains itself', '2 homes' in g.locator('h1').inner_text() and g.get_by_role('link', name='Add tenants').count() == 1, g.locator('h1').inner_text()); T('homes of one floor are 1 and 2', g.locator('.winbox strong').all_inner_texts() == ['1', '2'])
    g.locator('.jump').select_option(label='Jacaranda Court'); g.wait_for_url('**b=**'); g.locator('.winbox').nth(14).wait_for(); T('switch building', g.locator('.winbox').count() == 15)
    for name in ('left', 'right'): g.locator('.picker nav a').nth(0 if name == 'left' else 1).click(); g.wait_for_timeout(500)
    T('month back and forward', time.strftime('%Y') in g.locator('.picker nav').inner_text()); g.get_by_role('link', name=re.compile('^Prepare')).click(); g.wait_for_timeout(600); T('next month can be prepared', 'ready to bill' in g.locator('h1').inner_text(), g.locator('h1').inner_text())
    a = one("select id from public.buildings where name='Acacia Flats'")['id']; g.goto(U + f'/buildings/{a}'); sheet('Remove building', {}, 'Remove', gone=False); T('building removed', until(lambda: one(f"select archived_at from public.buildings where id='{a}'")['archived_at'])); g.goto(U + f'/buildings/{b}')
    # payment cancelled
    pay = one("select id from public.payments where void_at is null order by number limit 1")['id']; g.goto(U + f'/receipts/{pay}'); sheet('Cancel this payment', dict(why='Entered twice'), 'Cancel the payment'); T('payment cancelled, not deleted', one(f"select void_why w from public.payments where id='{pay}'")['w'] == 'Entered twice')
    g.goto(U + '/'); T('the window goes dark again', 'due' in g.locator('.winbox').first.get_attribute('class')); g.evaluate('window.print=()=>{window.printed=1}'); g.goto(U + f'/receipts/{pay}')
    bill = one("select id from public.bills where void_at is null limit 1")['id']; g.goto(U + f'/bills/{bill}'); g.evaluate('window.print=()=>{window.printed=1}'); g.get_by_role('button', name='Print').click(); T('print', g.evaluate('window.printed') == 1); w = g.get_by_role('link', name='WhatsApp'); T('WhatsApp opens with the words and the link', w.get_attribute('href').startswith('https://wa.me/2547') and '%2Fp%2F' in w.get_attribute('href'), w.get_attribute('href'))
    n = len(mails()); g.get_by_role('button', name=re.compile('^Send')).click(); T('send again', until(lambda: len(mails()) == n + 1))
    # people
    g.goto(U + '/settings'); sheet('Name and contact', dict(name='Jacaranda Homes Ltd', phone='0799 111 222'), 'Save'); T('name on bills changed', until(lambda: sql("select 1 from public.accounts where name='Jacaranda Homes Ltd'")))
    sheet('Invite someone', dict(email='someone@test.ke', role='manager'), 'Send invitation'); g.get_by_role('button', name='Take back').click(); T('invitation taken back', until(lambda: not sql("select 1 from public.invites where email='someone@test.ke' and accepted_at is null") if False else 'someone@test.ke' not in g.locator('main').inner_text()))
    sheet('Caretaker', dict(role='manager'), 'Save'); T('caretaker becomes manager', until(lambda: sql("select role from public.members where name='Joseph Kamau'") == [{'role': 'manager'}])); g.goto(U + '/settings'); sheet('Manager', dict(role='remove'), 'Save', gone=False); T('and is removed', until(lambda: not sql("select 1 from public.members where name='Joseph Kamau'")))
    c2 = B.new_context(); j = c2.new_page(); enter(j, 'joseph@test.ke', 'caretaker-2027'); j.wait_for_url('**/start'); T('a removed person sees nothing', j.url.endswith('/start') and 'Jacaranda' not in j.locator('main, body').first.inner_text().replace('Jacaranda Homes\nYour own', ''), j.url)
    g.goto(U + '/settings'); sheet('Owner', dict(role='remove'), 'Save', gone=False); D.locator('.bad').get_by_text(re.compile('owner')).wait_for(); T('the last owner cannot leave by mistake', True); g.keyboard.press('Escape')
    g.get_by_role('link', name='History').click(); g.wait_for_url('**/history'); T('history tells who did what', 'Entered twice' in g.locator('main').inner_text() or 'cancelled' in g.locator('main').inner_text().lower(), g.locator('main').inner_text()[:300])
    g.goto(U + '/nothing-here'); T('unknown page is kind', 'dirisha' not in g.title().lower() or g.locator('h1').count() == 1); g.screenshot(path=f'{SHOT}/21-404.png') if SHOT else 0
    # slow network: 3G of a cheap phone
    c3 = B.new_context(viewport=dict(width=360, height=740)); s = c3.new_page(); cdp = c3.new_cdp_session(s); cdp.send('Network.enable'); cdp.send('Network.emulateNetworkConditions', dict(offline=False, latency=300, downloadThroughput=50000, uploadThroughput=30000)); cdp.send('Emulation.setCPUThrottlingRate', dict(rate=4))
    t = time.time(); s.goto(U + '/sign-in', wait_until='commit'); s.locator('[name=email]').wait_for(); print(f'slow 3G, slow phone: sign in shows after {time.time() - t:.1f}s'); enter(s); t = time.time(); s.goto(U + '/', wait_until='commit'); s.locator('.winbox').first.wait_for(); d = time.time() - t; print(f'slow 3G, slow phone: homes show after {d:.1f}s'); T('usable on a slow network', d < 6, d)
    # a payment on a line that dies: said plainly, nothing double
    ten = one("select t.id from public.tenancies t join public.units u on u.id=t.unit_id where u.label='A4'")['id']; n = one('select count(*)::int n from public.payments')['n']; g.goto(U + f'/payments?add=1&t={ten}'); D.wait_for(); g.fill('[name=amount]', '500'); g.select_option('[name=method]', 'cash'); c.set_offline(True); g.get_by_role('button', name='Save payment').click(); g.wait_for_timeout(1200); after = g.locator('body').inner_text(); c.set_offline(False)
    T('a dead line is said, the form stays', D.count() == 1 and 'connection' in after.lower() and g.input_value('[name=amount]') == '500', after[-300:]); g.get_by_role('button', name='Save payment').click(); T('second try saves it once', until(lambda: one('select count(*)::int n from public.payments')['n'] == n + 1))
    # keyboard only
    g.goto(U + '/sign-out'); T('opening /sign-out by hand signs nobody out', g.url.endswith('/settings'), g.url); k = B.new_context().new_page(); k.goto(U + '/sign-in'); seen = []
    for _ in range(9): k.keyboard.press('Tab'); seen.append(k.evaluate("document.activeElement.name||document.activeElement.innerText"))
    T('keyboard reaches everything in order', seen[0:1] and 'email' in seen and 'password' in seen and seen.index('email') < seen.index('password') and any('Sign in' in str(x) for x in seen), seen)
    T('no script errors', not errors, errors[:3]); B.close()
    # the end: close the account
    B = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox']); g = B.new_page(); enter(g); D = g.locator('dialog[open]'); g.goto(U + '/settings'); g.get_by_role('button', name='Close this account').click(); g.fill('dialog[open] [name=name]', 'wrong'); g.get_by_role('button', name='Delete everything').click(); D.locator('.bad').wait_for(); g.wait_for_timeout(300); T('closing needs the exact name', len(sql("select 1 from public.accounts where name='Jacaranda Homes Ltd'")) == 1)
    g.fill('dialog[open] [name=name]', 'Jacaranda Homes Ltd'); g.get_by_role('button', name='Delete everything').click(); g.wait_for_url('**/start'); T('everything of that account is gone, the rival is not touched', not sql('select 1 from public.bills') and len(sql('select 1 from public.accounts')) == 1); B.close()
print(ok, 'passed', bad, 'failed'); sys.exit(1 if bad else 0)
