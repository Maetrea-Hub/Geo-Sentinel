// Glosarium bahasa awam untuk istilah di laporan resmi (VAR, VEN, VONA, kajian gempa, tanggapan gerakan tanah).
// src 'magma' = diparafrase dari Glosarium / halaman Tingkat Aktivitas MAGMA Indonesia (PVMBG),
// src 'umum'  = penjelasan umum GEO-SENTINEL untuk istilah yang tidak ada di glosarium resmi (bukan definisi resmi).
// Teks laporan resmi tidak diubah; istilah hanya diberi penjelasan saat disentuh/diarahkan.

export const GLOSSARY_SOURCE = {
  magma: { label: 'Glosarium MAGMA Indonesia (PVMBG)', url: 'https://magma.esdm.go.id/v1/edukasi/glossary' },
  umum: { label: 'Penjelasan umum GEO-SENTINEL, bukan definisi resmi', url: null },
};

export const GLOSSARY = [
  // ---- Kegempaan gunung api ----
  { term: 'Gempa Guguran', aliases: ['gempa guguran', 'guguran'], src: 'magma', text: 'Getaran yang terekam saat pecahan lava jatuh menuruni lereng karena gravitasi. Biasanya muncul setelah erupsi atau saat kubah lava tidak stabil.' },
  { term: 'Gempa Hembusan', aliases: ['gempa hembusan', 'hembusan'], src: 'magma', text: 'Sinyal getaran yang impulsif dan berkaitan dengan pelepasan gas dari kawah (degassing).' },
  { term: 'Gempa Hybrid / Fase Banyak', aliases: ['hybrid/fase banyak', 'hybrid / fase banyak', 'fase banyak', 'hybrid', 'multiphase'], src: 'umum', text: 'Gempa dengan ciri campuran (awal tajam lalu bergelombang panjang). Umumnya dikaitkan dengan pergerakan magma di kedalaman dangkal, termasuk pertumbuhan kubah lava.' },
  { term: 'Gempa Vulkanik Dangkal', aliases: ['vulkanik dangkal', 'gempa vulkanik dangkal'], src: 'magma', text: 'Gempa vulkanik dengan sumber kurang dari ±1 km di bawah kawah. Magnitudonya kecil; menandakan aktivitas di dekat permukaan.' },
  { term: 'Gempa Vulkanik Dalam', aliases: ['vulkanik dalam', 'gempa vulkanik dalam'], src: 'magma', text: 'Gempa vulkanik bersumber ±1–20 km di bawah gunung api, dipicu naiknya magma yang disertai rekahan batuan.' },
  { term: 'Gempa Tektonik Lokal', aliases: ['tektonik lokal', 'gempa tektonik lokal'], src: 'umum', text: 'Gempa akibat pergeseran batuan (bukan langsung dari magma) yang sumbernya relatif dekat gunung api. Bisa memengaruhi kestabilan sistem gunung api.' },
  { term: 'Gempa Tektonik Jauh', aliases: ['tektonik jauh', 'gempa tektonik jauh'], src: 'umum', text: 'Gempa tektonik yang sumbernya jauh dari gunung api. Terekam oleh seismograf gunung api, tetapi bukan berasal dari aktivitas gunung itu.' },
  { term: 'Gempa Frekuensi Rendah', aliases: ['low frequency', 'frekuensi rendah', 'gempa frekuensi rendah', 'lf'], src: 'umum', text: 'Gempa dengan getaran bergelombang panjang yang umumnya dikaitkan dengan pergerakan fluida (gas atau magma) di dalam gunung api.' },
  { term: 'Tremor', aliases: ['tremor menerus', 'tremor harmonik', 'tremor non-harmonik', 'gempa tremor', 'tremor', 'harmonik'], src: 'magma', text: 'Getaran yang berlangsung terus-menerus di sekitar gunung api, berkaitan dengan pergerakan magma atau gas. "Harmonik" berarti getarannya berirama teratur.' },
  { term: 'Gempa Letusan/Erupsi', aliases: ['letusan/erupsi', 'gempa letusan', 'gempa erupsi', 'gempa letusan/erupsi'], src: 'magma', text: 'Gempa yang ditimbulkan oleh letusan itu sendiri. Amplitudo maksimumnya dipakai sebagai ukuran kekuatan letusan.' },
  { term: 'Amplitudo', aliases: ['amplitudo maksimum', 'amplitudo', 'amplituda'], src: 'umum', text: 'Besar simpangan gelombang yang tergambar di seismogram (dalam milimeter). Makin besar, umumnya getarannya makin kuat.' },
  { term: 'Durasi', aliases: ['durasi'], src: 'umum', text: 'Lama getaran terekam di seismograf, dalam detik.' },
  { term: 'Seismogram', aliases: ['seismogram', 'seismograf', 'helicorder'], src: 'magma', text: 'Rekaman alat seismograf berupa gambar atau data digital getaran tanah. Helicorder adalah tampilan seismogram harian yang digambar berlapis.' },
  // ---- Pengamatan visual ----
  { term: 'Kabut 0-I / 0-II / 0-III', aliases: ['kabut 0-iii', 'kabut 0-ii', 'kabut 0-i'], src: 'umum', text: 'Rentang tingkat kabut yang menutupi gunung selama periode pengamatan: 0 = tidak berkabut, I = tipis, II = sedang, III = tebal. Kabut membuat puncak sulit diamati.' },
  { term: 'Asap kawah', aliases: ['asap kawah utama', 'asap kawah'], src: 'umum', text: 'Gas dan uap air yang keluar dari kawah. Asap putih umumnya uap air; warna kelabu hingga hitam biasanya bercampur abu. Tingginya diukur dari puncak.' },
  { term: 'Nihil', aliases: ['nihil'], src: 'umum', text: 'Tidak teramati atau tidak ada pada periode laporan.' },
  // ---- Fenomena letusan ----
  { term: 'Awan panas', aliases: ['awan panas guguran', 'awan panas', 'aliran piroklastik', 'apg'], src: 'magma', text: 'Aliran piroklastik: campuran gas panas dan material vulkanik yang meluncur cepat menuruni lereng. "Guguran" berarti dipicu runtuhnya kubah atau ujung lava. Sangat berbahaya.' },
  { term: 'Guguran lava', aliases: ['guguran lava'], src: 'umum', text: 'Runtuhnya bongkah lava dari kubah atau ujung aliran lava menuruni lereng. Dapat berkembang menjadi awan panas guguran.' },
  { term: 'Lahar', aliases: ['lahar hujan', 'lahar'], src: 'magma', text: 'Aliran campuran air dan material vulkanik (pasir, batu) di sungai yang berhulu di gunung api, sering dipicu hujan lebat. Dapat menerjang jauh dari puncak.' },
  { term: 'Lontaran batu pijar', aliases: ['lontaran batu pijar', 'lontaran batu', 'lontaran material pijar', 'batu pijar'], src: 'magma', text: 'Bom atau bongkah batu (bisa masih membara) yang dilontarkan saat letusan. Inilah alasan utama adanya radius larangan di sekitar kawah.' },
  { term: 'Abu vulkanik', aliases: ['hujan abu', 'abu vulkanik'], src: 'magma', text: 'Material letusan berukuran kurang dari 2 mm (pecahan batuan, mineral, dan kaca vulkanik). Mengganggu pernapasan, penglihatan, dan penerbangan.' },
  { term: 'Kolom abu', aliases: ['kolom abu', 'kolom letusan', 'tinggi kolom abu', 'plume'], src: 'magma', text: 'Gumpalan awan letusan berisi abu dan gas yang membumbung dari kawah. Tingginya dilaporkan di atas puncak dan di atas permukaan laut.' },
  { term: 'Kubah lava', aliases: ['kubah lava'], src: 'magma', text: 'Gundukan lava kental yang tumbuh perlahan di kawah. Bila runtuh dapat menghasilkan guguran lava dan awan panas.' },
  { term: 'Erupsi', aliases: ['erupsi efusif', 'erupsi eksplosif', 'efusif', 'eksplosif', 'erupsi'], src: 'magma', text: 'Letusan gunung api. Efusif = didominasi lelehan lava; eksplosif = letusan bertenaga yang menghasilkan abu, batu apung, dan lontaran batu.' },
  // ---- Produk resmi ----
  { term: 'Tingkat aktivitas (Level I–IV)', aliases: ['level iv (awas)', 'level iii (siaga)', 'level ii (waspada)', 'level i (normal)'], src: 'magma', text: 'Status resmi gunung api (Permen ESDM No. 15/2011): Normal, Waspada, Siaga, Awas. Makin tinggi, makin luas wilayah yang terancam; Level IV berarti masyarakat mengungsi atas perintah pemerintah daerah.' },
  { term: 'VAR', aliases: ['var', 'volcanic activity report', 'laporan aktivitas'], src: 'umum', text: 'Volcanic Activity Report: laporan aktivitas gunung api berkala dari pos pengamatan PVMBG (visual, cuaca, kegempaan, rekomendasi).' },
  { term: 'VEN', aliases: ['ven', 'volcano eruption notice', 'informasi letusan'], src: 'umum', text: 'Volcano Eruption Notice: laporan setiap kejadian letusan (waktu, tinggi kolom abu, amplitudo, durasi).' },
  { term: 'VONA', aliases: ['vona', 'volcano observatory notice for aviation'], src: 'umum', text: 'Peringatan abu vulkanik untuk penerbangan. Memakai kode warna ICAO (hijau, kuning, oranye, merah) yang terpisah dari Level I–IV.' },
  { term: 'Kawasan Rawan Bencana (KRB)', aliases: ['kawasan rawan bencana iii', 'kawasan rawan bencana ii', 'kawasan rawan bencana i', 'kawasan rawan bencana', 'krb iii', 'krb ii', 'krb i', 'krb'], src: 'magma', text: 'Peta zona bahaya gunung api. KRB III: sangat berpotensi terlanda awan panas, lava, lontaran batu pijar. KRB II: berpotensi terlanda awan panas, lava, hujan abu lebat, lahar. KRB I: berpotensi terlanda lahar dan hujan abu.' },
  { term: 'Radius rekomendasi', aliases: ['radius rekomendasi', 'zona rekomendasi', 'sektoral'], src: 'umum', text: 'Jarak/arah dari puncak yang direkomendasikan PVMBG untuk tidak dimasuki pada tingkat aktivitas saat ini. Bisa berupa lingkaran (radius) atau arah tertentu mengikuti lembah sungai (sektoral).' },
  // ---- Gempa bumi & tsunami ----
  { term: 'Magnitudo', aliases: ['magnitudo', 'magnituda', 'skala richter', 'sr'], src: 'magma', text: 'Ukuran energi yang dilepaskan gempa. Satu angka untuk satu gempa (berbeda dengan intensitas MMI yang berbeda di tiap lokasi).' },
  { term: 'Skala MMI', aliases: ['modified mercalli intensity', 'modified mercalli scale', 'skala mmi', 'mmi'], src: 'magma', text: 'Skala intensitas guncangan yang dirasakan dan dampaknya di suatu lokasi (I–XII). Nilainya berbeda di tiap tempat. II–III: terasa ringan; IV–V: terasa banyak orang, barang bergoyang; VI ke atas: mulai merusak bangunan.' },
  { term: 'Episentrum', aliases: ['episentrum', 'episenter', 'pusat gempa'], src: 'magma', text: 'Titik di permukaan bumi tepat di atas pusat gempa (hiposenter), dinyatakan dengan lintang dan bujur.' },
  { term: 'Hiposenter', aliases: ['hiposenter', 'kedalaman'], src: 'magma', text: 'Titik di dalam bumi tempat gempa berasal (lintang, bujur, dan kedalaman). Gempa dangkal (< 60 km) umumnya lebih terasa di permukaan.' },
  { term: 'Tsunami', aliases: ['berpotensi tsunami', 'potensi tsunami', 'tsunami'], src: 'magma', text: 'Rangkaian gelombang laut panjang akibat terganggunya air secara tiba-tiba, terutama gempa di bawah dasar laut. Bila guncangan kuat terasa di pantai, segera menjauh ke tempat tinggi.' },
  // ---- Gerakan tanah ----
  { term: 'Gerakan tanah', aliases: ['gerakan tanah', 'tanah longsor', 'longsoran', 'longsor'], src: 'magma', text: 'Perpindahan material lereng (batuan, tanah, timbunan) yang bergerak menuruni lereng. Tanah longsor adalah salah satu jenisnya.' },
  { term: 'Zona kerentanan gerakan tanah', aliases: ['zona kerentanan gerakan tanah', 'zona potensi gerakan tanah', 'kerentanan gerakan tanah', 'kerentanan'], src: 'magma', text: 'Pembagian wilayah menurut kemudahan terjadinya gerakan tanah: sangat rendah, rendah, menengah, tinggi. Zona tinggi sering bergerak, terutama saat hujan lebat.' },
  { term: 'Prakiraan potensi gerakan tanah', aliases: ['prakiraan potensi gerakan tanah', 'prakiraan gerakan tanah'], src: 'umum', text: 'Produk bulanan PVMBG yang memadukan zona kerentanan dengan prakiraan curah hujan, untuk menunjukkan wilayah yang berpotensi bergerak pada bulan itu.' },
];

/** Skala MMI ringkas (I–XII) dalam bahasa awam. */
export const MMI_SCALE = {
  1: 'tidak terasa, kecuali dalam keadaan sangat khusus',
  2: 'terasa oleh sedikit orang yang diam; benda ringan tergantung bergoyang',
  3: 'terasa di dalam rumah, seperti truk lewat',
  4: 'terasa oleh banyak orang di dalam rumah; jendela dan pintu berderik',
  5: 'terasa hampir semua orang; barang kecil jatuh, orang terbangun',
  6: 'terasa semua orang dan menakutkan; kerusakan ringan (plester retak)',
  7: 'kerusakan ringan pada bangunan baik, cukup berat pada bangunan buruk',
  8: 'kerusakan berat pada bangunan biasa; dinding dapat runtuh',
  9: 'kerusakan berat bahkan pada bangunan kokoh',
  10: 'sebagian besar bangunan hancur; tanah retak',
  11: 'hampir semua bangunan runtuh; jembatan rusak',
  12: 'kehancuran total',
};
const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12 };
const ROMAN_OF = Object.fromEntries(Object.entries(ROMAN).map(([k, v]) => [v, k]));

/** Intensitas tertinggi (angka 1–12) yang tersebut dalam teks "dirasakan dengan intensitas III-IV Cianjur, …". */
export function mmiMax(text) {
  if (!text) return null;
  let max = 0;
  for (const m of String(text).matchAll(/(?<![A-Za-z])(XII|XI|IX|X|VIII|VII|VI|IV|V|III|II|I)(?![A-Za-z])/g)) max = Math.max(max, ROMAN[m[1]] || 0);
  return max || null;
}
export const mmiLabel = (n) => (n ? `${ROMAN_OF[n]} MMI` : '');

// ---- Pencocokan istilah dalam teks ----
const ENTRY_OF = new Map();
const PHRASES = [];
for (const e of GLOSSARY) {
  for (const a of new Set([e.term.toLowerCase(), ...e.aliases.map((x) => x.toLowerCase())])) {
    // Singkatan pendek (≤ 3 huruf) hanya dicocokkan bila ditulis kapital (mis. "VONA", "KRB", "MMI", "VA"), agar
    // kata biasa seperti "va" tidak salah ditandai.
    PHRASES.push(a);
    ENTRY_OF.set(a, e);
  }
}
PHRASES.sort((a, b) => b.length - a.length);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const GLOSSARY_RE = new RegExp(`(?<![\\p{L}\\p{N}])(${PHRASES.map(esc).join('|')})(?![\\p{L}\\p{N}])`, 'giu');

/** Entri glosarium untuk potongan teks yang cocok (null bila singkatan pendek tidak ditulis kapital). */
export function entryFor(match) {
  const key = match.toLowerCase();
  const e = ENTRY_OF.get(key);
  if (!e) return null;
  if (key.replace(/[^a-z]/g, '').length <= 3 && match !== match.toUpperCase()) return null;
  return e;
}
