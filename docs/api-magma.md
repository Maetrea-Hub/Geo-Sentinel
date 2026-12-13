# Pemanfaatan API MAGMA

[← README](../README.md)

## Endpoint yang dipakai

Semua endpoint di bawah ini tercantum dalam dokumentasi API resmi dan hanya dipanggil dari server.

| Kelompok | Endpoint | Dipakai untuk |
|---|---|---|
| Autentikasi | `POST /api/login/stakeholder` | Token akses |
| Gunung api | `GET /api/v2/volcano/list`, `/list/status-date` | Koordinat, status, dan tanggal status |
| | `GET /api/v2/volcano/var`, `/var/:code` | Laporan aktivitas, rekomendasi, radius, dan kegempaan harian |
| | `GET /api/v2/volcano/ven`, `/ven/filter` | Letusan baru, riwayat 90 hari, dan frekuensi bulanan |
| | `GET /api/v2/volcano/vona/filter` | Riwayat VONA 30 hari per gunung |
| | `GET /api/v2/volcano/visual` | Gambar CCTV |
| | `GET /api/v2/volcano/helicorder`, `/helicorder/:scnl/detail` | Seismogram |
| Laporan khusus | `GET /api/v2/press-release?volcode=` | Laporan khusus per gunung |
| Geohazard Dashboard | `GET /api/v2/geohazard-dashboard/statistics?period=` | Jumlah VAR, VEN, dan VONA dalam 7, 30, dan 90 hari |
| | `GET /api/v2/geohazard-dashboard/rektek`, `GET /api/v2/home/esdm` | Rekomendasi teknis dan gempa terbaru |
| Gempa bumi | `GET /api/v2/earthquake-tsunami`, `/filter` | Peta, arsip, frekuensi bulanan, potensi tsunami, dan peringatan |
| Gerakan tanah | `GET /api/v2/ground-movement`, `/filter?province_id=&city_id=` | Peta, arsip, frekuensi per wilayah, dan peringatan |
| Wilayah administratif | `GET /api/v2/area/provinces`, `/provinces/:id/cities`, `/cities/:id/districts` | Penyaring wilayah |
| Geospatial | `GET /api/public/geohazard/my-location` | Zona bahaya resmi per titik dan per fasilitas |
| | `GET /api/public/geohazard/map-layer/wms`, `/map-layer/layers` | Layer peta, legenda, dan atribut zona |
| CAP 1.2 | `GET /api/public/cap/feed` | Deteksi letusan dan VONA baru |
| | `GET /api/public/cap/ven/:uuid`, `/cap/vona/:notice`, `/cap/vona/latest/:smithsonianId` | Area, arahan, masa berlaku, kode warna, serta tinggi dan arah abu |

## Kepatuhan terhadap batas API

| Ketentuan | Penerapan |
|---|---|
| Login paling banyak 1 kali per jam | Token disimpan di basis data dan dipakai ulang sampai ditolak, juga setelah server dinyalakan ulang. Permintaan bersamaan berbagi satu proses login. Login berikutnya menunggu minimal 1 jam, atau lebih lama bila `Retry-After` memintanya. |
| 60 permintaan per menit, 5.000 per hari | Antrean membatasi 50 per menit dan 4.500 per hari. Pemakaian hari ini tampil di `GET /api/health`. |
| Wajib memakai cache | Semua jawaban disimpan di SQLite beserta waktu pengambilannya. |
| Interval minimal 3 detik | Pemantau berjalan tiap 60 detik, dan hanya mengambil data yang masa simpannya sudah habis. |
| Penolakan dihormati | Endpoint yang menjawab 403 dijeda 1 jam. Jawaban 429 mengikuti `Retry-After`. |

Masa simpan sebelum data diambil lagi:

| Data | Masa simpan |
|---|---|
| Feed CAP | 1 menit |
| Gempa bumi | 2 menit |
| Letusan, gerakan tanah, CCTV, seismogram | 5 menit |
| Daftar dan status gunung api | 10 menit |
| Laporan aktivitas, rekomendasi teknis | 15 menit |
| Riwayat letusan dan VONA | 30 menit |
| Laporan khusus, statistik laporan | 1 jam |
| Dokumen CAP | 7 hari (isinya tidak berubah) |
| Zona bahaya per titik, daftar wilayah | 30 hari |

**Bila MAGMA sedang lambat,** pengguna menunggu sekitar 3 detik jika salinan tersedia, lalu salinan itu ditampilkan dengan label "Data lama" sementara pembaruan berjalan di belakang layar.

**Frekuensi bulanan** diambil dari jumlah total pada jawaban endpoint filter, cukup satu permintaan per bulan. Laporan lama diarsipkan sekali, lalu hanya halaman terbaru yang disegarkan.

## Feed CAP per wilayah

GEO-SENTINEL menyaring feed CAP resmi menurut lokasi, sehingga sistem lain bisa berlangganan peringatan untuk wilayahnya saja:

```
GET /api/cap/feed.atom?lat=-8.15&lng=112.95&radius_km=50
```

Hasilnya feed Atom. Setiap entri menautkan dokumen CAP asli di server MAGMA. `radius_km` bernilai 1–500, dan 50 bila tidak diisi.

## Menambah layer WMS

Nama layer diberikan PVMBG lewat kanal resmi dan tidak bisa ditemukan lewat API. Layer yang sudah terpasang, semuanya di workspace `pmbgi`:

| Layer | Isi |
|---|---|
| `KRB_GA_2023_KSP` | Kawasan rawan bencana gunung api |
| `ga_rek` | Zona rekomendasi gunung api |
| `zkgt_indonesia` | Zona kerentanan gerakan tanah |
| `prakiraan_{year}_{month}` | Prakiraan gerakan tanah bulanan (bulan tanpa nol di depan) |
| `krb_gempa_bumi_indonesia` | Kawasan rawan bencana gempa bumi |
| `krb_tsunami_indonesia` | Kawasan rawan bencana tsunami |
| `peta_potensi_tsunami_indonesia` | Potensi tsunami hasil pemodelan |

Untuk menambah layer, tulis entri baru di [server/assets/wms-layers.json](../server/assets/wms-layers.json), lalu jalankan ulang server:

```json
{
  "id": "pmbgi:nama_layer",
  "label": "Label di aplikasi",
  "group": "Gunung api",
  "hazard": "volcano",
  "opacity": 0.5,
  "fields": [
    { "key": "unsur", "label": "Kerentanan", "kind": "level" },
    { "key": "keterangan", "label": "Keterangan" }
  ]
}
```

- `hazard`: `volcano`, `ground`, `earthquake`, atau `tsunami`.
- `fields`: atribut zona yang ditampilkan. `kind` boleh `level`, `krb`, `status`, `km`, atau dikosongkan untuk teks biasa.
- Layer bulanan memakai `"template": true` dengan `{year}` dan `{month}` di `id`.

Proksi hanya melayani layer yang ada di berkas ini.
