import 'server-only';
import { check, id as uuid } from '@/lib/act';
import { db } from '@/lib/db';
import { manager } from '@/lib/session';
import type { Told } from '@/lib/statement';

/** The tenant a report is about: who lives there now, or somebody from before. Row level security applies */
export async function tenantOf(unit: string, wanted?: string | null) {
  const m = await manager();
  if (!uuid.safeParse(unit).success || (wanted && !uuid.safeParse(wanted).success)) return null;
  const s = await db(),
    all = check(
      await s
        .from('tenancies')
        .select(
          'id, name, phone, opening, damages, refunded, start_date, end_date, units(label, buildings(name)), bills(period, rent, water, power, wifi, service, extra, total, void_at), payments(paid_on, amount, created_at, void_at)',
        )
        .eq('account_id', m.account.id)
        .eq('unit_id', unit)
        .order('start_date', { ascending: false }),
    ) as unknown as (Told & { id: string; units: { label: string; buildings: { name: string } } })[],
    t = wanted ? all.find((x) => x.id === wanted) : all[0];
  return t ? { t, all, label: t.units.label, building: t.units.buildings.name, account: m.account.name } : null;
}
