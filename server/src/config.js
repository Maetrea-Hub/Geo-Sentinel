import path from 'node:path';

function req(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Environment variable ${name} wajib diisi (lihat .env.example)`);
  return v;
}

/**
 * Daftar IP/subnet proksi, atau nama `loopback`, `linklocal`, `uniquelocal`. `true` dan jumlah proksi ditolak: yang pertama
 * membuat alamat IP pengunjung bisa dipalsukan, yang kedua diabaikan Fastify sehingga semua pengunjung terhitung satu IP.
 */
export function parseTrustProxy(v) {
  const t = String(v ?? '').trim();
  if (/^(true|false|\d+)$/i.test(t)) throw new Error(`TRUST_PROXY="${t}" tidak didukung. Isi dengan loopback, uniquelocal, atau IP/subnet proksi, dipisah koma.`);
  return t || 'loopback';
}

export const config = {
  baseUrl: (process.env.MAGMA_BASE_URL || 'https://vsi.esdm.go.id/data').replace(/\/$/, ''),
  appId: req('MAGMA_APP_ID'),
  secretKey: req('MAGMA_SECRET_KEY'),
  port: Number(process.env.PORT || 8787),
  // Di belakang reverse proxy di mesin yang sama, isi 127.0.0.1 agar port ini tidak terbuka langsung ke internet
  host: process.env.HOST || '0.0.0.0',
  // Proxy yang dipercaya untuk X-Forwarded-For (IP asli pengunjung). Default hanya proxy di mesin yang sama.
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  dataDir: path.resolve(process.env.DATA_DIR || './data'),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  // Kanal peringatan ntfy: server publik atau server ntfy sendiri; kosongkan (NTFY_BASE_URL=) untuk mematikan
  ntfy: {
    baseUrl: (process.env.NTFY_BASE_URL ?? 'https://ntfy.sh').replace(/\/+$/, ''),
    token: process.env.NTFY_TOKEN || '',
  },
  vapid: {
    publicKey: process.env.VAPID_PUBLIC_KEY || '',
    privateKey: process.env.VAPID_PRIVATE_KEY || '',
    subject: process.env.VAPID_SUBJECT || 'mailto:admin@example.com',
  },
  // URL publik aplikasi (untuk tautan di pesan peringatan), mis. https://geosentinel.example.id
  publicUrl: (process.env.PUBLIC_URL || `http://localhost:${Number(process.env.PORT || 8787)}`).replace(/\/$/, ''),
  // Curah hujan Open-Meteo: layanan publik atau server Open-Meteo sendiri; kosongkan untuk mematikan
  openMeteoUrl: (process.env.OPEN_METEO_URL ?? 'https://api.open-meteo.com').replace(/\/+$/, ''),
  // Gempa terkini USGS (M ≥ 4,5, data domain publik). USGS_ENABLED=false mematikannya di seluruh aplikasi.
  usgsUrl: /^(false|0|off|tidak)$/i.test(process.env.USGS_ENABLED || '') ? '' : (process.env.USGS_URL ?? 'https://earthquake.usgs.gov').replace(/\/+$/, ''),
  // Batas akses API MAGMA selama kompetisi (ditampilkan di panel status pemantauan)
  accessUntil: process.env.MAGMA_ACCESS_UNTIL || '2026-12-14T07:00:00+07:00',
  // Batas resmi API v2: 60/menit & 5000/hari. Kita pakai sedikit di bawahnya.
  limits: { perMinute: 50, perDay: 4500 },
};
