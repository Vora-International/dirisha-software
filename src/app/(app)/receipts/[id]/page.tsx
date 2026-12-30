import type { Metadata } from 'next';
import { PaperPage } from '@/ui/paper-page';
export const metadata: Metadata = { title: 'Receipt' };
export default async function Receipt({ params, searchParams }: PageProps<'/receipts/[id]'>) {
  const q = await searchParams;
  return <PaperPage kind="receipt" id={(await params).id} fresh={q.new === '1'} send={q.send === '1'} />;
}
