import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, TriangleAlert, Plane, Navigation, Wind, Cctv, FileText, ScrollText, Flame, Building2, Activity, ExternalLink, CalendarRange } from 'lucide-react';
import { MapContainer, TileLayer, Circle, IconMarker, PlaceLabels, Polygon, Polyline, tip } from './leaflet';
import { destination, sectorPolygon, bearingDeg, angleDiff } from './geo';
import { api, km, fmtTime, monthLabel } from './api';
import { ExplainText } from './Explain';
import { useAsync, Attribution, Loading, ErrorBox, StatusBadge, OfficialText, Panel, NotLoaded, KRB_COLOR } from './components';
import { STATUS_COLOR, markerHtml, VolcanoIcon, FacilityIcon, facilityMarker, AVIATION_COLOR, AVIATION_MEANING } from './icons';
import Lightbox, { CamCard, byFreshness } from './Lightbox';
import RainPanel from './RainPanel';
import { ChartCard, StackedColumns, ColumnChart, CompareTile, DataTable, fmt } from './charts';

const CAT = {
  permukiman: { label: 'Permukiman/desa' },
  pendidikan: { label: 'Sekolah/kampus' },
  kesehatan: { label: 'Faskes' },
  ibadah: { label: 'Tempat ibadah' },
};
const KRB_NAME = { 0: 'di luar KRB', 1: 'KRB I', 2: 'KRB II', 3: 'KRB III' };
const UNKNOWN_KRB = { name: 'zona KRB belum diperiksa', color: '#8a8a92' }; // belum diperiksa ≠ di luar KRB
const krbName = (k) => (k == null ? UNKNOWN_KRB.name : KRB_NAME[k]);

const iconCache = new Map();
function facilityIcon(category, krb) {
  const key = `${category}:${krb}`;
  if (!iconCache.has(key)) {
    iconCache.set(key, facilityMarker(category, krb == null ? UNKNOWN_KRB.color : KRB_COLOR[krb]));
  }
  return iconCache.get(key);
}

const cap1 = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const fmtM = (n) => (n == null ? null : `${Number(n).toLocaleString('id-ID')} m`);

/** Fasilitas (dari analisis paparan) di dalam area VONA dan searah sebaran abu (±45°). */
function downwindFacilities(facilities, v, vona) {
  if (!vona?.active || !vona.circle || vona.directionDeg == null) return null; // hanya untuk VONA yang masih berlaku
  const counts = { permukiman: 0, pendidikan: 0, kesehatan: 0, ibadah: 0 };
  for (const f of facilities) {
    if (!(f.category in counts) || f.distanceKm > vona.circle.km || f.distanceKm < 0.3) continue;
    if (angleDiff(bearingDeg(v.lat, v.lng, f.lat, f.lng), vona.directionDeg) <= 45) counts[f.category]++;
  }
  return counts;
}

function VonaPanel({ vona, v, facilities }) {
  if (!vona) return null;
  const L = vona.latest;
  const down = L && facilities ? downwindFacilities(facilities, v, L) : null;
  const waiting = L?.active && L.circle && L.directionDeg != null && !facilities;
  return (
    <Panel
      title="Peringatan penerbangan (VONA)"
      subtitle={`Volcano Observatory Notice for Aviation${vona.total30 == null ? '' : ` · ${vona.total30} notice dalam 30 hari (s.d. ${vona.through})`}`}
      icon={Plane}
      actions={L?.url && <a className="icon-btn" href={L.url} target="_blank" rel="noreferrer" aria-label="VONA resmi"><ExternalLink size={15} /></a>}
    >
      {!L && vona.failed ? (
        <NotLoaded what="Data VONA" />
      ) : !L ? (
        <div className="muted small">Belum ada VONA untuk gunung ini dalam 30 hari terakhir.</div>
      ) : (
        <>
          <div className="vona-head">
            <span className="vona-code" style={{ '--c': AVIATION_COLOR[L.color] || '#888' }}>
              <Plane size={16} /> {L.color}
            </span>
            <div className="grow">
              <div className="small">{AVIATION_MEANING[L.color] || ''}</div>
              <div className="small muted">
                {L.notice} · terbit {L.issuedLocal?.replace('T', ' ').slice(0, 16)}
                {L.prevColor && L.prevColor !== L.color && <> · sebelumnya <b>{L.prevColor}</b></>}
                {L.expires && <> · {L.active ? 'berlaku hingga' : 'berakhir'} {fmtTime(L.expires)}</>}
              </div>
              {!L.active && <div className="small vona-ended">VONA terakhir ini sudah tidak berlaku; isinya bukan kondisi saat ini.</div>}
            </div>
          </div>
          <div className="vona-facts">
            <div>
              <span className="muted small">Kolom abu di atas puncak</span>
              <b>{fmtM(L.ashAboveSummitM) || 'tidak teramati'}</b>
              {L.ashTopAslM && <span className="small muted">puncak abu ±{fmtM(L.ashTopAslM)} dpl</span>}
            </div>
            <div>
              <span className="muted small">Arah sebaran</span>
              <b className="vona-dir">
                {L.directionDeg != null && <Navigation size={15} style={{ transform: `rotate(${L.directionDeg - 45}deg)` }} />}
                {cap1(L.direction) || 'tidak tercantum'}
              </b>
              {L.ashColor && <span className="small muted">{L.ashColor}{L.ashIntensity ? ` · ${L.ashIntensity.toLowerCase()}` : ''}</span>}
            </div>
            <div>
              <span className="muted small">Area VONA</span>
              <b>{L.circle && L.active ? `radius ${L.circle.km} km` : 'tidak ada yang berlaku'}</b>
            </div>
          </div>
          {waiting && (
            <div className="callout">
              <Wind size={16} />
              <span>Menghitung fasilitas di dalam area VONA yang searah sebaran abu… (menunggu analisis paparan selesai)</span>
            </div>
          )}
          {down && (
            <div className="callout">
              <Wind size={16} />
              <span>
                Di dalam area VONA dan searah sebaran abu (±45° dari arah {L.direction}): <b>{down.permukiman}</b> permukiman, <b>{down.pendidikan}</b> sekolah, <b>{down.kesehatan}</b> faskes,{' '}
                <b>{down.ibadah}</b> tempat ibadah. Berdasarkan arah dalam laporan dan data fasilitas OSM, bukan prakiraan sebaran abu.
              </span>
            </div>
          )}
        </>
      )}
      {vona.history.length > 0 && (
        <>
          <h4 className="sec-title">Riwayat VONA terbaru</h4>
          <ul className="vona-list">
            {vona.history.slice(0, 8).map((h) => (
              <li key={h.notice}>
                <span className="vona-dot" style={{ background: AVIATION_COLOR[h.color] || '#888' }} />
                <span className="small">
                  <b>{h.color}</b> · {h.issuedLocal}
                  {h.ashAboveSummitM ? ` · abu ${fmtM(h.ashAboveSummitM)} di atas puncak` : ''}
                  {h.direction ? ` · ke ${h.direction}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="small muted">Kode warna resmi penerbangan (ICAO) dari VONA MAGMA Indonesia, PVMBG; terpisah dari tingkat aktivitas gunung api.</div>
    </Panel>
  );
}

function useExposure(code) {
  const [state, setState] = useState({ job: null, result: null, error: null });
  useEffect(() => {
    let alive = true;
    let timer;
    const poll = async () => {
      try {
        const r = await api.exposure(code);
        if (!alive) return;
        setState({ job: r.job, result: r.result, error: null });
        if (['queued', 'osm', 'krb'].includes(r.job.state)) timer = setTimeout(poll, 3000);
      } catch (error) {
        if (alive) setState((s) => ({ ...s, error }));
      }
    };
    poll();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [code]);
  return state;
}

function ExposurePanel({ ex, v }) {
  const { job, result, error } = ex;
  if (error) return <ErrorBox error={error} />;
  if (!result) {
    const pct = job?.total ? Math.round((job.done / job.total) * 100) : 0;
    return (
      <Panel title="Fasilitas berpotensi terdampak" icon={Building2}>
        <div className="small muted">
          {job?.state === 'osm' && 'Mengambil fasilitas dari OpenStreetMap…'}
          {job?.state === 'krb' && `Mencocokkan ${job.total} fasilitas dengan zona KRB resmi (${pct}%)…`}
          {job?.state === 'queued' && 'Menunggu antrean…'}
          {job?.state === 'error' && `Gagal: ${job.error}`}
        </div>
        <div className="reach-bar">
          <div className="reach-fill" style={{ width: `${pct}%` }} />
        </div>
      </Panel>
    );
  }
  const s = result.summary;
  const rows = [
    ['Di dalam radius rekomendasi' + (result.officialRadiusKm ? ` (${km(result.officialRadiusKm)})` : ''), 'insideRadius'],
    ['KRB III', 'krb3'],
    ['KRB II', 'krb2'],
    ['KRB I', 'krb1'],
    ...(Object.values(s.unknown || {}).some(Boolean) ? [['Zona KRB belum diperiksa', 'unknown']] : []),
    [`Total dalam ${result.areaKm} km`, 'total'],
  ];
  const working = ['queued', 'osm', 'krb'].includes(job?.state);
  return (
    <Panel title="Fasilitas berpotensi terdampak" subtitle={`OpenStreetMap dalam ${result.areaKm} km dari puncak ${v.name}, dicocokkan dengan zona KRB resmi dan radius rekomendasi`} icon={Building2}>
      <div className="table-wrap">
        <table className="data-table exposure">
          <thead>
            <tr>
              <th>Zona</th>
              {Object.entries(CAT).map(([k, { label }]) => (
                <th key={k}>
                  <FacilityIcon kind={k} /> {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, key]) => (
              <tr key={key} className={key}>
                <td>{label}</td>
                {Object.keys(CAT).map((c) => (
                  <td key={c}>{s[key][c]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="small muted">
        Perhitungan spasial, bukan prakiraan aktivitas. {result.attribution}
        {result.sectors?.length > 0 && ' "Di dalam radius" hanya menghitung lingkaran radius; larangan ke arah atau aliran sungai tertentu bisa lebih jauh, lihat rekomendasi resmi.'} Dihitung{' '}
        {fmtTime(result.computedAt)}.
        {working && ` Sedang diperbarui${job.total ? ` (${job.done}/${job.total} fasilitas dicocokkan)` : ''}…`}
      </div>
    </Panel>
  );
}

function ActivitySection({ code }) {
  const act = useAsync(() => api.activity(code, 30), [code]);
  const d = act.data;
  if (act.loading) return <Loading text="Mengolah 30 hari laporan aktivitas…" />;
  if (act.error) return <ErrorBox error={act.error} onRetry={act.reload} />;
  if (!d) return null;
  const rows = d.series.map((s) => ({ key: s.date, label: s.date, short: s.date.slice(8), parts: s.counts, partial: s.partial }));
  const er = d.eruptions;
  return (
    <>
      <div className="grid-2-1">
        <ChartCard
          title="Aktivitas kegempaan 30 hari"
          subtitle="Jumlah gempa vulkanik per hari per jenis, dari laporan aktivitas resmi"
          icon={Activity}
          table={{ columns: ['Tanggal', ...d.types], rows: d.series.map((s) => [s.date + (s.partial ? ' (berjalan)' : ''), ...d.types.map((t) => s.counts[t] || 0)]) }}
        >
          {rows.length ? <StackedColumns rows={rows} types={d.types} height={220} /> : <div className="muted small">Belum ada laporan dengan data kegempaan.</div>}
          <div className="small muted">Batang pudar = hari berjalan (laporan 24 jam belum terbit).</div>
          {d.meta && <Attribution meta={d.meta} compact />}
        </ChartCard>
        <Panel title="Terbaru vs riwayat" subtitle={d.latestDate ? `Hari lengkap terakhir (${d.latestDate}) dibanding rata-rata ${d.comparison[0]?.baselineDays || 0} hari sebelumnya` : 'Menunggu laporan harian'} icon={CalendarRange}>
          <DataTable
            columns={['Jenis gempa', 'Terakhir', 'Rata-rata', 'Selisih']}
            rows={d.comparison.map((c) => {
              const diff = c.baselineMean != null ? c.latest - c.baselineMean : null;
              return [c.type, fmt(c.latest), fmt(c.baselineMean, 1), diff == null ? '–' : `${diff > 0 ? '▲ +' : diff < 0 ? '▼ ' : ''}${fmt(diff, 1)}`];
            })}
          />
          <div className="small muted">Perbandingan statistik jumlah gempa yang dilaporkan, bukan penilaian status. Status resmi tetap mengikuti PVMBG.</div>
        </Panel>
      </div>
      {er?.error && <NotLoaded what="Frekuensi laporan letusan" />}
      {er && !er.error && (
        <div className="grid-2-1">
          <ChartCard
            title="Frekuensi laporan letusan per bulan"
            subtitle={`Kejadian letusan (VEN) 12 bulan, s.d. ${er.through}`}
            icon={Flame}
            table={{ columns: ['Bulan', 'Laporan letusan'], rows: er.monthly.map((m) => [monthLabel(m.month) + (m.partial ? ' (berjalan)' : ''), fmt(m.count)]) }}
          >
            <ColumnChart
              data={er.monthly.map((m) => ({ key: m.month, label: monthLabel(m.month), short: monthLabel(m.month).slice(0, 3), value: m.count, partial: m.partial }))}
              mean={(() => {
                const full = er.monthly.filter((m) => !m.partial && m.count != null);
                return full.length ? full.reduce((a, m) => a + m.count, 0) / full.length : null;
              })()}
              unit="laporan"
              color="#e76624"
            />
          </ChartCard>
          <div className="stack">
            <CompareTile icon={Flame} label="Laporan letusan per hari, 7 hari" value={er.perDay7} baseline={er.perDayPrev83} baselineLabel="rata-rata 83 hari sebelumnya" />
            <div className="small muted">
              {er.last7} laporan dalam 7 hari terakhir; {er.prev83} laporan dalam 83 hari sebelumnya.
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function VolcanoPage({ code }) {
  const d = useAsync(() => api.volcano(code), [code]);
  const ex = useExposure(code);
  const exResult = ex.result;
  const [lb, setLb] = useState(null);
  // Layer WMS resmi di peta gunung: zona rekomendasi (default aktif) dan KRB
  const wmsList = useAsync(() => api.wmsLayers());
  const [wmsOn, setWmsOn] = useState({ 'pmbgi:ga_rek': true, 'pmbgi:KRB_GA_2023_KSP': false });
  const wmsIndex = (id) => wmsList.data?.layers?.find((l) => l.id === id)?.index;
  const [places, setPlaces] = useState(null);
  useEffect(() => {
    api.places().then((r) => setPlaces(r.places)).catch(() => {});
  }, []);
  const facMarkers = useMemo(
    () =>
      (exResult?.facilities || [])
        .filter((f) => CAT[f.category])
        .map((f) => (
          <IconMarker key={f.id} center={[f.lat, f.lng]} icon={facilityIcon(f.category, f.krb)} tooltip={tip(f.name || CAT[f.category].label, `${CAT[f.category].label} · ${km(f.distanceKm)} dari puncak`, krbName(f.krb))} />
        )),
    [exResult]
  );
  if (d.loading) return <Loading />;
  if (d.error) return <ErrorBox error={d.error} onRetry={d.reload} />;
  const { volcano: v, cameras, helicorders, eruptions, pressReleases, meta, vona, failed = {} } = d.data;
  // Relatif terhadap waktu data diambil (bukan jam peramban), sama seperti hitungan "24 jam" di Dashboard.
  const eruptedRecently = eruptions.some((e) => Date.parse(meta.fetchedAt) - Date.parse(e.time) < 24 * 3600 * 1000);
  // Kalimat rekomendasi resmi yang menyebut lahar, dikutip utuh (hujan di puncak relevan untuk sungai yang berhulu di sana)
  const laharQuotes = String(v.report?.recommendation || '')
    .replace(/<[^>]+>/g, ' ')
    .split(/\n+|(?<=(?<!\bG)\.)\s+(?=[A-Z0-9(])/)
    .map((s) => s.replace(/^\(?\d+[.)]\s*/, '').replace(/\s+/g, ' ').trim())
    .filter((s) => /lahar/i.test(s))
    .slice(0, 2);
  const VL = vona?.latest;
  const vonaColor = AVIATION_COLOR[VL?.color] || '#f08a24';
  const vonaOverlay =
    VL?.circle && VL.active ? (
      <>
        <Circle center={[VL.circle.lat, VL.circle.lng]} radius={VL.circle.km * 1000} pathOptions={{ color: vonaColor, weight: 1.5, fill: false, dashArray: '8 6' }} tooltip={tip(`Area VONA ${VL.notice} (radius ${VL.circle.km} km)`)} />
        {VL.directionDeg != null && (
          <>
            <Polygon positions={sectorPolygon(v.lat, v.lng, VL.directionDeg, 45, VL.circle.km)} pathOptions={{ color: vonaColor, weight: 0, fillColor: vonaColor, fillOpacity: 0.12 }} tooltip={tip(`Sektor searah sebaran abu (±45° dari ${VL.direction})`, 'Perhitungan dari arah dalam laporan, bukan prakiraan')} />
            <Polyline positions={[[v.lat, v.lng], destination(v.lat, v.lng, VL.directionDeg, VL.circle.km * 0.9)]} pathOptions={{ color: vonaColor, weight: 3 }} />
            <Polyline
              positions={[destination(...destination(v.lat, v.lng, VL.directionDeg, VL.circle.km * 0.9), VL.directionDeg + 155, 1.2), destination(v.lat, v.lng, VL.directionDeg, VL.circle.km * 0.9), destination(...destination(v.lat, v.lng, VL.directionDeg, VL.circle.km * 0.9), VL.directionDeg - 155, 1.2)]}
              pathOptions={{ color: vonaColor, weight: 3 }}
            />
          </>
        )}
      </>
    ) : null;
  const camItems = cameras.filter((c) => c.urls?.[0]).map((c) => ({ id: c.id, src: c.urls[0], title: `${v.name} · ${c.station}`, subtitle: v.statusLabel, tag: c.sensor, time: c.captured_at })).sort(byFreshness);
  const heliItems = helicorders.map((h) => ({ id: `h${h.id}`, src: h.full, title: `Helicorder ${h.station}`, subtitle: h.scnl, tag: h.channel }));
  return (
    <div className="page wide volcano-page">
      <a href="#/" className="back">
        <ArrowLeft size={14} /> Dashboard
      </a>
      <div className="volcano-hero" style={{ '--c': STATUS_COLOR[v.status] }}>
        <VolcanoIcon size={46} color={STATUS_COLOR[v.status]} plume={v.status >= 2} />
        <div className="vh-main">
          <h2>{v.name}</h2>
          <div className="muted">
            {v.regency}, {v.province} · {v.elevation} mdpl · {v.lat.toFixed(3)}, {v.lng.toFixed(3)}
          </div>
        </div>
        <div className="vh-status">
          <StatusBadge status={v.status} label={v.statusLabel} />
          <div className="small muted">tanggal status (sumber): {v.statusSince || '-'}</div>
          {v.radii[0] && (
            <div className="small">
              Radius rekomendasi: <b>{km(v.radii[0].km)}</b>
              {v.report?.old && <span className="old-report"> (laporan {v.report.date})</span>}
            </div>
          )}
        </div>
      </div>
      <Attribution meta={meta} published={v.report ? `laporan ${v.report.date} (no. ${v.report.noticeNumber})` : null} />

      <div className="grid-2-1">
        <Panel
          title="Jangkauan & paparan"
          subtitle="Lingkaran = radius rekomendasi tertulis · arsiran = zona rekomendasi resmi (WMS) · ikon = fasilitas, warna = zona KRB resmi"
          icon={VolcanoIcon}
          className="map-panel"
          actions={
            <div className="seg small">
              {[
                ['pmbgi:ga_rek', 'Zona rekomendasi'],
                ['pmbgi:KRB_GA_2023_KSP', 'Peta KRB'],
              ].map(([id, label]) => (
                <button key={id} className={wmsOn[id] ? 'on' : ''} onClick={() => setWmsOn({ ...wmsOn, [id]: !wmsOn[id] })} aria-pressed={!!wmsOn[id]}>
                  {label}
                </button>
              ))}
            </div>
          }
        >
          <div className="map-box tall">
            <MapContainer center={[v.lat, v.lng]} zoom={11} className="map">
              <TileLayer url="https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg" maxNativeZoom={15} attribution='Sentinel-2 cloudless 2016 © <a href="https://s2maps.eu">EOX</a> (CC BY 4.0) · Fasilitas © OpenStreetMap · MAGMA Indonesia, PVMBG' />
              {v.radii.map((r) => (
                <Circle key={r.km} center={[v.lat, v.lng]} radius={r.km * 1000} pathOptions={{ color: STATUS_COLOR[v.status], weight: 2, fillOpacity: 0.1, dashArray: '6 4' }} tooltip={tip(`Radius rekomendasi ${km(r.km)}`)} />
              ))}
              <PlaceLabels places={places} />
              {Object.entries(wmsOn)
                .filter(([id, on]) => on && wmsIndex(id) != null)
                .map(([id]) => (
                  <TileLayer key={id} url={`/api/wms/tile/${wmsIndex(id)}/{z}/{x}/{y}.png`} pane="wms" zIndex={300} maxNativeZoom={17} opacity={id.includes('ga_rek') ? 0.45 : 0.4} attribution="Layer WMS: MAGMA Indonesia, PVMBG" />
                ))}
              {vonaOverlay}
              {facMarkers}
              <IconMarker center={[v.lat, v.lng]} icon={markerHtml.volcano(v.status, eruptedRecently)} zIndexOffset={1000} tooltip={tip(v.name, v.statusLabel, eruptedRecently ? 'Ada laporan letusan dalam 24 jam terakhir' : null)} />
            </MapContainer>
          </div>
          <div className="legend-row">
            {[3, 2, 1, 0].map((k) => (
              <span key={k}>
                <i style={{ background: KRB_COLOR[k] }} />
                {KRB_NAME[k]}
              </span>
            ))}
            {Object.entries(CAT).map(([k, { label }]) => (
              <span key={k}>
                <FacilityIcon kind={k} size={13} /> {label}
              </span>
            ))}
            {facMarkers.length > 0 && exResult.facilities.some((f) => f.krb == null) && (
              <span>
                <i style={{ background: UNKNOWN_KRB.color }} />
                {UNKNOWN_KRB.name}
              </span>
            )}
            {VL?.circle && VL.active && (
              <span>
                <i style={{ background: 'transparent', border: `1.5px dashed ${vonaColor}`, borderRadius: '50%' }} /> Area VONA & arah abu
              </span>
            )}
          </div>
        </Panel>
        <div className="stack">
          <Panel title="Rekomendasi resmi" icon={ScrollText}>
            <div className="chips">
              {v.radii.map((r) => (
                <span key={r.km} className="badge">
                  Radius {km(r.km)}
                </span>
              ))}
              {v.sectors.map((s, i) => (
                <span key={i} className="badge" title={s.quote}>
                  Arah tertentu {km(s.km)}
                </span>
              ))}
            </div>
            <OfficialText text={v.report?.recommendation} />
            <div className="small muted">Peta hanya menggambar angka "radius" yang tertulis. Arah sektoral dan aliran sungai: baca teks resmi di atas.</div>
            <a className="small" href="https://magma.esdm.go.id/v1/gunung-api/peta-kawasan-rawan-bencana" target="_blank" rel="noreferrer">
              Unduh peta KRB resmi (MAGMA Indonesia) →
            </a>
          </Panel>
          {v.report && (
            <Panel title="Laporan aktivitas terakhir" subtitle={`${v.report.date} · oleh ${v.report.author}`} icon={FileText} actions={v.report.url && <a className="icon-btn" href={v.report.url} target="_blank" rel="noreferrer" aria-label="Sumber resmi"><ExternalLink size={15} /></a>}>
              <p className="small">
                <b>Visual:</b> <ExplainText text={v.report.visual} />
              </p>
              <p className="small">
                <b>Cuaca:</b> <ExplainText text={v.report.weather} />
              </p>
              <ul className="plain compact small">
                {v.report.seismic.map((s, i) => (
                  <li key={i}>
                    <ExplainText text={s} />
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>

      <Panel className="rain-card">
        <RainPanel lat={v.lat} lng={v.lng} title={`Curah hujan di sekitar puncak ${v.name}`}>
          {laharQuotes.length > 0 && (
            <div className="callout">
              <TriangleAlert size={16} />
              <span>
                Rekomendasi resmi G. {v.name} menyebut lahar: {laharQuotes.map((q) => `“${q}”`).join(' ')}
              </span>
            </div>
          )}
        </RainPanel>
      </Panel>

      <VonaPanel vona={vona} v={v} facilities={exResult?.facilities || null} />

      <ActivitySection code={code} />

      <ExposurePanel ex={ex} v={v} />

      {failed.cameras && (
        <Panel title="CCTV" icon={Cctv}>
          <NotLoaded what="Daftar kamera" />
        </Panel>
      )}
      {camItems.length > 0 && (
        <Panel title="CCTV" subtitle="Klik kamera untuk memperbesar, lalu geser untuk berpindah kamera" icon={Cctv}>
          <div className="cam-grid wide">
            {camItems.map((c, i) => (
              <CamCard key={c.id} cam={c} onOpen={() => setLb({ items: camItems, index: i })} />
            ))}
          </div>
        </Panel>
      )}
      {helicorders.length > 0 && (
        <Panel title="Seismogram (helicorder)" icon={Activity}>
          <div className="cam-grid wide">
            {helicorders.map((h, i) => (
              <Helicorder key={h.id} h={h} onOpen={() => setLb({ items: heliItems, index: i })} />
            ))}
          </div>
        </Panel>
      )}
      <Panel title="Kejadian letusan terbaru" subtitle="90 hari terakhir" icon={Flame}>
        {failed.eruptions && <NotLoaded what={eruptions.length ? 'Riwayat letusan 90 hari' : 'Riwayat letusan'} />}
        {eruptions.length === 0 && failed.eruptions ? null : eruptions.length === 0 ? (
          <div className="muted small">Tidak ada laporan kejadian letusan dalam 90 hari terakhir.</div>
        ) : (
          <ul className="timeline">
            {eruptions.slice(0, 12).map((e) => (
              <li key={e.id}>
                <b>{e.localTime}</b> · {e.level}
                <div className="small muted">
                  <ExplainText text={e.visual || e.instrumental} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {pressReleases.length > 0 && (
        <Panel title="Laporan khusus" icon={FileText}>
          <ul className="plain">
            {pressReleases.map((p) => (
              <li key={p.url}>
                <a href={p.url} target="_blank" rel="noreferrer">
                  {p.title}
                </a>{' '}
                <span className="muted small">{p.date}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <Attribution meta={meta} />
      {lb && <Lightbox items={lb.items} index={lb.index} onIndex={(i) => setLb({ ...lb, index: i })} onClose={() => setLb(null)} />}
    </div>
  );
}

function Helicorder({ h, onOpen }) {
  const [failed, setFailed] = useState(false);
  return (
    <button className="cam" onClick={failed ? undefined : onOpen} disabled={failed} aria-label={`Perbesar seismogram ${h.station}`}>
      <figcaption>
        <span>Stasiun {h.station}</span>
        <span className="cam-tag">{h.channel}</span>
      </figcaption>
      {failed ? (
        <div className="img-missing">Gambar seismogram sedang tidak tersedia dari sumber</div>
      ) : (
        <div className="cam-img">
          <img src={h.thumb} alt={`Helicorder ${h.scnl}`} loading="lazy" onError={() => setFailed(true)} />
          <span className="cam-zoom">Perbesar</span>
        </div>
      )}
    </button>
  );
}
