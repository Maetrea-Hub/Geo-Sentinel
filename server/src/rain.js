// Curah hujan harian dari Open-Meteo (data CC BY 4.0, perangkat lunak AGPL-3.0, bisa di-host sendiri).
// Ini perkiraan model cuaca, bukan alat ukur dan bukan data PVMBG. Hanya disandingkan dengan zona resmi;
// aplikasi tidak menghitung tingkat risiko longsor sendiri karena tidak ada ambang hujan nasional yang resmi.
import { config } from './config.js';
import { externalJson } from './external.js';
import { distanceKm } from './geo.js';
import { getPlaces } from './places.js';

const TTL = 60 * 60_000;
const META = { source: 'Open-Meteo.com', url: 'https://open-meteo.com/', license: 'CC BY 4.0' };
const GRID = 10; // dibulatkan ke 0,1° (±11 km): cukup untuk model cuaca, dan lokasi persis pengguna tidak ikut terkirim
const PAST_DAYS = 3;
const NEXT_DAYS = 2;
const DAY = 864e5;

export const rainEnabled = () => Boolean(config.openMeteoUrl);

/** Kategori hujan harian yang umum dipakai di Indonesia; di bawah 50 mm tidak diberi nama agar tidak dilebih-lebihkan. */
export const rainCategory = (mm) => (mm == null ? null : mm > 100 ? 'sangat lebat' : mm >= 50 ? 'lebat' : null);

/** Jawaban Open-Meteo → daftar hari berlabel relatif terhadap `now` (salinan lama tetap diberi label hari yang benar). */
export function parseRain(data, now = Date.now()) {
  const t = data?.daily?.time || [];
  const mm = data?.daily?.precipitation_sum || [];
  const today = new Date(now + (data?.utc_offset_seconds || 0) * 1000).toISOString().slice(0, 10);
  const days = t.map((date, i) => ({
    date,
    mm: Number.isFinite(mm[i]) ? Math.round(mm[i] * 10) / 10 : null,
    when: date < today ? 'lalu' : date === today ? 'hari ini' : 'depan',
    category: rainCategory(mm[i]),
  }));
  const past = days.filter((d) => d.when === 'lalu' && Date.parse(today) - Date.parse(d.date) <= PAST_DAYS * DAY);
  const next = days.filter((d) => d.when === 'depan').slice(0, NEXT_DAYS);
  const sum = (a) => (a.length && a.every((d) => d.mm != null) ? Math.round(a.reduce((s, d) => s + d.mm, 0) * 10) / 10 : null);
  return { days: [...past, ...days.filter((d) => d.when === 'hari ini'), ...next], past3: past.length === PAST_DAYS ? sum(past) : null, today: days.find((d) => d.when === 'hari ini')?.mm ?? null, next };
}

export async function getRain(lat, lng) {
  const la = Math.round(lat * GRID) / GRID;
  const ln = Math.round(lng * GRID) / GRID;
  const q = new URLSearchParams({ latitude: la, longitude: ln, daily: 'precipitation_sum', past_days: PAST_DAYS, forecast_days: NEXT_DAYS + 1, timezone: 'auto' });
  const r = await externalJson(`rain:${la},${ln}`, `${config.openMeteoUrl}/v1/forecast?${q}`, { ttl: TTL });
  return {
    ...parseRain(r.data),
    area: 'perkiraan untuk kotak ±11 km di sekitar titik',
    meta: { ...META, fetchedAt: new Date(r.fetchedAt).toISOString(), stale: r.stale },
  };
}

// ---------- Layer peta: hujan harian di titik kota ----------
// ±350 titik × 8 pembaruan = ±2.800 lokasi per hari; batas layanan publiknya 10.000 per hari, 5.000 per jam, 600 per menit.
// Hanya diambil saat ada yang menyalakan layernya.
const MAP_TTL = 3 * 3600_000;
const BATCH = 100;
const GAP_KM = 75;
export const MAP_DAYS = 3; // hari ini, besok, lusa

/** Semua kota, ditambah kota kecil di daerah yang jauhnya ≥ 75 km dari titik lain supaya pulau terpencil tidak kosong. */
export function mapPoints(places) {
  const seen = new Set();
  const out = places.filter((p) => {
    if (p[3] !== 1) return false;
    const key = `${p[1].toFixed(1)},${p[2].toFixed(1)}`; // dua kota di kotak model yang sama: cukup satu
    return !seen.has(key) && seen.add(key);
  });
  const towns = places.filter((p) => p[3] === 2).sort((a, b) => (b[4] || 0) - (a[4] || 0) || a[0].localeCompare(b[0]));
  for (const t of towns) if (out.every((p) => distanceKm(p[1], p[2], t[1], t[2]) >= GAP_KM)) out.push(t);
  return out.map(([name, lat, lng]) => ({ name, lat, lng }));
}

/** Jawaban banyak lokasi → bentuk ringkas untuk disimpan. Jumlah yang tidak cocok dianggap jawaban tidak sah. */
export function compactMap(data, expected) {
  const list = Array.isArray(data) ? data : [data];
  if (list.length !== expected || list.some((x) => !Array.isArray(x?.daily?.time))) throw new Error('Jawaban hujan banyak lokasi tidak dikenali');
  return list.map((x) => ({ offset: x.utc_offset_seconds || 0, from: x.daily.time[0], mm: x.daily.precipitation_sum.map((v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null)) }));
}

/** [hari ini, besok, lusa] menurut tanggal setempat; hari di luar rentang simpanan → null, bukan 0. */
export function daysFrom({ offset, from, mm }, now = Date.now()) {
  const today = new Date(now + offset * 1000).toISOString().slice(0, 10);
  const i = Math.round((Date.parse(today) - Date.parse(from)) / DAY);
  return Array.from({ length: MAP_DAYS }, (_, k) => mm[i + k] ?? null);
}

export async function getRainMap() {
  if (!rainEnabled()) return { enabled: false, points: [], total: 0, meta: null };
  const all = mapPoints(await getPlaces());
  const batches = [];
  for (let i = 0; i < all.length; i += BATCH) batches.push(all.slice(i, i + BATCH));
  const results = await Promise.allSettled(
    batches.map((b, i) => {
      const q = new URLSearchParams({ latitude: b.map((p) => p.lat.toFixed(2)).join(','), longitude: b.map((p) => p.lng.toFixed(2)).join(','), daily: 'precipitation_sum', forecast_days: MAP_DAYS + 1, timezone: 'auto' });
      return externalJson(`rain:map${i}:${b.length}`, `${config.openMeteoUrl}/v1/forecast?${q}`, { ttl: MAP_TTL, timeout: 15_000, pick: (d) => compactMap(d, b.length) });
    })
  );
  const ok = results.map((r, i) => (r.status === 'fulfilled' ? { ...r.value, places: batches[i] } : null)).filter(Boolean);
  if (!ok.length) throw results[0]?.reason || new Error('Titik hujan tidak tersedia');
  return {
    enabled: true,
    points: ok.flatMap((r) => r.places.map((p, i) => ({ ...p, mm: daysFrom(r.data[i]) }))),
    total: all.length, // lebih besar dari points.length bila sebagian permintaan gagal
    meta: { ...META, fetchedAt: new Date(Math.min(...ok.map((r) => r.fetchedAt))).toISOString(), stale: ok.some((r) => r.stale) },
  };
}
