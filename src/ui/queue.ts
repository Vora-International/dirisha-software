// Readings wait here, on the phone, until the server has them. IndexedDB, because photos are too big for anything else
export type Waiting = {
  key: string;
  owner: string;
  building: string;
  period: string;
  unit_id: string;
  kind: 'water' | 'power';
  value?: string;
  old_end?: string;
  new_start?: string;
  photo?: Blob;
  at: number;
};
const open = () =>
  new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open('dirisha', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('readings', { keyPath: 'key' });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await open();
  return new Promise((ok, no) => {
    const t = d.transaction('readings', mode),
      r = f(t.objectStore('readings'));
    t.oncomplete = () => {
      d.close();
      ok(r.result);
    };
    t.onerror = t.onabort = () => {
      d.close();
      no(t.error);
    };
  });
}
export const keep = (w: Waiting) => run('readwrite', (s) => s.put(w));
export const drop = (key: string) => run('readwrite', (s) => s.delete(key));
export const all = () => run<Waiting[]>('readonly', (s) => s.getAll() as IDBRequest<Waiting[]>);
export const waiting = () =>
  all().then(
    (a) => a.length,
    () => 0,
  );
