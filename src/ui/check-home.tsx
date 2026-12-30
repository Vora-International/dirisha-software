'use client';
import { useState } from 'react';
import { checkMove } from '@/actions/tenants';
import type { Damage } from '@/lib/types';
import { Area, Field, FilePick, Form, Money, Sheet } from './kit';
/** Walk through the home and write down what is broken, with a photo of each */
export function CheckHome({
  id,
  unit,
  had,
  note,
  done,
}: {
  id: string;
  unit: string;
  had: Damage[];
  note: string;
  done: boolean;
}) {
  const [n, setN] = useState(Math.max(1, had.length));
  return (
    <Sheet label={done ? 'Check again' : 'Check the home'} title="Check the home" kind={done ? 'quiet' : 'y'}>
      <Form action={checkMove} label="The home is checked">
        <p>Walk through every room. Leave the lines empty when nothing is broken.</p>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="unit" value={unit} />
        {Array.from({ length: n }, (_, i) => (
          <fieldset className="form plain" key={i}>
            <div className="pair">
              <Field
                label="What is damaged?"
                name={`what:${i}`}
                placeholder="Broken window"
                defaultValue={had[i]?.what}
                maxLength={120}
              />
              <Money label="What it costs" name={`amount:${i}`} placeholder="1,500" defaultValue={had[i]?.amount} />
            </div>
            <input type="hidden" name={`had:${i}`} value={had[i]?.file ?? ''} />
            <FilePick
              name={`file:${i}`}
              label="Photo"
              hint={had[i]?.file ? 'There is one already' : 'So that everyone can see it'}
            />
          </fieldset>
        ))}
        {n < 30 ? (
          <button type="button" className="btn s" onClick={() => setN(n + 1)}>
            Something else is broken
          </button>
        ) : null}
        <Area label="Anything to add?" name="note" rows={2} defaultValue={note} maxLength={300} />
      </Form>
    </Sheet>
  );
}
