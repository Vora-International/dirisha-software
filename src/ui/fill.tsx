'use client';
import { useRef, useState } from 'react';
import { door, readFile, readPeople, type Person } from '@/lib/people';
import { num } from '@/lib/format';
import { Icon } from './icon';

const WHY: Record<string, string> = {
  old: 'This is an old Excel file. Open it, choose Save as, and pick .xlsx.',
  big: 'This file is too big. Keep only the sheet with your tenants.',
  kind: 'This is not a list. Use Excel, Google Sheets (as .xlsx or .csv), or paste the text.',
};
/** Fills in the homes on this page from a list the landlord has already. Nothing is saved until they press Save */
export function Fill({ homes }: { homes: { id: string; label: string }[] }) {
  const box = useRef<HTMLDetailsElement>(null),
    [text, setText] = useState(''),
    [said, setSaid] = useState<{ n: number; lost: Person[]; twice: string[] } | null>(null),
    [bad, setBad] = useState('');
  const use = (src: string | unknown[][]) => {
    const form = box.current?.closest('form'),
      list = readPeople(
        src,
        homes.map((h) => h.label),
      ),
      taken = new Set<string>(),
      lost: Person[] = [],
      twice: string[] = [];
    if (!form) return;
    setBad('');
    let n = 0;
    for (const p of list) {
      if (!p.who) continue;
      const h = homes.find((x) => door(x.label) === door(p.unit));
      if (!h) lost.push(p);
      else if (taken.has(h.id)) twice.push(h.label);
      else {
        taken.add(h.id);
        const put = (k: string, v: string | number) => {
          const e = form.elements.namedItem(`${k}:${h.id}`);
          if (v && e instanceof HTMLInputElement) e.value = String(v);
        };
        put('name', p.who);
        put('phone', p.tel);
        put('email', p.email);
        put('rent', p.rent ? num(p.rent) : '');
        n++;
      }
    }
    if (!n && !lost.length) return (setSaid(null), setBad('No names were found. Put one tenant on each line.'));
    setSaid({ n, lost, twice });
    if (n) form.querySelector('fieldset')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  const open = async (f?: File) => {
    if (!f) return;
    try {
      use(await readFile(f));
    } catch (e) {
      setSaid(null);
      setBad(WHY[e instanceof Error ? e.message : ''] ?? WHY.kind);
    }
  };
  return (
    <details className="card fill" ref={box}>
      <summary>
        <span>
          <strong>Have a list already?</strong>
          <small>Paste it, or open your Excel file</small>
        </span>
        <Icon name="down" />
      </summary>
      <textarea
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Paste your list"
        placeholder={'A1 Mary Wanjiku 0712 345 678 18,000\nA2 John Otieno 0722 111 222 18,000'}
      />
      <div className="btns">
        <label className="btn quiet">
          <Icon name="table" />
          Open Excel
          <input
            type="file"
            className="hide"
            accept=".xlsx,.xlsm,.ods,.csv,.tsv,.txt"
            onChange={(e) => {
              open(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        <button type="button" className="btn" disabled={!text.trim()} onClick={() => use(text)}>
          Use this list
        </button>
      </div>
      {bad ? (
        <p className="bad" role="alert">
          {bad}
        </p>
      ) : null}
      {said ? (
        <div role="status">
          <p className={said.n ? 'good' : 'bad'}>
            {said.n
              ? `${said.n} ${said.n === 1 ? 'tenant is' : 'tenants are'} filled in below. Check them, then save.`
              : 'None of these homes is free here.'}
          </p>
          {said.twice.length ? <p>Two people for {said.twice.join(', ')}. The first one was used.</p> : null}
          {said.lost.length ? (
            <p>
              No free home for:{' '}
              {said.lost
                .slice(0, 12)
                .map((p) => (p.unit ? `${p.who} (${p.unit})` : p.who))
                .join(', ')}
              {said.lost.length > 12 ? ` and ${said.lost.length - 12} more` : ''}.
            </p>
          ) : null}
        </div>
      ) : null}
    </details>
  );
}
