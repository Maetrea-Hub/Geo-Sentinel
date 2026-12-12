# GEO-SENTINEL

**Dashboard pemantauan multi-bahaya geologi berbasis lokasi.**
Peta multi-bahaya, analisis kedekatan, fasilitas berpotensi terdampak, riwayat kejadian, dan geofencing dengan peringatan dini.

> Data kebencanaan: **MAGMA Indonesia, PVMBG**. GEO-SENTINEL **bukan kanal peringatan resmi PVMBG**. Status gunung api ditampilkan apa adanya dari sumber resmi dan tidak pernah diubah, ditafsirkan ulang, atau diprakirakan.

Dibuat untuk MAGMA API Hackathon 2026.

---

## Permasalahan

Data MAGMA Indonesia sangat lengkap, tetapi disusun dari sudut pandang **sumber bahaya**: daftar gunung, laporan aktivitas, kejadian gempa. Warga, BPBD, dan relawan harus menerjemahkannya sendiri menjadi pertanyaan yang penting bagi mereka:

- *Apakah rumah, sekolah, atau faskes ini berada di zona bahaya? Seberapa jauh dari radius rekomendasi yang berlaku?*
- *Fasilitas apa saja yang berpotensi terdampak di sekitar gunung yang statusnya naik?*
- *Apakah aktivitas sekarang lebih tinggi atau lebih rendah dari biasanya?*
- *Kalau ada kejadian baru, apakah itu relevan untuk lokasi yang saya pantau?*

## Fitur

| Fitur | Isi |
|---|---|
| **Peta multi-bahaya** | Gunung api (ikon kerucut berwarna sesuai status resmi, berdenyut untuk Level III ke atas), radius rekomendasi, gempa bumi, gempa berpotensi tsunami (ikon gelombang), gerakan tanah (ikon longsor), sebaran riwayat 12 bulan, serta titik pantauan dan geofence. Panel lapisan bisa dilipat, ada legenda di peta. Peta dasar: citra satelit Sentinel-2, gelap, atau standar. **Nama wilayah** (provinsi, kota, kota kecil) tampil sesuai tingkat zoom dan menghindari ikon bahaya. |
| **Analisis kedekatan lokasi** | Ketuk peta atau pakai GPS. Hasilnya profil multi-bahaya titik (KRB gunung api, kerentanan gerakan tanah, KRB gempa, zona tsunami), ditambah jarak dan arah ke gunung terdekat, posisi terhadap radius rekomendasi, serta gempa dan gerakan tanah terbaru di sekitar. Peta memperbesar ke titik dan menggambar **cincin jarak 5/10/25/50 km**. |
| **Fasilitas berpotensi terdampak** | Permukiman, sekolah, faskes, dan tempat ibadah dari OpenStreetMap di sekitar gunung, diklasifikasikan per **zona KRB resmi** dan **di dalam/luar radius rekomendasi** (hingga 1.000 fasilitas terdekat per gunung; yang belum diperiksa ditandai abu-abu, tidak dianggap di luar KRB). Tampil sebagai tabel paparan dan ikon di peta. |
| **Distribusi & frekuensi kejadian historis** | Frekuensi bulanan 12 bulan (kajian gempa, tanggapan gerakan tanah, letusan per gunung), peringkat wilayah, distribusi magnitudo & kedalaman, kartu **"Aktivitas terbaru dibanding riwayat"** (judul → grafik → interpretasi tertulis yang dihitung dari data), **sorotan statistik** berupa kesimpulan utama dan kalimat analisis deskriptif lengkap dengan dasar perhitungannya (bulan teraktif, tren 3 bulan, wilayah tersering, magnitudo, kedalaman, bulan tanpa laporan), dan peta sebaran. **Pilih bulan dari dropdown atau klik batang grafik** untuk menyaring peta dan grafik karakter bencana, atau **putar** sebaran per bulan; peta bisa ditampilkan sebagai titik (ukuran = magnitudo, klik membuka laporan resmi) atau **kepadatan grid**. Nama wilayah di peringkat bisa diklik untuk memperinci. **Filter provinsi → kabupaten/kota → kecamatan** (data Wilayah Administratif MAGMA): gerakan tanah memakai filter wilayah resmi, gempa dicocokkan dari lokasi episentrum (760/761 kajian terpetakan), plus daftar gunung api di wilayah dengan jumlah letusan 30 hari. Pilihan wilayah tersimpan di URL. |
| **Terbaru vs riwayat** | Ubin perbandingan nasional (30 hari vs rata-rata bulanan; laju letusan dan VONA 7 hari vs 90 hari). Per gunung: seri kegempaan harian 30 hari per jenis gempa dari laporan aktivitas resmi, dengan tabel *hari lengkap terakhir vs rata-rata hari sebelumnya*. Semua ditandai sebagai statistik jumlah laporan, bukan penilaian status. |
| **Pola antarbahaya** | Bagian di halaman Analisis (tingkat nasional), semuanya dari laporan MAGMA yang sudah tersimpan di arsip server, tanpa permintaan tambahan: (1) **hubungan antarjenis gempa vulkanik per gunung**, hingga 90 hari, semua pasangan, pada hari yang sama dan selisih 1–3 hari, termasuk gunung yang tidak sedang meletus. Dua menu memilih jenis gempa yang ditampilkan; jenis tektonik atau yang jarang tercatat tetap bisa dilihat grafiknya, dengan alasan mengapa korelasinya tidak dihitung; (2) **ukuran letusan**: durasi atau amplitudo rekaman gempa dibanding tinggi kolom abu, satu titik per letusan; (3) **profil multi-bahaya per provinsi**. Hubungan baru disebut bila lolos dua uji: angka aslinya dan **tanpa tren**; yang hanya lolos uji pertama ditulis “belum pasti”, sisanya “tidak terlihat”. Selalu disertai jumlah data, rentang, dan catatan “beriringan, bukan sebab akibat, bukan prakiraan”. Hasilnya tidak memengaruhi peringatan, saran, atau status apa pun. |
| **Geofencing** | Setiap titik pantauan punya lingkar pantau 1–100 km dan pilihan jenis bahaya. Laporan geofence 30 hari menampilkan gunung di dalam lingkar, jumlah letusan, gempa, potensi tsunami, dan gerakan tanah, beserta posisi titik terhadap zona rekomendasi, peringatan aktif, dan larangan arah tertentu. Gerakan tanah yang koordinatnya tidak dicantumkan sumber dicocokkan lewat kabupaten/kota. |
| **Area peringatan resmi (CAP)** | Feed **Common Alerting Protocol** MAGMA dipakai sebagai sumber peringatan. Poligon area letusan (VEN) dan lingkaran area VONA yang masih berlaku tampil di peta. Titik di dalam area resmi mendapat peringatan walau di luar geofence, lengkap dengan arahan resmi dan masa berlaku. GEO-SENTINEL juga menerbitkan **feed Atom CAP terfilter per wilayah** (`/api/cap/feed.atom?lat=&lng=&radius_km=`) agar sistem lain (mis. BPBD) bisa berlangganan. |
| **VONA (peringatan penerbangan)** | Kode warna resmi ICAO (GREEN/YELLOW/ORANGE/RED) beserta artinya, kode sebelumnya, tinggi kolom abu, arah sebaran, dan riwayat 30 hari di halaman gunung. Peta menggambar area VONA, panah arah, dan sektor searah abu. Dihitung juga fasilitas di dalam area VONA yang searah sebaran abu, berdasarkan arah dalam laporan, bukan prakiraan. Area hanya digambar selama VONA masih berlaku. Chip VONA tampil di kartu gunung Dashboard. |
| **Rekomendasi teknis** | Laporan khusus gunung api, tanggapan gerakan tanah, dan analisis geologi gempa terbaru dari Geohazard Dashboard MAGMA, plus gempa terkini, di tab "Terbaru" Dashboard. |
| **Layer WMS MAGMA** | Tujuh layer peta resmi (workspace `pmbgi`) lewat proxy tile di server: KRB gunung api, **zona rekomendasi gunung api** (poligon sektor resmi), zona kerentanan gerakan tanah, **prakiraan potensi gerakan tanah bulanan** (pemilih bulan; periode tersedia dicek otomatis), KRB gempa bumi, KRB tsunami, dan potensi tsunami hasil pemodelan. Dikelompokkan per jenis bahaya, dengan opasitas, legenda resmi, dan atribut zona saat peta diketuk. Analisis titik memakai layer ini untuk menampilkan zona rekomendasi, prakiraan bulan ini, dan tinggi tsunami pemodelan di titik tersebut; Halaman Gunung menampilkan poligon zona rekomendasi resmi. |
| **Peringatan dini** | Poller server mendeteksi perubahan status, **perubahan radius rekomendasi**, letusan baru (CAP & VEN), **VONA**, gempa, dan gerakan tanah. Kejadian dicocokkan dengan geofence lalu dikirim lewat **Web Push** (notifikasi browser) dan **ntfy** (aplikasi notifikasi open source) dengan pesan berbasis dampak, misalnya: *"Titik 'Rumah Ibu' (geofence 40 km) berjarak 7,2 km dari puncak Semeru, di luar radius rekomendasi 5 km, berada di KRB I."* Setiap peringatan diberi **prioritas** (Kritis, Tinggi, Sedang, Info; sengaja berbeda dari nama status resmi) berdasarkan dampaknya ke titik (di dalam area CAP/radius larangan, KRB, arah abu, potensi tsunami, jarak) beserta **alasannya** ("Mengapa Anda menerima ini"), arti level resmi, butir pertama rekomendasi resmi, dan tautan ringkasan lokasi. **Anti-banjir:** letusan/VONA berulang dari gunung yang sama untuk titik yang sama digabung menjadi ringkasan tiap 3 jam, kecuali ada eskalasi (prioritas naik, kode VONA naik, kolom abu ≥ 2× dan ≥ 1.000 m). Halaman Peringatan menampilkan **status pemantauan** per sumber data (termasuk peringatan bila pemantauan terhenti atau akses API akan berakhir), riwayat dengan filter jenis/titik/prioritas dan status kirim per kanal, serta **skenario demo lengkap** (status naik → letusan di area resmi → VONA searah titik, semuanya berlabel SIMULASI dan tidak mengatasnamakan PVMBG). Dokumen yang gagal diambil dicoba lagi pada putaran berikutnya, pengiriman yang gagal diulang, dan letusan/VONA yang baru terbaca lebih dari 6 jam kemudian hanya masuk riwayat. |
| **Kesimpulan dan saran mitigasi** | Sistem pakar berbasis aturan ([`server/src/advice.js`](server/src/advice.js)): 26 aturan JIKA … MAKA … yang membaca hasil analisis titik dan curah hujan, lalu menyusun kesimpulan 2–3 kalimat dan saran dalam tiga kelompok: **Lakukan sekarang**, **Siapkan**, **Pantau**. Setiap saran punya **“Mengapa muncul?”** berisi data pemicu, aturannya, dan kutipan sumber: rekomendasi resmi PVMBG atau Buku Saku Menghadapi Bencana BNPB 2017 beserta nomor halamannya. Data yang gagal diperiksa menghasilkan saran “cek ulang”, tidak pernah dianggap bersih. **Bukan AI generatif**: tanpa model bahasa dan tanpa layanan luar, jadi hasilnya selalu sama untuk data yang sama dan jalan di hosting mana pun. |
| **Gempa terkini (data pendamping)** | Gempa M ≥ 4,5 dalam 7 hari terakhir dari **USGS** di wilayah Indonesia, karena kajian gempa PVMBG terbit setelah dikaji. Tampil sebagai lencana bundar dengan gelombang menyebar di peta Dashboard (bukan pin, supaya tidak tertukar dengan kajian PVMBG), subjudul sendiri di tab “Terbaru” dan analisis lokasi, dan bisa dimatikan di **Lapisan peta → Data pendamping (USGS, Open-Meteo)**; pilihannya diingat di perangkat. Tidak dijumlahkan dengan angka MAGMA. Gempa baru (< 6 jam) di dalam geofence juga dikirim sebagai peringatan berlabel “USGS, data awal”; revisinya tidak dikirim ulang. Aplikasi tidak menyatakan apa pun soal tsunami dari data ini dan mengarahkan ke BMKG. Server bisa mematikannya dengan `USGS_ENABLED=false`. |
| **Curah hujan (data pendamping)** | Hujan 3 hari terakhir, hari ini, dan 2 hari ke depan dari **Open-Meteo** di analisis titik, halaman gunung (sekitar puncak), dan lembar cetak, dengan tabel perbandingan terhadap rata-rata 3 hari terakhir. **Layer peta** (awalnya mati) menampilkan hujan hari ini, besok, atau lusa di ±350 titik kota; celah yang jauh dari kota diisi kota kecil. Warnanya satu rona biru, bukan skala bahaya, dan titik tanpa data tidak digambar sebagai 0 mm. Diambil tiap 3 jam hanya bila layernya dipakai (±2.800 lokasi per hari dari batas 10.000). Disandingkan dengan zona kerentanan dan prakiraan gerakan tanah PVMBG, dan dengan kutipan rekomendasi resmi yang menyebut lahar. Ditulis sebagai perkiraan model cuaca; aplikasi **tidak** menghitung tingkat risiko longsor sendiri. |
| **Skala bahaya merah → hijau** | Satu skala 4 tingkat dipakai konsisten untuk zona KRB (III, II, I, di luar KRB), kerentanan gerakan tanah, kelas KRB gempa, dan tingkat kedekatan (sangat dekat, dekat, sedang, jauh). Meter kedekatan menempatkan tiap tingkat di seperempat lintasan dengan batas km tertulis; untuk gunung api, batasnya relatif terhadap radius rekomendasi resmi. Kecerahan naik bertahap dari merah ke hijau dan setiap warna selalu berlabel teks, sehingga tetap terbaca oleh penderita buta warna merah-hijau. |
| **Penampil CCTV** | Klik kamera untuk memperbesar. Geser kiri/kanan dengan tombol, keyboard (← →), atau usapan; ada thumbnail, tombol muat ulang, dan tautan gambar asli. Tangkapan lebih dari 6 jam diberi label **Gambar lama** dan diurutkan setelah kamera yang gambarnya terbaru. API menyediakan gambar tangkapan terakhir, bukan siaran video. Gambar diambil lewat server GEO-SENTINEL, bukan langsung oleh browser. |
| **Halaman gunung** | Status resmi, rekomendasi utuh, laporan terakhir, CCTV, helicorder, riwayat letusan, laporan khusus, dan seluruh analisis di atas untuk satu gunung. |
| **Langkah cepat** | Empat aksi sekali tekan di Dashboard: analisis lokasi perangkat, pantau lokasi (geofence 25 km, bisa dibatalkan), periksa semua titik pantauan terhadap radius larangan, zona rekomendasi, dan area peringatan resmi yang aktif, serta bagikan ringkasan kondisi terkini. Sumber yang gagal diperiksa ditulis "belum bisa dipastikan", tidak pernah dianggap bersih. |
| **Bahasa awam** | Istilah teknis di laporan resmi (mis. "Kabut 0-II", "gempa Hembusan", "awan panas guguran", "KRB III", "MMI") diberi penjelasan singkat saat diarahkan/diketuk, tanpa mengubah teks resmi. Penjelasan diparafrase dari Glosarium MAGMA (dan diberi label bila bukan definisi resmi). Kartu **"Apa artinya bagi saya?"** merangkum hasil analisis titik menjadi kalimat sederhana: status resmi + arti levelnya, di dalam/luar radius larangan, zona rekomendasi, area CAP, KRB, kerentanan longsor, dan gempa terdekat. Intensitas guncangan (**MMI**) dari kajian gempa ditampilkan dengan artinya. |
| **Ringkasan siap cetak** | Lembar A4 per lokasi (`#/ringkasan`, 1–2 halaman) untuk kantor desa, sekolah, atau BPBD: arti situasi, kesimpulan dan saran, gunung terdekat, zona resmi, kejadian terdekat, pantauan geofence, rekomendasi resmi, sumber, waktu data, disclaimer, dan nomor darurat 112. Bisa dicetak/disimpan sebagai PDF atau dibagikan sebagai tautan. |
| **Mode luring** | Saat sinyal hilang atau lemah (> 8 detik), data penting terakhir (status gunung, ringkasan, titik pantauan, analisis titik, kejadian terbaru) tetap tampil dari salinan di perangkat dengan banner "Luring" dan waktu simpan. Tile peta dasar tidak disimpan (lintas domain & besar). |

Semua tampilan memuat sumber, waktu terbit/pembaruan, disclaimer, dan label **"Data lama"** bila cache kedaluwarsa (Ketentuan Teknis §8). Bagian yang gagal diambil ditulis "belum bisa dimuat", tidak pernah ditampilkan sebagai 0 atau "tidak ada". Status selalu tampil sebagai ikon + teks resmi, tidak hanya warna.

## Nilai tambah untuk pengguna data MAGMA

GEO-SENTINEL **melengkapi**, bukan menggantikan, situs resmi [magma.esdm.go.id](https://magma.esdm.go.id/). Data resminya sama; yang ditambahkan adalah sudut pandang lokasi pengguna.

| Kebutuhan warga | Yang disediakan GEO-SENTINEL |
|---|---|
| Tahu bahaya di **lokasi saya** | GPS atau ketuk peta; profil multi-bahaya + kartu "Apa artinya bagi saya?" |
| Diberi tahu bila ada kejadian **di dekat saya** | Geofence per titik; peringatan Web Push & ntfy hanya bila relevan (area CAP resmi, radius, arah abu) |
| Paham isi laporan | Istilah teknis dijelaskan langsung di tempatnya, tanpa mengubah teks resmi |
| Melihat kejadian di peta | Peta multi-bahaya, layer WMS resmi, area CAP, sebaran & kepadatan |
| Memantau kamera gunung | Waktu tangkap, label "Gambar lama", penampil geser, otomatis mengikuti gunung Level III ke atas |
| Analisis tren & dampak | Tren bulanan, perbandingan riwayat, sorotan statistik, fasilitas terdampak per zona KRB |
| Informasi saat sinyal buruk | Mode luring dengan label waktu data |
| Bahan untuk desa/BPBD | Ringkasan situasi A4 siap cetak + tautan ke peta KRB resmi |

Status, radius, dan rekomendasi selalu ditampilkan apa adanya dari PVMBG; untuk keputusan resmi rujuk situs MAGMA dan BPBD setempat.

## Cara kerja

```
[PWA React + Leaflet]     [aplikasi ntfy / notifikasi browser]
          |                      ^
   HTTPS   Backend Node.js (Fastify)
           - TokenManager: login ≤1×/jam, token disimpan & dipakai ulang
           - Cache SQLite + penanda kesegaran (fetched_at)
           - Antrean kuota v2 (≤50/menit menunggu slot, ≤4.500/hari; batas resmi 60 & 5.000)
           - Arsip kejadian (gempa, gerakan tanah, letusan) + laporan VAR per gunung
           - Analisis spasial (haversine, radius, KRB per titik, geofence)
           - Sistem pakar berbasis aturan: kesimpulan & saran per titik
           - Analisis pola dari arsip lokal (korelasi peringkat)
           - Poller → matcher geofence → notifier (Web Push, ntfy)
           - Job paparan: Overpass OSM → klasifikasi KRB (≤5 req/detik, cache 30 hari)
                         |
            MAGMA API  https://vsi.esdm.go.id/data   (sumber utama)
            Open-Meteo (hujan), USGS (gempa terkini) (pendamping, berlabel sendiri)
```

- Semua panggilan ke MAGMA dilakukan **dari backend**, termasuk gambar CCTV dan seismogram. Browser tidak pernah menghubungi server PVMBG atau melihat App ID, Secret Key, maupun token.
- **Tahan sumber lambat:** permintaan pengguna menunggu MAGMA paling lama ±3 detik bila ada salinan tersimpan (±20 detik bila belum ada). Setelah itu salinan ditampilkan dengan label "Data lama" dan waktunya, pembaruan berjalan di belakang layar, dan halaman mengambil lagi ±20 detik kemudian. Pemantau peringatan dini tetap menunggu data asli.
- **Hemat kuota:** frekuensi bulanan diambil dari `meta.total` endpoint filter (1 permintaan per bulan). Rentang lama di-cache 30 hari; dua bulan terakhir diperiksa ulang tiap 6 jam karena kajian bisa terbit terlambat. Batas tanggal mengikuti filter MAGMA (UTC). Laporan VAR lama diarsipkan sekali, lalu hanya halaman terbaru yang disegarkan.
- Radius larangan dibaca dari teks rekomendasi resmi hanya jika tertulis eksplisit "radius N km/meter". Arah sektoral dan aliran sungai **tidak** digambar; teks resminya ditampilkan utuh. Titik di luar radius tetapi masih dalam jarak larangan arah tertentu (mis. Merapi: radius 3 km, sektor selatan–barat daya sampai 7 km) ditulis "belum bisa dipastikan" beserta kutipan resminya di aplikasi dan pesan peringatan, karena arahnya tidak ditafsirkan otomatis.
- **Analisis pola:** korelasi peringkat Spearman dengan jumlah data efektif (dikurangi karena aktivitas hari ini mirip kemarin). Uji pertama: |ρ| ≥ 0,3 dan p < 0,05 setelah koreksi Bonferroni untuk semua pasangan dan selisih hari. Uji kedua memakai perubahan dari satu data ke data berikutnya, supaya dua deret yang hanya sama-sama naik di musim yang sama tidak terbaca sebagai hubungan: |ρ| ≥ 0,3, searah, dan p < 0,01. Pada 200 simulasi data tak berhubungan, alarm palsunya ≤ 5%. Hari tanpa laporan harian dilewati, bukan dihitung 0. Hubungan dengan curah hujan sudah diuji dan tidak ditampilkan karena hilang setelah tren dihilangkan.
- **Menghormati penolakan:** endpoint yang menjawab 403 dijeda 1 jam dan tidak diulang; 429 mengikuti `Retry-After`. Selama itu salinan tersimpan ditampilkan dengan label “Data lama”.
- Analisis GEO-SENTINEL hanya menghitung **hubungan spasial dan statistik jumlah laporan**. Aplikasi tidak memprakirakan aktivitas.

## Pemanfaatan API MAGMA

| Kelompok | Endpoint | Dipakai untuk |
|---|---|---|
| Auth | `POST /api/login/stakeholder` | Token bearer (login ≤1×/jam, disimpan) |
| Gunung api | `GET /api/v2/volcano/list`, `/list/status-date` | Koordinat, status 1–4, tanggal status |
| | `GET /api/v2/volcano/var`, `/var/:code` | Laporan & rekomendasi → radius; seri kegempaan harian 30 hari; laporan terbaru bila daftar utama tertinggal |
| | `GET /api/v2/volcano/ven`, `/ven/filter` | Letusan baru, riwayat 90 hari, frekuensi bulanan, 7 vs 83 hari, letusan per wilayah |
| | `GET /api/v2/volcano/vona/filter` | Riwayat VONA 30 hari per gunung |
| | `GET /api/v2/volcano/visual`, `/helicorder`, `/helicorder/:scnl/detail` | CCTV dan seismogram |
| Status & informasi | `GET /api/v2/press-release?volcode=` | Laporan khusus per gunung |
| Geohazard Dashboard | `GET /api/v2/geohazard-dashboard/statistics?period=` | Laju VAR/VEN/VONA 7, 30, 90 hari |
| | `GET /api/v2/geohazard-dashboard/rektek`, `GET /api/v2/home/esdm` | Rekomendasi teknis terbaru & gempa terkini |
| Gempa bumi | `GET /api/v2/earthquake-tsunami`, `/filter` | Peta, arsip, frekuensi bulanan, potensi tsunami, peringatan |
| Gerakan tanah | `GET /api/v2/ground-movement`, `/filter?province_id=&city_id=` | Peta, arsip, frekuensi bulanan nasional & per wilayah, peringatan |
| Wilayah Administratif | `GET /api/v2/area/provinces`, `/provinces/:id/cities`, `/cities/:id/districts` | Filter provinsi → kabupaten/kota → kecamatan |
| Geospatial | `GET /api/public/geohazard/my-location` | KRB gunung api, gerakan tanah, gempa, tsunami per titik dan per fasilitas |
| | `GET /api/public/geohazard/map-layer/wms` (GetMap, GetLegendGraphic, GetFeatureInfo), `/map-layer/layers` | Layer WMS, legenda, atribut zona |
| CAP 1.2 | `GET /api/public/cap/feed` | Sumber peringatan letusan & VONA (Atom) |
| | `GET /api/public/cap/ven/:uuid`, `/cap/vona/:notice`, `/cap/vona/latest/:smithsonianId` | Poligon/lingkaran area resmi, arahan, masa berlaku, kode warna, tinggi & arah abu |

Pemakaian kuota harian bisa dilihat di `GET /api/health`. Endpoint publik (CAP, Geospatial) tidak memakai kuota v2, tetapi tetap di-cache dan dibatasi lajunya. Semua permintaan ke MAGMA dilakukan dari server.

### Menambah layer WMS

Nama layer WMS tidak bisa ditemukan lewat API: `/map-layer/layers` sengaja kosong dan GetCapabilities dimatikan. Nama layer diberikan PVMBG lewat kanal resmi atas permintaan. Layer yang sudah terpasang (workspace `pmbgi`): `KRB_GA_2023_KSP`, `ga_rek`, `zkgt_indonesia`, `krb_gempa_bumi_indonesia`, `krb_tsunami_indonesia`, `peta_potensi_tsunami_indonesia`, dan `prakiraan_{year}_{month}` (bulan tanpa nol di depan).

Untuk menambah layer, tambahkan entri ke `server/assets/wms-layers.json`. Layer bertemplat memakai `"template": true` dan `{year}`/`{month}` di `id`; `fields` memetakan atribut GetFeatureInfo ke label tampilan (`kind`: `level`, `krb`, `status`, `km`, atau teks):

```json
{ "id": "pmbgi:nama_layer", "label": "Label di aplikasi", "group": "Gunung api", "hazard": "volcano|ground|earthquake|tsunami", "opacity": 0.5,
  "fields": [{ "key": "unsur", "label": "Kerentanan", "kind": "level" }, { "key": "keterangan", "label": "Keterangan" }] }
```

Lalu restart server. Hanya layer di daftar ini yang dilayani proxy (`/api/wms/tile/:i/:z/:x/:y.png`).

## Teknologi

- **Frontend:** React 19, Vite, Leaflet (dengan pembungkus React buatan sendiri), lucide-react untuk ikon UI, ikon bahaya SVG buatan sendiri, grafik SVG buatan sendiri (dengan tooltip dan tampilan tabel), PWA (manifest + service worker, Web Push).
- **Backend:** Node.js ≥ 22 (dipakai: 26), Fastify, SQLite bawaan Node (`node:sqlite`), web-push. Kanal ntfy memakai HTTP biasa, tanpa library.
- **Data pendamping:** Open-Meteo (curah hujan; lokasi dibulatkan ±11 km sebelum dikirim), USGS (gempa terkini; tidak ada lokasi pengguna yang dikirim), OpenStreetMap (peta dasar, fasilitas via Overpass, dan nama wilayah dalam berkas statis `server/assets/places-id.json`), Sentinel-2 cloudless 2016 (citra satelit).
- **Rujukan saran mitigasi:** rekomendasi resmi PVMBG dari MAGMA, dan kutipan pendek [Buku Saku Tanggap Tangkas Tangguh Menghadapi Bencana, BNPB 2017](https://luk.tsipil.ugm.ac.id/artikel/2017BNPB-BukuSakuTanggapTangkasTangguhBencana.pdf) beserta nomor halamannya.

## Instalasi & menjalankan

Prasyarat: Node.js ≥ 22.

```bash
# 1. Backend
cd server
npm install
cp .env.example .env      # isi MAGMA_APP_ID dan MAGMA_SECRET_KEY
npm start                 # http://localhost:8787

# 2. Frontend (mode pengembangan, proxy /api ke backend)
cd ../web
npm install
npm run dev               # http://localhost:5173

# atau build produksi: backend langsung menyajikan web/dist
npm run build             # lalu buka http://localhost:8787
```

Saat pertama kali berjalan, backend mengisi arsip kejadian secara bertahap (1 permintaan / 4 detik, ±70 permintaan). Arsip laporan harian gunung terisi saat halaman gunung dibuka.

Pengujian otomatis (tanpa jaringan, tanpa kredensial, memakai database sementara): `npm test` di folder `server`. Isinya pembaca radius dan larangan arah, CAP, zona WMS, aturan saran, statistik, hujan, USGS, batas login, pengiriman ulang, peringatan terlambat, dan anti-banjir.

Nama wilayah untuk label peta sudah disertakan di `server/assets/places-id.json` (2.217 tempat). Untuk memperbaruinya: `npm run build:places` di folder `server`.

Kanal peringatan:
- **ntfy:** langsung berjalan dengan server publik `https://ntfy.sh` (batas gratisnya dihitung per server pengirim). Untuk pemakaian instansi, jalankan server ntfy sendiri lalu isi `NTFY_BASE_URL` (dan `NTFY_TOKEN` bila memakai kontrol akses).
- **Notifikasi browser (Web Push):** `npx web-push generate-vapid-keys`, isi `VAPID_PUBLIC_KEY` dan `VAPID_PRIVATE_KEY`. Kunci privat hanya disimpan di server.
- **Produksi:** jalankan di belakang reverse proxy HTTPS (mis. Caddy/Nginx). HTTPS wajib untuk demo daring dan Web Push. Di `server/.env`: isi `PUBLIC_URL` dengan alamat HTTPS, `HOST=127.0.0.1` agar port server tidak terbuka langsung, dan `TRUST_PROXY` bila proxy berada di mesin lain.

### Kanal ntfy

[ntfy](https://ntfy.sh) adalah layanan notifikasi open source (Apache-2.0/GPL-2.0) tanpa akun. Aktifkan di **Peringatan → ntfy**: server membuat alamat ("topik") acak untuk pengguna itu, yang lalu dibuka di aplikasi ntfy (Android, iPhone) atau browser.

- Setiap pesan memuat prioritas, alasan, sumber, disclaimer, serta tombol ke laporan resmi dan ringkasan lokasi.
- Alamat topik bersifat rahasia seperti kata sandi. Nonaktifkan lalu aktifkan lagi untuk mendapat alamat baru.
- Pesan simulasi dan uji berlabel jelas dan tidak mengatasnamakan PVMBG. Pengiriman yang gagal diulang otomatis.

### Notifikasi browser

Aktifkan di **Peringatan → Notifikasi browser**. Notifikasi muncul walau tab ditutup, dan mengekliknya membuka halaman gunung terkait atau riwayat peringatan. Tombol **Kirim notifikasi uji** menguji semua kanal aktif. Di iPhone/iPad (iOS 16.4+), tambahkan aplikasi ke Layar Utama dulu.

**Brave:** layanan push dimatikan secara bawaan, sehingga pendaftaran gagal dengan pesan "Registration failed - push service error". Buka `brave://settings/privacy`, aktifkan **Use Google services for push messaging**, lalu mulai ulang Brave. Aplikasi mendeteksi Brave dan menampilkan langkah ini. Notifikasi juga tidak tersedia di mode Incognito/Private; gunakan kanal ntfy sebagai alternatif.

### Cara pakai

1. **Dashboard:** ketuk peta atau tekan tombol lokasi untuk analisis kedekatan. Simpan titik beserta radius geofence. Panel kanan menampilkan CCTV gunung Level III ke atas; panel bawah menampilkan gunung berstatus di atas normal dan grafik kegempaan.
2. **Analisis:** frekuensi, distribusi, dan perbandingan terbaru vs riwayat secara nasional.
3. **Geofence:** atur radius dan jenis bahaya tiap titik, lalu lihat kejadian di dalam lingkar.
4. **Peringatan:** aktifkan notifikasi browser atau ntfy. Tombol *Simulasi* mengirim peringatan berlabel **SIMULASI** ke titik Anda sendiri untuk demo.
5. Klik ikon gunung di peta untuk **Halaman Gunung**.

## Keamanan

- Secret Key dan token hanya di server (`server/.env`, `server/data/`), dan keduanya ada di `.gitignore`. Tersedia `server/.env.example`.
- Login dibatasi 1×/jam di kode, dan permintaan bersamaan berbagi satu login. Token dipakai ulang. Respons 429 dihormati (`Retry-After`).
- Header keamanan: Content-Security-Policy, `nosniff`, larangan bingkai, Referrer-Policy, Permissions-Policy, dan HSTS saat HTTPS.
- Server hanya mengirim Web Push ke layanan push resmi browser, dan proxy gambar/WMS hanya melayani alamat yang diizinkan (bukan proxy terbuka).
- Validasi input dengan JSON Schema (koordinat dibatasi wilayah Indonesia, label 1–40 karakter, radius 1–100 km, jenis bahaya dari daftar tetap, maksimal 10 titik), batas body 16 KB, rate limit per IP 240/menit (gambar 900/menit), dan maksimal 30 pengguna baru per IP per jam. `X-Forwarded-For` hanya dipercaya dari proxy yang ditentukan.
- Tidak ada fungsi unggah berkas maupun fungsi admin. Pengguna diidentifikasi dengan UUID acak, dan titik hanya bisa dibaca atau diubah pemiliknya.
- Tidak ada `dangerouslySetInnerHTML`. Teks dari sumber ditampilkan sebagai teks biasa, dan tooltip peta di-escape.

### Hasil pemindaian dependensi (12 Des 2026)

```
server$ npm audit  →  found 0 vulnerabilities
web$    npm audit  →  found 0 vulnerabilities
```

## Daftar komponen perangkat lunak

| Komponen | Versi | Sumber | Lisensi |
|---|---|---|---|
| Node.js (runtime, termasuk `node:sqlite`) | 26.x | nodejs.org | MIT |
| fastify | 5.12.8 | npm | MIT |
| @fastify/cors | 11.4.3 | npm | MIT |
| @fastify/static | 11.0.0 | npm | MIT |
| web-push | 4.0.0 | npm | MPL-2.0 |
| react / react-dom | 19.3.1 | npm | MIT |
| leaflet | 1.9.4 | npm | BSD-2-Clause |
| lucide-react | 1.89.0 | npm | ISC |
| vite (dev/build) | 8.4.2 | npm | MIT |
| @types/react, @types/react-dom (dev) | 19.3.3, 19.3.0 | npm | MIT |
| @vitejs/plugin-react (dev) | 6.3.1 | npm | MIT |
| oxlint (dev) | 1.97.0 | npm | MIT |
| SQLite (via Node) | 3.53 | sqlite.org | Public Domain |
| **API eksternal & data** | | | |
| MAGMA Indonesia API | v2 | vsi.esdm.go.id | Akses hackathon PVMBG |
| OpenStreetMap: tile & data | — | openstreetmap.org | ODbL 1.0 (data), CC BY-SA (tile) |
| Overpass API (instance publik) | — | overpass-api.de | Perangkat lunak AGPL-3.0, data ODbL |
| Open-Meteo (curah hujan; bisa di-host sendiri) | v1 | open-meteo.com | Data CC BY 4.0, perangkat lunak AGPL-3.0 |
| USGS Earthquake Feed (gempa terkini) | v1.0 | earthquake.usgs.gov | Domain publik; kredit: U.S. Geological Survey |
| Sentinel-2 cloudless 2016 (tile citra) | — | s2maps.eu (EOX IT Services) | CC BY 4.0 (mengandung data Copernicus Sentinel termodifikasi) |
| Nama wilayah Indonesia (`server/assets/places-id.json`) | 11 Des 2026 | OpenStreetMap via Overpass | ODbL 1.0 |
| ntfy (server notifikasi, bisa di-host sendiri) | — | ntfy.sh, github.com/binwiederhier/ntfy | Apache-2.0 / GPL-2.0 |

Daftar seluruh paket runtime (termasuk dependensi turunan) beserta hak cipta dan teks lisensinya ada di [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

`react-leaflet` sengaja **tidak** dipakai karena lisensinya (Hippocratic-2.1) bukan lisensi open source OSI. Sebagai gantinya dipakai pembungkus kecil di `web/src/leaflet.jsx`.

**Komponen proprietary (Ketentuan Teknis §10.5): tidak ada yang dipilih oleh aplikasi ini.** Token, cache, dan data tersimpan di SQLite (domain publik) di server sendiri.

- *Notifikasi browser (Web Push)* memakai standar terbuka (Push API, VAPID) dan pustaka `web-push` (MPL-2.0), tanpa akun, kunci, atau SDK vendor. Pesannya diantar layanan push bawaan browser pengguna: Mozilla Autopush (open source) di Firefox, atau layanan milik Google, Microsoft, dan Apple di browser masing-masing. Ini komponen bawaan platform (§10.4), dan Firebase Cloud Messaging sudah diperbolehkan panitia (QnA no. 2). **Alternatif open source yang sudah terpasang: ntfy.**
- *ntfy*: aplikasi Android dari F-Droid tidak memakai layanan Google sama sekali. Versi Google Play memakai Firebase hanya untuk server `ntfy.sh`, tidak untuk server sendiri.
- *Server tile* (OSM, EOX) bisa diganti server tile sendiri (OpenMapTiles/TileServer GL, BSD/MIT) tanpa mengubah kode selain URL.

## Penggunaan asisten AI

| Asisten | Kegunaan |
|---|---|
| Claude (Anthropic), lewat Claude Code | Analisis peraturan & dokumentasi API, perencanaan arsitektur, pembuatan kode backend/frontend, desain UI, penulisan dokumentasi. Seluruh kode ditinjau dan diuji oleh tim. |

## Keberlanjutan

- Seluruh komponen runtime open source dan berbasis standar terbuka (Web Push, OSM), sehingga mudah dipelihara PVMBG.
- PWA bisa dibungkus menjadi APK (Capacitor, MIT) tanpa menulis ulang.
- Pengembangan lanjut: rute menjauh dari radius (OSRM), mode BPBD (ekspor laporan paparan per kabupaten), kanal Matrix, data penduduk (WorldPop, CC BY 4.0), dan poligon larangan sektoral bila tersedia untuk semua gunung.

## Struktur

```
server/src/   config, db, magma (klien API), services, geo, history (arsip, frekuensi, wilayah),
              regions (pencocokan provinsi), cap (CAP 1.2), wms (proxy layer), exposure,
              alerts (geofence & notifikasi), ntfy (kanal notifikasi), external, rain & usgs (data pendamping),
              advice (sistem pakar: kesimpulan & saran), patterns & stats (pola antarbahaya, dua uji), media (gambar CCTV & seismogram), places (nama wilayah),
              limit (pembatas paralel), routes-analysis, index
web/src/      App, Dashboard, AnalysisPage, GeofencePage, VolcanoPage, AlertsPage, AboutPage,
              MapView (peta multi-bahaya), PointAnalysis, AdviceCard, RainPanel, RainMap, Usgs,
              companion (sakelar data pendamping), Patterns, palette (warna halaman Analisis), Lightbox (penampil CCTV), charts,
              icons (ikon & skala bahaya), leaflet (termasuk label wilayah), official (posisi titik
              terhadap larangan resmi), api
server/test/  pengujian otomatis (node:test)
server/assets/ places-id.json (nama wilayah OSM), wms-layers.json (allowlist layer WMS)
web/public/   logo-geosentinel.png & logo-mark-*.png (logo tim), diamond-fade.svg (gradasi kartu Dashboard, web/scripts/generate-diamond-pattern.mjs),
              wave.svg (pola top bar,
              dibuat oleh web/scripts/generate-wave-pattern.mjs)
```
