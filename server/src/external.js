// Pengambil data pendamping di luar MAGMA (Open-Meteo, USGS): batas waktu, cache di SQLite, satu permintaan bersama,
// dan salinan lama berlabel `stale` bila sumber sedang tidak menjawab. Tidak memakai kuota atau kredensial MAGMA.
import { kvGet, kvSet } from './db.js';
import { fetchOnceMore } from './magma.js';

/** Hasil pengambilan terakhir per sumber pendamping sejak server hidup, untuk panel Status pemantauan. */
const health = new Map();
export const sourceHealth = (name) => health.get(name) || {};
export function noteSource(name, error = null) {
  const now = Date.now();
  health.set(name, { ...health.get(name), lastRunAt: now, ...(error ? { lastErrorAt: now, lastError: String(error.message || error) } : { lastOkAt: now }) });
}

const inflight = new Map();
const failedAt = new Map();
const RETRY_AFTER_FAIL_MS = 30_000;
const USER_AGENT = 'GEO-SENTINEL/1.0 (open-source hackathon project)';

/**
 * Ambil JSON. Mengembalikan { data, fetchedAt (ms), stale }; galat bila gagal dan belum ada salinan.
 * `pick` menyaring jawaban sebelum disimpan; galat di dalamnya dihitung sebagai jawaban yang tidak sah.
 */
export async function externalJson(key, url, { ttl, timeout = 8_000, pick = (x) => x } = {}) {
  const id = `ext:${key}`;
  const hit = kvGet(id);
  if (hit && Date.now() - hit.fetchedAt < ttl) return { data: hit.value, fetchedAt: hit.fetchedAt, stale: false };
  const saved = hit ? { data: hit.value, fetchedAt: hit.fetchedAt, stale: true } : null;
  if (Date.now() - (failedAt.get(id) || 0) < RETRY_AFTER_FAIL_MS) {
    if (saved) return saved;
    throw new Error('Sumber data pendamping sedang tidak menjawab');
  }
  if (!inflight.has(id)) {
    inflight.set(
      id,
      (async () => {
        const res = await fetchOnceMore(url, () => ({ headers: { Accept: 'application/json', 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(timeout) }));
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = pick(await res.json());
        kvSet(id, data);
        failedAt.delete(id);
        noteSource(key.split(':')[0]);
        return { data, fetchedAt: Date.now(), stale: false };
      })()
        .catch((e) => {
          failedAt.set(id, Date.now());
          noteSource(key.split(':')[0], e.cause?.code || e);
          console.warn(`[pendamping] ${key.split(':')[0]} gagal: ${e.cause?.code || e.message}`);
          if (saved) return saved;
          throw e;
        })
        .finally(() => inflight.delete(id))
    );
  }
  return inflight.get(id);
}
