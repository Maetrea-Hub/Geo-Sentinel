import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ranks, spearman } from '../src/stats.js';
import { relate, judge, seismicPatterns, sizePatterns, provinceProfiles } from '../src/patterns.js';
import { syncVar, todayWib, eruptionSize, storeEruptions } from '../src/history.js';
import { db, kvSet } from '../src/db.js';

const near = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
const tambah = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** Pembangkit acak tetap (mulberry32) supaya hasil uji selalu sama. */
function acak(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('peringkat: nilai sama mendapat rata-rata', () => {
  assert.deepEqual(ranks([10, 20, 20, 5]), [2, 3.5, 3.5, 1]);
});

test('Spearman cocok dengan contoh yang sudah diketahui (ρ = −29/165)', () => {
  const iq = [106, 100, 86, 101, 99, 103, 97, 113, 112, 110];
  const tv = [7, 27, 2, 50, 28, 29, 20, 12, 6, 17];
  near(spearman(iq, tv).rho, -29 / 165, 1e-9);
  assert.equal(spearman(iq, new Array(10).fill(3)), null, 'deret tetap tidak punya korelasi');
  assert.equal(spearman([1, 2], [1, 2]), null, 'data terlalu sedikit');
});

const deret = (n, f) => Array.from({ length: n }, (_, i) => ({ date: tambah('2026-09-01', i), ...f(i) }));

const adaPola = (hari) => relate(hari).pairs.some((p) => p.verdict === 'pola');
const alarmPalsu = (buat) => {
  let n = 0;
  for (let s = 0; s < 200; s++) if (adaPola(buat(acak(s + 1)))) n++;
  return n / 200;
};

test('data acak → tidak terlihat pola (termasuk deret yang mirip hari ke hari)', () => {
  const rasio = alarmPalsu((r) => {
    let a = 10;
    let b = 20;
    return deret(90, () => {
      a = 0.7 * a + r() * 10;
      b = 0.7 * b + r() * 20;
      return { counts: { 'Letusan/Erupsi': Math.round(a), Hembusan: Math.round(b), Guguran: Math.round(r() * 15) } };
    });
  });
  assert.ok(rasio <= 0.05, `alarm palsu ${rasio}`);
});

test('dua deret yang sama-sama naik tetapi tidak berhubungan: ditandai tren, bukan pola', () => {
  const buat = (r) => deret(90, (i) => ({ counts: { 'Letusan/Erupsi': Math.round(i + r() * 30), Hembusan: Math.round(2 * i + r() * 60) } }));
  assert.equal(relate(buat(acak(3))).pairs[0].verdict, 'tren');
  assert.ok(relate(buat(acak(3))).pairs[0].rho > 0.6, 'angka aslinya memang tinggi');
  const rasio = alarmPalsu(buat);
  assert.ok(rasio <= 0.05, `alarm palsu ${rasio}`);
});

test('pola yang nyata ditemukan beserta arah dan selisih harinya', () => {
  const r = acak(7);
  const gempa = Array.from({ length: 95 }, () => Math.round(r() * 40));
  const x = relate(deret(95, (i) => ({ counts: { Hembusan: gempa[i], 'Letusan/Erupsi': (gempa[i - 2] ?? 0) + Math.round(r() * 6), 'Tektonik Jauh': 30 } })));
  const p = x.pairs[0];
  assert.deepEqual([p.a, p.b, p.lag, p.verdict], ['Hembusan', 'Letusan/Erupsi', 2, 'pola']);
  assert.ok(p.rho > 0.8 && p.rhoFlat > 0.8);
  assert.deepEqual(x.types.map((t) => t.type), ['Letusan/Erupsi', 'Hembusan'], 'gempa tektonik tidak dibandingkan');
  assert.deepEqual(x.others, [{ type: 'Tektonik Jauh', total: 2850, active: 95, reason: 'tektonik' }], 'tetapi tetap bisa dilihat grafiknya');
  assert.equal(x.tests, 7);
});

test('jenis gempa yang terlalu sedikit tidak dibandingkan, dengan alasannya', () => {
  const x = relate(deret(40, (i) => ({ counts: { Hembusan: i, Guguran: i + 1, 'Low Frequency': i < 6 ? 2 : 0, Harmonik: 0 } })));
  assert.deepEqual(x.others, [{ type: 'Low Frequency', total: 12, active: 6, reason: 'sedikit' }]);
  assert.equal(x.pairs.length, 1);
});

test('penilaian: kedua uji harus searah dan cukup kuat', () => {
  const s = (rho, p) => ({ rho, p });
  assert.equal(judge(s(0.6, 1e-6), s(0.4, 0.001), 10), 'pola');
  assert.equal(judge(s(0.6, 1e-6), s(0.1, 0.5), 10), 'tren');
  assert.equal(judge(s(0.6, 1e-6), s(-0.4, 0.001), 10), 'tren');
  assert.equal(judge(s(0.6, 0.01), s(0.5, 0.001), 10), 'tidak');
  assert.equal(judge(null, null, 1), 'tidak');
});

test('hari tanpa laporan harian dilewati, bukan dihitung 0', () => {
  const p = relate(deret(60, (i) => ({ counts: i % 2 ? null : { 'Letusan/Erupsi': i % 7, Hembusan: (i % 7) + 1 } }))).pairs[0];
  assert.equal(p.n, 30);
  assert.equal(p.rhoFlat, null, 'tidak ada dua hari berurutan, jadi uji tanpa tren tidak bisa dihitung');
  assert.equal(p.verdict, 'tren');
});

const gunung = [{ code: 'AAA', name: 'A', lat: 0, lng: 120, province: 'Maluku Utara', status: 2 }, { code: 'BBB', name: 'B', lat: -8, lng: 112, province: 'Jawa Timur', status: 1 }];
test('gunung yang dibandingkan: ≥ 30 laporan harian dan ≥ 2 jenis gempa, termasuk yang tidak sedang meletus', () => {
  const ins = db.prepare('INSERT INTO var_reports (code, notice, date, daily, counts) VALUES (?, ?, ?, ?, ?)');
  const isi = (code, hari, f) => {
    for (let i = 0; i < hari; i++) ins.run(code, `${i}`, tambah('2026-12-11', -i), 1, JSON.stringify(f(i)));
  };
  isi('AAA', 40, (i) => ({ 'Vulkanik Dalam': i, 'Vulkanik Dangkal': i + 2 }));
  isi('BBB', 29, (i) => ({ Hembusan: i, Guguran: i }));
  isi('CCC', 60, (i) => ({ Hembusan: i, Guguran: i < 9 ? 20 : 0, 'Tektonik Jauh': 9 }));
  ins.run('AAA', 'x', '2026-12-11', 0, '{"Vulkanik Dalam":999}'); // laporan 6 jam tidak dicampur dengan laporan harian
  const r = seismicPatterns(['AAA', 'BBB', 'CCC'].map((code) => ({ code, name: code, status: 2 })), '2026-12-11');
  assert.deepEqual(r.map((v) => [v.code, v.reportDays, v.pairs.length]), [['AAA', 40, 1]]);
  assert.equal(r[0].days.at(-1).counts['Vulkanik Dalam'], 0);
});

test('ukuran letusan dibaca dari teks resmi; abu yang tidak teramati tetap kosong', () => {
  const instrumental = 'Erupsi ini terekam di seismograf dengan amplitudo maksimum 22.0 mm dan durasi 121.0 detik.';
  assert.deepEqual(eruptionSize({ visual: 'Tinggi kolom abu teramati ± 600 m di atas puncak (± 4276 m di atas permukaan laut).', instrumental }), { ashM: 600, ampMm: 22, durS: 121 });
  assert.equal(eruptionSize({ visual: 'tinggi kolom abu teramati ± 1.200 m di atas puncak' }).ashM, 1200);
  assert.deepEqual(eruptionSize({ visual: 'Visual letusan tidak teramati.', instrumental: '' }), { ashM: null, ampMm: null, durS: null });
});

test('ukuran letusan: hubungan nyata ditemukan, letusan tanpa tinggi abu tidak dihitung', () => {
  const r = acak(11);
  storeEruptions(
    Array.from({ length: 80 }, (_, i) => {
      const dur = 30 + Math.round(r() * 100);
      return { id: `e${i}`, code: 'AAA', name: 'A', lat: null, lng: null, level: null, url: null, time: new Date(Date.UTC(2026, 10, 1, i)).toISOString(), visual: i % 4 ? `tinggi kolom abu teramati ± ${dur * 10 + Math.round(r() * 200)} m di atas puncak` : 'tidak teramati', instrumental: `amplitudo maksimum ${Math.round(r() * 30) + 1} mm dan durasi ${dur} detik` };
    })
  );
  const [v, ...lain] = sizePatterns(gunung);
  assert.equal(lain.length, 0);
  assert.deepEqual([v.code, v.points.length, v.reports], ['AAA', 60, 80]);
  assert.deepEqual(v.measures.map((m) => [m.key, m.verdict]), [['dur', 'pola'], ['amp', 'tidak']]);
  assert.ok(v.points[0].time < v.points.at(-1).time);
});

test('profil provinsi: kajian relokasi tidak dihitung sebagai kejadian longsor', () => {
  const r = provinceProfiles(gunung, [{ name: 'TERNATE-MALUT', title: '' }], [{ region: 'JAWA TIMUR', title: 'Laporan gerakan tanah' }, { region: 'JAWA TIMUR', title: 'Kajian lahan relokasi' }]);
  const malut = r.find((x) => x.province === 'MALUKU UTARA');
  assert.deepEqual([malut.raised, malut.quakes, malut.hazards], [1, 1, 2]);
  assert.equal(r.find((x) => x.province === 'JAWA TIMUR').landslides, 1);
});

test('laporan harian gunung: hari yang terlewat saat tidak dibuka ikut dilengkapi', async (t) => {
  const today = todayWib();
  kvSet('auth:token', { token: 'uji', expiredAt: null });
  // Sumber: 1 laporan harian per hari, 5 per halaman, terbaru dulu
  const semua = Array.from({ length: 60 }, (_, i) => tambah(today, -i));
  let halaman = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    const page = Number(new URL(url).searchParams.get('page'));
    halaman.push(page);
    const data = semua.slice((page - 1) * 5, page * 5).map((d) => ({ noticenumber: `${d.replace(/-/g, '')}2400`, tanggal: d, gempa: { deskripsi: ['3 kali gempa Hembusan dengan amplitudo 2 mm.'] } }));
    return new Response(JSON.stringify({ data, meta: { last_page: 12 } }), { status: 200 });
  });
  const hariTersimpan = () => db.prepare('SELECT COUNT(DISTINCT date) n FROM var_reports WHERE code = ? AND date >= ?').get('ZZZ', tambah(today, -20)).n;
  // Arsip lama berhenti 12 hari lalu
  const ins = db.prepare('INSERT INTO var_reports (code, notice, date, daily, counts) VALUES (?, ?, ?, 1, ?)');
  for (let i = 12; i < 40; i++) ins.run('ZZZ', `${tambah(today, -i).replace(/-/g, '')}2400`, tambah(today, -i), '{}');
  await syncVar('ZZZ', 20);
  assert.equal(hariTersimpan(), 21, 'celah 12 hari terisi');
  assert.deepEqual(halaman, [1, 2, 3], 'berhenti begitu menyambung dengan arsip lama');
  halaman = [];
  db.prepare("DELETE FROM kv WHERE key LIKE 'api:/api/v2/volcano/var/ZZZ%'").run();
  await syncVar('ZZZ', 20);
  assert.deepEqual(halaman, [1], 'bila sudah lengkap cukup halaman terbaru');
});
