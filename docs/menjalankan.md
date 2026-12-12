# Menjalankan dan memasang GEO-SENTINEL

[← README](../README.md)

Langkah instalasi dasar ada di [README](../README.md#instalasi). Halaman ini memuat pengaturan selanjutnya.

## Variabel lingkungan

Semua pengaturan ada di `server/.env`, disalin dari [server/.env.example](../server/.env.example). Berkas `.env` tidak boleh masuk repositori. Di layanan hosting, isi variabelnya lewat panel pengaturan; berkas `.env` tidak diperlukan.

| Variabel | Wajib | Isi |
|---|---|---|
| `MAGMA_APP_ID`, `MAGMA_SECRET_KEY` | Ya | Kredensial API dari PVMBG |
| `MAGMA_BASE_URL` | | Alamat API MAGMA |
| `MAGMA_ACCESS_UNTIL` | | Batas akses kredensial, ditampilkan di status pemantauan |
| `PUBLIC_URL` | Saat daring | Alamat HTTPS aplikasi, dipakai untuk tautan di pesan peringatan |
| `PORT`, `HOST` | | Awalnya `8787` dan `0.0.0.0`. Isi `HOST=127.0.0.1` di belakang proksi pada mesin yang sama |
| `TRUST_PROXY` | Bila proksi di mesin lain | Proksi yang dipercaya untuk alamat IP pengunjung: `loopback` (awalnya), `uniquelocal` untuk jaringan privat, atau IP/subnet, dipisah koma |
| `DATA_DIR` | | Folder basis data SQLite |
| `CORS_ORIGIN` | | Alamat tampilan saat pengembangan |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Untuk notifikasi browser | Kunci Web Push |
| `NTFY_BASE_URL`, `NTFY_TOKEN` | | Server ntfy. Kosongkan alamatnya untuk mematikan kanal ini |
| `OPEN_METEO_URL` | | Server Open-Meteo. Kosongkan untuk mematikan curah hujan |
| `USGS_ENABLED` | | `false` untuk mematikan gempa terkini USGS |

## Notifikasi browser

Buat sepasang kunci, lalu isi `VAPID_PUBLIC_KEY` dan `VAPID_PRIVATE_KEY`. Tanpa kunci ini, kanal notifikasi browser tidak aktif.

```bash
cd server
npx web-push generate-vapid-keys
```

Ganti juga `VAPID_SUBJECT` dengan alamat email pengelola (`mailto:…`). Kunci privat hanya disimpan di server.

Pengguna mengaktifkannya di **Peringatan → Notifikasi browser**. Notifikasi tetap muncul walau tab ditutup.

- **iPhone dan iPad** (iOS 16.4 ke atas): tambahkan aplikasi ke Layar Utama lebih dulu.
- **Brave:** layanan push dimatikan secara bawaan. Buka `brave://settings/privacy`, aktifkan **Use Google services for push messaging**, lalu mulai ulang Brave.
- **Mode Incognito/Private** tidak mendukung notifikasi. Pakai ntfy sebagai gantinya.

## Kanal ntfy

[ntfy](https://ntfy.sh) adalah layanan notifikasi open source tanpa akun. Aktifkan di **Peringatan → ntfy**. Server membuat alamat ("topik") acak untuk pengguna itu, lalu alamatnya dibuka di aplikasi ntfy (Android dan iPhone) atau browser.

- Alamat topik bersifat rahasia seperti kata sandi. Nonaktifkan lalu aktifkan lagi untuk mendapat alamat baru.
- Server publik `https://ntfy.sh` punya batas harian per pengirim. Untuk instansi, jalankan server ntfy sendiri dan isi `NTFY_BASE_URL`, serta `NTFY_TOKEN` bila memakai kontrol akses.
- Aplikasi Android dari F-Droid tidak memakai layanan Google. Versi Google Play memakai Firebase hanya untuk server `ntfy.sh`.

## Memasang secara daring

HTTPS wajib untuk demo daring dan untuk notifikasi browser.

### Di server sendiri (VPS)

1. Bangun tampilan dengan `npm run build` di folder `web`. Server langsung menyajikan hasilnya dari `web/dist`.
2. Di `server/.env`, isi `PUBLIC_URL` dengan alamat HTTPS dan `HOST=127.0.0.1`.
3. Jalankan server dengan `npm start`, lalu pasang proksi HTTPS di depannya. Contoh `Caddyfile`:

   ```
   geosentinel.example.id {
     encode zstd gzip
     reverse_proxy 127.0.0.1:8787
   }
   ```

   `encode` memperkecil unduhan pertama dari ±750 KB menjadi ±225 KB.
4. Bila proksi berada di mesin lain, isi `TRUST_PROXY` dengan alamat IP-nya, dan buka `HOST` hanya untuk jaringan itu.

### Di layanan hosting aplikasi

| Pengaturan | Isi |
|---|---|
| Perintah build | `npm ci --prefix web && npm run build --prefix web && npm ci --omit=dev --prefix server` |
| Perintah jalan | `npm start --prefix server` |
| Versi Node.js | 26 |
| Variabel | `MAGMA_APP_ID`, `MAGMA_SECRET_KEY`, `PUBLIC_URL`, `DATA_DIR`, `TRUST_PROXY=loopback,uniquelocal`. `PORT` biasanya diisi oleh layanannya |
| Penyimpanan | **Disk tetap** untuk `DATA_DIR` |
| Jumlah server | **Tepat satu**, selalu menyala |

Layanan tanpa disk tetap atau yang tidur saat sepi tidak cocok: pemantau peringatan harus berjalan terus, dan tanpa disk tetap token hilang setiap pemasangan ulang.

### Yang perlu diketahui sebelum memasang

- **Satu kredensial untuk satu server.** Login MAGMA dibatasi sekali per jam. Bila gagal karena kredensial salah, percobaan berikutnya baru dikirim satu jam kemudian.
- **Bawa arsipnya.** Server baru mulai dengan arsip kosong, dan setelah akses API berakhir arsip itu tidak bisa diisi lagi. Hentikan server lama, lalu salin isi `server/data` ke `DATA_DIR` yang baru. Dengan arsip ini semua halaman tetap terbuka walau MAGMA tidak bisa dihubungi, berlabel "Data lama".
- **Jangan mengganti kunci VAPID** setelah ada pelanggan notifikasi browser. Bila diganti, setiap pengguna harus mengaktifkan notifikasinya lagi.
- **Cadangkan `DATA_DIR`.** Isinya arsip laporan, titik pantauan, langganan notifikasi, dan token MAGMA, jadi perlakukan sebagai data rahasia.

## Saat pertama kali berjalan

Arsip kejadian diisi satu permintaan tiap 4 detik, sekitar 70 permintaan. Arsip laporan harian sebuah gunung terisi saat halaman gunungnya dibuka. Kejadian lama tidak dikirim sebagai peringatan.

## Perintah pemeliharaan

Jalankan di folder `server`:

| Perintah | Kegunaan |
|---|---|
| `npm test` | Menjalankan semua pengujian dengan basis data sementara |
| `npm run build:places` | Memperbarui nama wilayah dari OpenStreetMap (`server/assets/places-id.json`) |
| `npm run build:facilities` | Mengambil fasilitas di sekitar gunung Level II ke atas yang belum ada di `server/assets/facilities-id.json` atau lebih tua dari 30 hari. Tambahkan kode gunung untuk mengambil gunung tertentu, misalnya `npm run build:facilities -- SMR MER` |
| `npm run licenses` | Menyusun ulang `THIRD_PARTY_LICENSES.md` dari paket yang terpasang |
| `npm audit` | Memeriksa kerentanan dependensi |

## Struktur kode

```
server/
  src/
    index.js, routes-analysis.js    rute HTTP, validasi, dan batas laju
    config.js, db.js, limit.js      pengaturan, skema SQLite, dan pembatas paralel
    magma.js                        klien API MAGMA: token, kuota, dan cache
    services.js                     gunung api, letusan, gempa, gerakan tanah, analisis titik
    cap.js, wms.js, media.js        peringatan resmi, layer peta, gambar CCTV dan seismogram
    history.js, regions.js          arsip, frekuensi, dan pencocokan wilayah
    exposure.js, geo.js             fasilitas terdampak dan perhitungan jarak
    advice.js                       sistem pakar: kesimpulan dan saran
    patterns.js, stats.js           pola antarbahaya dan uji statistik
    alerts.js, ntfy.js              pemantau, geofence, prioritas, dan pengiriman
    external.js, rain.js, usgs.js   data pendamping
    places.js                       nama wilayah untuk label peta
  assets/                           daftar layer WMS, nama wilayah, dan fasilitas
  test/                             pengujian otomatis (node:test)
web/
  src/
    App.jsx, api.js, storage.js     kerangka halaman, pengambilan data, dan penyimpanan di perangkat
    Dashboard, AnalysisPage, GeofencePage, AlertsPage,
    VolcanoPage, SummaryPage, AboutPage    halaman
    MapView.jsx, leaflet.jsx        peta multi-bahaya dan pembungkus Leaflet
    PointAnalysis, AdviceCard, RainPanel   hasil analisis lokasi
    Patterns.jsx, charts.jsx        pola antarbahaya dan grafik
    icons.jsx, palette.js           ikon bahaya, skala bahaya, dan warna
  public/                           logo, manifest, service worker, dan pola latar
  scripts/                          pembuat pola latar
```

`react-leaflet` sengaja tidak dipakai karena lisensinya (Hippocratic-2.1) bukan lisensi open source yang diakui OSI. Penggantinya pembungkus kecil di [web/src/leaflet.jsx](../web/src/leaflet.jsx).

Gambar peta dasar diambil browser langsung dari OpenStreetMap atau EOX. Alamatnya bisa diganti dengan server peta sendiri, misalnya TileServer GL.
