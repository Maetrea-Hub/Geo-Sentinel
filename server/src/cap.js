// Common Alerting Protocol (CAP 1.2) dari MAGMA Indonesia: feed Atom + dokumen CAP VEN (letusan) dan VONA (abu vulkanik).
// Endpoint publik (tanpa token) tetap diambil dari server, di-cache, dan di-throttle.
// Parser XML sengaja kecil dan tanpa dependensi karena struktur CAP sederhana dan tetap.
import { cached, isFresh, inUserRequest } from './magma.js';
import { distanceKm, pointInPolygon } from './geo.js';

const FEED_TTL = 60_000; // feed MAGMA di-cache 30 dtk di sumber; kita cek tiap menit
const DOC_TTL = 7 * 24 * 3600_000; // dokumen CAP immutable

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOTICE = /^\d{4}[A-Z]{2,4}\d{1,6}$/;

// ---------- Parser XML minimal ----------
function decode(s) {
  return String(s ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}
const blocks = (xml, name) => [...String(xml).matchAll(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'g'))].map((m) => m[1]);
const tag = (xml, name) => {
  const b = blocks(xml, name)[0];
  return b == null ? null : decode(b);
};

const inIndonesia = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && lat >= -12 && lat <= 8 && lng >= 94 && lng <= 142;

function parsePolygon(text) {
  const pts = decode(text)
    .split(/\s+/)
    .map((p) => p.split(',').map(Number))
    .filter(([la, ln]) => inIndonesia(la, ln));
  return pts.length >= 3 ? pts : null;
}
function parseCircle(text) {
  const m = decode(text).match(/^(-?[\d.]+),(-?[\d.]+)\s+([\d.]+)$/);
  if (!m) return null;
  const [lat, lng, km] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return inIndonesia(lat, lng) && km > 0 && km <= 500 ? { lat, lng, km } : null;
}

/** Ubah dokumen CAP 1.2 menjadi objek. */
export function parseCap(xml) {
  const info = blocks(xml, 'info')[0] || '';
  const parameters = {};
  for (const p of blocks(info, 'parameter')) parameters[tag(p, 'valueName')] = tag(p, 'value');
  const areas = blocks(info, 'area').map((a) => {
    const geocode = {};
    for (const g of blocks(a, 'geocode')) geocode[tag(g, 'valueName')] = tag(g, 'value');
    return {
      desc: tag(a, 'areaDesc'),
      polygons: blocks(a, 'polygon').map(parsePolygon).filter(Boolean),
      circles: blocks(a, 'circle').map(parseCircle).filter(Boolean),
      geocode,
    };
  });
  return {
    identifier: tag(xml, 'identifier'),
    sent: tag(xml, 'sent'),
    status: tag(xml, 'status'),
    msgType: tag(xml, 'msgType'),
    event: tag(info, 'event'),
    urgency: tag(info, 'urgency'),
    severity: tag(info, 'severity'),
    certainty: tag(info, 'certainty'),
    effective: tag(info, 'effective'),
    expires: tag(info, 'expires'),
    senderName: tag(info, 'senderName'),
    headline: tag(info, 'headline'),
    description: tag(info, 'description'),
    instruction: tag(info, 'instruction'),
    web: tag(info, 'web'),
    parameters,
    areas,
    smithsonianId: Number(areas.find((a) => a.geocode.smithsonian)?.geocode.smithsonian) || null,
  };
}

/** Ubah feed Atom CAP MAGMA menjadi daftar entri {kind, id, title, updated, link, summary}. */
export function parseFeed(xml) {
  return blocks(xml, 'entry')
    .map((e) => {
      const urn = tag(e, 'id') || '';
      const m = urn.match(/^urn:magma:(ven|vona):(.+)$/);
      if (!m) return null;
      const id = m[2];
      if ((m[1] === 'ven' && !UUID.test(id)) || (m[1] === 'vona' && !NOTICE.test(id))) return null;
      return {
        kind: m[1],
        id,
        title: tag(e, 'title'),
        updated: tag(e, 'updated'),
        link: (e.match(/<link[^>]*href="([^"]+)"/) || [])[1] || null,
        summary: tag(e, 'summary'),
      };
    })
    .filter(Boolean);
}

// ---------- Pengambilan ----------
export async function fetchFeed() {
  const r = await cached('/api/public/cap/feed', { ttl: FEED_TTL, auth: false, accept: 'application/atom+xml' });
  return { entries: parseFeed(r.data), fetchedAt: new Date(r.fetchedAt).toISOString(), stale: r.stale };
}

let lastDocCall = 0;
const parsedDocs = new Map(); // dokumen tidak pernah berubah: hasil parse dipakai ulang (analisis titik membaca puluhan dokumen)
export async function getCapDoc(kind, id) {
  const memoKey = `${kind}/${id}`;
  if (parsedDocs.has(memoKey)) return parsedDocs.get(memoKey);
  if (kind === 'ven' && !UUID.test(id)) throw new Error('ID VEN tidak valid');
  if (kind === 'vona' && !NOTICE.test(id)) throw new Error('Nomor VONA tidak valid');
  const path = `/api/public/cap/${kind}/${id}`;
  if (!isFresh(path, { ttl: DOC_TTL })) {
    // jeda kecil antar-dokumen agar ramah ke server sumber (hanya bila benar-benar mengambil dari sana)
    const wait = lastDocCall + 250 - Date.now();
    lastDocCall = Math.max(Date.now(), lastDocCall + 250);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  }
  const r = await cached(path, { ttl: DOC_TTL, auth: false, accept: 'application/xml' });
  const doc = { kind, id, ...parseCap(r.data) };
  if (parsedDocs.size > 500) parsedDocs.clear();
  parsedDocs.set(memoKey, doc);
  return doc;
}

/** VONA terbaru untuk satu gunung (berdasarkan Smithsonian ID), dalam format CAP. */
export async function getLatestVonaCap(smithsonianId) {
  if (!Number.isInteger(smithsonianId)) return null;
  const r = await cached(`/api/public/cap/vona/latest/${smithsonianId}`, { ttl: 30_000, auth: false, accept: 'application/xml' });
  const doc = parseCap(r.data);
  return doc.identifier ? { kind: 'vona', id: doc.identifier, ...doc } : null;
}

// ---------- Geometri area ----------
/** Apakah titik berada di dalam salah satu area CAP (poligon atau lingkaran)? */
export function capContains(doc, lat, lng) {
  for (const a of doc?.areas || []) {
    if (a.polygons.some((poly) => pointInPolygon(lat, lng, poly))) return true;
    if (a.circles.some((c) => distanceKm(lat, lng, c.lat, c.lng) <= c.km)) return true;
  }
  return false;
}

/** Titik pusat area (rata-rata titik poligon / pusat lingkaran). */
export function capCenter(doc) {
  const pts = [];
  for (const a of doc?.areas || []) {
    for (const poly of a.polygons) pts.push(...poly);
    for (const c of a.circles) pts.push([c.lat, c.lng]);
  }
  if (!pts.length) return null;
  return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
}

/** Masih berlaku, benar-benar peringatan (bukan latihan/uji), dan tidak dibatalkan. */
export const isActive = (doc) => (!doc.expires || Date.parse(doc.expires) > Date.now()) && (!doc.status || doc.status === 'Actual') && doc.msgType !== 'Cancel';

const DOCS_BUDGET_MS = 5_000;
const isLocal = (kind, id) => parsedDocs.has(`${kind}/${id}`) || isFresh(`/api/public/cap/${kind}/${id}`, { ttl: DOC_TTL });
/** Tunggu paling lama `ms`; pengambilannya sendiri tetap selesai di belakang layar dan tersimpan untuk permintaan berikutnya. */
async function within(ms, start) {
  if (ms <= 0) throw new Error('Jatah waktu habis');
  const job = start();
  job.catch(() => {});
  let timer;
  return Promise.race([job, new Promise((_, no) => (timer = setTimeout(no, ms, new Error('Jatah waktu habis'))))]).finally(() => clearTimeout(timer));
}

/** Area peringatan CAP yang masih berlaku (untuk lapisan peta & feed terfilter). */
export async function activeAlerts({ hours = 24 } = {}) {
  const { entries, fetchedAt, stale } = await fetchFeed();
  const since = Date.now() - hours * 3600_000;
  const recent = entries.filter((e) => !e.updated || Date.parse(e.updated) >= since);
  const docs = [];
  let failed = 0;
  // Dokumen yang belum tersimpan diambil dari sumber satu per satu; pengguna tidak boleh menunggu semuanya bila sumber lambat
  const until = inUserRequest() ? Date.now() + DOCS_BUDGET_MS : Infinity;
  for (const e of recent) {
    try {
      const d = await (until === Infinity || isLocal(e.kind, e.id) ? getCapDoc(e.kind, e.id) : within(until - Date.now(), () => getCapDoc(e.kind, e.id)));
      if (isActive(d)) docs.push(d);
    } catch {
      failed++; // dokumen gagal diambil: pemanggil perlu tahu daftarnya tidak lengkap
    }
  }
  return { alerts: docs, fetchedAt, stale, failed };
}
