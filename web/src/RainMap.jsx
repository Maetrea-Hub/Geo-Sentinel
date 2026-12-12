// Layer curah hujan di peta Dashboard: perkiraan Open-Meteo di titik kota, dimatikan secara bawaan.
// Warnanya satu rona biru, bukan hijau-kuning-merah, supaya tidak terbaca sebagai tingkat bahaya resmi.
import { useState } from 'react';
import { CloudRain, ExternalLink } from 'lucide-react';
import { api, fmtTime } from './api';
import { createSwitch, usePolled } from './companion';
import { CircleMarker, tip } from './leaflet';

const onSwitch = createSwitch('gs_rainmap_on', false);
const RAIN_DAYS = ['Hari ini', 'Besok', 'Lusa'];
const RAIN_ICON = '#6fb4f5';

/** Kelas hujan harian (mm). Nama hanya untuk batas yang baku: lebat ≥ 50, sangat lebat > 100 (sama dengan server/src/rain.js). */
const CLASSES = [
  { test: (v) => v > 100, fill: '#123a86', r: 11, label: '> 100', name: 'sangat lebat' },
  { test: (v) => v >= 50, fill: '#2467c4', r: 9, label: '50–100', name: 'lebat' },
  { test: (v) => v >= 20, fill: '#4f97e8', r: 7.5, label: '20–50' },
  { test: (v) => v >= 5, fill: '#93c4f8', r: 6, label: '5–20' },
  { test: (v) => v >= 1, fill: '#e2f0ff', r: 4.8, label: '1–5' },
  { test: () => true, fill: 'transparent', r: 3.6, label: '< 1' },
];
/** Urutan legenda: dari yang paling sedikit. */
export const RAIN_CLASSES = [...CLASSES].reverse();
const classOf = (v) => CLASSES.find((c) => c.test(v));

/** { enabled, on, day, setDay, points, total, meta, error } */
export function useRainMap() {
  const on = onSwitch.use();
  const [day, setDay] = useState(0);
  const [off, setOff] = useState(false); // dimatikan di server
  const { data, error } = usePolled(api.rainMap, on && !off, 30 * 60_000);
  if (data && !data.enabled && !off) setOff(true);
  return { enabled: !off, on, day, setDay, points: data?.points || [], total: data?.total || 0, meta: data?.meta || null, error };
}

export function RainMarkers({ rain }) {
  return rain.points.map((p) => {
    const v = p.mm[rain.day];
    if (v == null) return null; // tidak ada data: tidak digambar sebagai 0 mm
    const c = classOf(v);
    return (
      <CircleMarker
        key={`rain-${p.name}-${p.lat}-${p.lng}`}
        center={[p.lat, p.lng]}
        radius={c.r}
        pathOptions={{ color: '#ffffff', weight: 1.3, opacity: 0.9, fillColor: c.fill, fillOpacity: c.fill === 'transparent' ? 0 : 0.88 }}
        tooltip={tip(`${p.name}: ${v.toLocaleString('id-ID', { maximumFractionDigits: 1 })} mm${c.name ? ` (${c.name})` : ''}`, `Perkiraan hujan ${RAIN_DAYS[rain.day].toLowerCase()}`, 'Open-Meteo.com, model cuaca, bukan alat ukur')}
      />
    );
  });
}

/** Legenda di peta; kredit dan tautan Open-Meteo wajib berada di dekat datanya (CC BY 4.0). */
export function RainLegend({ rain }) {
  if (!rain.meta) return null;
  return (
    <div className="ml-rain">
      <div className="ml-rain-title">Hujan {RAIN_DAYS[rain.day].toLowerCase()} (mm)</div>
      <div className="ml-rain-scale">
        {RAIN_CLASSES.map((c) => (
          <span key={c.label} title={c.name}>
            <i style={{ width: c.r * 1.7, height: c.r * 1.7, background: c.fill }} />
            {c.label}
          </span>
        ))}
      </div>
      <div className="ml-rain-credit">
        <a href={rain.meta.url} target="_blank" rel="noreferrer">
          {rain.meta.source}
        </a>{' '}
        ({rain.meta.license}){rain.meta.stale ? ' · data lama' : ''}
      </div>
    </div>
  );
}

/** Baris sakelar, pilihan hari, dan keterangan di panel Lapisan peta. */
export function RainControl({ rain }) {
  const missing = rain.total - rain.points.length;
  return (
    <>
      <label className="lp-row">
        <input type="checkbox" checked={rain.on} onChange={(e) => onSwitch.set(e.target.checked)} />
        <CloudRain size={15} color={RAIN_ICON} />
        <span>Curah hujan per kota</span>
      </label>
      {rain.on && (
        <div className="seg small rain-days" role="group" aria-label="Hari yang ditampilkan">
          {RAIN_DAYS.map((d, i) => (
            <button key={d} type="button" className={rain.day === i ? 'on' : ''} aria-pressed={rain.day === i} onClick={() => rain.setDay(i)}>
              {d}
            </button>
          ))}
        </div>
      )}
      <div className="small muted lp-note">
        Perkiraan model cuaca{' '}
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
          Open-Meteo.com <ExternalLink size={9} />
        </a>{' '}
        di titik kota, bukan alat ukur, bukan rata-rata wilayah, dan bukan tingkat bahaya. Tempat tanpa lingkaran berarti tidak ada titik data.
        {rain.on && rain.meta && ` ${rain.meta.stale ? 'Data lama, dari' : 'Diperbarui'} ${fmtTime(rain.meta.fetchedAt)}.`}
        {rain.on && !rain.meta && (rain.error ? ' Data belum bisa dimuat saat ini.' : ' Memuat…')}
        {rain.on && rain.meta && missing > 0 && ` ${missing} kota belum bisa dimuat.`}
      </div>
    </>
  );
}
