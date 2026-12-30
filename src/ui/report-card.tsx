'use client';
import { useEffect, useRef, useState } from 'react';
import Link from '@/ui/link';
import { shown, toSheet, type Card, type Table } from '@/lib/report';
import type { Cell } from '@/lib/xlsx';
import type { State } from '@/lib/types';
import { Chart } from './chart';
import { Icon } from './icon';
import { Tag } from './plate';

export function download(name: string, data: BlobPart, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name.replace(/[^\p{L}\d ._-]+/gu, ' ').trim();
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
export const EXCEL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** A small menu that closes when you tap beside it or press Escape */
function Menu({ label, icon, children }: { label: string; icon: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false),
    box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => !box.current?.contains(e.target as Node) && setOpen(false),
      key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    addEventListener('pointerdown', out);
    addEventListener('keydown', key);
    return () => {
      removeEventListener('pointerdown', out);
      removeEventListener('keydown', key);
    };
  }, [open]);
  return (
    <div className="menu" ref={box} onClick={(e) => (e.target as HTMLElement).closest('.menu > div') && setOpen(false)}>
      <button type="button" className="ib" aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name={icon} />
      </button>
      {open ? <div>{children}</div> : null}
    </div>
  );
}

const FIRST = 25;
function Grid({ t, title, onGo }: { t: Table; title: string; onGo?: (go: string) => void }) {
  const [sort, setSort] = useState<{ i: number; up: boolean } | null>(null),
    [all, setAll] = useState(false);
  const right = (i: number) => ['n', '$', '%'].includes(t.cols[i].as);
  const rows = sort
    ? t.rows.toSorted((a, b) => {
        const x = a.c[sort.i],
          y = b.c[sort.i];
        if (x == null || x === '') return 1;
        if (y == null || y === '') return -1;
        return (
          (typeof x === 'number' && typeof y === 'number'
            ? x - y
            : String(x).localeCompare(String(y), 'en', { numeric: true })) * (sort.up ? 1 : -1)
        );
      })
    : t.rows;
  const cell = (v: Cell, i: number) => (t.cols[i].as === 's' ? <Tag state={v as State} /> : shown(v, t.cols[i].as));
  if (!t.rows.length) return <p className="none">Nothing to show here.</p>;
  return (
    <>
      <div className="scroll" tabIndex={0} role="region" aria-label={title}>
        <table>
          <thead>
            <tr>
              {t.cols.map((c, i) => (
                <th
                  key={i}
                  className={right(i) ? 'r' : ''}
                  aria-sort={sort?.i === i ? (sort.up ? 'ascending' : 'descending') : undefined}
                >
                  <button type="button" onClick={() => setSort({ i, up: sort?.i === i ? !sort.up : !right(i) })}>
                    {c.name}
                    {sort?.i === i ? (sort.up ? ' ↑' : ' ↓') : ''}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, all ? undefined : FIRST).map((r, k) => (
              <tr key={k}>
                {r.c.map((v, i) => (
                  <td
                    key={i}
                    className={`${right(i) ? 'r' : ''} ${t.cols[i].tone && Number(v) ? (t.cols[i].tone === 'grn' ? 'grn' : 'redt') : ''} ${t.cols[i].name === 'Report' ? 'wrap' : ''}`}
                  >
                    {i === 0 && r.go ? (
                      r.go.startsWith('/') ? (
                        <Link href={r.go}>{cell(v, i)}</Link>
                      ) : (
                        <button type="button" onClick={() => onGo?.(r.go!)}>
                          {cell(v, i)}
                        </button>
                      )
                    ) : (
                      cell(v, i)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {t.foot ? (
            <tfoot>
              <tr>
                {t.foot.map((v, i) => (
                  <td key={i} className={right(i) ? 'r' : ''}>
                    {v === '' ? '' : i ? shown(v, t.cols[i].as) : v}
                  </td>
                ))}
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
      {t.rows.length > FIRST ? (
        <button type="button" className="btn s more noprint" onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${t.rows.length}`}
        </button>
      ) : null}
    </>
  );
}

/** One question and its answer: as a chart or as a table, to look at or to take along */
export function ReportCard({
  card,
  name,
  extra,
  onGo,
}: {
  card: Card;
  name: string;
  extra?: React.ReactNode;
  onGo?: (go: string) => void;
}) {
  const [table, setTable] = useState(!card.chart);
  const save = async (kind: 'xlsx' | 'csv') => {
    const x = await import('@/lib/xlsx'),
      s = toSheet(card.title, card.table!);
    if (kind === 'xlsx') download(`${name} ${card.title}.xlsx`, x.xlsx([s]), EXCEL);
    else download(`${name} ${card.title}.csv`, x.csv(s), 'text/csv;charset=utf-8');
  };
  return (
    <section className={'card rcard ' + (card.wide ? 'wide' : '')}>
      <header>
        <h2>{card.title}</h2>
        {extra}
        {card.chart && card.table ? (
          <button
            type="button"
            className="ib noprint"
            aria-pressed={table}
            aria-label="Show as a table"
            onClick={() => setTable(!table)}
          >
            <Icon name={table ? 'chart' : 'table'} />
          </button>
        ) : null}
        {card.table?.rows.length ? (
          <Menu label={`Save ${card.title}`} icon="save">
            <button type="button" onClick={() => void save('xlsx')}>
              <Icon name="file" />
              Excel file
            </button>
            <button type="button" onClick={() => void save('csv')}>
              <Icon name="table" />
              CSV file
            </button>
          </Menu>
        ) : null}
      </header>
      {card.note ? <p className="note">{card.note}</p> : null}
      {table && card.table ? (
        <Grid t={card.table} title={card.title} onGo={onGo} />
      ) : card.chart ? (
        <Chart c={card.chart} title={card.title} />
      ) : null}
    </section>
  );
}
