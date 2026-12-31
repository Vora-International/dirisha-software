'use client';
import { useState } from 'react';
import { sendProof } from '@/actions/money';
import { kes, num } from '@/lib/format';
import { readMessage } from '@/lib/mpesa';
import { Amount } from '@/ui/amount';
import { Area, Choice, Field, FilePick, Form } from '@/ui/kit';
import { Thanks } from './thanks';

/** All, a part, or months ahead. The message of M-Pesa fills in the rest */
export function PayForm({
  owed,
  rent,
  today,
  own,
  name,
  landlord,
  month,
}: {
  owed: number;
  rent: number;
  today: string;
  own: string;
  name: string;
  landlord: string;
  month: string;
}) {
  const [key] = useState(() => crypto.randomUUID()),
    [how, setHow] = useState(owed ? 'all' : '1'),
    amountOf = (h: string) => (h === 'all' ? String(owed) : h === 'part' ? '' : String(owed + rent * Number(h))),
    [f, set] = useState({ amount: amountOf(how), paid_on: today, method: 'mpesa', reference: '' }),
    [said, setSaid] = useState('');
  const up = (x: Partial<typeof f>) => set((o) => ({ ...o, ...x }));
  return (
    <Form
      action={sendProof}
      label="Send the proof"
      kind="y"
      done={(s) => (
        <Thanks
          name={name}
          landlord={landlord}
          month={month}
          amount={Number(f.amount.replace(/[,\s]/g, '')) || 0}
          owed={owed}
          said={s?.ok ?? ''}
        />
      )}
    >
      <input type="hidden" name="key" value={key} />
      <input type="hidden" name="months" value={/^\d+$/.test(how) ? how : 0} />
      <Amount
        label="Amount you paid"
        value={f.amount}
        onType={(v) => {
          setHow('part');
          up({ amount: v });
        }}
      />
      <div className="chips tight" role="group" aria-label="How much">
        {[
          ...(owed
            ? [
                ['all', `All, ${num(owed)}`],
                ['part', 'A part'],
              ]
            : [['part', 'Another amount']]),
          ['1', '1 month ahead'],
          ['3', '3 months ahead'],
          ['6', '6 months ahead'],
          ['12', '1 year ahead'],
        ].map(([id, n]) => (
          <button
            key={id}
            type="button"
            className="onbg"
            aria-pressed={how === id}
            onClick={() => (setHow(id), up({ amount: amountOf(id) }))}
          >
            {n}
          </button>
        ))}
      </div>
      <Area
        label="Paste the M-Pesa message"
        name="message"
        maxLength={600}
        placeholder="TLK4H7X2QP Confirmed. Ksh18,500.00 sent to…"
        onChange={(e) => {
          const t = e.target.value,
            m = readMessage(t),
            to = /(?:till|paybill|business|to)\s*(?:number|no\.?)?\s*:?\s*(\d{5,7})\b/i.exec(t)?.[1];
          if (!m) return setSaid('');
          up({
            amount: String(m.amount),
            reference: m.code,
            method: m.method,
            ...(m.date && m.date <= today ? { paid_on: m.date } : {}),
          });
          setHow(m.amount === owed ? 'all' : 'part');
          setSaid(
            to && own && to !== own.replace(/\D/g, '')
              ? `Careful: this went to ${to}, not to ${own}. Please check before you send it.`
              : `${kes(m.amount)}, code ${m.code}.`,
          );
        }}
      />
      {said ? (
        <p className={'read ' + (said.startsWith('Careful') ? 'bad' : '')} role="status">
          {said}
        </p>
      ) : null}
      <FilePick name="file" label="Or a screenshot" pdf hint="Of the message or the bank slip" />
      <Field
        label="Date"
        name="paid_on"
        type="date"
        max={today}
        value={f.paid_on}
        onChange={(e) => up({ paid_on: e.target.value })}
        required
      />
      <div className="pair">
        <Choice label="How" name="method" value={f.method} onChange={(e) => up({ method: e.target.value })}>
          <option value="mpesa">M-Pesa</option>
          <option value="airtel">Airtel Money</option>
          <option value="bank">Bank</option>
          <option value="cash">Cash</option>
        </Choice>
        <Field
          label="Code"
          name="reference"
          value={f.reference}
          onChange={(e) => up({ reference: e.target.value.toUpperCase() })}
          maxLength={40}
        />
      </div>
    </Form>
  );
}
