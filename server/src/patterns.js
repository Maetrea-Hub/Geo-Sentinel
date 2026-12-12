// Pola antarbahaya dari arsip yang SUDAH tersimpan di server ini: (1) hubungan antarjenis gempa vulkanik per gunung,
// (2) ukuran letusan (durasi atau amplitudo dibanding tinggi kolom abu), (3) profil multi-bahaya per provinsi. Tidak ada
// permintaan tambahan ke MAGMA: datanya berasal dari laporan yang diambil aplikasi untuk keperluan lain (halaman gunung,
// peta, peringatan), jadi rentangnya bertambah seiring pemakaian.
// Semuanya deskriptif: "beriringan", bukan sebab akibat dan bukan prakiraan, dan tidak memengaruhi peringatan,
// saran, atau status apa pun.
import { db } from './db.js';
import { getVolcanoes } from './services.js';
import { todayWib, quakeCoverageFrom, groundKind } from './history.js';
import { provinceOf, provincesIn } from './regions.js';
import { spearman } from './stats.js';

const DAY = 864e5;
const addDays = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

// ---------- Dua uji ----------
// Dua deret bisa tampak beriringan hanya karena sama-sama naik selama musim yang sama (mis. hujan dan guguran di Ibu: 0,53
// menjadi −0,02). Karena itu pola baru disebut bila lolos dua uji: angka aslinya, lalu perubahannya dari satu data ke data
// berikutnya, yang menghilangkan tren bersama.
const MIN_RHO = 0.3;
const ALPHA = 0.05;
const ALPHA_FLAT = 0.01; // lebih ketat karena tiap pasangan punya tujuh kesempatan (hari yang sama dan selisih 1–3 hari)
const diff = (a) => a.slice(1).map((v, i) => v - a[i]);
const strong = (s, p, alpha) => Boolean(s) && Math.abs(s.rho) >= MIN_RHO && p < alpha;

/** 'pola' = lolos kedua uji, 'tren' = hanya angka aslinya (hilang tanpa tren), 'tidak' = tidak terlihat. */
export function judge(raw, detrended, tests) {
  if (!strong(raw, raw?.p * tests, ALPHA)) return 'tidak';
  return strong(detrended, detrended?.p, ALPHA_FLAT) && Math.sign(detrended.rho) === Math.sign(raw.rho) ? 'pola' : 'tren';
}

// ---------- 1. Antarjenis gempa vulkanik ----------
export const WINDOW = 90;
const MAX_LAG = 3;
const MIN_DAYS = 30; // laporan harian yang dibutuhkan sebelum sebuah gunung dibandingkan
const MIN_ACTIVE = 10; // hari dengan jenis gempa itu
const MIN_TOTAL = 30;
const ERUPTION = 'Letusan/Erupsi';
/** Gempa tektonik dan gempa terasa bukan aktivitas gunung. */
const NOT_COMPARED = /tektonik|terasa/i;

/**
 * Bandingkan semua pasangan jenis gempa pada hari yang sama dan dengan selisih 1–3 hari (dua arah).
 * `days`: [{ date, counts|null }] berurutan; counts null = laporan harian tidak ada, hari itu dilewati (bukan 0).
 * Tiap pasangan diwakili satu hasil: yang lolos kedua uji dan paling kuat, bila tidak ada maka yang paling mendekati.
 */
export function relate(days) {
  const stats = {};
  for (const d of days) {
    for (const [type, n] of Object.entries(d.counts || {})) {
      const s = (stats[type] ||= { type, total: 0, active: 0 });
      s.total += n;
      if (n > 0) s.active++;
    }
  }
  const all = Object.values(stats)
    .filter((s) => s.total > 0)
    .sort((a, b) => (b.type === ERUPTION) - (a.type === ERUPTION) || b.total - a.total);
  // Jenis yang tidak dibandingkan tetap dikirim beserta alasannya, supaya grafiknya bisa dilihat
  const reason = (s) => (NOT_COMPARED.test(s.type) ? 'tektonik' : s.total < MIN_TOTAL || s.active < MIN_ACTIVE ? 'sedikit' : null);
  const types = all.filter((s) => !reason(s));
  const others = all.filter(reason).map((s) => ({ ...s, reason: reason(s) }));
  const byDate = new Map(days.map((d) => [d.date, d.counts]));
  const tests = (types.length * (types.length - 1)) / 2 * (1 + 2 * MAX_LAG);

  /** `first` terjadi `lag` hari sebelum `then`. */
  const compare = (first, then, lag) => {
    const at = (date) => {
      const a = byDate.get(addDays(date, -lag));
      const b = byDate.get(date);
      return a && b ? [a[first] || 0, b[then] || 0] : null;
    };
    const x = [];
    const y = [];
    const dx = [];
    const dy = [];
    for (const d of days) {
      const now = at(d.date);
      if (!now) continue;
      x.push(now[0]);
      y.push(now[1]);
      const prev = at(addDays(d.date, -1));
      if (prev) {
        dx.push(now[0] - prev[0]);
        dy.push(now[1] - prev[1]);
      }
    }
    const raw = spearman(x, y);
    const flat = spearman(dx, dy);
    const verdict = judge(raw, flat, tests);
    const strength = verdict === 'pola' ? Math.min(Math.abs(raw.rho), Math.abs(flat.rho)) : Math.abs(raw?.rho ?? 0);
    return { a: first, b: then, lag, rho: raw?.rho ?? null, rhoFlat: flat?.rho ?? null, n: x.length, verdict, strength };
  };

  const RANK = { pola: 2, tren: 1, tidak: 0 };
  const better = (p, q) => RANK[q.verdict] - RANK[p.verdict] || q.strength - p.strength || p.lag - q.lag;
  const pairs = [];
  for (let i = 0; i < types.length; i++) {
    for (let j = i + 1; j < types.length; j++) {
      const [a, b] = [types[i].type, types[j].type];
      const tries = [compare(a, b, 0)];
      for (let lag = 1; lag <= MAX_LAG; lag++) tries.push(compare(a, b, lag), compare(b, a, lag));
      pairs.push(tries.sort(better)[0]);
    }
  }
  return { types, others, tests, pairs: pairs.sort(better) };
}

/** Deret harian satu gunung dari laporan 24 jam yang tersimpan, dimulai dari laporan pertama di dalam rentang. */
function dailySeries(code, end) {
  const start = addDays(end, -(WINDOW - 1));
  const rows = db.prepare('SELECT date, counts FROM var_reports WHERE code = ? AND daily = 1 AND date BETWEEN ? AND ? ORDER BY date').all(code, start, end);
  if (!rows.length) return [];
  const by = new Map(rows.map((r) => [r.date, JSON.parse(r.counts)]));
  const out = [];
  for (let d = rows[0].date; d <= rows.at(-1).date; d = addDays(d, 1)) out.push({ date: d, counts: by.get(d) || null });
  return out;
}

const header = (v) => ({ code: v.code, name: v.name, status: v.status, statusLabel: v.statusLabel });

/** Gunung dengan laporan yang cukup dan sedikitnya dua jenis gempa yang bisa dibandingkan; status tertinggi dulu. */
export function seismicPatterns(volcanoes, end = addDays(todayWib(), -1)) {
  const out = [];
  for (const v of volcanoes) {
    const days = dailySeries(v.code, end);
    const reportDays = days.filter((d) => d.counts).length;
    if (reportDays < MIN_DAYS) continue;
    const r = relate(days);
    if (r.types.length >= 2) out.push({ ...header(v), from: days[0].date, through: days.at(-1).date, reportDays, days, ...r });
  }
  return out.sort((a, b) => b.status - a.status || b.reportDays - a.reportDays);
}

// ---------- Ukuran letusan ----------
const MIN_ERUPTIONS = 30;
const MAX_POINTS = 500;
const MEASURES = [
  { key: 'dur', label: 'Durasi gempa letusan', unit: 'detik' },
  { key: 'amp', label: 'Amplitudo maksimum', unit: 'mm' },
];

/** Satu titik per letusan. Letusan yang kolom abunya tidak teramati (kabut, malam) tidak punya tinggi, jadi tidak ikut. */
export function sizePatterns(volcanoes) {
  const out = [];
  for (const v of volcanoes) {
    const all = db.prepare('SELECT time, ash_m AS ash, amp_mm AS amp, dur_s AS dur FROM eruption_details WHERE code = ? ORDER BY time DESC LIMIT ?').all(v.code, 4 * MAX_POINTS);
    const points = all.filter((p) => p.ash != null && p.dur != null && p.amp != null).slice(0, MAX_POINTS).reverse();
    if (points.length < MIN_ERUPTIONS) continue;
    const ash = points.map((p) => p.ash);
    const measures = MEASURES.map((m) => {
      const x = points.map((p) => p[m.key]);
      const raw = spearman(x, ash);
      const flat = spearman(diff(x), diff(ash));
      return { ...m, rho: raw?.rho ?? null, rhoFlat: flat?.rho ?? null, n: points.length, verdict: judge(raw, flat, MEASURES.length) };
    });
    out.push({ ...header(v), reports: all.length, from: points[0].time, through: points.at(-1).time, points, measures });
  }
  const RANK = { pola: 2, tren: 1, tidak: 0 };
  const top = (v) => Math.max(...v.measures.map((m) => RANK[m.verdict]));
  return out.sort((a, b) => top(b) - top(a) || b.points.length - a.points.length);
}

// ---------- 3. Profil multi-bahaya per provinsi ----------
export function provinceProfiles(volcanoes, quakes, grounds) {
  const rows = new Map();
  const at = (p) => rows.get(p) || rows.set(p, { province: p, volcanoes: 0, raised: 0, quakes: 0, landslides: 0 }).get(p);
  for (const v of volcanoes) {
    for (const p of provincesIn(v.province)) {
      const r = at(p);
      r.volcanoes++;
      if (v.status >= 2) r.raised++;
    }
  }
  for (const q of quakes) {
    const p = provinceOf(q.name, q.title);
    if (p) at(p).quakes++;
  }
  for (const g of grounds) if (g.region && groundKind(g.title) === 'kejadian') at(provinceOf(g.region) || String(g.region).toUpperCase()).landslides++;
  return [...rows.values()]
    .map((r) => ({ ...r, hazards: (r.raised > 0) + (r.quakes > 0) + (r.landslides > 0) }))
    .sort((a, b) => b.hazards - a.hazards || b.quakes + b.landslides + b.raised - (a.quakes + a.landslides + a.raised) || a.province.localeCompare(b.province));
}

export async function getPatterns() {
  const { volcanoes, meta } = await getVolcanoes();
  const since = addDays(todayWib(), -365);
  const rows = (kind) => db.prepare('SELECT name, title, region FROM events WHERE kind = ? AND time >= ?').all(kind, since);
  const quakesFrom = quakeCoverageFrom();
  return {
    seismic: { window: WINDOW, minDays: MIN_DAYS, minTotal: MIN_TOTAL, minActive: MIN_ACTIVE, volcanoes: seismicPatterns(volcanoes) },
    sizes: { minEruptions: MIN_ERUPTIONS, volcanoes: sizePatterns(volcanoes) },
    provinces: { rows: provinceProfiles(volcanoes, rows('earthquake'), rows('ground')), since, quakesFrom: quakesFrom > since ? quakesFrom : null },
    meta,
  };
}
