import type { ReactNode } from 'react';

/** red: nothing came and it is late. part: some of it came. ok: all of it came. soon: not due yet */
export type Tone = 'red' | 'part' | 'ok' | 'soon';
/** What is open for one home: the month, the amount, how it stands, and one thing to press */
export const Due = ({
  tone,
  top,
  amount,
  words,
  pill,
  warn,
  children,
}: {
  tone: Tone;
  top: string;
  amount?: string;
  words?: string;
  pill: string;
  /** Long overdue: what may happen, and what to do now */
  warn?: ReactNode;
  children?: ReactNode;
}) => (
  <section className={'sumcard ' + tone}>
    <p>{top}</p>
    <p className="sum num">
      {amount ? (
        <>
          <small>KSh</small> {amount}
        </>
      ) : (
        words
      )}
    </p>
    <div className="foot">
      <span className="pill">{pill}</span>
      {children}
    </div>
    {warn ? (
      <div className="letter" role="alert">
        {warn}
      </div>
    ) : null}
  </section>
);
