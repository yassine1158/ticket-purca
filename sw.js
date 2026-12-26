const C = 'ticket-purca-v9';
const F = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png', 'scan.js', 'camera.js', 'tess/tesseract.min.js', 'tess/worker.min.js', 'tess/tesseract-core-lstm.wasm.js', 'tess/tesseract-core-simd-lstm.wasm.js', 'tess/tesseract-core-relaxedsimd-lstm.wasm.js', 'tess/lang/eng.traineddata.gz', 'cv/opencv.js'];
// gros fichiers qui ne changent pas (≈ 20 Mo) : repris de la version déjà installée au lieu d'être retéléchargés.
// Pour en changer un, il faut changer son nom.
const FIXE = /^(tess|cv)\//;
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(C);
  await Promise.all(F.map(async f => {
    if (FIXE.test(f)){ const r = await caches.match(f); if (r){ await c.put(f, r); return; } }
    const r = await fetch(f, { cache: 'reload' }); if (!r.ok) throw new Error(f); await c.put(f, r);
  }));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET') e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))); });
