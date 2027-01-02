"""Presses every button and every link on every page, as each person, on a phone. Says what each one did.
Then: an empty account, no connection, a bad connection, and a customer who tries to break it.
First: bash tests/up.sh, then load tests/seed.sql (see README)."""
import random
import urllib.parse
from kit import *

LOOK = """() => [...document.querySelectorAll('main button, main a[href], main summary, nav a[href], dialog[open] button, dialog[open] a[href]')]
  .filter(e => e.offsetWidth && e.checkVisibility({ visibilityProperty: true }) && !e.disabled && !(document.querySelector('dialog[open]') && !e.closest('dialog[open]')))
  .map((e, i) => (e.setAttribute('data-n', i), { n: i, name: (e.ariaLabel || e.innerText || e.title || '').trim().replace(/\\s+/g, ' ').slice(0, 46), href: e.getAttribute('href'),
    on: e.ariaPressed == 'true' || e.ariaCurrent == 'page' || e.disabled, out: e.target == '_blank' || /^(tel|mailto|https?):/.test(e.getAttribute('href') || '') }))"""
SEE = """() => [location.pathname + location.search, document.querySelectorAll('dialog[open]').length, document.body.innerText, document.documentElement.className,
  [...document.querySelectorAll('[aria-pressed],[aria-checked],[aria-expanded],[aria-sort],details')].map(e => '' + e.ariaPressed + e.ariaChecked + e.ariaExpanded + e.ariaSort + e.open).join(),
  [...document.querySelectorAll('input,select,textarea')].map(e => e.value + e.checked).join(), document.activeElement.outerHTML.slice(0, 80), document.querySelectorAll('svg path').length]"""
BROKEN = re.compile(r'[Ww]ent wrong|Application error|\bundefined\b|\bNaN\b|\[object')
done = []
_T = T


def T(name, right, seen=''):
    if right:
        print('ok  ', name)
    _T(name, right, seen)



def press_all(x, who, path):
    """Every button and link of one page, each from a fresh page"""
    g = x.g
    x.go(path)
    g.wait_for_timeout(250)
    what = g.evaluate(LOOK)
    for w in what:
        if re.search('sign out', w['name'], re.I):
            continue  # pressed last, for every person
        x.go(path)
        g.wait_for_timeout(120)
        now = g.evaluate(LOOK)
        if w['n'] >= len(now) or now[w['n']]['name'] != w['name']:
            w = next((a for a in now if a['name'] == w['name'] and a['href'] == w['href']), None)
            if not w:
                continue  # an earlier press used it up: the payment is confirmed, the bill is made
        say = ''
        if w['out']:
            to = w['href']
            ok = bool(re.match(r'(tel:\+?\d{9,}|https://wa\.me/\d+|mailto:\S+@|https://|/file|/photo|/bills|/p/|/home)', to or ''))
            say = 'leads out to ' + str(to)[:60]
        else:
            before, sent = g.evaluate(SEE), []
            g.on('request', lambda r: sent.append(r.url))
            extra = []
            g.on('download', lambda d: extra.append('a file: ' + d.suggested_filename))
            g.on('popup', lambda p: extra.append('a new window'))
            printed = g.evaluate('window.print = () => (window.printed = 1)')
            try:
                g.locator(f'[data-n="{w["n"]}"]').click(timeout=5000)
            except Exception as e:
                T(f'{who} {path} [{w["name"]}]', False, 'cannot be pressed: ' + str(e)[:160].replace('\n', ' '))
                continue
            until(lambda: g.evaluate(SEE) != before or extra or g.evaluate('window.printed'), 4)
            g.wait_for_timeout(150)
            try:
                after = g.evaluate(SEE)
            except Exception:
                g.wait_for_load_state()
                after = g.evaluate(SEE)
            bad = BROKEN.search(after[2])
            if extra:
                say = extra[0]
            elif after[0] != before[0]:
                say = 'opens ' + after[0][:60]
            elif after[1] > before[1]:
                say = 'opens a sheet: ' + (x.open.first.locator('h2').first.inner_text() if x.open.first.locator('h2').count() else '')[:40]
            elif after != before:
                say = 'changes the page'
            elif w['on']:
                say = 'is where you are already'
            elif g.evaluate('window.printed'):
                say = 'prints'
            elif sent:
                say = 'asks the server'
            ok = bool(say) and not bad
            say = say or 'NOTHING HAPPENS'
            if bad:
                say += ' BROKEN: ' + bad[0]
            if ok and after[1] > before[1]:  # every sheet fits and can be closed again. Its forms are filled in by app_test.py and buttons_test.py
                g.wait_for_timeout(450)
                wide = x.open.first.evaluate("d => Math.round(d.getBoundingClientRect().right) > innerWidth || d.scrollWidth > d.clientWidth + 1")
                try:
                    x.open.first.get_by_role('button', name='Close', exact=True).click(timeout=4000)
                except Exception:
                    pass
                closed = until(lambda: x.open.count() == 0, 4)
                ok = closed and not wide
                say += (', and closes' if closed else ', BUT DOES NOT CLOSE') + (', BUT IS TOO WIDE' if wide else '')
        done.append(w)
        T(f'{who:7} {path[:34]:34} [{w["name"]}] -> {say}', ok, say)


def at_door(x):
    """Waits for the sign-in page. Asks the page itself: the address Playwright remembers stands still while Python sleeps"""
    try:
        x.g.wait_for_url(lambda u: 'sign-in' in u or 'welcome' in u, timeout=8000)
        return x.g.locator('[name=password], a[href="/sign-in"]').count() > 0
    except Exception:
        return False


with app() as B:
    home, empty = (one(f'select u.id from public.units u where {n} exists (select 1 from public.tenancies t where t.unit_id = u.id and t.end_date is null) order by sort limit 1') for n in ('', 'not'))
    yards = {r['kind']: r['id'] for r in sql('select id, kind from public.buildings')}
    bill, pay = one('select id from public.bills limit 1'), one('select id from public.payments limit 1')
    phone = dict(w=390, h=844)
    peter = Person(B, **phone).sign_in('peter@test.ke')
    for path in ('/', '/properties', f'/properties/{yards["apartments"]}', f'/properties/{yards["bungalows"]}', f'/home/{home}', f'/home/{empty}', f'/home/{home}/report', '/reports', '/reports?r=roll', '/reports?r=owe', '/reports?r=make', '/add', '/todo', '/settings', '/history', '/readings', '/issues', '/payments/new', '/costs/new', '/tenants/new', '/properties/new', f'/properties/{yards["flats"]}/edit', f'/bills/{bill}', f'/receipts/{pay}'):
        press_all(peter, 'owner', path)
    joseph = Person(B, **phone).sign_in('joseph@test.ke')
    for path in ('/', '/properties', f'/home/{home}', '/readings', '/issues', '/notices', '/settings'):
        press_all(joseph, 'care', path)
    mercy = Person(B, **phone).sign_in('mercy@test.ke')
    for path in ('/', '/bills', '/bills?k=receipts', '/usage', '/pay', '/issues', '/notices', '/my-home', '/settings'):
        press_all(mercy, 'tenant', path)
    wide = Person(B, 1440, 900).sign_in('peter@test.ke')
    for path in ('/', '/properties'):
        press_all(wide, 'laptop', path)
    guest = Person(B, **phone)
    for path in ('/welcome', '/sign-in', '/sign-up', '/forgot', '/nothing-here'):
        press_all(guest, 'guest', path)

    print('\n──────── a finger pulls a sheet down ────────')
    touch = Person(B, has_touch=True, is_mobile=True, **phone).sign_in('peter@test.ke')
    for far, out in ((60, False), (330, True)):
        touch.go('/')
        touch.g.locator('.scene button.u').first.tap()
        touch.open.wait_for()
        touch.g.wait_for_timeout(700)
        top = touch.g.locator('.pane').bounding_box()
        c = touch.c.new_cdp_session(touch.g)
        at = lambda kind, y: c.send('Input.dispatchTouchEvent', dict(type=kind, touchPoints=[] if kind == 'touchEnd' else [dict(x=120, y=y)]))
        at('touchStart', top['y'] + 60)
        for i in range(1, 13):
            at('touchMove', top['y'] + 60 + far * i / 12)
            touch.g.wait_for_timeout(16 if out else 40)
        moved = touch.open.evaluate('e => getComputedStyle(e).transform')
        at('touchEnd', 0)
        T(f'pulled {far} px: it {"leaves" if out else "springs back"}', 'matrix' in moved and until(lambda: (touch.open.count() == 0) == out) and (out or until(lambda: touch.open.evaluate('e => getComputedStyle(e).transform') == 'none')), moved)

    print('\n──────── an empty account ────────')
    do("insert into auth.users (email, pass, email_confirmed_at) values ('empty@test.ke', 'jacaranda-2028', now())")
    do("with a as (insert into public.accounts (name, contact_name, phone, email) values ('Empty Homes', 'Eve Empty', '0733 000 000', 'empty@test.ke') returning id) insert into public.members (account_id, user_id, role, name, email) select a.id, u.id, 'owner', 'Eve Empty', u.email from a, auth.users u where u.email = 'empty@test.ke'")
    eve = Person(B, **phone).sign_in('empty@test.ke')
    for path in ('/', '/properties', '/reports', '/add', '/todo', '/settings', '/history', '/readings', '/issues', '/payments/new', '/costs/new', '/tenants/new', '/properties/new'):
        press_all(eve, 'empty', path)

    print('\n──────── no connection ────────')
    peter.go('/')
    peter.g.wait_for_timeout(1500)  # the offline page is put aside on the first visit
    peter.go('/costs/new').fill(amount='1,250', kind='repair', note='Written in a tunnel')
    costs = one('select count(*)::int from public.costs')
    peter.c.set_offline(True)
    peter.press('Save cost').say('There is no connection')
    T('offline: it says so, and what was typed stays', peter.g.input_value('[name=amount]') == '1,250' and peter.g.input_value('[name=note]') == 'Written in a tunnel')
    peter.c.set_offline(False)
    peter.press('Save cost').say('It counts in your reports now')
    T('back online: saved once', one('select count(*)::int from public.costs') == costs + 1)
    peter.c.set_offline(True)
    peter.g.goto(APP + '/reports')
    T('offline: a new page is kind', 'connection' in peter.text().lower() or 'offline' in peter.text().lower(), peter.text()[:200])
    peter.c.set_offline(False)
    joseph.go(f'/readings?b={yards["flats"]}')
    box = joseph.g.locator('main input[inputmode]').first
    joseph.c.set_offline(True)
    box.fill('9999')
    box.press('Tab')
    joseph.g.wait_for_timeout(1500)
    was = one('select count(*)::int from public.readings where value = 9999')
    T('offline: no broken picture on the readings page', joseph.g.evaluate("[...document.images].filter(i => i.offsetParent && i.complete && !i.naturalWidth).map(i => i.src)") == [], joseph.g.evaluate("[...document.images].filter(i => !i.naturalWidth).map(i => i.src)"))
    joseph.c.set_offline(False)
    T('offline: a meter reading waits, then goes out by itself', was == 0 and until(lambda: one('select count(*)::int from public.readings where value = 9999') == 1, 20), was)

    print('\n──────── a bad connection: slow, and every third request is lost ────────')
    poor = Person(B, **phone).sign_in('mercy@test.ke')
    random.seed(4)
    lost = []

    def flaky(r):
        if random.random() < 0.33:
            lost.append(r.request.url)
            return r.abort('connectionfailed')
        time.sleep(0.25)
        r.continue_()

    poor.c.route('**/*', flaky)
    got = 0
    for path in ('/', '/bills', '/usage', '/pay', '/my-home') * 2:
        for _ in range(6):
            try:
                poor.g.goto(APP + path, timeout=15000)
                break
            except Exception:
                pass
        got += poor.g.locator('h1').count() >= 1 and not BROKEN.search(poor.text())
    T(f'bad line: every page came in the end ({len(lost)} requests were lost)', got == 10, got)
    before = one('select count(*)::int from public.issues')
    for _ in range(8):
        try:
            poor.g.goto(APP + '/issues', timeout=15000)
            poor.g.wait_for_timeout(400)
            poor.press('Report something')
            poor.open.wait_for(timeout=3000)
            break
        except Exception:
            pass
    poor.fill(poor.open, body='The gate light is out', kind='power')
    for _ in range(10):
        if poor.open.count() == 0:
            break
        poor.press('Send', _in=poor.open)
        poor.g.wait_for_timeout(1500)
    T('bad line: one report, not several', one('select count(*)::int from public.issues') == before + 1, one('select count(*)::int from public.issues') - before)

    print('\n──────── somebody who tries to break it ────────')
    costs = one('select count(*)::int from public.costs')
    peter.go('/costs/new').fill(amount='777', kind='repair', note='Pressed five times')
    peter.g.evaluate("for (let i = 0; i < 5; i++) [...document.querySelectorAll('main .btn')].find(b => b.innerText.trim() == 'Save cost').click()")
    peter.say('It counts in your reports now')
    peter.g.wait_for_timeout(800)
    T('five quick presses save once', one('select count(*)::int from public.costs') == costs + 1, one('select count(*)::int from public.costs') - costs)
    for odd in ('-500', '0', 'abc', '99999999999999', '1e9', '   '):
        peter.go('/costs/new').fill(amount=odd, kind='repair', note='x')
        peter.g.evaluate("document.querySelectorAll('form').forEach(f => (f.noValidate = true))")
        peter.press('Save cost')
        shown = peter.g.input_value('[name=amount]') if peter.g.locator('[name=amount]').count() else '500'
        until(lambda: peter.g.locator('.form .bad').count() == 1 or 'Saved' in peter.text())
        said = peter.g.locator('.form .bad').first.inner_text() if peter.g.locator('.form .bad').count() else 'Saved'
        T(f'an amount of "{odd}": the field shows "{shown}", the answer is "{said}"', one("select count(*)::int from public.costs where amount <= 0 or amount > 1e8") == 0 and (said != 'Saved' or float(shown.replace(',', '')) == one('select amount::float from public.costs order by created_at desc limit 1')), said)
    name = 'Ünïcödé 🏠 O\'Brien <script>alert(1)</script> ' + 'x' * 30
    peter.go(f'/home/{home}').sheet('Edit', 'Save', name=name)
    for path in ('/', '/properties', f'/home/{home}', '/reports?r=roll'):
        peter.go(path).fits('a strange name ' + path)
    T('a strange name is only a name', peter.g.evaluate('window.hacked') is None and one("select count(*)::int from public.tenancies where name like '%script%'") == 1)
    for odd in ('/home/1', '/home/00000000-0000-0000-0000-000000000000', '/bills/x', '/properties/%27', '/reports?r=zzz&from=abcd&to=9999-99', '/usage?k=gas', '/p/nothing', '/properties?f=%00', '/readings?m=2020-13'):
        r = peter.g.goto(APP + odd)
        T(f'a wrong address is no crash: {odd}', r.status < 500 and not BROKEN.search(peter.text()), (r.status, peter.text()[:120]))
    two = peter.c.new_page()
    two.goto(APP + '/settings')
    peter.go('/')
    two.locator('main').get_by_text('Sign out').last.click()
    two.wait_for_url(lambda u: 'sign-in' in u or 'welcome' in u)
    peter.g.locator('nav a[href="/reports"]').first.click()
    T('signed out in one tab, the other one asks to sign in', at_door(peter), peter.g.url)
    peter.g.go_back()
    peter.g.wait_for_timeout(500)
    peter.g.reload()
    T('going back shows nothing', 'Jacaranda' not in peter.text(), peter.text()[:200])
    for who, x in (('the caretaker', joseph), ('a tenant', mercy)):
        x.go('/settings').g.locator('main').get_by_text('Sign out').last.click()
        T(f'{who} signs out', at_door(x), x.g.url)
    print(f'\n{len(done)} buttons and links pressed')
finish()
