import Link from '@/ui/link';
import { initials } from '@/lib/format';
/** The top of a page on a phone: who you are and what is left to do today */
export const Who = ({
  name,
  hi,
  sub,
  to,
  first,
}: {
  name: string;
  hi: string;
  sub?: React.ReactNode;
  to: string;
  first?: boolean;
}) => (
  <div className="who noprint">
    <Link className="rb face" href={to} aria-label={`${initials(name)}, settings`}>
      {initials(name)}
    </Link>
    <div>
      {first ? <h1>{hi}</h1> : <strong>{hi}</strong>}
      {sub ? <span>{sub}</span> : null}
    </div>
  </div>
);
