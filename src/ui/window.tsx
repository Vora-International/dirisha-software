'use client';
import { useEffect, useRef } from 'react';
import type { State } from '@/lib/types';
import { Icon } from './icon';
import { usePull } from './pull';

/** One window from close by. Its light is on when the rent is in */
export function Window({
  label,
  state,
  children,
  close,
}: {
  label: string;
  state: State;
  children: React.ReactNode;
  close: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  usePull(box, close);
  useEffect(() => {
    const d = box.current!;
    if (!d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={box}
      className="sheet"
      aria-label={`Home ${label}`}
      onClose={close}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div className="near">
        <div className={'pane grab ' + state} aria-hidden="true" />
        <button type="button" className="rb kx" aria-label="Close" onClick={close}>
          <Icon name="close" />
        </button>
        {children}
      </div>
    </dialog>
  );
}
