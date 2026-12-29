const V = 'aproape-__VERSIUNE__', F = __FISIERE__;
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(async c => {
  // întâi ce trebuie ca să pornească, apoi restul hărții
  // (cerute de la server, nu din memoria browserului, ca să nu rămână o pagină veche lângă fișiere noi)
  await c.addAll(['./', ...F.filter(f => !/^(harta|fundal)\//.test(f))].map(f => new Request(f, { cache: 'no-cache' })));
  self.skipWaiting();
})));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('aproape-') && k !== V) await caches.delete(k);
  await self.clients.claim();
  const c = await caches.open(V);
  for (const f of F.filter(f => /^(harta|fundal)\//.test(f))) try { if (!(await c.match(f))) await c.add(f); } catch { /* o luăm când e nevoie */ }
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') { e.respondWith(fetch(e.request).catch(() => caches.match('./', { ignoreVary: true }))); return; }
  e.respondWith(caches.match(e.request, { ignoreSearch: true, ignoreVary: true }).then(r => r ?? fetch(e.request)));
});
