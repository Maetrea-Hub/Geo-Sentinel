// Utilitas geospasial ringan (tanpa dependensi).
const R_EARTH_KM = 6371.0088;
const toRad = (d) => (d * Math.PI) / 180;
const toDeg = (r) => (r * 180) / Math.PI;

export function distanceKm(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R_EARTH_KM * Math.asin(Math.sqrt(a));
}

/** Arah (derajat dari utara) dari titik 1 ke titik 2. */
export function bearingDeg(lat1, lng1, lat2, lng2) {
  const y = Math.sin(toRad(lng2 - lng1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lng2 - lng1));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

const COMPASS = ['utara', 'timur laut', 'timur', 'tenggara', 'selatan', 'barat daya', 'barat', 'barat laut'];
export function compassName(deg) {
  return COMPASS[Math.round(deg / 45) % 8];
}

/**
 * Koordinat kejadian dari sumber kadang kosong atau (0, 0). Kejadian di luar kotak wilayah Indonesia
 * (diperlebar untuk gempa lepas pantai) dianggap tanpa lokasi agar tidak tergambar di tempat yang salah.
 */
export const EVENT_BBOX = { s: -15, n: 10, w: 90, e: 145 };
export function eventCoord(lat, lng) {
  const a = Number(lat);
  const b = Number(lng);
  const ok = lat != null && lng != null && Number.isFinite(a) && Number.isFinite(b) && !(a === 0 && b === 0) && a >= EVENT_BBOX.s && a <= EVENT_BBOX.n && b >= EVENT_BBOX.w && b <= EVENT_BBOX.e;
  return ok ? [a, b] : [null, null];
}

export function validLatLng(lat, lng) {
  // Jangkauan wilayah Indonesia, sama dengan batas endpoint my-location.
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -11.5 && lat <= 6.5 && lng >= 94.5 && lng <= 141.5;
}

/**
 * Baca radius larangan dari teks rekomendasi resmi VAR/VEN.
 * Hanya pola eksplisit "radius N km|kilometer|meter" yang dijadikan lingkaran.
 * Jarak lain di kalimat tentang sektor/arah/aliran sungai dikembalikan sebagai kutipan saja, tidak digambar,
 * karena arahnya tidak bisa dibaca otomatis dengan andal.
 */
export function parseRecommendation(text) {
  if (!text) return { radii: [], sectors: [] };
  const clean = String(text)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t\r]*\n[ \t]*(?=[a-z])/g, ' '); // baris terpenggal di tengah kalimat (teks sumber kadang dibungkus manual)
  const sentences = clean.split(/(?<=(?<!\bG)[.;])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
  const radii = [];
  const sectors = [];
  const reRadius = /radius\s+(?:(?:maksimal|radial)\s+)?(\d+(?:[.,]\d+)?)\s*(km|kilometer|meter|m)\b/gi;
  const reDirectional = /sektor|sejauh|sungai|bukaan kawah|\barah\b/i;
  const reKm = /(\d+(?:[.,]\d+)?)\s*(?:km|kilometer)\b/gi;
  for (const s of sentences) {
    for (const m of s.matchAll(reRadius)) {
      let km = parseFloat(m[1].replace(',', '.'));
      if (/^m(eter)?$/i.test(m[2])) km /= 1000;
      if (km > 0 && km <= 50) radii.push({ km, quote: s });
    }
    if (!reDirectional.test(s)) continue;
    for (const m of s.replace(reRadius, ' ').matchAll(reKm)) {
      const km = parseFloat(m[1].replace(',', '.'));
      if (km > 0 && km <= 50 && !sectors.some((x) => x.km === km)) sectors.push({ km, quote: s });
    }
  }
  // Hilangkan duplikat radius yang sama
  const seen = new Set();
  const uniq = radii.filter((r) => (seen.has(r.km) ? false : seen.add(r.km)));
  uniq.sort((a, b) => b.km - a.km);
  return { radii: uniq, sectors };
}

/**
 * Jarak larangan arah tertentu/aliran sungai (km) yang menjangkau titik sejauh d km dari puncak, atau null.
 * Di dalam lingkaran radius hasilnya null karena larangannya sudah pasti.
 */
export function sectorReachKm(v, d) {
  const maxRadius = v.radii?.[0]?.km || 0;
  const far = Math.max(0, ...(v.sectors || []).map((s) => s.km));
  return d > maxRadius && d <= far ? far : null;
}

export function stripHtml(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&ndash;/g, '–')
    .replace(/&deg;/g, '°')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Titik di dalam poligon [[lat,lng],…] (ray casting). Cukup akurat untuk area peringatan berskala kilometer. */
export function pointInPolygon(lat, lng, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i];
    const [yj, xj] = poly[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const COMPASS_DEG = {
  utara: 0, 'timur laut': 45, timur: 90, tenggara: 135, selatan: 180, 'barat daya': 225, barat: 270, 'barat laut': 315,
  north: 0, northeast: 45, 'north east': 45, east: 90, southeast: 135, 'south east': 135, south: 180, southwest: 225, 'south west': 225, west: 270, northwest: 315, 'north west': 315,
};
/** Nama arah mata angin (Indonesia/Inggris) → derajat dari utara; null bila tidak dikenali. */
export function compassToDeg(name) {
  const k = String(name || '').toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
  return COMPASS_DEG[k] ?? null;
}

/** Selisih sudut terkecil antara dua arah (0–180°). */
export function angleDiff(a, b) {
  const d = Math.abs(((a - b) % 360) + 360) % 360;
  return d > 180 ? 360 - d : d;
}
