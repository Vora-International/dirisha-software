'use client';
import { useEffect, useState } from 'react';
import { savePrefs, savePush, stopPush } from '@/actions/account';
import type { State } from '@/lib/act';

const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const Switch = ({
  label,
  sub,
  on,
  set,
  off,
}: {
  label: string;
  sub?: string;
  on: boolean;
  set: () => void;
  off?: boolean;
}) => (
  <div className="row">
    <span>
      <strong>{label}</strong>
      {sub ? <small>{sub}</small> : null}
    </span>
    <button
      type="button"
      className="sw"
      role="switch"
      aria-label={label}
      aria-checked={on}
      disabled={off}
      onClick={set}
    />
  </div>
);
/** Which notices come, and where. The phone is asked for its permission only when the person switches it on */
export function NotifyMe({
  kinds,
  off: first,
  mail: mailFirst,
  pushKey,
}: {
  kinds: [string, string][];
  off: string[];
  mail: boolean;
  pushKey: string;
}) {
  const [off, setOff] = useState(first),
    [mail, setMail] = useState(mailFirst),
    [phone, setPhone] = useState<'on' | 'off' | 'no' | 'blocked'>('no'),
    [busy, setBusy] = useState(false),
    [said, setSaid] = useState<State>(null);
  useEffect(() => {
    void (async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
      if (Notification.permission === 'denied') return setPhone('blocked');
      const w = await navigator.serviceWorker.getRegistration();
      setPhone((await w?.pushManager.getSubscription()) ? 'on' : 'off');
    })();
  }, []);
  const save = async (o: string[], m: boolean) => {
    const was = [off, mail] as const;
    setOff(o);
    setMail(m);
    const r = await savePrefs(o, m).catch(() => ({ error: 'There is no connection. Please try again.' }) as State);
    if (r?.error) {
      setOff(was[0]);
      setMail(was[1]);
    }
    setSaid(r?.error ? r : null);
  };
  const flip = async () => {
    if (busy) return;
    setBusy(true);
    setSaid(null);
    try {
      const w = await navigator.serviceWorker.ready,
        had = await w.pushManager.getSubscription();
      if (had) {
        await stopPush(had.endpoint);
        await had.unsubscribe();
        setPhone('off');
      } else if ((await Notification.requestPermission()) !== 'granted')
        setPhone(Notification.permission === 'denied' ? 'blocked' : 'off');
      else {
        const s = await w.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(pushKey) }),
          r = await savePush(s.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } });
        if (r?.error) {
          await s.unsubscribe();
          throw new Error(r.error);
        }
        setPhone('on');
      }
    } catch {
      setSaid({ error: 'This did not work on this device. Your notices are still in the app and in your email.' });
    }
    setBusy(false);
  };
  return (
    <>
      <Switch
        label="On this device"
        sub={
          phone === 'no'
            ? 'On an iPhone, add Dirisha to your home screen first'
            : phone === 'blocked'
              ? 'Blocked. Allow notifications for this page in your browser'
              : 'Also when Dirisha is closed'
        }
        on={phone === 'on'}
        off={phone === 'no' || phone === 'blocked' || busy}
        set={() => void flip()}
      />
      <Switch label="By email" sub="The important ones" on={mail} set={() => void save(off, !mail)} />
      {kinds.map(([k, n]) => (
        <Switch
          key={k}
          label={n}
          on={!off.includes(k)}
          set={() => void save(off.includes(k) ? off.filter((x) => x !== k) : [...off, k], mail)}
        />
      ))}
      <p className="bad" role="status">
        {said?.error ?? ''}
      </p>
    </>
  );
}
