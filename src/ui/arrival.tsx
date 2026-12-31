import { otherArrival, placeArrival } from '@/actions/launch';
import { num, shortDay } from '@/lib/format';
import { findTenant } from '@/lib/mpesa';
import type { HomeNow } from '@/lib/types';
import { Choice, Form, Sheet } from './kit';

export type Arrived = {
  id: string;
  code: string;
  amount: number;
  paid_on: string;
  ref: string;
  name: string;
  phone: string;
};
/** M-Pesa says that money is there, but not whose it is. The likely home is chosen already */
export function Arrival({ a, homes, places }: { a: Arrived; homes: HomeNow[]; places: Record<string, string> }) {
  const lived = homes.filter((h) => h.tenancy),
    named = findTenant(
      lived.map((h) => ({ ...h, tenant: h.tenant ?? '', phone: h.phone ?? '' })),
      { name: a.name || null, phone: a.phone || null },
    ),
    same = lived.filter((h) => Number(h.owed) === Number(a.amount)),
    guess = named?.tenancy ?? (same.length === 1 ? same[0].tenancy : null) ?? '';
  return (
    <article className="card">
      <small>M-Pesa, whose is it?</small>
      <p className="big num gap">
        <sup>KSh</sup>
        {num(a.amount)}
      </p>
      <p>
        {[a.name && `From ${a.name}`, a.ref && `wrote “${a.ref}”`, shortDay(a.paid_on), a.code]
          .filter(Boolean)
          .join(', ')}
      </p>
      <Form action={placeArrival} label="Put it there" kind="y" className="gap">
        <input type="hidden" name="id" value={a.id} />
        <Choice label="Home" name="tenancy" defaultValue={guess} required>
          <option value="" disabled>
            Choose a home
          </option>
          {lived.map((h) => (
            <option key={h.id} value={h.tenancy!}>
              {h.label}, {h.tenant}
              {Object.keys(places).length > 1 ? `, ${places[h.building]}` : ''}
              {Number(h.owed) > 0 ? ` (owes ${num(Number(h.owed))})` : ''}
            </option>
          ))}
        </Choice>
      </Form>
      <Sheet label="This is not rent" title="Not rent?" kind="linkbtn">
        <Form action={otherArrival} label="It is not rent">
          <p>It leaves this list and does not count for any home.</p>
          <input type="hidden" name="id" value={a.id} />
        </Form>
      </Sheet>
    </article>
  );
}
