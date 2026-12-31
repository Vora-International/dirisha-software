/** How a landlord numbers the units: by letter, by floor, or any way of their own */
export type Naming = 'letters' | 'numbers' | 'own';
const letter = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : 'A' + String.fromCharCode(65 + i - 26));
const next = (c: string, by: number) => {
  const n = c.charCodeAt(0) + by;
  return n <= (c < 'a' ? 90 : 122) ? String.fromCharCode(n) : null;
};
/** The unit that comes `i` doors after the first one: G1, G2. 1A, 1B. BLK A-01, BLK A-02 */
export function after(first: string, i: number): string {
  const n = /^(.*?)(\d+)$/.exec(first);
  if (n) return n[1] + String(Number(n[2]) + i).padStart(n[2].length, '0');
  const l = /^(.*?)([A-Za-z])$/.exec(first),
    c = l && l[1] && /[\d\s./-]$/.test(l[1]) ? next(l[2], i) : null;
  return c ? l![1] + c : i ? `${first} ${i + 1}` : first;
}
/** The first unit of a floor, worked out from the floors below that were typed */
export function firstOn(floor: number, typed: string[], each: number): string {
  if (typed[floor]?.trim()) return typed[floor].trim();
  if (floor <= 0) return 'G1';
  let k = floor - 1;
  while (k > 0 && !typed[k]?.trim()) k--;
  const from = typed[k]?.trim() || 'G1',
    up = floor - k;
  let m = /^(.*?)(\d+)([A-Za-z])$/.exec(from);
  if (m) return m[1] + (Number(m[2]) + up) + m[3];
  m = /^g[a-z. -]*0*(\d+)$/i.exec(from);
  if (m) return String(up * 100 + Number(m[1]));
  m = /^(.*?)(\d{3,})$/.exec(from);
  if (m) return m[1] + (Number(m[2]) + up * 100);
  m = /^(.*?)([A-Za-z])([ ./-]?\d+)$/.exec(from);
  if (m && !/[a-z]{2}$/i.test(m[1] + m[2])) {
    const c = next(m[2], up);
    if (c) return m[1] + c + m[3];
  }
  m = /^(.*?)(\d+)$/.exec(from);
  return m ? m[1] + (Number(m[2]) + up * each) : `${from} ${up + 1}`;
}
/** Every unit of a property, floor by floor from the ground */
export const labels = (how: Naming, floors: number, each: number, typed: string[] = []) =>
  Array.from({ length: floors * each }, (_, i) => {
    const f = Math.floor(i / each),
      n = i % each;
    return how === 'own'
      ? after(firstOn(f, typed, each), n)
      : how === 'numbers'
        ? String((f + 1) * 100 + n + 1)
        : floors === 1
          ? String(n + 1)
          : letter(f) + (n + 1);
  });
export const floorName = (f: number) =>
  f
    ? f +
      (f % 10 === 1 && f !== 11 ? 'st' : f % 10 === 2 && f !== 12 ? 'nd' : f % 10 === 3 && f !== 13 ? 'rd' : 'th') +
      ' floor'
    : 'Ground floor';
