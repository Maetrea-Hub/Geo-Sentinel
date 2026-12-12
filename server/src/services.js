// Lapisan data: membungkus endpoint MAGMA dengan cache + normalisasi.
import { cached, inUserRequest } from './magma.js';
import { distanceKm, bearingDeg, compassName, parseRecommendation, sectorReachKm, stripHtml } from './geo.js';
import { storeEarthquakes, storeGroundMovements, storeEruptions, archiveForPoint, groundKind, quakeCoverageFrom } from './history.js';
import { sameRegency } from './regions.js';
import { activeAlerts, capContains, getLatestVonaCap, fetchFeed } from './cap.js';
import { pointZones } from './wms.js';
import { withCameraUrls, withHelicorderUrls } from './media.js';
import { compassToDeg, compassName as compassNameId, eventCoord } from './geo.js';

const MIN = 60_000;
export const TTL = {
  volcanoList: 10 * MIN,
  volcanoVar: 15 * MIN,
  statusDate: 10 * MIN,
  earthquakes: 2 * MIN,
  groundMovement: 5 * MIN,
  ven: 5 * MIN,
  myLocation: 30 * 24 * 60 * MIN, // zona KRB bersifat statis
  visual: 5 * MIN,
  helicorder: 5 * MIN,
  venHistory: 30 * MIN,
  pressRelease: 60 * MIN,
  capFeed: 1 * MIN,
};

export const STATUS_LABEL = {
  1: 'Level I (Normal)',
  2: 'Level II (Waspada)',
  3: 'Level III (Siaga)',
  4: 'Level IV (Awas)',
};

/** Metadata kesegaran data yang wajib ikut ke UI (Ketentuan Teknis §8). */
function meta(r, ttl) {
  const ageMs = Date.now() - r.fetchedAt;
  return {
    source: 'MAGMA Indonesia, PVMBG',
    fetchedAt: new Date(r.fetchedAt).toISOString(),
    stale: r.stale || ageMs > ttl * 2,
  };
}

// ---------- Gunung api ----------
const DAY = 24 * 60 * MIN;
const REPORT_REFRESH_DAYS = 3; // laporan di daftar lebih tua dari ini → periksa laporan per gunung
const REPORT_OLD_DAYS = 7; // masih lebih tua dari ini → tanggal laporan ditonjolkan di tampilan
const reportAgeDays = (ymd) => Math.floor((Date.now() - Date.parse(`${ymd}T00:00:00+07:00`)) / DAY);

/**
 * Daftar VAR resmi kadang tertinggal untuk gunung tertentu (mis. Ibu berhenti di Juli, padahal laporan per gunungnya
 * terbit tiap hari). Untuk gunung seperti itu, pakai laporan terbaru dari /var/:code.
 */
async function newerReports(vars) {
  const late = (vars || []).filter((v) => v.gunung_api?.code && v.laporan_terakhir?.tanggal && reportAgeDays(v.laporan_terakhir.tanggal) > REPORT_REFRESH_DAYS);
  const one = async (v) => {
    const job = cached(`/api/v2/volcano/var/${v.gunung_api.code}`, { ttl: 60 * MIN, query: { page: 1 } }).catch(() => null);
    // Permintaan pengguna tidak boleh tertahan lama oleh pengayaan ini; pemantau yang menyiapkan salinannya
    const r = await (inUserRequest() ? Promise.race([job, new Promise((ok) => setTimeout(ok, 4000, null))]) : job);
    const top = (r?.data?.data || []).filter((x) => x.laporan_terakhir?.tanggal).sort((a, b) => b.laporan_terakhir.tanggal.localeCompare(a.laporan_terakhir.tanggal))[0];
    return top && top.laporan_terakhir.tanggal > v.laporan_terakhir.tanggal ? [v.gunung_api.code, top] : null;
  };
  return new Map((await Promise.all(late.map(one))).filter(Boolean));
}

export async function getVolcanoes() {
  const [list, vars, statusDate] = await Promise.all([
    cached('/api/v2/volcano/list', { ttl: TTL.volcanoList }),
    cached('/api/v2/volcano/var', { ttl: TTL.volcanoVar }),
    cached('/api/v2/volcano/list/status-date', { ttl: TTL.statusDate }),
  ]);
  const varByCode = new Map((vars.data || []).map((v) => [v.gunung_api?.code, v]));
  for (const [code, v] of await newerReports(vars.data)) varByCode.set(code, v);
  const sinceByName = new Map();
  for (const lvl of statusDate.data?.latest || []) {
    for (const g of lvl.daftar_gunungapi || []) sinceByName.set(g.name, g.date);
  }
  const volcanoes = (list.data || []).map((g) => {
    const v = varByCode.get(g.ga_code);
    const lap = v?.laporan_terakhir;
    const rec = parseRecommendation(lap?.rekomendasi);
    return {
      code: g.ga_code,
      smithsonianId: g.smithsonian_id,
      name: g.ga_nama_gapi,
      province: g.ga_prov_gapi,
      regency: g.ga_kab_gapi,
      lat: g.ga_lat_gapi,
      lng: g.ga_lon_gapi,
      elevation: g.ga_elev_gapi,
      status: g.ga_status,
      statusLabel: STATUS_LABEL[g.ga_status] || `Level ${g.ga_status}`,
      statusSince: sinceByName.get(g.ga_nama_gapi) || null,
      hasVona: g.has_vona,
      report: lap
        ? {
            noticeNumber: lap.noticenumber,
            date: lap.tanggal,
            old: reportAgeDays(lap.tanggal) > REPORT_OLD_DAYS,
            author: lap.dibuat_oleh,
            visual: lap.visual?.deskripsi || null,
            photo: lap.visual?.foto || null,
            weather: stripHtml(lap.klimatologi?.deskripsi),
            seismic: lap.gempa?.deskripsi || [],
            recommendation: lap.rekomendasi || '',
            url: v.share?.url || null,
          }
        : null,
      radii: rec.radii,
      sectors: rec.sectors,
    };
  });
  const m = meta(list, TTL.volcanoList);
  // Radius & rekomendasi berasal dari VAR, tanggal status dari status-date: bila salah satunya lama, beri label juga
  m.stale ||= vars.stale || statusDate.stale;
  return { volcanoes, meta: m };
}

export async function getVolcano(code) {
  const { volcanoes, meta: m } = await getVolcanoes();
  const v = volcanoes.find((x) => x.code === code);
  if (!v) return null;
  const [visual, heli, ven, press, vona] = await Promise.allSettled([
    cached('/api/v2/volcano/visual', { ttl: TTL.visual, query: { volcano_code: code, page: 0, size: 12 } }),
    cached('/api/v2/volcano/helicorder', { ttl: TTL.helicorder, query: { volcano_code: code, page: 0, size: 6 } }),
    getVenHistory(code),
    cached('/api/v2/press-release', { ttl: TTL.pressRelease, query: { volcode: code, limit: 5 } }),
    getVona(v),
  ]);
  const pick = (r) => (r.status === 'fulfilled' ? r.value : null);
  const vis = pick(visual);
  const hel = pick(heli);
  const pr = pick(press);
  return {
    volcano: v,
    cameras: withCameraUrls(vis?.data?.data?.data || vis?.data?.data || []),
    helicorders: withHelicorderUrls(hel?.data?.data?.data || hel?.data?.data || []),
    // Bagian yang gagal diambil: tampilan menulis "belum bisa dimuat", bukan "tidak ada"
    failed: {
      cameras: !vis,
      helicorders: !hel,
      eruptions: !pick(ven) || pick(ven).failed,
      vona: !pick(vona) || pick(vona).failed,
      pressReleases: !pr,
    },
    eruptions: pick(ven)?.events || [],
    eruptionTotal90d: pick(ven)?.total ?? null,
    vona: pick(vona),
    pressReleases: (pr?.data?.data || []).map((p) => ({ title: p.title, date: p.date, url: p.detail_url })),
    meta: m,
  };
}

// ---------- VONA (Volcano Observatory Notice for Aviation) ----------
/** Tinggi abu dari deskripsi resmi: "... (4276 M) above sea level or ... (600 M) above summit". */
function ashFromDescription(desc) {
  const asl = String(desc || '').match(/\((\d[\d.,]*)\s*M\)\s*above sea level/i);
  const sum = String(desc || '').match(/\((\d[\d.,]*)\s*M\)\s*above summit/i);
  const n = (m) => (m ? Number(m[1].replace(/[.,]/g, '')) : null);
  return { topAslM: n(asl), aboveSummitM: n(sum) };
}
const EN_DIR = (t) => (String(t || '').match(/moving to (?:the )?([a-z ]+?)\.?$/i) || [])[1] || null;

export function normalizeVona(x) {
  const ash = ashFromDescription(x.description);
  const dirEn = EN_DIR(x.vch_other);
  const deg = compassToDeg(dirEn);
  return {
    notice: x.noticenumber,
    issuedLocal: x.issued,
    issuedUtc: x.issued_utc,
    color: x.cu_code,
    prevColor: x.prev_code,
    ashAboveSummitM: ash.aboveSummitM,
    ashTopAslM: ash.topAslM,
    direction: deg != null ? compassNameId(deg) : dirEn,
    directionDeg: deg,
    description: x.description,
    url: x.share?.url || null,
  };
}

/** VONA satu gunung: terbaru (CAP, mencakup hari ini) + riwayat 30 hari (filter v2, s.d. kemarin). */
export async function getVona(v) {
  const wibNow = Date.now() + 7 * 3600_000;
  const end = new Date(wibNow - 24 * 3600_000).toISOString().slice(0, 10);
  const start = new Date(wibNow - 30 * 24 * 3600_000).toISOString().slice(0, 10);
  const [hist, cap] = await Promise.allSettled([
    cached('/api/v2/volcano/vona/filter', { ttl: TTL.venHistory, query: { code: v.code, start_date: start, end_date: end, page: 1 } }),
    v.smithsonianId ? getLatestVonaCap(v.smithsonianId) : Promise.resolve(null),
  ]);
  const history = hist.status === 'fulfilled' ? (hist.value.data?.data || []).map(normalizeVona) : [];
  const total30 = hist.status === 'fulfilled' ? hist.value.data?.meta?.total ?? history.length : null;
  let latest = null;
  const c = cap.status === 'fulfilled' ? cap.value : null;
  // Hanya pakai CAP bila memang untuk gunung ini (beberapa gunung berbagi Smithsonian ID)
  if (c && (!c.headline || c.headline.startsWith(`${v.name} `))) {
    const P = c.parameters || {};
    const ash = ashFromDescription(c.description);
    latest = {
      notice: c.identifier,
      issuedLocal: c.sent,
      color: P.aviation_color_code || null,
      prevColor: P.previous_color_code || null,
      ashAboveSummitM: Number(P.ash_height_m) || ash.aboveSummitM,
      ashTopAslM: ash.topAslM,
      direction: P.ash_direction || null,
      directionDeg: compassToDeg(P.ash_direction),
      ashColor: P.ash_color || null,
      ashIntensity: P.ash_intensity || null,
      expires: c.expires,
      active: c.expires ? Date.parse(c.expires) > Date.now() : Date.now() - Date.parse(c.sent) < DAY,
      circle: c.areas?.[0]?.circles?.[0] || null,
      description: c.description,
      url: c.web,
    };
  } else if (history[0]) latest = { ...history[0], active: false, circle: null }; // area & masa berlaku hanya ada di dokumen CAP
  return { latest, history, total30, through: end, failed: hist.status !== 'fulfilled', source: 'MAGMA Indonesia, PVMBG' };
}

/** VONA terbaru per gunung dari feed CAP (murah: satu feed ter-cache), untuk kartu dashboard. */
export async function latestVonaByVolcano() {
  const { entries } = await fetchFeed();
  const out = {};
  for (const e of entries) {
    if (e.kind !== 'vona') continue;
    const m = (e.title || '').match(/^(.+?)\s+—\s+Volcanic Ash\s+—\s+(GREEN|YELLOW|ORANGE|RED)/);
    if (m && !out[m[1]]) out[m[1]] = { color: m[2], updated: e.updated, notice: e.id };
  }
  return out;
}

// ---------- Rekomendasi teknis & highlight (Geohazard Dashboard) ----------
const REKTEK_KIND = {
  lapsus: 'Laporan khusus gunung api',
  'gerakan-tanah': 'Tanggapan gerakan tanah',
  'analisis-geologi': 'Analisis geologi gempa bumi',
};
const tidy = (t) => String(t || '').replace(/\s+/g, ' ').trim();

export async function getHighlights() {
  const [rek, home] = await Promise.allSettled([
    cached('/api/v2/geohazard-dashboard/rektek', { ttl: 15 * MIN }),
    cached('/api/v2/home/esdm', { ttl: 15 * MIN }),
  ]);
  const items = [];
  if (rek.status === 'fulfilled') {
    for (const [kind, label] of Object.entries(REKTEK_KIND)) {
      const x = rek.value.data?.[kind];
      if (x?.context) items.push({ kind, label, title: tidy(x.context), date: x.date, url: x.url || null });
    }
  }
  let quake = null;
  if (home.status === 'fulfilled') {
    const g = home.value.data?.gempa_bumi;
    if (g?.lokasi) {
      const mag = (g.lokasi.match(/([\d.]+)\s*SR/i) || [])[1];
      quake = { title: tidy(g.lokasi), magnitude: mag ? Number(mag) : null, date: g.date, timeZone: g.zone || 'WIB', url: g.url || null };
    }
  }
  const r = rek.status === 'fulfilled' ? rek.value : home.status === 'fulfilled' ? home.value : null;
  return { recommendations: items, latestQuake: quake, meta: r ? meta(r, 15 * MIN) : null };
}

export async function getVenHistory(code) {
  // API mensyaratkan end_date sebelum hari ini (WIB), jadi riwayat s.d. kemarin
  // digabung dengan daftar letusan terbaru untuk kejadian hari ini.
  const wibNow = Date.now() + 7 * 3600_000;
  const end = new Date(wibNow - 24 * 3600_000).toISOString().slice(0, 10);
  const start = new Date(wibNow - 90 * 24 * 3600_000).toISOString().slice(0, 10);
  const [hist, recent] = await Promise.allSettled([
    cached('/api/v2/volcano/ven/filter', { ttl: TTL.venHistory, query: { code, start_date: start, end_date: end, page: 1 } }),
    getRecentEruptions(),
  ]);
  const byId = new Map();
  if (recent.status === 'fulfilled') for (const e of recent.value.events) if (e.code === code) byId.set(e.id, e);
  if (hist.status === 'fulfilled') for (const e of (hist.value.data?.data || []).map(normalizeVen)) byId.set(e.id, e);
  const events = [...byId.values()].sort((a, b) => String(b.time).localeCompare(String(a.time)));
  storeEruptions(events);
  const m = hist.status === 'fulfilled' ? meta(hist.value, TTL.venHistory) : recent.status === 'fulfilled' ? recent.value.meta : null;
  return { events, total: hist.status === 'fulfilled' ? hist.value.data?.meta?.total ?? null : null, failed: hist.status !== 'fulfilled', meta: m };
}

export function normalizeVen(e) {
  return {
    id: e.id,
    code: e.code_ga,
    name: e.nama_gunung_api,
    lat: eventCoord(e.latitude, e.longitude)[0],
    lng: eventCoord(e.latitude, e.longitude)[1],
    time: e.iso_datetime,
    localTime: `${e.local_datetime} ${e.time_zone || ''}`.trim(),
    level: e.tingkat_aktivitas,
    photo: e.foto || null,
    visual: e.deskripsi?.visual || null,
    instrumental: e.deskripsi?.instrumental || null,
    recommendation: e.rekomendasi || '',
    url: e.share?.url || null,
  };
}

/**
 * Laporan letusan terbaru. Satu halaman sumber hanya berisi 15 laporan, sedangkan dalam 24 jam bisa lebih banyak;
 * dengan `hours`, halaman berikutnya ikut diambil sampai rentang itu tercakup. `complete` = seluruh rentang tercakup.
 */
export async function getRecentEruptions({ hours = 0 } = {}) {
  const r = await cached('/api/v2/volcano/ven', { ttl: TTL.ven, query: { page: 1 } });
  const byId = new Map((r.data?.data || []).map(normalizeVen).map((e) => [e.id, e]));
  let complete = true;
  if (hours) {
    const since = Date.now() - hours * 3600_000;
    const covered = () => Math.min(...[...byId.values()].map((e) => Date.parse(e.time))) < since;
    complete = !byId.size || covered();
    for (let page = 2; !complete && page <= 6; page++) {
      // Halaman lanjutan harus seumur halaman 1; bila tidak, laporan yang bergeser antarhalaman bisa terlewat
      const next = await cached('/api/v2/volcano/ven', { ttl: Date.now() - r.fetchedAt + 5_000, query: { page } }).catch(() => null);
      const more = (next?.data?.data || []).map(normalizeVen);
      if (!more.length) break;
      for (const e of more) if (!byId.has(e.id)) byId.set(e.id, e);
      complete = covered();
    }
  }
  const events = [...byId.values()].sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
  storeEruptions(events);
  return { events, complete, meta: meta(r, TTL.ven) };
}

// ---------- Gempa bumi ----------
export function normalizeEq(e) {
  return {
    id: e.id,
    title: e.judul,
    time: e.local_datetime,
    timeZone: e.time_zone || 'WIB',
    magnitude: e.magnitude,
    depthKm: e.kedalaman,
    lat: eventCoord(e.latitude, e.longitude)[0],
    lng: eventCoord(e.latitude, e.longitude)[1],
    location: e.lokasi,
    nearestCity: e.kota_terdekat,
    mmi: e.intensitas,
    // Hanya "true" yang bermakna. "false" juga dipakai sumber untuk gempa yang menimbulkan tsunami (Laut Flores, 15 Agu 2026),
    // jadi jangan pernah menampilkannya sebagai "tidak berpotensi tsunami".
    tsunamiPotential: e.berpotensi_tsunami === true,
    url: e.share?.url || null,
  };
}

export async function getEarthquakes() {
  const r = await cached('/api/v2/earthquake-tsunami', { ttl: TTL.earthquakes, query: { page: 1 } });
  const events = (r.data?.data || []).map(normalizeEq);
  storeEarthquakes(events);
  return { events, meta: meta(r, TTL.earthquakes) };
}

// ---------- Gerakan tanah ----------
export function normalizeGm(e) {
  return {
    id: e.id,
    kind: groundKind(e.judul),
    title: e.judul,
    time: e.local_datetime, // tanggal LAPORAN, bukan tanggal kejadian
    timeZone: e.time_zone || 'WIB',
    lat: eventCoord(e.latitude, e.longitude)[0],
    lng: eventCoord(e.latitude, e.longitude)[1],
    province: e.provinsi,
    regency: e.kabupaten_kota,
    district: e.kecamatan,
    village: e.kelurahan,
    summary: e.deskripsi,
    recommendation: e.rekomendasi,
    url: e.share?.url || null,
  };
}

export async function getGroundMovements() {
  const r = await cached('/api/v2/ground-movement', { ttl: TTL.groundMovement, query: { page: 1 } });
  const events = (r.data?.data || []).map(normalizeGm);
  storeGroundMovements(events);
  return { events, meta: meta(r, TTL.groundMovement) };
}

// ---------- Geospatial: KRB per titik ----------
let lastPublicCall = 0;
async function throttlePublic() {
  // Endpoint publik mengizinkan 60/detik; kita jauh di bawahnya (≤5/detik).
  const wait = lastPublicCall + 200 - Date.now();
  lastPublicCall = Math.max(Date.now(), lastPublicCall + 200);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}

export async function myLocation(lat, lng) {
  const q = { lat: lat.toFixed(4), lng: lng.toFixed(4) };
  await throttlePublic();
  const r = await cached('/api/public/geohazard/my-location', { ttl: TTL.myLocation, query: q, auth: false });
  return { data: r.data?.data || null, meta: meta(r, TTL.myLocation) };
}

// ---------- Analisis titik (M1 + M2) ----------
const KRB_LABEL = { 1: 'KRB I', 2: 'KRB II', 3: 'KRB III' };

export async function analyzePoint(lat, lng) {
  // Zona resmi tambahan dari layer WMS (zona rekomendasi, prakiraan gerakan tanah bulan ini, potensi tsunami); dimulai lebih dulu agar berjalan bersamaan
  const zonesP = pointZones(lat, lng).catch(() => null);
  const [loc, vol, eq, gm] = await Promise.all([
    myLocation(lat, lng),
    getVolcanoes(),
    getEarthquakes(),
    getGroundMovements(),
  ]);

  const nearbyVolcanoes = vol.volcanoes
    .map((v) => {
      const d = distanceKm(lat, lng, v.lat, v.lng);
      const maxRadius = v.radii[0]?.km || null;
      return {
        code: v.code,
        name: v.name,
        status: v.status,
        statusLabel: v.statusLabel,
        statusSince: v.statusSince,
        reportDate: v.report?.date || null,
        oldReport: Boolean(v.report?.old),
        distanceKm: round(d, 1),
        direction: compassName(bearingDeg(v.lat, v.lng, lat, lng)), // arah titik dilihat dari gunung
        radii: v.radii,
        sectors: v.sectors,
        insideRadius: maxRadius ? d <= maxRadius : null,
        // Di luar lingkaran radius, tetapi masih dalam jarak larangan arah tertentu/aliran sungai: arahnya harus dibaca di teks resmi
        sectorKm: sectorReachKm(v, d),
        marginKm: maxRadius ? round(d - maxRadius, 1) : null,
        lat: v.lat,
        lng: v.lng,
      };
    })
    .filter((v) => v.distanceKm <= 100)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 5);

  // Daftar terbaru dari API (atribut lengkap) digabung dengan arsip 12 bulan: satu halaman API hanya 15 kejadian
  const merged = (live, kind) => [...new Map([...archiveForPoint(kind), ...live].map((e) => [e.id, e])).values()];
  const withDistance = (e) => ({ ...e, distanceKm: e.lat == null ? null : round(distanceKm(lat, lng, e.lat, e.lng), 1) });
  const nearbyEarthquakes = merged(eq.events, 'earthquake')
    .map(withDistance)
    .filter((e) => e.distanceKm != null && e.distanceKm <= 300)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 5);

  const regency = loc.data?.kab_kota || null;
  // Banyak tanggapan tidak mencantumkan koordinat (distanceKm null): cocokkan lewat kabupaten/kota, ditaruh setelah yang berjarak
  const nearbyGround = merged(gm.events, 'ground')
    .map(withDistance)
    .filter((e) => (e.distanceKm != null && e.distanceKm <= 50) || sameRegency(e.regency, regency))
    .sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9) || String(b.time).localeCompare(String(a.time)))
    .slice(0, 5);

  // Area peringatan CAP resmi yang masih berlaku dan mencakup titik ini
  let activeCap = [];
  let capCheck = 'failed';
  try {
    const { alerts, failed, stale } = await activeAlerts({ hours: 24 });
    capCheck = failed ? 'partial' : stale ? 'stale' : 'ok';
    activeCap = alerts
      .filter((c) => capContains(c, lat, lng))
      .map((c) => ({ kind: c.kind, headline: c.headline, expires: c.expires, color: c.parameters?.aviation_color_code || null, url: c.web }))
      // satu entri per jenis & gunung: yang masa berlakunya paling akhir
      .sort((x, y) => Date.parse(y.expires || 0) - Date.parse(x.expires || 0))
      .filter((c, i, arr) => arr.findIndex((o) => o.kind === c.kind && o.headline === c.headline) === i);
  } catch {
    /* CAP tidak tersedia: analisis lain tetap jalan */
  }

  const d = loc.data;
  const officialZones = await zonesP;
  // Titik sudah pasti di dalam zona rekomendasi gunung ini: arah larangannya tidak perlu dicocokkan lagi
  const recName = officialZones?.recommendation?.fields?.find((f) => f.label === 'Gunung api')?.value?.toUpperCase();
  for (const v of nearbyVolcanoes) if (v.name.toUpperCase() === recName) v.sectorKm = null;
  return {
    activeCap,
    officialZones,
    point: { lat, lng, province: d?.provinsi || null, regency },
    hazards: {
      volcano: d?.volcano
        ? { zone: KRB_LABEL[d.volcano.indga] || `KRB ${d.volcano.indga}`, level: d.volcano.indga, volcanoName: d.volcano.namobj, description: d.volcano.remark }
        : null,
      volcanoAdvisory: d?.volcano_advisory || null,
      groundMovement: d?.ground_movement
        ? { susceptibility: d.ground_movement.unsur, description: d.ground_movement.keterangan, zone: d.ground_movement.zona }
        : null,
      earthquake: d?.earthquake ? { zone: d.earthquake.kelas, description: d.earthquake.namobj } : null,
      tsunami: d?.tsunami || null,
    },
    nearbyVolcanoes,
    nearbyEarthquakes,
    nearbyGroundMovements: nearbyGround,
    meta: {
      source: 'MAGMA Indonesia, PVMBG',
      krb: loc.meta,
      volcanoes: vol.meta,
      earthquakes: eq.meta,
      groundMovements: gm.meta,
      quakeArchiveFrom: quakeCoverageFrom(),
      // Mana yang benar-benar berhasil diperiksa: "gagal diperiksa" tidak boleh terbaca sebagai "tidak ada"
      checks: {
        cap: capCheck,
        recommendation: officialZones?.recommendation != null,
        forecast: officialZones?.forecast != null,
      },
    },
  };
}

function round(n, p) {
  const f = 10 ** p;
  return Math.round(n * f) / f;
}
