'use client';
import { useEffect, useRef } from 'react';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const Scene = ({ label, under }: { label?: string; under?: string }) => (
  <div className="sc" aria-hidden="true">
    <div className="wall">
      <div className="frame">
        <div className="hole">
          <div className="room" />
        </div>
        <div className="leaf">
          <i className="lockplate" />
          <i className="lever" />
          <i className="shade" />
        </div>
      </div>
      <i className="spill" />
      {label ? (
        <b className="no">
          {label}
          <small>{under}</small>
        </b>
      ) : null}
    </div>
  </div>
);
// A heavy door: a push starts it, friction slows it, the stop gives a small knock back
const SWING = (() => {
  let a = 0,
    w = 0;
  const o: number[] = [];
  for (let t = 0; t < 1.5; t += 1 / 120) {
    w += ((t < 0.34 ? 640 : 0) - (a > 66 ? 3.4 : 1.05) * w) / 120;
    a += w / 120;
    if (a > 78) {
      a = 78;
      w *= -0.2;
    }
    o.push(a);
  }
  return o.filter((_, i) => i % 4 === 0);
})();
function open(el: HTMLElement, then: () => void) {
  const $ = (s: string) => el.querySelector<HTMLElement>(s)!;
  if (calm()) {
    $('.leaf').style.transform = 'rotateY(78deg)';
    return then();
  }
  const go = (s: string, k: Keyframe[], o: KeyframeAnimationOptions) => $(s).animate(k, { fill: 'forwards', ...o }),
    slow = { duration: 1500, delay: 190 };
  go(
    '.lever',
    [
      { transform: 'rotate(0)' },
      { transform: 'rotate(24deg)', offset: 0.45 },
      { transform: 'rotate(24deg)', offset: 0.7 },
      { transform: 'rotate(0)' },
    ],
    { duration: 520, easing: 'ease-out' },
  );
  go(
    '.leaf',
    SWING.map((a) => ({ transform: `rotateY(${a.toFixed(2)}deg)` })),
    slow,
  );
  go(
    '.shade',
    SWING.map((a) => ({ opacity: Math.sin((a * Math.PI) / 180) * 0.62 })),
    slow,
  );
  go(
    '.spill',
    SWING.map((a) => ({ opacity: (a / 78) * 0.85, transform: `scaleX(${0.25 + (a / 78) * 0.75})` })),
    slow,
  );
  go('.room', [{ transform: 'scale(1.12)' }, { transform: 'none' }], { ...slow, easing: 'cubic-bezier(.2,.7,.2,1)' });
  setTimeout(then, 820);
}
/** Knock on a home: the door opens and says in short who lives there */
export function Knock({
  label,
  under,
  children,
  close,
}: {
  label: string;
  under: string;
  children: React.ReactNode;
  close: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null),
    inner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const d = box.current!;
    if (!d.open) d.showModal();
    const t = setTimeout(() => open(inner.current!, () => inner.current?.classList.add('ready')), calm() ? 0 : 240);
    return () => clearTimeout(t);
  }, []);
  return (
    <dialog
      ref={box}
      className="sheet"
      aria-label={`Home ${label}`}
      onClose={close}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div className="knock" ref={inner}>
        <Scene label={label} under={under} />
        <button type="button" className="rb kx" aria-label="Close" onClick={close}>
          <svg
            className="ico"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <div className="brief">{children}</div>
      </div>
    </dialog>
  );
}
