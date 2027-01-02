"""Every page, for all three people, on ten screens, in light and in dark: nothing sticks out, nobody is locked out.
Accessibility is checked with axe-core: npm i --no-save axe-core. First: bash tests/up.sh, then load tests/seed.sql"""
from kit import *

SCREENS = [(320, 568), (360, 740), (390, 844), (430, 932), (768, 1024), (1024, 768), (1280, 720), (1440, 900), (1920, 1080), (844, 390)]
AXE = os.environ.get('AXE', 'node_modules/axe-core/axe.min.js')
axe = open(AXE).read() if os.path.exists(AXE) else print('axe-core is not there, accessibility is skipped')
RUN = """axe.run(document, { resultTypes: ['violations'] }).then(r => r.violations.map(v => [v.id, v.nodes.length, v.nodes[0].html.slice(0, 160), v.nodes[0].failureSummary.slice(0, 200)]))"""

home = one("select u.id from public.units u join public.tenancies t on t.unit_id = u.id where t.name = 'Mercy Achieng'")
empty = one('select u.id from public.units u where not exists (select 1 from public.tenancies t where t.unit_id = u.id and t.end_date is null) limit 1')
yards = [r['id'] for r in sql('select id from public.buildings order by created_at')]
bill, pay = one('select id from public.bills limit 1'), one('select id from public.payments limit 1')
token = one('select token from public.bills limit 1')
REPORTS = ('sum', 'roll', 'owe', 'homes', 'use', 'pay', 'cost', 'tenants', 'repairs', 'deposits', 'tax', 'make')
PAGES = {
    None: ['/welcome', '/sign-in', '/sign-up', '/forgot', '/offline', f'/p/{token}', '/confirm?t=x&k=signup', '/nothing-here'],
    'peter': ['/', '/properties', *[f'/properties/{y}' for y in yards], f'/properties/{yards[0]}/edit', '/properties/new', f'/home/{home}', f'/home/{home}/report', f'/home/{empty}', '/tenants/new', '/readings', '/payments/new', '/costs/new', '/properties?f=owe', '/add', '/todo', '/issues', '/notices', '/settings', '/history', f'/bills/{bill}', f'/receipts/{pay}', *[f'/reports?r={r}' for r in REPORTS]],
    'joseph': ['/', '/properties', f'/properties/{yards[0]}', f'/home/{home}', '/readings', '/issues', '/notices', '/settings'],
    'mercy': ['/', '/bills', '/bills?k=receipts', '/bills?k=reminders', '/pay', '/usage', '/issues', '/my-home', '/notices', '/settings'],
}
with app() as B:
    for who, pages in PAGES.items():
        x = Person(B)
        if who:
            x.sign_in(who + '@test.ke')
        for path in pages:
            x.go(path)
            # the colour of a state never changes the size of what carries it
            big = x.g.evaluate("[...document.querySelectorAll('.tag, .plate')].filter(e => e.offsetHeight > 70).length")
            T(f'labels keep their size: {who} {path[:40]}', big == 0, big)
            for w, h in SCREENS:
                x.g.set_viewport_size(dict(width=w, height=h))
                x.g.wait_for_timeout(60)
                x.fits(f'{who} {path[:40]} {w}')
            if axe:
                x.g.set_viewport_size(dict(width=390, height=844))
                for theme in ('light', 'dark'):
                    x.g.emulate_media(color_scheme=theme, reduced_motion='reduce')
                    x.g.wait_for_timeout(120)
                    x.g.evaluate(axe)
                    seen = x.g.evaluate(RUN)
                    T(f'accessible: {who} {path[:40]} {theme}', not seen, seen[:2])
                x.g.emulate_media(color_scheme='light')
    T('no script errors anywhere', not Person.errors, Person.errors[:5])
finish()
