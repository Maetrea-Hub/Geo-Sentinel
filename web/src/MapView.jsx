import { useEffect, useMemo, useRef, useState } from 'react';
import { Layers, LocateFixed, Maximize2, Minimize2, Minus, Plus, ChevronDown, Tags, CircleDot, ListCollapse, ShieldAlert, Map as MapIcon, X } from 'lucide-react';
import { MapContainer, TileLayer, Circle, CircleMarker, IconMarker, PlaceLabels, Polygon, tip } from './leaflet';
import { STATUS_COLOR, HAZARD_COLOR, markerHtml, MarkerPreview as LegendMarker, VolcanoIcon, QuakeIcon, TsunamiIcon, LandslideIcon, GeofenceIcon, DANGER, DANGER_GRADIENT, DISTANCE_RINGS, AVIATION_COLOR } from './icons';
import { km, api, fmtTime } from './api';
import { getPosition } from './geo';
import { mmiMax, mmiLabel } from './glossary';
import { UsgsControl, usgsMag } from './Usgs';
import { RainMarkers, RainLegend, RainControl } from './RainMap';

// Data nama wilayah dimuat sekali per sesi dan dipakai bersama semua peta.
let placesPromise = null;
function usePlaces() {
  const [places, setPlaces] = useState(null);
  useEffect(() => {
    placesPromise = placesPromise || api.places().then((r) => r.places).catch(() => []);
    let alive = true;
    placesPromise.then((p) => alive && setPlaces(p));
    return () => {
      alive = false;
    };
  }, []);
  return places;
}

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const periodLabel = (p) => {
  const [y, m] = String(p).split('-');
  return `${BULAN[Number(m) - 1] || m} ${y}`;
};

// Daftar layer WMS MAGMA (allowlist server), dimuat sekali per sesi.
let wmsPromise = null;
function useWmsLayers() {
  const [layers, setLayers] = useState([]);
  useEffect(() => {
    wmsPromise = wmsPromise || api.wmsLayers().then((r) => r.layers).catch(() => []);
    let alive = true;
    wmsPromise.then((l) => alive && setLayers(l));
    return () => {
      alive = false;
    };
  }, []);
  return layers;
}

// Area peringatan CAP aktif, dimuat ulang tiap 2 menit selama peta terbuka.
function useCapActive(enabled) {
  const [data, setData] = useState([]);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const active = (list) => list.filter((c) => !c.expires || Date.parse(c.expires) > Date.now());
    // Bila gagal dimuat, area yang sudah berakhir tetap dibuang dari salinan terakhir
    const load = () => api.capActive().then((r) => alive && setData(active(r.alerts))).catch(() => alive && setData(active));
    load();
    const t = setInterval(load, 120_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [enabled]);
  return data;
}

const BASEMAPS = {
  satelit: {
    label: 'Satelit',
    url: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',
    attribution: 'Sentinel-2 cloudless 2016 © <a href="https://s2maps.eu">EOX IT Services</a> (CC BY 4.0, data Copernicus)',
    maxNativeZoom: 15,
  },
  gelap: {
    label: 'Gelap',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    className: 'tiles-dark',
  },
  standar: {
    label: 'Standar',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  },
};

export const LAYER_DEFS = [
  { key: 'labels', label: 'Nama wilayah', Icon: Tags, color: '#efefef' },
  { key: 'rings', label: 'Cincin jarak titik (5–50 km)', Icon: CircleDot, color: DANGER[2] },
  { key: 'cap', label: 'Area peringatan resmi aktif (CAP)', Icon: ShieldAlert, color: '#e5383b' },
  { key: 'volcano', label: 'Gunung api (status resmi)', Icon: VolcanoIcon, color: STATUS_COLOR[3] },
  { key: 'radius', label: 'Radius rekomendasi', Icon: VolcanoIcon, color: '#f08a24', dashed: true },
  { key: 'earthquake', label: 'Gempa bumi (kajian terbaru)', Icon: QuakeIcon, color: HAZARD_COLOR.earthquake },
  { key: 'tsunami', label: 'Gempa berpotensi tsunami', Icon: TsunamiIcon, color: HAZARD_COLOR.tsunami },
  { key: 'ground', label: 'Gerakan tanah (laporan)', Icon: LandslideIcon, color: HAZARD_COLOR.ground },
  { key: 'archive', label: 'Sebaran riwayat 12 bulan', Icon: QuakeIcon, color: '#9c9ca3' },
  { key: 'geofence', label: 'Titik pantauan & geofence', Icon: GeofenceIcon, color: HAZARD_COLOR.point },
];

/** Bagian akordeon panel lapisan: hanya satu yang terbuka; penanda jumlah lapisan aktif. */
function Section({ title, count, open, onToggle, children }) {
  return (
    <div className={`lp-section ${open ? 'open' : ''}`}>
      <button className="lp-head" onClick={onToggle} aria-expanded={open}>
        <span>{title}</span>
        <span className="lp-head-right">
          {count > 0 && <span className="lp-count">{count} aktif</span>}
          <ChevronDown size={15} className={open ? 'rot' : ''} />
        </span>
      </button>
      {open && <div className="lp-body">{children}</div>}
    </div>
  );
}

export default function MapView({
  volcanoes = [],
  earthquakes = [],
  ground = [],
  archive = { earthquake: [], ground: [] },
  points = [],
  picked,
  onPick,
  initialLayers,
  center = [-2.5, 118],
  zoom = 5,
  className = '',
  children,
  focus,
  erupting = [],
  legendContent = null,
  hideLayers = [],
  usgs = null, // hasil useUsgs() dan useRainMap(); hanya diberikan oleh Dashboard
  rain = null,
}) {
  const [layers, setLayers] = useState({ labels: true, rings: true, cap: true, ...(initialLayers || { volcano: true, radius: true, earthquake: true, tsunami: true, ground: true, archive: false, geofence: true }) });
  const [legend, setLegend] = useState(true);
  const places = usePlaces();
  const capAlerts = useCapActive(layers.cap);
  const wms = useWmsLayers();
  const [wmsOn, setWmsOn] = useState({});
  const [wmsOpacity, setWmsOpacity] = useState({});
  const [wmsPeriod, setWmsPeriod] = useState({});
  const periodOf = (l) => (l.template ? wmsPeriod[l.index] || l.defaultPeriod : null);
  const pq = (l) => (periodOf(l) ? `?period=${periodOf(l)}` : '');
  const [wmsInfo, setWmsInfo] = useState(null);
  const activeWms = wms.filter((l) => wmsOn[l.index]);

  // Klik peta: teruskan ke induk; bila layer WMS aktif, ambil juga atribut zona di titik itu.
  async function handleClick(lat, lng) {
    onPick?.(lat, lng);
    if (!activeWms.length) return;
    const z = Math.max(4, Math.min(17, Math.round(mapRef.current?.getZoom() || 10)));
    setWmsInfo({ loading: true, lat, lng });
    const results = await Promise.all(activeWms.map((l) => api.wmsInfo(l.index, lat, lng, z, periodOf(l)).catch((e) => ({ layer: { label: l.label }, error: e.message, features: [] }))));
    setWmsInfo({ lat, lng, results });
  }
  const avoid = useMemo(() => volcanoes.filter((v) => Number.isFinite(v.lat)).map((v) => [v.lat, v.lng]), [volcanoes]);
  const [basemap, setBasemap] = useState('satelit');
  const [panel, setPanel] = useState(false);
  const [openSec, setOpenSec] = useState('bahaya');
  const toggleSec = (id) => setOpenSec((cur) => (cur === id ? null : id));
  const [full, setFull] = useState(false);
  const mapRef = useRef(null);

  useEffect(() => {
    setTimeout(() => mapRef.current?.invalidateSize(), 220);
  }, [full]);
  // Fokus terbaru, dibaca saat peta selesai dibuat (fokus bisa tiba sebelum atau sesudah peta siap)
  const focusRef = useRef(focus);
  useEffect(() => {
    focusRef.current = focus;
    if (focus && mapRef.current) mapRef.current.flyTo([focus.lat, focus.lng], Math.max(mapRef.current.getZoom(), focus.zoom || 9), { duration: 0.8 });
  }, [focus]);

  function locate() {
    getPosition()
      .then((p) => {
        mapRef.current?.flyTo([p.lat, p.lng], 11);
        onPick?.(p.lat, p.lng);
      })
      .catch((e) => alert(e.message));
  }

  const bm = BASEMAPS[basemap];
  // Lewati kejadian tanpa koordinat valid agar Leaflet tidak gagal menggambar.
  // Lewati koordinat kosong/(0,0)/di luar wilayah Indonesia agar tidak tergambar di tempat yang salah
  const geo = (arr) => (arr || []).filter((e) => Number.isFinite(e?.lat) && Number.isFinite(e?.lng) && !(e.lat === 0 && e.lng === 0) && e.lat >= -15 && e.lat <= 10 && e.lng >= 90 && e.lng <= 145);
  const quakesNormal = geo(earthquakes).filter((e) => !e.tsunamiPotential);
  const quakesTsunami = geo(earthquakes).filter((e) => e.tsunamiPotential);
  const usgsShown = usgs?.enabled && usgs.on;
  const rainShown = rain?.enabled && rain.on;
  const companions = [usgs?.enabled && 'USGS', rain?.enabled && 'Open-Meteo'].filter(Boolean);

  return (
    <div className={`mapview ${full ? 'is-full' : ''} ${className}`}>
      <MapContainer center={center} zoom={zoom} className="map" onClick={handleClick} onReady={(m) => {
          mapRef.current = m;
          // Tunggu ukuran kontainer final (grid), lalu bingkai fokus terbaru atau seluruh Indonesia.
          setTimeout(() => {
            m.invalidateSize();
            const f = focusRef.current;
            if (f) m.setView([f.lat, f.lng], f.zoom || 9);
            else m.fitBounds([[-10.5, 95], [5.8, 141]], { padding: [10, 10] });
          }, 80);
        }}>
        <TileLayer key={basemap} url={bm.url} attribution={bm.attribution} maxNativeZoom={bm.maxNativeZoom} className={bm.className} />
        {activeWms.map((l) => (
          <TileLayer
            key={`wms-${l.index}-${periodOf(l) || ''}`}
            url={`/api/wms/tile/${l.index}/{z}/{x}/{y}.png${pq(l)}`}
            attribution="Layer WMS: MAGMA Indonesia, PVMBG"
            pane="wms"
            zIndex={300}
            maxNativeZoom={17}
            opacity={wmsOpacity[l.index] ?? l.opacity}
          />
        ))}
        {layers.labels && basemap === 'satelit' && <PlaceLabels places={places} avoid={avoid} />}

        {picked &&
          layers.rings &&
          DISTANCE_RINGS.map((r) => (
            <Circle
              key={`ring-${r.km}-${picked.lat}-${picked.lng}`}
              center={[picked.lat, picked.lng]}
              radius={r.km * 1000}
              interactive={false}
              pathOptions={{ color: DANGER[r.level], weight: 1.5, fill: false, dashArray: '2 5', opacity: 0.9 }}
            />
          ))}
        {picked &&
          layers.rings &&
          DISTANCE_RINGS.map((r) => (
            <IconMarker
              key={`ringl-${r.km}-${picked.lat}-${picked.lng}`}
              center={[picked.lat + r.km / 111.32, picked.lng]}
              icon={markerHtml.ringLabel(`${r.km} km`, DANGER[r.level])}
              zIndexOffset={-200}
            />
          ))}

        {rainShown && <RainMarkers rain={rain} />}
        {layers.archive &&
          geo(archive.earthquake).map((e) => (
            <CircleMarker key={`ae-${e.id}`} center={[e.lat, e.lng]} radius={3} pathOptions={{ color: HAZARD_COLOR.earthquake, weight: 0, fillOpacity: 0.55 }} tooltip={tip(`Riwayat gempa M${e.magnitude ?? '-'}`, e.time)} />
          ))}
        {layers.archive &&
          geo(archive.ground).map((e) => (
            <CircleMarker key={`ag-${e.id}`} center={[e.lat, e.lng]} radius={3} pathOptions={{ color: HAZARD_COLOR.ground, weight: 0, fillOpacity: 0.65 }} tooltip={tip(`Riwayat gerakan tanah · ${e.name}`, e.time)} />
          ))}

        {layers.cap &&
          capAlerts.flatMap((c) =>
            c.areas.flatMap((a, ai) => [
              ...a.polygons.map((poly, pi) => (
                <Polygon
                  key={`capp-${c.id}-${ai}-${pi}`}
                  positions={poly}
                  pathOptions={{ color: '#e5383b', weight: 2, fillColor: '#e5383b', fillOpacity: 0.25 }}
                  tooltip={tip(`Area peringatan resmi (CAP): ${c.headline}`, a.desc, c.expires ? `Berlaku hingga ${fmtTime(c.expires)}` : null)}
                />
              )),
              ...a.circles.map((ci, k) => (
                <Circle
                  key={`capc-${c.id}-${ai}-${k}`}
                  center={[ci.lat, ci.lng]}
                  radius={ci.km * 1000}
                  pathOptions={{ color: AVIATION_COLOR[c.color] || '#e5383b', weight: 1.5, fillOpacity: 0.05, dashArray: '8 6' }}
                  tooltip={tip(`VONA ${c.headline}`, c.direction ? `Arah sebaran abu: ${c.direction}` : null, c.expires ? `Berlaku hingga ${fmtTime(c.expires)}` : null)}
                />
              )),
            ])
          )}
        {layers.radius &&
          geo(volcanoes)
            .filter((v) => v.status >= 2 && v.radii?.[0])
            .map((v) => (
              <Circle
                key={`r-${v.code}`}
                center={[v.lat, v.lng]}
                radius={v.radii[0].km * 1000}
                interactive={false}
                pathOptions={{ color: STATUS_COLOR[v.status], weight: 1.5, fillOpacity: 0.14, dashArray: '5 4' }}
              />
            ))}

        {layers.geofence &&
          points.map((p) => (
            <Circle
              key={`gf-${p.id}-${p.radius_km}`}
              center={[p.lat, p.lng]}
              radius={(p.radius_km || 25) * 1000}
              interactive={false}
              pathOptions={{ color: HAZARD_COLOR.point, weight: 1.5, fillOpacity: 0.06, dashArray: '2 6' }}
            />
          ))}
        {layers.geofence &&
          points.map((p) => <IconMarker key={`pt-${p.id}`} center={[p.lat, p.lng]} icon={markerHtml.point()} zIndexOffset={900} tooltip={tip(p.label, `Geofence ${km(p.radius_km)}`)} />)}

        {usgsShown &&
          usgs.events.map((e) => (
            <IconMarker
              key={`us-${e.id}`}
              center={[e.lat, e.lng]}
              icon={markerHtml.usgs(e.magnitude)}
              zIndexOffset={-50}
              tooltip={tip(`Gempa ${usgsMag(e)} · USGS (data awal)`, e.place, `${fmtTime(e.time)} · kedalaman ${e.depthKm ?? '-'} km`, 'Sumber: USGS, bukan PVMBG')}
            />
          ))}
        {layers.ground &&
          geo(ground).map((g) => <IconMarker key={`gm-${g.id}`} center={[g.lat, g.lng]} icon={markerHtml.ground()} tooltip={tip(g.kind === 'relokasi' ? 'Kajian lahan relokasi (gerakan tanah)' : 'Laporan gerakan tanah', g.title, `Tanggal laporan ${g.time} ${g.timeZone || ''}`)} />)}
        {layers.earthquake &&
          quakesNormal.map((e) => (
            <IconMarker key={`eq-${e.id}`} center={[e.lat, e.lng]} icon={markerHtml.earthquake(e.magnitude, false)} tooltip={tip(`Gempa M${e.magnitude} · kedalaman ${e.depthKm} km`, e.nearestCity, `${e.time} ${e.timeZone}`, mmiMax(e.mmi) ? `Dirasakan hingga ${mmiLabel(mmiMax(e.mmi))}` : null)} />
          ))}
        {layers.tsunami &&
          quakesTsunami.map((e) => (
            <IconMarker key={`ts-${e.id}`} center={[e.lat, e.lng]} icon={markerHtml.earthquake(e.magnitude, true)} zIndexOffset={500} tooltip={tip(`Gempa M${e.magnitude} — berpotensi tsunami (sumber)`, e.nearestCity, `${e.time} ${e.timeZone}`, mmiMax(e.mmi) ? `Dirasakan hingga ${mmiLabel(mmiMax(e.mmi))}` : null)} />
          ))}
        {layers.volcano &&
          geo(volcanoes).map((v) => (
            <IconMarker
              key={v.code}
              center={[v.lat, v.lng]}
              icon={markerHtml.volcano(v.status, erupting.includes(v.name))}
              zIndexOffset={v.status * 100 + (erupting.includes(v.name) ? 50 : 0)}
              onClick={() => (window.location.hash = `#/gunung/${v.code}`)}
              tooltip={tip(`${v.name} · ${v.statusLabel}`, v.radii?.[0] ? `Radius rekomendasi ${km(v.radii[0].km)}` : null, 'Klik untuk detail gunung')}
            />
          ))}
        {picked && <IconMarker center={[picked.lat, picked.lng]} icon={markerHtml.point()} zIndexOffset={1000} tooltip={tip('Titik dianalisis')} />}
        {children}
      </MapContainer>

      <div className="map-tl">
        <button className={`map-btn ${panel ? 'on' : ''}`} onClick={() => setPanel(!panel)} title="Lapisan peta" aria-label="Lapisan peta">
          <Layers size={18} />
        </button>
      </div>
      <button className="map-btn map-tr" onClick={() => setFull(!full)} title={full ? 'Keluar layar penuh' : 'Layar penuh'} aria-label="Layar penuh">
        {full ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
      </button>
      <div className="map-bl">
        <button className="map-btn flat" onClick={locate} title="Lokasi saya" aria-label="Lokasi saya">
          <LocateFixed size={18} />
        </button>
        <button className="map-btn flat" onClick={() => mapRef.current?.zoomOut()} aria-label="Perkecil">
          <Minus size={18} />
        </button>
        <button className="map-btn flat" onClick={() => mapRef.current?.zoomIn()} aria-label="Perbesar">
          <Plus size={18} />
        </button>
      </div>

      <div className={`map-legend ${legend ? '' : 'collapsed'}`}>
        <button className="ml-head" onClick={() => setLegend(!legend)} aria-expanded={legend}>
          <ListCollapse size={14} /> Legenda
        </button>
        {legend && (
          <div className="ml-body">
            {legendContent}
            {!legendContent && (
            <>
            <div className="ml-row">
              {[1, 2, 3, 4].map((s) => (
                <span key={s} title={`Level ${['', 'I', 'II', 'III', 'IV'][s]}`}>
                  <LegendMarker m={markerHtml.volcano(s)} /> {['', 'I', 'II', 'III', 'IV'][s]}
                </span>
              ))}
            </div>
            <div className="ml-row">
              <span>
                <LegendMarker m={markerHtml.earthquake(5, false)} /> Gempa
              </span>
              <span>
                <LegendMarker m={markerHtml.earthquake(5, true)} /> Tsunami
              </span>
              <span>
                <LegendMarker m={markerHtml.ground()} /> Longsor
              </span>
            </div>
            <div className="ml-row">
              <span title="Ada laporan letusan dalam 24 jam terakhir">
                <LegendMarker m={markerHtml.volcano(3, true)} /> Letusan 24 jam
              </span>
              <span>
                <LegendMarker m={markerHtml.point()} /> Titik pantau
              </span>
            </div>
            {usgsShown && (
              <div className="ml-row">
                <span>
                  <LegendMarker m={markerHtml.usgs(5)} /> Gempa 7 hari (USGS)
                </span>
              </div>
            )}
            <div className="ml-row">
              <span>
                <i className="ml-sw" style={{ background: 'rgba(229,56,59,.35)', borderColor: '#e5383b' }} /> Area CAP
              </span>
              <span>
                <i className="ml-sw ring" style={{ borderColor: AVIATION_COLOR.ORANGE }} /> Area VONA
              </span>
            </div>
            </>
            )}
            {rainShown && <RainLegend rain={rain} />}
            {activeWms.map((l) => (
              <div key={l.index} className="ml-wms">
                <span className="small">
                  {l.label}
                  {periodOf(l) ? ` — ${periodLabel(periodOf(l))}` : ''}
                </span>
                <img src={`${l.legend}${pq(l)}`} alt={`Legenda ${l.label}`} loading="lazy" />
              </div>
            ))}
            {!legendContent && (
              <div className="ml-scale">
                <div style={{ background: DANGER_GRADIENT }} />
                <div className="ml-scale-labels">
                  <span>Dekat / KRB III</span>
                  <span>Jauh / luar KRB</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {wmsInfo && (
        <div className="wms-info" role="status">
          <div className="wms-info-head">
            <b>Atribut zona (WMS)</b>
            <button className="icon-btn" onClick={() => setWmsInfo(null)} aria-label="Tutup">
              <X size={14} />
            </button>
          </div>
          {wmsInfo.loading && <div className="small muted">Memuat atribut…</div>}
          {wmsInfo.results?.map((r, k) => (
            <div key={k} className="wms-info-layer">
              <div className="eyebrow">{r.layer?.label}</div>
              {r.error && <div className="small muted">Gagal: {r.error}</div>}
              {!r.error && r.features.length === 0 && <div className="small muted">Tidak ada zona di titik ini.</div>}
              {r.period && <div className="small muted">Periode {periodLabel(r.period)}</div>}
              {r.features.slice(0, 1).map((fields, j) => (
                <dl key={j}>
                  {fields.map((f) => (
                    <div key={f.label}>
                      <dt>{f.label}</dt>
                      <dd>
                        {f.level != null ? (
                          <span className="badge level" style={{ '--c': DANGER[f.level] }}>
                            <i className="dot" style={{ background: DANGER[f.level] }} />
                            {f.value}
                          </span>
                        ) : f.status ? (
                          <span className="badge" style={{ '--c': STATUS_COLOR[f.status] }}>
                            <VolcanoIcon size={12} color={STATUS_COLOR[f.status]} /> {f.value}
                          </span>
                        ) : (
                          f.value
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              ))}
            </div>
          ))}
          <div className="small muted">
            Sumber: MAGMA Indonesia, PVMBG
            {wmsInfo.results?.find((r) => r.meta)?.meta && ` · diambil ${fmtTime(wmsInfo.results.find((r) => r.meta).meta.fetchedAt)}`}. Bukan kanal peringatan resmi PVMBG.
          </div>
        </div>
      )}

      {panel && (
        <div className="layer-panel" role="dialog" aria-label="Lapisan peta">
          <div className="lp-top">
            <b>Lapisan peta</b>
            <button className="icon-btn" onClick={() => setPanel(false)} aria-label="Tutup panel lapisan">
              <X size={14} />
            </button>
          </div>
          <div className="lp-basemap">
            <span className="small muted">Peta dasar</span>
            <div className="seg small">
              {Object.entries(BASEMAPS).map(([k, b]) => (
                <button key={k} className={basemap === k ? 'on' : ''} onClick={() => setBasemap(k)}>
                  {b.label}
                </button>
              ))}
            </div>
          </div>
          <div className="lp-scroll">
            <Section title="Peta bahaya" count={LAYER_DEFS.filter((d) => layers[d.key] && !hideLayers.includes(d.key)).length} open={openSec === 'bahaya'} onToggle={() => toggleSec('bahaya')}>
              {LAYER_DEFS.filter((d) => !hideLayers.includes(d.key)).map(({ key, label, Icon, color }) => (
                <label key={key} className="lp-row">
                  <input type="checkbox" checked={!!layers[key]} onChange={(e) => setLayers({ ...layers, [key]: e.target.checked })} />
                  <Icon size={15} color={color} />
                  <span>{label}</span>
                </label>
              ))}
            </Section>
            {wms.length > 0 && (
              <Section title="Peta resmi PVMBG (WMS)" count={activeWms.length} open={openSec === 'wms'} onToggle={() => toggleSec('wms')}>
                {[...new Set(wms.map((l) => l.group))].map((g) => (
                  <div key={g} className="wms-group">
                    <div className="wms-group-title">{g}</div>
                    {wms
                      .filter((l) => l.group === g)
                      .map((l) => (
                        <div key={l.index} className={`wms-row ${wmsOn[l.index] ? 'on' : ''}`}>
                          <label className="lp-row">
                            <input
                              type="checkbox"
                              checked={!!wmsOn[l.index]}
                              onChange={(e) => {
                                setWmsOn({ ...wmsOn, [l.index]: e.target.checked });
                                if (e.target.checked && l.bounds) mapRef.current?.fitBounds(l.bounds);
                              }}
                            />
                            <MapIcon size={15} color={HAZARD_COLOR[l.hazard] || STATUS_COLOR[3]} />
                            <span>{l.label}</span>
                          </label>
                          {(l.template && l.periods.length > 0) || wmsOn[l.index] ? (
                            <div className="wms-ctrl">
                              {l.template && l.periods.length > 0 && (
                                <select className="wms-period" value={periodOf(l) || ''} onChange={(e) => setWmsPeriod({ ...wmsPeriod, [l.index]: e.target.value })} aria-label={`Periode ${l.label}`}>
                                  {l.periods.map((p) => (
                                    <option key={p} value={p}>
                                      {periodLabel(p)}
                                    </option>
                                  ))}
                                </select>
                              )}
                              {wmsOn[l.index] && (
                                <input
                                  className="wms-opacity"
                                  type="range"
                                  min="0.15"
                                  max="1"
                                  step="0.05"
                                  value={wmsOpacity[l.index] ?? l.opacity}
                                  onChange={(e) => setWmsOpacity({ ...wmsOpacity, [l.index]: Number(e.target.value) })}
                                  aria-label={`Opasitas ${l.label}`}
                                  title="Opasitas"
                                />
                              )}
                            </div>
                          ) : null}
                        </div>
                      ))}
                  </div>
                ))}
                <div className="small muted lp-note">Ketuk peta untuk melihat atribut zona. Penggeser = opasitas.</div>
              </Section>
            )}
            {companions.length > 0 && (
              <Section title={`Data pendamping (${companions.join(', ')})`} count={Number(Boolean(usgsShown)) + Number(Boolean(rainShown))} open={openSec === 'lain'} onToggle={() => toggleSec('lain')}>
                {usgs?.enabled && <UsgsControl usgs={usgs} />}
                {rain?.enabled && <RainControl rain={rain} />}
              </Section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
