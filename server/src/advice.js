// Saran mitigasi: sistem pakar berbasis aturan. Tanpa model bahasa dan tanpa layanan luar, jadi jalan di hosting mana pun.
// Setiap saran = satu aturan JIKA … MAKA …, dengan data pemicunya dan sumber yang bisa dicek.
// Batasan: tidak menafsirkan status gunung api, tidak menghitung tingkat risiko, tidak meramalkan. Data yang gagal diperiksa
// menghasilkan saran "cek ulang", tidak pernah dianggap bersih.
import { analyzePoint, getVolcanoes, getEarthquakes } from './services.js';
import { getRain, rainEnabled } from './rain.js';
import { distanceKm } from './geo.js';

const DAY = 864e5;
const NEAR_KM = 50; // jarak "gunung di sekitar" untuk saran abu vulkanik; pilihan aplikasi, bukan batas resmi
const QUAKE_KM = 100;
const QUAKE_DAYS = 7;

const BNPB_URL = 'https://luk.tsipil.ugm.ac.id/artikel/2017BNPB-BukuSakuTanggapTangkasTangguhBencana.pdf';
/** Panduan umum BNPB; `quote` disalin apa adanya dari halaman yang disebut. */
const bnpb = (page, quote) => ({ title: `Buku Saku Menghadapi Bencana, BNPB 2017, hlm. ${page}`, url: BNPB_URL, quote });

const titleCase = (t) =>
  String(t || '')
    .toLowerCase()
    .replace(/(^|\s)\S/g, (c) => c.toUpperCase());
const num = (n) => Number(n).toLocaleString('id-ID', { maximumFractionDigits: 1 });
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} dan ${a.at(-1)}`);
const field = (fields, label) => fields?.find((f) => f.label === label)?.value || null;
const sameName = (a, b) => String(a || '').trim().toUpperCase() === String(b || '').trim().toUpperCase();
const levelOf = (t) => (/sangat\s*rendah/i.test(t || '') ? 0 : /tinggi/i.test(t || '') ? 3 : /menengah/i.test(t || '') ? 2 : /rendah/i.test(t || '') ? 1 : null);
// Teks zona dari peta resmi terpotong di sumbernya: tandai, jangan disambung sendiri
const ellipsis = (t) => (/[.!?)\]]$/.test(t) ? t : `${t}…`);

/** Semua hal yang dipakai aturan, dikumpulkan sekali dari analisis titik dan hujan. */
export function gatherFacts(a, { rain = null, rainChecked = true, recommendations = {}, quakes = [], now = Date.now() } = {}) {
  const near = a.nearbyVolcanoes || [];
  const byName = (n) => near.find((v) => sameName(v.name, n));
  const recSource = (v, fallback) => ({
    title: `Rekomendasi resmi PVMBG untuk G. ${v.name}`,
    url: v.code ? `#/gunung/${v.code}` : 'https://magma.esdm.go.id',
    quote: recommendations[v.code]?.replace(/^\s*Rekomendasi\s*\n/i, '') || (fallback ? ellipsis(fallback) : null),
  });

  // Wilayah larangan resmi: zona pada peta rekomendasi, atau lingkaran radius di teks rekomendasi
  const zones = [];
  const rec = a.officialZones?.recommendation?.fields;
  if (rec) {
    const name = field(rec, 'Gunung api');
    const v = byName(name) || { name: titleCase(name), code: null, statusLabel: field(rec, 'Status saat zona ditetapkan') };
    zones.push({ v, because: `Peta rekomendasi resmi MAGMA: titik ini berada di dalam zona rekomendasi G. ${v.name}.`, source: recSource(v, field(rec, 'Rekomendasi')) });
  }
  for (const v of near) {
    if (!v.insideRadius || zones.some((z) => z.v === v)) continue;
    zones.push({ v, because: `Jarak ke puncak G. ${v.name} ${num(v.distanceKm)} km, radius pada rekomendasi resmi ${num(v.radii[0].km)} km.`, source: recSource(v, v.radii[0].quote) });
  }
  const sectors = near.filter((v) => v.sectorKm && !zones.some((z) => z.v === v));

  const krb = a.hazards?.volcano || null;
  const krbVolcano = krb ? byName(krb.volcanoName) || { name: titleCase(krb.volcanoName), code: null, status: null } : null;
  // Gunung yang larangannya atau kawasan rawannya menyangkut titik ini
  const linked = [...new Set([...zones.map((z) => z.v), ...sectors, ...(krbVolcano ? [krbVolcano] : [])])];
  const raised = near.filter((v) => v.status >= 2);

  const gm = a.hazards?.groundMovement?.susceptibility || null;
  const fc = field(a.officialZones?.forecast?.fields, 'Prakiraan potensi gerakan tanah');
  const slope = Math.max(levelOf(gm) ?? 0, levelOf(fc) ?? 0);
  const slopeFacts = [gm && `Zona kerentanan gerakan tanah PVMBG: ${gm.toLowerCase()}.`, fc && `Prakiraan potensi gerakan tanah PVMBG bulan ini: ${fc.toLowerCase()}.`].filter(Boolean);

  // Hanya hari dengan kategori yang sudah baku (≥ 50 mm/hari) yang disebut lebat
  const days = rain?.days || [];
  const todayAt = days.findIndex((d) => d.when === 'hari ini');
  const label = (d, i) => (d.when === 'hari ini' ? 'hari ini' : d.when === 'lalu' ? `${todayAt - i} hari lalu` : i - todayAt === 1 ? 'besok' : 'lusa');
  const heavy = days.map((d, i) => ({ ...d, label: label(d, i) })).filter((d) => d.category && (d.when !== 'lalu' || d.label === '1 hari lalu'));
  const heavyFact = heavy.length ? `Hujan di sekitar titik menurut Open-Meteo (perkiraan model cuaca): ${list(heavy.map((d) => `${d.label} ${num(d.mm)} mm, ${d.category}`))}.` : null;

  const quakeLevel = levelOf(a.hazards?.earthquake?.zone) ?? 0;
  const recentQuakes = quakes.filter((q) => q.distanceKm <= QUAKE_KM && now - q.at <= QUAKE_DAYS * DAY && q.at <= now).sort((x, y) => y.at - x.at);

  const c = a.meta?.checks || {};
  const unchecked = [
    c.recommendation === false && 'zona rekomendasi gunung api',
    (c.cap === 'failed' || c.cap === 'partial') && (c.cap === 'partial' ? 'sebagian peringatan resmi (CAP)' : 'peringatan resmi (CAP)'),
    c.forecast === false && 'prakiraan gerakan tanah',
    rainChecked && !rain && 'curah hujan',
  ].filter(Boolean);
  const stale = Boolean(c.cap === 'stale' || a.meta?.volcanoes?.stale || a.meta?.krb?.stale || rain?.meta?.stale);
  const noRadius = raised.filter((v) => !v.radii?.length && !zones.some((z) => z.v === v));

  return {
    a, near, zones, sectors, krb, krbVolcano, linked, raised, gm, fc, slope, slopeFacts, rain, heavy, heavyFact, heavyAhead: heavy.some((d) => d.when !== 'lalu'),
    caps: a.activeCap || [],
    tsunami: Boolean(a.hazards?.tsunami), quakeLevel, quakeZone: a.hazards?.earthquake?.zone || null, recentQuakes,
    landslides: (a.nearbyGroundMovements || []).filter((g) => g.kind !== 'relokasi'),
    unchecked, stale, noRadius, recommendations, recSource,
  };
}

const gunung = (vs) => list([...new Set(vs.map((v) => `G. ${v.name}`))]);
const statusFact = (v) => (v.statusLabel ? `Status resmi G. ${v.name}: ${v.statusLabel}${v.distanceKm != null ? `, ${num(v.distanceKm)} km dari titik ini` : ''}.` : null);
const krbFact = (f) => (f.krb ? `Peta bahaya PVMBG: titik ini termasuk ${f.krb.zone} G. ${f.krbVolcano.name}.` : null);
const mentionsLahar = (f) => f.linked.filter((v) => /lahar/i.test(f.recommendations[v.code] || ''));

/**
 * Katalog aturan. `when(f)` mengembalikan daftar data pemicu (kosong/null = aturan tidak berlaku).
 * Urutan di dalam kelompok = prioritas tampil.
 */
export const RULES = [
  // ---------- Lakukan sekarang ----------
  {
    id: 'zona-larangan',
    group: 'now',
    rule: 'Titik berada di dalam zona atau radius pada rekomendasi resmi PVMBG yang berlaku.',
    when: (f) => f.zones.flatMap((z) => [z.because, statusFact(z.v)]),
    text: (f) => `Jangan berada atau beraktivitas di titik ini selama rekomendasi resmi ${gunung(f.zones.map((z) => z.v))} berlaku. Ikuti petunjuk petugas dan BPBD setempat.`,
    sources: (f) => [...f.zones.map((z) => z.source), bnpb(36, 'Tidak berada di lokasi yang direkomendasikan untuk dikosongkan.')],
  },
  {
    id: 'peringatan-aktif',
    group: 'now',
    rule: 'Ada peringatan resmi MAGMA (CAP) yang masih berlaku dan areanya mencakup titik ini.',
    when: (f) => f.caps.map((c) => `Peringatan yang berlaku: ${c.headline}.`),
    text: () => 'Buka dan ikuti isi peringatan resmi yang sedang berlaku di titik ini.',
    sources: (f) => f.caps.map((c) => ({ title: `Dokumen resmi: ${c.headline}`, url: c.url || 'https://magma.esdm.go.id', quote: null })),
  },
  {
    id: 'cocokkan-arah',
    group: 'now',
    rule: 'Rekomendasi resmi menyebut jarak untuk arah atau aliran sungai tertentu, dan jarak titik ini masih di dalamnya.',
    when: (f) => f.sectors.map((v) => `Titik ini ${num(v.distanceKm)} km dari puncak G. ${v.name} di sisi ${v.direction}; rekomendasi menyebut sampai ${num(v.sectorKm)} km ke arah tertentu.`),
    text: (f) => `Cocokkan posisi titik ini dengan arah dan sungai yang disebut dalam rekomendasi resmi ${gunung(f.sectors)}. Sebelum jelas, jangan anggap titik ini di luar larangan.`,
    sources: (f) => f.sectors.map((v) => f.recSource(v, v.sectors?.[0]?.quote)),
  },
  {
    id: 'baca-radius',
    group: 'now',
    rule: 'Gunung berstatus Level II ke atas dalam 100 km, tetapi radius larangannya tidak tercantum sebagai angka.',
    when: (f) => f.noRadius.map(statusFact),
    text: (f) => `Baca teks rekomendasi resmi ${gunung(f.noRadius)}: batas larangannya tidak tercantum sebagai angka, jadi posisi titik ini tidak bisa dihitung.`,
    sources: (f) => f.noRadius.map((v) => f.recSource(v)),
  },
  {
    id: 'abu-vulkanik',
    group: 'now',
    rule: 'Area peringatan letusan atau abu vulkanik resmi mencakup titik ini.',
    when: (f) => f.caps.filter((c) => c.kind === 'ven' || c.kind === 'vona').map((c) => `Peringatan yang berlaku: ${c.headline}.`),
    text: () => 'Bila turun hujan abu, tutup hidung dan mulut dengan masker atau kain basah, pakai kacamata pelindung dan pakaian tertutup, dan jangan memakai lensa kontak.',
    sources: () => [bnpb(36, 'Gunakan masker atau kain basah untuk menutup mulut dan hidung.')],
  },
  {
    id: 'lahar-hujan',
    group: 'now',
    rule: 'Rekomendasi resmi gunung yang terkait titik ini menyebut bahaya lahar, dan hujan ≥ 50 mm/hari diperkirakan turun hari ini sampai lusa.',
    when: (f) => {
      const vs = f.heavyAhead ? mentionsLahar(f) : [];
      return vs.length ? [`Rekomendasi resmi ${gunung(vs)} menyebut bahaya lahar.`, f.heavyFact, 'Hujan di puncak bisa berbeda dari hujan di titik ini.'] : [];
    },
    text: (f) => `Jauhi lembah dan sungai yang berhulu di ${gunung(mentionsLahar(f))}: hujan lebat diperkirakan turun di sekitar titik.`,
    sources: (f) => [...mentionsLahar(f).map((v) => f.recSource(v)), bnpb(37, 'Waspadai wilayah aliran sungai yang berpotensi terlanda bahaya lahar pada musim hujan.')],
  },
  {
    id: 'lembah-sungai',
    group: 'now',
    skipIf: ['lahar-hujan'],
    rule: 'Titik terkait zona larangan, larangan arah, atau KRB gunung yang berstatus Level III atau IV.',
    when: (f) => {
      const vs = f.linked.filter((v) => v.status >= 3);
      return vs.length ? [...vs.map(statusFact), krbFact(f)] : [];
    },
    text: (f) => `Jauhi lembah dan daerah aliran sungai yang berhulu di ${gunung(f.linked.filter((v) => v.status >= 3))}.`,
    sources: () => [bnpb(36, 'Tidak berada di lembah atau daerah aliran sungai.')],
  },
  {
    id: 'lereng-hujan',
    group: 'now',
    rule: 'Zona kerentanan atau prakiraan gerakan tanah PVMBG bernilai menengah atau tinggi, dan ada hujan ≥ 50 mm/hari dari kemarin sampai lusa. Keduanya hanya disandingkan; aplikasi tidak menghitung tingkat risiko longsor.',
    when: (f) => (f.slope >= 2 && f.heavyFact ? [...f.slopeFacts, f.heavyFact] : []),
    text: () => 'Waspadai lereng dan tebing di sekitar titik selama hujan lebat. Bila terdengar gemuruh dari lereng atau sirene longsor, segera menjauh ke zona evakuasi.',
    sources: () => [bnpb(49, 'Waspada ketika curah hujan tinggi.'), bnpb(50, 'Segera evakuasi untuk menjauhi suara gemuruh atau arah datangnya longsoran.')],
  },
  {
    id: 'gempa-susulan',
    group: 'now',
    rule: `Ada kajian gempa PVMBG dalam ${QUAKE_KM} km selama ${QUAKE_DAYS} hari terakhir.`,
    when: (f) => f.recentQuakes.slice(0, 2).map((q) => `Gempa M${num(q.magnitude)}, ${num(q.distanceKm)} km dari titik ini, ${q.time} ${q.timeZone}.`),
    text: () => 'Tetap waspada terhadap gempa susulan. Jauhi bangunan yang retak dan benda yang mudah jatuh.',
    sources: (f) => [...f.recentQuakes.slice(0, 1).map((q) => ({ title: 'Kajian gempa PVMBG', url: q.url || 'https://magma.esdm.go.id', quote: null })), bnpb(23, 'Tetap waspada terhadap gempa bumi susulan.')],
  },
  {
    id: 'cek-ulang',
    group: 'now',
    rule: 'Data yang gagal diperiksa atau berasal dari salinan lama tidak pernah dianggap bersih.',
    when: (f) => [f.unchecked.length && `Belum bisa diperiksa: ${list(f.unchecked)}.`, f.stale && 'Sebagian data berasal dari salinan lama karena sumbernya belum menjawab.'].filter(Boolean),
    text: () => 'Cek ulang beberapa menit lagi atau lihat langsung di MAGMA Indonesia. Saran di bawah belum memperhitungkan data yang gagal dimuat.',
    sources: () => [{ title: 'MAGMA Indonesia', url: 'https://magma.esdm.go.id', quote: null }],
  },

  // ---------- Siapkan ----------
  {
    id: 'jalur-evakuasi-gunung',
    group: 'prepare',
    rule: 'Titik berada di KRB, zona larangan, atau jarak larangan arah sebuah gunung api.',
    when: (f) => (f.linked.length ? [krbFact(f), ...f.zones.map((z) => z.because), ...f.sectors.map(statusFact)] : []),
    text: (f) => `Kenali jalur evakuasi dan tempat pengungsian yang ditetapkan BPBD untuk ${gunung(f.linked)}, termasuk jalur cadangannya.`,
    sources: () => [bnpb(35, 'Mengetahui jalur evakuasi dan shelter yang telah disiapkan oleh pihak berwenang.')],
  },
  {
    id: 'tsunami-dataran-tinggi',
    group: 'prepare',
    rule: 'Titik berada di zona rawan tsunami pada peta PVMBG.',
    when: (f) => (f.tsunami ? ['Peta bahaya PVMBG: titik ini berada di zona rawan tsunami.'] : []),
    text: () => 'Cari tahu dataran tinggi terdekat dan jalur tercepat ke sana dengan berjalan kaki.',
    sources: () => [bnpb(26, 'Mengetahui tingkat kerawanan tempat tinggal akan bahaya tsunami dan jalur evakuasi tercepat ke dataran yang lebih tinggi.')],
  },
  {
    id: 'tsunami-gempa-kuat',
    group: 'prepare',
    rule: 'Titik berada di zona rawan tsunami pada peta PVMBG.',
    when: (f) => (f.tsunami ? ['Peta bahaya PVMBG: titik ini berada di zona rawan tsunami.'] : []),
    text: () => 'Ingat tandanya: bila gempa terasa kuat dan lama, segera jauhi pantai menuju tempat tinggi. Jangan kembali sebelum ada pernyataan resmi.',
    sources: () => [bnpb(26, 'Segera menjauhi pantai dan tidak perlu melihat datangnya tsunami atau menangkap ikan yang terdampar di pantai karena air surut.')],
  },
  {
    id: 'masker',
    group: 'prepare',
    rule: `Titik berada di KRB, atau ada gunung berstatus Level II ke atas dalam ${NEAR_KM} km (jarak ini pilihan aplikasi, bukan batas resmi).`,
    when: (f) => {
      const vs = f.raised.filter((v) => v.distanceKm <= NEAR_KM);
      return [krbFact(f), ...vs.map(statusFact)];
    },
    text: () => 'Siapkan masker dan kacamata pelindung untuk abu vulkanik.',
    sources: () => [bnpb(35, 'Siapkan masker dan kacamata pelindung untuk mengatasi debu vulkanik.')],
  },
  {
    id: 'lereng-drainase',
    group: 'prepare',
    rule: 'Zona kerentanan atau prakiraan gerakan tanah PVMBG bernilai menengah atau tinggi.',
    when: (f) => (f.slope >= 2 ? f.slopeFacts : []),
    text: () => 'Bila ada lereng di dekat titik, jaga saluran air agar tidak tersumbat dan tutup retakan tanah di atas lereng supaya air tidak meresap.',
    sources: () => [bnpb(47, 'Jadi drainase harus dijaga agar jangan sampai tersumbat atau meresapkan air ke dalam tanah.'), bnpb(49, 'Penutupan rekahan di atas lereng untuk mencegah air masuk secara cepat ke dalam tanah.')],
  },
  {
    id: 'bangunan-tebing',
    group: 'prepare',
    rule: 'Zona kerentanan gerakan tanah PVMBG bernilai tinggi.',
    when: (f) => (levelOf(f.gm) === 3 ? f.slopeFacts : []),
    text: () => 'Hindari mendirikan bangunan permanen di tebing atau tanah yang tidak stabil.',
    sources: () => [bnpb(49, 'Tidak mendirikan bangunan permanen di daerah tebing dan tanah yang tidak stabil (tanah gerak).')],
  },
  {
    id: 'bangunan-gempa',
    group: 'prepare',
    rule: 'Kawasan rawan gempa bumi PVMBG bernilai menengah atau tinggi.',
    when: (f) => (f.quakeLevel >= 2 ? [`Peta bahaya PVMBG: ${f.quakeZone}.`] : []),
    text: () => 'Periksa kekuatan bangunan dan perkuat bagian yang rentan.',
    sources: () => [bnpb(21, 'Membangun konstruksi rumah yang tahan terhadap guncangan gempa bumi dengan fondasi yang kuat.')],
  },
  {
    id: 'latihan-gempa',
    group: 'prepare',
    rule: 'Kawasan rawan gempa bumi PVMBG bernilai menengah atau tinggi.',
    when: (f) => (f.quakeLevel >= 2 ? [`Peta bahaya PVMBG: ${f.quakeZone}.`] : []),
    text: () => 'Latih cara berlindung bersama keluarga: merunduk, lindungi kepala, dan berpegangan di bawah meja yang kuat.',
    sources: () => [bnpb(21, 'Melakukan latihan yang dapat bermanfaat dalam menghadapi reruntuhan saat gempa bumi, seperti merunduk, perlindungan terhadap kepala, berpegangan ataupun dengan bersembunyi di bawah meja.')],
  },
  {
    id: 'tas-siaga',
    group: 'prepare',
    rule: 'Titik termasuk sedikitnya satu kawasan rawan: KRB gunung api, gempa atau gerakan tanah menengah ke atas, atau tsunami.',
    when: (f) => [krbFact(f), f.quakeLevel >= 2 && `Peta bahaya PVMBG: ${f.quakeZone}.`, ...(f.slope >= 2 ? f.slopeFacts : []), f.tsunami && 'Peta bahaya PVMBG: titik ini berada di zona rawan tsunami.'],
    text: () => 'Siapkan tas siaga: air minum dan makanan, obat pribadi dan P3K, senter, radio, dokumen penting, uang tunai, pakaian, dan masker.',
    sources: () => [bnpb(17, 'Air minum untuk 3 - 10 hari.')],
  },
  {
    id: 'rencana-keluarga',
    group: 'prepare',
    rule: 'Berlaku untuk semua lokasi.',
    when: () => ['Panduan umum kesiapsiagaan, tidak bergantung pada data titik ini.'],
    text: () => 'Buat rencana darurat keluarga: titik kumpul, nomor kontak penting, rute evakuasi, dan cara mematikan listrik serta gas.',
    sources: () => [bnpb(16, 'Miliki sebuah rencana darurat keluarga.')],
  },

  // ---------- Pantau ----------
  {
    id: 'pantau-gunung',
    group: 'watch',
    rule: 'Ada gunung berstatus Level II ke atas dalam 100 km, atau titik berada di KRB.',
    when: (f) => [...f.raised.map(statusFact), krbFact(f)],
    text: (f) => `Pantau status dan rekomendasi resmi ${gunung(f.raised.length ? f.raised : [f.krbVolcano])}.`,
    sources: (f) => [...(f.raised.length ? f.raised : [f.krbVolcano]).filter((v) => v.code).map((v) => f.recSource(v)), bnpb(35, 'Perhatikan arahan dari PVMBG dan perkembangan aktivitas gunungapi.')],
  },
  {
    id: 'pantau-lahar',
    group: 'watch',
    skipIf: ['lahar-hujan'],
    rule: 'Rekomendasi resmi gunung yang terkait titik ini menyebut bahaya lahar.',
    when: (f) => (mentionsLahar(f).length ? [`Rekomendasi resmi ${gunung(mentionsLahar(f))} menyebut bahaya lahar.`] : []),
    text: (f) => `Saat hujan, waspadai sungai yang berhulu di ${gunung(mentionsLahar(f))}.`,
    sources: (f) => [...mentionsLahar(f).map((v) => f.recSource(v)), bnpb(37, 'Waspadai wilayah aliran sungai yang berpotensi terlanda bahaya lahar pada musim hujan.')],
  },
  {
    id: 'pantau-hujan',
    group: 'watch',
    skipIf: ['lereng-hujan'],
    rule: 'Zona kerentanan atau prakiraan gerakan tanah PVMBG bernilai menengah atau tinggi.',
    when: (f) => (f.slope >= 2 ? f.slopeFacts : []),
    text: () => 'Perhatikan curah hujan dan kondisi lereng di sekitar titik, terutama bila hujan turun deras atau berhari-hari.',
    sources: () => [bnpb(49, 'Waspada ketika curah hujan tinggi.')],
  },
  {
    id: 'laporan-longsor',
    group: 'watch',
    rule: 'Ada laporan kejadian gerakan tanah PVMBG di kabupaten/kota ini atau dalam 50 km selama 12 bulan terakhir.',
    when: (f) => f.landslides.slice(0, 2).map((g) => `${g.title}, tanggal laporan ${String(g.time).slice(0, 10)}${g.distanceKm != null ? `, ${num(g.distanceKm)} km dari titik ini` : ', lokasi tepat tidak dicantumkan'}.`),
    text: () => 'Baca rekomendasi teknis pada laporan gerakan tanah PVMBG di sekitar titik, dan hindari bekas lokasi longsor.',
    sources: (f) => [...f.landslides.slice(0, 2).filter((g) => g.url).map((g) => ({ title: `Laporan PVMBG ${String(g.time).slice(0, 10)}`, url: g.url, quote: null })), bnpb(50, 'Hindari wilayah longsor karena kondisi tanah yang labil.')],
  },
  {
    id: 'pantau-tsunami',
    group: 'watch',
    rule: 'Titik berada di zona rawan tsunami pada peta PVMBG.',
    when: (f) => (f.tsunami ? ['Peta bahaya PVMBG: titik ini berada di zona rawan tsunami.'] : []),
    text: () => 'Peringatan dini tsunami dikeluarkan BMKG, bukan aplikasi ini. Ikuti kanal resminya setelah gempa terasa.',
    sources: () => [bnpb(25, 'Institusi yang berwenang untuk memberikan peringatan bencana tsunami adalah BMKG.')],
  },
  {
    id: 'info-resmi',
    group: 'watch',
    rule: 'Berlaku untuk semua lokasi.',
    when: () => ['Panduan umum kesiapsiagaan, tidak bergantung pada data titik ini.'],
    text: () => 'Ikuti informasi resmi dari PVMBG, BMKG, BNPB, dan BPBD setempat.',
    sources: () => [bnpb(18, 'Anda dapat memperoleh informasi resmi terhadap penanganan darurat dari BPBD, BNPB, dan kementerian/lembaga terkait.')],
  },
];

/** Kesimpulan 2–3 kalimat dari fakta terpenting. Data yang belum diperiksa selalu ikut disebut. */
export function conclude(f) {
  const now = [];
  if (f.zones.length) now.push(`Titik ini berada di dalam wilayah larangan resmi ${list(f.zones.map((z) => `G. ${z.v.name}${z.v.statusLabel ? `, yang berstatus ${z.v.statusLabel}` : ''}`))}.`);
  if (f.caps.length) now.push(`Ada ${f.caps.length} peringatan resmi yang masih berlaku dan mencakup titik ini.`);
  if (f.sectors.length) now.push(`Belum bisa dipastikan apakah titik ini termasuk larangan arah tertentu ${gunung(f.sectors)}, yang menjangkau sampai ${num(Math.max(...f.sectors.map((v) => v.sectorKm)))} km.`);
  if (!now.length && !f.unchecked.length && !f.stale && !f.noRadius.length) now.push('Tidak ada larangan atau peringatan resmi yang tercatat mencakup titik ini saat diperiksa.');
  if (f.slope >= 2 && f.heavyFact) now.push(`Hujan lebat tercatat atau diperkirakan di sekitar titik, sementara PVMBG mencatat ${list([f.gm && `kerentanan gerakan tanah ${f.gm.toLowerCase()}`, f.fc && `prakiraan bulan ini ${f.fc.toLowerCase()}`].filter(Boolean))}.`);

  const longTerm = [
    f.krb && `${f.krb.zone} G. ${f.krbVolcano.name}`,
    f.quakeLevel >= 2 && `kawasan rawan gempa ${f.quakeLevel === 3 ? 'tinggi' : 'menengah'}`,
    levelOf(f.gm) >= 2 && `zona kerentanan gerakan tanah ${f.gm.toLowerCase()}`,
    f.tsunami && 'zona rawan tsunami',
  ].filter(Boolean);
  // Prakiraan bulanan bisa lebih tinggi daripada zona dasarnya: sebut terpisah, jangan dicampur dengan peta jangka panjang
  const month = levelOf(f.fc) >= 2 && !(f.slope >= 2 && f.heavyFact) ? `prakiraan PVMBG untuk gerakan tanah bulan ini ${f.fc.toLowerCase()}` : null;
  const other = f.raised.filter((v) => !f.zones.some((z) => z.v === v) && !f.sectors.includes(v))[0];
  const rest = [
    longTerm.length
      ? `Menurut peta bahaya jangka panjang PVMBG, titik ini termasuk ${list(longTerm)}${month ? `; ${month}` : ''}.`
      : f.gm || f.quakeZone
        ? `Peta bahaya jangka panjang PVMBG tidak mencatat kawasan rawan tingkat menengah atau tinggi di titik ini${month ? `, tetapi ${month}` : ''}.`
        : 'Peta bahaya PVMBG tidak memuat data zona untuk titik ini.',
    other && `Gunung terdekat yang berstatus di atas Normal adalah G. ${other.name} (${other.statusLabel}), ${num(other.distanceKm)} km dari sini.`,
  ].filter(Boolean);

  const gap = f.unchecked.length ? `Kesimpulan ini belum lengkap: ${list(f.unchecked)} belum bisa diperiksa.` : f.stale ? 'Sebagian data berasal dari salinan lama, jadi kesimpulan ini bisa berubah.' : null;
  const room = gap ? 2 : 3;
  return [...[...now, ...rest].slice(0, room), gap].filter(Boolean);
}

/** Murni: analisis titik + hujan → kesimpulan dan saran. Dipakai rute dan pengujian. */
export function buildAdvice(a, opts = {}) {
  const f = gatherFacts(a, opts);
  const fired = new Map();
  for (const r of RULES) {
    if (r.skipIf?.some((id) => fired.has(id))) continue;
    const because = [...new Set((r.when(f) || []).filter(Boolean))];
    if (because.length) fired.set(r.id, { id: r.id, group: r.group, text: r.text(f), because, rule: r.rule, sources: r.sources(f) });
  }
  const all = [...fired.values()];
  const pick = (g) => all.filter((x) => x.group === g);
  return {
    conclusion: conclude(f),
    advice: { now: pick('now'), prepare: pick('prepare'), watch: pick('watch') },
    unchecked: f.unchecked,
    rules: { total: RULES.length, fired: all.length },
    meta: {
      label: 'Saran otomatis (sistem pakar berbasis aturan), bukan rekomendasi resmi PVMBG',
      source: 'MAGMA Indonesia, PVMBG',
      dataAt: a.meta?.volcanoes?.fetchedAt || null,
      stale: f.stale,
      rain: opts.rain?.meta || null,
      generatedAt: new Date(opts.now || Date.now()).toISOString(),
    },
  };
}

export async function getAdvice(lat, lng) {
  const [a, rain] = await Promise.all([analyzePoint(lat, lng), rainEnabled() ? getRain(lat, lng).catch(() => null) : null]);
  const [vols, eq] = await Promise.all([getVolcanoes().catch(() => null), getEarthquakes().catch(() => null)]); // sudah di cache oleh analyzePoint
  const recommendations = Object.fromEntries((vols?.volcanoes || []).filter((v) => v.report?.recommendation).map((v) => [v.code, v.report.recommendation]));
  const quakes = (eq?.events || [])
    .filter((e) => e.lat != null)
    .map((e) => ({ ...e, at: Date.parse(`${String(e.time).replace(' ', 'T')}+07:00`), distanceKm: distanceKm(lat, lng, e.lat, e.lng) }));
  return buildAdvice(a, { rain, rainChecked: rainEnabled(), recommendations, quakes });
}
