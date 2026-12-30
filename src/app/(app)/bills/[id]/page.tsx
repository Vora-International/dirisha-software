import type { Metadata } from 'next';
import { PaperPage } from '@/ui/paper-page';
export const metadata: Metadata = { title: 'Bill' };
export default async function Bill({ params }: PageProps<'/bills/[id]'>) {
  return <PaperPage kind="bill" id={(await params).id} />;
}
