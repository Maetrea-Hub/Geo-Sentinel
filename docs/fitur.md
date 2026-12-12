# Fitur GEO-SENTINEL

[← README](../README.md)

Semua tampilan memuat sumber, waktu pembaruan, dan keterangan bahwa aplikasi ini bukan kanal peringatan resmi PVMBG. Data yang sudah lewat masa segarnya diberi label **Data lama**. Bagian yang gagal diambil ditulis "belum bisa dimuat", tidak pernah ditampilkan sebagai 0 atau "tidak ada".

## Dashboard

**Peta multi-bahaya.** Gunung api diwarnai menurut status resminya. Radius rekomendasi, gempa bumi, gempa berpotensi tsunami, gerakan tanah, titik pantauan, dan geofence punya penanda masing-masing, dengan legenda yang bisa dilipat. Peta dasarnya citra satelit, gelap, atau standar. Nama wilayah muncul sesuai tingkat perbesaran.

**Lapisan peta.** Panel di kiri atas peta berisi tiga kelompok:

- **Peta bahaya:** gunung api, radius rekomendasi, gempa bumi, gerakan tanah, sebaran 12 bulan, geofence, serta area peringatan resmi dari feed CAP yang masih berlaku (poligon letusan dan lingkaran VONA).
- **Peta resmi PVMBG:** tujuh layer, yaitu KRB gunung api, zona rekomendasi gunung api, kerentanan gerakan tanah, prakiraan gerakan tanah bulanan, KRB gempa bumi, KRB tsunami, dan potensi tsunami hasil pemodelan. Ketuk peta untuk membaca atribut zonanya.
- **Data pendamping:** gempa terkini USGS dan curah hujan Open-Meteo. Pilihannya diingat di perangkat.

**Langkah cepat.** Empat aksi sekali tekan:

| Aksi | Hasil |
|---|---|
| Analisis lokasi saya | Mengambil lokasi perangkat, lalu memeriksa zona bahaya dan gunung terdekat |
| Pantau lokasi saya | Menyimpan lokasi sebagai titik pantauan dengan geofence 25 km; bisa dibatalkan |
| Periksa semua titik saya | Mencocokkan semua titik dengan larangan dan peringatan resmi yang berlaku |
| Bagikan kondisi terkini | Menyusun ringkasan status gunung api dan letusan untuk grup warga |

**Panel kanan** berisi CCTV gunung Level III ke atas, hasil analisis lokasi, serta rekomendasi teknis dan kejadian terbaru. CCTV adalah gambar tangkapan terakhir, bukan siaran video; tangkapan yang lebih tua dari 6 jam diberi label **Gambar lama**.

## Analisis lokasi

Ketuk peta atau pakai GPS. Hasilnya:

- **Zona resmi di titik itu:** KRB gunung api, kerentanan gerakan tanah, KRB gempa bumi, dan tsunami.
- **Jarak dan arah** ke gunung terdekat, posisi terhadap radius rekomendasi, serta cincin jarak 5, 10, 25, dan 50 km di peta.
- **Peringatan menonjol** bila titik berada di dalam radius rekomendasi, zona rekomendasi, atau area CAP.
- **"Apa artinya bagi saya?"**, rangkuman dalam kalimat sederhana.
- **Kesimpulan dan saran mitigasi** dalam tiga kelompok: *Lakukan sekarang*, *Siapkan*, dan *Pantau*. Setiap saran punya **Mengapa muncul?** yang memuat data pemicu, aturan, dan sumbernya.
- **Curah hujan** 3 hari terakhir, hari ini, dan 2 hari ke depan, dibandingkan dengan rata-rata 3 hari terakhir.
- **Kajian gempa, gempa terkini, dan laporan gerakan tanah** di sekitar titik.

Hasilnya bisa dibuka sebagai **lembar ringkasan A4** untuk kantor desa, sekolah, atau BPBD, lalu dicetak, disimpan sebagai PDF, atau dibagikan sebagai tautan.

## Halaman gunung api

- Status resmi, rekomendasi utuh, laporan aktivitas terakhir, dan laporan khusus.
- Peta jangkauan: radius tertulis, poligon zona rekomendasi resmi, peta KRB, area VONA, dan arah sebaran abu.
- **Fasilitas berpotensi terdampak:** sampai 1.000 permukiman, sekolah, faskes, dan tempat ibadah terdekat dari OpenStreetMap, dikelompokkan per zona KRB resmi serta di dalam atau di luar radius rekomendasi. Fasilitas yang belum selesai diperiksa ditandai abu-abu, tidak dianggap di luar KRB.
- **VONA:** kode warna penerbangan beserta artinya, tinggi kolom abu, arah sebaran, dan riwayat 30 hari.
- Kegempaan harian 30 hari per jenis gempa, dibandingkan dengan rata-rata hari sebelumnya.
- CCTV, seismogram, riwayat letusan, dan curah hujan di sekitar puncak. Kutipan rekomendasi resmi ikut tampil bila menyebut lahar.

## Analisis

- **Frekuensi bulanan 12 bulan** untuk kajian gempa, tanggapan gerakan tanah, dan letusan per gunung. Pilih bulan dari menu atau klik batang grafik untuk menyaring peta dan grafik lain.
- **Penyaring wilayah** provinsi, kabupaten/kota, dan kecamatan. Pilihannya tersimpan di alamat halaman sehingga bisa dibagikan.
- **Sorotan statistik:** bulan teraktif, tren 3 bulan, wilayah tersering, magnitudo, dan kedalaman, beserta dasar perhitungannya.
- **Peta sebaran** sebagai titik atau kepadatan, yang bisa diputar per bulan.
- **Pola antarbahaya:** hubungan antarjenis gempa vulkanik per gunung, ukuran letusan (rekaman gempa dan tinggi kolom abu), serta profil multi-bahaya per provinsi.

Semua angka di halaman ini menghitung jumlah laporan. Aplikasi tidak menilai status dan tidak membuat prakiraan.

## Geofence

Setiap titik pantauan punya lingkar 1–100 km dan pilihan jenis bahaya. Laporan 30 hari menampilkan gunung di dalam lingkar, jumlah letusan, gempa, dan gerakan tanah, posisi titik terhadap zona rekomendasi, serta larangan ke arah tertentu. Gerakan tanah yang koordinatnya tidak dicantumkan sumber dicocokkan lewat kabupaten atau kotanya.

## Peringatan

Server mendeteksi perubahan status, perubahan radius rekomendasi, letusan baru, VONA, gempa, dan gerakan tanah, lalu mencocokkannya dengan titik pantauan. Contoh isi pesan:

> Titik "Balai Desa" (geofence 25 km) berjarak 7,2 km dari puncak Semeru. BELUM BISA DIPASTIKAN: rekomendasi resmi mencakup sampai 17 km ke arah atau aliran sungai tertentu; titik ini di sisi timur gunung, cocokkan arahnya. Titik ini di luar radius rekomendasi 5 km (selisih 2,2 km).

- **Dua kanal:** notifikasi browser dan ntfy. Keduanya bisa diuji dengan satu tombol.
- **Prioritas dan alasan** di setiap pesan, ditambah butir pertama rekomendasi resmi dan tautan laporannya.
- **Anti-banjir:** letusan atau VONA berulang dari gunung yang sama dirangkum tiap 3 jam, kecuali situasinya meningkat.
- **Status pemantauan** per sumber data, termasuk pemberitahuan bila pemantauan terhenti.
- **Riwayat** dengan penyaring jenis, titik, dan prioritas, beserta status kirim per kanal.
- **Skenario demo** berlabel SIMULASI, dikirim hanya ke titik pengguna sendiri.

## Kemudahan penggunaan

- **Bahasa awam.** Istilah seperti "gempa Hembusan", "KRB III", atau "MMI" bisa diketuk untuk melihat penjelasannya. Teks resminya tidak diubah.
- **Mode luring.** Status gunung, titik pantauan, analisis titik, dan kejadian terbaru tetap terbuka dari salinan di perangkat, dengan waktu simpannya. Gambar peta dasar tidak ikut tersimpan.
- **Tidak bergantung pada warna.** Status dan tingkat bahaya selalu ditulis dengan teks di samping warnanya.
- **Bisa dipasang** di ponsel dan komputer sebagai PWA.
