'use client';
import { useState, useTransition } from 'react';
import { dropTwoStep, endTwoStep, startTwoStep } from '@/actions/door';
import { Icon } from './icon';
import { Form, Sheet } from './kit';

const Code = () => (
  <input
    className="code num"
    name="code"
    inputMode="numeric"
    autoComplete="one-time-code"
    aria-label="Code"
    placeholder="000000"
    maxLength={7}
    required
  />
);
function On() {
  const [got, setGot] = useState<Awaited<ReturnType<typeof startTwoStep>> | null>(null),
    [busy, go] = useTransition();
  if (!got || 'error' in got)
    return (
      <div className="form">
        <p>
          After your password, Dirisha asks for a code from your phone. A stolen password alone opens nothing. You need
          a free app such as Google Authenticator.
        </p>
        {got ? (
          <p className="bad" role="alert">
            {got.error}
          </p>
        ) : null}
        <button
          type="button"
          className="btn y"
          disabled={busy}
          onClick={() => go(async () => setGot(await startTwoStep()))}
        >
          {busy ? 'One moment' : 'Start'}
        </button>
      </div>
    );
  return (
    <Form action={endTwoStep} label="Turn it on" kind="y">
      <p>Scan this with the app, then type the 6 numbers it shows.</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="scan" src={got.picture} alt="Picture to scan with your code app" />
      <p>
        On this phone? Type this key into the app: <b className="key">{got.key}</b> Keep it somewhere safe, it helps
        when you lose the phone.
      </p>
      <input type="hidden" name="factor" value={got.id} />
      <Code />
    </Form>
  );
}
const Face = ({ on }: { on: boolean }) => (
  <>
    <span>
      <strong>Two-step sign-in</strong>
    </span>
    <b>{on ? 'On' : 'Off'}</b>
    <Icon name="right" />
  </>
);
export const TwoStep = ({ on }: { on: boolean }) =>
  on ? (
    <Sheet key="on" label="Two-step sign-in" title="Turn two steps off?" face={<Face on />}>
      <Form action={dropTwoStep} label="Turn off" kind="danger">
        <p>Type a code from your app to turn it off. After that, your password alone opens Dirisha.</p>
        <Code />
      </Form>
    </Sheet>
  ) : (
    <Sheet key="off" label="Two-step sign-in" title="Two-step sign-in" face={<Face on={false} />}>
      <On />
    </Sheet>
  );
