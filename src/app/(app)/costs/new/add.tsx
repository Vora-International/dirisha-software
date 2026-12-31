'use client';
import { useState } from 'react';
import { addCost } from '@/actions/money';
import { COST } from '@/lib/types';
import { Amount } from '@/ui/amount';
import { Choice, Field, Form, Go } from '@/ui/kit';
export function AddCost({ all, now, today }: { all: { id: string; name: string }[]; now: string; today: string }) {
  const [round, setRound] = useState(0);
  return (
    <Form
      key={round}
      action={addCost}
      label="Save cost"
      done={() => (
        <div className="card empty-state">
          <h2>Saved</h2>
          <p>It counts in your reports now.</p>
          <div className="btns">
            <button type="button" className="btn quiet" onClick={() => setRound(round + 1)}>
              Add another
            </button>
            <Go href="/reports?r=cost">See the costs</Go>
          </div>
        </div>
      )}
    >
      <Amount label="Amount" />
      <Field label="Date" name="spent_on" type="date" max={today} defaultValue={today} required />
      <Choice label="What was it for?" name="kind" defaultValue="repair">
        {Object.entries(COST).map(([k, n]) => (
          <option key={k} value={k}>
            {n}
          </option>
        ))}
      </Choice>
      <Field label="Note" name="note" placeholder="New pump for the tank" maxLength={120} />
      <Choice label="Property" name="building_id" defaultValue={now}>
        {all.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </Choice>
    </Form>
  );
}
