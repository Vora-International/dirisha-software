'use client';
import { addIssue } from '@/actions/money';
import { ISSUE } from '@/lib/types';
import { Area, Choice, FilePick, Form, Sheet } from './kit';
/** Something is broken. A tenant reports their own home, the team chooses one */
export const NewIssue = ({
  homes,
  chosen,
  open,
}: {
  homes: { id: string; name: string }[];
  chosen?: string;
  open?: boolean;
}) => (
  <Sheet label="Report something" title="What is wrong?" kind="y" icon="plus" open={open}>
    <Form action={addIssue} label="Send">
      {homes.length === 1 ? (
        <input type="hidden" name="unit" value={homes[0].id} />
      ) : (
        <Choice label="Home" name="unit" defaultValue={chosen ?? ''} required>
          <option value="" disabled>
            Choose
          </option>
          {homes.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </Choice>
      )}
      <Choice label="It is about" name="kind" defaultValue="water">
        {Object.entries(ISSUE).map(([k, n]) => (
          <option key={k} value={k}>
            {n}
          </option>
        ))}
      </Choice>
      <Area
        label="What happened?"
        name="body"
        placeholder="The kitchen tap drips all night"
        required
        minLength={3}
        maxLength={600}
      />
      <FilePick name="file" label="Add a photo" hint="It helps to bring the right tools" />
    </Form>
  </Sheet>
);
