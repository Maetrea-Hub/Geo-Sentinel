// M2 Analisis paparan: fasilitas OSM di sekitar gunung api → jarak, di dalam radius resmi?, zona KRB resmi.
// Data fasilitas © kontributor OpenStreetMap (ODbL). Zona KRB dari endpoint my-location MAGMA.
import { kvGet, kvSet } from './db.js';
import { detached } from './magma.js';
import { distanceKm } from './geo.js';
import { getVolcanoes, myLocation } from './services.js';

const OVERPASS = 'https://overpass-api.de/api/interpreter';
const OSM_TTL = 7 * 24 * 3600_000;
const MAX_CLASSIFY = 1000; // batasi panggilan my-location per gunung (±3 menit pada 5 permintaan/detik, hasilnya di-cache 30 hari)
const jobs = new Map();

const CATEGORY = (tags) => {
  if (tags.amenity === 'school' || tags.amenity === 'kindergarten' || tags.amenity === 'college' || tags.amenity === 'university') return 'pendidikan';
  if (['hospital', 'clinic', 'doctors'].includes(tags.amenity) || tags.healthcare) return 'kesehatan';
  if (tags.amenity === 'place_of_worship') return 'ibadah';
  if (['village', 'hamlet', 'town', 'suburb', 'neighbourhood'].includes(tags.place)) return 'permukiman';
  return 'lainnya';
};

async function fetchFacilities(v, radiusKm) {
  const key = `osm:${v.code}:${radiusKm}`;
  const hit = kvGet(key);
  if (hit && Date.now() - hit.fetchedAt < OSM_TTL) return hit.value;
  const r = Math.round(radiusKm * 1000);
  const q = `[out:json][timeout:60];
(
  nwr(around:${r},${v.lat},${v.lng})[amenity~"^(school|kindergarten|college|university|hospital|clinic|doctors|place_of_worship)$"];
  node(around:${r},${v.lat},${v.lng})[place~"^(village|hamlet|town|suburb|neighbourhood)$"];
);
out center tags;`;
  const res = await fetch(OVERPASS, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'GEO-SENTINEL/0.2 (hackathon prototype)' },
    body: 'data=' + encodeURIComponent(q),
  });
  if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
  const body = await res.json();
  const items = (body.elements || [])
    .map((el) => ({
      id: `${el.type}/${el.id}`,
      name: el.tags?.name || null,
      category: CATEGORY(el.tags || {}),
      lat: el.lat ?? el.center?.lat,
      lng: el.lon ?? el.center?.lon,
    }))
    .filter((f) => Number.isFinite(f.lat) && Number.isFinite(f.lng));
  kvSet(key, items);
  return items;
}

async function run(code) {
  const job = jobs.get(code);
  try {
    const { volcanoes } = await getVolcanoes();
    const v = volcanoes.find((x) => x.code === code);
    if (!v) throw new Error('Gunung tidak ditemukan');
    const officialKm = v.radii[0]?.km || null;
    // Area analisis: 3× radius resmi (min 10 km, maks 20 km) agar zona KRB I di luar radius ikut terlihat.
    const areaKm = Math.min(20, Math.max(10, (officialKm || 0) * 3));
    job.state = 'osm';
    const facilities = await fetchFacilities(v, areaKm);
    for (const f of facilities) f.distanceKm = Math.round(distanceKm(v.lat, v.lng, f.lat, f.lng) * 100) / 100;
    facilities.sort((a, b) => a.distanceKm - b.distanceKm);
    job.state = 'krb';
    job.total = Math.min(facilities.length, MAX_CLASSIFY);
    job.done = 0;
    for (const f of facilities.slice(0, MAX_CLASSIFY)) {
      try {
        const { data } = await myLocation(f.lat, f.lng);
        f.krb = data?.volcano?.indga || 0;
        f.groundMovement = data?.ground_movement?.unsur || null;
      } catch {
        f.krb = null;
      }
      job.done++;
    }
    for (const f of facilities.slice(MAX_CLASSIFY)) f.krb = null; // null = belum diperiksa, BUKAN di luar KRB
    const summary = summarize(facilities, officialKm);
    const result = {
      volcano: { code: v.code, name: v.name, lat: v.lat, lng: v.lng, statusLabel: v.statusLabel, reportDate: v.report?.date || null },
      officialRadiusKm: officialKm,
      radii: v.radii,
      sectors: v.sectors,
      areaKm,
      classifiedLimit: MAX_CLASSIFY,
      summary,
      facilities,
      computedAt: new Date().toISOString(),
      attribution: 'Zona KRB & radius: MAGMA Indonesia, PVMBG. Fasilitas: © kontributor OpenStreetMap (ODbL).',
    };
    kvSet(`exposure:${code}`, result);
    job.state = 'done';
  } catch (e) {
    job.state = 'error';
    job.failedAt = Date.now();
    job.error = e.message;
  }
}

export function summarize(facilities, officialKm) {
  const cats = ['pendidikan', 'kesehatan', 'ibadah', 'permukiman'];
  const empty = () => Object.fromEntries(cats.map((c) => [c, 0]));
  const s = { insideRadius: empty(), krb3: empty(), krb2: empty(), krb1: empty(), unknown: empty(), total: empty() };
  for (const f of facilities) {
    if (!cats.includes(f.category)) continue;
    s.total[f.category]++;
    if (officialKm && f.distanceKm <= officialKm) s.insideRadius[f.category]++;
    if (f.krb === 3) s.krb3[f.category]++;
    else if (f.krb === 2) s.krb2[f.category]++;
    else if (f.krb === 1) s.krb1[f.category]++;
    else if (f.krb == null) s.unknown[f.category]++;
  }
  return s;
}

const RUNNING = new Set(['queued', 'osm', 'krb']);
const RETRY_MS = 10 * 60_000; // jeda sebelum mencoba lagi setelah gagal

/** Kembalikan hasil (kalau ada) + status pekerjaan; mulai pekerjaan bila belum ada, sudah > 7 hari, atau belum lengkap. */
export function getExposure(code) {
  const saved = kvGet(`exposure:${code}`);
  // Hasil lama dengan batas klasifikasi lebih kecil masih menyisakan fasilitas yang belum diperiksa
  const partial = saved && (saved.value.classifiedLimit || 0) < MAX_CLASSIFY && saved.value.facilities.some((f) => f.krb == null);
  const fresh = saved && !partial && Date.now() - saved.fetchedAt < OSM_TTL;
  const job = jobs.get(code);
  const coolingDown = job?.state === 'error' && Date.now() - job.failedAt < RETRY_MS;
  if (!fresh && !RUNNING.has(job?.state) && !coolingDown) {
    jobs.set(code, { state: 'queued', done: 0, total: 0 });
    detached(() => run(code));
  }
  const j = jobs.get(code);
  return {
    job: j ? { state: j.state, done: j.done, total: j.total, error: j.error || null } : { state: 'done' },
    result: saved?.value || null,
  };
}
