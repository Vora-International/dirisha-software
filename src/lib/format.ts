export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const group = (n: number, digits: number) =>
  n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
/** 20576 becomes 20,576 and 20576.5 becomes 20,576.50 */
export const num = (n: number | string) => {
  const v = Math.round(Number(n) * 100) / 100;
  return group(v, Number.isInteger(v) ? 0 : 2);
};
export const kes = (n: number | string) => (Number(n) < 0 ? `-KSh ${num(-Number(n))}` : `KSh ${num(n)}`);
export const units = (n: number | string) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });

/** Today in Nairobi, as 2026-12-30 */
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' }).format(new Date());
export const day = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};
export const shortDay = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`;
};
export const moment = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));

/** Whole days between a date and today, both in Nairobi */
export const daysSince = (iso: string, now = today()) =>
  Math.round((Date.parse(now) - Date.parse(iso.slice(0, 10))) / 864e5);
/** Good morning, by the clock in Nairobi. On the first of January it is Happy New Year */
export const hello = (at = new Date()) => {
  const [d, h] = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    hour12: false,
  })
    .format(at)
    .split(', ');
  return d === '01/01'
    ? 'Happy New Year'
    : Number(h) < 12
      ? 'Good morning'
      : Number(h) < 17
        ? 'Good afternoon'
        : 'Good evening';
};

/** Months travel in addresses as 2027-01 */
export const month = (v?: string | null) => (v && /^20\d\d-(0[1-9]|1[0-2])$/.test(v) ? v : today().slice(0, 7));
export const monthName = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
export const step = (m: string, by: number) => {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + by, 1));
  return d.toISOString().slice(0, 7);
};

export const paperNo = (kind: 'bill' | 'receipt', n: number) =>
  (kind === 'bill' ? 'INV-' : 'RCT-') + String(n).padStart(4, '0');
/** 0712 345 678 becomes 254712345678, the way wa.me wants it */
export const wa = (phone: string) => {
  const d = phone.replace(/\D/g, '');
  return phone.trim().startsWith('+') ? d : d.startsWith('0') ? '254' + d.slice(1) : d.length === 9 ? '254' + d : d;
};

const ONES = [
  '',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const small = (n: number): string =>
  n < 20
    ? ONES[n]
    : n < 100
      ? TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '')
      : ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' and ' + small(n % 100) : '');
/** 20576 becomes "Twenty thousand, five hundred and seventy-six shillings" */
export function words(amount: number) {
  let n = Math.floor(amount);
  const cents = Math.round((amount - n) * 100),
    parts: string[] = [];
  for (const [size, name] of [
    [1e6, 'million'],
    [1e3, 'thousand'],
  ] as const) {
    if (n >= size) {
      parts.push(small(Math.floor(n / size)) + ' ' + name);
      n %= size;
    }
  }
  let s = parts.join(', ');
  if (n) s += (s ? (n < 100 ? ' and ' : ', ') : '') + small(n);
  s =
    (s || 'zero') +
    (Math.floor(amount) === 1 ? ' shilling' : ' shillings') +
    (cents ? ` and ${small(cents)} cents` : '');
  return s[0].toUpperCase() + s.slice(1);
}

/** Mercy Achieng becomes MA */
export const initials = (n: string) =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .map((x) => x[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
