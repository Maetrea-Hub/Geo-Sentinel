// Nama wilayah untuk label peta: provinsi, kota, dan kota kecil di Indonesia dari OpenStreetMap (ODbL).
// Sumber utama: berkas statis server/assets/places-id.json (dibuat dengan `npm run build:places`),
// sehingga label tetap tampil tanpa bergantung pada layanan label pihak ketiga saat aplikasi berjalan.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { kvGet, kvSet } from './db.js';

export const PLACES_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets/places-id.json');
const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const TTL = 30 * 24 * 3600_000;
const COOLDOWN = 10 * 60_000;
const KIND = { state: 0, province: 0, city: 1, town: 2 };
let inflight = null;
let lastFailure = 0;
let fileCache = null;

export async function fetchPlacesFromOverpass() {
  const q = `[out:json][timeout:120];
area["ISO3166-1"="ID"][admin_level=2]->.id;
node(area.id)["place"~"^(state|province|city|town)$"]["name"];
out body qt;`;
  let lastErr;
  for (const url of MIRRORS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'GEO-SENTINEL/0.3 (hackathon prototype)' },
        body: 'data=' + encodeURIComponent(q),
      });
      if (!res.ok) throw new Error(`Overpass ${new URL(url).host} HTTP ${res.status}`);
      const body = await res.json();
      // Format ringkas: [nama, lat, lng, jenis(0 provinsi,1 kota,2 kota kecil), populasi]
      return (body.elements || [])
        .filter((e) => Number.isFinite(e.lat) && Number.isFinite(e.lon) && e.tags?.name)
        .map((e) => [e.tags.name, Math.round(e.lat * 1e4) / 1e4, Math.round(e.lon * 1e4) / 1e4, KIND[e.tags.place] ?? 2, Number(e.tags.population) || 0]);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

export async function getPlaces() {
  if (fileCache) return fileCache;
  if (fs.existsSync(PLACES_FILE)) {
    fileCache = JSON.parse(fs.readFileSync(PLACES_FILE, 'utf8')).places;
    return fileCache;
  }
  const hit = kvGet('places:id');
  if (hit && Date.now() - hit.fetchedAt < TTL) return hit.value;
  if (Date.now() - lastFailure < COOLDOWN) return hit?.value || [];
  if (!inflight) {
    inflight = fetchPlacesFromOverpass()
      .then((places) => {
        kvSet('places:id', places);
        return places;
      })
      .finally(() => (inflight = null));
  }
  try {
    return await inflight;
  } catch (e) {
    lastFailure = Date.now();
    console.warn('[places]', e.message);
    return hit?.value || [];
  }
}
