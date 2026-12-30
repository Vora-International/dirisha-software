'use client';
import { useEffect, useId, useState } from 'react';
import { cents, mon, shown, type Chart as C } from '@/lib/report';

const short = (n: number, as: C['as']) => {
  const a = Math.abs(n);
  return as === '%'
    ? `${Math.round(n)}%`
    : a >= 1e6
      ? `${+(n / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M`
      : a >= 1e4
        ? `${Math.round(n / 1e3)}k`
        : a >= 1e3
          ? `${+(n / 1e3).toFixed(1)}k`
          : `${+n.toFixed(a < 10 ? 1 : 0)}`;
};
const isMonth = (l: string) => /^20\d\d-\d\d$/.test(l),
  name = (l: string) => (isMonth(l) ? mon(l) : l);
/** A round top for the axis, so that its lines read 0, 500k, 1M and not 0, 437k, 874k */
const top = (n: number) => {
  if (n <= 0) return 4;
  const p = 10 ** Math.floor(Math.log10(n / 2));
  return ([1, 2, 2.5, 5, 10].map((x) => x * p).find((s) => s * 4 >= n) ?? n / 4) * 4;
};
/** How wide the chart is now. A chart without numbers is only a sentence, so there may be nothing to measure */
function useWidth() {
  const [box, ref] = useState<HTMLDivElement | null>(null),
    [w, setW] = useState(560);
  useEffect(() => {
    if (!box) return;
    const o = new ResizeObserver(([e]) => setW(Math.max(200, Math.round(e.contentRect.width))));
    o.observe(box);
    return () => o.disconnect();
  }, [box]);
  return [ref, w] as const;
}
export function Chart({ c, title }: { c: C; title: string }) {
  const [ref, w] = useWidth(),
    [at, setAt] = useState<number | null>(null),
    id = useId(),
    val = (v: number) => (c.as === '$' ? 'KSh ' : '') + shown(cents(v), c.as);
  const all = c.labels.map((_, i) => c.series.reduce((a, s) => a + (s.values[i] ?? 0), 0));
  if (!c.labels.length || !(c.type === 'donut' ? c.series.some((s) => s.values[0]) : all.some(Boolean)))
    return <p className="none">Nothing in these months yet.</p>;
  const say = `${title}: ${c.type === 'donut' ? c.series.map((s) => `${s.name} ${val(s.values[0])}`).join(', ') : c.labels.map((l, i) => `${name(l)} ${val(all[i])}`).join(', ')}`;
  const over = (i: number) => ({
    onPointerEnter: () => setAt(i),
    onPointerDown: () => setAt(i),
    onPointerLeave: () => setAt(null),
  });

  if (c.type === 'donut') {
    const sum = c.series.reduce((a, s) => a + s.values[0], 0);
    let a = 0;
    const R = 42,
      L = 2 * Math.PI * R;
    return (
      <div className="chart donut" ref={ref}>
        <svg viewBox="0 0 100 100" role="img" aria-label={say}>
          {c.series.map((s, i) => {
            const part = (s.values[0] / sum) * L,
              from = a;
            a += part;
            return part > 0 ? (
              <circle
                key={s.name}
                className={'s-' + s.tone}
                cx="50"
                cy="50"
                r={R}
                fill="none"
                strokeWidth={at === i ? 17 : 14}
                strokeDasharray={`${Math.max(0.5, part - (c.series.length > 1 ? 1.4 : 0))} ${L}`}
                strokeDashoffset={-from}
                transform="rotate(-90 50 50)"
                {...over(i)}
              />
            ) : null;
          })}
        </svg>
        <div className="legend">
          {c.series.map((s, i) => (
            <span key={s.name} {...over(i)}>
              <i className={'b-' + s.tone} />
              {s.name}
              <b className="num">{at === i ? val(s.values[0]) : `${Math.round((s.values[0] / sum) * 100)}%`}</b>
            </span>
          ))}
        </div>
      </div>
    );
  }

  const legend = (
    <div className="legend" aria-hidden="true">
      {at != null ? (
        <b>{isMonth(c.labels[at]) ? `${mon(c.labels[at])} ${c.labels[at].slice(0, 4)}` : c.labels[at]}</b>
      ) : null}
      {c.series.length > 1 || at != null
        ? c.series.map((s) => (
            <span key={s.name}>
              <i className={'b-' + s.tone} />
              {s.name} {at != null ? <b className="num">{val(s.values[at] ?? 0)}</b> : null}
            </span>
          ))
        : null}
    </div>
  );
  if (c.type === 'rows') {
    const H = 46,
      max = Math.max(...all, 1);
    return (
      <div className="chart" ref={ref}>
        <svg
          width={w}
          height={c.labels.length * H}
          viewBox={`0 0 ${w} ${c.labels.length * H}`}
          role="img"
          aria-label={say}
        >
          {c.labels.map((l, i) => {
            let x = 0;
            return (
              <g key={l + i} data-dim={at != null && at !== i ? '' : undefined} {...over(i)}>
                <text x="0" y={i * H + 14}>
                  {l.length > w / 9 ? l.slice(0, Math.floor(w / 9)) + '…' : l}
                </text>
                <text className="v" x={w} y={i * H + 14} textAnchor="end">
                  {shown(c.as === '$' ? Math.round(all[i]) : cents(all[i]), c.as)}
                </text>
                {c.series.map((s) => {
                  const b = (Math.max(0, s.values[i]) / max) * w,
                    from = x;
                  x += b;
                  return b > 0 ? (
                    <rect
                      key={s.name}
                      className={'f-' + s.tone}
                      x={from}
                      y={i * H + 21}
                      width={Math.max(2, b - (x < w - 1 && c.series.length > 1 ? 2 : 0))}
                      height="12"
                      rx="3"
                    />
                  ) : null;
                })}
                <rect className="hit" x="0" y={i * H} width={w} height={H} />
              </g>
            );
          })}
        </svg>
        {legend}
      </div>
    );
  }
  const h = 236,
    max = top(Math.max(...(c.type === 'line' ? c.series.flatMap((s) => s.values) : all))),
    cap = c.as === '%' ? Math.min(100, max) : max,
    left = 46,
    low = h - 26,
    high = 24,
    y = (v: number) => low - (Math.max(0, v) / cap) * (low - high),
    step = (w - left) / c.labels.length,
    x = (i: number) => left + step * (i + 0.5),
    every = Math.ceil(c.labels.length / Math.max(1, Math.floor((w - left) / (c.labels.every(isMonth) ? 34 : 84)))),
    bar = Math.min(58, step * 0.68);
  return (
    <div className="chart" ref={ref}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={say} aria-describedby={id}>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line className="grid" x1={left} x2={w} y1={y((cap / 4) * i)} y2={y((cap / 4) * i)} />
            <text x={left - 8} y={y((cap / 4) * i) + 4} textAnchor="end">
              {short((cap / 4) * i, c.as)}
            </text>
          </g>
        ))}
        {c.type === 'bars'
          ? c.labels.map((l, i) => {
              let up = 0;
              return (
                <g key={l + i} data-dim={at != null && at !== i ? '' : undefined}>
                  {c.series.map((s) => {
                    const v = Math.max(0, s.values[i] ?? 0),
                      from = up;
                    up += v;
                    const height = y(from) - y(up);
                    return height > 0 ? (
                      <rect
                        key={s.name}
                        className={'f-' + s.tone}
                        x={x(i) - bar / 2}
                        y={y(up)}
                        width={bar}
                        height={height}
                        rx={Math.min(5, height / 2)}
                      />
                    ) : null;
                  })}
                  {bar > 26 && all[i] ? (
                    <text className="v" x={x(i)} y={y(all[i]) - 7} textAnchor="middle">
                      {short(c.series[0].name === 'Collected' ? c.series[0].values[i] : all[i], c.as)}
                    </text>
                  ) : null}
                </g>
              );
            })
          : c.series.map((s) => (
              <g key={s.name}>
                <path
                  className={'ln s-' + s.tone}
                  d={s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')}
                />
                {s.values.map((v, i) =>
                  at === i || s.values.length === 1 ? (
                    <circle key={i} className={'f-' + s.tone} cx={x(i)} cy={y(v)} r="5" />
                  ) : null,
                )}
              </g>
            ))}
        {c.labels.map((l, i) => (
          <g key={l + i}>
            {i % every === 0 ? (
              <text x={x(i)} y={h - 6} textAnchor="middle">
                {name(l).slice(0, 14)}
              </text>
            ) : null}
            <rect className="hit" x={x(i) - step / 2} y="0" width={step} height={h} {...over(i)} />
          </g>
        ))}
      </svg>
      <p id={id} className="hide">
        The table shows the same numbers.
      </p>
      {legend}
    </div>
  );
}
