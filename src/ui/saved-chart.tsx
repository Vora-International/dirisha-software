'use client';
import type { State } from '@/lib/act';
import type { Card } from '@/lib/report';
import { Form, Sheet } from './kit';
import { ReportCard } from './report-card';
/** A chart the landlord made in the reports and keeps on the first page */
export const SavedChart = ({
  card,
  id,
  remove,
}: {
  card: Card;
  id: string;
  remove: (s: State, f: FormData) => Promise<State>;
}) => (
  <>
    <ReportCard
      card={{ ...card, wide: false }}
      name="Dirisha"
      extra={
        <Sheet label="Remove" title={`Remove "${card.title}"?`} kind="linkbtn">
          <Form action={remove} label="Remove the chart" kind="danger">
            <p>Only the chart goes. Your numbers stay as they are, and you can make it again in the reports.</p>
            <input type="hidden" name="id" value={id} />
          </Form>
        </Sheet>
      }
    />
  </>
);
