import { anyone, arrived, me, todo } from '@/lib/session';
import { Dock } from '@/ui/dock';

export default async function App({ children }: { children: React.ReactNode }) {
  const p = await anyone();
  let tabs;
  if (p.home)
    tabs = [
      { href: '/', name: 'Home', icon: 'home' },
      { href: '/bills', name: 'Bills', icon: 'file' },
      { href: '/pay', name: 'Pay', icon: 'money' },
      { href: '/issues', name: 'Repairs', icon: 'warn' },
      { href: '/my-home', name: 'My home', icon: 'key' },
    ];
  else {
    const m = await me(),
      t = await todo(),
      money = (await arrived()).length,
      open = t.issues.filter((i) => i.state !== 'done').length;
    tabs = m.runs
      ? [
          { href: '/', name: 'Home', icon: 'home' },
          { href: '/properties', name: 'Properties', icon: 'build' },
          { href: '/add', name: 'Add', icon: 'plus' },
          { href: '/reports', name: 'Reports', icon: 'chart' },
          { href: '/todo', name: 'To do', icon: 'inbox', badge: money + t.proofs.length + t.moves.length + open },
        ]
      : [
          { href: '/', name: 'Today', icon: 'home' },
          { href: '/properties', name: 'Homes', icon: 'build' },
          { href: '/readings', name: 'Read', icon: 'camera' },
          { href: '/issues', name: 'Repairs', icon: 'warn', badge: open },
          { href: '/settings', name: 'Settings', icon: 'sliders' },
        ];
  }
  return (
    <>
      <Dock tabs={tabs} name={p.team?.name ?? p.home!.name} bills={p.home ? '/bills' : '/reports'} />
      <main className="app">{children}</main>
    </>
  );
}
