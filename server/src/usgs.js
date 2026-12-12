// Gempa terkini dari USGS (data domain publik), pendamping kajian gempa PVMBG yang terbit belakangan.
// Data awal: angkanya bisa berbeda dari BMKG dan PVMBG. Aplikasi tidak menyatakan apa pun soal tsunami dari data ini.
import { config } from './config.js';
import { externalJson } from './external.js';

const TTL = 60_000; // sama dengan jadwal pembaruan feed USGS
const FEED_PATH = '/earthquakes/feed/v1.0/summary/4.5_week.geojson';
const AREA = { latMin: -12, latMax: 7, lngMin: 94, lngMax: 142 }; // Indonesia dan sekitarnya

export const usgsEnabled = () => Boolean(config.usgsUrl);

const ARAH = {
  N: 'utara', NNE: 'utara timur laut', NE: 'timur laut', ENE: 'timur timur laut', E: 'timur', ESE: 'timur tenggara', SE: 'tenggara', SSE: 'selatan tenggara',
  S: 'selatan', SSW: 'selatan barat daya', SW: 'barat daya', WSW: 'barat barat daya', W: 'barat', WNW: 'barat barat laut', NW: 'barat laut', NNW: 'utara barat laut',
};
const NEGARA = { Philippines: 'Filipina', 'Papua New Guinea': 'Papua Nugini', Australia: 'Australia', Malaysia: 'Malaysia', 'Timor Leste': 'Timor Leste', Palau: 'Palau' };

/** "18 km NNE of Labuan Lombok, Indonesia" → "18 km utara timur laut dari Labuan Lombok". Pola lain ditampilkan apa adanya. */
export function placeId(place) {
  const t = String(place || '').trim();
  const m = t.match(/^(\d+) km ([NSEW]{1,3}) of (.+)$/);
  if (!m || !ARAH[m[2]]) return t.replace(/, Indonesia$/, '') || 'lokasi tidak disebutkan';
  const name = m[3].replace(/, Indonesia$/, '').replace(/, ([^,]+)$/, (s, n) => (NEGARA[n] ? `, ${NEGARA[n]}` : s));
  return `${m[1]} km ${ARAH[m[2]]} dari ${name}`;
}

/** GeoJSON USGS → daftar gempa di wilayah Indonesia, terbaru dulu. */
export function parseUsgs(data) {
  if (!Array.isArray(data?.features)) throw new Error('Jawaban USGS tidak dikenali');
  return data.features
    .map((f) => {
      const [lng, lat, depth] = f.geometry?.coordinates || [];
      const p = f.properties || {};
      return {
        id: String(f.id),
        ids: [...new Set([String(f.id), ...String(p.ids || '').split(',').filter(Boolean)])], // satu gempa bisa berganti id saat direvisi
        type: p.type,
        magnitude: Number.isFinite(p.mag) ? Math.round(p.mag * 10) / 10 : null,
        depthKm: Number.isFinite(depth) ? Math.round(depth) : null,
        lat,
        lng,
        time: Number.isFinite(p.time) ? new Date(p.time).toISOString() : null,
        place: placeId(p.place),
        reviewed: p.status === 'reviewed',
        url: /^https:\/\/earthquake\.usgs\.gov\//.test(p.url || '') ? p.url : 'https://earthquake.usgs.gov/earthquakes/map/',
      };
    })
    .filter((e) => e.type === 'earthquake' && e.magnitude != null && e.time && e.lat >= AREA.latMin && e.lat <= AREA.latMax && e.lng >= AREA.lngMin && e.lng <= AREA.lngMax)
    .sort((a, b) => b.time.localeCompare(a.time));
}

export async function getUsgsQuakes() {
  if (!usgsEnabled()) return { enabled: false, events: [], meta: null };
  const r = await externalJson('usgs:4.5_week', `${config.usgsUrl}${FEED_PATH}`, { ttl: TTL, pick: parseUsgs });
  return {
    enabled: true,
    events: r.data,
    meta: { source: 'U.S. Geological Survey (USGS)', url: 'https://earthquake.usgs.gov/earthquakes/feed/', license: 'domain publik', scope: 'M ≥ 4,5, 7 hari terakhir', fetchedAt: new Date(r.fetchedAt).toISOString(), stale: r.stale },
  };
}
