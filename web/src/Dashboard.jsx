import { useCallback, useEffect, useState, useRef } from 'react';
import { Flame, Crosshair, Cctv, ArrowRight, Activity, MapPinPlus, Radio, Plane, ScrollText, ExternalLink, ChevronLeft, ChevronRight } from 'lucide-react';
import { api, km, fmtTime } from './api';
import { useAsync, PageSource, Loading, ErrorBox, StatusBadge, Panel, NotLoaded } from './components';
import { VolcanoIcon, QuakeIcon, LandslideIcon, STATUS_COLOR, AVIATION_COLOR } from './icons';
import { StackedColumns } from './charts';
import MapView from './MapView';
import QuickActions from './QuickActions';
import Lightbox, { CamCard, byFreshness } from './Lightbox';
import PointAnalysis from './PointAnalysis';
import { mmiMax, mmiLabel } from './glossary';
import { useUsgs, UsgsFeed } from './Usgs';
import { useRainMap } from './RainMap';

const pad = (n) => String(n).padStart(2, '0');
/** Singkatan zona waktu perangkat (WIB/WITA/WIT, atau GMT+x di luar Indonesia). */
const ZONE = new Intl.DateTimeFormat('id-ID', { timeZoneName: 'short' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value || '';

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="hero-top">
      <time className="hero-clock" dateTime={now.toISOString()}>
        {pad(now.getHours())}:{pad(now.getMinutes())}:{pad(now.getSeconds())} <small>{ZONE}</small>
      </time>
      <span className="hero-clock">
        {pad(now.getDate())}/{pad(now.getMonth() + 1)}/{now.getFullYear()}
      </span>
    </div>
  );
}

function Tile({ icon: Icon, value, label, color }) {
  return (
    <div className="tile" style={{ '--c': color }}>
      <Icon size={22} color={color} className="tile-ico" />
      <div className="tile-num">{value ?? '–'}</div>
      <div className="tile-label">{label}</div>
    </div>
  );
}

function SavePoint({ picked, onSaved }) {
  const [label, setLabel] = useState('');
  const [radius, setRadius] = useState(25);
  const [msg, setMsg] = useState(null);
  async function save(e) {
    e.preventDefault();
    try {
      await api.addPoint({ label: label.trim() || 'Titik saya', lat: picked.lat, lng: picked.lng, radius_km: radius });
      setMsg('Tersimpan. Geofence aktif untuk titik ini.');
      setLabel('');
      onSaved?.();
    } catch (err) {
      setMsg(err.message);
    }
  }
  return (
    <form className="save-point" onSubmit={save}>
      <input value={label} maxLength={40} placeholder="Nama titik, mis. Rumah Ibu" onChange={(e) => setLabel(e.target.value)} aria-label="Nama titik" />
      <select value={radius} onChange={(e) => setRadius(Number(e.target.value))} aria-label="Radius geofence">
        {[5, 10, 25, 50, 100].map((r) => (
          <option key={r} value={r}>
            Geofence {r} km
          </option>
        ))}
      </select>
      <button className="btn primary">
        <MapPinPlus size={16} /> Pantau
      </button>
      {msg && <div className="small muted full">{msg}</div>}
    </form>
  );
}

const REC_ICON = { lapsus: VolcanoIcon, 'gerakan-tanah': LandslideIcon, 'analisis-geologi': QuakeIcon };
const REC_COLOR = { lapsus: '#f08a24', 'gerakan-tanah': '#c98b4b', 'analisis-geologi': '#9887ef' };

/**
 * Laporkan sumber & waktu data satu bagian ke Dashboard, untuk satu pernyataan sumber di bagian paling bawah, dan
 * muat ulang bagian itu seperti bagian lain: tiap 5 menit, atau 20 detik bila yang tampil masih data lama.
 */
function useReport(label, { data, reload }, onMeta) {
  const meta = data?.meta;
  const latest = useRef(reload);
  useEffect(() => {
    latest.current = reload;
  });
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === 'visible' && latest.current(), meta?.stale ? 20_000 : 5 * 60_000);
    return () => clearInterval(t);
  }, [meta?.stale]);
  useEffect(() => {
    onMeta(label, meta || null);
    return () => onMeta(label, null);
  }, [label, meta, onMeta]);
}

/** Rekomendasi teknis terbaru PVMBG (Geohazard Dashboard) + gempa terkini. */
function Recommendations({ onMeta }) {
  const h = useAsync(() => api.highlights());
  useReport('rekomendasi teknis', h, onMeta);
  if (h.loading) return <Loading text="Memuat rekomendasi teknis…" />;
  if (h.error) return <ErrorBox error={h.error} onRetry={h.reload} />;
  const d = h.data;
  return (
    <div className="recs">
      <div className="recs-head">
        <ScrollText size={15} /> Rekomendasi teknis terbaru
      </div>
      {d.recommendations.map((r) => {
        const Icon = REC_ICON[r.kind] || ScrollText;
        return (
          <a key={r.kind} className="rec-card" href={r.url || '#'} target="_blank" rel="noreferrer" style={{ '--c': REC_COLOR[r.kind] }}>
            <span className="rec-ico">
              <Icon size={22} color={REC_COLOR[r.kind]} />
            </span>
            <span className="grow">
              <span className="eyebrow">{r.label}</span>
              <span className="rec-title">{r.title}</span>
              <span className="small muted">
                {r.date} · Baca rekomendasi resmi <ExternalLink size={11} />
              </span>
            </span>
          </a>
        );
      })}
      {d.latestQuake && (
        <div className="feed-item">
          <QuakeIcon size={18} color="#9887ef" />
          <div>
            <b>Gempa terkini{d.latestQuake.magnitude ? ` · ${d.latestQuake.magnitude} SR` : ''}</b>
            <div className="small">{d.latestQuake.title}</div>
            <div className="small muted">
              {d.latestQuake.date} {d.latestQuake.timeZone}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Semua kamera gunung api Level III ke atas, dikelompokkan per gunung (status tertinggi dulu). */
function CameraGrid({ cams, elevated = [] }) {
  const [open, setOpen] = useState(null);
  if (cams.loading) return <Loading text="Memuat kamera…" />;
  if (cams.error) return <ErrorBox error={cams.error} onRetry={cams.reload} />;
  const groups = Object.values(
    (cams.data?.cameras || [])
      .filter((c) => c.urls?.[0])
      .reduce((acc, c) => {
        const g = (acc[c.volcano_code] ||= { code: c.volcano_code, name: c.volcano_name, status: c.status, statusLabel: c.statusLabel, items: [] });
        g.items.push({ id: c.id, src: c.urls[0], title: `${c.volcano_name} · ${c.station}`, subtitle: c.statusLabel, tag: c.sensor, time: c.captured_at });
        return acc;
      }, {})
  );
  for (const g of groups) {
    g.items.sort(byFreshness);
    g.newest = Math.max(...g.items.map((c) => Date.parse(String(c.time || '').replace(' ', 'T')) || 0));
  }
  // Status tertinggi dulu; bila sama, gunung dengan gambar terbaru di atas
  groups.sort((a, b) => b.status - a.status || b.newest - a.newest || a.name.localeCompare(b.name));
  const starts = groups.map((_, i) => groups.slice(0, i).reduce((n, g) => n + g.items.length, 0));
  const items = groups.flatMap((g) => g.items); // urutan geser di penampil = urutan tampilan
  const withCams = new Set(groups.map((g) => g.code));
  const failed = cams.data?.failed || [];
  const noCams = elevated.filter((v) => v.status >= 3 && !withCams.has(v.code) && !failed.includes(v.name));
  if (!items.length && failed.length) return <NotLoaded what={`Kamera ${failed.join(', ')}`} />;
  if (!items.length) return <div className="muted small pad">Tidak ada kamera dari gunung api berstatus Level III ke atas saat ini.</div>;
  return (
    <>
      {groups.map((g, gi) => {
        const start = starts[gi];
        return (
          <div key={g.code} className="cam-group">
            <div className="cam-group-head">
              <i style={{ background: STATUS_COLOR[g.status] }} />
              <b>{g.name}</b>
              <span className="muted">
                {g.statusLabel} · {g.items.length} kamera
              </span>
              <a href={`#/gunung/${g.code}`} className="cam-group-link">
                Detail →
              </a>
            </div>
            <div className="cam-grid">
              {g.items.map((c, i) => (
                <CamCard key={c.id} cam={c} onOpen={() => setOpen(start + i)} />
              ))}
            </div>
          </div>
        );
      })}
      {failed.length > 0 && <NotLoaded what={`Kamera ${failed.join(', ')}`} />}
      {noCams.length > 0 && (
        <div className="muted small cam-none">
          Belum ada kamera dari sumber MAGMA untuk: {noCams.map((v) => v.name).join(', ')}.
        </div>
      )}
      {open != null && <Lightbox items={items} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
}

/** Pemilih gunung bergaya carousel: "‹ Semeru ›" — satu tombol ringkas yang tidak pernah terlipat. */
function VolcanoStepper({ options, sel, onSelect }) {
  const i = Math.max(0, options.findIndex((v) => v.code === sel));
  const cur = options[i];
  if (!cur) return null;
  const go = (d) => {
    const n = i + d;
    if (n >= 0 && n < options.length) onSelect(options[n].code);
  };
  return (
    <div
      className="stepper"
      role="group"
      aria-label="Pilih gunung api"
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') go(-1);
        if (e.key === 'ArrowRight') go(1);
      }}
    >
      <button className="step-btn" onClick={() => go(-1)} aria-label={i > 0 ? `Sebelumnya: ${options[i - 1].name}` : 'Sebelumnya'} style={{ visibility: i > 0 ? 'visible' : 'hidden' }}>
        <ChevronLeft size={16} />
      </button>
      <span className="step-cur" aria-live="polite" title={`${cur.name} · ${cur.statusLabel}`}>
        {cur.name}
      </span>
      <button className="step-btn" onClick={() => go(1)} aria-label={i < options.length - 1 ? `Berikutnya: ${options[i + 1].name}` : 'Berikutnya'} style={{ visibility: i < options.length - 1 ? 'visible' : 'hidden' }}>
        <ChevronRight size={16} />
      </button>
    </div>
  );
}

function SeismicPanel({ elevated, onMeta }) {
  // Mengikuti status resmi terbaru (data overview dimuat ulang tiap 5 menit): gunung Level III ke atas.
  // Bila tidak ada, tampilkan maksimal 3 gunung Level II dan beri tahu pengguna.
  const top = elevated.filter((v) => v.status >= 3);
  const fallback = top.length === 0;
  const options = fallback ? elevated.slice(0, 3) : top;
  const [code, setCode] = useState(null);
  // Pilihan pengguna hanya dipakai selama gunung itu masih memenuhi syarat (mis. status turun dari Level III → kembali ke pilihan pertama)
  const sel = options.some((v) => v.code === code) ? code : options[0]?.code;
  const act = useAsync(() => (sel ? api.activity(sel, 14) : Promise.resolve(null)), [sel]);
  const d = act.data;
  useReport('kegempaan gunung api', act, onMeta);
  return (
    <Panel
      title="Aktivitas kegempaan gunung api"
      subtitle={
        fallback
          ? 'Tidak ada gunung api Level III ke atas saat ini; menampilkan gunung Level II. Jumlah gempa vulkanik harian per jenis dari laporan resmi (14 hari).'
          : 'Gunung api Level III ke atas (mengikuti status resmi terbaru). Jumlah gempa vulkanik harian per jenis dari laporan resmi (14 hari).'
      }
      icon={Activity}
      className="seismic-panel"
      actions={<VolcanoStepper options={options} sel={sel} onSelect={setCode} />}
    >
      {act.loading && <Loading text="Mengolah laporan aktivitas…" />}
      <ErrorBox error={act.error} onRetry={act.reload} />
      {d && d.series.length > 0 && (
        <>
          <StackedColumns rows={d.series.map((s) => ({ key: s.date, label: s.date, short: s.date.slice(8), parts: s.counts, partial: s.partial }))} types={d.types} height={170} />
          <div className="small muted seis-foot">
            Batang pudar = hari berjalan (laporan 24 jam belum terbit). <a href={`#/gunung/${sel}`}>Analisis lengkap & perbandingan riwayat →</a>
          </div>
        </>
      )}
    </Panel>
  );
}

export default function Dashboard({ offline = false }) {
  const ov = useAsync(() => api.overview());
  const vol = useAsync(() => api.volcanoes());
  const eq = useAsync(() => api.earthquakes());
  const gm = useAsync(() => api.groundMovements());
  const pts = useAsync(() => api.points());
  const cams = useAsync(() => api.cameras());
  const usgs = useUsgs();
  const rain = useRainMap();
  const [metas, setMetas] = useState({}); // bagian yang memuat datanya sendiri
  const onMeta = useCallback((label, meta) => setMetas((m) => (m[label] === meta ? m : { ...m, [label]: meta })), []);
  // Muat ulang data dashboard tiap 5 menit selama tab terlihat: status gunung api, CCTV (ikut berubah bila status
  // naik/turun dari Level III), gempa, dan gerakan tanah. Data lama tetap tampil selama pemuatan; server memakai cache.
  const reloaders = useRef([]);
  useEffect(() => {
    reloaders.current = [ov.reload, vol.reload, eq.reload, gm.reload, cams.reload];
  });
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === 'visible' && reloaders.current.forEach((r) => r()), 5 * 60_000);
    return () => clearInterval(t);
  }, []);
  // Bila yang tampil data lama (sumber lambat), ambil lagi 20 detik kemudian: server memperbaruinya di belakang layar
  const anyStale = [ov, vol, eq, gm].some((x) => x.data?.meta?.stale);
  useEffect(() => {
    if (!anyStale) return undefined;
    const t = setInterval(() => document.visibilityState === 'visible' && reloaders.current.forEach((r) => r()), 20_000);
    return () => clearInterval(t);
  }, [anyStale]);
  const [picked, setPicked] = useState(null);
  const [focus, setFocus] = useState(null);
  const [tab, setTab] = useState('cctv');
  const [analysis, setAnalysis] = useState({ loading: false, data: null, error: null });

  const lastPick = useRef(0); // titik yang diketuk belakangan menang, walau jawaban titik sebelumnya datang lebih lambat
  async function pick(lat, lng) {
    const turn = ++lastPick.current;
    setPicked({ lat, lng });
    setFocus({ lat, lng, zoom: 9 }); // perbesar agar cincin jarak 5–50 km terlihat
    setTab('lokasi');
    setAnalysis({ loading: true, data: null, error: null });
    try {
      const data = await api.analyze(lat, lng);
      if (turn === lastPick.current) setAnalysis({ loading: false, data, error: null });
      return data;
    } catch (error) {
      if (turn === lastPick.current) setAnalysis({ loading: false, data: null, error });
      return null;
    }
  }
  /** Dari "Langkah cepat": di layar kecil panel hasil ada di bawah, jadi gulir ke sana. */
  function pickAndShow(lat, lng) {
    if (window.matchMedia('(max-width: 900px)').matches) document.querySelector('.dash-right')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return pick(lat, lng);
  }

  const o = ov.data;
  const lv = o?.levels || {};
  const parts = [
    { label: 'ringkasan', meta: ov.data?.meta },
    { label: 'status gunung api', meta: vol.data?.meta },
    { label: 'gempa bumi', meta: eq.data?.meta },
    { label: 'gerakan tanah', meta: gm.data?.meta },
    { label: 'CCTV', meta: tab === 'cctv' ? cams.data?.meta : null },
    { label: 'analisis lokasi', meta: tab === 'lokasi' ? analysis.data?.meta?.volcanoes : null },
    ...Object.entries(metas).map(([label, meta]) => ({ label, meta })),
  ];
  return (
    <div className="dash">
      <aside className="dash-left">
        <div className="hero-card">
          <Clock />
          <h2 className="hero-title">
            <span>Dashboard Observasi</span>
            <span>Bahaya Geologi</span>
          </h2>
          <div className="hero-sub">
            {o ? `${lv[4] ? `${lv[4]} gunung Level IV · ` : ''}${lv[3] || 0} gunung Level III · ${lv[2] || 0} gunung Level II · ${o.eruptions24h.atLeast ? '≥' : ''}${o.eruptions24h.count} laporan letusan 24 jam` : 'Memuat ringkasan…'}
          </div>
        </div>
        <div className="tiles">
          <Tile icon={VolcanoIcon} color={STATUS_COLOR[3]} value={o ? (lv[2] || 0) + (lv[3] || 0) + (lv[4] || 0) : null} label="Gunung ≥ Level II" />
          <Tile icon={Flame} color="#e76624" value={o && `${o.eruptions24h.atLeast ? '≥' : ''}${o.eruptions24h.count}`} label="Letusan 24 jam" />
          <Tile icon={QuakeIcon} color="#9887ef" value={o?.earthquakes30d} label="Kajian gempa 30 hr" />
          <Tile icon={LandslideIcon} color="#c98b4b" value={o?.ground30d} label="Laporan tanah 30 hr" />
        </div>
        <ErrorBox error={ov.error} onRetry={ov.reload} />
        <QuickActions overview={o} onPick={pickAndShow} onPointsChanged={pts.reload} />
      </aside>

      <div className="dash-map panel">
        <MapView volcanoes={vol.data?.volcanoes || []} earthquakes={eq.data?.events || []} ground={gm.data?.events || []} points={pts.data || []} picked={picked} onPick={pick} focus={focus} erupting={o?.eruptions24h?.volcanoes || []} usgs={usgs} rain={rain} />
      </div>

      <aside className="dash-right panel">
        <div className="tabs">
          <button className={tab === 'cctv' ? 'on' : ''} onClick={() => setTab('cctv')}>
            <Cctv size={15} /> CCTV
          </button>
          <button className={tab === 'lokasi' ? 'on' : ''} onClick={() => setTab('lokasi')}>
            <Crosshair size={15} /> Analisis lokasi
          </button>
          <button className={tab === 'feed' ? 'on' : ''} onClick={() => setTab('feed')}>
            <Radio size={15} /> Terbaru
          </button>
        </div>
        <div className="tab-body">
          {tab === 'cctv' && (
            <>
              <div className="muted small pad-b">Kamera pemantauan gunung api berstatus Level III ke atas</div>
              <CameraGrid cams={cams} elevated={o?.elevated || []} />
            </>
          )}
          {tab === 'lokasi' && (
            <>
              {!picked && <div className="empty-state"><Crosshair size={28} />Ketuk peta atau tekan tombol lokasi di kiri bawah peta untuk menganalisis kedekatan titik terhadap bahaya.</div>}
              {analysis.loading && <Loading text="Menganalisis titik…" />}
              <ErrorBox error={analysis.error} />
              {analysis.data && (
                <>
                  <SavePoint picked={picked} onSaved={pts.reload} />
                  <PointAnalysis a={analysis.data} usgs={usgs} credit={false} />
                </>
              )}
            </>
          )}
          {tab === 'feed' && <Recommendations onMeta={onMeta} />}
          {tab === 'feed' && o && (
            <div className="feed">
              <div className="recs-head">
                <Radio size={15} /> Kejadian terbaru
              </div>
              {o.latest.eruption && (
                <a className="feed-item" href={`#/gunung/${o.latest.eruption.code}`}>
                  <Flame size={18} color="#e76624" />
                  <div>
                    <b>Letusan {o.latest.eruption.name}</b>
                    <div className="small muted">
                      {o.latest.eruption.localTime} · {o.latest.eruption.level}
                    </div>
                  </div>
                </a>
              )}
              {o.latest.vona && (
                <a className="feed-item" href={o.latest.vona.code ? `#/gunung/${o.latest.vona.code}` : '#/'}>
                  <Plane size={18} color={AVIATION_COLOR[o.latest.vona.color]} />
                  <div>
                    <b>
                      VONA {o.latest.vona.volcano}: {o.latest.vona.color}
                    </b>
                    <div className="small muted">
                      {o.latest.vona.notice} · {fmtTime(o.latest.vona.updated)}
                    </div>
                  </div>
                </a>
              )}
              {o.latest.earthquake && (
                <div className="feed-item">
                  <QuakeIcon size={18} color="#9887ef" />
                  <div>
                    <b>Gempa M{o.latest.earthquake.magnitude}</b> {o.latest.earthquake.nearestCity}
                    <div className="small muted">
                      {o.latest.earthquake.time} {o.latest.earthquake.timeZone} {o.latest.earthquake.tsunamiPotential ? '· dinyatakan berpotensi tsunami' : ''}
                      {mmiMax(o.latest.earthquake.mmi) ? ` · dirasakan hingga ${mmiLabel(mmiMax(o.latest.earthquake.mmi))}` : ''}
                    </div>
                  </div>
                </div>
              )}
              {o.latest.ground && (
                <div className="feed-item">
                  <LandslideIcon size={18} color="#c98b4b" />
                  <div>
                    <b>{o.latest.ground.title}</b>
                    <div className="small muted">tanggal laporan {o.latest.ground.time}</div>
                  </div>
                </div>
              )}
            </div>
          )}
          {tab === 'feed' && <UsgsFeed usgs={usgs} />}
        </div>
      </aside>

      <section className="dash-bottom-left panel">
        <header className="panel-head">
          <div className="panel-title">
            <VolcanoIcon size={16} />
            <div>
              <h3>Gunung api berstatus di atas normal</h3>
              <div className="panel-sub">Status dan radius rekomendasi sesuai laporan resmi terakhir</div>
            </div>
          </div>
        </header>
        {ov.loading && <Loading />}
        <div className="hscroll">
          {(o?.elevated || []).map((v) => (
            <a key={v.code} className="vcard" href={`#/gunung/${v.code}`} style={{ '--c': STATUS_COLOR[v.status] }}>
              <div className="vcard-head">
                <span>{v.name}</span>
                <ArrowRight size={14} />
              </div>
              <VolcanoIcon size={34} color={STATUS_COLOR[v.status]} />
              <StatusBadge status={v.status} label={v.statusLabel} />
              {v.vona && (
                <span className="vchip" style={{ '--c': AVIATION_COLOR[v.vona.color] }} title={`VONA ${v.vona.notice}`}>
                  <Plane size={11} /> VONA {v.vona.color}
                </span>
              )}
              <dl>
                <div>
                  <dt>Radius rekomendasi</dt>
                  <dd>
                    {v.radiusKm ? km(v.radiusKm) : '—'}
                    {v.oldReport && <small className="old-report"> laporan {v.oldReport}</small>}
                  </dd>
                </div>
                <div>
                  <dt>Tanggal status (sumber)</dt>
                  <dd>{v.statusSince || '—'}</dd>
                </div>
              </dl>
            </a>
          ))}
        </div>
      </section>

      <div className="dash-bottom-right">{o && <SeismicPanel elevated={o.elevated} onMeta={onMeta} />}</div>
      <PageSource parts={parts} offline={offline} />
    </div>
  );
}
