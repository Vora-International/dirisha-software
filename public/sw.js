// Works without internet: the readings page opens with what it last showed, everything else says there is no connection.
// Pages are kept only for /readings, and signing out clears them.
const V = 'dirisha-1';
addEventListener('install', (e) => {
  skipWaiting();
  e.waitUntil(caches.open(V).then((c) => c.add(new Request('/offline', { cache: 'reload' }))));
});
addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((k) => Promise.all(k.filter((x) => x !== V).map((x) => caches.delete(x))))
      .then(() => clients.claim()),
  ),
);
addEventListener('fetch', (e) => {
  const r = e.request,
    u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.startsWith('/_next/static/') || /\.(webp|svg|png|woff2)$/.test(u.pathname))
    return e.respondWith(
      caches.match(r).then(
        (hit) =>
          hit ||
          fetch(r).then((a) => {
            if (a.ok) {
              const copy = a.clone();
              caches.open(V).then((c) => c.put(r, copy));
            }
            return a;
          }),
      ),
    );
  if (r.mode !== 'navigate') return;
  e.respondWith(
    fetch(r)
      .then((a) => {
        if (u.pathname === '/readings' && a.ok && !a.redirected) {
          const copy = a.clone();
          caches.open(V).then((c) => c.put(r.url, copy));
        }
        return a;
      })
      .catch(
        async () =>
          (await caches.match(r.url)) ||
          (u.pathname === '/readings' && (await caches.match(r, { ignoreSearch: true }))) ||
          caches.match('/offline'),
      ),
  );
});
