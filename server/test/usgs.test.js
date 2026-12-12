import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseUsgs, placeId, getUsgsQuakes } from '../src/usgs.js';
import { buildAlertsFor, pollOnce, getMonitor } from '../src/alerts.js';
import { db } from '../src/db.js';

const fitur = (o = {}) => ({
  id: o.id || 'us1',
  geometry: { coordinates: o.coords || [110.4, -7.6, 12.4] },
  properties: { mag: 5.04, place: '18 km NNE of Labuan Lombok, Indonesia', time: Date.now() - 600_000, type: 'earthquake', status: 'automatic', ids: `,${o.ids || o.id || 'us1'},`, url: 'https://earthquake.usgs.gov/earthquakes/eventpage/us1', tsunami: 1, ...o.props },
});

test('nama lokasi USGS diterjemahkan; pola lain apa adanya', () => {
  assert.equal(placeId('18 km NNE of Labuan Lombok, Indonesia'), '18 km utara timur laut dari Labuan Lombok');
  assert.equal(placeId('120 km SSE of Sarangani, Philippines'), '120 km selatan tenggara dari Sarangani, Filipina');
  assert.equal(placeId('Banda Sea'), 'Banda Sea');
  assert.equal(placeId('Pulau Pulau Tanimbar, Indonesia'), 'Pulau Pulau Tanimbar');
  assert.equal(placeId(null), 'lokasi tidak disebutkan');
});

test('hanya gempa di wilayah Indonesia yang diambil, terbaru dulu', () => {
  const r = parseUsgs({
    features: [
      fitur({ id: 'lama', props: { time: Date.now() - 864e5 } }),
      fitur({ id: 'baru' }),
      fitur({ id: 'meksiko', coords: [-94, 15.8, 80] }),
      fitur({ id: 'ledakan', props: { type: 'quarry blast' } }),
      fitur({ id: 'tanpa-mag', props: { mag: null } }),
    ],
  });
  assert.deepEqual(r.map((e) => e.id), ['baru', 'lama']);
  assert.equal(r[0].magnitude, 5);
  assert.equal(r[0].depthKm, 12);
  assert.ok(!('tsunami' in r[0]), 'penanda tsunami USGS tidak dibawa ke aplikasi');
  assert.throws(() => parseUsgs({ error: 'x' }));
});

test('tautan di luar usgs.gov tidak diteruskan', () => {
  assert.match(parseUsgs({ features: [fitur({ props: { url: 'javascript:alert(1)' } })] })[0].url, /^https:\/\/earthquake\.usgs\.gov\//);
});

const titik = { id: 1, user_id: 'u', label: 'Uji', lat: -7.6, lng: 110.4, radius_km: 50, kinds: 'volcano,earthquake,tsunami,ground' };
test('peringatan USGS: hanya di dalam geofence, berlabel sumbernya, tanpa pernyataan tsunami', async () => {
  const e = parseUsgs({ features: [fitur()] })[0];
  const a = await buildAlertsFor(titik, { type: 'usgs', e });
  assert.equal(a.kind, 'usgs');
  assert.equal(a.severity, 2);
  assert.match(a.title, /USGS, data awal/);
  assert.doesNotMatch(`${a.title} ${a.body} ${a.reasons.join(' ')}`, /tsunami|MAGMA|PVMBG/i);
  assert.equal(await buildAlertsFor({ ...titik, lat: -2 }, { type: 'usgs', e }), null);
  assert.equal(await buildAlertsFor({ ...titik, kinds: 'volcano' }, { type: 'usgs', e }), null);
  assert.equal((await buildAlertsFor(titik, { type: 'usgs', e: { ...e, magnitude: 6.1 } })).severity, 3);
});

test('gempa baru dikirim sekali; revisi berganti id tidak terkirim ulang; gempa > 6 jam hanya masuk riwayat', async (t) => {
  let feed = [fitur({ id: 'awal' })];
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (String(url).includes('usgs')) return new Response(JSON.stringify({ features: feed }), { status: 200 });
    throw new Error('sumber lain mati');
  });
  t.mock.method(console, 'warn', () => {});
  t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'log', () => {});
  db.prepare('INSERT INTO users (id, created_at) VALUES (?, ?)').run('u', Date.now());
  db.prepare('INSERT INTO points (user_id, label, lat, lng, radius_km, kinds, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run('u', 'Uji', -7.6, 110.4, 50, 'earthquake', Date.now());
  const putaran = async () => {
    db.prepare("DELETE FROM kv WHERE key LIKE 'ext:usgs%'").run();
    await pollOnce();
    return db.prepare("SELECT delivered FROM alerts WHERE kind = 'usgs' ORDER BY id").all().map((r) => JSON.parse(r.delivered));
  };
  assert.equal((await putaran()).length, 0, 'putaran pertama hanya mencatat');
  feed = [fitur({ id: 'at01', ids: 'at01' }), ...feed];
  assert.deepEqual(await putaran(), [{}], 'gempa baru dikirim');
  feed = [fitur({ id: 'us99', ids: 'at01,us99', props: { mag: 5.3, status: 'reviewed' } }), feed[1]];
  assert.equal((await putaran()).length, 1, 'revisi tidak dikirim ulang');
  feed = [fitur({ id: 'telat', props: { time: Date.now() - 7 * 3600_000 } }), ...feed];
  assert.deepEqual((await putaran()).at(-1), { late: true });
  assert.ok(getMonitor().sources.find((s) => s.key === 'usgs').lastOkAt);
});

test('feed mati: salinan lama diberi label, tanpa salinan menjadi galat', async (t) => {
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('mati');
  });
  db.prepare("UPDATE kv SET fetched_at = ? WHERE key LIKE 'ext:usgs%'").run(Date.now() - 3600_000);
  assert.equal((await getUsgsQuakes()).meta.stale, true);
  db.prepare("DELETE FROM kv WHERE key LIKE 'ext:usgs%'").run();
  await assert.rejects(getUsgsQuakes());
});
