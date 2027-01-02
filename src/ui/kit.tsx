'use client';
import {
  createContext,
  useActionState,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from 'react';
import Link from '@/ui/link';
import { unstable_rethrow } from 'next/navigation';
import type { State } from '@/lib/act';
import { sendPapers } from '@/actions/money';
import { Icon } from './icon';
import { usePull } from './pull';

type Action = (s: State, f: FormData) => Promise<State>;
const Close = createContext<(() => void) | null>(null);

/** A form that says what is wrong under the button and keeps what was typed. Works before scripts load, too. */
export function Form({
  action,
  children,
  label,
  kind = '',
  done,
  className = '',
}: {
  action: Action;
  children?: ReactNode;
  label: string;
  kind?: '' | 'y' | 'quiet' | 'danger' | 'mini' | 's';
  done?: (s: State) => ReactNode;
  className?: string;
}) {
  // "run" serves a form sent before the scripts are there. After that "go" sends it, so that a dead line keeps the form open
  const [early, run] = useActionState(action, null),
    [late, setLate] = useState<State>(null),
    [busy, go] = useTransition(),
    state = late ?? early,
    close = useContext(Close),
    note = useRef<HTMLParagraphElement>(null),
    sent = useRef(false); // the screen is slower than a fast finger: this is not
  useEffect(() => {
    if (state?.ok && close) {
      const t = setTimeout(close, 700);
      return () => clearTimeout(t);
    }
    if (state?.error) note.current?.scrollIntoView({ block: 'nearest' });
  }, [state, close]);
  if (state?.ok && done) return <>{done(state)}</>;
  return (
    <form
      action={run}
      className={'form ' + className}
      onSubmit={(e) => {
        e.preventDefault();
        if (sent.current) return;
        sent.current = true;
        const f = new FormData(e.currentTarget);
        go(async () => {
          let s: State;
          try {
            s = await action(null, f);
          } catch (x) {
            unstable_rethrow(x);
            s = { error: 'There is no connection. Nothing is lost, please try again.' };
          } finally {
            sent.current = false;
          }
          go(() => setLate(s));
        });
      }}
    >
      {children}
      <button className={'btn ' + kind} aria-busy={busy}>
        {busy ? <i className="fill" /> : state?.ok ? <Icon name="tick" /> : null}
        <span>{busy ? 'One moment' : state?.ok && close ? 'Saved' : label}</span>
      </button>
      <p ref={note} className={state?.error ? 'bad' : 'good'} role={state?.error ? 'alert' : 'status'}>
        {state?.error ?? (state?.ok && !close ? state.ok : '')}
      </p>
    </form>
  );
}

/** A button that opens a sheet: from the bottom on a phone, in the middle on a computer */
export function Sheet({
  label,
  title,
  children,
  kind = 'quiet',
  icon,
  open: first = false,
  face,
}: {
  label: string;
  title: string;
  children: ReactNode;
  kind?: string;
  icon?: string;
  open?: boolean;
  /** What to press, when it is more than a word: a row in a list */
  face?: ReactNode;
}) {
  const box = useRef<HTMLDialogElement>(null),
    [open, setOpen] = useState(first),
    id = useId();
  usePull(box, () => setOpen(false), open);
  useEffect(() => {
    const d = box.current;
    if (open && d && !d.open) d.showModal();
    if (!open) d?.close();
  }, [open]);
  return (
    <>
      <button
        type="button"
        className={face ? 'row' : kind === 'linkbtn' ? 'linkbtn' : 'btn ' + kind}
        onClick={() => setOpen(true)}
      >
        {face ?? (
          <>
            {icon ? <Icon name={icon} /> : null}
            <span>{label}</span>
          </>
        )}
      </button>
      <dialog
        ref={box}
        className="sheet"
        aria-labelledby={id}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(false);
        }}
      >
        {open ? (
          <div className="sheet-in">
            <header className="grab">
              <h2 id={id}>{title}</h2>
              <button type="button" className="rb x" aria-label="Close" onClick={() => setOpen(false)}>
                <Icon name="close" />
              </button>
            </header>
            <Close value={() => setOpen(false)}>{children}</Close>
          </div>
        ) : null}
      </dialog>
    </>
  );
}

export function Field({
  label,
  hint,
  ...p
}: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      <input id={id} autoComplete="off" {...p} aria-describedby={hint ? id + 'h' : undefined} />
      {hint ? <small id={id + 'h'}>{hint}</small> : null}
    </div>
  );
}
export function Area({
  label,
  hint,
  ...p
}: { label: string; hint?: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} rows={3} {...p} />
      {hint ? <small>{hint}</small> : null}
    </div>
  );
}
export function Choice({ label, children, ...p }: { label: string } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      <select id={id} {...p}>
        {children}
      </select>
    </div>
  );
}
export const Money = (p: Parameters<typeof Field>[0]) => <Field inputMode="decimal" {...p} />;
export function Check({ label, ...p }: { label: ReactNode } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="tick">
      <input type="checkbox" {...p} />
      <span>{label}</span>
    </label>
  );
}
/** A list that goes to another page as soon as something is chosen */
export function Jump({
  label,
  value,
  options,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
}) {
  return (
    <select className="jump" aria-label={label} defaultValue={value} onChange={(e) => location.assign(e.target.value)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** Sends papers, five at a time, and says how far it is. A failed one does not stop the others. */
export function Send({
  kind,
  ids,
  label,
  quiet,
  now,
}: {
  kind: 'bill' | 'receipt';
  ids: string[];
  label: string;
  quiet?: boolean;
  now?: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [out, setOut] = useState(0),
    [said, setSaid] = useState<State>(null),
    begun = useRef(false),
    running = useRef(false);
  const go = async () => {
    if (running.current) return;
    running.current = true;
    setSaid(null);
    setOut(0);
    setBusy(true);
    let ok = 0,
      to = '',
      error = '';
    for (let i = 0; i < ids.length; i += 5) {
      const part = ids.slice(i, i + 5),
        r = await sendPapers(kind, part).catch(() => null);
      if (!r) {
        error = 'There is no connection. Please try the rest again.';
        break;
      }
      for (const x of r)
        if (x.error) error = x.error;
        else {
          ok++;
          to = x.to ?? '';
        }
      setOut(ok);
      if (error.startsWith('Too many')) break;
    }
    running.current = false;
    setBusy(false);
    setSaid(
      error
        ? { error: ids.length > 1 ? `${ok} of ${ids.length} sent. ${error}` : error }
        : { ok: ids.length > 1 ? `${ok} sent` : `Sent to ${to}` },
    );
  };
  useEffect(() => {
    if (!now || begun.current) return;
    begun.current = true;
    history.replaceState(null, '', location.pathname + '?new=1'); // loading the page again does not send it again
    void go();
  });
  const done = !!said?.ok;
  return (
    <div className="sender">
      <button
        type="button"
        className={'btn ' + (quiet ? 'quiet' : '')}
        aria-busy={busy}
        disabled={done && ids.length > 1}
        onClick={() => !busy && go()}
      >
        {busy ? <i className="fill" /> : <Icon name={done ? 'tick' : 'mail'} />}
        <span>{busy ? (ids.length > 1 ? `${out} of ${ids.length} sent` : 'Sending') : done ? 'Sent' : label}</span>
      </button>
      <p className={said?.error ? 'bad' : 'good'} role="status">
        {said?.error ?? said?.ok ?? ''}
      </p>
    </div>
  );
}
export function Print() {
  return (
    <button type="button" className="btn quiet noprint" onClick={() => print()}>
      <Icon name="print" />
      <span>Print</span>
    </button>
  );
}
export const Go = ({
  href,
  children,
  kind = '',
  icon,
  out,
}: {
  href: string;
  children: ReactNode;
  kind?: string;
  icon?: string;
  out?: boolean;
}) =>
  out ? (
    <a className={'btn ' + kind} href={href} target="_blank" rel="noopener noreferrer">
      {icon ? <Icon name={icon} /> : null}
      <span>{children}</span>
    </a>
  ) : (
    <Link className={'btn ' + kind} href={href}>
      {icon ? <Icon name={icon} /> : null}
      <span>{children}</span>
    </Link>
  );

/** Photos from a phone are huge. This makes them about 100 to 200 KB and drops the hidden details such as the location */
export async function shrink(f: File): Promise<Blob> {
  const i = await createImageBitmap(f),
    k = Math.min(1, 1400 / Math.max(i.width, i.height)),
    c = document.createElement('canvas');
  c.width = Math.round(i.width * k);
  c.height = Math.round(i.height * k);
  c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('photo'))), 'image/jpeg', 0.74));
}
/** A photo or a file. Photos are made small on the phone before they travel */
export function FilePick({
  name,
  label,
  pdf,
  hint,
  onName,
}: {
  name: string;
  label: string;
  pdf?: boolean;
  hint?: string;
  onName?: (n: string) => void;
}) {
  const [said, setSaid] = useState('');
  return (
    <label className="file">
      <Icon name={said && !said.startsWith('This') ? 'tick' : pdf ? 'plus' : 'camera'} />
      <span>
        {label}
        <small role="status">{said || hint}</small>
      </span>
      <input
        type="file"
        name={name}
        accept={pdf ? 'image/*,application/pdf' : 'image/*'}
        onChange={async (e) => {
          const box = e.currentTarget,
            f = box.files?.[0];
          if (!f) return setSaid('');
          try {
            if (f.type !== 'application/pdf') {
              const small = await shrink(f),
                t = new DataTransfer();
              t.items.add(new File([small], 'photo.jpg', { type: 'image/jpeg' }));
              box.files = t.files;
            } else if (f.size > 4e6) throw new Error('big');
            setSaid(f.name);
            onName?.(f.name.replace(/\.[a-z0-9]+$/i, ''));
          } catch {
            box.value = '';
            setSaid('This file does not work. Choose a photo, or a PDF up to 4 MB.');
          }
        }}
      />
    </label>
  );
}
/** A line in a list: goes somewhere, or only says something */
export function Row({
  href,
  icon,
  plate,
  title,
  sub,
  end,
  gone,
  tone,
}: {
  href?: string;
  icon?: string;
  plate?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  end?: ReactNode;
  gone?: boolean;
  tone?: 'ok' | 'part' | 'late';
}) {
  const inside = (
    <>
      {plate ??
        (icon ? (
          <i className={'pic ' + (tone ?? '')}>
            <Icon name={icon} />
          </i>
        ) : null)}
      <span>
        <strong>{title}</strong>
        {sub ? <small>{sub}</small> : null}
      </span>
      {end != null ? <b className="num">{end}</b> : null}
      {href ? <Icon name="right" /> : null}
    </>
  );
  const c = 'row' + (gone ? ' gone' : '');
  return href ? (
    <Link className={c} href={href}>
      {inside}
    </Link>
  ) : (
    <div className={c}>{inside}</div>
  );
}
