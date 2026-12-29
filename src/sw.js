// V: aplicația și datele ei, înlocuite împreună la fiecare versiune. H: bucățile de hartă, păstrate pe măsură ce le vezi.
const V = 'aproape-__VERSIUNE__', H = 'aproape-harta', F = __FISIERE__;
const harta = f => /^(harta|fundal)-/.test(f);
/** de departe orașul trebuie să apară oricând, așa că plăcile mari se iau de la început */
const deLaInceput = f => /^harta-\w+\/1[0-2]\//.test(f);
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(async c => {
  // cerute de la server, nu din memoria browserului, ca să nu rămână o pagină veche lângă fișiere noi
  await c.addAll(['./', ...F.filter(f => !harta(f))].map(f => new Request(f, { cache: 'no-cache' })));
  self.skipWaiting();
})));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('aproape-') && k !== V && k !== H) await caches.delete(k);
  await self.clients.claim();
  // bucățile de hartă rămân de la o versiune la alta, cât timp harta e aceeași
  const c = await caches.open(H), bune = new Set(F.filter(harta).map(f => new URL(f, self.registration.scope).href));
  for (const r of await c.keys()) if (!bune.has(r.url)) await c.delete(r);
  for (const f of F.filter(deLaInceput)) try { if (!(await c.match(f))) await c.add(f); } catch { /* o luăm când e nevoie */ }
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') { e.respondWith(fetch(e.request).catch(() => caches.match('./', { ignoreVary: true }))); return; }
  e.respondWith((async () => {
    const r = await caches.match(e.request, { ignoreSearch: true, ignoreVary: true }); if (r) return r;
    const n = await fetch(e.request), scope = new URL('./', self.registration.scope).pathname;
    if (n.ok && u.pathname.startsWith(scope) && harta(u.pathname.slice(scope.length))) { const k = n.clone(); e.waitUntil(caches.open(H).then(c => c.put(u.href, k)).catch(() => {})); }
    return n;
  })());
});
