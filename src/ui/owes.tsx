import Link from '@/ui/link';
import { num } from '@/lib/format';
import type { HomeNow } from '@/lib/types';
/** What a home still owes, in the words a landlord uses */
export function said(h: HomeNow) {
  const owed = h.owed ?? 0;
  if (!h.tenant) return { text: 'To let', tone: '' };
  if (owed <= 0) return h.state === 'new' ? { text: 'No bill yet', tone: '' } : { text: 'Paid', tone: 'good' };
  const came = Math.max(0, (h.total ?? 0) - owed);
  if (h.state === 'part' && came) return { text: `left, ${num(came)} paid`, tone: 'half' };
  return h.state === 'late' ? { text: 'late', tone: 'bad' } : { text: 'not paid', tone: 'bad' };
}
/** One person in a list: who, where, how much */
export const owes = (h: HomeNow, where: string, face?: string) => {
  const s = said(h);
  return (
    <Link className="or" key={h.id} href={`/home/${h.id}`}>
      {face === undefined ? null : <i className={'face ' + h.state}>{face || <span />}</i>}
      <span>
        <strong>{h.tenant ?? 'Empty'}</strong>
        <small>{where}</small>
      </span>
      <span>
        <b className="num">
          {h.owed && h.owed > 0 ? num(h.owed) : h.tenant ? num(h.total ?? h.rent ?? 0) : num(h.rent ?? 0)}
        </b>
        <small className={s.tone}>{s.text}</small>
      </span>
    </Link>
  );
};
