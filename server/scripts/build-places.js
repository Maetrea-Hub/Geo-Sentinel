// Membuat server/assets/places-id.json: nama provinsi, kota, dan kota kecil di Indonesia dari OpenStreetMap.
// Jalankan: npm run build:places   (data © kontributor OpenStreetMap, lisensi ODbL)
import fs from 'node:fs';
import path from 'node:path';
import { fetchPlacesFromOverpass, PLACES_FILE } from '../src/places.js';

const places = await fetchPlacesFromOverpass();
fs.mkdirSync(path.dirname(PLACES_FILE), { recursive: true });
fs.writeFileSync(
  PLACES_FILE,
  JSON.stringify({
    source: 'OpenStreetMap via Overpass API (place=state|city|town, Indonesia)',
    license: 'ODbL 1.0 — © kontributor OpenStreetMap',
    generatedAt: new Date().toISOString(),
    format: '[nama, lat, lng, jenis (0 provinsi, 1 kota, 2 kota kecil), populasi]',
    places,
  })
);
console.log(`${places.length} tempat ditulis ke ${PLACES_FILE}`);
