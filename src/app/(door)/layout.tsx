import Link from '@/ui/link';
import { Legal } from '@/ui/legal';
import { Logo } from '@/ui/logo';

const floor = (name: string) => (
  <div className={'floor ' + name}>
    {[0, 1, 2, 3, 4].map((i) => (
      <span className="u w1 paid" key={i}>
        <i className={'bay c' + i} />
      </span>
    ))}
  </div>
);
/** The pages before someone is in: the sky, and a house where everybody has paid */
export default function Door({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth">
      <div className="air" />
      <section>
        <Link href="/welcome" className="home-l" aria-label="Dirisha, first page">
          <Logo />
        </Link>
        {children}
        <Legal />
      </section>
      <div className="stand" aria-hidden="true">
        <i className="tank" />
        {floor('par')}
        {floor('top')}
        {floor('midf')}
        {floor('gf')}
      </div>
    </main>
  );
}
