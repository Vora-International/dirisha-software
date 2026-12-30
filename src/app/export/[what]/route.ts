import { db } from '@/lib/db';
import { HOW } from '@/lib/papers';
import { paperNo, today } from '@/lib/format';
import { manager } from '@/lib/session';
// A cell that starts like a formula is written as plain text, so that a tenant's name can never run something in Excel
const cell = (v: unknown) => {
  let s = v == null ? '' : String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n;]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
type R = Record<string, any>;
const ASK: Record<string, { from: string; select: string; order: string; head: string[]; row: (r: R) => unknown[] }> = {
  bills: {
    from: 'bills',
    select: '*, buildings(name), units(label)',
    order: 'number',
    head: [
      'Number',
      'Month',
      'Building',
      'Home',
      'Tenant',
      'Rent',
      'Service',
      'Water units',
      'Water',
      'Electricity units',
      'Electricity',
      'Other',
      'Total',
      'Brought forward',
      'Due',
      'Sent',
      'Cancelled',
    ],
    row: (b) => [
      paperNo('bill', b.number),
      b.period.slice(0, 7),
      b.buildings.name,
      b.units.label,
      b.tenant_name,
      +b.rent,
      +b.service,
      b.water_units,
      +b.water,
      b.power_units,
      +b.power,
      +b.extra,
      +b.total,
      +b.brought,
      b.due_on,
      b.sent_at?.slice(0, 10),
      b.void_why,
    ],
  },
  payments: {
    from: 'payments',
    select: '*, tenancies(name, units(label, buildings(name)))',
    order: 'number',
    head: ['Number', 'Date', 'Building', 'Home', 'Tenant', 'Amount', 'How', 'Code', 'Cancelled'],
    row: (p) => [
      paperNo('receipt', p.number),
      p.paid_on,
      p.tenancies.units.buildings.name,
      p.tenancies.units.label,
      p.tenancies.name,
      +p.amount,
      HOW[p.method as keyof typeof HOW],
      p.reference,
      p.void_why,
    ],
  },
  tenants: {
    from: 'tenancies',
    select: '*, units(label, buildings(name))',
    order: 'start_date',
    head: ['Building', 'Home', 'Tenant', 'Phone', 'Email', 'Rent', 'Deposit', 'From', 'Until'],
    row: (t) => [
      t.units.buildings.name,
      t.units.label,
      t.name,
      t.phone,
      t.email,
      +t.rent,
      +t.deposit,
      t.start_date,
      t.end_date,
    ],
  },
  readings: {
    from: 'readings',
    select: '*, units(label, buildings(name))',
    order: 'period',
    head: ['Month', 'Building', 'Home', 'Meter', 'Reading', 'Read on'],
    row: (r) => [
      r.period.slice(0, 7),
      r.units.buildings.name,
      r.units.label,
      r.kind === 'water' ? 'Water' : 'Electricity',
      +r.value,
      r.read_at.slice(0, 10),
    ],
  },
};
export async function GET(_: Request, { params }: RouteContext<'/export/[what]'>) {
  const { what } = await params,
    a = Object.hasOwn(ASK, what) ? ASK[what] : null,
    m = await manager();
  if (!a) return new Response('Not found', { status: 404 });
  const s = await db(),
    rows: R[] = [];
  for (let i = 0; i < 100; i++) {
    const { data, error } = await s
      .from(a.from)
      .select(a.select)
      .eq('account_id', m.account.id)
      .order(a.order)
      .order('id')
      .range(i * 1000, i * 1000 + 999);
    if (error) {
      console.error('export', error.message);
      return new Response('That did not work. Please try again.', { status: 500 });
    }
    rows.push(...(data as R[]));
    if (data.length < 1000) break;
  }
  return new Response('\ufeff' + [a.head, ...rows.map(a.row)].map((r) => r.map(cell).join(',')).join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="dirisha-${what}-${today()}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
