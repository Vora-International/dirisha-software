import type { Metadata } from 'next';
import { homes, manager } from '@/lib/session';
import { Bar } from '@/ui/bar';
import { Row } from '@/ui/kit';
export const metadata: Metadata = { title: 'Add' };
export default async function Add() {
  await manager();
  const all = await homes(),
    free = all.filter((h) => h.state === 'empty').length;
  return (
    <>
      <Bar title="Add" />
      <div className="card">
        <Row href="/payments/new" icon="money" title="Payment" sub="Paste the M-Pesa message, or cash and bank" />
        <Row
          href="/tenants/new"
          icon="user"
          title="Tenants"
          sub={
            !all.length
              ? 'Add a property first'
              : free
                ? `${free} ${free === 1 ? 'home is' : 'homes are'} empty`
                : 'Every home is taken'
          }
        />
        <Row href="/readings" icon="meter" title="Meter readings" sub="Water and electricity" />
        <Row href="/costs/new" icon="file" title="Cost" sub="Repairs, pay, anything you spent" />
        <Row href="/issues?new=1" icon="warn" title="Repair" sub="Something that is broken" />
        <Row
          href="/properties/new"
          icon="build"
          title="Property"
          sub="House, bungalows, mansions, flats or apartments"
        />
      </div>
    </>
  );
}
