import Link from '@/ui/link';
import { Logo } from '@/ui/logo';
export default function NotFound() {
  return (
    <main className="narrow on-bg">
      <Logo />
      <h1>This page is not here</h1>
      <p className="soft">Error 404. The link may be old or not complete.</p>
      <div className="btns">
        <Link className="btn" href="/">
          Go to my homes
        </Link>
      </div>
    </main>
  );
}
