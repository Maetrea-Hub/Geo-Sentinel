<p align="center">
  <img src="web/public/logo-geosentinel.png" alt="GEO-SENTINEL" width="300">
</p>

<p align="center">
  <b>Bahaya geologi dilihat dari lokasi Anda, bukan dari daftar gunung.</b><br>
  Peta multi-bahaya, analisis lokasi, saran mitigasi, dan peringatan dini berbasis geofence.
</p>

<p align="center">
  <b><a href="https://geosentinel.my.id">Buka aplikasi: geosentinel.my.id</a></b> · <b><a href="https://youtu.be/4-H_fUicwKc">Tonton videonya</a></b><br>
  <a href="#coba-dalam-dua-menit">Coba dalam dua menit</a> ·
  <a href="#fitur-utama">Fitur</a> ·
  <a href="#cara-pakai">Cara pakai</a> ·
  <a href="#cara-kerja">Cara kerja</a> ·
  <a href="#instalasi">Instalasi</a> ·
  <a href="#komponen-dan-lisensi">Lisensi</a> ·
  <a href="#dokumentasi">Dokumentasi</a>
</p>

> Data kebencanaan bersumber dari **MAGMA Indonesia, PVMBG**. GEO-SENTINEL **bukan kanal peringatan resmi PVMBG**. Status gunung api ditampilkan apa adanya dari sumber resmi; tidak diubah, tidak ditafsirkan ulang, dan tidak diprakirakan.

![Dashboard GEO-SENTINEL: peta bahaya geologi Indonesia, ringkasan kejadian, dan CCTV gunung api](docs/img/dashboard.jpg)

| | |
|---|---|
| **Aplikasi** | <https://geosentinel.my.id> (web, bisa dipasang di ponsel; tanpa akun) |
| **Video demonstrasi** | <https://youtu.be/4-H_fUicwKc> (6 menit 35 detik, bernarasi dan bersubtitle) |
| **Kode sumber** | <https://github.com/Maetrea-Hub/Geo-Sentinel> |
| **Pembuat** | Tim Mundur, untuk MAGMA API Hackathon 2026 |
| **Untuk siapa** | Warga di sekitar gunung api dan daerah rawan, perangkat desa, sekolah, relawan, dan BPBD |

## Video demonstrasi

<p align="center">
  <a href="https://youtu.be/4-H_fUicwKc"><img src="docs/img/video.jpg" alt="Tonton video demonstrasi GEO-SENTINEL di YouTube" width="640"></a>
</p>

Langsung ke bagiannya: [Dashboard](https://youtu.be/4-H_fUicwKc?t=42) · [Analisis lokasi](https://youtu.be/4-H_fUicwKc?t=82) · [Saran mitigasi](https://youtu.be/4-H_fUicwKc?t=136) · [Lapisan peta](https://youtu.be/4-H_fUicwKc?t=171) · [Geofence](https://youtu.be/4-H_fUicwKc?t=200) · [Peringatan dini](https://youtu.be/4-H_fUicwKc?t=221) · [Halaman gunung api](https://youtu.be/4-H_fUicwKc?t=263) · [Analisis riwayat](https://youtu.be/4-H_fUicwKc?t=293) · [Sumber data](https://youtu.be/4-H_fUicwKc?t=351)

Semua tampilan direkam dari aplikasi daringnya pada 13 Desember 2026. Adegan peringatan di video adalah simulasi.

## Coba dalam dua menit

1. Buka <https://geosentinel.my.id>, lalu ketuk peta di dekat **Gunung Semeru** atau **Merapi**.
2. Baca **Kesimpulan dan saran** di panel "Analisis lokasi". Buka **Mengapa muncul?** pada salah satu saran untuk melihat data dan sumbernya.
3. Isi nama titik, lalu tekan **Pantau** untuk menyimpannya sebagai titik pantauan.
4. Buka halaman **Peringatan**, aktifkan **Notifikasi browser** atau **ntfy**, lalu tekan **Skenario demo lengkap**. Tiga peringatan berlabel SIMULASI dikirim ke titik Anda sendiri.

Data diperbarui langsung selama kredensial API kompetisi aktif, yaitu sampai 14 Desember 2026 pukul 07.00 WIB. Setelah itu data terakhir tetap bisa dibuka, berlabel "Data lama" beserta waktunya.

## Permasalahan

Data MAGMA Indonesia lengkap, tetapi disusun menurut sumber bahayanya: daftar gunung, laporan aktivitas, kajian gempa. Warga, perangkat desa, dan BPBD harus menerjemahkannya sendiri menjadi pertanyaan yang penting bagi mereka.

| Pertanyaan | Jawaban di GEO-SENTINEL |
|---|---|
| Apakah rumah atau sekolah ini berada di zona bahaya? | Analisis lokasi: zona resmi gunung api, gerakan tanah, gempa, dan tsunami di satu titik |
| Apa yang harus saya lakukan? | Kesimpulan dan saran mitigasi, lengkap dengan alasan dan sumbernya |
| Apakah kejadian baru ini menyangkut saya? | Peringatan hanya untuk kejadian di sekitar titik pantauan, dengan alasan mengapa dikirim |
| Siapa yang terdampak bila status gunung naik? | Permukiman, sekolah, faskes, dan tempat ibadah per zona KRB resmi |
| Apakah aktivitas sekarang lebih banyak dari biasanya? | Perbandingan jumlah laporan terbaru dengan riwayatnya |

### Yang membedakan

- **Berangkat dari lokasi pengguna.** Satu ketukan menggabungkan zona KRB, zona rekomendasi, area CAP yang berlaku, dan kejadian terdekat, yang biasanya harus dibuka satu per satu.
- **Alasannya bisa diperiksa.** Setiap saran dan peringatan menyebut data pemicu, aturan, dan sumber resminya.
- **Jujur soal yang belum pasti.** Larangan ke arah atau aliran sungai tertentu ditulis "belum bisa dipastikan" beserta kutipan resminya, bukan ditebak.
- **Bisa dilanggan sistem lain.** CAP MAGMA diterbitkan ulang sebagai feed per wilayah, misalnya untuk BPBD.

## Fitur utama

- **Peta multi-bahaya.** Gunung api, gempa bumi, gerakan tanah, area peringatan resmi (CAP), dan tujuh layer peta resmi PVMBG dalam satu tampilan.
- **Analisis lokasi.** Ketuk peta atau pakai GPS untuk melihat zona bahaya di titik itu, jarak ke gunung terdekat, dan posisinya terhadap radius rekomendasi.
- **Kesimpulan dan saran mitigasi.** Sistem pakar berisi 26 aturan menyusun saran dalam tiga kelompok: *Lakukan sekarang*, *Siapkan*, dan *Pantau*. Setiap saran bisa dibuka alasannya. Ini bukan AI generatif, jadi data yang sama selalu menghasilkan saran yang sama.
- **Geofence dan peringatan dini.** Simpan titik dengan lingkar 1–100 km. Peringatan dikirim lewat notifikasi browser dan ntfy, dengan prioritas sesuai dampaknya ke titik itu.
- **Halaman gunung api.** Status dan rekomendasi resmi, CCTV, seismogram, VONA, kegempaan harian, dan fasilitas yang berpotensi terdampak.
- **Analisis kejadian.** Frekuensi 12 bulan, sebaran per wilayah sampai kecamatan, dan hubungan antarjenis gempa vulkanik yang lolos dua uji statistik.
- **Siap dipakai di lapangan.** Istilah teknis dijelaskan dalam bahasa awam, ada lembar ringkasan A4 siap cetak, dan data terakhir tetap terbuka saat sinyal hilang.

Uraian lengkap setiap fitur ada di [docs/fitur.md](docs/fitur.md).

### Tampilan

| Analisis lokasi | Analisis kejadian |
|---|---|
| ![Analisis lokasi di dekat Gunung Semeru dengan cincin jarak dan daftar saran](docs/img/analisis-lokasi.jpg) | ![Grafik hubungan antarjenis gempa vulkanik Gunung Awu](docs/img/pola.jpg) |

<table>
  <tr>
    <th>Saran mitigasi</th>
    <th>Halaman gunung api</th>
    <th>Peringatan</th>
  </tr>
  <tr>
    <td><img src="docs/img/hp-saran.jpg" alt="Kesimpulan dan saran mitigasi di ponsel" width="260"></td>
    <td><img src="docs/img/hp-gunung.jpg" alt="Halaman Gunung Semeru di ponsel" width="260"></td>
    <td><img src="docs/img/hp-peringatan.jpg" alt="Kanal peringatan dan status pemantauan di ponsel" width="260"></td>
  </tr>
</table>

<sub>Tangkapan layar 12 Desember 2026, sekitar pukul 21.40 WIB. Sumber: MAGMA Indonesia, PVMBG. Lokasi yang dianalisis hanya contoh. Gambar ini bukan informasi terkini dan bukan peringatan resmi.</sub>

## Cara kerja

```mermaid
flowchart LR
  MAGMA["MAGMA Indonesia API<br/>sumber utama"] --> KLIEN
  LAIN["Open-Meteo, USGS, OpenStreetMap<br/>data pendamping"] --> KLIEN
  subgraph SERVER["Server GEO-SENTINEL"]
    KLIEN["Klien API<br/>login, kuota, cache"] --> DB[("SQLite<br/>cache dan arsip")]
    DB --> ANALISIS["Analisis titik,<br/>saran, dan pola"]
    DB --> PEMANTAU["Pemantau kejadian<br/>dan geofence"]
  end
  ANALISIS --> WEB["Aplikasi web"]
  PEMANTAU --> NOTIF["Notifikasi browser<br/>dan ntfy"]
```

1. **Semua permintaan ke MAGMA berangkat dari server**, termasuk gambar CCTV dan seismogram. Browser tidak pernah menerima App ID, Secret Key, atau token.
2. **Jawaban disimpan beserta waktu pengambilannya.** Data yang sudah lewat masa segarnya tetap bisa dibaca, tetapi diberi label "Data lama".
3. **Pemantau berjalan tiap menit** dan mencocokkan kejadian baru dengan titik pantauan. Letusan berulang dari gunung yang sama dirangkum tiap 3 jam, kecuali situasinya meningkat.
4. **Yang tidak pasti ditulis tidak pasti.** Sumber yang gagal diperiksa ditampilkan sebagai "belum bisa dimuat", bukan 0 atau "aman". Larangan ke arah atau aliran sungai tertentu dikutip utuh, tidak ditafsirkan aplikasi.

Perhitungan radius, prioritas peringatan, saran, dan uji statistik dijelaskan di [docs/metode.md](docs/metode.md).

## Pemanfaatan API MAGMA

| Kelompok API | Dipakai untuk |
|---|---|
| Gunung api (daftar, VAR, VEN, VONA, visual, helicorder) | Status, rekomendasi, letusan, peringatan penerbangan, kegempaan harian, CCTV, dan seismogram |
| Gempa bumi dan tsunami | Peta, arsip, frekuensi bulanan, dan peringatan |
| Gerakan tanah | Peta, arsip, frekuensi per wilayah, dan peringatan |
| Geospatial (`my-location`, WMS) | Zona bahaya resmi per titik dan per fasilitas, serta tujuh layer peta |
| CAP 1.2 | Area, arahan, dan masa berlaku peringatan resmi |
| Geohazard Dashboard dan laporan khusus | Rekomendasi teknis dan statistik laporan |
| Wilayah administratif | Penyaring provinsi, kabupaten/kota, dan kecamatan |

Aplikasi mematuhi batas API: login paling banyak sekali per jam, paling banyak 50 permintaan per menit dan 4.500 per hari (batas resmi 60 dan 5.000), dan endpoint yang menolak permintaan dijeda 1 jam. Token disimpan dan dipakai ulang, juga setelah server dinyalakan ulang, dan `Retry-After` dari sumber dipatuhi.

Daftar endpoint, masa simpan cache, feed CAP per wilayah, dan cara menambah layer WMS ada di [docs/api-magma.md](docs/api-magma.md).

## Teknologi

- **Tampilan:** React 19, Vite, Leaflet, dan PWA. Grafik serta ikon bahaya dibuat sendiri dengan SVG.
- **Server:** Node.js, Fastify, dan SQLite bawaan Node.js, tanpa server basis data terpisah.
- **Peringatan:** Web Push (standar terbuka) dan ntfy (open source).
- **Data pendamping:** Open-Meteo untuk curah hujan, USGS untuk gempa terkini, OpenStreetMap untuk fasilitas dan nama wilayah. Semuanya berlabel sumber sendiri dan tidak dijumlahkan dengan data MAGMA.

## Instalasi

Bagian ini untuk menjalankan server sendiri; untuk sekadar mencoba, buka <https://geosentinel.my.id>.

Yang dibutuhkan: **Node.js 26** (versi yang dipakai dan diuji) serta **App ID dan Secret Key API MAGMA** dari PVMBG. Tanpa keduanya server tidak akan berjalan.

```bash
git clone https://github.com/Maetrea-Hub/Geo-Sentinel.git
cd Geo-Sentinel

# 1. Bangun tampilan web
cd web
npm ci
npm run build

# 2. Siapkan server
cd ../server
npm ci
cp .env.example .env     # lalu isi MAGMA_APP_ID dan MAGMA_SECRET_KEY

# 3. Jalankan
npm start                # buka http://localhost:8787
```

- Saat pertama kali berjalan, arsip kejadian terisi bertahap selama beberapa menit, jadi sebagian grafik belum langsung penuh.
- **Satu kredensial hanya untuk satu server**, karena MAGMA membatasi login sekali per jam. Jangan menjalankan salinan kedua dengan kredensial yang sama.
- Notifikasi browser baru aktif setelah kunci VAPID diisi; caranya ada di [docs/menjalankan.md](docs/menjalankan.md#notifikasi-browser).

| Perintah | Folder | Kegunaan |
|---|---|---|
| `npm test` | `server` | 68 pengujian otomatis tanpa jaringan dan tanpa kredensial: batas login dan kuota, pembacaan radius dan CAP, prioritas peringatan, aturan saran, dan uji pola |
| `npm run dev` | `server`, `web` | Mode pengembangan; tampilan di `http://localhost:5173` |
| `npm run lint` | `web` | Pemeriksaan kode tampilan |

Pengaturan notifikasi, pemasangan dengan HTTPS, dan semua variabel lingkungan ada di [docs/menjalankan.md](docs/menjalankan.md).

## Cara pakai

Aplikasi dibuka di <https://geosentinel.my.id> lewat browser ponsel atau komputer, tanpa mendaftar. Ada lima halaman:

| Halaman | Dipakai untuk |
|---|---|
| **Dashboard** | Melihat peta, CCTV, kejadian terbaru, dan menganalisis satu lokasi |
| **Analisis** | Melihat riwayat kejadian per bulan dan per wilayah |
| **Geofence** | Mengelola titik pantauan dan lingkar pantaunya |
| **Peringatan** | Mengaktifkan notifikasi dan membaca riwayat peringatan |
| **Tentang** | Membaca arti warna, ikon, dan sumber data |

### 1. Memeriksa bahaya di satu lokasi

1. Di **Dashboard**, tekan **Analisis lokasi saya** dan izinkan akses lokasi. Untuk tempat lain, ketuk titiknya di peta.
2. Tunggu hasilnya di panel **Analisis lokasi**. Di ponsel, panel ini ada di bawah peta.
3. Baca **Apa artinya bagi saya?** lebih dulu, lalu **Kesimpulan dan saran**. Dahulukan kelompok **Lakukan sekarang**.
4. Tekan **Mengapa muncul?** untuk melihat data dan sumber di balik sebuah saran.
5. Gulir ke bawah untuk melihat zona bahaya resmi, gunung terdekat, curah hujan, dan kejadian di sekitar titik.

Lokasi dari komputer atau laptop bisa meleset beberapa kilometer. Periksa letak penandanya di peta sebelum membaca hasilnya.

### 2. Memantau lokasi dan menerima peringatan

1. **Simpan titiknya.** Tekan **Pantau lokasi saya** di Dashboard, atau isi nama titik di hasil analisis lalu tekan **Pantau**. Titik juga bisa ditambah dengan mengetuk peta di halaman **Geofence**. Satu perangkat bisa menyimpan sampai 10 titik.
2. **Atur lingkarnya.** Di halaman **Geofence**, geser **Radius geofence** (1–100 km) dan pilih jenis bahaya yang dipantau: gunung api, gempa bumi, tsunami, atau gerakan tanah.
3. **Aktifkan kanal.** Di halaman **Peringatan**, pilih salah satu atau keduanya:

   | Kanal | Cara mengaktifkan |
   |---|---|
   | **Notifikasi browser** | Tekan **Aktifkan**, lalu izinkan notifikasi. Di iPhone, pasang dulu aplikasinya ke Layar Utama |
   | **ntfy** | Tekan **Aktifkan**, pasang aplikasi ntfy, lalu buka alamat yang diberikan. Jangan bagikan alamat itu, karena berfungsi seperti kata sandi |

4. **Uji.** Tekan **Kirim notifikasi uji**. Untuk melihat contoh peringatan, tekan **Skenario demo lengkap**; pesannya berlabel SIMULASI dan hanya dikirim ke titik Anda sendiri.
5. **Periksa kapan saja.** Tekan **Periksa semua titik saya** di Dashboard untuk mencocokkan semua titik dengan larangan dan peringatan resmi yang sedang berlaku.

Bila notifikasi browser tidak muncul, terutama di Brave, lihat [docs/menjalankan.md](docs/menjalankan.md#notifikasi-browser).

### 3. Melihat satu gunung api

1. Klik ikon gunung di peta, atau kartu gunung di bagian bawah Dashboard.
2. Baca **Rekomendasi resmi** secara utuh. Lingkaran di peta hanya menggambar radius yang tertulis jelas; larangan ke arah tertentu ada di teksnya.
3. Di **Jangkauan & paparan**, ganti antara **Zona rekomendasi** dan **Peta KRB** untuk melihat fasilitas yang berpotensi terdampak. Perhitungan pertama untuk sebuah gunung bisa memakan beberapa menit.
4. Klik gambar **CCTV** untuk memperbesar, lalu geser untuk berpindah kamera. Perhatikan waktu tangkapnya.

### 4. Menampilkan peta resmi PVMBG

1. Tekan tombol **Lapisan peta** di kiri atas peta.
2. Buka **Peta resmi PVMBG (WMS)**, lalu centang layer yang diinginkan, misalnya KRB gunung api atau zona kerentanan gerakan tanah.
3. Ketuk peta untuk membaca keterangan zona di titik itu. Penggesernya mengatur seberapa tembus layernya.
4. Untuk prakiraan gerakan tanah, pilih bulannya.

Di panel yang sama, peta dasar bisa diganti dan data pendamping (USGS dan Open-Meteo) bisa dinyalakan atau dimatikan.

### 5. Membaca riwayat kejadian

1. Di halaman **Analisis**, pilih provinsi, lalu kabupaten/kota dan kecamatan bila perlu.
2. Klik batang grafik atau pilih bulan untuk menyaring peta dan grafik lain. Tombol **Putar** menampilkan sebaran bulan demi bulan.
3. Ganti tampilan peta antara **Titik** dan **Kepadatan**.
4. Salin alamat halamannya untuk membagikan pilihan wilayah yang sama.

Angka di halaman ini adalah jumlah laporan, bukan tingkat bahaya dan bukan prakiraan.

### 6. Membuat bahan untuk desa, sekolah, atau BPBD

- **Lembar A4:** pada hasil analisis, tekan **Ringkasan siap cetak / bagikan**, lalu pilih **Cetak / Simpan PDF** atau **Salin tautan**. Di halaman Geofence, tombolnya bergambar printer.
- **Pesan grup:** tekan **Bagikan kondisi terkini** di Dashboard untuk menyusun ringkasan status gunung api dan letusan.
- **Sistem lain:** langgan feed peringatan resmi untuk satu wilayah, misalnya `https://geosentinel.my.id/api/cap/feed.atom?lat=-8.15&lng=112.95&radius_km=50`.

### 7. Memasang di ponsel dan memakai saat sinyal buruk

- **Android:** buka menu browser, lalu pilih **Instal aplikasi** atau **Tambahkan ke layar utama**.
- **iPhone:** buka di Safari, tekan **Bagikan**, lalu **Tambah ke Layar Utama**.
- Buka titik dan gunung yang penting selagi ada sinyal. Salinan terakhirnya tetap bisa dibaca saat luring, lengkap dengan waktu simpannya.

### Arti keterangan yang sering muncul

| Keterangan | Artinya |
|---|---|
| **Data lama** | Sumber belum bisa diperbarui. Yang tampil adalah salinan terakhir; lihat waktunya |
| **Belum bisa dipastikan** | Ada larangan ke arah atau aliran sungai tertentu, atau sumbernya gagal diperiksa. Cocokkan dengan teks resminya |
| **Belum bisa dimuat** | Data gagal diambil. Ini bukan berarti tidak ada kejadian |
| **Tidak ada data zona** | Peta resmi tidak memuat keterangan untuk titik itu. Ini bukan berarti aman |
| **Kritis, Tinggi, Sedang, Info** | Prioritas menurut dampak ke titik Anda, bukan status resmi gunung api |
| **SIMULASI** | Pesan contoh, bukan kejadian nyata |

Istilah teknis seperti "gempa Hembusan" atau "KRB III" bisa diketuk untuk melihat penjelasannya. **Dalam keadaan darurat, ikuti arahan petugas, PVMBG, dan BPBD setempat, atau hubungi 112.**

## Keamanan

- Secret Key dan token hanya ada di server, dan berkasnya dikecualikan dari repositori. Contoh pengaturan tersedia di [server/.env.example](server/.env.example).
- Semua masukan divalidasi: koordinat dibatasi wilayah Indonesia, radius 1–100 km, paling banyak 10 titik per pengguna, dan ukuran permintaan paling besar 16 KB.
- Laju permintaan dibatasi per alamat IP. Header keamanan aktif, termasuk Content-Security-Policy, dan HSTS saat memakai HTTPS.
- Proksi gambar dan WMS hanya melayani alamat yang diizinkan. Tidak ada fungsi unggah berkas maupun fungsi admin.
- Tidak ada akun, nama, atau nomor telepon. Pengguna dikenali dengan ID acak, dan titik pantauan di server hanya bisa dibuka pemiliknya.
- Lokasi pengguna hanya dikirim ke MAGMA untuk memeriksa zona bahaya. Untuk curah hujan, lokasinya dibulatkan dulu sampai ±11 km.
- Server daring hanya membuka port SSH, HTTP, dan HTTPS; HTTP dialihkan ke HTTPS.

**Hasil pemindaian dependensi, 13 Desember 2026:**

```
server$ npm audit   →  found 0 vulnerabilities
web$    npm audit   →  found 0 vulnerabilities
```

## Keterbatasan

- **Bukan pengganti peringatan resmi.** Peringatan bergantung pada waktu terbit laporan MAGMA, layanan notifikasi, dan koneksi pengguna.
- **Tsunami.** Data MAGMA jarang menandai potensi tsunami. Untuk gempa dan tsunami, ikuti BMKG.
- **Arah larangan tidak digambar.** Hanya radius yang tertulis jelas yang menjadi lingkaran; larangan sektoral ditampilkan sebagai kutipan.
- **Titik pantauan terikat pada satu browser.** Tanpa akun, titik harus dibuat ulang bila pengguna berganti perangkat atau menghapus data browser.
- **Data fasilitas** bergantung pada kelengkapan OpenStreetMap dan pada server publik Overpass, yang kadang penuh.

Batasan setiap perhitungan dijelaskan di [docs/metode.md](docs/metode.md).

## Komponen dan lisensi

Kode sumber GEO-SENTINEL buatan Tim Mundur tidak disertai lisensi terpisah. Pengalihan hak ekonominya kepada PVMBG mengikuti Peraturan MAGMA API Hackathon 2026 bagian 9. Komponen, data, dan layanan pihak ketiga di bawah ini tetap tunduk pada lisensi dan persyaratan pemiliknya masing-masing.

### Perangkat lunak

| Komponen | Versi | Sumber | Lisensi |
|---|---|---|---|
| Node.js | 26.6 | nodejs.org | MIT |
| SQLite (bawaan Node.js) | 3.53 | sqlite.org | Domain publik |
| Caddy (HTTPS di server daring) | 2.11.9 | caddyserver.com | Apache-2.0 |
| fastify | 5.12.8 | npm | MIT |
| @fastify/cors | 11.4.3 | npm | MIT |
| @fastify/static | 11.0.0 | npm | MIT |
| web-push | 4.0.0 | npm | MPL-2.0 |
| react, react-dom | 19.3.1 | npm | MIT |
| leaflet | 1.9.4 | npm | BSD-2-Clause |
| lucide-react | 1.89.0 | npm | ISC |
| vite (pengembangan) | 8.4.2 | npm | MIT |
| @vitejs/plugin-react (pengembangan) | 6.3.1 | npm | MIT |
| oxlint (pengembangan) | 1.97.0 | npm | MIT |

Paket turunan beserta hak cipta dan teks lisensinya ada di [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

### Data dan layanan pihak ketiga

| Data dan layanan | Versi | Sumber | Lisensi |
|---|---|---|---|
| MAGMA Indonesia API | v2 | vsi.esdm.go.id | Akses hackathon dari PVMBG |
| Open-Meteo, curah hujan | v1 | open-meteo.com | Data CC BY 4.0, perangkat lunak AGPL-3.0 |
| USGS Earthquake Feed, gempa terkini | v1.0 | earthquake.usgs.gov | Domain publik, kredit U.S. Geological Survey |
| OpenStreetMap, peta dan nama wilayah | data 11 Des 2026 | openstreetmap.org | Data ODbL 1.0; gambar peta mengikuti Tile Usage Policy |
| Overpass API, data fasilitas | layanan publik | overpass-api.de | Data ODbL 1.0, perangkat lunak AGPL-3.0 |
| EOxCloudless, citra satelit Sentinel-2 | edisi 2016 | cloudless.eox.at (EOX IT Services) | CC BY 4.0, memuat data Copernicus yang dimodifikasi |
| ntfy, kanal notifikasi | layanan publik | ntfy.sh | Apache-2.0 / GPL-2.0 |
| Buku Saku Tanggap Tangkas Tangguh Menghadapi Bencana | 2017 | BNPB | Hak cipta BNPB; hanya dikutip pendek dengan nomor halaman |

### Persyaratan yang berlaku

| Layanan | Persyaratan utama | Penerapan di aplikasi |
|---|---|---|
| **MAGMA Indonesia API** | Cantumkan sumber, waktu pembaruan, dan keterangan bukan kanal resmi. Kredensial hanya di server. Login maksimal 1 kali per jam; 60 permintaan per menit dan 5.000 per hari. | Keterangan tampil di setiap halaman. Token dipakai ulang; permintaan dibatasi 50 per menit dan 4.500 per hari |
| [**Open-Meteo**](https://open-meteo.com/en/terms) | Tautan ke Open-Meteo di dekat data. Layanan gratisnya hanya untuk pemakaian nonkomersial, di bawah 10.000 permintaan per hari, 5.000 per jam, dan 600 per menit. | Tautan tampil di panel hujan dan layer peta. Tidak ada iklan atau langganan. Jawaban disimpan 1–3 jam |
| [**USGS**](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits) | Domain publik; diminta mencantumkan kredit. Logo USGS tidak boleh dipakai tanpa izin. | Kredit dan tautan tampil di dekat data. Logo tidak dipakai |
| [**Data OpenStreetMap**](https://www.openstreetmap.org/copyright) | Kredit "OpenStreetMap contributors". Data turunan dibagikan dengan lisensi ODbL yang sama. | Kredit tampil di peta. Berkas `server/assets/places-id.json` berlisensi ODbL 1.0 |
| [**Gambar peta OpenStreetMap**](https://operations.osmfoundation.org/policies/tiles/) | Kredit selalu terlihat di peta. Tidak boleh diunduh massal atau disimpan untuk luring. Tanpa jaminan layanan. | Dimuat langsung oleh browser sesuai tampilan, tidak disimpan untuk mode luring |
| [**Overpass API**](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html) | Server publiknya diutamakan untuk komunitas OpenStreetMap dan tidak dianjurkan sebagai penopang tetap sebuah aplikasi. Maksimal sekitar 10.000 permintaan dan 1 GB per hari. | Satu permintaan per gunung, disimpan 7 hari. Untuk pemakaian tetap, siapkan server Overpass sendiri dan ganti alamatnya di `server/src/exposure.js` |
| [**EOxCloudless**](https://cloudless.eox.at/documentation/faq) | Kalimat atribusi baku dari EOX. Edisi 2016 berlisensi CC BY 4.0; edisi 2018 ke atas butuh lisensi berbayar untuk pemakaian komersial. Pemakaian server harus wajar. | Hanya edisi 2016 yang dipakai, dengan atribusi baku di peta |
| [**ntfy.sh**](https://docs.ntfy.sh/terms/) | Jumlah pesan harian dibatasi. Tidak boleh menjadi satu-satunya sarana peringatan darurat. Nama topik berfungsi sebagai kata sandi. | Ada kanal kedua (notifikasi browser) dan keterangan bahwa aplikasi bukan kanal resmi. Topik dibuat acak |

**Aplikasi ini tidak memilih layanan proprietary apa pun.** Notifikasi browser memakai standar terbuka dan diantar oleh layanan push bawaan browser masing-masing pengguna; ntfy tersedia sebagai penggantinya yang sepenuhnya open source. Open-Meteo, ntfy, dan server peta bisa diganti dengan server sendiri.

Persyaratan diperiksa di halaman resmi masing-masing layanan pada 12 Desember 2026.

### Materi video demonstrasi

Materi ini hanya dipakai di video dan tidak menjadi bagian aplikasi.

| Materi | Sumber | Lisensi atau persyaratan |
|---|---|---|
| Suara narasi sintetis | [ElevenLabs](https://elevenlabs.io) (elevenlabs.io), paket gratis | Hanya pemakaian nonkomersial, dengan atribusi ke elevenlabs.io |
| Font Chakra Petch | Google Fonts | SIL Open Font License 1.1 |
| Logo komponen perangkat lunak | [gilbarbara/logos](https://github.com/gilbarbara/logos), [Simple Icons](https://simpleicons.org), [Devicon](https://devicon.dev) | CC0 1.0 (dua yang pertama), MIT (Devicon). Merek tetap milik masing-masing proyek |
| Musik, efek suara, dan animasi | Dibuat Tim Mundur dengan kode sendiri | Tanpa materi pihak ketiga |

## Penggunaan asisten AI

| Asisten | Kegunaan |
|---|---|
| Claude (Anthropic) lewat Claude Code | Menelaah peraturan dan dokumentasi API, merancang arsitektur, menulis kode server dan tampilan, merancang UI, menulis pengujian, menyusun dokumentasi, serta menyusun naskah, animasi, dan musik video demonstrasi |
| ElevenLabs | Menyuarakan narasi video demonstrasi dengan suara sintetis |

Tim Mundur bertanggung jawab penuh atas seluruh kode sumber. Asisten AI hanya dipakai saat pengembangan dan pembuatan video; aplikasi yang berjalan tidak memakai model AI.

## Keberlanjutan

- Semua komponen yang dibutuhkan untuk menjalankan aplikasi bersifat open source, dan seluruh data tersimpan dalam satu berkas SQLite. PVMBG dapat memasangnya di satu server tanpa biaya lisensi. Aplikasi daring saat ini berjalan di server 1 core dengan RAM 1 GB.
- Layer peta resmi baru cukup ditambahkan di satu berkas pengaturan.
- Pengembangan berikutnya yang paling berguna: ekspor laporan paparan per kabupaten untuk BPBD, rute menjauh dari radius larangan, dan data jumlah penduduk terdampak.

## Tim Mundur

| Nama | Peran |
|---|---|
| Kensell Maetrea Hamalat 'Arsy | Ketua tim |
| Sahwa Rifki Mustofa | Anggota |
| Ali Mustofa | Anggota |

## Dokumentasi

| Dokumen | Isi |
|---|---|
| [docs/fitur.md](docs/fitur.md) | Uraian lengkap setiap halaman dan fitur |
| [docs/metode.md](docs/metode.md) | Cara menghitung radius, prioritas, saran, dan pola, beserta batasannya |
| [docs/api-magma.md](docs/api-magma.md) | Endpoint MAGMA, kuota, cache, layer WMS, dan feed CAP per wilayah |
| [docs/menjalankan.md](docs/menjalankan.md) | Pengaturan, notifikasi, HTTPS, dan struktur kode |
