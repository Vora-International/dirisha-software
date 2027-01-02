'use client';
import { waiting } from './queue';
/** Leaves nothing behind: kept pages, readings, notices. Never makes anyone wait longer than a second and a half */
const forget = () =>
  Promise.race([
    Promise.allSettled([
      caches.keys().then((k) => Promise.all(k.map((x) => caches.delete(x)))),
      navigator.serviceWorker?.getRegistrations().then((r) => Promise.all(r.map((x) => x.unregister()))),
      new Promise<void>((ok) => {
        const r = indexedDB.deleteDatabase('dirisha');
        r.onsuccess = r.onerror = r.onblocked = () => ok();
      }),
    ]),
    new Promise((ok) => setTimeout(ok, 1500)),
  ]);
/** Asks first when readings on this phone have not been sent yet */
export function SignOut() {
  return (
    <form
      action="/sign-out"
      method="post"
      onSubmit={async (e) => {
        const f = e.currentTarget;
        e.preventDefault();
        const n = await waiting();
        if (
          !n ||
          confirm(
            `${n} ${n === 1 ? 'reading is' : 'readings are'} still on this phone and not sent. Sign out and lose them?`,
          )
        ) {
          await forget().catch(() => {});
          f.submit();
        }
      }}
    >
      <button className="row">
        <span>
          <strong>Sign out</strong>
        </span>
      </button>
    </form>
  );
}
