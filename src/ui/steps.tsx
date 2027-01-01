'use client';
import { Children, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Icon } from './icon';
import { Form } from './kit';

/** A long form, a few questions at a time. Nothing is sent before the last step, and going back keeps every answer */
export function Steps({
  action,
  label,
  children,
}: {
  action: Parameters<typeof Form>[0]['action'];
  label: string;
  children: ReactNode;
}) {
  const all = Children.toArray(children),
    [at, setAt] = useState(0),
    box = useRef<HTMLDivElement>(null),
    last = at === all.length - 1;
  const to = (n: number) => {
    setAt(n);
    requestAnimationFrame(() => {
      scrollTo({ top: 0 });
      box.current?.querySelector<HTMLElement>('.step:not([hidden]) h2')?.focus({ preventScroll: true });
    });
  };
  const next = () => {
    const wrong = [
      ...box.current!.querySelectorAll<HTMLInputElement>('.step:not([hidden]) :is(input, select, textarea)'),
    ].find((e) => !e.checkValidity());
    if (wrong) return void wrong.reportValidity();
    to(at + 1);
  };
  return (
    <div
      ref={box}
      className={'wiz' + (last ? ' end' : '')}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key === 'Enter' && !last && e.target instanceof HTMLInputElement) {
          e.preventDefault();
          next();
        }
      }}
    >
      <Form action={action} label={label} kind="y">
        {all.map((x, i) => (
          <div className="step" key={i} hidden={i !== at}>
            <p className="soft at">
              {i + 1} of {all.length}
            </p>
            {x}
          </div>
        ))}
        {last ? null : (
          <button type="button" className="btn y on" onClick={next}>
            Next
          </button>
        )}
      </Form>
      {at ? (
        <button type="button" className="linkbtn" onClick={() => to(at - 1)}>
          <Icon name="left" />
          Back a step
        </button>
      ) : null}
    </div>
  );
}
