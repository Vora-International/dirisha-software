import Link from '@/ui/link';
import { monthName, step } from '@/lib/format';
import { Icon } from './icon';
import { Jump } from './kit';
/** Which building and which month. Months are plain links, so they work without scripts */
export function Picker({
  all,
  building,
  month,
  path,
}: {
  all: { id: string; name: string }[];
  building: string;
  month: string;
  path: string;
}) {
  const to = (b: string, m: string) => `${path}?b=${b}&m=${m}`;
  return (
    <div className="picker noprint">
      {all.length > 1 ? (
        <Jump
          label="Building"
          value={to(building, month)}
          options={all.map((b) => ({ value: to(b.id, month), label: b.name }))}
        />
      ) : (
        <strong>{all[0].name}</strong>
      )}
      <nav aria-label="Month">
        <Link href={to(building, step(month, -1))} aria-label={monthName(step(month, -1))}>
          <Icon name="left" />
        </Link>
        <span>
          {monthName(month).slice(0, 3)}
          <i>{monthName(month).slice(3, -5)}</i> {month.slice(0, 4)}
        </span>
        <Link href={to(building, step(month, 1))} aria-label={monthName(step(month, 1))}>
          <Icon name="right" />
        </Link>
      </nav>
    </div>
  );
}
