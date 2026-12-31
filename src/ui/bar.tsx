import { initials } from '@/lib/format';
import Link from '@/ui/link';
import { anyone } from '@/lib/session';
import { Icon } from './icon';
/** The top of every page: where you are, the way back, notices and settings */
export async function Bar({ title, sub, back }: { title: string; sub?: React.ReactNode; back?: string }) {
  const p = await anyone(),
    name = p.team?.name ?? p.home!.name;
  return (
    <div className="bar">
      {back ? (
        <Link className="rb noprint" href={back} aria-label="Back">
          <Icon name="left" />
        </Link>
      ) : null}
      <div>
        <h1>{title}</h1>
        {sub ? <p>{sub}</p> : null}
      </div>
      {back ? null : (
        <>
          <Link
            className="rb noprint"
            href="/notices"
            aria-label={p.unseen ? `Notices, ${p.unseen > 9 ? '9+' : p.unseen} new` : 'Notices'}
          >
            <Icon name="bell" />
            {p.unseen ? <em>{p.unseen > 9 ? '9+' : p.unseen}</em> : null}
          </Link>
          <Link className="rb face noprint" href="/settings" aria-label={`${initials(name)}, settings`}>
            {initials(name)}
          </Link>
        </>
      )}
    </div>
  );
}
