import { useEffect, useMemo, useRef, useState } from 'react';
import {
  History,
  MapPinned,
  Ruler,
  Info,
  Filter,
  RotateCcw,
  LoaderCircle,
  ChevronRight,
  CalendarRange,
  X,
  Play,
  Pause,
  Layers3,
  CircleDot,
  Grid3x3,
  ArrowDownToLine,
  CalendarClock,
} from 'lucide-react';
import { api, monthLabel, fmtTime } from './api';
import { useAsync, ErrorBox, Panel, StatusBadge } from './components';
import { ChartCard, ColumnChart, HBars, DataTable, fmt } from './charts';
import { ActivityCards, Insights } from './AnalysisSummary';
import { QuakeIcon, LandslideIcon, TsunamiIcon, VolcanoIcon, HAZARD_COLOR, STATUS_COLOR } from './icons';
import { ANALYSIS } from './palette';
import { CircleMarker, Polygon, tip } from './leaflet';
import MapView from './MapView';
import Patterns from './Patterns';

const fmtDay = (ymd) => new Date(`${ymd}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
const MONTHS_FULL = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const monthFull = (ym) => `${MONTHS_FULL[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const MAG_ORDER = ['<5', '5–5,9', '6–6,9', '≥7'];
const magBin = (m) => (m == null ? null : m < 5 ? '<5' : m < 6 ? '5–5,9' : m < 7 ? '6–6,9' : '≥7');
const DEPTH_CLASSES = [
  { key: 'dangkal', label: 'Dangkal (< 60 km)', test: (d) => d < 60 },
  { key: 'menengah', label: 'Menengah (60–300 km)', test: (d) => d >= 60 && d <= 300 },
  { key: 'dalam', label: 'Dalam (> 300 km)', test: (d) => d > 300 },
];
const DENSITY = ['rgba(242,106,27,.22)', 'rgba(242,106,27,.38)', 'rgba(242,106,27,.54)', 'rgba(242,106,27,.7)', 'rgba(242,106,27,.88)'];

const plain = (s) => String(s || '').replace(/^(KABUPATEN|KOTA)\s+/i, '');
const titleCase = (s) => String(s || '').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const norm = (s) =>
  String(s || '')
    .toUpperCase()
    .replace(/^(KABUPATEN|KAB\.?|KOTA ADM\.?|KOTA|DAERAH ISTIMEWA|DI|DKI)\s+/, '')
    .replace(/[^A-Z]/g, '');
// Hanya kejadian berkoordinat wajar di wilayah Indonesia (sumber kadang memberi 0,0)
const inRegion = (e) => Number.isFinite(e?.lat) && Number.isFinite(e?.lng) && !(e.lat === 0 && e.lng === 0) && e.lat >= -15 && e.lat <= 10 && e.lng >= 90 && e.lng <= 145;
const geo = (list) => (list || []).filter(inRegion);
const ym = (e) => String(e.time || '').slice(0, 7);
const sum = (a) => a.reduce((s, v) => s + (v || 0), 0);

function monthlyRows(series) {
  return series.map((m) => ({ key: m.month, label: monthLabel(m.month), short: monthLabel(m.month).slice(0, 3), value: m.count, partial: m.partial, noData: m.noData, incomplete: m.incomplete }));
}

/** Data yang tetap menampilkan hasil sebelumnya saat memuat ulang (tanpa lompatan tata letak). */
function useKeyedAsync(fn, key) {
  const [state, setState] = useState({ data: null, error: null, key: null });
  const latest = useRef(key);
  useEffect(() => {
    latest.current = key;
    fn()
      .then((data) => latest.current === key && setState({ data, error: null, key }))
      .catch((error) => latest.current === key && setState((s) => ({ ...s, error, key })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { ...state, pending: state.key !== key };
}

/** Cari id wilayah dari nama (dipakai agar baris peringkat bisa diklik untuk menyaring). */
function findArea(list, name) {
  const up = String(name || '').toUpperCase();
  const exact = list.find((a) => String(a.name).toUpperCase() === up);
  if (exact) return exact;
  const n = norm(name);
  const hits = list.filter((a) => norm(a.name) === n);
  return hits.length === 1 ? hits[0] : null;
}

/** Bilah filter lengket: provinsi → kabupaten/kota → kecamatan (MAGMA /api/v2/area), jejak wilayah & bulan terpilih. */
function FilterBar({ lists, prov, city, dist, onChange, pending, month, onClearMonth, updatedAt, stale }) {
  const { provinces, cities, districts } = lists;
  const crumbs = [
    { label: 'Indonesia', to: {} },
    prov && { label: titleCase(provinces.find((p) => p.id === prov)?.name || '…'), to: { prov } },
    city && { label: titleCase(cities.find((c) => c.id === city)?.name || '…'), to: { prov, city } },
    dist && { label: titleCase(districts.find((d) => d.id === dist)?.name || '…'), to: { prov, city, dist } },
  ].filter(Boolean);
  return (
    <div className="filter-bar" role="group" aria-label="Filter wilayah dan waktu">
      <div className="filter-row">
        <Filter size={16} className="muted" />
        <select value={prov || ''} onChange={(e) => onChange({ prov: e.target.value || null })} aria-label="Provinsi">
          <option value="">Seluruh Indonesia</option>
          {provinces.map((p) => (
            <option key={p.id} value={p.id}>
              {titleCase(p.name)}
            </option>
          ))}
        </select>
        <select value={city || ''} onChange={(e) => onChange({ prov, city: e.target.value || null })} disabled={!prov} aria-label="Kabupaten/kota">
          <option value="">Semua kabupaten/kota</option>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>
              {titleCase(c.name)}
            </option>
          ))}
        </select>
        <select value={dist || ''} onChange={(e) => onChange({ prov, city, dist: e.target.value || null })} disabled={!city} aria-label="Kecamatan">
          <option value="">Semua kecamatan</option>
          {districts.map((d) => (
            <option key={d.id} value={d.id}>
              {titleCase(d.name)}
            </option>
          ))}
        </select>
        {pending && (
          <span className="small muted inline-ico">
            <LoaderCircle size={14} className="spin" /> Memuat…
          </span>
        )}
        <span className="filter-updated small muted">
          <CalendarClock size={13} /> {updatedAt ? `${stale ? 'Data lama, dari' : 'Diperbarui'} ${fmtTime(updatedAt)}` : ''} · MAGMA Indonesia, PVMBG
        </span>
      </div>
      <div className="filter-crumbs">
        <nav aria-label="Wilayah terpilih" className="crumbs">
          {crumbs.map((c, i) => (
            <span key={i} className="crumb">
              {i > 0 && <ChevronRight size={13} className="muted" />}
              {i < crumbs.length - 1 ? (
                <button type="button" onClick={() => onChange(c.to)}>
                  {c.label}
                </button>
              ) : (
                <b>{c.label}</b>
              )}
            </span>
          ))}
        </nav>
        {month && (
          <span className="chip-active">
            <CalendarRange size={13} /> {monthFull(month)}
            <button type="button" onClick={onClearMonth} aria-label="Hapus filter bulan">
              <X size={12} />
            </button>
          </span>
        )}
        {prov && (
          <button className="btn ghost sm" onClick={() => onChange({})}>
            <RotateCcw size={13} /> Reset wilayah
          </button>
        )}
      </div>
    </div>
  );
}

/** Pilihan bulan yang ringkas (dropdown), opsional dengan tombol putar bulan demi bulan. */
function MonthSelect({ months, month, setMonth, playable = false, id }) {
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return undefined;
    const t = setInterval(() => {
      setMonth((cur) => {
        const i = months.findIndex((m) => m.month === cur);
        if (i >= months.length - 1) {
          setPlaying(false);
          return cur;
        }
        return months[i + 1].month;
      });
    }, 1100);
    return () => clearInterval(t);
  }, [playing, months, setMonth]);
  function togglePlay() {
    if (playing) return setPlaying(false);
    if (!month || month === months[months.length - 1].month) setMonth(months[0].month);
    setPlaying(true);
  }
  return (
    <div className="month-select">
      <label htmlFor={id} className="ms-label">
        <CalendarRange size={14} /> Bulan
      </label>
      <select id={id} value={month || ''} onChange={(e) => (setPlaying(false), setMonth(e.target.value || null))}>
        <option value="">12 bulan terakhir</option>
        {months.map((m) => (
          <option key={m.month} value={m.month}>
            {monthFull(m.month)}
            {m.partial ? ' (berjalan)' : ''}
          </option>
        ))}
      </select>
      {playable && (
        <button type="button" className={`btn sm ${playing ? 'on' : ''}`} onClick={togglePlay} aria-label={playing ? 'Jeda animasi bulanan' : 'Putar sebaran per bulan'}>
          {playing ? <Pause size={14} /> : <Play size={14} />} {playing ? 'Jeda' : 'Putar'}
        </button>
      )}
    </div>
  );
}

/** Peta sebaran: titik (ukuran = magnitudo) atau kepadatan grid, tersaring jenis & bulan. */
function SpatialMap({ d, regional, regionName, eqEvents, gmEvents, regionVolcanoes, focus, month, setMonth }) {
  const [mode, setMode] = useState('points');
  const [kinds, setKinds] = useState({ eq: true, gm: true });
  const inMonth = (e) => !month || ym(e) === month;
  const eq = kinds.eq ? eqEvents.filter(inMonth) : [];
  const gm = kinds.gm ? gmEvents.filter(inMonth) : [];
  const cell = !regional ? 1 : d.region.city ? 0.1 : 0.25;
  const grid = useMemo(() => {
    if (mode !== 'density') return [];
    const map = new Map();
    for (const [e, k] of [...eq.map((e) => [e, 'eq']), ...gm.map((e) => [e, 'gm'])]) {
      const gy = Math.floor(e.lat / cell);
      const gx = Math.floor(e.lng / cell);
      const key = `${gy}:${gx}`;
      const c = map.get(key) || { gy, gx, eq: 0, gm: 0 };
      c[k]++;
      map.set(key, c);
    }
    return [...map.values()];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, cell, month, kinds, eqEvents, gmEvents]);
  const gmax = Math.max(1, ...grid.map((c) => c.eq + c.gm));
  const cls = (n) => Math.min(DENSITY.length - 1, Math.floor(((n - 1) / gmax) * DENSITY.length));
  const steps = DENSITY.map((_, i) => Math.max(1, Math.ceil((i * gmax) / DENSITY.length)));
  const open = (url) => url && window.open(url, '_blank', 'noopener');
  const radius = (m) => Math.max(3.5, Math.min(11, 3.5 + ((m ?? 4.5) - 4.5) * 2.4));
  const cellKm = Math.round(cell * 111);

  const legend = (
    <>
      {mode === 'points' ? (
        <div className="ml-row">
          <span>
            <i className="ml-dot" style={{ background: ANALYSIS.earthquake, width: 8, height: 8 }} />
            <i className="ml-dot" style={{ background: ANALYSIS.earthquake, width: 13, height: 13 }} /> Gempa (besar = M)
          </span>
          <span>
            <i className="ml-dot" style={{ background: ANALYSIS.ground, width: 10, height: 10 }} /> Gerakan tanah
          </span>
        </div>
      ) : (
        <div className="ml-density">
          <span className="small">Jumlah kejadian per sel ±{cellKm} km</span>
          <div className="ml-steps">
            {DENSITY.map((c, i) => (
              <span key={c} style={{ background: c }} title={`≥ ${steps[i]}`} />
            ))}
          </div>
          <div className="ml-scale-labels">
            <span>1</span>
            <span>{gmax}</span>
          </div>
        </div>
      )}
      {regionVolcanoes.length > 0 && (
        <div className="ml-row">
          {[1, 2, 3, 4].map((s) => (
            <span key={s}>
              <i className="ml-dot" style={{ background: STATUS_COLOR[s], width: 9, height: 9 }} /> Level {['', 'I', 'II', 'III', 'IV'][s]}
            </span>
          ))}
        </div>
      )}
    </>
  );

  return (
    <Panel
      title={`Persebaran Bencana Geologis${regional ? ` — ${regionName}` : ''}`}
      subtitle={`${month ? monthFull(month) : '12 bulan terakhir'} · ${fmt(eq.length)} kajian gempa · ${fmt(gm.length)} tanggapan gerakan tanah berkoordinat (arsip)`}
      icon={History}
      className="map-panel"
      actions={
        <div className="map-tools">
          <MonthSelect months={d.earthquake.monthly} month={month} setMonth={setMonth} playable id="ms-map" />
          <div className="seg" role="group" aria-label="Mode peta">
            <button type="button" className={mode === 'points' ? 'on' : ''} onClick={() => setMode('points')}>
              <CircleDot size={14} /> Titik
            </button>
            <button type="button" className={mode === 'density' ? 'on' : ''} onClick={() => setMode('density')}>
              <Grid3x3 size={14} /> Kepadatan
            </button>
          </div>
          <div className="kind-toggles" role="group" aria-label="Jenis kejadian">
            <button type="button" className={`kchip ${kinds.eq ? 'on' : ''}`} style={{ '--c': ANALYSIS.earthquake }} aria-pressed={kinds.eq} onClick={() => setKinds((k) => ({ ...k, eq: !k.eq }))}>
              <QuakeIcon size={13} color={ANALYSIS.earthquake} /> Gempa
            </button>
            <button type="button" className={`kchip ${kinds.gm ? 'on' : ''}`} style={{ '--c': ANALYSIS.ground }} aria-pressed={kinds.gm} onClick={() => setKinds((k) => ({ ...k, gm: !k.gm }))}>
              <LandslideIcon size={13} color={ANALYSIS.ground} /> Gerakan tanah
            </button>
          </div>
        </div>
      }
    >
      <div className="map-box">
        <MapView
          volcanoes={regionVolcanoes}
          initialLayers={{ archive: false, volcano: true, radius: regional, earthquake: false, tsunami: false, ground: false, geofence: false, cap: false }}
          hideLayers={['archive', 'earthquake', 'tsunami', 'ground', 'geofence']}
          focus={focus}
          legendContent={legend}
        >
          {mode === 'density' &&
            grid.map((c) => {
              const n = c.eq + c.gm;
              const [s, w] = [c.gy * cell, c.gx * cell];
              return (
                <Polygon
                  key={`g-${c.gy}-${c.gx}-${cell}`}
                  positions={[
                    [s, w],
                    [s + cell, w],
                    [s + cell, w + cell],
                    [s, w + cell],
                  ]}
                  pathOptions={{ color: '#ffb27a', weight: 0.6, opacity: 0.6, fillColor: DENSITY[cls(n)], fillOpacity: 1 }}
                  tooltip={tip(`${n} kejadian dalam sel ±${cellKm} km`, `${c.eq} kajian gempa · ${c.gm} tanggapan gerakan tanah`, month ? monthFull(month) : '12 bulan terakhir')}
                />
              );
            })}
          {mode === 'points' &&
            geo(gm).map((e) => (
              <CircleMarker
                key={`ag-${e.id}`}
                center={[e.lat, e.lng]}
                radius={5}
                pathOptions={{ color: '#141416', weight: 1.5, fillColor: ANALYSIS.ground, fillOpacity: 0.9 }}
                tooltip={tip(`Gerakan tanah · ${titleCase(plain(e.name))}`, e.district ? `Kec. ${titleCase(e.district)}` : null, e.time, 'Klik untuk membuka laporan resmi')}
                onClick={() => open(e.url)}
              />
            ))}
          {mode === 'points' &&
            geo(eq).map((e) => (
              <CircleMarker
                key={`ae-${e.id}`}
                center={[e.lat, e.lng]}
                radius={radius(e.magnitude)}
                pathOptions={{ color: '#141416', weight: 1.5, fillColor: ANALYSIS.earthquake, fillOpacity: 0.82 }}
                tooltip={tip(`Gempa M${e.magnitude ?? '-'} · kedalaman ${e.depthKm ?? '-'} km`, e.name, e.time, 'Klik untuk membuka kajian resmi')}
                onClick={() => open(e.url)}
              />
            ))}
        </MapView>
      </div>
    </Panel>
  );
}

function Skeleton() {
  return (
    <div className="analysis-skel" aria-hidden="true">
      <div className="compare-row">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skel skel-tile" />
        ))}
      </div>
      <div className="skel skel-insights" />
      <div className="grid-2">
        <div className="skel skel-chart" />
        <div className="skel skel-chart" />
      </div>
    </div>
  );
}

export default function AnalysisPage({ query }) {
  const prov = query?.get('prov') || null;
  const city = prov ? query?.get('city') || null : null;
  const dist = city ? query?.get('dist') || null : null;
  const params = useMemo(() => (prov ? { province: prov, ...(city ? { city } : {}), ...(dist ? { district: dist } : {}) } : null), [prov, city, dist]);
  const key = JSON.stringify(params);
  const [month, setMonth] = useState(null);

  const h = useKeyedAsync(() => api.history(params), key);
  const aeq = useKeyedAsync(() => api.archive('earthquake', 365, params), key);
  const agm = useKeyedAsync(() => api.archive('ground', 365, params), key);
  const vol = useAsync(() => api.volcanoes());
  const places = useAsync(() => api.places());
  const provinces = useAsync(() => api.provinces());
  const cities = useAsync(() => (prov ? api.cities(prov) : Promise.resolve({ data: [] })), [prov]);
  const districts = useAsync(() => (city ? api.districts(city) : Promise.resolve({ data: [] })), [city]);
  const lists = { provinces: provinces.data?.data || [], cities: cities.data?.data || [], districts: districts.data?.data || [] };

  function setRegion(r) {
    const qs = new URLSearchParams();
    if (r.prov) qs.set('prov', r.prov);
    if (r.city) qs.set('city', r.city);
    if (r.dist) qs.set('dist', r.dist);
    const s = qs.toString();
    window.location.hash = s ? `#/analisis?${s}` : '#/analisis';
  }

  const d = h.data;
  const regional = Boolean(d?.region);
  const regionName = regional ? titleCase(d.region.label) : 'Seluruh Indonesia';
  const eqEvents = useMemo(() => geo(aeq.data?.events), [aeq.data]);
  const gmEvents = useMemo(() => geo(agm.data?.events), [agm.data]);
  const eqInMonth = month ? eqEvents.filter((e) => ym(e) === month) : eqEvents;
  const regionVolcanoes = useMemo(() => {
    if (!regional || !vol.data) return [];
    const codes = new Set(d.volcano.volcanoes.map((v) => v.code));
    return vol.data.volcanoes.filter((v) => codes.has(v.code));
  }, [regional, vol.data, d]);

  // Fokus peta: sebaran kejadian & gunung di wilayah; bila kosong, pusat provinsi/kota dari data nama wilayah
  const focus = useMemo(() => {
    if (!regional) return null;
    const pts = [...eqEvents, ...gmEvents, ...regionVolcanoes].filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    const zoom = d.region.city ? 9 : 7;
    if (pts.length) return { lat: pts.reduce((s, p) => s + p.lat, 0) / pts.length, lng: pts.reduce((s, p) => s + p.lng, 0) / pts.length, zoom, key };
    const n = (s) => String(s || '').toUpperCase().replace(/^(KABUPATEN|KOTA|DI|DKI)\s+/, '').replace(/[^A-Z]/g, '');
    const target = n(d.region.city || d.region.province);
    const hit = (places.data?.places || []).find(([name, , , kind]) => (d.region.city ? kind > 0 : kind === 0) && n(name).includes(target));
    return hit ? { lat: hit[1], lng: hit[2], zoom, key } : null;
  }, [regional, eqEvents, gmEvents, regionVolcanoes, places.data, d, key]);

  // Baris peringkat yang bisa diklik untuk turun satu tingkat wilayah
  const drillList = !prov ? lists.provinces : !city ? lists.cities : !dist ? lists.districts : [];
  const drill = (name) => {
    const a = findArea(drillList, name);
    if (!a) return undefined;
    return () => (setMonth(null), setRegion(!prov ? { prov: a.id } : !city ? { prov, city: a.id } : { prov, city, dist: a.id }));
  };

  const magRows = MAG_ORDER.map((b) => ({ key: b, label: `M ${b}`, value: eqInMonth.filter((e) => magBin(e.magnitude) === b).length }));
  const withDepth = eqInMonth.filter((e) => Number.isFinite(e.depthKm));
  const depthRows = DEPTH_CLASSES.map((c) => ({ label: c.label, value: withDepth.filter((e) => c.test(e.depthKm)).length }));
  const meanDepth = withDepth.length ? sum(withDepth.map((e) => e.depthKm)) / withDepth.length : null;
  const tsunamiN = eqInMonth.filter((e) => e.tsunami).length;
  const periodText = month ? monthFull(month) : '12 bulan terakhir';

  const gmSourceNote = d?.ground.source === 'arsip' ? 'dari arsip GEO-SENTINEL (filter resmi hanya sampai kabupaten/kota)' : 'total resmi per rentang tanggal (filter wilayah MAGMA)';

  return (
    <div className="page wide analysis">
      <div className="page-head">
        <div>
          <div className="eyebrow">Distribusi & frekuensi · {regionName}</div>
          <h2>Analisis riwayat kejadian</h2>
          <p className="muted">
            Frekuensi bulanan 12 bulan terakhir, sebaran spasial, dan perbandingan aktivitas terbaru dengan riwayat. Pilih bulan dari menu atau klik batang grafik untuk menyaring peta, dan
            klik nama wilayah untuk memperinci. Ini perbandingan statistik jumlah laporan resmi, bukan penilaian atau prakiraan tingkat bahaya.
          </p>
        </div>
      </div>

      <FilterBar lists={lists} prov={prov} city={city} dist={dist} onChange={(r) => (setMonth(null), setRegion(r))} pending={h.pending && Boolean(h.data)} month={month} onClearMonth={() => setMonth(null)} updatedAt={d?.stale ? d.dataAt : d?.generatedAt} stale={d?.stale} />

      {!d && !h.error && (
        <>
          <div className="small muted inline-ico load-note">
            <LoaderCircle size={14} className="spin" /> Menghitung frekuensi dari arsip MAGMA (pertama kali bisa ±30 detik)…
          </div>
          <Skeleton />
        </>
      )}
      <ErrorBox error={h.error} />
      {d && (
        <div className={`analysis-body ${h.pending ? 'is-pending' : ''}`}>
          <SpatialMap d={d} regional={regional} regionName={regionName} eqEvents={eqEvents} gmEvents={gmEvents} regionVolcanoes={regionVolcanoes} focus={focus} month={month} setMonth={setMonth} />

          <h3 className="sec-title">
            <CalendarRange size={17} /> Perbandingan Aktivitas Terbaru dengan Riwayat Bencana
          </h3>
          <ActivityCards d={d} regional={regional} regionName={regionName} />

          {d.earthquake.coverageFrom && (
            <div className="callout warn">
              <Info size={16} />
              <span>
                Arsip kajian gempa di sumber MAGMA kosong sebelum <b>{fmtDay(d.earthquake.coverageFrom)}</b>. Bulan tanpa data ditandai "–", bukan 0, dan tidak ikut dihitung dalam rata-rata.
              </span>
            </div>
          )}

          <h3 className="sec-title">
            <History size={17} /> Analisis Tren
            <span className="sec-hint muted">Klik batang bulan untuk menyaring peta dan grafik karakter bencana</span>
          </h3>
          <div className="grid-2">
            <ChartCard
              title={`Frekuensi kajian gempa bumi per bulan${regional ? ` — ${regionName}` : ''}`}
              subtitle={
                regional
                  ? 'Dari arsip kajian, dicocokkan dengan lokasi episentrum · garis putus = rata-rata bulan penuh · arsir = bulan berjalan'
                  : 'Gempa merusak/dirasakan & M ≥ 5 yang dikaji PVMBG · garis putus = rata-rata bulan penuh · arsir = bulan berjalan'
              }
              icon={QuakeIcon}
              accent={ANALYSIS.earthquake}
              table={{ columns: ['Bulan', 'Jumlah'], rows: d.earthquake.monthly.map((m) => [monthLabel(m.month) + (m.partial ? ' (berjalan)' : m.incomplete ? ' (tidak lengkap)' : ''), m.noData ? 'tidak ada data di sumber' : fmt(m.count)]) }}
            >
              <ColumnChart data={monthlyRows(d.earthquake.monthly)} mean={d.earthquake.baselineMonthlyMean} unit="kajian" color={ANALYSIS.earthquake} selectedKey={month} onSelect={setMonth} />
            </ChartCard>
            <ChartCard
              title={`Frekuensi tanggapan gerakan tanah per bulan${regional ? ` — ${regionName}` : ''}`}
              subtitle={`${regional ? gmSourceNote : 'Laporan gerakan tanah PVMBG menurut tanggal laporan, termasuk kajian lahan relokasi'} · garis putus = rata-rata bulan penuh · arsir = bulan berjalan`}
              icon={LandslideIcon}
              accent={ANALYSIS.ground}
              table={{ columns: ['Bulan', 'Jumlah'], rows: d.ground.monthly.map((m) => [monthLabel(m.month) + (m.partial ? ' (berjalan)' : ''), fmt(m.count)]) }}
            >
              <ColumnChart data={monthlyRows(d.ground.monthly)} mean={d.ground.baselineMonthlyMean} unit="tanggapan" color={ANALYSIS.ground} selectedKey={month} onSelect={setMonth} />
            </ChartCard>
          </div>

          <div className="sec-head">
            <h3 className="sec-title">
              <MapPinned size={17} /> Persebaran dan Karakter Bencana
            </h3>
            <MonthSelect months={d.earthquake.monthly} month={month} setMonth={setMonth} id="ms-char" />
          </div>
          <div className="grid-2">
            <ChartCard
              title={regional ? 'Lokasi episentrum terbanyak' : 'Provinsi dengan kajian gempa terbanyak'}
              subtitle={`365 hari${month ? ' (tidak terpengaruh pilihan bulan)' : ''}, ${regional ? 'dari arsip GEO-SENTINEL' : 'dicocokkan dari lokasi episentrum pada arsip'}${drillList.length ? ' · klik baris untuk memperinci' : ''}`}
              icon={MapPinned}
              accent={ANALYSIS.earthquake}
              table={{ columns: ['Wilayah', 'Jumlah'], rows: d.earthquake.byRegion.map((r) => [r.region, r.n]) }}
            >
              {d.earthquake.byRegion.length ? (
                <HBars rows={d.earthquake.byRegion.map((r) => ({ label: titleCase(r.region), value: r.n, onSelect: drill(r.region) }))} color={ANALYSIS.earthquake} total={d.earthquake.total365 || undefined} unit="kajian" />
              ) : (
                <div className="empty-note">Tidak ada kajian gempa di wilayah ini dalam 365 hari.</div>
              )}
            </ChartCard>
            <ChartCard
              title={regional ? (d.region.city ? 'Kecamatan dengan tanggapan gerakan tanah' : 'Kabupaten/kota dengan tanggapan gerakan tanah') : 'Provinsi dengan tanggapan gerakan tanah terbanyak'}
              subtitle={`365 hari${month ? ' (tidak terpengaruh pilihan bulan)' : ''}, dari arsip GEO-SENTINEL${drillList.length ? ' · klik baris untuk memperinci' : ''}`}
              icon={MapPinned}
              accent={ANALYSIS.ground}
              table={{ columns: ['Wilayah', 'Jumlah'], rows: d.ground.byRegion.map((r) => [r.region, r.n]) }}
            >
              {d.ground.byRegion.length ? (
                <HBars rows={d.ground.byRegion.map((r) => ({ label: titleCase(plain(r.region)), value: r.n, onSelect: drill(r.region) }))} color={ANALYSIS.ground} total={d.ground.total365 || undefined} unit="tanggapan" />
              ) : (
                <div className="empty-note">Tidak ada tanggapan gerakan tanah tercatat di wilayah ini dalam 365 hari.</div>
              )}
            </ChartCard>
            <ChartCard
              title="Distribusi magnitudo"
              subtitle={`Kajian gempa · ${periodText}${regional ? ` — ${regionName}` : ''}`}
              icon={Ruler}
              accent={ANALYSIS.magnitude}
              table={{ columns: ['Magnitudo', 'Jumlah'], rows: magRows.map((r) => [r.label, r.value]) }}
            >
              {eqInMonth.length ? (
                <>
                  <ColumnChart data={magRows} unit="gempa" color={ANALYSIS.magnitude} height={150} />
                  <div className="small muted inline-ico">
                    <TsunamiIcon size={14} color={HAZARD_COLOR.tsunami} />{' '}
                    {tsunamiN
                      ? `${tsunamiN} kajian dinyatakan berpotensi tsunami (${periodText}).`
                      : 'Sumber tidak menandai potensi tsunami pada kajian ini. Itu bukan berarti tidak ada tsunami.'}
                  </div>
                </>
              ) : (
                <div className="empty-note">Tidak ada kajian gempa pada {periodText}.</div>
              )}
            </ChartCard>
            <ChartCard
              title="Distribusi kedalaman"
              subtitle={`Kajian gempa · ${periodText} · kelas kedalaman hiposenter yang umum dipakai`}
              icon={ArrowDownToLine}
              accent={ANALYSIS.depth}
              table={{ columns: ['Kelas kedalaman', 'Jumlah'], rows: depthRows.map((r) => [r.label, r.value]) }}
            >
              {withDepth.length ? (
                <>
                  <HBars rows={depthRows} color={ANALYSIS.depth} total={withDepth.length} unit="gempa" />
                  <div className="small muted inline-ico">
                    <Layers3 size={14} /> Rata-rata kedalaman {fmt(meanDepth, 0)} km dari {fmt(withDepth.length)} kajian.
                  </div>
                </>
              ) : (
                <div className="empty-note">Tidak ada data kedalaman pada {periodText}.</div>
              )}
            </ChartCard>
          </div>

          {regional && (
            <Panel title={`Gunung api di ${regionName}`} subtitle="Status resmi dan jumlah laporan letusan 30 hari terakhir (gunung Level II ke atas)" icon={VolcanoIcon}>
              {d.volcano.volcanoes.length ? (
                <DataTable
                  columns={['Gunung api', 'Status resmi', 'Kabupaten', 'Letusan 30 hari']}
                  rows={d.volcano.volcanoes.map((v) => [
                    <a key="n" href={`#/gunung/${v.code}`}>
                      {v.name}
                    </a>,
                    <StatusBadge key="s" status={v.status} label={v.statusLabel} />,
                    v.regency === String(v.regency || '').toUpperCase() ? titleCase(String(v.regency).replace(/KABUPATEN /g, '')) : v.regency,
                    v.eruptions30 == null ? '–' : fmt(v.eruptions30),
                  ])}
                />
              ) : (
                <div className="empty-note">Tidak ada gunung api aktif di wilayah ini.</div>
              )}
            </Panel>
          )}

          <Insights d={d} eqEvents={eqEvents} regional={regional} regionName={regionName} cityLevel={Boolean(d.region?.city)} />

          {!regional && <Patterns />}

          <div className="small muted inline-ico source-note">
            <Info size={14} />
            Arsip: {d.archive.earthquake.stored} kajian gempa{d.archive.earthquake.done ? '' : ' (masih diunduh bertahap)'}, {d.archive.ground.stored} tanggapan gerakan tanah
            {d.archive.ground.done ? '' : ' (masih diunduh bertahap)'}.{' '}
            {regional
              ? 'Gerakan tanah per provinsi/kabupaten memakai filter wilayah resmi MAGMA; gempa dicocokkan dari lokasi episentrum pada kajian.'
              : 'Frekuensi bulanan dihitung langsung dari total resmi per rentang tanggal.'}{' '}
            Sumber: MAGMA Indonesia, PVMBG · {d.stale ? 'data lama, dari' : 'diperbarui'} {d.generatedAt ? fmtTime(d.stale ? d.dataAt : d.generatedAt) : '-'}.
          </div>
        </div>
      )}
    </div>
  );
}
