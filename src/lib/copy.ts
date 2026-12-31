import 'server-only';
import { check } from './act';
import { db } from './db';
import { today } from './format';
import { COST, ISSUE, KIND, SIZE } from './types';
import { HOW } from './papers';
import { xlsx, type Cell, type Sheet } from './xlsx';

type Row = Record<string, string | number | boolean | null>;
/** Everything an account holds, as one Excel file. The landlord's own copy, in case anything ever happens to ours */
export async function everything(account: string) {
  const s = await db();
  const all = async (table: string, order: string) => {
    const out: Row[] = [];
    for (let i = 0; ; i += 1000) {
      const part = check(
        await s
          .from(table)
          .select()
          .eq('account_id', account)
          .order(order)
          .order('id')
          .range(i, i + 999),
      ) as Row[];
      out.push(...part);
      if (part.length < 1000 || i > 2e5) return out;
    }
  };
  const [buildings, units, tenants, readings, bills, pays, costs, issues] = await Promise.all([
    all('buildings', 'created_at'),
    all('units', 'sort'),
    all('tenancies', 'start_date'),
    all('readings', 'period'),
    all('bills', 'number'),
    all('payments', 'number'),
    all('costs', 'spent_on'),
    all('issues', 'created_at'),
  ]);
  const by = (l: Row[]) => new Map(l.map((x) => [x.id, x])),
    B = by(buildings),
    U = by(units),
    T = by(tenants),
    home = (u: Row['id']) => String(U.get(u)?.label ?? ''),
    place = (u: Row['id']) => String(B.get(U.get(u)?.building_id ?? null)?.name ?? ''),
    n = (v: Row['id']) => (v == null ? null : Number(v)),
    t = (v: Row['id']) => (v == null ? '' : String(v)),
    sheet = (name: string, cols: [string, (r: Row) => Cell, boolean?][], rows: Row[]): Sheet => ({
      name,
      head: cols.map((c) => c[0]),
      money: cols.map((c) => !!c[2]),
      rows: rows.map((r) => cols.map((c) => c[1](r))),
    });
  return xlsx([
    sheet(
      'Properties',
      [
        ['Name', (r) => t(r.name)],
        ['Place', (r) => t(r.place)],
        ['Kind', (r) => KIND[r.kind as keyof typeof KIND]],
        ['Water, a unit', (r) => n(r.water_price), true],
        ['Electricity, a unit', (r) => n(r.power_price), true],
        ['Wi-Fi', (r) => n(r.wifi_price), true],
        ['Service', (r) => n(r.service_fee), true],
        ['Rent is due on', (r) => n(r.due_day)],
        ['Pay to', (r) => t(r.pay_number)],
        ['Bank', (r) => t(r.pay_bank)],
      ],
      buildings,
    ),
    sheet(
      'Homes',
      [
        ['Property', (r) => t(B.get(r.building_id)?.name ?? '')],
        ['Home', (r) => t(r.label)],
        ['Kind', (r) => SIZE[r.size as keyof typeof SIZE]],
        ['Rent', (r) => n(r.rent), true],
        ['Closed on', (r) => t(r.archived_at).slice(0, 10)],
      ],
      units,
    ),
    sheet(
      'Tenants',
      [
        ['Property', (r) => place(r.unit_id)],
        ['Home', (r) => home(r.unit_id)],
        ['Name', (r) => t(r.name)],
        ['Phone', (r) => t(r.phone)],
        ['Email', (r) => t(r.email)],
        ['Next of kin', (r) => t(r.kin)],
        ['Rent', (r) => n(r.rent), true],
        ['Deposit', (r) => n(r.deposit), true],
        ['Owed at the start', (r) => n(r.opening), true],
        ['Damage', (r) => n(r.damages), true],
        ['Given back', (r) => n(r.refunded), true],
        ['From', (r) => t(r.start_date)],
        ['To', (r) => t(r.end_date)],
      ],
      tenants,
    ),
    sheet(
      'Bills',
      [
        ['Bill', (r) => 'INV-' + String(r.number).padStart(4, '0')],
        ['Month', (r) => t(r.period).slice(0, 7)],
        ['Property', (r) => place(r.unit_id)],
        ['Home', (r) => home(r.unit_id)],
        ['Tenant', (r) => t(r.tenant_name)],
        ['Rent', (r) => n(r.rent), true],
        ['Service', (r) => n(r.service), true],
        ['Water', (r) => n(r.water), true],
        ['Electricity', (r) => n(r.power), true],
        ['Wi-Fi', (r) => n(r.wifi), true],
        ['Other', (r) => n(r.extra), true],
        ['Total', (r) => n(r.total), true],
        ['Due', (r) => t(r.due_on)],
        ['Cancelled', (r) => t(r.void_why)],
      ],
      bills,
    ),
    sheet(
      'Payments',
      [
        ['Receipt', (r) => 'RCT-' + String(r.number).padStart(4, '0')],
        ['Date', (r) => t(r.paid_on)],
        ['Property', (r) => place(T.get(r.tenancy_id)?.unit_id ?? null)],
        ['Home', (r) => home(T.get(r.tenancy_id)?.unit_id ?? null)],
        ['Tenant', (r) => t(T.get(r.tenancy_id)?.name ?? '')],
        ['Amount', (r) => n(r.amount), true],
        ['How', (r) => HOW[r.method as keyof typeof HOW] ?? t(r.method)],
        ['Code', (r) => t(r.reference)],
        ['Cancelled', (r) => t(r.void_why)],
      ],
      pays,
    ),
    sheet(
      'Meters',
      [
        ['Month', (r) => t(r.period).slice(0, 7)],
        ['Property', (r) => place(r.unit_id)],
        ['Home', (r) => home(r.unit_id)],
        ['Meter', (r) => (r.kind === 'water' ? 'Water' : 'Electricity')],
        ['Number', (r) => n(r.value)],
      ],
      readings,
    ),
    sheet(
      'Costs',
      [
        ['Date', (r) => t(r.spent_on)],
        ['Property', (r) => t(B.get(r.building_id)?.name ?? '')],
        ['Home', (r) => home(r.unit_id)],
        ['For', (r) => COST[r.kind as keyof typeof COST]],
        ['Note', (r) => t(r.note)],
        ['Amount', (r) => n(r.amount), true],
        ['Cancelled', (r) => t(r.void_why)],
      ],
      costs,
    ),
    sheet(
      'Repairs',
      [
        ['Date', (r) => t(r.created_at).slice(0, 10)],
        ['Property', (r) => place(r.unit_id)],
        ['Home', (r) => home(r.unit_id)],
        ['What', (r) => ISSUE[r.kind as keyof typeof ISSUE]],
        ['Words', (r) => t(r.body)],
        ['Fixed on', (r) => t(r.done_at).slice(0, 10)],
      ],
      issues,
    ),
  ]);
}
export const copyName = (account: string) => `Dirisha ${account.replace(/[^\p{L}\p{N} _.-]/gu, '')} ${today()}.xlsx`;
