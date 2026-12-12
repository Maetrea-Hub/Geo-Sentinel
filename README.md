<p align="center">
  <img src="web/public/logo-geosentinel.png" alt="GEO-SENTINEL" width="300">
</p>

<p align="center">
  <b>Bahaya geologi dilihat dari lokasi Anda, bukan dari daftar gunung.</b><br>
  Peta multi-bahaya, analisis lokasi, saran mitigasi, dan peringatan dini berbasis geofence.
</p>

> Data kebencanaan bersumber dari **MAGMA Indonesia, PVMBG**. GEO-SENTINEL **bukan kanal peringatan resmi PVMBG**. Status gunung api ditampilkan apa adanya dari sumber resmi; tidak diubah, tidak ditafsirkan ulang, dan tidak diprakirakan.

![Dashboard GEO-SENTINEL: peta bahaya geologi Indonesia, ringkasan kejadian, dan CCTV gunung api](docs/img/dashboard.jpg)

Dibuat oleh **Tim Mundur** untuk MAGMA API Hackathon 2026. Kode sumber: <https://github.com/Maetrea-Hub/Geo-Sentinel>

## Permasalahan

Data MAGMA Indonesia lengkap, tetapi disusun menurut sumber bahayanya: daftar gunung, laporan aktivitas, kajian gempa. Warga, perangkat desa, dan BPBD harus menerjemahkannya sendiri menjadi pertanyaan yang penting bagi mereka.

| Pertanyaan | Jawaban di GEO-SENTINEL |
|---|---|
| Apakah rumah atau sekolah ini berada di zona bahaya? | Analisis lokasi: zona resmi gunung api, gerakan tanah, gempa, dan tsunami di satu titik |
| Apa yang harus saya lakukan? | Kesimpulan dan saran mitigasi, lengkap dengan alasan dan sumbernya |
| Apakah kejadian baru ini menyangkut saya? | Peringatan hanya untuk kejadian di sekitar titik pantauan, dengan alasan mengapa dikirim |
| Siapa yang terdampak bila status gunung naik? | Permukiman, sekolah, faskes, dan tempat ibadah per zona KRB resmi |
| Apakah aktivitas sekarang lebih banyak dari biasanya? | Perbandingan jumlah laporan terbaru dengan riwayatnya |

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

Aplikasi mematuhi batas API: login paling banyak sekali per jam, paling banyak 50 permintaan per menit dan 4.500 per hari (batas resmi 60 dan 5.000), dan endpoint yang menolak permintaan dijeda 1 jam. GEO-SENTINEL juga menerbitkan ulang CAP MAGMA sebagai feed per wilayah yang bisa dilanggan sistem lain, misalnya milik BPBD.

Daftar endpoint, masa simpan cache, dan cara menambah layer WMS ada di [docs/api-magma.md](docs/api-magma.md).

## Teknologi

- **Tampilan:** React 19, Vite, Leaflet, dan PWA. Grafik serta ikon bahaya dibuat sendiri dengan SVG.
- **Server:** Node.js, Fastify, dan SQLite bawaan Node.js, tanpa server basis data terpisah.
- **Peringatan:** Web Push (standar terbuka) dan ntfy (open source).
- **Data pendamping:** Open-Meteo untuk curah hujan, USGS untuk gempa terkini, OpenStreetMap untuk fasilitas dan nama wilayah. Semuanya berlabel sumber sendiri dan tidak dijumlahkan dengan data MAGMA.

## Instalasi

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

Saat pertama kali berjalan, arsip kejadian terisi bertahap selama beberapa menit, jadi sebagian grafik belum langsung penuh.

| Perintah | Folder | Kegunaan |
|---|---|---|
| `npm test` | `server` | 62 pengujian otomatis, tanpa jaringan dan tanpa kredensial |
| `npm run dev` | `server`, `web` | Mode pengembangan; tampilan di `http://localhost:5173` |
| `npm run lint` | `web` | Pemeriksaan kode tampilan |

Pengaturan notifikasi, pemasangan dengan HTTPS, dan semua variabel lingkungan ada di [docs/menjalankan.md](docs/menjalankan.md).

## Cara pakai

1. **Dashboard:** ketuk peta, atau tekan **Analisis lokasi saya**. Baca kesimpulan dan sarannya di panel kanan.
2. Simpan titik itu dan atur lingkar pantaunya di halaman **Geofence**.
3. Di halaman **Peringatan**, aktifkan notifikasi browser atau ntfy, lalu tekan **Kirim notifikasi uji**.
4. Klik ikon gunung di peta untuk membuka halaman gunung tersebut.
5. Untuk demo, tekan **Skenario demo lengkap** di halaman Peringatan. Pesannya berlabel SIMULASI dan hanya dikirim ke titik Anda sendiri.

## Keamanan

- Secret Key dan token hanya ada di server, dan berkasnya dikecualikan dari repositori. Contoh pengaturan tersedia di [server/.env.example](server/.env.example).
- Semua masukan divalidasi: koordinat dibatasi wilayah Indonesia, radius 1–100 km, paling banyak 10 titik per pengguna, dan ukuran permintaan paling besar 16 KB.
- Laju permintaan dibatasi per alamat IP. Header keamanan aktif, termasuk Content-Security-Policy, dan HSTS saat memakai HTTPS.
- Proksi gambar dan WMS hanya melayani alamat yang diizinkan. Tidak ada fungsi unggah berkas maupun fungsi admin.
- Tidak ada akun, nama, atau nomor telepon. Pengguna dikenali dengan ID acak, dan titik pantauan di server hanya bisa dibuka pemiliknya.

**Hasil pemindaian dependensi, 12 Desember 2026:**

```
server$ npm audit   →  found 0 vulnerabilities
web$    npm audit   →  found 0 vulnerabilities
```

## Komponen dan lisensi

| Komponen | Versi | Sumber | Lisensi |
|---|---|---|---|
| Node.js | 26.6 | nodejs.org | MIT |
| SQLite (bawaan Node.js) | 3.53 | sqlite.org | Domain publik |
| fastify | 5.12.8 | npm | MIT |
| @fastify/cors | 11.4.3 | npm | MIT |
| @fastify/static | 11.0.0 | npm | MIT |
| web-push | 4.0.0 | npm | MPL-2.0 |
| react, react-dom | 19.3.1 | npm | MIT |
| leaflet | 1.9.4 | npm | BSD-2-Clause |
| lucide-react | 1.89.0 | npm | ISC |
| vite (pengembangan) | 8.4.2 | npm | MIT |
| @vitejs/plugin-react (pengembangan) | 6.3.1 | npm | MIT |
| @types/react, @types/react-dom (pengembangan) | 19.3.3, 19.3.0 | npm | MIT |
| oxlint (pengembangan) | 1.97.0 | npm | MIT |

| Data dan layanan | Versi | Sumber | Lisensi |
|---|---|---|---|
| MAGMA Indonesia API | v2 | vsi.esdm.go.id | Akses hackathon dari PVMBG |
| Open-Meteo, curah hujan | v1 | open-meteo.com | Data CC BY 4.0, perangkat lunak AGPL-3.0 |
| USGS Earthquake Feed, gempa terkini | v1.0 | earthquake.usgs.gov | Domain publik, kredit U.S. Geological Survey |
| OpenStreetMap, peta dan nama wilayah | data 11 Des 2026 | openstreetmap.org | Data ODbL 1.0, gambar peta CC BY-SA |
| Overpass API, data fasilitas | layanan publik | overpass-api.de | Data ODbL 1.0, perangkat lunak AGPL-3.0 |
| Sentinel-2 cloudless, citra satelit | 2016 | s2maps.eu (EOX IT Services) | CC BY 4.0, memuat data Copernicus yang dimodifikasi |
| ntfy, kanal notifikasi | layanan publik | ntfy.sh | Apache-2.0 / GPL-2.0 |

**Aplikasi ini tidak memilih layanan proprietary apa pun.** Notifikasi browser memakai standar terbuka dan diantar oleh layanan push bawaan browser masing-masing pengguna; ntfy tersedia sebagai penggantinya yang sepenuhnya open source. Open-Meteo, ntfy, dan server peta bisa diganti dengan server sendiri.

Paket turunan beserta hak cipta dan teks lisensinya ada di [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

## Penggunaan asisten AI

| Asisten | Kegunaan |
|---|---|
| Claude (Anthropic) lewat Claude Code | Menelaah peraturan dan dokumentasi API, merancang arsitektur, menulis kode server dan tampilan, merancang UI, menulis pengujian, dan menyusun dokumentasi |

Tim Mundur bertanggung jawab penuh atas seluruh kode sumber. Asisten AI hanya dipakai saat pengembangan; aplikasi yang berjalan tidak memakai model AI.

## Keberlanjutan

- Semua komponen yang dibutuhkan untuk menjalankan aplikasi bersifat open source, dan seluruh data tersimpan dalam satu berkas SQLite. PVMBG dapat memasangnya di satu server tanpa biaya lisensi.
- Layer peta resmi baru cukup ditambahkan di satu berkas pengaturan.
- Pengembangan berikutnya yang paling berguna: ekspor laporan paparan per kabupaten untuk BPBD, rute menjauh dari radius larangan, dan data jumlah penduduk terdampak.

## Dokumentasi

| Dokumen | Isi |
|---|---|
| [docs/fitur.md](docs/fitur.md) | Uraian lengkap setiap halaman dan fitur |
| [docs/metode.md](docs/metode.md) | Cara menghitung radius, prioritas, saran, dan pola, beserta batasannya |
| [docs/api-magma.md](docs/api-magma.md) | Endpoint MAGMA, kuota, cache, layer WMS, dan feed CAP per wilayah |
| [docs/menjalankan.md](docs/menjalankan.md) | Pengaturan, notifikasi, HTTPS, dan struktur kode |
