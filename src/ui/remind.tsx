'use client';
import { useState } from 'react';
import { remind } from '@/actions/money';
import type { State } from '@/lib/act';
import { Icon } from './icon';
/** Reminds by notice and by email, at most once a day for each tenant */
export function Remind({ ids, label, small }: { ids: string[]; label: string; small?: boolean }) {
  const [busy, setBusy] = useState(false),
    [said, setSaid] = useState<State>(null);
  return (
    <div className="sender">
      <button
        type="button"
        className={'btn ' + (small ? 's' : 'quiet')}
        aria-busy={busy}
        disabled={!!said?.ok}
        onClick={async () => {
          if (busy) return;
          setBusy(true);
          setSaid(await remind(ids).catch(() => ({ error: 'There is no connection. Please try again.' })));
          setBusy(false);
        }}
      >
        {busy ? <i className="fill" /> : <Icon name={said?.ok ? 'tick' : 'bell'} />}
        <span>{label}</span>
      </button>
      {said ? (
        <p className={said.error ? 'bad' : 'good'} role="status">
          {said.error ?? said.ok}
        </p>
      ) : null}
    </div>
  );
}
