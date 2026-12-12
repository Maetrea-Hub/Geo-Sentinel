import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapPoints, compactMap, daysFrom, getRainMap } from '../src/rain.js';
import { getPlaces } from '../src/places.js';
import { distanceKm } from '../src/geo.js';
import { db } from '../src/db.js';

test('titik peta: semua kota, celah jauh diisi kota kecil, dan tidak ada daerah yang tertinggal', async () => {
  const places = await getPlaces();
  const pts = mapPoints(places);
  assert.ok(pts.length > 300 && pts.length < 420, `jumlah titik ${pts.length}`);
  assert.ok(pts.length * 8 < 10_000 / 2, 'pemakaian harian di bawah separuh batas layanan');
  const jauh = places.filter((p) => p[3] === 2 && pts.every((x) => distanceKm(x.lat, x.lng, p[1], p[2]) >= 75));
  assert.deepEqual(jauh, []);
  assert.ok(pts.some((p) => p.name === 'Tiakur'));
});

test('hari mengikuti tanggal setempat; di luar rentang simpanan menjadi kosong, bukan 0', () => {
  const wib = { offset: 7 * 3600, from: '2026-12-12', mm: [1, 2, 3, 4] };
  const wit = { ...wib, offset: 9 * 3600 };
  const malam = Date.parse('2026-12-12T16:00:00Z'); // 23.00 WIB, tetapi sudah 13 Desember di WIT
  assert.deepEqual(daysFrom(wib, malam), [1, 2, 3]);
  assert.deepEqual(daysFrom(wit, malam), [2, 3, 4]);
  assert.deepEqual(daysFrom(wib, malam + 2 * 864e5), [3, 4, null]);
});

test('jawaban yang jumlah lokasinya tidak cocok ditolak', () => {
  const x = { utc_offset_seconds: 25200, daily: { time: ['2026-12-12'], precipitation_sum: [null] } };
  assert.deepEqual(compactMap([x], 1), [{ offset: 25200, from: '2026-12-12', mm: [null] }]);
  assert.throws(() => compactMap([x], 2));
  assert.throws(() => compactMap({ error: true }, 1));
});

test('sebagian permintaan gagal: titik lain tetap tampil dan kekurangannya bisa diketahui', async (t) => {
  t.mock.method(console, 'warn', () => {});
  let n = 0;
  let mati = false;
  t.mock.method(globalThis, 'fetch', async (u) => {
    n++;
    if (mati || n === 2) throw new Error('putus');
    const jumlah = new URL(u).searchParams.get('latitude').split(',').length;
    return new Response(JSON.stringify(Array.from({ length: jumlah }, () => ({ utc_offset_seconds: 25200, daily: { time: [new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)], precipitation_sum: [12.34, 5, 0, 1] } }))));
  });
  const r = await getRainMap();
  assert.equal(r.total - r.points.length, 100);
  assert.deepEqual(r.points[0].mm, [12.3, 5, 0]);
  mati = true;
  db.prepare("DELETE FROM kv WHERE key LIKE 'ext:rain:map%'").run();
  await assert.rejects(getRainMap());
});
