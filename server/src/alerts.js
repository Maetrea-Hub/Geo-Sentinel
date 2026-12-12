// M3 Peringatan dini: poller → deteksi kejadian baru → matcher spasial → notifikasi.
import * as webpush from 'web-push';
import { config } from './config.js';
import { db, kvGet, kvSet } from './db.js';
import { distanceKm, bearingDeg, compassToDeg, angleDiff, sectorReachKm, compassName } from './geo.js';
import { fetchFeed, getCapDoc, capContains, isActive as capActive } from './cap.js';
import { getVolcanoes, getVolcano, getRecentEruptions, getEarthquakes, getGroundMovements, myLocation } from './services.js';
import { countRange, todayWib, ashHeight } from './history.js';
import { ntfyEnabled, buildMessage, publish } from './ntfy.js';
import { getUsgsQuakes, usgsEnabled } from './usgs.js';
import { rainEnabled } from './rain.js';
import { sourceHealth } from './external.js';
import { sameRegency } from './regions.js';

const DISCLAIMER = 'Sumber: MAGMA Indonesia, PVMBG. GEO-SENTINEL bukan kanal peringatan resmi PVMBG.';
// Pesan tiruan tidak boleh mengatasnamakan PVMBG
const SOURCE_NOTE = {
  simulation: 'Data simulasi buatan GEO-SENTINEL, bukan dari MAGMA Indonesia atau PVMBG.',
  test: 'Pesan uji GEO-SENTINEL, tidak memuat informasi kebencanaan.',
  usgs: 'Sumber: U.S. Geological Survey (USGS), data awal, bukan data PVMBG; angkanya bisa berbeda dari BMKG dan PVMBG. Untuk informasi resmi gempa dan tsunami, ikuti BMKG. GEO-SENTINEL bukan kanal peringatan resmi.',
};
const sourceNote = (kind) => SOURCE_NOTE[kind] || DISCLAIMER;
const pushEnabled = Boolean(config.vapid.publicKey && config.vapid.privateKey);
if (pushEnabled) webpush.setVapidDetails(config.vapid.subject, config.vapid.publicKey, config.vapid.privateKey);

// Geofence: tiap titik punya radius (km) dan jenis bahaya yang dipantau.
// Gempa berpotensi tsunami tetap diteruskan sampai 300 km karena dampaknya menjangkau pesisir jauh.
const TSUNAMI_MIN_RANGE = 300;
const kindsOf = (p) => new Set(String(p.kinds || 'volcano,earthquake,tsunami,ground').split(','));
const radiusOf = (p) => Number(p.radius_km) || 25;

function allPoints() {
  return db
    .prepare(
      'SELECT p.id, p.user_id, p.label, p.lat, p.lng, p.radius_km, p.kinds, u.ntfy_topic, u.push_subscription FROM points p JOIN users u ON u.id = p.user_id'
    )
    .all();
}

function markSeen(key) {
  const r = db.prepare('INSERT OR IGNORE INTO seen_events (key, seen_at) VALUES (?, ?)').run(key, Date.now());
  return r.changes > 0; // true = baru pertama kali dilihat
}
const isSeen = (key) => Boolean(db.prepare('SELECT 1 FROM seen_events WHERE key = ?').get(key));
/** Kabupaten/kota titik (untuk kejadian yang koordinatnya tidak dicantumkan sumber), atau null. */
const regencyOf = (p) => myLocation(p.lat, p.lng).then((r) => r.data?.kab_kota || null, () => null);

async function krbInfo(p) {
  try {
    const { data } = await myLocation(p.lat, p.lng);
    if (data?.volcano)
      return { level: Number(data.volcano.indga) || 0, volcano: data.volcano.namobj, text: `berada di KRB ${['', 'I', 'II', 'III'][data.volcano.indga] || data.volcano.indga} ${data.volcano.namobj}` };
    return { level: 0, volcano: null, text: 'tidak berada di KRB gunung api mana pun' };
  } catch {
    return null;
  }
}
const sameVolcano = (a, b) => {
  const n = (x) => String(x || '').toUpperCase().replace(/[^A-Z]/g, '');
  return Boolean(a && b) && (n(a).includes(n(b)) || n(b).includes(n(a)));
};

// ---------- Tingkat keparahan & isi pesan ----------
/**
 * 4 Kritis · 3 Tinggi · 2 Sedang · 1 Info. Dihitung dari dampak ke titik, bukan dari jenis kejadian saja.
 * Namanya sengaja berbeda dari tingkat aktivitas resmi (Normal/Waspada/Siaga/Awas) agar tidak tertukar.
 */
export const SEVERITY = {
  4: { label: 'KRITIS', icon: '🔴' },
  3: { label: 'TINGGI', icon: '🟠' },
  2: { label: 'SEDANG', icon: '🟡' },
  1: { label: 'INFO', icon: '🔵' },
};
/** Naikkan tingkat (tidak pernah menurunkan) dan catat alasannya. */
function rate(a, sev, reason) {
  a.severity = Math.max(a.severity || 1, sev);
  if (reason) (a.reasons ||= []).push(reason);
  return a;
}
/** Arti level resmi (diparafrase dari halaman Tingkat Aktivitas MAGMA, Permen ESDM 15/2011); sama dengan web/src/Explain.jsx. */
const LEVEL_MEANING = {
  1: 'masyarakat dapat beraktivitas seperti biasa; pada gunung tertentu ada ancaman gas di sekitar kawah.',
  2: 'masyarakat tetap beraktivitas dengan meningkatkan kewaspadaan dan tidak mendekati kawah.',
  3: 'masyarakat tidak beraktivitas di wilayah yang terancam dan mulai bersiap mengungsi sambil menunggu perintah pemerintah daerah.',
  4: 'masyarakat di wilayah terancam segera mengungsi berdasarkan perintah pemerintah daerah setempat.',
};
/** Butir pertama rekomendasi resmi (tanpa HTML), dipotong rapi. */
function firstRecommendation(text) {
  if (!text) return null;
  const t = String(text).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/^\s*Rekomendasi\s*:?\s*/i, '').trim();
  const first = t.split(/\n+|\s(?=\d+\.\s)/).map((x) => x.trim()).filter(Boolean)[0] || '';
  return clip(first.replace(/^\d+\.\s*/, ''), 220) || null;
}
/** Tautan ringkasan situasi siap cetak untuk titik. */
const summaryUrl = (p) => `${config.publicUrl}/#/ringkasan?${new URLSearchParams({ lat: String(p.lat), lng: String(p.lng), label: p.label, point: String(p.id) })}`;

function fmtKm(n) {
  return n.toLocaleString('id-ID', { maximumFractionDigits: 1 });
}

const TZ = { '+07:00': 'WIB', '+08:00': 'WITA', '+09:00': 'WIT' };
/** "2026-12-11T12:01:00+09:00" → "2026-12-11 12:01 WIT" (waktu lokal sesuai dokumen CAP). */
function capTime(iso) {
  const m = String(iso || '').match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?([+-]\d{2}:\d{2}|Z)?$/);
  if (!m) return iso || '-';
  if (m[3] === 'Z' || !m[3]) {
    // Waktu UTC (mis. dari simulasi) ditampilkan dalam WIB
    const t = new Date(Date.parse(iso) + 7 * 3600_000).toISOString();
    return `${t.slice(0, 10)} ${t.slice(11, 16)} WIB`;
  }
  return `${m[1]} ${m[2]} ${TZ[m[3]] || m[3]}`;
}
const clip = (t, n) => (t && t.length > n ? `${t.slice(0, n).replace(/\s+\S*$/, '')}…` : t || '');

const toNtfy = (topic, alert) => publish(buildMessage(topic, alert, SEVERITY[alert.severity || 1].label, sourceNote(alert.kind)));

/** Kirim Web Push. Langganan yang sudah tidak berlaku (404/410) otomatis dihapus. */
async function toPush(userId, subscription, alert) {
  try {
    await webpush.sendNotification(
      JSON.parse(subscription),
      JSON.stringify({
        title: (alert.severity || 1) >= 3 && alert.kind !== 'simulation' ? `[${SEVERITY[alert.severity].label}] ${alert.title}` : alert.title,
        body: clip(alert.body.replace(/\s+/g, ' '), 320),
        note: sourceNote(alert.kind),
        url: alert.link || '/#/peringatan',
        tag: `gs-${alert.kind}`,
      }),
      { TTL: 6 * 3600, urgency: (alert.severity || 1) >= 3 && alert.kind !== 'test' ? 'high' : 'normal' }
    );
    return true;
  } catch (e) {
    if (e.statusCode === 404 || e.statusCode === 410) db.prepare('UPDATE users SET push_subscription = NULL WHERE id = ?').run(userId);
    throw e;
  }
}

// ---------- Pengiriman dengan percobaan ulang ----------
const RETRY_DELAYS = [5_000, 30_000];
/** Galat yang tidak akan sembuh dengan mengulang: langganan mati, akses ditolak, pesan tidak sah. */
const isPermanent = (e) => [400, 401, 403, 404, 410, 413].includes(e.statusCode || e.code);

/** Coba kirim; bila gagal sementara, ulangi di belakang layar tanpa menahan peringatan lain. */
async function sendVia(channel, rowId, delivered, send, n = 0) {
  try {
    await send();
    delivered[channel] = 'ok';
  } catch (e) {
    delivered[channel] = `gagal: ${e.statusCode || e.message}`;
    console.warn(`[${channel}] gagal kirim (percobaan ${n + 1}):`, e.statusCode || e.message);
    if (n < RETRY_DELAYS.length && !isPermanent(e)) {
      const again = () => sendVia(channel, rowId, delivered, send, n + 1).catch((x) => console.warn(`[${channel}] status kirim tidak tersimpan:`, x.message));
      setTimeout(again, Math.max(RETRY_DELAYS[n], e.retryAfterMs || 0));
    }
  }
  db.prepare('UPDATE alerts SET delivered = ? WHERE id = ?').run(JSON.stringify(delivered), rowId);
}

/**
 * Simpan + kirim satu peringatan ke pemilik titik (ntfy & Web Push).
 * hold: 'held' = digabung ke ringkasan (anti-banjir), 'late' = kejadian sudah lama berlalu; keduanya hanya masuk riwayat.
 */
export async function deliver(point, alert, { hold = null } = {}) {
  const body = `${alert.body}\n\n${sourceNote(alert.kind)}`;
  if (!alert.summary && point.id) alert.summary = summaryUrl(point);
  const delivered = hold ? { [hold]: true } : {};
  const row = db
    .prepare(
      'INSERT INTO alerts (user_id, point_id, kind, title, body, source_time, url, created_at, severity, reasons, link, delivered) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(point.user_id, point.id, alert.kind, alert.title, body, alert.sourceTime || null, alert.url || null, Date.now(), alert.severity || 1, JSON.stringify(alert.reasons || []), alert.link || null, JSON.stringify(delivered));
  if (hold) return;

  const jobs = [];
  if (point.ntfy_topic && ntfyEnabled()) {
    jobs.push(sendVia('ntfy', Number(row.lastInsertRowid), delivered, () => toNtfy(point.ntfy_topic, alert)));
  }
  if (point.push_subscription && pushEnabled) {
    jobs.push(sendVia('push', Number(row.lastInsertRowid), delivered, () => toPush(point.user_id, point.push_subscription, alert)));
  }
  await Promise.all(jobs);
}

/** Notifikasi uji ke kanal milik pengguna sendiri; mengembalikan hasil per kanal. */
export async function sendTestNotification(user) {
  const alert = {
    kind: 'test',
    title: 'Uji notifikasi GEO-SENTINEL',
    severity: 1,
    reasons: ['Anda menekan "Kirim notifikasi uji"'],
    body: 'Ini pesan uji, bukan kejadian nyata. Kanal ini akan menerima peringatan dini untuk titik pantauan Anda.',
    link: '/#/peringatan',
  };
  const result = { ntfy: null, push: null };
  if (user.ntfy_topic && ntfyEnabled()) {
    try {
      await toNtfy(user.ntfy_topic, alert);
      result.ntfy = 'terkirim';
    } catch (e) {
      result.ntfy = `gagal: ${e.message}`;
    }
  }
  if (user.push_subscription && pushEnabled) {
    try {
      await toPush(user.id, user.push_subscription, alert);
      result.push = 'terkirim';
    } catch (e) {
      result.push = `gagal: ${e.statusCode || e.message}`;
    }
  }
  return result;
}

// ---------- Pembentuk pesan berbasis dampak ----------
async function volcanoAlert(p, v, kind, extra) {
  const d = distanceKm(p.lat, p.lng, v.lat, v.lng);
  const maxR = v.radii?.[0]?.km;
  const krb = await krbInfo(p);
  const inside = Boolean(maxR && d <= maxR);
  const parts = [`Titik "${p.label}" (geofence ${fmtKm(radiusOf(p))} km) berjarak ${fmtKm(d)} km dari puncak ${v.name}.`];
  // Sebelum kalimat radius: notifikasi push dipotong, jangan sampai yang tersisa hanya "di luar radius"
  const far = sectorReachKm(v, d);
  if (far) parts.push(`BELUM BISA DIPASTIKAN: rekomendasi resmi mencakup sampai ${fmtKm(far)} km ke arah atau aliran sungai tertentu; titik ini di sisi ${compassName(bearingDeg(v.lat, v.lng, p.lat, p.lng))} gunung, cocokkan arahnya.`);
  if (maxR) parts.push(inside ? `Titik ini BERADA DI DALAM radius rekomendasi ${fmtKm(maxR)} km.` : `Titik ini di luar radius rekomendasi ${fmtKm(maxR)} km (selisih ${fmtKm(d - maxR)} km).`);
  if (krb) parts.push(`Titik ini ${krb.text}.`);
  const more = [];
  if (LEVEL_MEANING[v.status]) more.push(`Arti ${v.statusLabel}: ${LEVEL_MEANING[v.status]}`);
  const rec = firstRecommendation(v.report?.recommendation);
  if (rec) more.push(`Rekomendasi resmi${v.report?.old ? ` dari laporan ${v.report.date}` : ''} (butir 1): ${rec}`);
  if (far) {
    const quotes = [...new Set(v.sectors.map((s) => s.quote))].filter((q) => !rec?.includes(q));
    if (quotes.length) more.push(`Larangan ke arah tertentu (teks resmi): ${quotes.map((q) => `“${q}”`).join(' ')}`);
  }
  const a = { kind, ...extra, body: `${extra.lead}\n${parts.join(' ')}${more.length ? `\n\n${more.join('\n')}` : ''}`, severity: 1, reasons: [] };
  const krbHere = krb?.level && sameVolcano(krb.volcano, v.name) ? krb.level : 0;
  // Konteks bersama untuk penentuan tingkat di tiap jenis kejadian
  a.ctx = { d, inside, maxR, krbHere };
  if (inside) rate(a, 4, `titik berada di dalam radius larangan resmi ${fmtKm(maxR)} km dari puncak ${v.name}`);
  return a;
}

// ---------- Detektor ----------
async function checkStatusChanges() {
  const { volcanoes, meta } = await getVolcanoes();
  noteStale(meta?.stale);
  const prev = kvGet('snap:volcano_status')?.value;
  const now = Object.fromEntries(volcanoes.map((v) => [v.code, v.status]));
  kvSet('snap:volcano_status', now);
  const prevR = kvGet('snap:volcano_radius')?.value;
  const nowR = Object.fromEntries(volcanoes.map((v) => [v.code, v.radii[0]?.km ?? null]));
  kvSet('snap:volcano_radius', nowR);
  const out = [];
  if (prev) {
    for (const v of volcanoes) if (prev[v.code] !== undefined && prev[v.code] !== v.status) out.push({ type: 'status', v, from: prev[v.code] });
  }
  if (prevR) {
    for (const v of volcanoes) {
      if (prevR[v.code] !== undefined && prevR[v.code] !== nowR[v.code] && nowR[v.code] != null) out.push({ type: 'radius', v, fromKm: prevR[v.code] });
    }
  }
  return out;
}

async function checkNewEvents(fetcher, type, keyPrefix) {
  const { events, meta } = await fetcher();
  noteStale(meta?.stale);
  const firstRun = !kvGet(`init:${keyPrefix}`);
  // Letusan yang dokumen CAP-nya sedang dicoba ulang ditunda dulu, agar pesannya tetap memuat area resmi
  const fresh = events.filter((e) => !waitingForCap(`${keyPrefix}:${e.id}`) && markSeen(`${keyPrefix}:${e.id}`));
  if (firstRun) {
    kvSet(`init:${keyPrefix}`, true);
    return []; // jangan banjiri pengguna dengan kejadian lama saat server pertama kali jalan
  }
  return fresh.map((e) => ({ type, e }));
}

/** Gempa USGS yang baru muncul di feed. Revisi (termasuk yang berganti id) tidak dianggap gempa baru. */
async function checkUsgs() {
  const { events, meta } = await getUsgsQuakes();
  noteStale(meta?.stale);
  const firstRun = !kvGet('init:usgs');
  const fresh = events.filter((e) => {
    const known = e.ids.some((id) => isSeen(`usgs:${id}`));
    for (const id of e.ids) markSeen(`usgs:${id}`);
    return !known;
  });
  if (firstRun) {
    kvSet('init:usgs', true);
    return [];
  }
  return fresh.map((e) => ({ type: 'usgs', e }));
}

/** Tambahkan konteks dokumen CAP: area resmi, arahan, dan masa berlaku. */
function withCap(a, cap, p, inCap, areaName = 'area peringatan resmi (CAP)') {
  if (!cap) return a;
  if (inCap) {
    rate(a, a.kind === 'vona' ? 3 : 4, `titik berada di dalam ${areaName}`);
    a.title = `DI DALAM AREA — ${a.title}`;
    const desc = cap.areas?.[0]?.desc;
    a.body = `Titik "${p.label}" berada DI DALAM ${areaName}${desc ? ` ${desc}` : ''}.\n${a.body}`;
  }
  if (cap.instruction) a.body += `\n\nArahan resmi: ${clip(cap.instruction, 600)}`;
  if (cap.expires) a.body += `\nBerlaku hingga ${capTime(cap.expires)}.`;
  return a;
}

export async function buildAlertsFor(p, ev) {
  const kinds = kindsOf(p);
  const R = radiusOf(p);
  if (ev.type === 'radius') {
    const v = ev.v;
    if (!kinds.has('volcano')) return null;
    const d = distanceKm(p.lat, p.lng, v.lat, v.lng);
    const newKm = v.radii[0].km;
    if (d > Math.max(R, newKm, ev.fromKm || 0)) return null;
    const a = await volcanoAlert(p, v, 'radius', {
      title: `Radius rekomendasi ${v.name} berubah: ${ev.fromKm ?? '-'} → ${newKm} km`,
      lead: `Laporan aktivitas ${v.name} (${v.report?.date || '-'}) mencantumkan radius rekomendasi ${newKm} km (sebelumnya ${ev.fromKm ?? 'tidak tercantum'}).`,
      sourceTime: v.report?.date,
      url: v.report?.url,
      link: `/#/gunung/${v.code}`,
    });
    return rate(a, 2, `radius rekomendasi ${v.name} berubah dan gunung ini ${fmtKm(a.ctx.d)} km dari titik`);
  }
  if (ev.type === 'status') {
    const v = ev.v;
    if (!kinds.has('volcano')) return null;
    const d0 = distanceKm(p.lat, p.lng, v.lat, v.lng);
    if (d0 > R && !(v.radii[0] && d0 <= v.radii[0].km)) return null;
    const dir = v.status > ev.from ? 'NAIK' : 'TURUN';
    const a = await volcanoAlert(p, v, 'status', {
      title: `Status ${v.name} ${dir}: ${v.statusLabel}`,
      lead: `Tingkat aktivitas ${v.name} berubah menjadi ${v.statusLabel} (berlaku ${v.statusSince || '-'}).`,
      sourceTime: v.statusSince,
      url: v.report?.url,
      link: `/#/gunung/${v.code}`,
    });
    if (v.status > ev.from) return rate(a, v.status >= 3 ? 3 : 2, `status ${v.name} naik ke ${v.statusLabel}; gunung berada ${fmtKm(a.ctx.d)} km dari titik`);
    return rate(a, 1, `status ${v.name} turun ke ${v.statusLabel}`);
  }
  if (ev.type === 'eruption') {
    const e = ev.e;
    if (!kinds.has('volcano')) return null;
    // Area peringatan resmi (CAP) menjangkau titik walau di luar radius geofence.
    // Area yang sudah berakhir (mis. terbaca setelah server lama mati) tidak lagi dinyatakan "di dalam area".
    const inCap = ev.cap && capActive(ev.cap) ? capContains(ev.cap, p.lat, p.lng) : false;
    if (!inCap && distanceKm(p.lat, p.lng, e.lat, e.lng) > R) return null;
    const { volcanoes } = await getVolcanoes();
    const v = volcanoes.find((x) => x.code === e.code) || { name: e.name, lat: e.lat, lng: e.lng, radii: [] };
    const a = await volcanoAlert(p, v, 'eruption', {
      title: `Erupsi ${e.name} — ${e.localTime}`,
      link: `/#/gunung/${e.code}`,
      lead: `Terjadi erupsi ${e.name} (${e.level}) pada ${e.localTime}.`,
      sourceTime: e.time,
      url: ev.cap?.web || e.url,
    });
    a.meta = { ashM: ashHeight(e.visual) || 0 };
    if (a.ctx.krbHere >= 2) rate(a, 3, `titik berada di KRB ${['', 'I', 'II', 'III'][a.ctx.krbHere]} ${v.name}`);
    if (a.ctx.d <= R) rate(a, 2, `letusan terjadi ${fmtKm(a.ctx.d)} km dari titik, di dalam geofence ${fmtKm(R)} km`);
    return withCap(a, ev.cap, p, inCap);
  }
  if (ev.type === 'vona') {
    const { v, cap } = ev;
    if (!kinds.has('volcano')) return null;
    const d = distanceKm(p.lat, p.lng, v.lat, v.lng);
    const inCap = capActive(cap) && capContains(cap, p.lat, p.lng);
    if (!inCap && d > R) return null;
    const P = cap.parameters || {};
    const color = P.aviation_color_code || '-';
    const prev = P.previous_color_code;
    const dirName = P.ash_direction;
    const dirDeg = compassToDeg(dirName);
    const downwind = dirDeg != null && d > 0.5 && angleDiff(bearingDeg(v.lat, v.lng, p.lat, p.lng), dirDeg) <= 45;
    const ash = Number(P.ash_height_m) > 0 ? `Kolom abu ±${Number(P.ash_height_m).toLocaleString('id-ID')} m di atas puncak` : 'Tinggi kolom abu tidak teramati';
    const a = await volcanoAlert(p, v, 'vona', {
      title: `VONA ${v.name}: kode ${color}${prev && prev !== color ? ` (sebelumnya ${prev})` : ''}`,
      lead: `Volcano Observatory Notice for Aviation ${cap.identifier} (${capTime(cap.sent)}). ${ash}${dirName ? `, arah sebaran ${dirName.toLowerCase()}` : ''}.`,
      sourceTime: cap.sent,
      url: cap.web,
      link: `/#/gunung/${v.code}`,
    });
    if (downwind) {
      a.body += `\nTitik "${p.label}" berada SEARAH dengan arah sebaran abu yang dilaporkan (${dirName.toLowerCase()}). Ini berdasarkan arah dalam laporan, bukan prakiraan.`;
      rate(a, 3, `titik searah dengan arah sebaran abu yang dilaporkan (${dirName.toLowerCase()})`);
    }
    if (d <= R) rate(a, 2, `gunung berada ${fmtKm(d)} km dari titik, di dalam geofence ${fmtKm(R)} km`);
    a.meta = { color, ashM: Number(P.ash_height_m) || 0 };
    return withCap(a, cap, p, inCap, 'area VONA');
  }
  if (ev.type === 'earthquake') {
    const e = ev.e;
    if (e.lat == null) return null;
    const d = distanceKm(p.lat, p.lng, e.lat, e.lng);
    const tsunamiHit = e.tsunamiPotential && kinds.has('tsunami') && d <= Math.max(R, TSUNAMI_MIN_RANGE);
    const quakeHit = kinds.has('earthquake') && d <= R;
    if (!tsunamiHit && !quakeHit) return null;
    const a = {
      severity: 1,
      reasons: [],
      kind: 'earthquake',
      title: `Gempa M${e.magnitude} — ${e.location}`,
      body:
        `Gempa M${e.magnitude}, kedalaman ${e.depthKm} km, ${e.nearestCity}, pada ${e.time} ${e.timeZone}.` +
        `${e.tsunamiPotential ? ' Dinyatakan BERPOTENSI TSUNAMI pada sumber.' : ''}\n` +
        `Titik "${p.label}" berjarak ${fmtKm(d)} km dari episentrum.`,
      sourceTime: e.time,
      url: e.url,
    };
    if (tsunamiHit && d <= R) rate(a, 4, `gempa dinyatakan berpotensi tsunami; titik ${fmtKm(d)} km dari episentrum, di dalam geofence`);
    else if (tsunamiHit) rate(a, 3, `gempa berpotensi tsunami dalam jangkauan ${TSUNAMI_MIN_RANGE} km`);
    if (quakeHit && e.magnitude >= 6 && d <= 100) rate(a, 3, `gempa M${e.magnitude} terjadi ${fmtKm(d)} km dari titik`);
    if (quakeHit) rate(a, 2, `episentrum ${fmtKm(d)} km dari titik, di dalam geofence ${fmtKm(R)} km`);
    return a;
  }
  if (ev.type === 'usgs') {
    const e = ev.e;
    if (!kinds.has('earthquake')) return null;
    const d = distanceKm(p.lat, p.lng, e.lat, e.lng);
    if (d > R) return null;
    const mag = e.magnitude.toLocaleString('id-ID', { minimumFractionDigits: 1 });
    const a = {
      severity: 1,
      reasons: [],
      kind: 'usgs',
      title: `Gempa M${mag} (USGS, data awal) — ${e.place}`,
      body: `Gempa M${mag}, kedalaman ${e.depthKm ?? '-'} km, ${e.place}, pada ${capTime(e.time)}.\nTitik "${p.label}" berjarak ${fmtKm(d)} km dari episentrum.`,
      sourceTime: e.time,
      url: e.url,
      urlLabel: 'Halaman USGS',
    };
    if (e.magnitude >= 6 && d <= 100) rate(a, 3, `gempa M${mag} terjadi ${fmtKm(d)} km dari titik`);
    return rate(a, 2, `episentrum ${fmtKm(d)} km dari titik, di dalam geofence ${fmtKm(R)} km`);
  }
  if (ev.type === 'ground') {
    const e = ev.e;
    if (!kinds.has('ground') || e.kind === 'relokasi') return null; // kajian lahan relokasi bukan kejadian longsor
    const located = e.lat != null;
    const d = located ? distanceKm(p.lat, p.lng, e.lat, e.lng) : null;
    if (located ? d > R : !sameRegency(e.regency, await regencyOf(p))) return null;
    const a = {
      severity: 1,
      reasons: [],
      kind: 'ground',
      title: `Laporan gerakan tanah: ${e.regency}`,
      body: `${e.title}.\nTanggal laporan: ${e.time} ${e.timeZone}; kejadiannya bisa beberapa hari atau minggu sebelumnya.\n${located ? `Titik "${p.label}" berjarak ${fmtKm(d)} km dari lokasi yang dilaporkan.` : `Lokasi yang dilaporkan berada di kabupaten/kota yang sama dengan titik "${p.label}". Sumber tidak mencantumkan lokasi tepatnya, jadi jaraknya tidak diketahui.`}`,
      sourceTime: e.time,
      url: e.url,
    };
    if (!located) return rate(a, 2, `laporan gerakan tanah di ${e.regency}, kabupaten/kota yang sama dengan titik`);
    if (d <= 5) return rate(a, 3, `lokasi gerakan tanah yang dilaporkan hanya ${fmtKm(d)} km dari titik`);
    return rate(a, 2, `lokasi yang dilaporkan ${fmtKm(d)} km dari titik, di dalam geofence ${fmtKm(R)} km`);
  }
  return null;
}

/** Eruption dari CAP: bentuk sama dengan VEN v2 agar matcher & pesan seragam. */
function venFromCap(cap, v) {
  return { id: cap.identifier, code: v.code, name: v.name, lat: v.lat, lng: v.lng, time: cap.sent, localTime: capTime(cap.sent), level: cap.parameters?.alert_level || v.statusLabel, url: cap.web };
}

/**
 * Detektor feed CAP (sumber utama letusan & VONA). Kunci `ven:<uuid>` dipakai bersama detektor VEN v2,
 * sehingga satu letusan tidak dikirim dua kali.
 */
const CAP_WAIT_MS = 5 * 60_000;
const capSince = new Map(); // kunci kejadian → pertama kali dokumennya gagal/belum sempat diambil
const waitingForCap = (key) => capSince.has(key) && Date.now() - capSince.get(key) < CAP_WAIT_MS;

async function checkCapFeed() {
  const { entries, stale } = await fetchFeed();
  noteStale(stale);
  const keyOf = (e) => `${e.kind}:${e.id}`;
  if (!kvGet('init:cap')) {
    for (const e of entries) markSeen(keyOf(e));
    kvSet('init:cap', true);
    return [];
  }
  for (const k of capSince.keys()) if (isSeen(k)) capSince.delete(k);
  const fresh = entries.filter((e) => !isSeen(keyOf(e)));
  if (!fresh.length) return [];
  const { volcanoes } = await getVolcanoes();
  const out = [];
  // Kejadian baru ditandai "terlihat" hanya setelah dokumennya terbaca; yang gagal dicoba lagi pada putaran berikutnya
  for (const e of fresh) if (!capSince.has(keyOf(e))) capSince.set(keyOf(e), Date.now());
  let failures = 0;
  for (const e of fresh) {
    if (failures >= 2) break; // sumber sedang bermasalah: jangan menahan pemeriksaan lain
    try {
      const cap = await getCapDoc(e.kind, e.id);
      capSince.delete(keyOf(e));
      if (!markSeen(keyOf(e))) continue;
      // Nama di headline lebih tepat (beberapa gunung berbagi Smithsonian ID), lalu Smithsonian ID.
      const v =
        volcanoes.find((x) => cap.headline?.startsWith(`${x.name} `)) || volcanoes.find((x) => x.smithsonianId === cap.smithsonianId);
      if (!v) continue;
      out.push(e.kind === 'ven' ? { type: 'eruption', e: venFromCap(cap, v), cap } : { type: 'vona', v, cap });
    } catch (err) {
      failures++;
      console.warn('[cap]', err.message);
    }
  }
  return out;
}

// ---------- Anti-banjir: agregasi + eskalasi ----------
// Letusan & VONA dari gunung yang sama bisa terjadi belasan kali sehari (mis. Semeru, Ibu). Untuk tiap titik,
// kiriman pertama langsung dikirim; kejadian sejenis berikutnya dalam 3 jam ditahan lalu dikirim sebagai satu
// ringkasan, KECUALI ada eskalasi (tingkat naik, kode VONA naik, kolom abu ≥ 2× dan ≥ 1.000 m).
export const THROTTLE_MS = 3 * 3600_000;
const THROTTLED = new Set(['eruption', 'vona']);
const COLOR_RANK = { GREEN: 1, YELLOW: 2, ORANGE: 3, RED: 4 };
const thrGet = db.prepare('SELECT * FROM alert_throttle WHERE key = ?');
const thrPut = db.prepare(`INSERT INTO alert_throttle (key, window_start, last_sent, last_severity, last_meta, pending, pending_max_sev, pending_items)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(key) DO UPDATE SET window_start = excluded.window_start, last_sent = excluded.last_sent, last_severity = excluded.last_severity,
    last_meta = excluded.last_meta, pending = excluded.pending, pending_max_sev = excluded.pending_max_sev, pending_items = excluded.pending_items`);

const throttleKey = (p, a, ev) => `${p.id}:${ev.v?.code || ev.e?.code || 'x'}:${a.kind}`;

/** Putuskan kirim sekarang atau tahan; sekaligus memperbarui status penahan. */
export function throttleDecision(key, a, now = Date.now()) {
  const t = thrGet.get(key);
  const meta = a.meta || {};
  const sev = a.severity || 1;
  if (!t || (now - t.window_start >= THROTTLE_MS && !t.pending)) {
    thrPut.run(key, now, now, sev, JSON.stringify({ color: meta.color || null, ashMax: meta.ashM || 0 }), 0, null, '[]');
    return { send: true };
  }
  const last = JSON.parse(t.last_meta || '{}');
  const escalate =
    sev > (t.last_severity || 1) ||
    (COLOR_RANK[meta.color] || 0) > (COLOR_RANK[last.color] || 0) ||
    ((meta.ashM || 0) >= 1000 && (meta.ashM || 0) >= 2 * (last.ashMax || 0));
  if (escalate) {
    thrPut.run(key, t.window_start, now, Math.max(sev, t.last_severity || 1), JSON.stringify({ color: meta.color || last.color || null, ashMax: Math.max(meta.ashM || 0, last.ashMax || 0) }), t.pending, t.pending_max_sev, t.pending_items);
    return { send: true, escalated: true };
  }
  const items = JSON.parse(t.pending_items || '[]');
  items.push({ t: a.sourceTime || new Date(now).toISOString(), ashM: meta.ashM || 0 });
  thrPut.run(key, t.window_start, t.last_sent, t.last_severity, t.last_meta, t.pending + 1, Math.max(t.pending_max_sev || 1, sev), JSON.stringify(items.slice(-60)));
  return { send: false };
}

/** Kirim ringkasan untuk jendela penahan yang sudah 3 jam. */
export async function flushDigests(now = Date.now()) {
  const rows = db.prepare('SELECT * FROM alert_throttle WHERE pending > 0 AND window_start <= ?').all(now - THROTTLE_MS);
  if (!rows.length) return 0;
  const points = allPoints();
  const { volcanoes } = await getVolcanoes();
  let sent = 0;
  for (const t of rows) {
    const [pointId, code, kind] = t.key.split(':');
    const p = points.find((x) => String(x.id) === pointId);
    if (!p) {
      db.prepare('DELETE FROM alert_throttle WHERE key = ?').run(t.key);
      continue;
    }
    const items = JSON.parse(t.pending_items || '[]');
    const name = volcanoes.find((x) => x.code === code)?.name || code;
    const noun = kind === 'vona' ? 'VONA' : 'laporan letusan';
    const ashMax = Math.max(0, ...items.map((i) => i.ashM || 0));
    const hours = Math.max(1, Math.round((now - t.window_start) / 3600_000));
    const a = {
      kind,
      severity: t.pending_max_sev || 2,
      reasons: [`ringkasan ${noun} ${name} yang digabung agar notifikasi tidak berulang`],
      title: `Ringkasan: ${items.length} ${noun} ${name} dalam ${hours} jam terakhir`,
      body: [
        `${items.length} ${noun} lain dari ${name} tercatat setelah peringatan terakhir dikirim:`,
        ...items.slice(-8).map((i) => `• ${capTime(i.t)}${i.ashM ? ` · kolom abu ±${i.ashM.toLocaleString('id-ID')} m` : ''}`),
        items.length > 8 ? `(dan ${items.length - 8} lainnya; lihat riwayat di aplikasi)` : null,
        ashMax ? `Kolom abu tertinggi: ±${ashMax.toLocaleString('id-ID')} m di atas puncak.` : null,
        '',
        'Peringatan berulang dari gunung yang sama digabung tiap 3 jam agar tidak membanjiri notifikasi. Kejadian yang meningkat (status naik, titik masuk area resmi, kode VONA naik, kolom abu jauh lebih tinggi) tetap dikirim langsung.',
      ]
        .filter((x) => x !== null)
        .join('\n'),
      sourceTime: items.at(-1)?.t,
      link: `/#/gunung/${code}`,
    };
    await deliver(p, a);
    thrPut.run(t.key, now, now, t.last_severity, t.last_meta, 0, null, '[]');
    sent++;
  }
  return sent;
}

/** Letusan, VONA, dan gempa USGS yang baru terbaca berjam-jam kemudian (mis. server sempat mati) bukan lagi peringatan dini. */
const LATE_MS = 6 * 3600_000;
function isLate(ev, now = Date.now()) {
  const t = Date.parse(ev.type === 'eruption' || ev.type === 'usgs' ? ev.e?.time : ev.type === 'vona' ? ev.cap?.sent : '');
  return Number.isFinite(t) && now - t > LATE_MS;
}

let lastHeld = 0;
export async function dispatch(events, points = allPoints()) {
  let sent = 0;
  lastHeld = 0;
  for (const ev of events) {
    for (const p of points) {
      // Galat pada satu titik tidak boleh menghentikan peringatan untuk titik lain
      try {
        const a = await buildAlertsFor(p, ev);
        if (!a) continue;
        if (isLate(ev)) {
          await deliver(p, a, { hold: 'late' });
          lastHeld++;
          continue;
        }
        if (THROTTLED.has(a.kind) && !throttleDecision(throttleKey(p, a, ev), a).send) {
          await deliver(p, a, { hold: 'held' });
          lastHeld++;
          continue;
        }
        await deliver(p, a);
        sent++;
      } catch (e) {
        console.error(`[peringatan] titik ${p.id}, kejadian ${ev.type}:`, e.message);
      }
    }
  }
  return sent;
}

/** Bersihkan catatan lama agar database tidak tumbuh terus. Halaman 1 gempa/gerakan tanah bisa memuat kejadian berbulan-bulan lalu, jadi catatannya disimpan lama. */
function cleanup() {
  db.prepare('DELETE FROM seen_events WHERE seen_at < ?').run(Date.now() - 400 * 24 * 3600_000);
  db.prepare('DELETE FROM alert_throttle WHERE pending = 0 AND window_start < ?').run(Date.now() - 7 * 24 * 3600_000);
  db.prepare("DELETE FROM kv WHERE fetched_at < ? AND key LIKE 'ext:%'").run(Date.now() - 7 * 24 * 3600_000);
  // Salinan jawaban API per titik/halaman yang tidak dipakai lagi selama 40 hari (token & keadaan pemantau tidak disentuh)
  db.prepare("DELETE FROM kv WHERE fetched_at < ? AND (key LIKE 'api:%' OR key LIKE 'wmszones:%' OR key LIKE 'osm:%')").run(Date.now() - 40 * 24 * 3600_000);
}

let polling = false;
/** Satu putaran pada satu waktu: saat jaringan lambat, putaran berikutnya tidak menumpuk (dan ringkasan tidak terkirim dobel). */
export async function pollOnce() {
  if (polling) return { events: 0, sent: 0, skipped: true };
  polling = true;
  try {
    return await pollRound();
  } finally {
    polling = false;
  }
}

async function pollRound() {
  try {
    const digests = await flushDigests();
    if (digests) console.log(`[poller] ${digests} ringkasan peringatan terkirim`);
  } catch (e) {
    console.warn('[poller] ringkasan:', e.message);
  }
  const events = [];
  const tasks = [
    ['status', () => checkStatusChanges()],
    ['cap', () => checkCapFeed()], // sebelum detektor VEN v2: CAP membawa area resmi & arahan
    ['ven', () => checkNewEvents(getRecentEruptions, 'eruption', 'ven')],
    ['earthquake', () => checkNewEvents(getEarthquakes, 'earthquake', 'eq')],
    ['ground', () => checkNewEvents(getGroundMovements, 'ground', 'gm')],
    ...(usgsEnabled() ? [['usgs', checkUsgs]] : []),
  ];
  for (const [key, t] of tasks) {
    const m = (monitor.sources[key] ||= {});
    m.lastRunAt = Date.now();
    staleFlag = false;
    try {
      const found = await t();
      events.push(...found);
      m.lastOkAt = Date.now();
      m.stale = staleFlag;
      m.lastFound = found.length;
    } catch (e) {
      m.lastError = e.message;
      m.lastErrorAt = Date.now();
      console.warn('[poller]', e.message);
    }
  }
  monitor.lastPollAt = Date.now();
  kvSet('monitor', monitor);
  const sent = events.length ? await dispatch(events) : 0;
  if (events.length) console.log(`[poller] ${events.length} kejadian baru, ${sent} peringatan terkirim, ${lastHeld} ditahan untuk ringkasan`);
  return { events: events.length, sent };
}

// ---------- Status pemantauan (transparansi) ----------
const MONITOR_SOURCES = [
  { key: 'status', label: 'Status & radius gunung api' },
  { key: 'cap', label: 'Feed CAP resmi (letusan & VONA)' },
  { key: 'ven', label: 'Laporan kejadian letusan (VEN)' },
  { key: 'earthquake', label: 'Kajian gempa bumi' },
  { key: 'ground', label: 'Tanggapan gerakan tanah' },
  ...(usgsEnabled() ? [{ key: 'usgs', label: 'Gempa terkini USGS (pendamping, bukan PVMBG)' }] : []),
];
/** Layanan pendamping yang dihubungi saat dibutuhkan (bukan tiap putaran). Semuanya open source; lihat README. */
const companions = () => [
  ...(rainEnabled() ? [{ key: 'rain', label: 'Curah hujan Open-Meteo' }] : []),
  ...(ntfyEnabled() ? [{ key: 'ntfy', label: 'Pengiriman lewat ntfy' }] : []),
];
const monitor = { sources: {}, ...(kvGet('monitor')?.value || {}) };
let staleFlag = false;
function noteStale(stale) {
  if (stale) staleFlag = true;
}
/** Ringkasan publik (tanpa data pengguna) untuk panel "Status pemantauan". */
export function getMonitor() {
  const now = Date.now();
  const interval = monitor.intervalSec || 60;
  return {
    now,
    intervalSec: interval,
    lastPollAt: monitor.lastPollAt || null,
    stalled: !monitor.lastPollAt || now - monitor.lastPollAt > 3 * interval * 1000,
    accessUntil: config.accessUntil || null,
    digestsPending: db.prepare('SELECT COALESCE(SUM(pending), 0) n FROM alert_throttle').get().n,
    sources: MONITOR_SOURCES.map((s) => ({ ...s, ...(monitor.sources?.[s.key] || {}) })),
    companions: companions().map((s) => ({ ...s, ...sourceHealth(s.key) })),
    source: 'MAGMA Indonesia, PVMBG',
  };
}

/**
 * Kunci cache hitungan 30 hari berganti tiap tengah malam, jadi belum punya salinan saat pengguna pertama datang.
 * Siapkan dari sini (cache 1 jam: ±48 permintaan/hari) supaya dashboard tidak perlu menunggu MAGMA.
 */
const warmedOn = new Map(); // kode gunung → tanggal terakhir disiapkan
async function warmOverview() {
  const today = todayWib();
  const d30 = new Date(Date.parse(today) - 29 * 864e5).toISOString().slice(0, 10);
  await Promise.allSettled([countRange('earthquake', d30, today), countRange('ground', d30, today)]);
  // Halaman gunung Level III ke atas memakai rentang tanggal harian juga: siapkan sekali sehari per gunung
  const { volcanoes } = await getVolcanoes();
  for (const v of volcanoes.filter((x) => x.status >= 3 && warmedOn.get(x.code) !== today)) {
    await getVolcano(v.code)
      .then(() => warmedOn.set(v.code, today))
      .catch(() => {}); // dicoba lagi pada putaran berikutnya
  }
}

export function startPoller(intervalMs = 60_000) {
  monitor.intervalSec = Math.round(intervalMs / 1000);
  // Tiap putaran hanya memanggil API bila cache sudah lewat TTL-nya (lihat services.TTL).
  const run = () =>
    pollOnce()
      .then(warmOverview)
      .catch((e) => console.warn('[poller]', e.message));
  setTimeout(run, 5_000);
  setInterval(() => {
    try {
      cleanup();
    } catch (e) {
      console.warn('[pembersihan]', e.message);
    }
  }, 12 * 3600_000).unref();
  return setInterval(run, intervalMs);
}

export const vapidPublicKey = () => (pushEnabled ? config.vapid.publicKey : null);
