'use client';
import { useState } from 'react';
import { addPayment } from '@/actions/money';
import { findTenant, readMessage } from '@/lib/mpesa';
import { kes } from '@/lib/format';
import { Area, Check, Choice, Field, Form, Money } from '@/ui/kit';
export type Who = {
  tenancy_id: string;
  label: string;
  building: string;
  tenant: string;
  phone: string;
  email: string;
  balance: number;
};
export function AddPayment({ who, chosen, today, many }: { who: Who[]; chosen: string; today: string; many: boolean }) {
  const [key] = useState(() => crypto.randomUUID()),
    first = who.find((w) => w.tenancy_id === chosen);
  const [f, set] = useState({
      tenancy: first?.tenancy_id ?? '',
      amount: first && Number(first.balance) > 0 ? String(first.balance) : '',
      paid_on: today,
      method: 'mpesa',
      reference: '',
    }),
    [said, setSaid] = useState('');
  const now = who.find((w) => w.tenancy_id === f.tenancy),
    up = (x: Partial<typeof f>) => set((o) => ({ ...o, ...x }));
  const paste = (t: string) => {
    if (t.trim().length < 20) return setSaid('');
    const m = readMessage(t);
    if (!m) return setSaid('This does not look like a payment message. You can fill it in below.');
    const w = findTenant(who, m);
    up({
      amount: String(m.amount),
      reference: m.code,
      method: m.method,
      ...(m.date && m.date <= today ? { paid_on: m.date } : {}),
      ...(w ? { tenancy: w.tenancy_id } : {}),
    });
    setSaid(
      w
        ? `${kes(m.amount)} for home ${w.label}. Please check and save.`
        : `${kes(m.amount)}${m.name ? ` from ${m.name}` : ''}. Which home is it for?`,
    );
  };
  return (
    <Form action={addPayment} label="Save payment">
      <input type="hidden" name="key" value={key} />
      <Area
        label="Paste the M-Pesa message"
        placeholder="TLK4H7X2QP Confirmed. You have received Ksh18,500.00 from…"
        onChange={(e) => paste(e.target.value)}
      />
      <p className="read" role="status">
        {said || 'Or fill it in by hand.'}
      </p>
      <Choice
        label="Home"
        name="tenancy"
        value={f.tenancy}
        onChange={(e) => {
          const w = who.find((x) => x.tenancy_id === e.target.value);
          up({
            tenancy: e.target.value,
            ...(!f.amount && w && Number(w.balance) > 0 ? { amount: String(w.balance) } : {}),
          });
        }}
        required
      >
        <option value="" disabled>
          Choose
        </option>
        {who.map((w) => (
          <option key={w.tenancy_id} value={w.tenancy_id}>
            {many ? w.building + ', ' : ''}
            {w.label}, {w.tenant}
            {Number(w.balance) > 0 ? ` (${kes(w.balance)})` : ''}
          </option>
        ))}
      </Choice>
      <div className="pair">
        <Money
          label="Amount"
          name="amount"
          value={f.amount}
          onChange={(e) => up({ amount: e.target.value })}
          required
        />
        <Field
          label="Date"
          name="paid_on"
          type="date"
          max={today}
          value={f.paid_on}
          onChange={(e) => up({ paid_on: e.target.value })}
          required
        />
      </div>
      <div className="pair">
        <Choice label="How" name="method" value={f.method} onChange={(e) => up({ method: e.target.value })}>
          <option value="mpesa">M-Pesa</option>
          <option value="airtel">Airtel Money</option>
          <option value="bank">Bank</option>
          <option value="cash">Cash</option>
          <option value="other">Other</option>
        </Choice>
        <Field
          label="Code"
          name="reference"
          value={f.reference}
          onChange={(e) => up({ reference: e.target.value.toUpperCase() })}
          placeholder={f.method === 'cash' ? 'Not needed' : ''}
          autoCapitalize="characters"
        />
      </div>
      {now?.email ? <Check name="email" defaultChecked label={`Email the receipt to ${now.email}`} /> : null}
    </Form>
  );
}
