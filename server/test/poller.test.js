// Putaran pemantau penuh dengan sumber tiruan: dokumen CAP yang gagal dulu, dan ubin peta yang macet.
import { test, before, mock } from 'node:test';
import assert from 'node:assert/strict';
import { db, kvSet } from '../src/db.js';
import { pollOnce } from '../src/alerts.js';
import { wmsTile, pointZones, availablePeriods, wmsLayers } from '../src/wms.js';

const ID = 'aaaaaaaa-1111-4111-8111-111111111111';
const iso = (ms) => `${new Date(ms + 7 * 3600_000).toISOString().slice(0, 19)}+07:00`;
const S = { feed: '', capFail: 0, asked: 0, sent: [], tileHang: false, legendFail: false };
const now = Date.now();
const DOC = `<alert><identifier>${ID}</identifier><sent>${iso(now - 600_000)}</sent><status>Actual</status><msgType>Alert</msgType><info><headline>Semeru — Volcanic Eruption — Level III (Siaga)</headline><expires>${iso(now + 6 * 3600_000)}</expires><instruction>Ikuti arahan PVMBG.</instruction><area><areaDesc>Radius 5 km</areaDesc><polygon>-8.2,112.8 -8.2,113.0 -8.0,113.0 -8.0,112.8 -8.2,112.8</polygon></area></info></alert>`;

before(() => {
  for (const m of ['warn', 'error', 'log']) mock.method(console, m, () => {});
  mock.method(globalThis, 'fetch', (u, o = {}) => {
    const url = new URL(u);
    const p = url.pathname;
    const json = (x) => Promise.resolve(new Response(JSON.stringify(x), { status: 200 }));
    const text = (x, type) => Promise.resolve(new Response(x, { status: 200, headers: { 'content-type': type } }));
    if (url.host === 'ntfy.contoh.id') {
      S.sent.push(JSON.parse(o.body));
      return json({});
    }
    if (p === '/api/login/stakeholder') return json({ token: 'T', expired_at: 'x' });
    if (p.endsWith('/map-layer/wms')) {
      if (url.searchParams.get('request') === 'GetMap' && S.tileHang) return new Promise(() => {});
      if (url.searchParams.get('request') === 'GetLegendGraphic') return S.legendFail ? Promise.reject(new TypeError('fetch failed')) : text('x', 'image/png');
      return text('no features were found\n', 'text/plain');
    }
    if (p.endsWith('/cap/feed')) return text(`<feed>${S.feed}</feed>`, 'application/atom+xml');
    if (p.endsWith(`/cap/ven/${ID}`)) {
      S.asked++;
      if (S.capFail-- > 0) return Promise.resolve(new Response('x', { status: 500 }));
      return text(DOC, 'application/xml');
    }
    if (p.endsWith('/volcano/list')) return json([{ ga_code: 'SMR', ga_nama_gapi: 'Semeru', ga_lat_gapi: -8.108, ga_lon_gapi: 112.92, ga_status: 3 }]);
    if (p.endsWith('/volcano/var')) return json([]);
    if (p.endsWith('/volcano/ven')) return json({ data: S.feed ? [{ id: ID, code_ga: 'SMR', nama_gunung_api: 'Semeru', latitude: -8.108, longitude: 112.92, iso_datetime: new Date(now - 600_000).toISOString(), local_datetime: '2026-12-12 10:00:00', time_zone: 'WIB', tingkat_aktivitas: 'Level III (Siaga)' }] : [] });
    return json({ data: [], meta: { total: 0 }, features: [] });
  });
  db.prepare('INSERT INTO users (id, created_at, ntfy_topic) VALUES (?, 1, ?)').run('u', 'topik');
  db.prepare('INSERT INTO points (user_id, label, lat, lng, radius_km, created_at) VALUES (?, ?, -8.15, 112.95, 25, 1)').run('u', 'Uji');
});

const putaran = async () => {
  db.prepare("DELETE FROM kv WHERE key LIKE '%cap/feed%' OR key LIKE '%volcano/ven?%' OR key LIKE 'ext:%'").run();
  await pollOnce();
  return S.sent.length;
};

test('dokumen CAP gagal dua putaran lalu pulih: terkirim tepat sekali, lengkap dengan area resmi', async () => {
  assert.equal(await putaran(), 0, 'putaran pertama hanya mencatat keadaan awal');
  S.feed = `<entry><id>urn:magma:ven:${ID}</id><title>Semeru — Volcanic Eruption</title><updated>${iso(now - 600_000)}</updated></entry>`;
  S.capFail = 2;
  assert.deepEqual([await putaran(), await putaran(), await putaran(), await putaran()], [0, 0, 1, 1]);
  assert.match(S.sent[0].title, /DI DALAM AREA/);
  assert.match(S.sent[0].message, /Arahan resmi: Ikuti arahan PVMBG/);
  assert.match(S.sent[0].message, /bukan kanal peringatan resmi PVMBG/);
  assert.equal(S.sent[0].priority, 5);
});

test('8 ubin peta macet: pemeriksaan zona titik tetap terjawab', async () => {
  S.tileHang = true;
  for (let i = 0; i < 8; i++) wmsTile(0, 10, 800 + i, 530).catch(() => {});
  const t = Date.now();
  const z = await pointZones(-6.123, 106.456);
  assert.ok(Date.now() - t < 2000);
  assert.equal(z.recommendation.fields, null);
  const d = new Date(Date.now() + 7 * 3600_000);
  assert.equal(z.forecast.period, `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}`, 'prakiraan selalu bulan berjalan');
});

test('pemeriksaan bulan prakiraan gagal: bulan yang sudah diketahui tidak hilang', async () => {
  const L = wmsLayers().find((x) => x.template);
  const lama = await availablePeriods(L);
  assert.equal(lama.length, 14);
  S.legendFail = true;
  db.prepare("UPDATE kv SET fetched_at = 0 WHERE key LIKE 'wms:periods:%'").run();
  assert.deepEqual(await availablePeriods(L), lama, 'daftar lama langsung dipakai');
  await new Promise((r) => setTimeout(r, 100));
  assert.deepEqual(await availablePeriods(L), lama, 'dan tidak tergantikan daftar kosong');
});
