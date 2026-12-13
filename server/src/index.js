import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { config } from './config.js';
import { db } from './db.js';
import { tokenStatus, usageToday, MagmaError, withDeadline, withFreshness } from './magma.js';
import { validLatLng, distanceKm, bearingDeg, compassName } from './geo.js';
import {
  getVolcanoes,
  getVolcano,
  getEarthquakes,
  getGroundMovements,
  analyzePoint,
  normalizeEq,
  normalizeGm,
  normalizeVen,
} from './services.js';
import { getExposure, summarize } from './exposure.js';
import { registerAnalysisRoutes, KINDS, cleanLabel } from './routes-analysis.js';
import { startBackfill } from './history.js';
import { startPoller, vapidPublicKey, buildAlertsFor, deliver, sendTestNotification, getMonitor } from './alerts.js';
import { ntfyEnabled, newTopic, subscription } from './ntfy.js';
import { getRain, getRainMap, rainEnabled } from './rain.js';
import { getAdvice } from './advice.js';
import { getUsgsQuakes, usgsEnabled } from './usgs.js';

const app = Fastify({ logger: { level: 'warn' }, bodyLimit: 16 * 1024, trustProxy: config.trustProxy });
await app.register(cors, { origin: config.corsOrigin.split(',') });

// ---------- Header keamanan ----------
// Peta memuat tile langsung dari EOX/OpenStreetMap; selain itu browser hanya boleh menghubungi server ini.
const CSP = [
  "default-src 'self'",
  "img-src 'self' data: blob: https://tiles.maps.eox.at https://tile.openstreetmap.org",
  "style-src 'self' 'unsafe-inline'", // atribut style pada ikon peta & grafik
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');
app.addHook('onSend', async (req, reply) => {
  reply.headers({
    'Content-Security-Policy': CSP,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin', // server tile OSM mewajibkan Referer
    'Permissions-Policy': 'geolocation=(self), camera=(), microphone=(), payment=()',
  });
  if (req.protocol === 'https') reply.header('Strict-Transport-Security', 'max-age=15552000');
});

// ---------- Pembatas permintaan per IP (melindungi server kita & kuota MAGMA) ----------
const API_PER_MINUTE = 240; // satu kali buka Dashboard ±13 permintaan; banyak orang bisa berbagi satu IP (kantor, kampus)
const IMAGE_PER_MINUTE = 900;
const NEW_USERS_PER_HOUR = 30;
const hits = new Map();
app.addHook('onRequest', async (req, reply) => {
  if (!req.url.startsWith('/api/')) return;
  // Tile peta dimuat banyak sekaligus saat menggeser peta: kuota terpisah yang lebih longgar
  const isTile = req.url.startsWith('/api/wms/tile/') || req.url.startsWith('/api/media/');
  const bucket = `${isTile ? 'tile:' : ''}${req.ip}`;
  const now = Date.now();
  const arr = (hits.get(bucket) || []).filter((t) => now - t < 60_000);
  if (arr.length <= IMAGE_PER_MINUTE) arr.push(now); // pelanggar berat tidak menambah pemakaian memori
  hits.set(bucket, arr);
  if (arr.length > (isTile ? IMAGE_PER_MINUTE : API_PER_MINUTE)) return reply.code(429).send({ error: 'Terlalu banyak permintaan, coba lagi sebentar.' });
});
setInterval(() => hits.clear(), 10 * 60_000).unref();

// Saat MAGMA/jaringan lambat, pengguna langsung mendapat data tersimpan (berlabel lama) alih-alih menunggu.
const USER_PATIENCE_MS = 3000;
app.addHook('onRequest', (req, reply, done) => withDeadline(USER_PATIENCE_MS, done));

app.setErrorHandler((err, req, reply) => {
  if (err.validation) return reply.code(400).send({ error: 'Input tidak valid', detail: err.message });
  if (err instanceof MagmaError) {
    return reply.code(err.status === 429 ? 503 : 502).send({ error: 'Data MAGMA sedang tidak tersedia', detail: err.message });
  }
  // Jaringan ke sumber putus atau melewati batas waktu (bukan kesalahan program)
  if (err.name === 'TimeoutError' || (err instanceof TypeError && /fetch failed/i.test(err.message))) {
    return reply.code(502).send({ error: 'Data MAGMA sedang tidak tersedia', detail: 'Sumber tidak dapat dihubungi' });
  }
  // Permintaan yang keliru atau terlarang (pemindai, isi bukan JSON, terlalu besar): tolak dengan kodenya, bukan galat server
  if (err.statusCode >= 400 && err.statusCode < 500) return reply.code(err.statusCode).send({ error: 'Permintaan ditolak' });
  req.log.error(err);
  return reply.code(500).send({ error: 'Kesalahan server' });
});

// ---------- Identitas pengguna anonim ----------
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function requireUser(req, reply) {
  const id = req.headers['x-user-id'];
  if (typeof id !== 'string' || !UUID.test(id)) {
    reply.code(401).send({ error: 'Header X-User-Id tidak valid' });
    return null;
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) {
    reply.code(401).send({ error: 'Pengguna tidak dikenal' });
    return null;
  }
  return user;
}

const latLngQuery = {
  type: 'object',
  required: ['lat', 'lng'],
  properties: { lat: { type: 'number' }, lng: { type: 'number' } },
};

// ---------- Rute publik ----------
app.get('/api/health', async () => ({
  ok: true,
  token: tokenStatus(),
  apiUsageToday: usageToday(),
  ntfy: ntfyEnabled() ? new URL(config.ntfy.baseUrl).host : null,
  rain: rainEnabled(),
  usgs: usgsEnabled(),
  webPush: Boolean(vapidPublicKey()),
}));

app.get('/api/volcanoes', async () => getVolcanoes());

app.get('/api/volcanoes/:code', { schema: { params: { type: 'object', properties: { code: { type: 'string', pattern: '^[A-Z]{2,4}$' } } } } }, async (req, reply) => {
  const r = await getVolcano(req.params.code);
  if (!r) return reply.code(404).send({ error: 'Gunung api tidak ditemukan' });
  return { ...r, meta: withFreshness(r.meta) };
});

app.get('/api/volcanoes/:code/exposure', { schema: { params: { type: 'object', properties: { code: { type: 'string', pattern: '^[A-Z]{2,4}$' } } } } }, async (req, reply) => {
  const { volcanoes } = await getVolcanoes();
  const v = volcanoes.find((x) => x.code === req.params.code);
  if (!v) return reply.code(404).send({ error: 'Gunung api tidak ditemukan' });
  const out = getExposure(v.code);
  // Radius resmi bisa berubah setelah analisis dihitung: ringkasan selalu dihitung dengan radius terkini.
  if (out.result) {
    const currentKm = v.radii[0]?.km || null;
    out.result = { ...out.result, officialRadiusKm: currentKm, radii: v.radii, sectors: v.sectors, summary: summarize(out.result.facilities, currentKm) };
  }
  return out;
});

app.get('/api/earthquakes', async () => getEarthquakes());
app.get('/api/ground-movements', async () => getGroundMovements());

app.get('/api/analyze', { schema: { querystring: latLngQuery } }, async (req, reply) => {
  const { lat, lng } = req.query;
  if (!validLatLng(lat, lng)) return reply.code(400).send({ error: 'Koordinat di luar wilayah Indonesia' });
  return analyzePoint(lat, lng);
});

// ---------- Data pendamping (bukan MAGMA) ----------
app.get('/api/rain', { schema: { querystring: latLngQuery } }, async (req, reply) => {
  const { lat, lng } = req.query;
  if (!validLatLng(lat, lng)) return reply.code(400).send({ error: 'Koordinat di luar wilayah Indonesia' });
  if (!rainEnabled()) return reply.code(503).send({ error: 'Data curah hujan dimatikan di server ini' });
  return getRain(lat, lng).catch(() => reply.code(502).send({ error: 'Data curah hujan sedang tidak tersedia' }));
});

app.get('/api/rain/map', async (req, reply) => getRainMap().catch(() => reply.code(502).send({ error: 'Data curah hujan sedang tidak tersedia' })));

app.get('/api/usgs/earthquakes', async (req, reply) => getUsgsQuakes().catch(() => reply.code(502).send({ error: 'Data gempa USGS sedang tidak tersedia' })));

// Saran mitigasi berbasis aturan (tanpa model bahasa); lihat advice.js
app.get('/api/advice', { schema: { querystring: latLngQuery } }, async (req, reply) => {
  const { lat, lng } = req.query;
  if (!validLatLng(lat, lng)) return reply.code(400).send({ error: 'Koordinat di luar wilayah Indonesia' });
  return getAdvice(lat, lng);
});

// ---------- Pengguna & titik pantauan ----------
const newUsers = new Map(); // IP → waktu pembuatan ID (1 jam terakhir)
setInterval(() => newUsers.clear(), 6 * 3600_000).unref();
app.post('/api/users', async (req, reply) => {
  const recent = (newUsers.get(req.ip) || []).filter((t) => Date.now() - t < 3600_000);
  if (recent.length >= NEW_USERS_PER_HOUR) return reply.code(429).send({ error: 'Terlalu banyak perangkat baru dari jaringan ini. Coba lagi nanti.' });
  newUsers.set(req.ip, [...recent, Date.now()]);
  const id = crypto.randomUUID();
  db.prepare('INSERT INTO users (id, created_at) VALUES (?, ?)').run(id, Date.now());
  return { userId: id };
});

app.get('/api/me', async (req, reply) => {
  const u = requireUser(req, reply);
  if (!u) return;
  return { ntfy: subscription(u.ntfy_topic), pushEnabled: Boolean(u.push_subscription) };
});

app.get('/api/points', async (req, reply) => {
  const u = requireUser(req, reply);
  if (!u) return;
  return db.prepare('SELECT id, label, lat, lng, radius_km, kinds, created_at FROM points WHERE user_id = ? ORDER BY id').all(u.id);
});

app.post(
  '/api/points',
  {
    schema: {
      body: {
        type: 'object',
        required: ['label', 'lat', 'lng'],
        additionalProperties: false,
        properties: {
          label: { type: 'string', minLength: 1, maxLength: 40 },
          lat: { type: 'number' },
          lng: { type: 'number' },
          radius_km: { type: 'number', minimum: 1, maximum: 100 },
          kinds: { type: 'array', minItems: 1, items: { type: 'string', enum: KINDS } },
        },
      },
    },
  },
  async (req, reply) => {
    const u = requireUser(req, reply);
    if (!u) return;
    const { label, lat, lng, radius_km = 25, kinds = KINDS } = req.body;
    if (!validLatLng(lat, lng)) return reply.code(400).send({ error: 'Koordinat di luar wilayah Indonesia' });
    const count = db.prepare('SELECT COUNT(*) c FROM points WHERE user_id = ?').get(u.id).c;
    if (count >= 10) return reply.code(400).send({ error: 'Maksimal 10 titik pantauan' });
    const clean = cleanLabel(label);
    if (!clean) return reply.code(400).send({ error: 'Nama titik tidak boleh kosong' });
    const kindList = [...new Set(kinds)].join(',');
    const r = db
      .prepare('INSERT INTO points (user_id, label, lat, lng, radius_km, kinds, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(u.id, clean, lat, lng, radius_km, kindList, Date.now());
    return { id: Number(r.lastInsertRowid), label: clean, lat, lng, radius_km, kinds: kindList };
  }
);

app.delete('/api/points/:id', { schema: { params: { type: 'object', properties: { id: { type: 'integer' } } } } }, async (req, reply) => {
  const u = requireUser(req, reply);
  if (!u) return;
  db.prepare('DELETE FROM points WHERE id = ? AND user_id = ?').run(req.params.id, u.id);
  return { ok: true };
});

registerAnalysisRoutes(app, requireUser);

// Status pemantauan peringatan dini (publik, tanpa data pengguna)
app.get('/api/monitor', async () => getMonitor());

const parseJson = (t, fallback) => {
  try {
    return t ? JSON.parse(t) : fallback;
  } catch {
    return fallback;
  }
};
app.get(
  '/api/alerts',
  { schema: { querystring: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 200 }, before: { type: 'integer', minimum: 0 } } } } },
  async (req, reply) => {
    const u = requireUser(req, reply);
    if (!u) return;
    const limit = req.query.limit || 50;
    const before = req.query.before || Date.now() + 1;
    return db
      .prepare(
        `SELECT a.id, a.kind, a.title, a.body, a.source_time, a.url, a.created_at, a.severity, a.reasons, a.link, a.delivered, a.point_id,
                p.label AS point_label, p.lat AS point_lat, p.lng AS point_lng
         FROM alerts a LEFT JOIN points p ON p.id = a.point_id
         WHERE a.user_id = ? AND a.created_at < ? ORDER BY a.created_at DESC LIMIT ?`
      )
      .all(u.id, before, limit)
      .map((r) => ({ ...r, severity: r.severity || 1, reasons: parseJson(r.reasons, []), delivered: parseJson(r.delivered, {}) }));
  }
);

// ---------- Kanal notifikasi ----------
/** Aktifkan ntfy: buat topik acak sekali per pengguna. Nama topik hanya dikembalikan ke pemiliknya. */
app.post('/api/ntfy', async (req, reply) => {
  const u = requireUser(req, reply);
  if (!u) return;
  if (!ntfyEnabled()) return reply.code(503).send({ error: 'Kanal ntfy dimatikan di server ini' });
  const topic = u.ntfy_topic || newTopic();
  db.prepare('UPDATE users SET ntfy_topic = ? WHERE id = ?').run(topic, u.id);
  return subscription(topic);
});

// Server hanya mengirim ke layanan push milik browser, bukan ke alamat sembarang yang dikirim klien (SSRF)
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /(^|\.)push\.apple\.com$/];
const isPushService = (endpoint) => {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && !u.port && !u.username && PUSH_HOSTS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
};
app.get('/api/push/key', async () => ({ publicKey: vapidPublicKey() }));

app.post(
  '/api/push/subscribe',
  {
    schema: {
      body: {
        type: 'object',
        required: ['endpoint', 'keys'],
        properties: {
          endpoint: { type: 'string', maxLength: 1000, pattern: '^https://' },
          keys: { type: 'object', required: ['p256dh', 'auth'], properties: { p256dh: { type: 'string', maxLength: 200 }, auth: { type: 'string', maxLength: 100 } } },
        },
      },
    },
  },
  async (req, reply) => {
    const u = requireUser(req, reply);
    if (!u) return;
    const { endpoint, keys } = req.body;
    if (!isPushService(endpoint)) return reply.code(400).send({ error: 'Layanan push browser ini tidak dikenal' });
    db.prepare('UPDATE users SET push_subscription = ? WHERE id = ?').run(JSON.stringify({ endpoint, keys }), u.id);
    return { ok: true };
  }
);

app.delete('/api/push/subscribe', async (req, reply) => {
  const u = requireUser(req, reply);
  if (!u) return;
  db.prepare('UPDATE users SET push_subscription = NULL WHERE id = ?').run(u.id);
  return { ok: true };
});

app.delete('/api/ntfy', async (req, reply) => {
  const u = requireUser(req, reply);
  if (!u) return;
  db.prepare('UPDATE users SET ntfy_topic = NULL WHERE id = ?').run(u.id);
  return { ok: true };
});

// Kirim notifikasi uji ke kanal milik pengguna sendiri (maks. 1 per 20 detik per pengguna)
const lastTest = new Map();
app.post('/api/notify/test', async (req, reply) => {
  const u = requireUser(req, reply);
  if (!u) return;
  if (!u.ntfy_topic && !u.push_subscription) return reply.code(400).send({ error: 'Belum ada kanal aktif. Aktifkan notifikasi browser atau ntfy dulu.' });
  if (Date.now() - (lastTest.get(u.id) || 0) < 20_000) return reply.code(429).send({ error: 'Tunggu 20 detik sebelum mengirim uji berikutnya' });
  lastTest.set(u.id, Date.now());
  return sendTestNotification(u);
});

// ---------- Simulasi untuk demo (hanya ke titik milik pengguna sendiri, berlabel SIMULASI) ----------
const lastSim = new Map();
app.post(
  '/api/demo/simulate',
  { schema: { body: { type: 'object', required: ['type'], properties: { type: { type: 'string', enum: ['status', 'eruption', 'earthquake', 'vona'] } } } } },
  async (req, reply) => {
    const u = requireUser(req, reply);
    if (!u) return;
    if (Date.now() - (lastSim.get(u.id) || 0) < 2_000) return reply.code(429).send({ error: 'Tunggu sebentar sebelum simulasi berikutnya' });
    lastSim.set(u.id, Date.now());
    const points = db
      .prepare('SELECT p.id, p.user_id, p.label, p.lat, p.lng, p.radius_km, p.kinds, u.ntfy_topic, u.push_subscription FROM points p JOIN users u ON u.id = p.user_id WHERE p.user_id = ?')
      .all(u.id);
    if (!points.length) return reply.code(400).send({ error: 'Tambahkan titik pantauan dulu' });
    const p0 = points[0];
    const now = new Date().toISOString();
    let ev;
    if (req.body.type === 'earthquake') {
      const off = ((p0.radius_km || 25) * 0.4) / 111; // ±0,5 kali radius geofence dari titik, agar selalu berada di dalamnya
      ev = { type: 'earthquake', e: { id: 'sim', magnitude: 5.6, depthKm: 10, location: 'SIMULASI', nearestCity: 'lokasi simulasi', time: now, timeZone: 'UTC', tsunamiPotential: false, lat: p0.lat + off, lng: p0.lng + off * 0.7, url: null } };
    } else {
      const { volcanoes } = await getVolcanoes();
      const v = volcanoes.slice().sort((a, b) => distanceKm(p0.lat, p0.lng, a.lat, a.lng) - distanceKm(p0.lat, p0.lng, b.lat, b.lng))[0];
      // Dokumen CAP tiruan (berlabel SIMULASI) agar alur "di dalam area peringatan" bisa diperagakan.
      const d = 0.012; // ±1,3 km di sekitar titik pertama
      const simCap = {
        identifier: 'SIMULASI',
        sent: now,
        expires: new Date(Date.now() + 6 * 3600_000).toISOString(),
        instruction: '(SIMULASI) Ikuti arahan resmi PVMBG dan BPBD setempat.',
        web: null,
        areas: [{ desc: '(area simulasi)', polygons: [[[p0.lat - d, p0.lng - d], [p0.lat - d, p0.lng + d], [p0.lat + d, p0.lng + d], [p0.lat + d, p0.lng - d]]], circles: [] }],
      };
      if (req.body.type === 'status') {
        // Status naik satu level (hanya di memori, tidak mengubah data/snapshot asli)
        const LABEL = { 1: 'Level I (Normal)', 2: 'Level II (Waspada)', 3: 'Level III (Siaga)', 4: 'Level IV (Awas)' };
        const next = Math.min(4, v.status + 1);
        ev = { type: 'status', v: { ...v, status: next, statusLabel: LABEL[next], statusSince: now.slice(0, 10) }, from: v.status };
      } else if (req.body.type === 'vona') {
        const toward = compassName(bearingDeg(v.lat, v.lng, p0.lat, p0.lng));
        ev = {
          type: 'vona',
          v,
          cap: {
            ...simCap,
            description: 'SIMULASI',
            parameters: { aviation_color_code: 'ORANGE', previous_color_code: 'YELLOW', ash_height_m: '1000', ash_direction: toward.replace(/\b\w/g, (c) => c.toUpperCase()) },
            areas: [{ desc: '(area simulasi)', polygons: [], circles: [{ lat: v.lat, lng: v.lng, km: Math.max(10, distanceKm(v.lat, v.lng, p0.lat, p0.lng) + 1) }] }],
          },
        };
      } else {
        const w = new Date(Date.now() + 7 * 3600_000).toISOString();
        ev = { type: 'eruption', e: { id: 'sim', code: v.code, name: v.name, lat: v.lat, lng: v.lng, time: now, localTime: `${w.slice(0, 10)} ${w.slice(11, 16)} WIB`, level: v.statusLabel, url: null }, cap: simCap };
      }
    }
    // Tandai jelas sebagai simulasi agar tidak disangka kejadian nyata.
    let sent = 0;
    for (const p of points) {
      const a = await buildAlertsFor(p, ev);
      if (a) {
        a.title = `[SIMULASI] ${a.title}`;
        a.body = `INI ADALAH SIMULASI UNTUK DEMO, BUKAN KEJADIAN NYATA.\n${a.body}`;
        a.kind = 'simulation';
        a.url = null; // kejadian tiruan tidak boleh menautkan laporan resmi seolah-olah itu sumbernya
        await deliver(p, a);
        sent++;
      }
    }
    return { sent, note: sent ? null : 'Titik pantauan Anda berada di luar jangkauan relevansi kejadian simulasi' };
  }
);

// ---------- Frontend (hasil build) ----------
const webDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist');
const HASHED = /[\\/]assets[\\/]/; // nama berkasnya memuat sidik isi, jadi tidak pernah berubah
if (fs.existsSync(webDist)) {
  await app.register(fastifyStatic, {
    root: webDist,
    cacheControl: false,
    setHeaders: (reply, file) => reply.header('Cache-Control', HASHED.test(file) ? 'public, max-age=31536000, immutable' : 'no-cache'),
  });
  app.setNotFoundHandler((req, reply) => {
    // Berkas yang tidak ada (mis. skrip dari versi sebelum pemasangan ulang) harus 404; halaman HTML sebagai gantinya membuat aplikasi kosong
    const isPage = req.method === 'GET' && !req.url.startsWith('/api/') && !/\.\w{1,12}$/.test(req.url.split('?')[0]);
    return isPage ? reply.sendFile('index.html') : reply.code(404).send({ error: 'Tidak ditemukan' });
  });
} else {
  console.warn('Tampilan web belum dibangun: jalankan `npm run build` di folder web, lalu nyalakan ulang server.');
}

await app.listen({ port: config.port, host: config.host });
console.log(`GEO-SENTINEL server di http://localhost:${config.port}`);
startPoller();
startBackfill({ normEq: normalizeEq, normGm: normalizeGm, normVen: normalizeVen }).catch((e) => console.warn('[backfill] berhenti:', e.message));
// Panaskan daftar layer WMS (cek periode prakiraan) agar permintaan pertama pengguna tidak lambat
setTimeout(() => import('./wms.js').then((w) => w.layerList()).catch(() => {}), 3_000);

// Dihentikan oleh layanan hosting atau Ctrl+C: selesaikan permintaan yang berjalan, tutup basis data, lalu keluar.
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  setTimeout(() => process.exit(0), 8_000).unref(); // jangan menunggu unduhan sumber yang macet
  await app.close().catch(() => {});
  db.close();
  process.exit(0);
}
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, stop);

