import 'server-only';
import { stranger } from './db';
import { esc, letter, mail } from './mail';
import { env } from './env';
import { day, kes, monthName, num, paperNo, shortDay, units } from './format';

export const HOW = {
  mpesa: 'M-Pesa',
  airtel: 'Airtel Money',
  bank: 'Bank',
  cash: 'Cash',
  deposit: 'Deposit',
  other: 'Other',
} as const;
type Common = {
  account: { name: string; phone: string; email: string };
  building: {
    name: string;
    place: string;
    pay_kind?: string;
    pay_number?: string;
    pay_bank?: string;
    bill_note?: string;
  };
  home: string;
  owed: number;
};
export type Bill = Common & {
  kind: 'bill';
  paper: {
    number: number;
    period: string;
    issued_on: string;
    due_on: string;
    tenant_name: string;
    rent: number;
    service_name: string;
    service: number;
    water_from: number | null;
    water_to: number | null;
    water_units: number | null;
    water_price: number | null;
    water: number;
    power_from: number | null;
    power_to: number | null;
    power_units: number | null;
    power_price: number | null;
    power: number;
    wifi: number;
    extra_name: string;
    extra: number;
    total: number;
    brought: number;
    void_at: string | null;
  };
};
export type Receipt = Common & {
  kind: 'receipt';
  paper: {
    number: number;
    amount: number;
    paid_on: string;
    method: keyof typeof HOW;
    reference: string;
    balance_after: number;
    tenant_name: string;
    void_at: string | null;
  };
};
export type Paper = Bill | Receipt;

export async function openPaper(token: string): Promise<Paper | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(token)) return null;
  const { data, error } = await stranger().rpc('open_paper', { p_token: token });
  if (error) throw new Error(error.message);
  return data as Paper | null;
}

export type Line = { name: string; detail: string; units: string; price: string; amount: string };
export function lines({ paper: b }: Bill): Line[] {
  const meter = (
    name: string,
    from: number | null,
    to: number | null,
    used: number | null,
    price: number | null,
    amount: number,
  ): Line[] =>
    price == null || (!Number(price) && !Number(amount))
      ? []
      : [
          {
            name,
            detail: `${units(from ?? 0)} to ${units(to ?? 0)}`,
            units: units(used ?? 0),
            price: num(price),
            amount: num(amount),
          },
        ];
  const plain = (name: string, amount: number): Line[] =>
    Number(amount) ? [{ name, detail: '', units: '', price: '', amount: num(amount) }] : [];
  return [
    { name: 'Rent', detail: monthName(b.period), units: '', price: '', amount: num(b.rent) },
    ...plain(b.service_name, b.service),
    ...meter('Water', b.water_from, b.water_to, b.water_units, b.water_price, b.water),
    ...meter('Electricity', b.power_from, b.power_to, b.power_units, b.power_price, b.power),
    ...plain('Wi-Fi', b.wifi),
    ...plain(b.extra_name || 'Other', b.extra),
  ];
}
export const toPay = (b: Bill) => Number(b.paper.total) + Number(b.paper.brought);
export function payWays(p: Bill): { name: string; lines: string[] }[] {
  const g = p.building,
    w = [];
  if (g.pay_kind && g.pay_number)
    w.push(
      g.pay_kind === 'paybill'
        ? { name: 'Pay by M-Pesa', lines: [`Paybill ${g.pay_number}`, `Account ${p.home}`] }
        : g.pay_kind === 'till'
          ? { name: 'Pay by M-Pesa', lines: [`Buy Goods till ${g.pay_number}`] }
          : { name: 'Send by M-Pesa', lines: [g.pay_number, p.account.name] },
    );
  if (g.pay_bank) w.push({ name: w.length ? 'Or by bank' : 'Pay by bank', lines: g.pay_bank.split('\n') });
  return w;
}
export const title = (p: Paper) => (p.kind === 'bill' ? `Bill for ${monthName(p.paper.period)}` : 'Receipt');
const link = (token: string) => `${env.app}/p/${token}`;
/** The words for a phone message, for sharing by hand */
export const message = (p: Paper, token: string) =>
  p.kind === 'bill'
    ? `Hello ${p.paper.tenant_name.split(' ')[0]}, your bill for ${monthName(p.paper.period)}, home ${p.home}, is ${kes(toPay(p))}. It is due on ${day(p.paper.due_on)}. See it here: ${link(token)}`
    : `Hello ${p.paper.tenant_name.split(' ')[0]}, we have received ${kes(p.paper.amount)} for home ${p.home}. Thank you. Your receipt: ${link(token)}`;

export async function mailPaper(p: Paper, token: string, to: string) {
  const { pdf } = await import('./pdf');
  const row = (a: string, b: string, strong = false) =>
    `<tr><td style="padding:11px 0;border-top:1px solid #dfe5e8;font-size:16px;color:${strong ? '#111;font-weight:600' : '#4d565d'}">${esc(a)}</td><td align="right" style="padding:11px 0;border-top:1px solid #dfe5e8;font-size:16px;color:#111${strong ? ';font-weight:600' : ''}">${esc(b)}</td></tr>`;
  const table = (rows: string) =>
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 16px">${rows}</table>`;
  const first = p.paper.tenant_name.split(' ')[0],
    no = paperNo(p.kind, p.paper.number);
  const o =
    p.kind === 'bill'
      ? {
          title: kes(toPay(p)),
          lines: [
            `Hello ${first}, this is your bill for ${monthName(p.paper.period)}, home ${p.home}. It is due on ${day(p.paper.due_on)}.`,
          ],
          extra:
            table(
              lines(p)
                .map((l) => row(l.units ? `${l.name}, ${l.units} units at ${l.price}` : l.name, l.amount))
                .join('') +
                (Number(p.paper.brought)
                  ? row(Number(p.paper.brought) > 0 ? 'Brought forward' : 'Paid in advance', num(p.paper.brought))
                  : '') +
                row('Total to pay', kes(toPay(p)), true),
            ) +
            payWays(p)
              .map(
                (w) =>
                  `<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#33383d"><b style="font-weight:600;color:#111">${esc(w.name)}</b><br>${w.lines.map(esc).join('<br>')}</p>`,
              )
              .join(''),
        }
      : {
          title: `${kes(p.paper.amount)} received`,
          lines: [`Hello ${first}, thank you. This is your receipt for home ${p.home}.`],
          extra: table(
            row('Date', shortDay(p.paper.paid_on)) +
              row('How', HOW[p.paper.method] + (p.paper.reference ? `, ${p.paper.reference}` : '')) +
              row(
                Number(p.paper.balance_after) < 0 ? 'Paid in advance' : 'Balance',
                kes(Math.abs(p.paper.balance_after)),
                true,
              ),
          ),
        };
  const plain = [
    o.title,
    '',
    ...o.lines,
    '',
    ...(p.kind === 'bill'
      ? [
          ...lines(p).map((l) => `${l.name}: ${l.amount}`),
          `Total to pay: ${kes(toPay(p))}`,
          '',
          ...payWays(p).flatMap((w) => [w.name, ...w.lines, '']),
        ]
      : []),
    `Open it: ${link(token)}`,
    '',
    `${p.account.name}, ${p.account.phone}`,
  ].join('\n');
  return mail({
    to,
    fromName: p.account.name,
    replyTo: p.account.email,
    subject: `${title(p)}, home ${p.home}: ${p.kind === 'bill' ? kes(toPay(p)) : kes(p.paper.amount)}`,
    text: plain,
    html: letter({
      ...o,
      from: p.building.name,
      button: { label: p.kind === 'bill' ? 'Open the bill' : 'Open the receipt', href: link(token) },
      foot: `${p.account.name}, ${p.account.phone}. Reply to this email to reach them.`,
    }),
    files: [{ filename: `${no}.pdf`, content: Buffer.from(await pdf(p)) }],
  });
}
