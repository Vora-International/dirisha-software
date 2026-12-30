import { PLATE, STATE, type Size, type State } from '@/lib/types';
/** The plate of a home: its name, what kind of home it is, and in its edge whether the rent is in */
export const Plate = ({ label, size, state }: { label: string; size: Size; state?: State }) => (
  <span className={'plate ' + (state ?? '')}>
    {label}
    <small>{PLATE[size]}</small>
  </span>
);
export const Tag = ({ state }: { state: State }) => <span className={'tag ' + state}>{STATE[state]}</span>;
/** Collected, not yet and late as one bar. Drawn, because the security policy allows no inline styles */
export function Split({ got, not, late }: { got: number; not: number; late: number }) {
  const all = got + not + late || 1,
    parts = [
      ['f-grn', got],
      ['f-ny', not],
      ['f-red', late],
    ] as const;
  let x = 0;
  return (
    <svg className="split" viewBox="0 0 300 12" preserveAspectRatio="none" aria-hidden="true">
      {parts.map(([c, n]) => {
        const w = (n / all) * 300,
          at = x;
        x += w;
        return w ? (
          <rect key={c} className={c} x={at} y="0" width={Math.max(1, w - (x < 299 ? 2 : 0))} height="12" />
        ) : null;
      })}
      {got + not + late ? null : <rect className="f-mut" x="0" y="0" width="300" height="12" opacity=".4" />}
    </svg>
  );
}
