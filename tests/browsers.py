# The same app in Firefox and in WebKit, the engine of Safari. Run after tests/app_test.py. Paths of the browsers: FIREFOX, GECKODRIVER, WEBKIT
import json, os, sys, time, urllib.request
from selenium import webdriver
U = 'http://localhost:3100'; ok = bad = 0; SHOT = os.environ.get('SHOTS')
sql = lambda q: json.loads(urllib.request.urlopen(urllib.request.Request('http://localhost:3099/test/sql', q.encode())).read())
def ff():
    from selenium.webdriver.firefox.options import Options
    from selenium.webdriver.firefox.service import Service
    o = Options(); o.binary_location = os.environ.get('FIREFOX', '/tmp/ff/firefox/bin/FirefoxApp/firefox'); o.add_argument('-headless'); return webdriver.Firefox(options=o, service=Service(os.environ.get('GECKODRIVER', '/tmp/ff/geckodriver/bin/geckodriver')))
def wk():
    from selenium.webdriver.webkitgtk.options import Options
    from selenium.webdriver.webkitgtk.service import Service
    o = Options(); o.binary_location = os.environ.get('WEBKIT', '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser'); o.add_argument('--automation'); return webdriver.WebKitGTK(options=o, service=Service('/usr/bin/WebKitWebDriver'))
bill = sql("select id from public.bills where void_at is null limit 1")[0]['id']; pay = sql("select id from public.payments limit 1")[0]['id']; home = sql("select id from public.units where label='C5'")[0]['id']
OVER = """const W=document.documentElement.clientWidth,o=[];if(document.documentElement.scrollWidth>W)o.push('wide');for(const e of document.querySelectorAll('h1,h2,p,a,button,input,select,strong,small,td')){if(e.closest('.scroll,.hide,.shot-btn')||!e.offsetWidth)continue;const r=e.getBoundingClientRect();if(r.right>W+1||r.left<-1)o.push(e.tagName+(e.textContent||e.name).slice(0,20))}return o.slice(0,4)"""
for n, mk in (('firefox', ff), ('webkit', wk)):
    d = mk(); J = d.execute_script; css = lambda s: d.find_element('css selector', s)
    def T(a, c, x=''):
        global ok, bad
        if c: ok += 1
        else: bad += 1; print('FAIL', n, a, str(x)[:300])
    def until(f, s=9):
        t = time.time()
        while time.time() - t < s:
            try:
                if f(): return True
            except Exception: pass
            time.sleep(.1)
        return False
    d.set_window_size(500, 860); d.get(U + '/sign-in'); time.sleep(.6); css('[name=email]').send_keys('peter@test.ke'); css('[name=password]').send_keys('jacaranda-2028'); css('.btn').click(); T('signs in', until(lambda: css('.tabs')), d.current_url)
    for w, h in ((500, 860), (1440, 900)):
        d.set_window_size(w, h)
        for u in ('/', '/readings', '/payments', '/reports', '/settings', '/history', f'/home/{home}', f'/bills/{bill}', f'/receipts/{pay}', '/buildings/new'):
            d.get(U + u); until(lambda: css('.tabs')); time.sleep(.25); T(f'{w} {u[:12]}', d.current_url.startswith(U + u) and not J(OVER), J(OVER))
            if u == '/': T(f'{w} tabs in place', (J("return document.querySelector('.tabs').getBoundingClientRect().top/innerHeight") > .8) == (w == 500)); T(f'{w} windows have their pictures', J("return getComputedStyle(document.querySelector('.glass')).backgroundImage").count('webp') == 1)
            if SHOT and u in ('/', f'/receipts/{pay}'): d.save_screenshot(f"{SHOT}/{n}-{w}{u.split('/')[1]}.png")
    d.set_window_size(500, 860); d.get(U + f'/home/{home}'); until(lambda: css('.tabs')); time.sleep(.5); J("[...document.querySelectorAll('button')].find(b=>b.innerText.trim()=='Edit home').click()"); T('sheet opens', until(lambda: css('dialog[open] [name=rent]').is_displayed())); r = css('dialog[open] [name=rent]'); r.clear(); v = '19000' if n == 'firefox' else '19500'; r.send_keys(v); J("[...document.querySelectorAll('dialog[open] .btn')].at(-1).click()"); T('saves and closes', until(lambda: str(sql(f"select rent::int r from public.units where id='{home}'")[0]['r']) == v) and until(lambda: not d.find_elements('css selector', 'dialog[open]')))
    d.get(U + '/readings'); until(lambda: css('.dial')); time.sleep(.8); i = d.find_elements('css selector', '.dial > input:not(:disabled)')[0 if n == 'firefox' else 1]; i.clear(); i.send_keys('120'); J('document.activeElement.blur()'); T('a reading saves by itself', until(lambda: len(sql(f"select 1 from public.readings where unit_id='{home}'")) == (1 if n == 'firefox' else 2)))
    d.get(U + '/payments?add=1'); T('payment sheet', until(lambda: css('dialog[open] textarea').is_displayed())); css('dialog[open] textarea').send_keys('TLK4H7X2QZ Confirmed. You have received Ksh500.00 from JAMES KARIUKI 0712000003 on 5/12/26 at 8:24 AM.'); T('reads the message', until(lambda: css('dialog[open] [name=amount]').get_attribute('value') == '500')); d.quit()
print(ok, 'passed', bad, 'failed'); sys.exit(1 if bad else 0)
