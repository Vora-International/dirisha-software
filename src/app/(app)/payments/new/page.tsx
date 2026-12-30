import type { Metadata } from 'next';
import { today } from '@/lib/format';
import { check } from '@/lib/act';
import { db } from '@/lib/db';
import { buildings, homes, manager } from '@/lib/session';
import { Bar } from '@/ui/bar';
import { Go } from '@/ui/kit';
import { AddPayment, type Who } from './add';
export const metadata: Metadata = { title: 'New payment' };
export default async function New({ searchParams }: PageProps<'/payments/new'>) {
  const m = await manager(),
    [all, l] = await Promise.all([buildings(), homes()]),
    chosen = (await searchParams).t,
    who: Who[] = l
      .filter((h) => h.tenancy)
      .map((h) => ({
        tenancy_id: h.tenancy!,
        label: h.label,
        building: all.find((b) => b.id === h.building)!.name,
        tenant: h.tenant!,
        phone: h.phone ?? '',
        email: h.email ?? '',
        balance: Number(h.owed ?? 0),
      }));
  // somebody who moved out can still pay what is open
  if (typeof chosen === 'string' && /^[0-9a-f-]{36}$/.test(chosen) && !who.some((w) => w.tenancy_id === chosen)) {
    const t = check(
      await (
        await db()
      )
        .from('tenancies')
        .select('id, name, phone, email, units(label, buildings(name))')
        .eq('id', chosen)
        .eq('account_id', m.account.id)
        .maybeSingle(),
    ) as unknown as {
      id: string;
      name: string;
      phone: string;
      email: string;
      units: { label: string; buildings: { name: string } };
    } | null;
    if (t)
      who.push({
        tenancy_id: t.id,
        label: t.units.label,
        building: t.units.buildings.name,
        tenant: t.name,
        phone: t.phone,
        email: t.email,
        balance: 0,
      });
  }
  return (
    <>
      <Bar title="New payment" sub="Cash, bank or M-Pesa" back="/add" />
      {who.length ? (
        <div className="on-bg slim">
          <AddPayment
            who={who}
            chosen={typeof chosen === 'string' ? chosen : ''}
            today={today()}
            many={all.length > 1}
          />
        </div>
      ) : (
        <div className="card empty-state">
          <h2>Add your tenants first</h2>
          <p>A payment belongs to a tenant.</p>
          <Go href="/tenants/new" kind="y">
            Add tenants
          </Go>
        </div>
      )}
    </>
  );
}
