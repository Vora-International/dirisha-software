'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MONTHS, num } from '@/lib/format';
import type { Chart as C } from '@/lib/report';
import { Chart } from './chart';
import { Split } from './plate';

/** The rolling number. Each digit is a small wheel, turned by the ones to its right, like on a meter */
function roll(e: HTMLElement, v: number, max: number) {
  const n = String(Math.max(1, Math.round(max))).length;
  if (e.dataset.n !== String(n)) {
    e.dataset.n = String(n);
    e.replaceChildren(
      ...Array.from({ length: n }, (_, i) => {
        const s = document.createElement('s'),
          u = document.createElement('u');
        for (const d of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0]) {
          const x = document.createElement('span');
          x.textContent = String(d);
          u.append(x);
        }
        s.append(u);
        if ((n - 1 - i) % 3 || i === n - 1) return [s];
        const b = document.createElement('b');
        b.textContent = ',';
        return [s, b];
      }).flat(),
    );
  }
  const w = e.querySelectorAll<HTMLElement>('u');
  for (let k = 0; k < n; k++) {
    const p = 10 ** k,
      low = k ? (v % p) / p : 0,
      d = Math.floor(v / p) % 10,
      f = k ? Math.max(0, (low - 0.9) * 10) : v % 1;
    w[n - 1 - k].style.transform = `translateY(${(-(d + f) / 11) * 100}%)`;
    w[n - 1 - k].parentElement!.classList.toggle('z', v < p && k > 0);
  }
  e.querySelectorAll('b').forEach((b, i, a) => b.classList.toggle('z', v < 10 ** (3 * (a.length - i))));
}
const dayName = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1].slice(0, 3)}`;

/** Money coming in for the month: the line draws itself and the number rolls with it. Slide along it to see any day */
export function Money({
  month,
  billed,
  got,
  not,
  late,
  days,
  six,
}: {
  month: string;
  billed: number;
  got: number;
  not: number;
  late: number;
  days: [string, number][];
  six: C;
}) {
  const [view, setView] = useState<'day' | 'mon'>('day'),
    [said, setSaid] = useState(''),
    reel = useRef<HTMLDivElement>(null),
    flow = useRef<HTMLDivElement>(null),
    begun = useRef(false);
  const usual = `${billed ? Math.round((got / billed) * 100) : 0}% of ${num(Math.round(billed))}`,
    n = days.length,
    X = (i: number) => (i / Math.max(1, n - 1)) * 600,
    Y = (v: number) => 160 - (v / Math.max(billed, got, 1)) * 142;
  const line = useMemo(() => {
    let d = `M0 ${Y(days[0]?.[1] ?? 0)}`;
    for (let i = 1; i < n; i++) {
      const m = (X(i - 1) + X(i)) / 2;
      d += `C${m} ${Y(days[i - 1][1])} ${m} ${Y(days[i][1])} ${X(i)} ${Y(days[i][1])}`;
    }
    return d;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, billed, got]);
  useEffect(() => {
    const e = reel.current!,
      f = flow.current;
    const path = f?.querySelector<SVGPathElement>('.ln'),
      fill = f?.querySelector<SVGPathElement>('.under'),
      dot = f?.querySelector<HTMLElement>('.dot'),
      goal = f?.querySelector<HTMLElement>('.goal');
    if (goal) goal.style.top = `${(Y(billed) / 170) * 100}%`;
    const at = (x: number) => {
      if (!path || !fill || !dot) return 0;
      const len = path.getTotalLength();
      let lo = 0,
        hi = len;
      for (let i = 0; i < 14; i++) {
        const m = (lo + hi) / 2;
        if (path.getPointAtLength(m).x < x) lo = m;
        else hi = m;
      }
      const p = path.getPointAtLength(lo);
      path.style.clipPath = fill.style.clipPath = `inset(-20px ${100 - x / 6}% -20px 0)`;
      dot.style.left = `${x / 6}%`;
      dot.style.top = `${(p.y / 170) * 100}%`;
      return ((160 - p.y) / 142) * Math.max(billed, got, 1);
    };
    if (begun.current || !path || !got || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      at(600);
      roll(e, got, got);
      begun.current = true;
      return;
    }
    let id = 0;
    const t0 = performance.now(),
      tick = (t: number) => {
        const p = Math.min(1, (t - t0) / 1900),
          v = at(600 * (1 - (1 - p) ** 3));
        roll(e, p < 1 ? v : got, got);
        if (p < 1) id = requestAnimationFrame(tick);
        else begun.current = true;
      };
    roll(e, 0, got);
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, got, billed, line]);
  const slide = (e: React.PointerEvent) => {
    if (!n) return;
    begun.current = true;
    const q = flow.current!.getBoundingClientRect(),
      i = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - q.left) / q.width) * (n - 1)))),
      dot = flow.current!.querySelector<HTMLElement>('.dot')!;
    dot.style.left = `${X(i) / 6}%`;
    dot.style.top = `${(Y(days[i][1]) / 170) * 100}%`;
    roll(reel.current!, days[i][1], got);
    setSaid(`By ${dayName(days[i][0])}`);
  };
  const leave = () => {
    const dot = flow.current?.querySelector<HTMLElement>('.dot');
    if (dot) {
      dot.style.left = '100%';
      dot.style.top = `${(Y(got) / 170) * 100}%`;
    }
    roll(reel.current!, got, got);
    setSaid('');
  };
  const marks = n > 1 ? [0, 1, 2, 3].map((i) => days[Math.round((i / 3) * (n - 1))][0]) : [];
  return (
    <section className="card money">
      <div className="hh">
        <small>Collected for {month.split(' ')[0]}</small>
        <div className="seg" role="group" aria-label="Show">
          <button type="button" aria-pressed={view === 'day'} onClick={() => setView('day')}>
            Days
          </button>
          <button type="button" aria-pressed={view === 'mon'} onClick={() => setView('mon')}>
            Months
          </button>
        </div>
      </div>
      <div className="hn">
        <sup>KSh</sup>
        <div className="reel" ref={reel} aria-hidden="true" />
        <span className="hide">{num(got)}</span>
      </div>
      <p className="num">{said || usual}</p>
      {view === 'mon' ? (
        <Chart c={six} title="Collected each month" />
      ) : (
        <div
          className="flow"
          ref={flow}
          onPointerMove={slide}
          onPointerDown={slide}
          onPointerLeave={leave}
          onPointerCancel={leave}
        >
          <svg viewBox="0 0 600 170" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="under" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--grn)" stopOpacity=".26" />
                <stop offset="1" stopColor="var(--grn)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path className="under" fill="url(#under)" d={line + 'L600 170L0 170Z'} />
            <path
              className="ln s-grn"
              fill="none"
              strokeWidth="3.5"
              vectorEffect="non-scaling-stroke"
              strokeLinecap="round"
              d={line}
            />
          </svg>
          <i className="goal">
            <small>All bills</small>
          </i>
          <i className="dot" />
          <div className="dx">
            {marks.map((d, i) => (
              <small key={i}>{dayName(d)}</small>
            ))}
          </div>
        </div>
      )}
      <Split got={got} not={not} late={late} />
      <span className="tri3">
        <span>
          <small>Collected</small>
          <b className="num grn">{num(Math.round(got))}</b>
        </span>
        <span>
          <small>Not yet</small>
          <b className={'num ' + (not ? 'redt' : '')}>{num(Math.round(not))}</b>
        </span>
        <span>
          <small>Late</small>
          <b className="num red">{num(Math.round(late))}</b>
        </span>
      </span>
    </section>
  );
}
