'use client';
import { useState } from 'react';

/** 18500 becomes 18,500 while it is typed */
export const nice = (v: string) => {
  const [whole, part] = v.replace(/[^\d.]/g, '').split('.', 2);
  return (
    whole.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+$)/g, ',') + (part === undefined ? '' : '.' + part.slice(0, 2))
  );
};
/** Money is typed as one big number, without a box around it */
export function Amount({ value, onType, label }: { value?: string; onType?: (v: string) => void; label: string }) {
  const [own, setOwn] = useState(''),
    v = nice(value ?? own);
  return (
    <label className="sum-in">
      <span>Enter amount</span>
      <span>
        <small>KSh</small>
        <span className="grow" data-v={v || '0'}>
          <input
            name="amount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            aria-label={label}
            size={1}
            value={v}
            onChange={(e) => {
              const n = e.target.value.replace(/[^\d.]/g, '').slice(0, 11);
              setOwn(n);
              onType?.(n);
            }}
            required
          />
        </span>
      </span>
    </label>
  );
}
