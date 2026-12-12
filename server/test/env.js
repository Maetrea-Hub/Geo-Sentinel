// Lingkungan uji: kredensial tiruan, alamat yang tidak menjawab, dan database sementara. Uji tidak pernah menyentuh MAGMA atau data asli.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'geosentinel-uji-'));
Object.assign(process.env, {
  MAGMA_APP_ID: 'uji',
  MAGMA_SECRET_KEY: 'uji',
  MAGMA_BASE_URL: 'http://127.0.0.1:9',
  OPEN_METEO_URL: 'http://127.0.0.1:9',
  NTFY_BASE_URL: 'https://ntfy.contoh.id',
  NTFY_TOKEN: '',
  VAPID_PUBLIC_KEY: '',
  VAPID_PRIVATE_KEY: '',
  PUBLIC_URL: 'https://geosentinel.contoh.id',
  DATA_DIR: dir,
});
process.on('exit', () => {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    /* berkas SQLite masih terkunci di Windows: dibersihkan oleh sistem */
  }
});
