// Kanal peringatan ntfy (open source, Apache-2.0/GPL-2.0). Server mengirim ke "topik" acak milik pengguna; siapa pun
// yang tahu nama topiknya bisa membacanya, jadi topik diperlakukan seperti kata sandi: acak, panjang, tidak pernah dicatat.
// NTFY_BASE_URL bisa diarahkan ke server ntfy sendiri tanpa mengubah kode.
import crypto from 'node:crypto';
import { config } from './config.js';
import { noteSource } from './external.js';
import { retryAfterMs } from './magma.js';

const MAX_MESSAGE_BYTES = 3800; // di atas 4.096 byte ntfy mengubah pesan menjadi lampiran
const MAX_TITLE_CHARS = 200;
const TIMEOUT_MS = 20_000;
/** Tingkat keparahan kita (1–4) → prioritas ntfy (1–5) dan emoji. */
const PRIORITY = { 1: 2, 2: 3, 3: 4, 4: 5 };
const SEVERITY_TAG = { 1: 'large_blue_circle', 2: 'yellow_circle', 3: 'orange_circle', 4: 'red_circle' };
const KIND_TAG = { status: 'volcano', radius: 'volcano', eruption: 'volcano', vona: 'airplane', earthquake: 'wavy_dash', usgs: 'wavy_dash', ground: 'mountain', simulation: 'test_tube', test: 'bell' };

export const ntfyEnabled = () => Boolean(config.ntfy.baseUrl);
export const newTopic = () => `geosentinel-${crypto.randomBytes(18).toString('base64url')}`;
/** Alamat berlangganan: halaman web ntfy dan tautan yang membuka aplikasi ntfy di Android. */
export function subscription(topic) {
  if (!topic || !ntfyEnabled()) return null;
  const u = new URL(config.ntfy.baseUrl);
  return { topic, server: u.host, web: `${config.ntfy.baseUrl}/${topic}`, app: `ntfy://${u.host}/${topic}?display=GEO-SENTINEL${u.protocol === 'http:' ? '&secure=false' : ''}` };
}

function clipBytes(text, max) {
  if (Buffer.byteLength(text) <= max) return text;
  let s = text;
  while (Buffer.byteLength(s) > max - 4) s = s.slice(0, Math.floor(s.length * 0.95));
  return `${s.replace(/\s+\S*$/, '')}…`;
}

/** Susun pesan ntfy dari satu peringatan. `note` = catatan sumber yang tidak boleh ikut terpotong. */
export function buildMessage(topic, alert, severityLabel, note) {
  const sev = alert.severity || 1;
  const why = alert.reasons?.length ? `\n\nMengapa Anda menerima ini: ${alert.reasons.join('; ')}.` : '';
  const tail = `${why}\n\n${note}`;
  const actions = [alert.url && { action: 'view', label: alert.urlLabel || 'Detail resmi MAGMA', url: alert.url }, alert.summary && { action: 'view', label: 'Ringkasan lokasi', url: alert.summary }].filter(Boolean);
  return {
    topic,
    title: `[${severityLabel}] ${alert.title}`.slice(0, MAX_TITLE_CHARS),
    message: clipBytes(alert.body, MAX_MESSAGE_BYTES - Buffer.byteLength(tail)) + tail,
    priority: PRIORITY[sev] || 3,
    tags: [SEVERITY_TAG[sev], KIND_TAG[alert.kind]].filter(Boolean),
    ...(alert.link ? { click: config.publicUrl + alert.link } : {}),
    ...(actions.length ? { actions } : {}),
  };
}

/** Kirim satu pesan. Galat tidak pernah memuat nama topik. */
export async function publish(message) {
  try {
    await post(message);
    noteSource('ntfy');
  } catch (e) {
    noteSource('ntfy', e);
    throw e;
  }
}
async function post(message) {
  const res = await fetch(`${config.ntfy.baseUrl}/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(config.ntfy.token ? { Authorization: `Bearer ${config.ntfy.token}` } : {}) },
    body: JSON.stringify(message),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.ok) return;
  const e = new Error(`ntfy HTTP ${res.status}`);
  e.code = res.status;
  e.retryAfterMs = retryAfterMs(res.headers.get('retry-after'), 0);
  throw e;
}
