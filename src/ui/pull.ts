'use client';
import { useEffect, type RefObject } from 'react';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** A sheet can be pulled down with the finger. It stays under the finger, resists upwards, and a flick throws it out */
export function usePull(box: RefObject<HTMLDialogElement | null>, close: () => void, on = true) {
  useEffect(() => {
    const el = box.current;
    if (!el || !on) return;
    let id = -1,
      from = 0,
      y = 0,
      held = false,
      last: [number, number][] = [];
    const put = (v: number) => (el.style.transform = v ? `translateY(${v}px)` : ''),
      down = (e: PointerEvent) => {
        const t = e.target as Element;
        if (e.pointerType === 'mouse' || innerWidth > 600 || !t.closest('.grab') || t.closest('button, a, input'))
          return;
        id = e.pointerId;
        from = e.clientY;
        held = false;
        last = [[e.timeStamp, e.clientY]];
      },
      move = (e: PointerEvent) => {
        if (e.pointerId !== id) return;
        const d = e.clientY - from;
        if (!held) {
          if (Math.abs(d) < 6) return;
          held = true;
          el.setPointerCapture(id);
          for (const a of el.getAnimations()) a.cancel();
        }
        y = d > 0 ? d : (d * 0.55 * 200) / (200 - d * 0.55); // upwards it only gives a little
        put(y);
        last = [...last.slice(-5), [e.timeStamp, e.clientY]];
      },
      up = (e: PointerEvent) => {
        if (e.pointerId !== id) return;
        id = -1;
        if (!held) return;
        const [t0, y0] = last[0],
          speed = ((e.clientY - y0) / Math.max(1, e.timeStamp - t0)) * 1000, // px a second
          lands = y + (speed / 1000) * (0.99 / 0.01), // where it would come to rest by itself
          high = el.offsetHeight;
        if (e.type === 'pointerup' && lands > high * 0.45) {
          const ms = calm() ? 1 : Math.min(260, Math.max(120, ((high - y) / Math.max(speed, 900)) * 1000));
          el.animate([{ transform: `translateY(${y}px)` }, { transform: `translateY(${high + 40}px)` }], {
            duration: ms,
            easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
            fill: 'forwards',
          }).onfinish = () => {
            close();
            put(0);
          };
        } else {
          el.animate([{ transform: `translateY(${y}px)` }, { transform: 'none' }], {
            duration: calm() ? 1 : 420,
            easing: getComputedStyle(el).getPropertyValue('--spring') || 'ease-out',
          });
          put(0);
        }
      };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
  });
}
