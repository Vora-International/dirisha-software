import { anyone, arrived, me, todo } from '@/lib/session';
import { Dock } from '@/ui/dock';

export default async function App({ children }: { children: React.ReactNode }) {
  const p = await anyone();
  let tabs, under: Record<string, string>;
  if (p.home) {
    tabs = [
      { href: '/', name: 'Home', icon: 'home' },
      { href: '/bills', name: 'Bills', icon: 'file' },
      { href: '/usage', name: 'Usage', icon: 'trend' },
      { href: '/notices', name: 'Alerts', icon: 'bell', badge: p.unseen },
      { href: '/my-home', name: 'Profile', icon: 'person' },
    ];
    under = { pay: '/', issues: '/', settings: '/my-home' };
  } else {
    const m = await me();
    if (m.runs) {
      const t = await todo(),
        n =
          (await arrived()).length +
          t.proofs.length +
          t.moves.length +
          t.issues.filter((i) => i.state !== 'done').length;
      tabs = [
        { href: '/', name: 'Home', icon: 'home' },
        { href: '/reports', name: 'Reports', icon: 'trend' },
        { href: '/add', name: 'Add', icon: 'plus' },
        { href: '/todo', name: 'Alerts', icon: 'bell', badge: n },
        { href: '/settings', name: 'Settings', icon: 'sliders' },
      ];
      under = {
        properties: '/',
        home: '/',
        tenants: '/',
        bills: '/',
        readings: '/',
        issues: '/todo',
        notices: '/todo',
        receipts: '/reports',
        payments: '/reports',
        costs: '/reports',
        history: '/settings',
        early: '/settings',
      };
    } else {
      tabs = [
        { href: '/', name: 'Today', icon: 'home' },
        { href: '/readings', name: 'Meters', icon: 'gauge' },
        { href: '/issues', name: 'Repairs', icon: 'tool' },
        { href: '/notices', name: 'Alerts', icon: 'bell', badge: p.unseen },
        { href: '/settings', name: 'Settings', icon: 'sliders' },
      ];
      under = { properties: '/', home: '/' };
    }
  }
  return (
    <>
      <Dock tabs={tabs} under={under} name={p.team?.name ?? p.home!.name} me={p.home ? '/my-home' : '/settings'} />
      <main className="app">{children}</main>
    </>
  );
}
