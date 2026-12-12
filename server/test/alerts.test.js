// Skenario kegagalan sumber dan pengiriman, dengan MAGMA dan ntfy tiruan (tidak ada jaringan sungguhan).
import { test, before, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { db, kvGet, kvSet } from '../src/db.js';
import { cached } from '../src/magma.js';
import { deliver, dispatch, throttleDecision, THROTTLE_MS, buildAlertsFor, flushDigests } from '../src/alerts.js';
import { buildMessage, newTopic, subscription } from '../src/ntfy.js';

const S = { logins: 0, valid: null, sent: [], ntfy: 'ok' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const jeda = (ms) => new Promise((r) => setTimeout(r, ms));
const VOLCANO = { code: 'SMR', name: 'Semeru', status: 3, statusLabel: 'Level III (Siaga)', lat: -8.108, lng: 112.92, radii: [{ km: 5 }], sectors: [], report: null };
const titik = (o = {}) => ({ id: 1, user_id: 'u', label: 'Uji', lat: -8.15, lng: 112.95, radius_km: 25, kinds: 'volcano,earthquake,tsunami,ground', ntfy_topic: 'topik-uji', push_subscription: null, ...o });
const terakhir = () => JSON.parse(db.prepare('SELECT delivered FROM alerts ORDER BY id DESC LIMIT 1').get().delivered);

before(() => {
  mock.method(console, 'warn', () => {});
  mock.method(console, 'error', () => {});
  mock.method(console, 'log', () => {});
  mock.method(globalThis, 'fetch', async (u, o = {}) => {
    const url = new URL(u);
    if (url.host === 'ntfy.contoh.id') {
      if (S.ntfy === 'putus') {
        S.ntfy = 'ok';
        throw new TypeError('fetch failed');
      }
      if (S.ntfy === 'ditolak') return json({}, 403);
      S.sent.push(JSON.parse(o.body));
      return json({});
    }
    if (url.pathname === '/api/login/stakeholder') {
      S.logins++;
      await jeda(30);
      S.valid = `T${S.logins}`;
      return json({ token: S.valid, expired_at: 'x' });
    }
    if (url.pathname.endsWith('/ditolak')) {
      S.denied = (S.denied || 0) + 1;
      return json({}, 403);
    }
    if (url.pathname.startsWith('/api/v2') && o.headers?.Authorization !== `Bearer ${S.valid}`) return json({}, 401);
    // Bentuk jawaban sama dengan MAGMA: daftar gunung dan laporan berupa larik langsung
    if (url.pathname.endsWith('/volcano/list')) return json([{ ga_code: 'SMR', ga_nama_gapi: 'Semeru', ga_lat_gapi: -8.108, ga_lon_gapi: 112.92, ga_status: 3 }]);
    if (url.pathname.endsWith('/volcano/var')) return json([]);
    return json({ data: [], meta: { total: 0, last_page: 1 } });
  });
  db.prepare('INSERT INTO users (id, created_at, ntfy_topic) VALUES (?, 1, ?)').run('u', 'topik-uji');
});
beforeEach(() => {
  S.sent.length = 0;
  S.ntfy = 'ok';
  db.exec('DELETE FROM alert_throttle');
});

const banyak = () => Promise.allSettled(Array.from({ length: 9 }, (_, i) => cached('/api/v2/uji', { ttl: 0, force: true, query: { i: `${i}-${Math.random()}` } })));

test('login MAGMA: 9 permintaan bersamaan memakai satu login (batas 1 per jam)', async () => {
  const r = await banyak();
  assert.equal(S.logins, 1);
  assert.ok(r.every((x) => x.status === 'fulfilled'));
});

test('token ditolak bersamaan: satu login ulang, token baru tidak terbuang', async () => {
  kvSet('auth:last_login_attempt', Date.now() - 2 * 3600_000);
  S.valid = 'dicabut';
  const r = await banyak();
  assert.equal(S.logins, 2);
  assert.ok(r.every((x) => x.status === 'fulfilled'));
  assert.equal(kvGet('auth:token').value.token, 'T2');
});

test('endpoint yang menolak akses (403) dijeda, tidak diulang; endpoint lain tetap berjalan', async () => {
  for (let i = 0; i < 3; i++) await assert.rejects(cached('/api/v2/ditolak', { ttl: 0, force: true, query: { page: i } }), /403/);
  assert.equal(S.denied, 1);
  await cached('/api/v2/uji', { ttl: 0, force: true, query: { i: 'lain' } });
});

const status = () => ({ kind: 'status', title: 'Uji', body: 'isi', severity: 3 });
test('ntfy putus sekali: dikirim ulang otomatis', { timeout: 15_000 }, async () => {
  S.ntfy = 'putus';
  await deliver(titik(), status());
  assert.match(terakhir().ntfy, /gagal/);
  await jeda(5_300);
  assert.equal(S.sent.length, 1);
  assert.equal(terakhir().ntfy, 'ok');
});

test('ntfy menolak (403): tidak diulang, dan nama topik tidak tercatat', { timeout: 15_000 }, async () => {
  S.ntfy = 'ditolak';
  await deliver(titik(), status());
  S.ntfy = 'ok';
  await jeda(5_300);
  assert.equal(S.sent.length, 0);
  assert.match(terakhir().ntfy, /403/);
  assert.doesNotMatch(JSON.stringify(terakhir()), /topik-uji/);
});

test('peringatan yang ditahan atau terlambat hanya masuk riwayat', async () => {
  await deliver(titik(), status(), { hold: 'held' });
  assert.deepEqual(terakhir(), { held: true });
  const erupsi = (jamLalu) => ({ type: 'eruption', e: { id: 'x', code: 'SMR', name: 'Semeru', lat: -8.108, lng: 112.92, time: new Date(Date.now() - jamLalu * 3600_000).toISOString(), localTime: '2026-12-12 10:00 WIB', level: 'Level III (Siaga)' } });
  assert.equal(await dispatch([erupsi(10)], [titik()]), 0);
  assert.deepEqual(terakhir(), { late: true });
  assert.equal(S.sent.length, 0);
  assert.equal(await dispatch([erupsi(0.1)], [titik()]), 1);
  assert.equal(S.sent.length, 1);
});

test('galat pada satu titik tidak menghentikan titik lain', async () => {
  const rusak = titik({ lat: { valueOf() { throw new Error('rusak'); } } });
  assert.equal(await dispatch([{ type: 'status', from: 2, v: VOLCANO }], [rusak, titik()]), 1);
  assert.equal(S.sent.length, 1);
});

test('anti-banjir: kejadian berulang ditahan 3 jam, eskalasi tetap lolos, lalu ada satu ringkasan', async () => {
  const t0 = Date.now();
  const a = (severity, ashM = 300) => ({ kind: 'eruption', severity, meta: { ashM }, sourceTime: new Date(t0).toISOString() });
  db.prepare('INSERT INTO points (id, user_id, label, lat, lng, radius_km, created_at) VALUES (7, ?, ?, -8.15, 112.95, 25, 1)').run('u', 'Uji');
  const k = '7:SMR:eruption';
  assert.equal(throttleDecision(k, a(2), t0).send, true);
  assert.equal(throttleDecision(k, a(2), t0 + 60_000).send, false);
  assert.equal(throttleDecision(k, a(2, 1500), t0 + 120_000).send, true, 'kolom abu jauh lebih tinggi');
  assert.equal(throttleDecision(k, a(4), t0 + 180_000).send, true, 'tingkat naik');
  assert.equal(throttleDecision(k, a(2), t0 + 240_000).send, false);
  assert.equal(await flushDigests(t0 + THROTTLE_MS - 1), 0);
  assert.equal(await flushDigests(t0 + THROTTLE_MS + 1), 1);
  assert.match(S.sent[0].title, /Ringkasan: 2 laporan letusan/);
});

test('tsunami: hanya disebut bila sumber menyatakannya; kajian relokasi tidak menjadi peringatan', async () => {
  const e = { id: 'q', magnitude: 5.5, depthKm: 10, location: 'X', nearestCity: 'X', time: '2026-12-12 10:00:00', timeZone: 'WIB', lat: -8.2, lng: 112.9, url: null };
  assert.doesNotMatch((await buildAlertsFor(titik(), { type: 'earthquake', e: { ...e, tsunamiPotential: false } })).body, /tsunami/i);
  const ya = await buildAlertsFor(titik(), { type: 'earthquake', e: { ...e, tsunamiPotential: true } });
  assert.match(ya.body, /BERPOTENSI TSUNAMI/);
  assert.equal(ya.severity, 4);
  const g = { id: 'g', title: 'Laporan', time: 't', timeZone: 'WIB', regency: 'KABUPATEN LUMAJANG', lat: -8.15, lng: 112.95, url: null };
  assert.equal(await buildAlertsFor(titik(), { type: 'ground', e: { ...g, kind: 'relokasi' } }), null);
  assert.match((await buildAlertsFor(titik(), { type: 'ground', e: { ...g, kind: 'kejadian' } })).body, /Tanggal laporan/);
});

test('pesan ntfy: prioritas, tautan, dan catatan sumber tidak ikut terpotong', () => {
  const m = buildMessage('t', { severity: 4, kind: 'eruption', title: 'Judul', body: 'é'.repeat(5000), reasons: ['alasan'], link: '/#/x', summary: 'https://a', url: 'https://b' }, 'KRITIS', 'Sumber: MAGMA Indonesia, PVMBG.');
  assert.equal(m.priority, 5);
  assert.ok(Buffer.byteLength(m.message) <= 4096);
  assert.ok(m.message.endsWith('Sumber: MAGMA Indonesia, PVMBG.'));
  assert.match(m.message, /Mengapa Anda menerima ini: alasan/);
  assert.equal(m.actions.length, 2);
});

test('topik ntfy acak, panjang, dan tidak pernah sama', () => {
  const s = new Set(Array.from({ length: 200 }, newTopic));
  assert.equal(s.size, 200);
  assert.ok([...s].every((t) => /^geosentinel-[\w-]{24}$/.test(t)));
  assert.equal(subscription(null), null);
});

// Terakhir: setelah ini klien sengaja berhenti menghubungi MAGMA selama 10 menit
test('token ditolak saat login masih tertahan: tidak login lagi dan token disimpan', async () => {
  const sah = S.valid;
  S.valid = 'dicabut';
  const r = await banyak();
  assert.equal(S.logins, 2);
  assert.ok(r.every((x) => x.status === 'rejected'));
  assert.equal(kvGet('auth:token').value.token, 'T2');
  S.valid = sah;
});
