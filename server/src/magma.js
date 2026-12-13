// Klien API MAGMA: login sekali (≤1×/jam), token disimpan & dipakai ulang,
// semua respons di-cache, dan kuota v2 (60/menit, 5000/hari) dijaga di sisi kita.
import { AsyncLocalStorage } from 'node:async_hooks';
import { config } from './config.js';
import { db, kvGet, kvSet } from './db.js';

const HOUR = 3600_000;
const TOKEN_KEY = 'auth:token';
const LOGIN_ATTEMPT_KEY = 'auth:last_login_attempt';
const LOGIN_RETRY_KEY = 'auth:login_retry_at'; // dari Retry-After; disimpan agar tetap dipatuhi setelah server dinyalakan ulang
const LOGIN_GAP_MS = HOUR + 60_000; // batas resmi 1 jam, ditambah 1 menit untuk selisih jam dan waktu tempuh jaringan

const DENIED_PAUSE_MS = 3600_000;
const deniedUntil = new Map(); // endpoint yang menjawab 403 → tidak dihubungi lagi sampai waktu ini
let blockedUntil = 0; // diisi dari Retry-After bila server membalas 429
const minuteWindow = [];
const inflight = new Map();
const failedAt = new Map(); // kunci cache → waktu gagal terakhir

const FETCH_TIMEOUT_MS = 60_000; // batas keras satu permintaan ke MAGMA
const USER_MAX_WAIT_MS = 20_000; // permintaan pengguna tanpa salinan tersimpan: batas menunggu satu data
const RETRY_AFTER_FAIL_MS = 30_000; // jeda percobaan ulang (permintaan pengguna) setelah gagal

/**
 * Batas kesabaran per permintaan pengguna. Di dalam konteks ini, data yang punya salinan tersimpan hanya
 * ditunggu sampai `until`; setelah itu salinan dikembalikan berlabel stale dan pembaruan tetap berjalan di
 * belakang layar. Di luar konteks (pemantau peringatan, arsip), cached() tetap menunggu data asli.
 */
const patience = new AsyncLocalStorage();
export const withDeadline = (ms, fn) => patience.run({ until: Date.now() + ms, stale: false, oldest: null }, fn);
export const inUserRequest = () => Boolean(patience.getStore());
/** Jalankan pekerjaan latar yang dipicu pengguna di luar jatah waktu permintaannya. */
export const detached = (fn) => patience.exit(fn);
/** Apakah permintaan ini sejauh ini memakai salinan lama, dan dari kapan (untuk label "Data lama"). */
export function requestFreshness() {
  const s = patience.getStore();
  return { stale: Boolean(s?.stale), oldest: s?.oldest ?? null };
}
/** Jawaban yang menggabungkan beberapa sumber: satu saja yang lama → seluruhnya diberi label lama (Ketentuan Teknis §8.4). */
export function withFreshness(meta) {
  const f = requestFreshness();
  return f.stale ? { ...meta, stale: true, fetchedAt: new Date(f.oldest).toISOString() } : meta;
}

export class MagmaError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

function utcDay() {
  return new Date().toISOString().slice(0, 10); // kuota harian reset 00:00 UTC
}

export function usageToday() {
  const row = db.prepare('SELECT count FROM api_usage WHERE day = ?').get(utcDay());
  return row ? row.count : 0;
}

const held = () => new MagmaError('Permintaan ke MAGMA sedang ditahan (kuota, token, atau jaringan)', 429);

/** Ambil satu slot kuota. Jika slot per menit penuh, antre (maks. ±65 detik) alih-alih gagal. */
async function takeQuota() {
  for (let waited = 0; ; ) {
    const now = Date.now();
    if (now < blockedUntil) throw held();
    while (minuteWindow.length && now - minuteWindow[0] > 60_000) minuteWindow.shift();
    if (minuteWindow.length < config.limits.perMinute) break;
    const wait = 60_000 - (now - minuteWindow[0]) + 50;
    if (waited + wait > 65_000) throw new MagmaError('Batas per menit tercapai (dijaga lokal)', 429);
    waited += wait;
    await new Promise((r) => setTimeout(r, wait));
  }
  if (usageToday() >= config.limits.perDay) throw new MagmaError('Batas harian tercapai (dijaga lokal)', 429);
  minuteWindow.push(Date.now());
  db.prepare(
    'INSERT INTO api_usage (day, count) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET count = count + 1'
  ).run(utcDay());
}

/** Galat sebelum sambungan terbentuk: permintaannya pasti belum sampai ke sumber. */
const NEVER_SENT = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT']);
const OFFLINE_PAUSE_MS = 60_000;

/** Retry-After berupa detik atau tanggal HTTP → milidetik; tidak terbaca → `fallback`. */
export function retryAfterMs(value, fallback = 60_000, now = Date.now()) {
  if (value == null || value === '') return fallback;
  const ms = /^\s*\d+\s*$/.test(value) ? Number(value) * 1000 : Date.parse(value) - now;
  return Number.isFinite(ms) ? Math.max(0, ms) : fallback;
}

const loginHeld = () => {
  const last = kvGet(LOGIN_ATTEMPT_KEY);
  return Boolean(last && Date.now() - last.value < LOGIN_GAP_MS) || Date.now() < (kvGet(LOGIN_RETRY_KEY)?.value || 0);
};

async function login() {
  if (Date.now() < blockedUntil) throw held();
  if (loginHeld()) {
    throw new MagmaError('Login ditahan: batas 1 kali per jam atau Retry-After dari sumber belum lewat', 429);
  }
  kvSet(LOGIN_ATTEMPT_KEY, Date.now());
  const url = new URL(config.baseUrl + '/api/login/stakeholder');
  url.searchParams.set('app_id', config.appId);
  url.searchParams.set('secret_key', config.secretKey);
  // Jangan pernah mencatat URL ini: berisi secret_key.
  let res;
  try {
    res = await fetch(url, { method: 'POST', headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  } catch (e) {
    // Jaringan server belum siap (mis. baru dinyalakan): login belum terkirim, jadi tidak dihitung ke batas 1 kali per jam.
    if (NEVER_SENT.has(e.cause?.code)) {
      db.prepare('DELETE FROM kv WHERE key = ?').run(LOGIN_ATTEMPT_KEY);
      blockedUntil = Math.max(blockedUntil, Date.now() + OFFLINE_PAUSE_MS);
    }
    throw e;
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.token) {
    const wait = retryAfterMs(res.headers.get('retry-after'), 0);
    if (wait) kvSet(LOGIN_RETRY_KEY, Date.now() + wait);
    throw new MagmaError(`Login gagal (${res.status}): ${body.message || 'tanpa pesan'}`, res.status);
  }
  kvSet(TOKEN_KEY, { token: body.token, expiredAt: body.expired_at });
  console.log(`[magma] login berhasil, token berlaku sampai ${body.expired_at}`);
  return body.token;
}

/** Permintaan bersamaan memakai satu login yang sama (batas 1 login per jam). */
let loginJob = null;
function sharedLogin() {
  loginJob ||= login().finally(() => (loginJob = null));
  return loginJob;
}
const savedToken = () => kvGet(TOKEN_KEY)?.value?.token || null;
const getToken = async () => savedToken() || sharedLogin();

const REJECTED_PAUSE_MS = 10 * 60_000;
/** Token ditolak (401). Permintaan lain mungkin sudah memperbaruinya; jangan buang token baru, dan jangan login ganda. */
async function renewToken(rejected) {
  const now = savedToken();
  if (now && now !== rejected) return now;
  if (!loginJob) {
    if (loginHeld()) {
      // Belum boleh login lagi: simpan tokennya dan berhenti membebani sumber sejenak; cache lama tetap melayani pengguna
      blockedUntil = Math.max(blockedUntil, Date.now() + REJECTED_PAUSE_MS);
      throw new MagmaError('Token MAGMA ditolak dan login berikutnya belum diizinkan (batas 1 kali per jam)', 401);
    }
    db.prepare('DELETE FROM kv WHERE key = ?').run(TOKEN_KEY);
  }
  return sharedLogin();
}

function buildUrl(path, query) {
  const url = new URL(config.baseUrl + path);
  for (const [k, v] of Object.entries(query || {})) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  return url;
}

/**
 * Sambungan ke sumber kadang gagal di percobaan pertama lalu langsung berhasil. Ulangi sekali hanya bila gagal MENYAMBUNG
 * (permintaan belum sampai ke sumber, jadi tidak menambah kuota); batas waktu dan jawaban galat tidak diulang.
 */
export async function fetchOnceMore(url, options) {
  try {
    return await fetch(url, options());
  } catch (e) {
    if (!['UND_ERR_CONNECT_TIMEOUT', 'ECONNRESET', 'ECONNREFUSED', 'ENETUNREACH', 'EAI_AGAIN', 'ETIMEDOUT', 'UND_ERR_SOCKET'].includes(e.cause?.code)) throw e;
    return fetch(url, options());
  }
}

async function rawFetch(path, { query, auth = true, accept = 'application/json' } = {}) {
  if (Date.now() < (deniedUntil.get(path) || 0)) throw new MagmaError(`MAGMA ${path} sedang dijeda karena menolak akses (403)`, 403);
  const url = buildUrl(path, query);
  const headers = { Accept: accept };
  let token = null;
  if (auth) {
    // Token dulu, baru kuota: permintaan yang gagal karena login tertahan tidak pernah dikirim, jadi tidak boleh memakan jatah
    token = await getToken();
    await takeQuota();
    headers.Authorization = `Bearer ${token}`;
  }
  const options = () => ({ headers, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  let res = await fetchOnceMore(url, options);
  if (auth && res.status === 401) {
    // Token tidak lagi valid: perbarui (tetap tunduk pada batas 1 login per jam), lalu ulangi sekali.
    headers.Authorization = `Bearer ${await renewToken(token)}`;
    await takeQuota();
    res = await fetchOnceMore(url, options);
  }
  if (res.status === 429) {
    const retry = retryAfterMs(res.headers.get('retry-after'));
    blockedUntil = Date.now() + retry;
    throw new MagmaError(`Server membatasi permintaan, coba lagi dalam ${Math.ceil(retry / 1000)} detik`, 429);
  }
  // Akses ditolak: hormati, jangan diulang. Salinan tersimpan tetap melayani pengguna dengan label "Data lama".
  if (res.status === 403) deniedUntil.set(path, Date.now() + DENIED_PAUSE_MS);
  if (!res.ok) throw new MagmaError(`MAGMA ${path} → HTTP ${res.status}`, res.status);
  if (accept.includes('json')) return res.json();
  // Halaman pemeliharaan berstatus 200 tidak boleh tersimpan sebagai dokumen CAP (salinannya berlaku berhari-hari)
  const text = await res.text();
  if (!/^\uFEFF?\s*<(\?xml|feed|alert)\b/.test(text)) throw new MagmaError(`MAGMA ${path}: jawaban bukan dokumen XML`, 502);
  return text;
}

const cacheKey = (path, query) => `api:${path}?${new URLSearchParams(Object.entries(query || {}).filter(([, v]) => v !== undefined && v !== '')).toString()}`;
/** Kapan data ini terakhir diambil dari MAGMA (ms), atau null bila belum pernah. */
export const fetchedAtOf = (path, query) => kvGet(cacheKey(path, query))?.fetchedAt ?? null;
/** Apakah data ini bisa dijawab dari cache tanpa menghubungi MAGMA. */
export function isFresh(path, { ttl, query } = {}) {
  const hit = kvGet(cacheKey(path, query));
  return Boolean(hit && Date.now() - hit.fetchedAt < ttl);
}

/**
 * Ambil data dengan cache. Mengembalikan { data, fetchedAt, stale }.
 * - Cache masih segar (umur < ttl) → langsung dikembalikan.
 * - Kalau fetch gagal dan ada cache lama → dikembalikan dengan stale=true
 *   (UI wajib memberi label "data lama", sesuai Ketentuan Teknis §8.4).
 * - Permintaan pengguna (lihat withDeadline) tidak menunggu lebih lama dari jatahnya bila ada salinan lama.
 */
export async function cached(path, { ttl, query, auth = true, accept, force = false } = {}) {
  const key = cacheKey(path, query);
  const hit = kvGet(key);
  if (!force && hit && Date.now() - hit.fetchedAt < ttl) {
    return { data: hit.value, fetchedAt: hit.fetchedAt, stale: false };
  }
  const ctx = patience.getStore();
  const note = (r) => {
    if (ctx && r.stale) {
      ctx.stale = true;
      ctx.oldest = Math.min(ctx.oldest ?? r.fetchedAt, r.fetchedAt);
    }
    return r;
  };
  const saved = hit ? { data: hit.value, fetchedAt: hit.fetchedAt, stale: true } : null;
  if (ctx && saved && Date.now() - (failedAt.get(key) || 0) < RETRY_AFTER_FAIL_MS) return note(saved);

  const p = inflight.get(key) || refresh(key, hit, path, { query, auth, accept });
  if (!ctx) return p;
  // Pembaruan tetap berjalan di belakang layar walau pengguna sudah dijawab
  const left = saved ? ctx.until - Date.now() : USER_MAX_WAIT_MS;
  if (left <= 0) return note(saved);
  let timer;
  const timeout = new Promise((resolve, reject) => {
    timer = setTimeout(() => (saved ? resolve(saved) : reject(new MagmaError('Sumber MAGMA sedang lambat menjawab', 504))), left);
  });
  p.catch(() => {}); // bila batas waktu lebih dulu tercapai, kegagalannya sudah dicatat di refresh()
  return note(await Promise.race([p, timeout]).finally(() => clearTimeout(timer)));
}

/** Ambil dari MAGMA dan simpan. Permintaan bersamaan untuk kunci yang sama memakai satu pengambilan. */
function refresh(key, hit, path, opts) {
  const p = (async () => {
    try {
      const data = await rawFetch(path, opts);
      const now = Date.now();
      kvSet(key, data, now);
      failedAt.delete(key);
      return { data, fetchedAt: now, stale: false };
    } catch (err) {
      failedAt.set(key, Date.now());
      if (hit) {
        console.warn(`[magma] ${path} gagal (${err.message}); memakai cache lama`);
        return { data: hit.value, fetchedAt: hit.fetchedAt, stale: true, error: err.message };
      }
      throw err;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, p);
  return p;
}

export function tokenStatus() {
  const saved = kvGet(TOKEN_KEY);
  return { hasToken: Boolean(saved?.value?.token), expiredAt: saved?.value?.expiredAt || null };
}
