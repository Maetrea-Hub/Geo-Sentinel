import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTrustProxy } from '../src/config.js';
import { db, kvGet } from '../src/db.js';
import { cached, fetchedAtOf, retryAfterMs, usageToday } from '../src/magma.js';

const gagal = (code) => async () => {
  throw Object.assign(new TypeError('fetch failed'), { cause: { code } });
};
const LOGIN = 'auth:last_login_attempt';

test('TRUST_PROXY: daftar subnet diteruskan; nilai yang tidak aman ditolak sejak server mulai', () => {
  for (const v of ['true', 'False', '1']) assert.throws(() => parseTrustProxy(v), /tidak didukung/);
  assert.equal(parseTrustProxy('loopback,uniquelocal'), 'loopback,uniquelocal');
  assert.equal(parseTrustProxy(undefined), 'loopback');
  assert.equal(parseTrustProxy('  '), 'loopback');
});

test('Retry-After berupa detik atau tanggal; yang tidak terbaca memakai jeda bawaan, bukan NaN', () => {
  const now = Date.parse('2026-12-12T15:00:00Z');
  assert.equal(retryAfterMs('120'), 120_000);
  assert.equal(retryAfterMs('Sat, 12 Dec 2026 15:02:00 GMT', 60_000, now), 120_000);
  assert.equal(retryAfterMs('Sat, 12 Dec 2026 14:00:00 GMT', 60_000, now), 0);
  assert.equal(retryAfterMs('segera'), 60_000);
  assert.equal(retryAfterMs(null, 0), 0);
});

test('halaman pemeliharaan berstatus 200 tidak tersimpan sebagai dokumen CAP', async (t) => {
  const path = '/api/public/cap/uji';
  const opts = { ttl: 60_000, auth: false, accept: 'application/xml' };
  const f = t.mock.method(globalThis, 'fetch', async () => new Response('<!doctype html><title>Pemeliharaan</title>', { status: 200 }));
  await assert.rejects(cached(path, opts), /bukan dokumen XML/);
  assert.equal(fetchedAtOf(path), null);
  f.mock.mockImplementation(async () => new Response('<?xml version="1.0"?><alert></alert>', { status: 200 }));
  assert.match((await cached(path, opts)).data, /<alert>/);
});

test('login yang belum terkirim (jaringan server mati) tidak menghabiskan jatah 1 kali per jam', async (t) => {
  // Sambungan putus di tengah: bisa saja sudah sampai, jadi jatahnya tetap dianggap terpakai
  const f = t.mock.method(globalThis, 'fetch', gagal('ECONNRESET'));
  await assert.rejects(cached('/api/v2/uji-a', { ttl: 0 }), /fetch failed/);
  assert.ok(kvGet(LOGIN), 'percobaan tercatat');
  for (let i = 0; i < 60; i++) await assert.rejects(cached('/api/v2/uji-a', { ttl: 0 }), /Login ditahan/);
  assert.equal(usageToday(), 0, 'permintaan yang tidak terkirim tidak memakan kuota, dan tidak ikut antre');

  db.prepare('DELETE FROM kv WHERE key = ?').run(LOGIN);
  f.mock.mockImplementation(gagal('ENOTFOUND'));
  await assert.rejects(cached('/api/v2/uji-b', { ttl: 0 }), /fetch failed/);
  assert.equal(kvGet(LOGIN), null, 'jatah login masih utuh');
  const before = f.mock.callCount();
  await assert.rejects(cached('/api/v2/uji-b', { ttl: 0 }), /ditahan/);
  assert.equal(f.mock.callCount(), before, 'dijeda sebentar, tidak langsung mencoba lagi');
});

test('login ditolak dengan Retry-After: tidak dicoba lagi sebelum waktunya, walau sudah lewat 1 jam', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 24 * 3600_000 });
  db.prepare('DELETE FROM kv WHERE key = ?').run(LOGIN);
  const f = t.mock.method(globalThis, 'fetch', async () => new Response('{"message":"Too Many Attempts."}', { status: 429, headers: { 'Retry-After': '7200' } }));
  const coba = (pesan) => assert.rejects(cached('/api/v2/uji-c', { ttl: 0 }), pesan);
  await coba(/Login gagal \(429\)/);
  t.mock.timers.tick(90 * 60_000);
  await coba(/Login ditahan/);
  assert.equal(f.mock.callCount(), 1, 'hanya satu permintaan login');
  t.mock.timers.tick(31 * 60_000);
  await coba(/Login gagal \(429\)/);
  assert.equal(f.mock.callCount(), 2);
});

test('basis data menunggu proses lain yang sedang menulis', () => {
  assert.equal(Object.values(db.prepare('PRAGMA busy_timeout').get())[0], 5000);
});
