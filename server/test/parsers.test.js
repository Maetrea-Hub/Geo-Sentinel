import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRecommendation, sectorReachKm, distanceKm, validLatLng, eventCoord, pointInPolygon } from '../src/geo.js';
import { parseCap, capContains, isActive } from '../src/cap.js';
import { parseFeatureText } from '../src/wms.js';
import { parseSeismic, groundKind } from '../src/history.js';
import { parseRain, rainCategory } from '../src/rain.js';

// Kutipan laporan resmi MAGMA, 12 Desember 2026
const MERAPI =
  '1. Potensi bahaya saat ini berupa guguran lava dan awanpanas pada sektor selatan-barat daya meliputi Sungai Boyong sejauh maksimal 5 km, Sungai Bedog, Krasak, Bebeng sejauh maksimal 7 km. Pada sektor tenggara meliputi Sungai Woro sejauh maksimal 3 km dan Sungai Gendol 5 km. Sedangkan lontaran material vulkanik bila terjadi letusan eksplosif dapat menjangkau radius 3 km dari puncak.\n2. Data pemantauan menunjukkan suplai magma masih berlangsung.';
const SEMERU =
  'Rekomendasi\n1. Tidak melakukan aktivitas apapun di sektor tenggara di sepanjang Besuk Kobokan, sejauh 13 km dari puncak (pusat erupsi). Di luar jarak tersebut, masyarakat tidak melakukan aktivitas pada jarak 500 meter dari tepi sungai (sempadan sungai) di sepanjang Besuk Kobokan karena berpotensi terlanda perluasan awan panas hingga jarak 17 km dari puncak dan aliran lahar.\n2. Tidak beraktivitas dalam radius 5 Km dari kawah/puncak Gunung Api Semeru karena rawan terhadap bahaya lontaran batu (pijar).';

test('radius: hanya pola "radius N km" yang menjadi lingkaran; larangan arah disimpan terpisah', () => {
  const m = parseRecommendation(MERAPI);
  assert.deepEqual(m.radii.map((r) => r.km), [3]);
  assert.deepEqual(m.sectors.map((s) => s.km).sort(), [3, 5, 7]);
  const s = parseRecommendation(SEMERU);
  assert.deepEqual(s.radii.map((r) => r.km), [5]);
  assert.ok(s.sectors.some((x) => x.km === 13) && s.sectors.some((x) => x.km === 17));
});

test('radius dalam meter, koma desimal, dan teks kosong', () => {
  assert.equal(parseRecommendation('Tidak mendekati kawah dalam radius 250 m.').radii[0].km, 0.25);
  assert.equal(parseRecommendation('di dalam radius 1,5 kilometer dari kawah').radii[0].km, 1.5);
  assert.deepEqual(parseRecommendation(null), { radii: [], sectors: [] });
});

test('larangan arah menjangkau titik di luar lingkaran, tetapi tidak di dalamnya', () => {
  const v = parseRecommendation(MERAPI);
  assert.equal(sectorReachKm(v, 4.8), 7);
  assert.equal(sectorReachKm(v, 2), null);
  assert.equal(sectorReachKm(v, 8), null);
});

test('jarak, batas wilayah, dan koordinat rusak dari sumber', () => {
  assert.ok(Math.abs(distanceKm(-6.2, 106.8, -7.8, 110.4) - 434) < 5);
  assert.equal(validLatLng(-8, 112), true);
  assert.equal(validLatLng(1.35, 150), false);
  assert.deepEqual(eventCoord(0, 0), [null, null]);
  assert.deepEqual(eventCoord('-8.1', '112.9'), [-8.1, 112.9]);
  assert.equal(pointInPolygon(0.5, 0.5, [[0, 0], [0, 1], [1, 1], [1, 0]]), true);
});

const CAP = (o = {}) => `<?xml version="1.0"?><alert xmlns="urn:oasis:names:tc:emergency:cap:1.2"><identifier>abc</identifier><sent>2026-12-12T10:00:00+07:00</sent><status>${o.status || 'Actual'}</status><msgType>${o.msgType || 'Alert'}</msgType>
<info><event>Letusan</event><headline>Semeru &amp; sekitarnya</headline><expires>${o.expires || '2099-01-01T00:00:00+07:00'}</expires><parameter><valueName>aviation_color_code</valueName><value>ORANGE</value></parameter>
<area><areaDesc>Radius 5 km</areaDesc><polygon>-8.2,112.8 -8.2,113.0 -8.0,113.0 -8.0,112.8 -8.2,112.8</polygon><circle>-8.108,112.92 5</circle><geocode><valueName>smithsonian</valueName><value>263300</value></geocode></area></info></alert>`;

test('CAP: area, masa berlaku, dan dokumen latihan atau yang dibatalkan', () => {
  const d = parseCap(CAP());
  assert.equal(d.headline, 'Semeru & sekitarnya');
  assert.equal(d.smithsonianId, 263300);
  assert.equal(d.parameters.aviation_color_code, 'ORANGE');
  assert.equal(capContains(d, -8.15, 112.95), true);
  assert.equal(capContains(d, -7.5, 110.4), false);
  assert.equal(isActive(d), true);
  assert.equal(isActive(parseCap(CAP({ expires: '2020-01-01T00:00:00+07:00' }))), false);
  assert.equal(isActive(parseCap(CAP({ status: 'Exercise' }))), false);
  assert.equal(isActive(parseCap(CAP({ msgType: 'Cancel' }))), false);
});

test('CAP: koordinat terbalik atau di luar Indonesia dibuang', () => {
  assert.deepEqual(parseCap(CAP().replace(/-8\.108,112\.92 5/, '112.92,-8.108 5')).areas[0].circles, []);
});

test('WMS: "tidak ada zona" dibedakan dari jawaban galat', () => {
  assert.deepEqual(parseFeatureText('no features were found\n'), []);
  assert.throws(() => parseFeatureText('<ServiceException>x</ServiceException>'));
  const t = `Results for FeatureType 'x':\n${'-'.repeat(44)}\nnama = SEMERU\nrekomendasi = baris satu\nbaris dua\nkosong = null\ngeom = [GEOMETRY (Polygon) with 5 points]\n${'-'.repeat(44)}\n`;
  assert.deepEqual(parseFeatureText(t), [{ nama: 'SEMERU', rekomendasi: 'baris satu\nbaris dua' }]);
});

test('kegempaan: teks laporan menjadi jumlah per jenis', () => {
  assert.deepEqual(parseSeismic(['4 kali gempa Hembusan dengan amplitudo 17 mm.', '1 kali gempa Tektonik Jauh dengan amplitudo 15 mm', '27 kali gempa Guguran dengan amplitudo 2 mm', '2 kali gempa Guguran dengan amplitudo 1 mm', 'Nihil']), { Hembusan: 4, 'Tektonik Jauh': 1, Guguran: 29 });
});

test('laporan gerakan tanah: kajian relokasi dipilah dari kejadian', () => {
  assert.equal(groundKind('Kajian Calon Lahan Relokasi Desa A'), 'relokasi');
  assert.equal(groundKind('Laporan Penyelidikan Gerakan Tanah di Kecamatan Tosari'), 'kejadian');
});

test('hujan: hari diberi label menurut waktu setempat, data bolong bukan 0 mm', () => {
  const data = { utc_offset_seconds: 25200, daily: { time: ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14'], precipitation_sum: [1, 2, 3, 60, null, 101] } };
  const r = parseRain(data, Date.parse('2026-12-11T18:00:00Z')); // sudah 12 Desember di WIB
  assert.equal(r.today, 60);
  assert.equal(r.past3, 6);
  assert.equal(r.next[0].mm, null);
  assert.deepEqual(r.days.map((d) => d.when), ['lalu', 'lalu', 'lalu', 'hari ini', 'depan', 'depan']);
  data.daily.precipitation_sum[1] = null;
  assert.equal(parseRain(data, Date.parse('2026-12-12T03:00:00Z')).past3, null);
  assert.deepEqual([rainCategory(49.9), rainCategory(50), rainCategory(100), rainCategory(100.1), rainCategory(null)], [null, 'lebat', 'lebat', 'sangat lebat', null]);
});
