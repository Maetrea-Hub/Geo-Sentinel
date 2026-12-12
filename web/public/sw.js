// Service worker: cache shell aplikasi, data penting untuk mode luring, dan notifikasi Web Push.
const SHELL = 'geosentinel-shell-v8';
const DATA = 'geosentinel-data-v1';
// Data yang disimpan untuk dibaca saat sinyal hilang (network-first; cadangan dari cache bila jaringan gagal/lambat).
const DATA_PATHS = [
  /^\/api\/overview$/,
  /^\/api\/volcanoes$/,
  /^\/api\/volcanoes\/[A-Za-z0-9]+(\/(activity|exposure))?$/,
  /^\/api\/points$/,
  /^\/api\/points\/\d+\/geofence$/,
  /^\/api\/analyze$/,
  /^\/api\/rain$/,
  /^\/api\/rain\/map$/,
  /^\/api\/advice$/,
  /^\/api\/usgs\/earthquakes$/,
  /^\/api\/highlights$/,
  /^\/api\/earthquakes$/,
  /^\/api\/ground-movements$/,
  /^\/api\/alerts$/,
];
const MAX_DATA = 80; // jumlah jawaban API tersimpan; yang paling lama dibuang
const SLOW_MS = 8000; // sinyal lemah: setelah 8 detik pakai data tersimpan bila ada

async function fromCache(req, reason) {
  const hit = await caches.open(DATA).then((c) => c.match(req));
  if (!hit) return null;
  const headers = new Headers(hit.headers);
  headers.set('x-gs-offline', reason);
  return new Response(await hit.blob(), { status: 200, headers });
}

async function networkFirst(req) {
  const net = fetch(req).then(async (res) => {
    if (res.ok) {
      const copy = res.clone();
      const headers = new Headers(copy.headers);
      headers.set('x-gs-saved-at', new Date().toISOString());
      caches.open(DATA).then(async (c) => {
        await c.delete(req); // agar urutan kunci = urutan pemakaian
        await c.put(req, new Response(await copy.blob(), { status: 200, headers }));
        const keys = await c.keys();
        await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_DATA)).map((k) => c.delete(k)));
      });
    }
    return res;
  });
  const slow = new Promise((resolve) => setTimeout(() => resolve('slow'), SLOW_MS));
  try {
    const first = await Promise.race([net, slow]);
    if (first !== 'slow') return first;
    return (await fromCache(req, 'slow')) || (await net);
  } catch {
    return (
      (await fromCache(req, 'offline')) ||
      new Response(JSON.stringify({ error: 'Perangkat luring dan data ini belum pernah tersimpan di perangkat.' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json', 'x-gs-offline': 'offline' },
      })
    );
  }
}
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['/', '/logo-mark-192.png', '/manifest.webmanifest'])));
  self.skipWaiting();
});
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== DATA).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
);
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Tile peta dasar dan sumber luar lain tidak disimpan: ukurannya besar dan cepat memenuhi penyimpanan perangkat
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) {
    // Data penting: simpan salinan terakhir untuk mode luring. Data lain (tile WMS, dll.) tetap langsung ke jaringan.
    if (DATA_PATHS.some((re) => re.test(url.pathname))) e.respondWith(networkFirst(e.request));
    return;
  }
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('/')))
  );
});
self.addEventListener('push', (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { body: e.data ? e.data.text() : '' };
  }
  e.waitUntil(
    self.registration.showNotification(d.title || 'GEO-SENTINEL', {
      // Sumber + disclaimer wajib (Ketentuan Teknis §8.1); pesan simulasi/uji membawa catatannya sendiri
      body: (d.body || '') + '\n' + (d.note || 'Sumber: MAGMA Indonesia, PVMBG. Bukan kanal peringatan resmi PVMBG.'),
      icon: '/logo-mark-192.png',
      badge: '/logo-mark-64.png',
      tag: d.tag || 'gs-alert',
      renotify: true,
      data: { url: d.url || '/#/peringatan' },
    })
  );
});
// Klik notifikasi: fokuskan tab GEO-SENTINEL yang sudah terbuka, atau buka tab baru.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/#/peringatan', self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.startsWith(self.location.origin));
      if (open) {
        open.navigate(url).catch(() => {});
        return open.focus();
      }
      return self.clients.openWindow(url);
    })
  );
});
