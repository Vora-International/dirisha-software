import { me } from '@/lib/session';
import Link from '@/ui/link';
import { Logo } from '@/ui/logo';
import { Tabs } from '@/ui/tabs';
export default async function App({ children }: { children: React.ReactNode }) {
  const m = await me();
  return (
    <>
      <header className="top noprint">
        <Link href="/" aria-label="Dirisha, my homes">
          <Logo />
        </Link>
        <Tabs runs={m.runs} />
        <span className="who">{m.account.name}</span>
      </header>
      <main className="app">{children}</main>
    </>
  );
}
