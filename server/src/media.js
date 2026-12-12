// Gambar pemantauan (CCTV & seismogram) lewat server: browser tidak pernah menghubungi server PVMBG langsung
// (Ketentuan Teknis §2.6). Hanya alamat yang berasal dari jawaban API MAGMA yang dilayani, jadi bukan proxy terbuka.
import { config } from './config.js';
import { cached, fetchOnceMore, MagmaError } from './magma.js';
import { limiter } from './limit.js';

const ORIGIN = new URL(config.baseUrl).origin;
const CCTV_BASE = `${ORIGIN}/outpost-hub/visual-images/render/`;
const CCTV_FILE = /^[\w-]{5,80}\.(?:jpg|jpeg|png)$/i;
const SCNL = /^[A-Z0-9]{2,6}_[A-Z0-9]{2,4}_[A-Z0-9]{1,3}_[A-Z0-9-]{1,3}$/i;
const HELI_TTL = 3 * 60_000; // seismogram digambar ulang tiap beberapa menit
const CCTV_TTL = 60 * 60_000; // satu alamat CCTV = satu gambar tetap
const TIMEOUT_MS = 60_000; // server gambar sumber kadang butuh puluhan detik
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_CACHE_BYTES = 60 * 1024 * 1024;
const MAX_PARALLEL = 6;

// ---------- Alamat untuk browser ----------
/** Alamat CCTV dari sumber → alamat di server kita (null bila formatnya tidak dikenal). */
export function cctvUrl(url) {
  if (!String(url || '').startsWith(CCTV_BASE)) return null;
  const file = url.slice(CCTV_BASE.length);
  return CCTV_FILE.test(file) ? `/api/media/cctv/${file}` : null;
}
export const withCameraUrls = (cams) => (cams || []).map((c) => ({ ...c, urls: (c.urls || []).map(cctvUrl).filter(Boolean) }));

const thumbs = new Map(); // scnl → alamat gambar kecil dari daftar resmi
export function withHelicorderUrls(list) {
  return (list || []).map(({ preview, ...h }) => {
    if (!SCNL.test(h.scnl || '')) return { ...h, thumb: null, full: null };
    if (preview?.url) thumbs.set(h.scnl, preview.url);
    return { ...h, thumb: `/api/media/helicorder/${h.scnl}`, full: `/api/media/helicorder/${h.scnl}?full=1` };
  });
}

// ---------- Pengambilan ----------
const images = new Map(); // kunci → { data, type, at }; urutan Map = urutan pemakaian
let cacheBytes = 0;
const inflight = new Map();
const slot = limiter(MAX_PARALLEL);

function remember(key, img) {
  const old = images.get(key);
  if (old) cacheBytes -= old.data.length;
  images.delete(key);
  images.set(key, img);
  cacheBytes += img.data.length;
  for (const [k, v] of images) {
    if (cacheBytes <= MAX_CACHE_BYTES) break;
    images.delete(k);
    cacheBytes -= v.data.length;
  }
}

async function image(key, ttl, urlOf) {
  const hit = images.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit;
  if (!inflight.has(key)) {
    inflight.set(
      key,
      slot(async () => {
        const url = await urlOf();
        if (!url || new URL(url).origin !== ORIGIN) throw new MagmaError('Alamat gambar tidak dikenal', 404);
        const res = await fetchOnceMore(url, () => ({ signal: AbortSignal.timeout(TIMEOUT_MS) }));
        const type = res.headers.get('content-type') || '';
        if (!res.ok || !type.startsWith('image/')) throw new MagmaError(`Gambar sumber HTTP ${res.status}`, res.status);
        const data = Buffer.from(await res.arrayBuffer());
        if (data.length > MAX_BYTES) throw new MagmaError('Gambar sumber terlalu besar', 502);
        const img = { data, type, at: Date.now() };
        remember(key, img);
        return img;
      }).finally(() => inflight.delete(key))
    );
  }
  return inflight.get(key);
}

export function registerMediaRoutes(app) {
  const fail = (reply) => reply.code(502).send({ error: 'Gambar sedang tidak tersedia dari sumber' });
  app.get('/api/media/cctv/:file', { schema: { params: { type: 'object', properties: { file: { type: 'string', pattern: CCTV_FILE.source, maxLength: 90 } } } } }, async (req, reply) => {
    try {
      const img = await image(`cctv:${req.params.file}`, CCTV_TTL, () => CCTV_BASE + req.params.file);
      return reply.header('Content-Type', img.type).header('Cache-Control', 'public, max-age=86400, immutable').send(img.data);
    } catch {
      return fail(reply);
    }
  });
  app.get(
    '/api/media/helicorder/:scnl',
    { schema: { params: { type: 'object', properties: { scnl: { type: 'string', pattern: SCNL.source } } }, querystring: { type: 'object', properties: { full: { type: 'integer', enum: [1] } } } } },
    async (req, reply) => {
      const { scnl } = req.params;
      const full = Boolean(req.query.full) || !thumbs.has(scnl);
      try {
        const img = await image(`heli:${scnl}:${full ? 'full' : 'thumb'}`, HELI_TTL, async () => {
          if (!full) return thumbs.get(scnl);
          const r = await cached(`/api/v2/volcano/helicorder/${scnl}/detail`, { ttl: 5 * 60_000 }); // endpoint resmi "Render"
          return r.data?.data?.preview?.url;
        });
        return reply.header('Content-Type', img.type).header('Cache-Control', 'public, max-age=180').send(img.data);
      } catch {
        return fail(reply);
      }
    }
  );
}
