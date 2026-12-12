// Membuat server/assets/facilities-id.json: permukiman, sekolah, faskes, dan tempat ibadah di sekitar gunung api
// dari OpenStreetMap, supaya aplikasi tidak bergantung pada server publik Overpass saat berjalan.
// Jalankan: npm run build:facilities              gunung Level II ke atas yang belum ada atau lebih tua dari 30 hari
//           npm run build:facilities -- SMR MER   hanya gunung ini (selalu diambil ulang)
// Satu permintaan per gunung, berjeda; bila server penuh, jedanya berlipat dua. Aman dihentikan dan dilanjutkan. Data © kontributor OpenStreetMap, lisensi ODbL.
import fs from 'node:fs';
import { CATEGORIES, FACILITIES_FILE, MAX_AREA_KM, fetchFromOverpass } from '../src/exposure.js';
import { getVolcanoes } from '../src/services.js';

const PAUSE_MS = 10_000;
const BACKOFF_MIN = [1, 2, 4, 8, 16]; // server Overpass meminta jeda yang makin panjang saat kapasitasnya penuh
const REFUSED = new Set([400, 403, 406]);
const MAX_AGE_MS = 30 * 24 * 3600_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round = (n) => Math.round(n * 1e4) / 1e4; // ±11 m, sama dengan ketelitian permintaan zona KRB

const wanted = process.argv.slice(2).map((c) => c.toUpperCase());
const { volcanoes } = await getVolcanoes();
const saved = fs.existsSync(FACILITIES_FILE) ? JSON.parse(fs.readFileSync(FACILITIES_FILE, 'utf8')).volcanoes : {};
const isOld = (v) => !saved[v.code] || Date.now() - Date.parse(saved[v.code].at) > MAX_AGE_MS;
const targets = wanted.length ? volcanoes.filter((v) => wanted.includes(v.code)) : volcanoes.filter((v) => v.status >= 2 && isOld(v));

async function fetchPolitely(v) {
  for (let n = 0; ; n++) {
    try {
      return await fetchFromOverpass(v, MAX_AREA_KM, 'facility-dataset-builder/1.0 (Node.js)');
    } catch (e) {
      if (REFUSED.has(e.status) || n >= BACKOFF_MIN.length) throw e;
      const wait = Math.max(BACKOFF_MIN[n] * 60_000, e.retryAfterMs || 0);
      console.warn(`${v.code}: ${e.message}; mencoba lagi ${Math.round(wait / 60_000)} menit lagi`);
      await sleep(wait);
    }
  }
}

/** Satu baris per gunung, supaya perubahan mudah dibaca di git. */
function write() {
  const head = {
    source: 'OpenStreetMap via Overpass API (sekolah, faskes, tempat ibadah, dan permukiman di sekitar gunung api)',
    license: 'ODbL 1.0 — © kontributor OpenStreetMap',
    format: `items: [nama, jenis (${CATEGORIES.map((c, i) => `${i} ${c}`).join(', ')}), lat, lng]`,
    radiusKm: MAX_AREA_KM,
  };
  const lines = Object.keys(saved)
    .sort()
    .map((code) => `${JSON.stringify(code)}:${JSON.stringify(saved[code])}`);
  const tmp = `${FACILITIES_FILE}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(head).slice(0, -1)},"volcanoes":{\n${lines.join(',\n')}\n}}\n`);
  fs.renameSync(tmp, FACILITIES_FILE);
}

console.log(`${targets.length} gunung akan diambil, jeda ${PAUSE_MS / 1000} detik`);
let failed = null;
for (const [i, v] of targets.entries()) {
  if (i) await sleep(PAUSE_MS);
  try {
    const items = (await fetchPolitely(v))
      .filter((f) => CATEGORIES.includes(f.category))
      .map((f) => [f.name, CATEGORIES.indexOf(f.category), round(f.lat), round(f.lng)])
      .sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[3] - b[3]);
    saved[v.code] = { name: v.name, at: new Date().toISOString(), items };
    write();
    console.log(`${v.code} ${v.name}: ${items.length} fasilitas`);
  } catch (e) {
    failed = v.code;
    console.warn(`${v.code} ${v.name}: gagal (${e.message})`);
    break; // server publik tetap penuh atau menolak: berhenti, jangan memaksa
  }
}
console.log(failed ? `Berhenti di ${failed}. Jalankan lagi nanti untuk melanjutkan.` : `Selesai: ${FACILITIES_FILE}`);
process.exit(failed ? 1 : 0);
