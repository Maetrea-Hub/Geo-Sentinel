import {
  LayoutDashboard,
  Crosshair,
  Building2,
  ChartNoAxesColumn,
  BellRing,
  Send,
  Plane,
  ScrollText,
  ShieldAlert,
  Map as MapIcon,
  Lock,
  TriangleAlert,
  Database,
  ArrowRight,
  Radar,
  Activity,
  Layers,
  Workflow,
  BookOpen,
  ListChecks,
  CloudRain,
  Waypoints,
  Palette,
} from 'lucide-react';
import { Panel, LevelChip, StatusBadge, KrbBadge } from './components';
import { DataTable } from './charts';
import {
  VolcanoIcon,
  LandslideIcon,
  QuakeIcon,
  TsunamiIcon,
  GeofenceIcon,
  markerHtml,
  MarkerPreview,
  STATUS_COLOR,
  AVIATION_COLOR,
  AVIATION_MEANING,
  HAZARD_COLOR,
  HAZARD_IDENTITY,
  DANGER,
} from './icons';
import { ANALYSIS } from './palette';
import { RAIN_CLASSES } from './RainMap';

const FEATURES = [
  {
    icon: LayoutDashboard,
    title: 'Dashboard & peta multi-bahaya',
    href: '#/',
    color: '#f26a1b',
    points: [
      'Gunung api, gempa bumi, gempa berpotensi tsunami, dan gerakan tanah dalam satu peta dengan penanda beranimasi: warna gunung mengikuti status resmi, gumpalan abu makin tebal sesuai level',
      'Ringkasan: gunung di atas normal, letusan 24 jam, kajian gempa dan laporan gerakan tanah 30 hari',
      'CCTV gunung Level III ke atas, grafik kegempaan harian, rekomendasi teknis, dan kejadian terbaru',
      'Langkah cepat sekali tekan: analisis lokasi, pantau lokasi, periksa semua titik, dan bagikan kondisi terkini',
      'Peta dasar satelit, gelap, atau standar; layar penuh; legenda dapat dilipat',
    ],
  },
  {
    icon: Crosshair,
    title: 'Analisis lokasi',
    href: '#/',
    color: '#9887ef',
    points: [
      'Ketuk peta atau tekan tombol lokasi: zona resmi gunung api (KRB), gerakan tanah, gempa bumi, dan tsunami di titik itu, masing-masing dengan warna dan tingkatnya',
      'Jarak dan arah ke gunung terdekat, posisi terhadap radius rekomendasi, dan cincin jarak 5/10/25/50 km',
      'Peringatan menonjol bila titik berada di dalam radius rekomendasi, zona rekomendasi, atau area peringatan resmi (CAP)',
      'Larangan ke arah atau aliran sungai tertentu ditulis "belum bisa dipastikan" beserta kutipan resminya, tidak ditafsirkan sendiri',
      'Kajian gempa dan laporan gerakan tanah di sekitar, serta tabel curah hujan dibanding rata-rata 3 hari terakhir',
    ],
  },
  {
    icon: ListChecks,
    title: 'Kesimpulan & saran mitigasi',
    href: '#/',
    color: ANALYSIS.vona,
    points: [
      'Kesimpulan 2–3 kalimat dan saran dalam tiga kelompok: Lakukan sekarang, Siapkan, dan Pantau',
      'Setiap saran punya "Mengapa muncul?": data pemicu, aturannya, dan sumbernya (rekomendasi PVMBG atau halaman buku saku BNPB)',
      'Sistem pakar berisi 26 aturan, bukan AI generatif: data yang sama selalu menghasilkan saran yang sama',
      'Data yang gagal diperiksa menghasilkan saran "cek ulang", tidak pernah dianggap bersih',
    ],
  },
  {
    icon: Layers,
    title: 'Peta resmi PVMBG (WMS) & area CAP',
    href: '#/',
    color: '#e5383b',
    points: [
      'Tujuh layer resmi: KRB gunung api, zona rekomendasi gunung api, kerentanan gerakan tanah, prakiraan gerakan tanah bulanan (dengan pemilih bulan), KRB gempa, KRB tsunami, dan potensi tsunami hasil pemodelan',
      'Atribut zona tampil saat peta diketuk; legenda resmi ikut tampil',
      'Poligon area letusan dan lingkaran area VONA dari Common Alerting Protocol yang masih berlaku',
    ],
  },
  {
    icon: CloudRain,
    title: 'Data pendamping di peta',
    href: '#/',
    color: ANALYSIS.depth,
    points: [
      'Gempa terkini 7 hari dari USGS (M ≥ 4,5), karena kajian gempa PVMBG terbit setelah dikaji',
      'Curah hujan hari ini, besok, dan lusa di ±350 titik kota dari Open-Meteo; lingkaran makin tua dan besar, makin banyak hujannya',
      'Dinyalakan atau dimatikan di Lapisan peta → Data pendamping, dan pilihannya diingat di perangkat',
      'Selalu berlabel sumbernya sendiri, tidak dijumlahkan dengan data MAGMA, dan bukan tingkat bahaya',
    ],
  },
  {
    icon: VolcanoIcon,
    title: 'Halaman gunung api',
    href: '#/gunung/SMR',
    color: STATUS_COLOR[3],
    points: [
      'Status resmi, rekomendasi utuh, laporan aktivitas terakhir, dan laporan khusus',
      'Peta jangkauan: radius tertulis, poligon zona rekomendasi resmi, peta KRB, area VONA, dan arah sebaran abu',
      'Panel VONA: kode warna penerbangan, tinggi kolom abu, arah sebaran, riwayat 30 hari',
      'Kegempaan 30 hari per jenis gempa, frekuensi letusan 12 bulan, CCTV, dan seismogram',
      'Curah hujan di sekitar puncak; kutipan rekomendasi resmi ikut tampil bila menyebut lahar',
    ],
  },
  {
    icon: Building2,
    title: 'Fasilitas berpotensi terdampak',
    href: '#/gunung/SMR',
    color: '#c98b4b',
    points: [
      'Permukiman, sekolah, faskes, dan tempat ibadah di sekitar gunung (OpenStreetMap)',
      'Dikelompokkan per zona KRB resmi serta di dalam/luar radius rekomendasi; yang belum diperiksa ditandai terpisah',
      'Fasilitas di dalam area VONA yang searah sebaran abu yang dilaporkan',
    ],
  },
  {
    icon: ChartNoAxesColumn,
    title: 'Analisis riwayat & wilayah',
    href: '#/analisis',
    color: ANALYSIS.earthquake,
    points: [
      'Frekuensi bulanan 12 bulan, peringkat wilayah, distribusi magnitudo & kedalaman, dan sorotan statistik otomatis',
      'Perbandingan terbaru vs riwayat: 30 hari vs rata-rata bulanan, laju letusan dan VONA 7/30/90 hari',
      'Pilih bulan dari menu atau klik batang grafik untuk menyaring peta, atau putar per bulan; mode titik atau kepadatan',
      'Filter provinsi → kabupaten/kota → kecamatan, atau klik nama wilayah di peringkat; tautannya dapat dibagikan',
    ],
  },
  {
    icon: Waypoints,
    title: 'Pola antarbahaya',
    href: '#/analisis',
    color: ANALYSIS.eruption,
    points: [
      'Hubungan antarjenis gempa vulkanik per gunung: pilih dua jenis gempa apa pun dari menunya',
      'Ukuran letusan: durasi atau amplitudo gempa dibanding tinggi kolom abu, satu titik per letusan',
      'Profil multi-bahaya per provinsi',
      'Hubungan baru disebut bila tetap ada setelah tren musim dihilangkan; selebihnya ditulis "belum pasti" atau "tidak terlihat". Bukan sebab akibat dan bukan prakiraan',
    ],
  },
  {
    icon: GeofenceIcon,
    title: 'Titik pantauan & geofencing',
    href: '#/titik',
    color: HAZARD_COLOR.point,
    points: [
      'Simpan hingga 10 titik (rumah, sekolah, faskes) dengan lingkar pantau 1–100 km',
      'Pilih jenis bahaya yang dipantau: gunung api, gempa bumi, tsunami, gerakan tanah',
      'Laporan geofence 30 hari: gunung, letusan, gempa, potensi tsunami, dan gerakan tanah di dalam lingkar',
      'Posisi titik terhadap zona rekomendasi, peringatan resmi yang aktif, dan larangan ke arah tertentu',
    ],
  },
  {
    icon: BellRing,
    title: 'Peringatan dini',
    href: '#/peringatan',
    color: '#5fd47a',
    points: [
      'Perubahan status dan radius rekomendasi, letusan, VONA, kajian gempa, gerakan tanah, dan gempa terkini USGS',
      'Dikirim lewat notifikasi browser dan ntfy (open source), dengan jarak, posisi terhadap radius, zona KRB, dan arahan resmi',
      'Prioritas Kritis, Tinggi, Sedang, atau Info beserta alasannya; sengaja berbeda dari nama status resmi',
      'Panel status pemantauan menunjukkan sumber mana yang sedang berjalan atau gagal',
      'Simulasi berlabel SIMULASI dan notifikasi uji untuk demo',
    ],
  },
  {
    icon: BookOpen,
    title: 'Bahasa awam, cetak & mode luring',
    href: '#/gunung/SMR',
    color: '#f0a24a',
    points: [
      'Istilah teknis di laporan resmi dijelaskan saat diarahkan/diketuk; kartu "Apa artinya bagi saya?" merangkum situasi titik dalam kalimat sederhana',
      'Ringkasan situasi A4 per lokasi untuk desa, sekolah, atau BPBD, lengkap dengan kesimpulan dan saran (cetak, PDF, atau tautan)',
      'Saat sinyal hilang, data penting terakhir tetap tampil dengan label "Luring" dan waktu simpan',
      'Bisa dipasang sebagai aplikasi di HP atau komputer',
    ],
  },
];

const DATA = [
  ['Gunung api', 'Daftar & status, tanggal status, laporan aktivitas (VAR), letusan (VEN), VONA, CCTV, seismogram'],
  ['Gempa bumi & gerakan tanah', 'Kajian gempa (termasuk potensi tsunami) dan tanggapan gerakan tanah, beserta filter tanggal & wilayah'],
  ['Geohazard Dashboard', 'Statistik VAR/VEN/VONA, rekomendasi teknis, highlight gempa terkini'],
  ['Wilayah Administratif', 'Provinsi, kabupaten/kota, kecamatan'],
  ['Geospatial', 'Zona bahaya per titik (my-location) dan layer peta WMS'],
  ['Common Alerting Protocol', 'Feed peringatan, dokumen letusan & VONA dengan area resmi'],
];

const HAZARDS = [
  [VolcanoIcon, 'volcano', 'Gunung api (KRB)'],
  [LandslideIcon, 'ground', 'Gerakan tanah'],
  [QuakeIcon, 'earthquake', 'Gempa bumi'],
  [TsunamiIcon, 'tsunami', 'Tsunami'],
];
const CHART_COLORS = [
  ['earthquake', 'Kajian gempa'],
  ['ground', 'Gerakan tanah'],
  ['eruption', 'Letusan'],
  ['vona', 'VONA'],
  ['magnitude', 'Magnitudo'],
  ['depth', 'Kedalaman'],
];

const STEPS = [
  { icon: Radar, title: 'Pantau', text: 'Server memeriksa data MAGMA dan gempa terkini USGS setiap menit, dengan cache sesuai jenis data.' },
  { icon: Activity, title: 'Deteksi', text: 'Status atau radius berubah, letusan & VONA baru (CAP), kajian gempa, laporan gerakan tanah, atau gempa USGS yang baru.' },
  { icon: Crosshair, title: 'Cocokkan & nilai', text: 'Setiap kejadian dicocokkan dengan geofence titik pantauan dan area peringatan resmi (poligon/lingkaran CAP), lalu diberi prioritas Kritis/Tinggi/Sedang/Info beserta alasannya (bukan status resmi gunung).' },
  { icon: Send, title: 'Kirim', text: 'Pesan berbasis dampak ke notifikasi browser dan ntfy; yang gagal dikirim diulang. Letusan berulang digabung tiap 3 jam kecuali situasinya meningkat, dan kejadian yang terbaca lebih dari 6 jam kemudian hanya masuk riwayat.' },
];

export default function AboutPage() {
  return (
    <div className="page about">
      <section className="about-hero">
        <img src="/logo-geosentinel.png" alt="GEO-SENTINEL" className="about-logo" />
        <div>
          <h2>Tentang GEO-SENTINEL</h2>
          <p>
            <b>GEO-SENTINEL</b> adalah dashboard pemantauan multi-bahaya geologi (gunung api, gempa bumi, tsunami, dan gerakan tanah) yang berpusat pada{' '}
            <i>lokasi yang terdampak</i>. Data resmi MAGMA Indonesia (PVMBG) diolah menjadi analisis kedekatan, zona resmi dan saran
            mitigasi di titik pengguna, fasilitas berpotensi terdampak, riwayat dan pola kejadian, serta geofencing dengan peringatan dini lewat notifikasi browser dan ntfy. Gempa terkini
            (USGS) dan curah hujan (Open-Meteo) melengkapinya sebagai data pendamping yang berlabel sendiri.
          </p>
          <div className="about-links">
            {[
              ['#/', 'Dashboard'],
              ['#/analisis', 'Analisis'],
              ['#/titik', 'Geofence'],
              ['#/peringatan', 'Peringatan'],
            ].map(([href, label]) => (
              <a key={href} href={href} className="btn">
                {label} <ArrowRight size={14} />
              </a>
            ))}
          </div>
        </div>
      </section>

      <div className="callout danger">
        <TriangleAlert size={16} />
        <span>
          GEO-SENTINEL <b>bukan kanal peringatan resmi PVMBG</b>. Status gunung api, kode VONA, zona, dan prakiraan ditampilkan apa adanya dari sumber resmi dan tidak
          pernah diubah atau diprakirakan sendiri. Selalu ikuti arahan resmi PVMBG, BPBD, dan pemerintah daerah. Sumber resmi:{' '}
          <a href="https://magma.esdm.go.id">magma.esdm.go.id</a>.
        </span>
      </div>

      <h3 className="sec-title">Fitur</h3>
      <div className="feature-grid">
        {FEATURES.map(({ icon: Icon, title, href, color, points }) => (
          <a key={title} href={href} className="feature-card" style={{ '--c': color }}>
            <div className="feature-head">
              <span className="feature-ico">
                <Icon size={20} color={color} />
              </span>
              <b>{title}</b>
            </div>
            <ul>
              {points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </a>
        ))}
      </div>

      <h3 className="sec-title">Cara membaca warna & ikon</h3>
      <div className="legend-grid">
        <Panel title="Status gunung api (resmi)" icon={VolcanoIcon}>
          <div className="legend-list">
            {[1, 2, 3, 4].map((s) => (
              <div key={s}>
                <StatusBadge status={s} label={['', 'Level I (Normal)', 'Level II (Waspada)', 'Level III (Siaga)', 'Level IV (Awas)'][s]} />
                <span className="small muted">{['', 'Aktivitas dasar', 'Peningkatan aktivitas di atas normal', 'Peningkatan semakin nyata; dapat berlanjut ke letusan', 'Menjelang atau sedang terjadi letusan utama'][s]}</span>
              </div>
            ))}
          </div>
          <div className="small muted">Ringkasan umum; arti dan rekomendasi yang berlaku mengikuti laporan resmi tiap gunung.</div>
        </Panel>
        <Panel title="Skala bahaya & kedekatan" icon={ShieldAlert}>
          <div className="legend-list">
            {[3, 2, 1, 0].map((l) => (
              <div key={l}>
                <LevelChip level={l}>{['Jauh', 'Sedang', 'Dekat', 'Sangat dekat'][l]}</LevelChip>
                <span className="small muted">
                  {['Di luar KRB / kerentanan sangat rendah', 'KRB I / kerentanan rendah', 'KRB II / kerentanan menengah', 'KRB III / kerentanan tinggi / di dalam radius'][l]}
                </span>
              </div>
            ))}
          </div>
          <div className="small muted">
            Satu skala merah → hijau dipakai untuk zona dan jarak. Kecerahan naik bertahap dan setiap warna selalu berlabel, sehingga tetap terbaca oleh penderita buta
            warna merah-hijau. Label abu-abu "Tidak ada data zona" berarti sumbernya tidak memuat titik itu, bukan berarti rendah. Kedekatan dihitung relatif terhadap radius rekomendasi resmi; ini bukan status resmi.
          </div>
        </Panel>
        <div className="stack">
          <Panel title="Kode warna penerbangan (VONA)" icon={Plane}>
            <div className="legend-list">
              {Object.keys(AVIATION_COLOR).map((c) => (
                <div key={c}>
                  <span className="vchip" style={{ '--c': AVIATION_COLOR[c] }}>
                    <Plane size={11} /> {c}
                  </span>
                  <span className="small muted">{AVIATION_MEANING[c]}</span>
                </div>
              ))}
            </div>
            <div className="small muted">Kode ICAO dari VONA resmi; terpisah dari tingkat aktivitas gunung api.</div>
          </Panel>
          <Panel title="Warna jenis bahaya & grafik" icon={Palette}>
            <div className="legend-chips">
              {HAZARDS.map(([Icon, kind, label]) => (
                <span key={kind}>
                  <Icon size={20} color={HAZARD_IDENTITY[kind]} /> {label}
                </span>
              ))}
            </div>
            <div className="small muted">Di analisis lokasi, warna ikon menunjukkan jenis bahayanya; tingkatnya ditunjukkan label di kanan.</div>
            <div className="legend-chips">
              {CHART_COLORS.map(([key, label]) => (
                <span key={key}>
                  <i className="swatch" style={{ background: ANALYSIS[key] }} /> {label}
                </span>
              ))}
            </div>
            <div className="small muted">Di halaman Analisis, satu warna dipakai untuk satu hal yang diukur, sama di semua grafiknya.</div>
          </Panel>
        </div>
        <Panel title="Ikon & area di peta" icon={MapIcon}>
          <div className="legend-list">
            <div>
              <MarkerPreview m={markerHtml.volcano(2)} h={26} animated /> <span className="small">Gunung api: warna = status resmi; gumpalan abu makin tebal dari Level I ke IV (Level III ke atas berlava pijar)</span>
            </div>
            <div>
              <MarkerPreview m={markerHtml.volcano(3, true)} h={26} animated /> <span className="small">Ada laporan letusan dalam 24 jam terakhir: abu gelap & denyut di kaki gunung</span>
            </div>
            <div>
              <MarkerPreview m={markerHtml.earthquake(5, false)} h={26} animated /> <span className="small">Gempa bumi (tinggi pin = magnitudo, riak = gelombang gempa)</span>
            </div>
            <div>
              <MarkerPreview m={markerHtml.earthquake(5, true)} h={26} animated /> <span className="small">Gempa yang dinyatakan berpotensi tsunami</span>
            </div>
            <div>
              <MarkerPreview m={markerHtml.ground()} h={26} animated /> <span className="small">Laporan gerakan tanah (longsor)</span>
            </div>
            <div>
              <MarkerPreview m={markerHtml.usgs(5)} h={24} animated /> <span className="small">Gempa terkini 7 hari dari USGS: lencana bundar, supaya tidak tertukar dengan kajian PVMBG</span>
            </div>
            <div>
              <MarkerPreview m={markerHtml.point()} h={26} animated /> <span className="small">Titik pantauan & lingkar geofence</span>
            </div>
            <div>
              <i className="ml-sw" style={{ background: 'rgba(229,56,59,.35)', borderColor: '#e5383b' }} /> <span className="small">Area peringatan resmi (CAP)</span>
            </div>
            <div>
              <i className="ml-sw ring" style={{ borderColor: AVIATION_COLOR.ORANGE }} /> <span className="small">Area VONA dan arah sebaran abu</span>
            </div>
            <div>
              <KrbBadge level={3} /> <span className="small">Warna fasilitas mengikuti zona KRB resmi</span>
            </div>
          </div>
        </Panel>
        <Panel title="Layer curah hujan (mm per hari)" icon={CloudRain} className="full-row">
          <div className="legend-chips">
            {RAIN_CLASSES.map((c) => (
              <span key={c.label}>
                <i className="swatch round" style={{ width: c.r * 2, height: c.r * 2, background: c.fill }} /> {c.label}
                {c.name ? ` (${c.name})` : ''}
              </span>
            ))}
          </div>
          <div className="small muted">
            Satu rona biru, bukan skala bahaya. Nilainya perkiraan model cuaca di titik kota, bukan alat ukur dan bukan rata-rata wilayah; tempat tanpa lingkaran berarti tidak ada titik data.
          </div>
        </Panel>
      </div>

      <h3 className="sec-title">Kawasan Rawan Bencana (KRB) gunung api</h3>
      <div className="krb-defs">
        {[
          [3, 'Sangat berpotensi terlanda awan panas, aliran lava, lontaran batu pijar, dan gas beracun.'],
          [2, 'Berpotensi terlanda awan panas, aliran lava, lontaran batu, dan hujan abu lebat.'],
          [1, 'Berpotensi terlanda lahar dan hujan abu, dan kemungkinan lontaran batu pijar.'],
        ].map(([l, t]) => (
          <div key={l} className="krb-def" style={{ '--c': DANGER[l] }}>
            <KrbBadge level={l} />
            <span className="small">{t}</span>
          </div>
        ))}
      </div>
      <p className="small muted">Keterangan zona di aplikasi diambil langsung dari data KRB resmi untuk tiap gunung.</p>

      <h3 className="sec-title">
        <Workflow size={16} /> Alur peringatan dini
      </h3>
      <div className="steps">
        {STEPS.map(({ icon: Icon, title, text }, i) => (
          <div key={title} className="step">
            <span className="step-num">{i + 1}</span>
            <Icon size={18} className="step-ico" />
            <b>{title}</b>
            <span className="small muted">{text}</span>
          </div>
        ))}
      </div>

      <div className="grid-2 about-cols">
        <Panel title="Cara kerja analisis" icon={Activity}>
          <ul className="about-list">
            <li>Zona di titik: endpoint geospasial MAGMA (my-location) dan atribut layer WMS resmi (zona rekomendasi, prakiraan bulanan, pemodelan tsunami).</li>
            <li>Radius: angka "radius N km" dalam rekomendasi laporan terakhir; bentuk sektor memakai poligon zona rekomendasi resmi.</li>
            <li>Jarak & arah: rumus haversine dari koordinat resmi gunung atau episentrum.</li>
            <li>Kedekatan: 4 tingkat relatif terhadap radius rekomendasi (≤ radius, ≤ 2×, ≤ 5×, lebih jauh); untuk gempa 25/50/100 km.</li>
            <li>Area CAP: titik diuji terhadap poligon/lingkaran dalam dokumen CAP yang masih berlaku.</li>
            <li>VONA "searah abu": sudut titik dari puncak dalam ±45° dari arah sebaran yang dilaporkan, di dalam area VONA; bukan prakiraan sebaran.</li>
            <li>Paparan fasilitas: data OpenStreetMap dicocokkan dengan zona KRB resmi per fasilitas.</li>
            <li>Frekuensi: total resmi per rentang tanggal (filter MAGMA); per wilayah, gerakan tanah memakai filter wilayah resmi dan gempa dicocokkan dari lokasi episentrum.</li>
            <li>Perbandingan terbaru vs riwayat adalah statistik jumlah laporan, bukan penilaian status.</li>
            <li>Data lama: setiap tampilan memuat waktu pembaruan; data yang belum dapat diperbarui diberi label "Data lama", dan CCTV lebih dari 6 jam diberi label "Gambar lama".</li>
          </ul>
        </Panel>
        <div className="stack">
          <Panel title="Cara kerja saran, hujan & pola" icon={Waypoints}>
            <ul className="about-list">
              <li>Saran mitigasi: 26 aturan JIKA–MAKA yang membaca hasil analisis titik dan hujan. Saran yang sumbernya tidak bisa dicek tidak dimasukkan.</li>
              <li>Curah hujan: jumlah harian Open-Meteo untuk kotak ±11 km di sekitar titik. Hujan hanya disandingkan dengan zona resmi; aplikasi tidak menghitung tingkat risiko longsor.</li>
              <li>
                Pola antarbahaya: korelasi peringkat (Spearman) dengan dua uji, yaitu angka aslinya dan perubahannya dari hari ke hari. Gunung dibandingkan bila arsipnya memuat ≥ 30 laporan harian, dan jenis gempa
                bila tercatat ≥ 30 kali dalam ≥ 10 hari.
              </li>
            </ul>
          </Panel>
          <Panel title="Notifikasi ntfy" icon={Send}>
            <p className="small">
              <a href="https://ntfy.sh" target="_blank" rel="noreferrer">
                ntfy
              </a>{' '}
              adalah aplikasi notifikasi open source tanpa akun. Aktifkan di halaman Peringatan untuk mendapat alamat pribadi, lalu buka alamat itu di aplikasi ntfy (Android, iPhone, atau browser). Server
              ntfy bisa dijalankan sendiri oleh instansi.
            </p>
          </Panel>
          <Panel title="Notifikasi browser" icon={BellRing}>
            <p className="small">
              Aktifkan di halaman Peringatan. Notifikasi muncul walau tab ditutup; mengekliknya membuka halaman gunung terkait atau riwayat peringatan. Di iPhone/iPad
              (iOS 16.4+), tambahkan aplikasi ke Layar Utama terlebih dahulu.
            </p>
          </Panel>
        </div>
      </div>

      <div className="grid-2 about-cols">
        <div className="stack">
          <Panel title="Data MAGMA yang dipakai" icon={Database}>
            <DataTable columns={['Kelompok', 'Dipakai untuk']} rows={DATA} />
            <div className="small muted">Sekitar 30 endpoint. Semua permintaan ke MAGMA dilakukan dari server GEO-SENTINEL, di-cache, dan dibatasi lajunya.</div>
          </Panel>
          <Panel title="Keamanan & privasi" icon={Lock}>
            <ul className="about-list">
              <li>Kunci akses MAGMA hanya disimpan di server; browser tidak pernah menerimanya.</li>
              <li>Tanpa akun dan kata sandi: titik pantauan terikat ke ID acak di perangkat Anda dan hanya bisa diakses pemiliknya.</li>
              <li>Koordinat titik dikirim server ke MAGMA untuk memeriksa zona resmi, tanpa identitas Anda. Ke layanan cuaca, lokasinya dibulatkan ±11 km; ke USGS tidak dikirim sama sekali.</li>
              <li>Alamat ntfy bersifat rahasia seperti kata sandi; nonaktifkan lalu aktifkan lagi untuk menggantinya.</li>
              <li>Tidak ada fungsi unggah berkas; masukan divalidasi dan laju permintaan dibatasi.</li>
            </ul>
          </Panel>
        </div>
        <Panel title="Batasan" icon={TriangleAlert}>
          <ul className="about-list">
            <li>CCTV berupa gambar tangkapan terakhir, bukan siaran video langsung.</li>
            <li>Aplikasi ini bukan sumber peringatan tsunami: data MAGMA jarang menandai potensi tsunami. Ikuti peringatan resmi BMKG.</li>
            <li>Arsip kajian gempa di sumber terputus (Mei 2021 sampai Juni 2026), dan laporan gerakan tanah memakai tanggal laporan, bukan tanggal kejadian.</li>
            <li>
              Data gempa utama adalah kajian PVMBG (gempa merusak/dirasakan dan M ≥ 5), bukan seluruh gempa yang tercatat, dan terbit setelah dikaji. Gempa terkini M ≥ 4,5 dari USGS
              ditampilkan terpisah sebagai pendamping.
            </li>
            <li>Curah hujan dan layernya adalah perkiraan model cuaca, bukan hasil pengukuran.</li>
            <li>Saran mitigasi bersifat umum dan bukan rekomendasi resmi PVMBG. Untuk keputusan, ikuti PVMBG dan BPBD.</li>
            <li>Pola antarbahaya hanya memakai laporan yang tersimpan di server ini, bukan seluruh riwayat MAGMA; arsipnya bertambah seiring pemakaian.</li>
            <li>Peringatan hanya terkirim selama server berjalan; lihat Status pemantauan di halaman Peringatan.</li>
            <li>Pencocokan wilayah untuk gempa didasarkan pada teks lokasi episentrum pada kajian.</li>
            <li>Akses API MAGMA berlaku selama masa kompetisi; setelahnya data ditandai sebagai data lama.</li>
          </ul>
        </Panel>
      </div>

      <Panel title="Sumber data & atribusi" icon={ScrollText}>
        <ul className="about-list">
          <li>
            Data kebencanaan, layer peta, dan CAP: <b>MAGMA Indonesia, PVMBG — Badan Geologi, Kementerian ESDM</b>.
          </li>
          <li>
            Peta dasar, fasilitas, dan nama wilayah: © kontributor <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> (ODbL).
          </li>
          <li>
            Citra satelit: EOxCloudless 2016 oleh <a href="https://cloudless.eox.at">EOX IT Services GmbH</a> (CC BY 4.0, mengandung data Copernicus Sentinel
            termodifikasi).
          </li>
          <li>
            Curah hujan: <a href="https://open-meteo.com/">Open-Meteo.com</a> (CC BY 4.0), perkiraan model cuaca. Data pendamping, terpisah dari data PVMBG.
          </li>
          <li>
            Gempa terkini: <a href="https://earthquake.usgs.gov/earthquakes/feed/">U.S. Geological Survey</a> (domain publik), data awal yang bisa berbeda dari BMKG dan PVMBG. Data pendamping,
            bisa dimatikan di Lapisan peta.
          </li>
          <li>
            Panduan umum pada saran mitigasi: <a href="https://luk.tsipil.ugm.ac.id/artikel/2017BNPB-BukuSakuTanggapTangkasTangguhBencana.pdf">Buku Saku Tanggap Tangkas Tangguh Menghadapi Bencana, BNPB 2017</a>, dikutip
            pendek beserta nomor halamannya.
          </li>
          <li>Ikon antarmuka: Lucide (ISC). Ikon bahaya, grafik, dan pola latar dibuat khusus untuk GEO-SENTINEL.</li>
        </ul>
        <div className="small muted about-note">Dibuat untuk MAGMA API Hackathon 2026. Aplikasi ini tidak memakai AI generatif, dan tidak ada layanan proprietary yang dipilih oleh aplikasi. Seluruh komponen perangkat lunak berlisensi open source; daftar lengkap ada di README dan THIRD_PARTY_LICENSES.md.</div>
      </Panel>
    </div>
  );
}
