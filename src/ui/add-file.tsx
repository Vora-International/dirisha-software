'use client';
import { useState } from 'react';
import type { State } from '@/lib/act';
import { Check, Field, FilePick, Form } from './kit';
export function AddFile({ action, id }: { action: (s: State, f: FormData) => Promise<State>; id: string }) {
  const [name, setName] = useState('');
  return (
    <Form action={action} label="Save file">
      <input type="hidden" name="id" value={id} />
      <FilePick
        name="file"
        label="Choose a photo or a PDF"
        pdf
        hint="Up to 4 MB"
        onName={(n) => setName((o) => o || n.slice(0, 80))}
      />
      <Field
        label="Name"
        name="name"
        placeholder="Tenancy agreement"
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        maxLength={120}
      />
      <Check name="shared" label="The tenant can see it" defaultChecked />
    </Form>
  );
}
