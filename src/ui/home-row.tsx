import { monthName, num } from '@/lib/format';
import { SIZE, type HomeNow } from '@/lib/types';
import { Row } from './kit';
import { Plate, Tag } from './plate';
/** One home in a list: its plate, who lives there, what is open */
export const homeRow = (h: HomeNow, money: boolean, where?: string) => (
  <Row
    key={h.id}
    href={`/home/${h.id}`}
    plate={<Plate label={h.label} size={h.size} state={h.state} />}
    title={h.tenant ?? 'Empty'}
    sub={
      where ??
      (h.moving
        ? 'Moving out'
        : h.since
          ? `Since ${monthName(h.since.slice(0, 7))}`
          : money && h.rent != null
            ? `Rent ${num(h.rent)}`
            : SIZE[h.size])
    }
    end={
      money && h.owed && h.owed > 0 ? (
        <>
          {num(h.owed)}
          <br />
          <Tag state={h.state} />
        </>
      ) : (
        <Tag state={h.state} />
      )
    }
  />
);
