import Link from '@/ui/link';
import { greet } from '@/lib/greet';
import { anyone } from '@/lib/session';
import { Icon } from './icon';
import { Who } from './who';
/** The top of every page: on a phone who you are, then where you are and the way back */
export async function Bar({
  title,
  sub,
  back,
  who,
  children,
}: {
  title: string;
  sub?: React.ReactNode;
  back?: string;
  /** What the line under the greeting says, when this page knows better */
  who?: string;
  children?: React.ReactNode;
}) {
  const p = await anyone(),
    hi = p.team ? await greet() : null;
  return (
    <>
      {hi ? <Who name={p.team!.name} hi={hi.hi} sub={who ?? hi.sub} to="/settings" /> : null}
      <div className={'bar' + (back ? ' deep' : '')}>
        {back ? (
          <Link className="rb noprint" href={back} aria-label="Back">
            <Icon name="left" />
          </Link>
        ) : null}
        <div>
          <h1>{title}</h1>
          {sub ? <p>{sub}</p> : null}
        </div>
        {children}
      </div>
    </>
  );
}
