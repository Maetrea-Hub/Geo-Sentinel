// Proxy WMS MAGMA (GeoServer/GeoWebCache) lewat server: tile XYZ → GetMap, legenda, dan atribut di titik.
// Hanya layer di allowlist assets/wms-layers.json yang dilayani (bukan proxy terbuka). Layer bertemplat
// (mis. prakiraan_{year}_{month}) hanya menerima periode yang terbukti tersedia di server sumber.
// Tile di-cache 1 jam (sesuai Cache-Control sumber) di SQLite, maksimal 4 permintaan bersamaan ke sumber.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { db, kvGet, kvSet } from './db.js';
import { limiter } from './limit.js';
import { fetchOnceMore } from './magma.js';

const FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets/wms-layers.json');
const ENDPOINT = () => `${config.baseUrl}/api/public/geohazard/map-layer/wms`;
const R = 20037508.342789244;
const TILE_TTL = 3600_000;
const LEGEND_TTL = 24 * 3600_000;
const PERIOD_TTL = 12 * 3600_000;
const ZONE_TTL = 6 * 3600_000;

db.exec(`CREATE TABLE IF NOT EXISTS blobs (key TEXT PRIMARY KEY, data BLOB NOT NULL, content_type TEXT NOT NULL, fetched_at INTEGER NOT NULL)`);
setInterval(() => {
  try {
    db.prepare('DELETE FROM blobs WHERE fetched_at < ?').run(Date.now() - 2 * LEGEND_TTL);
  } catch (e) {
    console.warn('[wms] pembersihan tile:', e.message);
  }
}, 3600_000).unref();

let layersCache = null;
export function wmsLayers() {
  if (!layersCache) {
    try {
      layersCache = JSON.parse(fs.readFileSync(FILE, 'utf8')).layers || [];
    } catch {
      layersCache = [];
    }
  }
  return layersCache;
}

// ---------- Pembatas konkurensi ----------
// Jalur terpisah: tile yang macet tidak boleh menahan pemeriksaan zona untuk analisis titik.
const tileLane = limiter(4);
const infoLane = limiter(4);
const TILE_TIMEOUT = 20_000;

async function cachedBlob(key, ttl, url) {
  const hit = db.prepare('SELECT data, content_type, fetched_at FROM blobs WHERE key = ?').get(key);
  if (hit && Date.now() - hit.fetched_at < ttl) return { data: Buffer.from(hit.data), type: hit.content_type, cached: true };
  try {
    const { data, type } = await tileLane(async () => {
      const res = await fetch(url, { signal: AbortSignal.timeout(TILE_TIMEOUT) });
      const kind = res.headers.get('content-type') || '';
      if (!res.ok || !kind.startsWith('image/')) throw new Error(`WMS HTTP ${res.status} ${kind}`);
      return { data: Buffer.from(await res.arrayBuffer()), type: kind };
    });
    db.prepare('INSERT OR REPLACE INTO blobs (key, data, content_type, fetched_at) VALUES (?, ?, ?, ?)').run(key, data, type, Date.now());
    return { data, type, cached: false };
  } catch (e) {
    if (hit) return { data: Buffer.from(hit.data), type: hit.content_type, cached: true, stale: true };
    throw e;
  }
}

// ---------- Periode layer bertemplat ----------
const wibMonth = (offset = 0) => {
  const d = new Date(Date.now() + 7 * 3600_000);
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1));
  return `${t.getUTCFullYear()}-${t.getUTCMonth() + 1}`;
};
const PERIOD_RE = /^(\d{4})-(1[0-2]|[1-9])$/;
const idFor = (L, period) => {
  const [, y, m] = period.match(PERIOD_RE);
  return L.id.replace('{year}', y).replace('{month}', m);
};

const periodJobs = new Map();
/**
 * Periode (YYYY-M) yang tersedia: diuji lewat GetLegendGraphic untuk 12 bulan lalu s.d. bulan depan. Daftar lama yang
 * sudah memuat bulan berjalan langsung dipakai, dan pembaruannya berjalan di belakang layar.
 */
export async function availablePeriods(L) {
  if (!L?.template) return [];
  const key = `wms:periods:${L.id}`;
  const hit = kvGet(key);
  if (hit && Date.now() - hit.fetchedAt < PERIOD_TTL) return hit.value;
  if (!periodJobs.has(key)) periodJobs.set(key, checkPeriods(L, key, hit?.value || []).finally(() => periodJobs.delete(key)));
  return hit?.value.includes(wibMonth(0)) ? hit.value : periodJobs.get(key);
}

async function checkPeriods(L, key, known) {
  const out = [];
  let failed = false;
  for (let off = 1; off >= -12; off--) {
    const p = wibMonth(off);
    try {
      const r = await infoLane(() => fetch(`${ENDPOINT()}?service=WMS&version=1.1.1&request=GetLegendGraphic&format=image/png&layer=${encodeURIComponent(idFor(L, p))}`, { signal: AbortSignal.timeout(8_000) }));
      const ok = r.ok && (r.headers.get('content-type') || '').startsWith('image/');
      await r.arrayBuffer();
      if (ok) out.push(p);
    } catch {
      // Gagal memeriksa bukan berarti bulannya tidak ada: pakai hasil sebelumnya dan periksa lagi 10 menit kemudian
      failed = true;
      if (known.includes(p)) out.push(p);
    }
  }
  if (out.length) kvSet(key, out, failed ? Date.now() - PERIOD_TTL + 10 * 60_000 : Date.now());
  return out;
}

/** Id layer final; untuk template, periode harus ada di daftar tersedia (default: bulan berjalan / terbaru). */
async function resolve(i, period) {
  const L = wmsLayers()[i];
  if (!L) return null;
  if (!L.template) return { L, id: L.id, period: null };
  const periods = await availablePeriods(L);
  if (!periods.length) return null;
  const p = period && periods.includes(period) ? period : periods.includes(wibMonth(0)) ? wibMonth(0) : periods[0];
  if (period && !periods.includes(period)) return null;
  return { L, id: idFor(L, p), period: p };
}

export async function layerList() {
  const out = [];
  for (const [i, L] of wmsLayers().entries()) {
    const periods = await availablePeriods(L);
    out.push({
      index: i,
      id: L.id,
      label: L.label,
      group: L.group || 'Lainnya',
      hazard: L.hazard,
      opacity: L.opacity ?? 0.6,
      template: Boolean(L.template),
      periods,
      defaultPeriod: L.template ? (periods.includes(wibMonth(0)) ? wibMonth(0) : periods[0] || null) : null,
      bounds: L.bounds || null,
    });
  }
  return out;
}

// ---------- GetMap / legenda ----------
/** Kotak batas EPSG:3857 untuk tile XYZ (selaras dengan gridset GeoWebCache). */
export function tileBbox(z, x, y) {
  const size = (2 * R) / 2 ** z;
  return [-R + x * size, R - (y + 1) * size, -R + (x + 1) * size, R - y * size];
}
const common = (layer) => `service=WMS&version=1.1.1&layers=${encodeURIComponent(layer)}&styles=&tiled=true&srs=EPSG:3857&width=256&height=256`;

export async function wmsTile(i, z, x, y, period) {
  const r = await resolve(i, period);
  if (!r) return null;
  const url = `${ENDPOINT()}?${common(r.id)}&request=GetMap&format=image/png&transparent=true&bbox=${tileBbox(z, x, y).join(',')}`;
  return cachedBlob(`wms:${r.id}:${z}/${x}/${y}`, TILE_TTL, url);
}

export async function wmsLegend(i, period) {
  const r = await resolve(i, period);
  if (!r) return null;
  const url = `${ENDPOINT()}?service=WMS&version=1.1.1&request=GetLegendGraphic&format=image/png&layer=${encodeURIComponent(r.id)}`;
  return cachedBlob(`wmslegend:${r.id}`, LEGEND_TTL, url);
}

/** Workspace GeoServer yang diizinkan (endpoint resmi /map-layer/layers; daftar layernya memang kosong). */
export async function wmsWorkspaces() {
  const { cached } = await import('./magma.js');
  const r = await cached('/api/public/geohazard/map-layer/layers', { ttl: 24 * 3600_000, auth: false });
  return { workspaces: r.data?.data?.workspaces || [], publicLayers: r.data?.data?.layers || [] };
}

// ---------- Atribut di titik (GetFeatureInfo) ----------
const LEVEL_WORDS = [
  [/sangat\s*rendah/i, 0],
  [/tinggi/i, 3],
  [/menengah|sedang/i, 2],
  [/rendah/i, 1],
];
const levelOf = (v) => LEVEL_WORDS.find(([re]) => re.test(String(v)))?.[1] ?? null;
const STATUS = { 1: 'Level I (Normal)', 2: 'Level II (Waspada)', 3: 'Level III (Siaga)', 4: 'Level IV (Awas)' };

/** Atribut mentah → daftar {label, value, level?} sesuai pemetaan 'fields' di konfigurasi. */
function normalizeFields(L, props) {
  const get = (k) => props[k] ?? props[Object.keys(props).find((x) => x.toLowerCase() === k.toLowerCase())];
  const out = [];
  for (const f of L.fields || []) {
    const raw = get(f.key);
    if (raw == null || raw === '') continue;
    if (f.kind === 'krb') {
      const n = Number(raw);
      if (n >= 1 && n <= 3) out.push({ label: f.label, value: `KRB ${['', 'I', 'II', 'III'][n]}`, level: n });
    } else if (f.kind === 'level') {
      out.push({ label: f.label, value: String(raw), level: levelOf(raw) });
    } else if (f.kind === 'status') {
      if (STATUS[Number(raw)]) out.push({ label: f.label, value: STATUS[Number(raw)], status: Number(raw) });
    } else if (f.kind === 'km') {
      const m = Number(raw);
      if (m > 0) out.push({ label: f.label, value: `${(m / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} km` });
    } else {
      out.push({ label: f.label, value: String(raw).slice(0, 800) });
    }
  }
  return out;
}

/**
 * Jawaban GetFeatureInfo text/plain → atribut per fitur. Format ini dipakai karena JSON menyertakan seluruh
 * poligon (200 KB s.d. beberapa MB, sering melewati batas waktu), sedangkan teks hanya atribut (±1 KB).
 * Jawaban lain (mis. ServiceException) dianggap galat, bukan "tidak ada zona".
 */
export function parseFeatureText(text) {
  if (/^\s*no features were found\s*$/i.test(text)) return [];
  if (!/^\s*Results for FeatureType/.test(text)) throw new Error('Jawaban WMS info tidak dikenali');
  const out = [];
  for (const block of text.replace(/\r\n/g, '\n').split(/^-{20,}$/m)) {
    const props = {};
    let key = null;
    for (const line of block.split('\n')) {
      const m = line.match(/^([A-Za-z_]\w*) = (.*)$/);
      if (m) {
        key = m[1];
        props[key] = m[2];
      } else if (key) {
        props[key] += `\n${line}`; // nilai lebih dari satu baris
      }
    }
    for (const k of Object.keys(props)) {
      props[k] = props[k].trim();
      if (props[k] === 'null' || props[k].startsWith('[GEOMETRY')) delete props[k];
    }
    if (key) out.push(props);
  }
  return out;
}

export async function wmsInfo(i, lat, lng, z = 12, period) {
  const r = await resolve(i, period);
  if (!r) return null;
  const n = 2 ** z;
  const xt = ((lng + 180) / 360) * n;
  const yt = ((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
  const x = Math.floor(xt);
  const y = Math.floor(yt);
  const px = Math.min(255, Math.floor((xt - x) * 256));
  const py = Math.min(255, Math.floor((yt - y) * 256));
  const url =
    `${ENDPOINT()}?${common(r.id)}&request=GetFeatureInfo&format=image/png&query_layers=${encodeURIComponent(r.id)}` +
    `&info_format=text/plain&feature_count=3&bbox=${tileBbox(z, x, y).join(',')}&x=${px}&y=${py}&i=${px}&j=${py}`;
  const features = await infoLane(async () => {
    const res = await fetchOnceMore(url, () => ({ signal: AbortSignal.timeout(8_000) }));
    if (!res.ok) throw new Error(`WMS info HTTP ${res.status}`);
    return parseFeatureText(await res.text());
  });
  return {
    layer: { index: i, id: r.id, label: r.L.label, group: r.L.group },
    period: r.period,
    features: features.map((f) => normalizeFields(r.L, f)).filter((f) => f.length),
  };
}

/**
 * Zona resmi tambahan untuk analisis titik: zona rekomendasi gunung api, prakiraan gerakan tanah bulan ini,
 * dan potensi tsunami hasil pemodelan. Hasil di-cache 6 jam per titik (dibulatkan ±100 m).
 */
export async function pointZones(lat, lng) {
  const key = `wmszones:${lat.toFixed(3)},${lng.toFixed(3)}`;
  const hit = kvGet(key);
  if (hit && Date.now() - hit.fetchedAt < ZONE_TTL) return hit.value;
  const layers = wmsLayers();
  const want = ['pmbgi:ga_rek', 'pmbgi:prakiraan_{year}_{month}', 'pmbgi:peta_potensi_tsunami_indonesia'];
  const out = {}; // kunci yang tidak ada = layer gagal diperiksa (bukan "tidak masuk zona")
  let complete = true;
  await Promise.all(
    want.map(async (id) => {
      const i = layers.findIndex((l) => l.id === id);
      if (i < 0) return;
      try {
        // Prakiraan selalu bulan berjalan; bila belum tersedia ditulis "belum bisa diperiksa", bukan memakai bulan lain
        const r = await wmsInfo(i, lat, lng, 12, layers[i].template ? wibMonth(0) : undefined);
        if (!r) complete = false;
        out[id.includes('ga_rek') ? 'recommendation' : id.includes('prakiraan') ? 'forecast' : 'tsunamiModel'] = r ? { label: r.layer.label, period: r.period, fields: r.features[0] || null } : null;
      } catch {
        complete = false; // layer sedang tidak tersedia
      }
    })
  );
  if (complete) kvSet(key, out); // hasil yang gagal tidak disimpan, agar dicoba lagi pada analisis berikutnya
  return out;
}
