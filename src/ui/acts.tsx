import Link from '@/ui/link';
import { Icon } from './icon';

type Act = { name: string; icon: string; href: string; first?: boolean };
/** Up to five round buttons in one line, for what people do most on this page */
export const Acts = ({ list }: { list: (Act | null | false | undefined)[] }) => (
  <nav className="acts noprint" aria-label="Quick actions">
    {list
      .filter((x): x is Act => !!x)
      .map((x) => {
        const inside = (
          <>
            <i className={x.first ? 'y' : ''}>
              <Icon name={x.icon} />
            </i>
            {x.name}
          </>
        );
        return /^(tel:|https?:)/.test(x.href) ? (
          <a
            key={x.name}
            href={x.href}
            {...(x.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          >
            {inside}
          </a>
        ) : (
          <Link key={x.name} href={x.href}>
            {inside}
          </Link>
        );
      })}
  </nav>
);
