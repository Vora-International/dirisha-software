import type { Metadata } from 'next';
import { anyone } from '@/lib/session';
import { CaretakerHome } from './caretaker-home';
import { LandlordHome } from './landlord-home';
import { TenantHome } from './tenant-home';
export const metadata: Metadata = { title: { absolute: 'Dirisha' } };
/** One address, three first pages: each person sees what is theirs */
export default async function First() {
  const p = await anyone();
  return p.home ? <TenantHome /> : p.team!.role === 'caretaker' ? <CaretakerHome /> : <LandlordHome />;
}
