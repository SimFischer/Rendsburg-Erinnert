/* Offline-Betrieb: Beim ersten Öffnen wird alles gespeichert. Danach kommt jede Datei
   sofort aus dem Speicher und wird im Hintergrund erneuert, sobald Internet da ist. */
const SPEICHER = 'rendsburg-erinnert-v10';
const GRUNDDATEIEN = [
  './', 'style.css', 'app.js', 'manifest.webmanifest',
  'fonts/vollkorn.woff2', 'fonts/vollkorn-kursiv.woff2', 'fonts/pirata.woff2', 'fonts/unifraktur-cook.woff2', 'fonts/unifraktur-maguntia.woff2',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'content/allgemein.json', 'content/karten.json',
  ...[1, 2, 3, 4, 5, 6, 7].map(n => `content/gruppe${n}.json`)
];

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(SPEICHER);
  await c.addAll(GRUNDDATEIEN.map(u => new Request(u, { cache: 'reload' })));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys())
    if (k.startsWith('rendsburg-erinnert-') && k !== SPEICHER) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const schluessel = e.request.mode === 'navigate' ? new URL('./', self.registration.scope).href : url.origin + url.pathname;
  const ausNetz = (async () => {
    const r = await fetch(schluessel, { cache: 'no-cache' });
    if (r.ok) (await caches.open(SPEICHER)).put(schluessel, r.clone());
    return r;
  })();
  e.waitUntil(ausNetz.catch(() => {}));
  e.respondWith((async () => {
    const r = (await (await caches.open(SPEICHER)).match(schluessel)) || await ausNetz;
    /* Safari fragt Tonaufnahmen stückweise ab und spielt sie sonst nicht */
    const teil = /^bytes=(\d+)-(\d*)$/.exec(e.request.headers.get('range') || '');
    if (!teil || r.status !== 200) return r;
    const alles = await r.blob(), von = +teil[1], bis = Math.min(teil[2] ? +teil[2] : alles.size - 1, alles.size - 1);
    if (von >= alles.size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${alles.size}` } });
    return new Response(alles.slice(von, bis + 1), { status: 206, headers: { 'Content-Type': r.headers.get('Content-Type') || 'audio/mp4', 'Content-Range': `bytes ${von}-${bis}/${alles.size}`, 'Content-Length': String(bis - von + 1), 'Accept-Ranges': 'bytes' } });
  })());
});
