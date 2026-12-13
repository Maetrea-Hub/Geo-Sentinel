import { useCallback, useEffect, useState } from 'react';
import { Trash2, MapPinPlus, ChevronDown, Flame, Crosshair, ListChecks, ShieldAlert, Printer, TriangleAlert } from 'lucide-react';
import { api, km } from './api';
import { useAsync, Loading, ErrorBox, KrbBadge, StatusBadge, PageSource, LevelChip } from './components';
import { HAZARD_ICON, HAZARD_LABEL, HAZARD_COLOR, GeofenceIcon, QuakeIcon, LandslideIcon, TsunamiIcon, VolcanoIcon, STATUS_COLOR, volcanoProximity, quakeProximity, groundProximity, GM_LEVEL } from './icons';
import PointAnalysis from './PointAnalysis';
import MapView from './MapView';
import { officialReasons, doubts } from './official';

const KIND_KEYS = ['volcano', 'earthquake', 'tsunami', 'ground'];
const KIND_COLOR = { volcano: STATUS_COLOR[3], earthquake: HAZARD_COLOR.earthquake, tsunami: HAZARD_COLOR.tsunami, ground: HAZARD_COLOR.ground };

/** `a` = hasil analisis titik (zona & peringatan resmi); null selama dimuat atau bila gagal. */
function GeofenceSummary({ g, a, analysisFailed }) {
  const reasons = a ? officialReasons(a) : [];
  const unsure = a ? doubts(a) : analysisFailed ? ['zona dan peringatan resmi di titik ini belum bisa diperiksa'] : [];
  const quakes = g.earthquakes.filter((e) => !e.tsunami);
  const tsu = g.earthquakes.filter((e) => e.tsunami);
  const inside = g.volcanoes.filter((v) => v.insideOfficialRadius);
  const totalEvents = quakes.length + tsu.length + g.groundMovements.length + g.volcanoes.reduce((s, v) => s + (v.eruptions || 0), 0);
  return (
    <div className="gf-summary">
      {reasons.length > 0 && (
        <div className="gf-state alert">
          <ShieldAlert size={16} /> Titik ini {reasons.join('; ')}.
        </div>
      )}
      {unsure.length > 0 && (
        <div className="gf-state warn">
          <TriangleAlert size={16} /> Belum bisa dipastikan: {unsure.join('; ')}.
        </div>
      )}
      <div className={`gf-state ${inside.length && !reasons.length ? 'alert' : totalEvents ? 'warn' : reasons.length || unsure.length ? 'plain' : 'ok'}`}>
        {inside.length && !reasons.length ? <ShieldAlert size={16} /> : <ListChecks size={16} />}
        {inside.length && !reasons.length
          ? `Titik di dalam radius rekomendasi ${inside.map((v) => v.name).join(', ')}`
          : totalEvents
            ? `${totalEvents} kejadian tercatat di dalam geofence (${g.days} hari)`
            : `Tidak ada kejadian tercatat di dalam geofence (${g.days} hari)`}
      </div>
      <div className="gf-counts">
        {g.kinds.includes('volcano') && (
          <span title="Gunung api di dalam geofence">
            <VolcanoIcon size={14} color={STATUS_COLOR[3]} /> {g.volcanoes.length} gunung
          </span>
        )}
        {g.kinds.includes('volcano') && (
          <span title="Laporan letusan gunung di dalam geofence">
            <Flame size={14} color="#e76624" /> {g.volcanoes.reduce((s, v) => s + (v.eruptions || 0), 0)} letusan
          </span>
        )}
        {g.kinds.includes('earthquake') && (
          <span>
            <QuakeIcon size={14} color={HAZARD_COLOR.earthquake} /> {quakes.length} gempa
          </span>
        )}
        {g.kinds.includes('tsunami') && tsu.length > 0 && (
          <span>
            <TsunamiIcon size={14} color={HAZARD_COLOR.tsunami} /> {tsu.length} berpotensi tsunami
          </span>
        )}
        {g.kinds.includes('ground') && (
          <span>
            <LandslideIcon size={14} color={HAZARD_COLOR.ground} /> {g.groundMovements.length} laporan gerakan tanah
          </span>
        )}
      </div>
      {g.volcanoes.length > 0 && (
        <ul className="plain compact">
          {g.volcanoes.map((v) => {
            const p = volcanoProximity(v.distanceKm, v.officialRadiusKm);
            return (
              <li key={v.code} className="ev-row">
                <LevelChip level={p.level} title={p.label}>
                  {km(v.distanceKm)}
                </LevelChip>
                <a href={`#/gunung/${v.code}`}>{v.name}</a> <StatusBadge status={v.status} label={v.statusLabel} />
                <span className="small muted">
                  {v.officialRadiusKm ? (v.insideOfficialRadius ? `di dalam radius ${km(v.officialRadiusKm)}` : `di luar radius ${km(v.officialRadiusKm)}`) : ''}
                  {v.eruptions != null && ` · ${v.eruptions} laporan letusan`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {g.earthquakes.slice(0, 3).map((e) => (
        <div key={e.id} className="ev-row small">
          <LevelChip level={quakeProximity(e.distanceKm).level}>{km(e.distanceKm)}</LevelChip>
          <span className="muted">
            M{e.magnitude} · {e.time?.slice(0, 16)}
          </span>
        </div>
      ))}
      {g.groundUnlocated?.length > 0 && (
        <div className="small muted">
          {g.groundUnlocated.length} laporan gerakan tanah lain di kabupaten/kota yang sama; sumber tidak mencantumkan lokasi tepatnya.
        </div>
      )}
      {g.groundMovements.slice(0, 3).map((e) => (
        <div key={e.id} className="ev-row small">
          <LevelChip level={groundProximity(e.distanceKm).level}>{km(e.distanceKm)}</LevelChip>
          <span className="muted">
            {e.title} · {e.time?.slice(0, 16)}
          </span>
        </div>
      ))}
    </div>
  );
}

/** `onMeta` melaporkan waktu data titik ini, untuk satu pernyataan sumber di bagian paling bawah halaman. */
function PointCard({ p, onChange, onDelete, onFocus, focused, onMeta }) {
  const [radius, setRadius] = useState(p.radius_km);
  const kinds = new Set(p.kinds.split(','));
  const g = useAsync(() => api.geofence(p.id, 30), [p.id, p.radius_km, p.kinds]);
  const a = useAsync(() => api.analyze(p.lat, p.lng), [p.id]);
  const [open, setOpen] = useState(false);
  const fenceMeta = g.data?.meta;
  const analysisMeta = a.data?.meta?.volcanoes;
  useEffect(() => {
    onMeta(p.id, [fenceMeta, analysisMeta].map((meta) => ({ label: `titik ${p.label}`, meta })));
    return () => onMeta(p.id, null);
  }, [onMeta, p.id, p.label, fenceMeta, analysisMeta]);

  const [saveError, setSaveError] = useState(null);
  async function save(patch) {
    try {
      await api.updatePoint(p.id, patch);
      setSaveError(null);
      onChange();
    } catch (e) {
      setRadius(p.radius_km); // kembalikan ke nilai yang benar-benar tersimpan
      setSaveError(`Perubahan belum tersimpan: ${e.message}`);
    }
  }
  function toggleKind(k) {
    const next = new Set(kinds);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    if (next.size) save({ kinds: [...next] });
  }

  return (
    <div className={`panel point-card ${focused ? 'focused' : ''}`}>
      <div className="point-head">
        <button className="point-name" onClick={onFocus} title="Tampilkan di peta">
          <GeofenceIcon size={18} color={HAZARD_COLOR.point} />
          <div>
            <h3>{p.label}</h3>
            <div className="small muted">
              {a.data ? [a.data.point.regency, a.data.point.province].filter(Boolean).join(', ') : ''} ({p.lat.toFixed(3)}, {p.lng.toFixed(3)})
            </div>
          </div>
        </button>
        <div className="point-actions">
          <a className="icon-btn" href={`#/ringkasan?${new URLSearchParams({ lat: String(p.lat), lng: String(p.lng), label: p.label, point: String(p.id) })}`} aria-label="Ringkasan siap cetak" title="Ringkasan siap cetak / bagikan">
            <Printer size={16} />
          </a>
          <button className="icon-btn danger" onClick={() => confirm(`Hapus titik "${p.label}"?`) && onDelete(p.id)} aria-label="Hapus titik" title="Hapus titik">
            <Trash2 size={16} />
          </button>
        </div>
      </div>
      {a.data && (
        <div className="chips">
          <KrbBadge level={a.data.hazards.volcano?.level || 0} />
          {a.data.hazards.groundMovement && <LevelChip level={GM_LEVEL[a.data.hazards.groundMovement.susceptibility] ?? 1}>Gerakan tanah: {a.data.hazards.groundMovement.susceptibility}</LevelChip>}
          {a.data.hazards.tsunami && <LevelChip level={2}>Zona tsunami</LevelChip>}
        </div>
      )}

      <div className="gf-controls">
        <label className="small">
          Radius geofence <b>{km(radius)}</b>
          <input type="range" min="1" max="100" step="1" value={radius} onChange={(e) => setRadius(Number(e.target.value))} onPointerUp={() => radius !== p.radius_km && save({ radius_km: radius })} onKeyUp={() => radius !== p.radius_km && save({ radius_km: radius })} />
        </label>
        <div className="kind-chips">
          {KIND_KEYS.map((k) => {
            const Icon = HAZARD_ICON[k];
            return (
              <button key={k} className={`kchip ${kinds.has(k) ? 'on' : ''}`} onClick={() => toggleKind(k)} aria-pressed={kinds.has(k)}>
                <Icon size={14} color={kinds.has(k) ? KIND_COLOR[k] : '#777'} /> {HAZARD_LABEL[k]}
              </button>
            );
          })}
        </div>
        {kinds.has('tsunami') && (
          <div className="small muted">
            Data MAGMA jarang menandai potensi tsunami. Jangan mengandalkan aplikasi ini untuk peringatan tsunami: bila guncangan kuat terasa di pantai, segera menjauh ke tempat tinggi dan ikuti peringatan
            resmi BMKG.
          </div>
        )}
      </div>

      {saveError && <div className="error">{saveError}</div>}
      {g.loading && <Loading text="Memeriksa geofence…" />}
      <ErrorBox error={g.error} onRetry={g.reload} />
      {g.data && <GeofenceSummary g={g.data} a={a.data} analysisFailed={Boolean(a.error)} />}

      <button className="link" onClick={() => setOpen(!open)}>
        <ChevronDown size={14} className={open ? 'rot' : ''} /> {open ? 'Sembunyikan' : 'Analisis kedekatan lengkap'}
      </button>
      {open && a.data && <PointAnalysis a={a.data} label={p.label} credit={false} />}
    </div>
  );
}

export default function GeofencePage({ offline = false }) {
  const pts = useAsync(() => api.points());
  const vol = useAsync(() => api.volcanoes());
  const eq = useAsync(() => api.earthquakes());
  const gm = useAsync(() => api.groundMovements());
  const [adding, setAdding] = useState(null);
  const [label, setLabel] = useState('');
  const [radius, setRadius] = useState(25);
  const [focus, setFocus] = useState(null);
  const [msg, setMsg] = useState(null);
  const [metas, setMetas] = useState({}); // id titik → waktu datanya
  const onMeta = useCallback((id, parts) => setMetas((m) => ({ ...m, [id]: parts })), []);
  const parts = [
    { label: 'status gunung api', meta: vol.data?.meta },
    { label: 'gempa bumi', meta: eq.data?.meta },
    { label: 'gerakan tanah', meta: gm.data?.meta },
    ...Object.values(metas).flatMap((x) => x || []),
  ];

  async function add(e) {
    e.preventDefault();
    try {
      await api.addPoint({ label: label.trim() || 'Titik saya', lat: adding.lat, lng: adding.lng, radius_km: radius });
      setAdding(null);
      setLabel('');
      setMsg(null);
      pts.reload();
    } catch (err) {
      setMsg(err.message);
    }
  }

  return (
    <div className="geo-layout">
      <aside className="geo-list">
        <div className="page-head">
          <div>
            <div className="eyebrow">Geofencing</div>
            <h2>Titik pantauan</h2>
            <p className="muted small">
              Setiap titik punya lingkar pantau (geofence). Kejadian baru di dalam lingkar, atau perubahan status/radius gunung yang menjangkau titik, dikirim sebagai peringatan.
              Ketuk peta untuk menambah titik.
            </p>
          </div>
        </div>
        {adding && (
          <form className="panel add-form" onSubmit={add}>
            <div className="small muted">
              <Crosshair size={13} /> Titik baru di {adding.lat.toFixed(4)}, {adding.lng.toFixed(4)}
            </div>
            <input value={label} maxLength={40} placeholder="Nama titik, mis. SD Negeri 1" onChange={(e) => setLabel(e.target.value)} autoFocus aria-label="Nama titik" />
            <label className="small">
              Radius geofence <b>{km(radius)}</b>
              <input type="range" min="1" max="100" value={radius} onChange={(e) => setRadius(Number(e.target.value))} />
            </label>
            <div className="btn-row">
              <button className="btn primary">
                <MapPinPlus size={16} /> Simpan titik
              </button>
              <button type="button" className="btn" onClick={() => setAdding(null)}>
                Batal
              </button>
            </div>
            {msg && <div className="error">{msg}</div>}
          </form>
        )}
        {msg && !adding && <div className="error">{msg}</div>}
        {pts.loading && <Loading />}
        <ErrorBox error={pts.error} onRetry={pts.reload} />
        {pts.data?.length === 0 && !adding && (
          <div className="empty-state">
            <GeofenceIcon size={30} />
            Belum ada titik pantauan. Ketuk lokasi di peta untuk menambahkan rumah, sekolah, atau fasilitas yang ingin dipantau.
          </div>
        )}
        {(pts.data || []).map((p) => (
          <PointCard
            key={p.id}
            p={p}
            onMeta={onMeta}
            focused={focus?.id === p.id}
            onFocus={() => setFocus({ id: p.id, lat: p.lat, lng: p.lng, zoom: 9 })}
            onChange={pts.reload}
            onDelete={async (id) => {
              try {
                await api.deletePoint(id);
                setMsg(null);
              } catch (e) {
                setMsg(`Titik belum terhapus: ${e.message}`);
              }
              pts.reload();
            }}
          />
        ))}
      </aside>
      <div className="geo-map panel">
        <MapView
          volcanoes={vol.data?.volcanoes || []}
          earthquakes={eq.data?.events || []}
          ground={gm.data?.events || []}
          points={pts.data || []}
          picked={adding}
          onPick={(lat, lng) => setAdding({ lat, lng })}
          focus={focus}
        />
      </div>
      <PageSource parts={parts} offline={offline} />
    </div>
  );
}
