# Metode dan batasan

[← README](../README.md)

Dokumen ini menjelaskan cara GEO-SENTINEL menghitung sesuatu dari data resmi, dan apa yang sengaja tidak dilakukannya.

## Yang tidak dilakukan

- Tidak mengubah, menafsirkan ulang, atau memprakirakan status gunung api.
- Tidak menghitung tingkat risiko longsor sendiri dari curah hujan.
- Tidak menyatakan ada atau tidaknya potensi tsunami dari data USGS. Untuk itu pengguna diarahkan ke BMKG.
- Tidak memakai kata "aman" untuk titik yang datanya gagal diperiksa.

## Radius rekomendasi

Radius dibaca dari teks rekomendasi resmi, hanya bila tertulis jelas sebagai "radius N km" atau "radius N meter". Hanya angka ini yang digambar sebagai lingkaran.

Larangan ke arah, sektor, atau aliran sungai tertentu **tidak digambar**. Titik yang berada di luar radius tetapi masih dalam jarak larangan seperti itu ditulis "belum bisa dipastikan", bersama kutipan resminya. Contohnya rekomendasi dengan radius umum 3 km yang juga melarang satu sektor sampai 7 km: titik berjarak 5 km belum bisa dipastikan, dan arahnya perlu dicocokkan sendiri.

Jarak dihitung dengan rumus haversine dari koordinat puncak pada data MAGMA.

## Prioritas peringatan

Prioritas menunjukkan dampak kejadian terhadap satu titik pantauan. Namanya sengaja dibedakan dari nama status resmi. Setiap alasan yang berlaku ikut ditulis di pesan.

| Prioritas | Penyebab |
|---|---|
| **Kritis** | Titik di dalam radius larangan resmi atau area CAP letusan; gempa berpotensi tsunami di dalam geofence |
| **Tinggi** | Status naik ke Level III atau IV; titik di KRB II atau III gunung yang meletus; titik di dalam area VONA atau searah sebaran abu; gempa berpotensi tsunami dalam 300 km; gempa M ≥ 6 dalam 100 km; gerakan tanah dalam 5 km |
| **Sedang** | Status naik ke Level II; radius rekomendasi berubah; kejadian lain di dalam geofence |
| **Info** | Status turun |

Aturan pengirimannya:

- Letusan dan VONA berulang dari gunung yang sama untuk titik yang sama digabung menjadi ringkasan tiap 3 jam. Pesan langsung tetap dikirim bila prioritas naik, kode warna VONA naik, atau kolom abu mencapai sekurangnya 1.000 m dan dua kali lipat dari yang tertinggi sebelumnya.
- Kejadian yang baru terbaca lebih dari 6 jam kemudian hanya masuk riwayat.
- Pengiriman yang gagal sementara diulang. Saat server pertama kali berjalan, kejadian lama tidak dikirim sebagai peringatan.

## Kesimpulan dan saran mitigasi

Saran disusun oleh sistem pakar berbasis aturan di [server/src/advice.js](../server/src/advice.js): 26 aturan berbentuk JIKA … MAKA … yang membaca hasil analisis titik dan curah hujan.

- Setiap saran menyimpan data pemicu, aturannya, dan sumbernya. Sumbernya rekomendasi resmi PVMBG atau [Buku Saku Tanggap Tangkas Tangguh Menghadapi Bencana, BNPB 2017](https://luk.tsipil.ugm.ac.id/artikel/2017BNPB-BukuSakuTanggapTangkasTangguhBencana.pdf) beserta nomor halamannya.
- Data yang gagal diperiksa menghasilkan saran "cek ulang".
- Tidak ada model bahasa dan tidak ada layanan luar. Data yang sama selalu menghasilkan saran yang sama.

Saran ini selalu diberi label "bukan rekomendasi resmi PVMBG".

## Pola antarbahaya

Bagian ini mencari jenis gempa vulkanik yang jumlah hariannya naik dan turun bersama di satu gunung, dari laporan harian yang sudah tersimpan di arsip server. Analisisnya tidak menambah permintaan ke MAGMA.

Sebuah pasangan baru disebut **beriringan** bila lolos dua uji:

1. **Data asli.** Korelasi peringkat Spearman dengan |ρ| ≥ 0,3 dan p < 0,05 setelah koreksi Bonferroni untuk semua pasangan dan selisih hari. Jumlah data dikurangi lebih dulu karena aktivitas hari ini biasanya mirip kemarin.
2. **Tanpa tren.** Uji yang sama pada perubahan dari satu hari ke hari berikutnya, dengan |ρ| ≥ 0,3, searah, dan p < 0,01. Uji ini menyingkirkan dua deret yang hanya kebetulan naik pada masa yang sama.

Pasangan yang hanya lolos uji pertama ditulis "belum pasti"; sisanya "tidak terlihat". Pada 200 simulasi data yang tidak berhubungan, alarm palsunya tidak lebih dari 5%.

| Batasan | Nilai |
|---|---|
| Rentang | Paling banyak 90 hari, selisih 0–3 hari |
| Laporan harian per gunung | Minimal 30 hari |
| Jenis gempa yang dibandingkan | Minimal 30 kejadian pada 10 hari berbeda; gempa tektonik tidak dibandingkan |
| Ukuran letusan | Minimal 30 letusan dengan rekaman gempa dan tinggi kolom abu |

Hari tanpa laporan dilewati, bukan dihitung 0. Hubungan dengan curah hujan juga sudah diuji, tetapi tidak ditampilkan karena hilang setelah trennya dihapus.

Hasilnya berarti *beriringan*, bukan sebab akibat dan bukan prakiraan. Hasil ini tidak memengaruhi peringatan, saran, atau status apa pun.

## Data pendamping

| Data | Cara dipakai | Batasan |
|---|---|---|
| **Open-Meteo** (curah hujan) | Lokasi dibulatkan ke 0,1° (±11 km) sebelum dikirim, jadi lokasi persis pengguna tidak keluar dari server. Layer peta memuat ±350 titik kota dan hanya diambil bila dipakai. | Perkiraan model cuaca, bukan alat ukur. Kategori hanya ditulis untuk hujan lebat (50–100 mm/hari) dan sangat lebat (di atas 100 mm/hari). |
| **USGS** (gempa terkini) | M ≥ 4,5 dalam 7 hari di Indonesia dan sekitarnya. Melengkapi kajian PVMBG yang terbit setelah dikaji. Tidak ada lokasi pengguna yang dikirim. | Data awal; angkanya bisa berbeda dari BMKG dan PVMBG. Tidak dijumlahkan dengan data MAGMA. |
| **OpenStreetMap** (fasilitas) | Fasilitas di sekitar gunung diambil lewat Overpass, lalu zona KRB-nya diperiksa satu per satu ke MAGMA. | Kelengkapannya bergantung pada pemetaan warga. Tanggal datanya tampil di halaman gunung. |

## Keterbatasan data sumber

- Arsip kajian gempa di MAGMA punya masa tanpa data. Bulan seperti itu ditulis "tidak ada data", bukan 0, dan tidak ikut dirata-rata.
- Tanggal pada laporan gerakan tanah adalah tanggal laporan, bukan selalu tanggal kejadian.
- Tiap pos pengamatan bisa memakai alat dan cara hitung yang berbeda, jadi jumlah gempa antargunung tidak untuk dibandingkan.
