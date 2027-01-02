"""What the browser tests share: counting, the test database, the mailbox, and people who use the app."""
import json, os, re, sys, time, urllib.request
from contextlib import contextmanager
from playwright.sync_api import sync_playwright

APP, STACK, POST = 'http://localhost:3100', 'http://localhost:3099', 'http://localhost:4464'
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
SHOTS = os.environ.get('SHOTS')
NOW = time.gmtime(time.time() + 3 * 3600)  # Nairobi
DAY, MONTH = time.strftime('%Y-%m-%d', NOW), time.strftime('%Y-%m', NOW)
PHOTO = {'name': 'photo.webp', 'mimeType': 'image/webp', 'buffer': open('public/img/win-lit.webp', 'rb').read()}
PDF = {'name': 'Tenancy agreement.pdf', 'mimeType': 'application/pdf', 'buffer': b'%PDF-1.4\n%%EOF\n'}

passed, failed = 0, []


def T(name, right, seen=''):
    global passed
    if right:
        passed += 1
    else:
        failed.append(name)
        print('FAIL', name, '|', str(seen)[:400])


def finish():
    print(passed, 'passed', len(failed), 'failed')
    sys.exit(1 if failed else 0)


def call(url, body=None):
    return urllib.request.urlopen(urllib.request.Request(url, body.encode() if body is not None else None)).read()


def sql(q):
    return json.loads(call(STACK + '/test/sql', q))


def do(q):
    call(STACK + '/test/do', q)


def one(q):
    rows = sql(q)
    return next(iter(rows[0].values())) if rows else None


def mails(to=None):
    return [m for m in json.loads(call(POST + '/')) if not to or m['to'] == [to]]


def pushed():
    return json.loads(call(POST + '/pushed'))


def until(f, seconds=8):
    end = time.time() + seconds
    while time.time() < end:
        if f():
            return True
        time.sleep(0.08)
    return False


# Anything that sticks out on the side, or a control too small for a thumb
OUT = """() => {
  const W = document.documentElement.clientWidth, o = [];
  if (document.documentElement.scrollWidth > W) o.push('page ' + document.documentElement.scrollWidth);
  for (const e of document.querySelectorAll('h1,h2,h3,p,a,button,input,select,strong,small,b,td')) {
    if (!e.offsetWidth || e.closest('.scroll,.hide,.shot-btn,.chips,.fac,.reel,.sc,.shots,svg') || getComputedStyle(e).position === 'absolute') continue;
    const r = e.getBoundingClientRect();
    if (r.right > W + 1 || r.left < -1) o.push(e.tagName + ' ' + (e.textContent || e.name).slice(0, 40));
  }
  return o.slice(0, 5);
}"""


# a button whose words are cut off, and a box that has the colour of what it lies on
BAD = '''() => {
  const shown = (e) => e.checkVisibility({ opacityProperty: true }) && e.getBoundingClientRect().width > 1, bg = (e) => getComputedStyle(e).backgroundColor, out = [];
  for (const b of document.querySelectorAll('.btn')) {
    if (!shown(b)) continue;
    const q = b.getBoundingClientRect();
    for (const s of b.querySelectorAll(':scope > span, :scope > svg')) {
      const r = s.getBoundingClientRect();
      if (r.left < q.left + 2 || r.right > q.right - 2) { out.push('cut: ' + b.innerText.trim().slice(0, 40)); break; }
    }
    if (b.scrollWidth > b.clientWidth + 1) out.push('cut: ' + b.innerText.trim().slice(0, 40));
  }
  for (const e of document.querySelectorAll('.fld :is(input, select, textarea)')) {
    if (!shown(e)) continue;
    let p = e.parentElement;
    while (p && /rgba\\(0, 0, 0, 0\\)|transparent/.test(bg(p)) && p.tagName !== 'BODY') p = p.parentElement;
    if (p && bg(p) === bg(e) && getComputedStyle(e).borderTopWidth === '0px') out.push('unseen: ' + (e.name || e.id));
  }
  return out.slice(0, 5);
}'''


class Person:
    """Somebody with their own browser."""

    errors, all = [], []

    def __init__(self, browser, w=390, h=844, **k):
        self.c = browser.new_context(viewport=dict(width=w, height=h), accept_downloads=True, **k)
        self.g = self.c.new_page()
        Person.all.append(self)
        self.g.on('pageerror', lambda e: Person.errors.append(f'{self.g.url} {e}'))
        self.g.on('console', self._said)

    def _said(self, m):
        if m.type == 'error' and 'Failed to load resource' not in m.text and 'ERR_INTERNET' not in m.text:
            Person.errors.append(f'{self.g.url} {m.text}')

    def go(self, path):
        self.g.goto(APP + path if path.startswith('/') else path)
        return self

    def text(self):
        return self.g.locator('body').inner_text()

    def say(self, words, seconds=8):
        """Waits until the words are on the screen"""
        self.g.get_by_text(words, exact=False).locator('visible=true').first.wait_for(timeout=seconds * 1000)

    def fill(self, _in=None, **k):
        for name, v in k.items():
            self.put(name, v, _in)
        return self

    def put(self, name, v, _in=None):
        e = (_in or self.g).locator(f'[name="{name}"]')
        if isinstance(v, bool):
            e.set_checked(v)
        elif isinstance(v, dict):
            e.set_input_files(v)
        elif e.evaluate('e => e.tagName') == 'SELECT':
            e.select_option(v)
        else:
            e.fill(v)

    def press(self, name, exact=True, _in=None):
        (_in or self.g).get_by_role('button', name=name, exact=exact).locator('visible=true').first.click()
        return self

    @property
    def open(self):
        return self.g.locator('dialog[open]')

    def sheet(self, button, press=None, /, stays=False, **fields):
        """Opens a sheet, fills it in, presses its button, and waits until it closes"""
        self.press(button, _in=self.g.locator('main'))
        self.open.wait_for()
        self.fill(self.open, **fields)
        if press:
            self.press(press, _in=self.open)
            if not stays:
                self.open.wait_for(state='detached', timeout=10000)

    def sign_in(self, who, password='jacaranda-2028'):
        self.go('/sign-in').fill(email=who, password=password).press('Sign in')
        self.g.wait_for_url(lambda u: '/sign-in' not in u)
        return self

    def sign_up(self, who, password='jacaranda-2028'):
        self.go('/sign-up?email=' + who).fill(password=password, agree=True).press('Create account')
        self.say('Check your email')
        link = re.search(r'http://localhost:3100/confirm\S+', mails(who)[-1]['text'])[0]
        self.go(link).press('Open Dirisha')
        self.g.wait_for_url(lambda u: '/confirm' not in u)
        return self

    def fits(self, name):
        seen = self.g.evaluate(OUT)
        T('fits: ' + name, not seen, seen)
        bad = self.g.evaluate(BAD)
        T('reads: ' + name, not bad, bad)

    def shot(self, name):
        if SHOTS:
            self.g.screenshot(path=f'{SHOTS}/{name}.png')

    def get(self, path, **k):
        return self.g.request.get(APP + path, **k)


@contextmanager
def app():
    """A Chrome to test with. When a test stops halfway, it says what everybody had on the screen"""
    with sync_playwright() as p:
        B = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        try:
            yield B
        except Exception:
            for who in Person.all[-8:]:
                if not who.g.is_closed():
                    print('LAST', who.g.url, '|', who.text()[-500:].replace('\n', ' / '))
            raise
        B.close()

