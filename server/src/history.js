// Analisis riwayat: arsip kejadian, frekuensi bulanan, distribusi wilayah,
// seri aktivitas kegempaan gunung api (VAR), dan perbandingan terbaru vs riwayat.
// Prinsip hemat kuota: total per rentang diambil dari meta.total endpoint filter (1 permintaan),
// rentang yang sudah lewat di-cache 30 hari karena tidak berubah.
import { db, kvGet, kvSet } from './db.js';
import { cached, fetchedAtOf } from './magma.js';
import { distanceKm } from './geo.js';
import { provinceOf, provincesIn, mentions, norm, sameRegency } from './regions.js';

const DAY = 24 * 3600_000;
const WIB = 7 * 3600_000;

export const todayWib = () => new Date(Date.now() + WIB).toISOString().slice(0, 10);
const addDays = (ymd, n) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Arsip kejadian ----------
const upsert = db.prepare(`INSERT INTO events (kind, id, code, name, lat, lng, time, magnitude, depth_km, tsunami, region, title, url, district)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(kind, id) DO UPDATE SET lat=excluded.lat, lng=excluded.lng, time=excluded.time, magnitude=excluded.magnitude,
 depth_km=excluded.depth_km, tsunami=excluded.tsunami, region=excluded.region, title=excluded.title, url=excluded.url, district=excluded.district`);

export function storeEarthquakes(events) {
  for (const e of events) {
    const region = e.location?.includes('-') ? e.location.split('-').pop().trim() : e.location || null;
    upsert.run('earthquake', e.id, null, e.location, e.lat, e.lng, e.time, e.magnitude, e.depthKm, e.tsunamiPotential ? 1 : 0, region, e.title, e.url, null);
  }
}
export function storeGroundMovements(events) {
  for (const e of events) {
    upsert.run('ground', e.id, null, e.regency, e.lat, e.lng, e.time, null, null, 0, e.province, e.title, e.url, e.district || null);
  }
}
/** Tinggi kolom abu (m di atas puncak) dari teks laporan: "tinggi kolom abu teramati ± 1.200 m di atas puncak"; tidak teramati → null. */
export function ashHeight(text) {
  const m = String(text || '').match(/kolom abu[^.]*?±\s*([\d.,]+)\s*m\s+di atas puncak/i);
  const n = m ? Number(m[1].replace(/\./g, '').replace(',', '.')) : 0;
  return n > 0 ? n : null;
}
/** Ukuran satu letusan dari teks laporan VEN: tinggi abu, amplitudo maksimum, dan durasi rekaman seismograf. */
export function eruptionSize({ visual, instrumental }) {
  const val = (re) => Number(String(instrumental || '').match(re)?.[1]?.replace(',', '.')) || null;
  return { ashM: ashHeight(visual), ampMm: val(/amplitudo(?: maksimum)?\s*(\d+(?:[.,]\d+)?)\s*mm/i), durS: val(/durasi[^\d]*(\d+(?:[.,]\d+)?)\s*detik/i) };
}
const putSize = db.prepare('INSERT OR REPLACE INTO eruption_details (id, code, time, ash_m, amp_mm, dur_s) VALUES (?, ?, ?, ?, ?, ?)');

export function storeEruptions(events) {
  for (const e of events) {
    if (e.id && e.code && e.time && (e.visual || e.instrumental)) {
      const s = eruptionSize(e);
      putSize.run(e.id, e.code, e.time, s.ashM, s.ampMm, s.durS);
    }
    // time disimpan dalam waktu lokal pelaporan (YYYY-MM-DD HH:mm) agar konsisten dengan arsip lain
    upsert.run('eruption', e.id, e.code, e.name, e.lat, e.lng, e.localTime?.slice(0, 19) || e.time, null, null, 0, null, e.level, e.url, null);
  }
}

/** Isi arsip dari halaman-halaman lama secara perlahan (1 permintaan / 4 detik). */
async function backfill(kind, path, store, normalize, maxPages) {
  const key = `backfill:${kind}`;
  const state = kvGet(key)?.value || { page: 1, done: false };
  if (state.done) return;
  while (!state.done) {
    try {
      const r = await cached(path, { ttl: 6 * 3600_000, query: { page: state.page } });
      store((r.data?.data || []).map(normalize));
      const last = r.data?.meta?.last_page || state.page;
      state.page += 1;
      state.lastPage = last;
      if (state.page > Math.min(last, maxPages)) state.done = true;
      kvSet(key, state);
    } catch (e) {
      console.warn(`[backfill ${kind}]`, e.message);
      await sleep(60_000);
    }
    await sleep(4_000);
  }
  console.log(`[backfill ${kind}] selesai (${state.page - 1} halaman)`);
}

export function backfillStatus() {
  const s = (k) => kvGet(`backfill:${k}`)?.value || { page: 1, done: false };
  const count = (k) => db.prepare('SELECT COUNT(*) c FROM events WHERE kind = ?').get(k).c;
  return {
    earthquake: { ...s('earthquake'), stored: count('earthquake') },
    ground: { ...s('ground'), stored: count('ground') },
    eruption: { stored: count('eruption') },
  };
}

/** Laporan letusan yang masih ada di cache jawaban API disimpan rinciannya sebelum cache itu dibersihkan (tanpa permintaan baru). */
function keepCachedEruptions(normVen) {
  for (const r of db.prepare("SELECT value FROM kv WHERE key LIKE 'api:/api/v2/volcano/ven%'").all()) {
    const data = JSON.parse(r.value)?.data;
    if (Array.isArray(data)) storeEruptions(data.filter((e) => e?.id).map(normVen));
  }
}

export async function startBackfill({ normEq, normGm, normVen }) {
  keepCachedEruptions(normVen);
  await sleep(20_000);
  await backfill('ground', '/api/v2/ground-movement', storeGroundMovements, normGm, 40);
  await backfill('earthquake', '/api/v2/earthquake-tsunami', storeEarthquakes, normEq, 60);
}

// ---------- Total per rentang (meta.total) ----------
const FILTER = {
  earthquake: '/api/v2/earthquake-tsunami/filter',
  ground: '/api/v2/ground-movement/filter',
  eruption: '/api/v2/volcano/ven/filter',
};

export async function countRange(kind, start, end, code, extra = {}) {
  const today = todayWib();
  // Filter letusan mensyaratkan end_date sebelum hari ini.
  if (kind === 'eruption' && end >= today) end = addDays(today, -1);
  if (end < start) return 0;
  // Kajian & tanggapan bisa terbit berminggu-minggu setelah kejadian: rentang yang baru lewat tetap diperiksa ulang
  const ttl = end >= today ? 3600_000 : end >= addDays(today, -62) ? 6 * 3600_000 : 30 * DAY;
  const query = { start_date: start, end_date: end, page: 1 };
  if (code) query.code = code;
  Object.assign(query, extra); // mis. province_id / city_id untuk filter gerakan tanah
  const r = await cached(FILTER[kind], { ttl, query });
  return r.data?.meta?.total ?? (r.data?.data || []).length;
}

/**
 * Celah arsip kajian gempa DI SUMBER (mis. Mei 2021–Juni 2026 kosong). Gempa yang dikaji PVMBG terjadi hampir tiap
 * minggu, jadi jeda lebih dari 90 hari berarti datanya tidak tersedia, bukan tidak ada gempa.
 */
const GAP_DAYS = 90;
export function quakeGaps() {
  const days = db.prepare("SELECT DISTINCT substr(time, 1, 10) d FROM events WHERE kind = 'earthquake' ORDER BY d").all().map((r) => r.d);
  const out = [];
  for (let i = 1; i < days.length; i++) if ((Date.parse(days[i]) - Date.parse(days[i - 1])) / DAY > GAP_DAYS) out.push({ from: days[i - 1], to: days[i] });
  return out;
}
/** Tanggal awal arsip kajian gempa yang tidak terputus sampai sekarang. */
export const quakeCoverageFrom = () => quakeGaps().at(-1)?.to || null;

/** Bulan di dalam celah → tidak ada data (bukan 0); bulan yang sebagian tercakup → tidak lengkap dan tidak ikut rata-rata. */
function markQuakeGaps(series) {
  const gaps = quakeGaps();
  return series.map((m) => {
    const start = `${m.month}-01`;
    const end = addDays(`${addDays(start, 31).slice(0, 7)}-01`, -1);
    const g = gaps.find((x) => x.from < end && x.to > start);
    if (!g) return m;
    return g.from < start && g.to > end ? { ...m, count: m.count || null, noData: !m.count } : { ...m, incomplete: true };
  });
}

/** Laporan kajian lahan relokasi bukan laporan kejadian longsor; dipilah dari judul resminya. */
export const groundKind = (title) => (/relokasi|huntap|hunian (tetap|sementara)|calon lahan/i.test(String(title || '')) ? 'relokasi' : 'kejadian');

/** Waktu pengambilan hitungan 30 hari terakhir: itulah umur sebenarnya dari ringkasan riwayat (bukan jam saat halaman dibuka). */
function countsFetchedAt(start, end, extraGround = {}) {
  const base = { start_date: start, end_date: end, page: 1 };
  const times = [fetchedAtOf(FILTER.earthquake, base), fetchedAtOf(FILTER.ground, { ...base, ...extraGround })].filter(Boolean);
  return new Date(times.length ? Math.min(...times) : Date.now()).toISOString();
}

/** Jumlah kejadian per bulan untuk N bulan terakhir (bulan berjalan ditandai partial). */
export async function monthly(kind, months = 12, code, extra = {}) {
  const today = todayWib();
  const [y, m] = today.split('-').map(Number);
  const out = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    const start = d.toISOString().slice(0, 10);
    const endD = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
    const partial = endD >= today;
    const end = partial ? today : endD;
    try {
      out.push({ month: start.slice(0, 7), count: await countRange(kind, start, end, code, extra), partial });
    } catch (e) {
      out.push({ month: start.slice(0, 7), count: null, partial, error: e.message });
    }
  }
  return out;
}

function meanOf(arr) {
  const v = arr.filter((x) => Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

/** Perbandingan: 30 hari terakhir vs rata-rata bulanan 11 bulan penuh sebelumnya. */
function compareMonthly(series) {
  const full = series.filter((s) => !s.partial && !s.incomplete).map((s) => s.count);
  return { baselineMonthlyMean: meanOf(full) };
}

/** Awal cakupan arsip gempa bila celahnya masuk ke rentang yang ditampilkan; null = rentang itu tercakup penuh. */
const recentCoverage = (since) => {
  const from = quakeCoverageFrom();
  return from && from > since ? from : null;
};

// ---------- Ringkasan riwayat nasional ----------
export async function overview() {
  const today = todayWib();
  const d30 = addDays(today, -29);
  const [eqMonthly, gmMonthly, eqLast30, gmLast30] = [
    markQuakeGaps(await monthly('earthquake', 12)),
    await monthly('ground', 12),
    await countRange('earthquake', d30, today).catch(() => null),
    await countRange('ground', d30, today).catch(() => null),
  ];
  const stats = {};
  for (const p of [7, 30, 90]) {
    try {
      const r = await cached('/api/v2/geohazard-dashboard/statistics', { ttl: 3600_000, query: { period: p } });
      stats[p] = r.data;
    } catch {
      stats[p] = null;
    }
  }
  const since365 = addDays(today, -365);
  const byRegion = (kind) =>
    db.prepare('SELECT region, COUNT(*) n FROM events WHERE kind = ? AND time >= ? AND region IS NOT NULL GROUP BY region ORDER BY n DESC LIMIT 10').all(kind, since365);
  // Gempa: kelompokkan per provinsi resmi lewat pencocokan lokasi (sufiks mentah tidak seragam)
  const eqByProvince = topCounts(
    db.prepare("SELECT name, title FROM events WHERE kind='earthquake' AND time >= ?").all(since365).map((r) => provinceOf(r.name, r.title) || 'Tidak teridentifikasi')
  );
  const magBins = db
    .prepare(
      "SELECT CASE WHEN magnitude < 5 THEN '<5' WHEN magnitude < 6 THEN '5–5,9' WHEN magnitude < 7 THEN '6–6,9' ELSE '≥7' END bin, COUNT(*) n FROM events WHERE kind='earthquake' AND time >= ? AND magnitude IS NOT NULL GROUP BY bin"
    )
    .all(since365);
  const tsunami365 = db.prepare("SELECT COUNT(*) c FROM events WHERE kind='earthquake' AND tsunami=1 AND time >= ?").get(since365).c;
  // Total 365 hari (termasuk kejadian tanpa koordinat) sebagai penyebut persentase peringkat wilayah
  const total365 = (kind) => db.prepare('SELECT COUNT(*) c FROM events WHERE kind = ? AND time >= ?').get(kind, since365).c;
  return {
    earthquake: { monthly: eqMonthly, last30: eqLast30, ...compareMonthly(eqMonthly), byRegion: eqByProvince, magnitudeBins: magBins, tsunamiPotential365: tsunami365, total365: total365('earthquake'), coverageFrom: recentCoverage(since365) },
    ground: { monthly: gmMonthly, last30: gmLast30, ...compareMonthly(gmMonthly), byRegion: byRegion('ground'), total365: total365('ground') },
    volcano: {
      stats,
      // laju harian: 7 hari terakhir vs 90 hari
      venPerDay7: stats[7] ? stats[7].ven / 7 : null,
      venPerDay90: stats[90] ? stats[90].ven / 90 : null,
      vonaPerDay7: stats[7] ? stats[7].vona / 7 : null,
      vonaPerDay90: stats[90] ? stats[90].vona / 90 : null,
    },
    archive: backfillStatus(),
    generatedAt: countsFetchedAt(d30, today),
    source: 'MAGMA Indonesia, PVMBG',
  };
}

function topCounts(labels, n = 10) {
  const m = new Map();
  for (const l of labels) m.set(l, (m.get(l) || 0) + 1);
  return [...m.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([region, count]) => ({ region, n: count }));
}

// ---------- Wilayah administratif (MAGMA /api/v2/area) ----------
const AREA_TTL = 30 * DAY;
export async function areaProvinces() {
  return (await cached('/api/v2/area/provinces', { ttl: AREA_TTL })).data?.data || [];
}
export async function areaCities(provinceId) {
  return (await cached(`/api/v2/area/provinces/${provinceId}/cities`, { ttl: AREA_TTL })).data?.data || [];
}
export async function areaDistricts(cityId) {
  return (await cached(`/api/v2/area/cities/${cityId}/districts`, { ttl: AREA_TTL })).data?.data || [];
}

/** Ubah id wilayah (dari klien) menjadi nama resmi; id tak dikenal → null (tidak dipercaya mentah). */
export async function resolveRegion({ province, city, district } = {}) {
  if (!province) return null;
  const p = (await areaProvinces()).find((x) => x.id === province);
  if (!p) return null;
  const c = city ? (await areaCities(p.id)).find((x) => x.id === city) || null : null;
  const d = c && district ? (await areaDistricts(c.id)).find((x) => x.id === district) || null : null;
  return { provinceId: p.id, province: p.name, cityId: c?.id || null, city: c?.name || null, districtId: d?.id || null, district: d?.name || null };
}

const regionLabel = (r) => [r.district && `Kec. ${r.district}`, r.city, r.province].filter(Boolean).join(', ');

/** Saring baris arsip sesuai wilayah. */
function inRegion(kind, row, r) {
  if (kind === 'earthquake') {
    if (provinceOf(row.name, row.title) !== r.province) return false;
    if (r.city && !(mentions(row.name, r.city) || mentions(row.title, r.city))) return false;
    if (r.district && !(mentions(row.name, r.district) || mentions(row.title, r.district))) return false;
    return true;
  }
  if (kind === 'ground') {
    if (norm(row.region) !== norm(r.province)) return false;
    if (r.city && norm(row.name) !== norm(r.city)) return false;
    if (r.district && norm(row.district) !== norm(r.district)) return false;
    return true;
  }
  return true;
}

function monthlyFromRows(rows) {
  const today = todayWib();
  const [y, m] = today.split('-').map(Number);
  const out = [];
  for (let i = 11; i >= 0; i--) {
    const ym = new Date(Date.UTC(y, m - 1 - i, 1)).toISOString().slice(0, 7);
    out.push({ month: ym, count: rows.filter((r) => String(r.time).startsWith(ym)).length, partial: i === 0 });
  }
  return out;
}

/** Ringkasan riwayat untuk satu wilayah (provinsi / kabupaten / kecamatan). */
export async function regionalOverview(r) {
  const today = todayWib();
  const d30 = addDays(today, -29);
  const since365 = addDays(today, -365);

  // Gempa: arsip lokal (lengkap) disaring dengan pencocokan lokasi episentrum
  const eqRows = db.prepare("SELECT name, title, time, magnitude, tsunami FROM events WHERE kind='earthquake'").all().filter((row) => inRegion('earthquake', row, r));
  const eq365 = eqRows.filter((x) => x.time >= since365);
  const eqMonthly = markQuakeGaps(monthlyFromRows(eqRows));
  const bins = { '<5': 0, '5–5,9': 0, '6–6,9': 0, '≥7': 0 };
  for (const x of eq365) if (x.magnitude != null) bins[x.magnitude < 5 ? '<5' : x.magnitude < 6 ? '5–5,9' : x.magnitude < 7 ? '6–6,9' : '≥7']++;

  // Gerakan tanah: total resmi dari filter API (province_id / city_id); kecamatan dari arsip
  const extra = { province_id: r.provinceId, ...(r.cityId ? { city_id: r.cityId } : {}) };
  let gmMonthly;
  let gmLast30;
  let gmSource = 'api';
  const gmRows = db.prepare("SELECT name, region, district, time FROM events WHERE kind='ground'").all().filter((row) => inRegion('ground', row, r));
  if (r.district) {
    gmMonthly = monthlyFromRows(gmRows);
    gmLast30 = gmRows.filter((x) => x.time >= d30).length;
    gmSource = 'arsip';
  } else {
    gmMonthly = await monthly('ground', 12, undefined, extra);
    gmLast30 = await countRange('ground', d30, today, undefined, extra).catch(() => null);
  }
  const gmBy = topCounts(gmRows.filter((x) => x.time >= since365).map((x) => (r.city ? x.district : x.name) || 'Tidak tercantum'));

  // Gunung api di wilayah: status resmi + jumlah laporan letusan 30 hari (gunung Level ≥ II)
  const { getVolcanoes } = await import('./services.js');
  const { volcanoes } = await getVolcanoes();
  const inArea = volcanoes.filter((v) => provincesIn(v.province).has(r.province) && (!r.city || mentions(v.regency, r.city)));
  const vols = [];
  for (const v of inArea.sort((a, b) => b.status - a.status)) {
    let eruptions30 = null;
    if (v.status >= 2) eruptions30 = await countRange('eruption', d30, today, v.code).catch(() => null);
    vols.push({ code: v.code, name: v.name, status: v.status, statusLabel: v.statusLabel, regency: v.regency, eruptions30 });
  }

  return {
    region: { ...r, label: regionLabel(r) },
    earthquake: {
      monthly: eqMonthly,
      last30: eqRows.filter((x) => x.time >= d30).length,
      ...compareMonthly(eqMonthly),
      byRegion: topCounts(eq365.map((x) => String(x.name || 'Tidak tercantum').trim())),
      magnitudeBins: Object.entries(bins).map(([bin, n]) => ({ bin, n })),
      tsunamiPotential365: eq365.filter((x) => x.tsunami).length,
      total365: eq365.length,
      coverageFrom: recentCoverage(since365),
      source: 'arsip',
    },
    ground: { monthly: gmMonthly, last30: gmLast30, ...compareMonthly(gmMonthly), byRegion: gmBy, total365: gmRows.filter((x) => x.time >= since365).length, source: gmSource },
    volcano: { volcanoes: vols },
    archive: backfillStatus(),
    generatedAt: countsFetchedAt(d30, today, r.district ? {} : extra),
    source: 'MAGMA Indonesia, PVMBG',
  };
}

export function archivedEvents(kind, days = 365, region = null) {
  const since = addDays(todayWib(), -days);
  const rows = db
    .prepare('SELECT id, code, name, lat, lng, time, magnitude, depth_km AS depthKm, tsunami, region, district, title, url FROM events WHERE kind = ? AND time >= ? AND lat IS NOT NULL AND lng IS NOT NULL ORDER BY time DESC LIMIT 2000')
    .all(kind, since);
  return region ? rows.filter((row) => inRegion(kind, row, region)) : rows;
}

/** Arsip 12 bulan untuk analisis titik, termasuk kejadian tanpa koordinat (bentuknya sama dengan normalizeEq/normalizeGm). */
export function archiveForPoint(kind, days = 365) {
  const rows = db.prepare('SELECT * FROM events WHERE kind = ? AND time >= ? ORDER BY time DESC').all(kind, addDays(todayWib(), -days));
  return rows.map((r) =>
    kind === 'earthquake'
      ? { id: r.id, title: r.title, time: r.time, timeZone: 'WIB', magnitude: r.magnitude, depthKm: r.depth_km, lat: r.lat, lng: r.lng, location: r.name, nearestCity: r.name, mmi: null, tsunamiPotential: Boolean(r.tsunami), url: r.url }
      : { id: r.id, title: r.title, time: r.time, timeZone: 'WIB', lat: r.lat, lng: r.lng, province: r.region, regency: r.name, district: r.district, url: r.url, kind: groundKind(r.title) }
  );
}

// ---------- Seri kegempaan gunung api dari laporan VAR ----------
const TYPE_ALIASES = [
  [/letusan|erupsi/i, 'Letusan/Erupsi'],
  [/hembusan/i, 'Hembusan'],
  [/guguran/i, 'Guguran'],
  [/awan panas/i, 'Awan Panas Guguran'],
  [/non[- ]?harmonik/i, 'Tremor Non-Harmonik'],
  [/harmonik/i, 'Harmonik'],
  [/low frequency|frekuensi rendah/i, 'Low Frequency'],
  [/vulkanik dangkal/i, 'Vulkanik Dangkal'],
  [/vulkanik dalam/i, 'Vulkanik Dalam'],
  [/tektonik lokal/i, 'Tektonik Lokal'],
  [/tektonik jauh/i, 'Tektonik Jauh'],
  [/hybrid|fase banyak/i, 'Hybrid/Fase Banyak'],
  [/terasa/i, 'Terasa'],
];

export function parseSeismic(lines) {
  const counts = {};
  for (const line of lines || []) {
    const m = String(line).match(/(\d+)\s+kali\s+(?:gempa\s+)?(.+?)(?:\s+dengan|\.|,|$)/i);
    if (!m) continue;
    const raw = m[2];
    const type = TYPE_ALIASES.find(([re]) => re.test(raw))?.[1] || raw.trim().replace(/^gempa\s+/i, '');
    counts[type] = (counts[type] || 0) + Number(m[1]);
  }
  return counts;
}

const insVar = db.prepare('INSERT OR REPLACE INTO var_reports (code, notice, date, daily, counts) VALUES (?, ?, ?, ?, ?)');

const VAR_MAX_PAGES = 25;
const VAR_PACE_MS = 300; // jeda antarhalaman agar ramah ke sumber
/** Rentang tanggal laporan yang sudah tersimpan tanpa celah { from, to }. Bila belum dicatat, dibaca dari arsip. */
function varCoverage(code) {
  const saved = kvGet(`varcover:${code}`)?.value;
  if (saved) return saved;
  const days = db.prepare('SELECT DISTINCT date FROM var_reports WHERE code = ? ORDER BY date DESC').all(code).map((r) => r.date);
  let i = 0;
  while (i + 1 < days.length && addDays(days[i], -1) === days[i + 1]) i++;
  return i ? { from: days[i - 1], to: days[0] } : null; // hari tertua bisa hanya tersimpan sebagian
}

/**
 * Lengkapi arsip laporan VAR sampai `days` hari ke belakang. Halaman dibaca dari yang terbaru sampai menyambung dengan
 * rentang yang sudah lengkap, jadi hari-hari saat tidak ada yang membuka gunung ini tidak tertinggal sebagai celah.
 */
export async function syncVar(code, days) {
  const since = addDays(todayWib(), -days);
  const cover = varCoverage(code);
  let latest = null; // waktu pengambilan halaman terbaru (untuk label "diperbarui")
  let firstAt = 0;
  let newest = null;
  for (let p = 1; p <= VAR_MAX_PAGES; p++) {
    // Halaman lanjutan harus seumur halaman 1; bila lebih tua, laporan yang bergeser antarhalaman bisa terlewat
    const r = await cached(`/api/v2/volcano/var/${code}`, { ttl: p === 1 ? 30 * 60_000 : Date.now() - firstAt + 5_000, query: { page: p } });
    if (p === 1) {
      firstAt = r.fetchedAt;
      latest = { source: 'MAGMA Indonesia, PVMBG', fetchedAt: new Date(r.fetchedAt).toISOString(), stale: r.stale };
    }
    const dates = [];
    for (const it of r.data?.data || []) {
      const lap = it.laporan_terakhir || it;
      if (!lap?.noticenumber) continue;
      insVar.run(code, lap.noticenumber, lap.tanggal, lap.noticenumber.endsWith('2400') ? 1 : 0, JSON.stringify(parseSeismic(lap.gempa?.deskripsi)));
      dates.push(lap.tanggal);
    }
    dates.sort();
    newest ??= dates.at(-1) || null;
    const last = !dates.length || (r.data?.meta?.last_page || 1) <= p;
    let from = last ? '2000-01-01' : addDays(dates[0], 1); // laporan lain dari hari tertua bisa ada di halaman berikutnya
    if (cover && dates.length && dates[0] < cover.to && cover.from < from) from = cover.from;
    if (from <= since) {
      if (newest) kvSet(`varcover:${code}`, { from, to: newest });
      break;
    }
    await sleep(VAR_PACE_MS);
  }
  return latest;
}

/**
 * Seri harian jumlah gempa vulkanik per jenis.
 * Hari yang punya laporan harian (24 jam, nomor berakhiran 2400) memakai laporan itu;
 * hari berjalan memakai jumlah laporan 6-jaman yang sudah terbit (ditandai partial).
 */
export async function volcanoActivity(code, days = 30) {
  const meta = await syncVar(code, days);
  const since = addDays(todayWib(), -days);
  const rows = db.prepare('SELECT notice, date, daily, counts FROM var_reports WHERE code = ? AND date >= ? ORDER BY notice').all(code, since);
  const byDate = new Map();
  for (const r of rows) {
    const d = byDate.get(r.date) || { daily: null, partial: {} };
    const c = JSON.parse(r.counts);
    if (r.daily) d.daily = c;
    else for (const [k, v] of Object.entries(c)) d.partial[k] = (d.partial[k] || 0) + v;
    byDate.set(r.date, d);
  }
  const series = [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, d]) => ({ date, counts: d.daily || d.partial, partial: !d.daily }));
  const totals = {};
  for (const s of series) for (const [k, v] of Object.entries(s.counts)) totals[k] = (totals[k] || 0) + v;
  const types = Object.entries(totals)
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k);

  // Perbandingan: hari lengkap terakhir vs rata-rata hari lengkap sebelumnya
  const complete = series.filter((s) => !s.partial);
  const latest = complete.at(-1) || null;
  const prior = complete.slice(0, -1);
  const comparison = latest
    ? types.map((t) => {
        const base = meanOf(prior.map((s) => s.counts[t] || 0));
        return { type: t, latest: latest.counts[t] || 0, baselineMean: base, baselineDays: prior.length };
      })
    : [];

  // Letusan (VEN): 7 hari terakhir vs 90 hari sebelumnya, dan 12 bulan
  const today = todayWib();
  const y = addDays(today, -1);
  let eruptions = null;
  try {
    const [last7, prev83, months] = [
      await countRange('eruption', addDays(y, -6), y, code),
      await countRange('eruption', addDays(y, -89), addDays(y, -7), code),
      await monthly('eruption', 12, code),
    ];
    eruptions = { last7, perDay7: last7 / 7, prev83, perDayPrev83: prev83 / 83, monthly: months, through: y };
  } catch (e) {
    eruptions = { error: e.message };
  }
  return { code, days, series, types, latestDate: latest?.date || null, comparison, eruptions, source: 'MAGMA Indonesia, PVMBG', meta };
}

// ---------- Geofence ----------
/** `regency` = kabupaten/kota titik, untuk gerakan tanah yang koordinatnya tidak dicantumkan sumber. */
export async function geofenceReport(point, volcanoes, days = 30, regency = null) {
  const since = addDays(todayWib(), -days);
  const kinds = new Set(point.kinds.split(','));
  const R = point.radius_km;
  const within = (e) => e.lat != null && distanceKm(point.lat, point.lng, e.lat, e.lng) <= R;
  const dist = (e) => Math.round(distanceKm(point.lat, point.lng, e.lat, e.lng) * 10) / 10;
  const rows = (k) => db.prepare('SELECT * FROM events WHERE kind = ? AND time >= ? ORDER BY time DESC').all(k, since);

  const eq = kinds.has('earthquake') || kinds.has('tsunami') ? rows('earthquake').filter(within) : [];
  const gmAll = kinds.has('ground') ? rows('ground') : [];
  const gm = gmAll.filter(within);
  const gmSameRegency = gmAll.filter((e) => e.lat == null && sameRegency(e.name, regency));
  const vols = kinds.has('volcano')
    ? volcanoes
        .map((v) => ({ v, d: distanceKm(point.lat, point.lng, v.lat, v.lng) }))
        .filter(({ d }) => d <= R)
        .sort((a, b) => a.d - b.d)
    : [];
  const volcanoRows = [];
  for (const { v, d } of vols) {
    let eruptions = null;
    try {
      eruptions = await countRange('eruption', since, todayWib(), v.code);
    } catch {
      eruptions = null;
    }
    const maxR = v.radii[0]?.km || null;
    volcanoRows.push({
      code: v.code,
      name: v.name,
      status: v.status,
      statusLabel: v.statusLabel,
      distanceKm: Math.round(d * 10) / 10,
      officialRadiusKm: maxR,
      insideOfficialRadius: maxR ? d <= maxR : null,
      eruptions,
    });
  }
  return {
    pointId: point.id,
    radiusKm: R,
    days,
    kinds: [...kinds],
    volcanoes: volcanoRows,
    earthquakes: eq.filter((e) => kinds.has('earthquake') || e.tsunami).map((e) => ({ id: e.id, title: e.title, time: e.time, magnitude: e.magnitude, tsunami: !!e.tsunami, distanceKm: dist(e), url: e.url })),
    groundMovements: gm.map((e) => ({ id: e.id, kind: groundKind(e.title), title: e.title, time: e.time, region: e.name, distanceKm: dist(e), url: e.url })),
    groundUnlocated: gmSameRegency.map((e) => ({ id: e.id, kind: groundKind(e.title), title: e.title, time: e.time, region: e.name, url: e.url })),
    archive: backfillStatus(),
    source: 'MAGMA Indonesia, PVMBG',
  };
}
