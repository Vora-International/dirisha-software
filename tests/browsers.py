"""The same app in Firefox and in WebKit, the engine of Safari. First: bash tests/up.sh, then load tests/seed.sql.
Where the browsers are: FIREFOX, GECKODRIVER, WEBKIT"""
from selenium import webdriver
from kit import *

env = os.environ.get


def firefox():
    from selenium.webdriver.firefox.options import Options
    from selenium.webdriver.firefox.service import Service

    o = Options()
    o.binary_location = env('FIREFOX', '/usr/bin/firefox')
    o.add_argument('-headless')
    return webdriver.Firefox(options=o, service=Service(env('GECKODRIVER', '/usr/bin/geckodriver')))


def webkit():
    from selenium.webdriver.webkitgtk.options import Options
    from selenium.webdriver.webkitgtk.service import Service

    o = Options()
    o.binary_location = env('WEBKIT', '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser')
    o.add_argument('--automation')
    return webdriver.WebKitGTK(options=o, service=Service('/usr/bin/WebKitWebDriver'))


home = one("select u.id from public.units u join public.tenancies t on t.unit_id = u.id where t.name = 'Mercy Achieng'")
yard = one("select id from public.buildings where name = 'Jacaranda Court'")
bill, pay = one('select id from public.bills limit 1'), one('select id from public.payments limit 1')
OUT_NOW = f'return ({OUT})()'
PAGES = {
    'peter': ['/', '/properties', f'/properties/{yard}', f'/properties/{yard}/edit', '/properties/new', f'/home/{home}', '/readings', '/reports', '/reports?r=owe', '/reports?r=make', '/todo', '/settings', '/payments/new', f'/bills/{bill}', f'/receipts/{pay}'],
    'joseph': ['/', '/readings', '/issues'],
    'mercy': ['/', '/bills', '/pay', '/issues', '/my-home', '/settings'],
}
for n, (name, start) in enumerate(dict(firefox=firefox, webkit=webkit).items()):
    for who, pages in PAGES.items():
        d = start()
        J, css = d.execute_script, lambda s: d.find_element('css selector', s)

        def soon(f, seconds=10):
            def quiet():
                try:
                    return f()
                except Exception:
                    return False

            return until(quiet, seconds)

        d.set_window_size(500, 860)
        d.get(APP + '/sign-in')
        time.sleep(0.6)
        css('[name=email]').send_keys(who + '@test.ke')
        css('[name=password]').send_keys('jacaranda-2028')
        css('.form .btn').click()
        T(f'{name}: {who} signs in', soon(lambda: css('.dock')), d.current_url)
        for w, h in ((500, 860), (1440, 900)):
            d.set_window_size(w, h)
            for path in pages:
                d.get(APP + path)
                soon(lambda: css('.dock'))
                time.sleep(0.25)
                T(f'{name} {who} {path[:30]} {w}', d.current_url.startswith(APP + path) and not J(OUT_NOW), J(OUT_NOW))
                if SHOTS and path == '/':
                    d.save_screenshot(f'{SHOTS}/{name}-{who}-{w}.png')
        press = lambda words: J("[...document.querySelectorAll('button')].find(b => b.offsetWidth && b.innerText.trim() == arguments[0]).click()", words)
        if who == 'peter':
            d.get(APP + f'/properties/{yard}')
            soon(lambda: css('.fac button.u'))
            time.sleep(0.5)
            J("document.querySelector('.fac button.u').click()")
            T(f'{name}: the window opens', soon(lambda: css('.near .pane')))
            d.get(APP + f'/home/{home}')
            time.sleep(0.8)
            press('Edit home')
            soon(lambda: css('dialog[open] [name=rent]').is_displayed())
            rent = str(19000 + n * 500)
            css('dialog[open] [name=rent]').clear()
            css('dialog[open] [name=rent]').send_keys(rent)
            J("[...document.querySelectorAll('dialog[open] .btn')].at(-1).click()")
            T(f'{name}: a sheet saves and closes', soon(lambda: str(one(f"select rent::int from public.units where id = '{home}'")) == rent) and soon(lambda: not d.find_elements('css selector', 'dialog[open]')))
            d.get(APP + '/payments/new')
            soon(lambda: css('textarea'))
            time.sleep(0.6)
            css('textarea').send_keys('TLK4H7X2QZ Confirmed. You have received Ksh500.00 from MERCY ACHIENG 0712000017 on 5/12/26 at 8:24 AM.')
            T(f'{name}: reads the M-Pesa message', soon(lambda: css('[name=amount]').get_attribute('value') == '500'))
            d.get(APP + '/reports')
            time.sleep(1)
            press('Rent roll')
            T(f'{name}: reports change at once', soon(lambda: 'Every home' in css('main').text))
        d.quit()
finish()
