import Link from '@/ui/link';
import { Scene } from '@/ui/door';
import { Icon } from '@/ui/icon';
import { Logo } from '@/ui/logo';
/** The door of the app. Its handle moves while the password is checked, and it opens when it is right */
export default function Door({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth">
      <div className="pic">
        <Scene />
        <Link className="rb" href="/welcome" aria-label="Back to the first page">
          <Icon name="left" />
        </Link>
      </div>
      <section>
        <div className="logo-l">
          <Logo />
        </div>
        {children}
      </section>
    </main>
  );
}
