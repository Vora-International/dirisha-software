'use client';
import { useRef, useState } from 'react';
import { remind } from '@/actions/money';
import type { State } from '@/lib/act';
import { Icon } from './icon';
/** Reminds by notice and by email, at most once a day for each tenant */
export function Remind({
  ids,
  label,
  small,
  look,
  plain,
}: {
  ids: string[];
  label: string;
  small?: boolean;
  look?: string;
  /** Only the words */
  plain?: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [said, setSaid] = useState<State>(null),
    sent = useRef(false);
  return (
    <div className="sender">
      <button
        type="button"
        className={'btn ' + (look ?? (small ? 's' : 'quiet'))}
        aria-busy={busy}
        disabled={!!said?.ok}
        onClick={async () => {
          if (sent.current) return;
          sent.current = true;
          setBusy(true);
          setSaid(await remind(ids).catch(() => ({ error: 'There is no connection. Please try again.' })));
          setBusy(false);
          sent.current = false;
        }}
      >
        {busy ? <i className="fill" /> : plain && !said?.ok ? null : <Icon name={said?.ok ? 'tick' : 'bell'} />}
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
