import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAdvice, RULES } from '../src/advice.js';

const NOW = Date.parse('2026-12-12T08:00:00Z');
const gunung = (o = {}) => ({ code: 'SMR', name: 'Semeru', status: 3, statusLabel: 'Level III (Siaga)', distanceKm: 8, direction: 'tenggara', radii: [{ km: 5, quote: 'radius 5 km' }], sectors: [], insideRadius: false, sectorKm: null, marginKm: 3, ...o });
const titik = (o = {}) => ({
  activeCap: [],
  officialZones: { recommendation: { fields: null }, forecast: { fields: null } },
  hazards: { volcano: null, groundMovement: null, earthquake: null, tsunami: null },
  nearbyVolcanoes: [],
  nearbyGroundMovements: [],
  meta: { volcanoes: { fetchedAt: '2026-12-12T07:55:00Z' }, krb: {}, checks: { cap: 'ok', recommendation: true, forecast: true } },
  ...o,
});
const hujan = (lalu, kini, besok, lusa) => {
  const kat = (mm) => (mm > 100 ? 'sangat lebat' : mm >= 50 ? 'lebat' : null);
  const d = (date, when, mm) => ({ date, when, mm, category: kat(mm) });
  return { days: [d('2026-12-09', 'lalu', 0), d('2026-12-10', 'lalu', 0), d('2026-12-11', 'lalu', lalu), d('2026-12-12', 'hari ini', kini), d('2026-12-13', 'depan', besok), d('2026-12-14', 'depan', lusa)], meta: { source: 'Open-Meteo.com' } };
};
const jalankan = (a, o = {}) => buildAdvice(a, { rain: hujan(0, 0, 0, 0), now: NOW, ...o });
const ids = (r, g) => (g ? r.advice[g] : Object.values(r.advice).flat()).map((x) => x.id);
const lereng = (nilai, o = {}) => titik({ hazards: { volcano: null, groundMovement: { susceptibility: nilai }, earthquake: null, tsunami: null }, ...o });

test('di dalam radius larangan: saran pertama melarang beraktivitas dan mengutip rekomendasi resmi', () => {
  const r = jalankan(titik({ nearbyVolcanoes: [gunung({ distanceKm: 4, insideRadius: true })] }), { recommendations: { SMR: 'Rekomendasi\nTidak beraktivitas dalam radius 5 km.' } });
  assert.equal(r.advice.now[0].id, 'zona-larangan');
  assert.match(r.conclusion[0], /di dalam wilayah larangan resmi G\. Semeru, yang berstatus Level III \(Siaga\)/);
  assert.equal(r.advice.now[0].sources[0].quote, 'Tidak beraktivitas dalam radius 5 km.');
});

test('zona pada peta rekomendasi berlaku walau titik di luar lingkaran radius', () => {
  const fields = [{ label: 'Gunung api', value: 'SEMERU' }, { label: 'Rekomendasi', value: 'Tidak melakukan aktivitas di sepanjang Bes' }];
  const r = jalankan(titik({ nearbyVolcanoes: [gunung()], officialZones: { recommendation: { fields }, forecast: { fields: null } } }));
  assert.equal(r.advice.now[0].id, 'zona-larangan');
  assert.ok(r.advice.now[0].sources[0].quote.endsWith('…'), 'teks yang terpotong di sumber harus ditandai');
});

test('larangan arah tertentu ditulis belum pasti, bukan di luar larangan', () => {
  const r = jalankan(titik({ nearbyVolcanoes: [gunung({ sectorKm: 13, sectors: [{ km: 13, quote: 'sektor tenggara sejauh 13 km' }] })] }));
  assert.ok(ids(r, 'now').includes('cocokkan-arah'));
  assert.match(r.conclusion[0], /Belum bisa dipastikan/);
  assert.ok(!r.conclusion.join(' ').includes('Tidak ada larangan'));
});

test('sumber gagal: ada saran cek ulang dan kesimpulan tidak pernah menyatakan bersih', () => {
  for (const [checks, rain, kata] of [
    [{ cap: 'failed', recommendation: true, forecast: true }, hujan(0, 0, 0, 0), 'peringatan resmi (CAP)'],
    [{ cap: 'partial', recommendation: true, forecast: true }, hujan(0, 0, 0, 0), 'sebagian peringatan resmi (CAP)'],
    [{ cap: 'ok', recommendation: false, forecast: true }, hujan(0, 0, 0, 0), 'zona rekomendasi gunung api'],
    [{ cap: 'ok', recommendation: true, forecast: false }, hujan(0, 0, 0, 0), 'prakiraan gerakan tanah'],
    [{ cap: 'ok', recommendation: true, forecast: true }, null, 'curah hujan'],
  ]) {
    const r = jalankan(titik({ meta: { volcanoes: {}, krb: {}, checks } }), { rain });
    assert.ok(ids(r, 'now').includes('cek-ulang'), kata);
    assert.ok(r.unchecked.includes(kata), kata);
    assert.ok(!r.conclusion.join(' ').includes('Tidak ada larangan'), kata);
    assert.ok(r.conclusion.at(-1).includes('belum lengkap'), kata);
  }
});

test('salinan lama juga memunculkan cek ulang', () => {
  const r = jalankan(titik({ meta: { volcanoes: { stale: true }, krb: {}, checks: { cap: 'ok', recommendation: true, forecast: true } } }));
  assert.ok(ids(r, 'now').includes('cek-ulang'));
  assert.equal(r.meta.stale, true);
});

test('hujan dimatikan di server bukan kegagalan sumber', () => {
  const r = jalankan(titik(), { rain: null, rainChecked: false });
  assert.deepEqual(r.unchecked, []);
});

test('saran lereng hanya mendesak bila hujan ≥ 50 mm dan zona menengah ke atas', () => {
  assert.ok(ids(jalankan(lereng('Tinggi'), { rain: hujan(0, 50, 0, 0) }), 'now').includes('lereng-hujan'));
  assert.ok(ids(jalankan(lereng('Menengah'), { rain: hujan(60, 0, 0, 0) }), 'now').includes('lereng-hujan'));
  assert.ok(!ids(jalankan(lereng('Tinggi'), { rain: hujan(0, 49.9, 0, 0) })).includes('lereng-hujan'));
  assert.ok(ids(jalankan(lereng('Tinggi'), { rain: hujan(0, 49.9, 0, 0) }), 'watch').includes('pantau-hujan'));
  for (const n of ['Rendah', 'Sangat Rendah']) assert.ok(!ids(jalankan(lereng(n), { rain: hujan(0, 120, 0, 0) })).includes('lereng-hujan'), n);
});

test('prakiraan bulanan PVMBG yang tinggi berlaku walau zona dasarnya rendah', () => {
  const a = lereng('Rendah', { officialZones: { recommendation: { fields: null }, forecast: { fields: [{ label: 'Prakiraan potensi gerakan tanah', value: 'Tinggi' }] } } });
  assert.ok(ids(jalankan(a, { rain: hujan(0, 0, 80, 0) }), 'now').includes('lereng-hujan'));
  assert.match(jalankan(a).conclusion.join(' '), /prakiraan PVMBG untuk gerakan tanah bulan ini tinggi/);
});

test('lahar: hanya bila rekomendasi resmi menyebutnya, dan menggantikan saran lembah yang umum', () => {
  const a = titik({ nearbyVolcanoes: [gunung({ insideRadius: true, distanceKm: 4 })] });
  const ada = jalankan(a, { recommendations: { SMR: 'Waspadai lahar di sungai.' }, rain: hujan(0, 0, 70, 0) });
  assert.ok(ids(ada, 'now').includes('lahar-hujan') && !ids(ada).includes('lembah-sungai') && !ids(ada).includes('pantau-lahar'));
  const tanpa = jalankan(a, { recommendations: { SMR: 'Jangan mendekati kawah.' }, rain: hujan(0, 0, 70, 0) });
  assert.ok(!ids(tanpa).includes('lahar-hujan') && ids(tanpa, 'now').includes('lembah-sungai'));
});

test('gempa susulan: hanya 7 hari terakhir dan dalam 100 km', () => {
  const q = (hari, km) => [{ magnitude: 5.4, distanceKm: km, at: NOW - hari * 864e5, time: '2026-12-10 00:00:00', timeZone: 'WIB', url: null }];
  assert.ok(ids(jalankan(titik(), { quakes: q(6, 90) }), 'now').includes('gempa-susulan'));
  assert.ok(!ids(jalankan(titik(), { quakes: q(8, 90) })).includes('gempa-susulan'));
  assert.ok(!ids(jalankan(titik(), { quakes: q(1, 101) })).includes('gempa-susulan'));
});

test('kajian lahan relokasi bukan kejadian longsor', () => {
  const g = (kind) => titik({ nearbyGroundMovements: [{ id: 'x', kind, title: 'Laporan', time: '2026-11-01 00:00:00', distanceKm: 3, url: 'https://magma.esdm.go.id/x' }] });
  assert.ok(ids(jalankan(g('kejadian'))).includes('laporan-longsor'));
  assert.ok(!ids(jalankan(g('relokasi'))).includes('laporan-longsor'));
});

test('zona tsunami: BMKG disebut sebagai pemberi peringatan dini', () => {
  const r = jalankan(titik({ hazards: { volcano: null, groundMovement: null, earthquake: null, tsunami: { unsur: 'Tinggi' } } }));
  assert.ok(r.advice.watch.some((x) => x.id === 'pantau-tsunami' && /BMKG/.test(x.text)));
});

test('setiap saran punya alasan, aturan, dan sumber; kata "aman" tidak pernah dipakai', () => {
  const penuh = titik({
    activeCap: [{ kind: 'ven', headline: 'Semeru', url: 'https://magma.esdm.go.id/y' }],
    hazards: { volcano: { zone: 'KRB III', level: 3, volcanoName: 'SEMERU' }, groundMovement: { susceptibility: 'Tinggi' }, earthquake: { zone: 'Kawasan Rawan Bencana Gempabumi Tinggi' }, tsunami: {} },
    nearbyVolcanoes: [gunung({ insideRadius: true, distanceKm: 4 }), gunung({ code: 'BRO', name: 'Bromo', status: 2, statusLabel: 'Level II (Waspada)', radii: [], insideRadius: null, distanceKm: 23 }), gunung({ code: 'MER', name: 'Merapi', sectorKm: 7, distanceKm: 6, sectors: [{ km: 7, quote: 'sejauh 7 km' }] })],
    nearbyGroundMovements: [{ id: 'x', kind: 'kejadian', title: 'Laporan', time: '2026-11-01 00:00:00', distanceKm: 3, url: 'https://magma.esdm.go.id/x' }],
    meta: { volcanoes: { stale: true }, krb: {}, checks: { cap: 'partial', recommendation: true, forecast: true } },
  });
  const muncul = new Set();
  for (const rain of [hujan(0, 0, 0, 0), hujan(120, 60, 60, 60)]) {
    const r = jalankan(penuh, { rain, recommendations: { SMR: 'Waspadai lahar.' }, quakes: [{ magnitude: 6, distanceKm: 10, at: NOW - 864e5, time: '2026-12-11 08:00:00', timeZone: 'WIB', url: null }] });
    for (const x of Object.values(r.advice).flat()) {
      muncul.add(x.id);
      assert.ok(x.text && x.rule && x.because.length && x.sources.length, x.id);
      for (const s of x.sources) assert.ok(s.title && s.url, x.id);
      assert.doesNotMatch(`${x.text} ${x.rule} ${x.because.join(' ')}`, /\baman\b/i, x.id);
    }
    assert.doesNotMatch(r.conclusion.join(' '), /\baman\b/i);
    assert.ok(r.conclusion.length <= 3);
  }
  assert.deepEqual(RULES.map((x) => x.id).filter((id) => !muncul.has(id)), [], 'semua aturan harus bisa muncul');
});

test('tanpa bahaya tercatat: hanya panduan umum', () => {
  assert.deepEqual(ids(jalankan(titik())), ['rencana-keluarga', 'info-resmi']);
});
