import { PLATE, STATE, type Size, type State } from '@/lib/types';
/** The plate of a home: its name and what kind of home it is */
export const Plate = ({ label, size, state }: { label: string; size: Size; state?: State }) => (
  <span className={'plate ' + (state ?? '')}>
    {label}
    <small>{PLATE[size]}</small>
  </span>
);
export const Tag = ({ state }: { state: State }) => <span className={'tag ' + state}>{STATE[state]}</span>;
