// Gempa terkini USGS: data pendamping, selalu di bawah subjudul dan sumbernya sendiri. Tidak pernah dijumlahkan dengan
// kajian gempa PVMBG dan tidak menyatakan apa pun soal tsunami. Satu sakelar (Lapisan peta) mengatur semua tampilannya.
import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { api, km, fmtTime, fmtAgo } from './api';
import { createSwitch, usePolled } from './companion';
import { distanceKm } from './geo';
import { NotLoaded } from './components';
import { UsgsIcon, USGS_COLOR } from './icons';

const onSwitch = createSwitch('gs_usgs_on', true);

/** { enabled, on, events, meta, error }. Saat dimatikan pengguna, tidak ada permintaan berkala. */
export function useUsgs() {
  const on = onSwitch.use();
  const [off, setOff] = useState(false); // dimatikan di server
  const { data, error } = usePolled(api.usgs, on && !off, 60_000);
  if (data && !data.enabled && !off) setOff(true);
  return { enabled: !off, on, events: data?.events || [], meta: data?.meta || null, error };
}

export const usgsMag = (e) => `M${e.magnitude.toLocaleString('id-ID', { minimumFractionDigits: 1 })}`;

/** Baris sakelar dan keterangan di panel Lapisan peta. */
export function UsgsControl({ usgs }) {
  return (
    <>
      <label className="lp-row">
        <input type="checkbox" checked={usgs.on} onChange={(e) => onSwitch.set(e.target.checked)} />
        <UsgsIcon size={15} color={USGS_COLOR} />
        <span>Gempa terkini (7 hari)</span>
      </label>
      <div className="small muted lp-note">
        Gempa M ≥ 4,5 di sekitar Indonesia dari U.S. Geological Survey, bukan dari PVMBG. Angkanya masih awal dan bisa berbeda dari BMKG. Bila dimatikan, gempa ini juga hilang dari tab Terbaru dan
        Analisis lokasi.
        {usgs.error && !usgs.meta ? ' Data belum bisa dimuat saat ini.' : ''}
      </div>
    </>
  );
}

export function UsgsCredit({ meta }) {
  return (
    <div className="small muted">
      Sumber:{' '}
      <a href={meta?.url || 'https://earthquake.usgs.gov/'} target="_blank" rel="noreferrer">
        USGS <ExternalLink size={10} />
      </a>
      , data awal; angkanya bisa berbeda dari BMKG dan PVMBG. Untuk informasi resmi gempa dan tsunami, ikuti BMKG.
      {meta && (
        <>
          {' '}
          · {meta.scope} · {meta.stale ? 'data lama, dari' : 'diperbarui'} {fmtTime(meta.fetchedAt)}
        </>
      )}
    </div>
  );
}

function Row({ e, distance }) {
  return (
    <a className="feed-item" href={e.url} target="_blank" rel="noreferrer">
      <UsgsIcon size={18} color={USGS_COLOR} />
      <div>
        <b>{usgsMag(e)}</b> {e.place}
        <div className="small muted">
          {distance != null && `${km(distance)} dari titik · `}
          {fmtTime(e.time)} ({fmtAgo(e.time)}) · kedalaman {e.depthKm ?? '-'} km · {e.reviewed ? 'sudah ditinjau USGS' : 'otomatis, belum ditinjau'}
        </div>
      </div>
    </a>
  );
}

/** Tab "Terbaru": 5 gempa terbaru di wilayah Indonesia. */
export function UsgsFeed({ usgs }) {
  if (!usgs.enabled || !usgs.on) return null;
  return (
    <section className="feed usgs-block" aria-label="Gempa terkini USGS">
      <div className="recs-head">
        <UsgsIcon size={15} color={USGS_COLOR} /> Gempa terkini · USGS (bukan PVMBG)
      </div>
      {usgs.events.slice(0, 5).map((e) => (
        <Row key={e.id} e={e} />
      ))}
      {!usgs.meta && usgs.error && <NotLoaded what="Gempa terkini USGS" />}
      {usgs.meta && usgs.events.length === 0 && <div className="small muted">Tidak ada gempa M ≥ 4,5 di wilayah Indonesia pada feed USGS 7 hari terakhir.</div>}
      <UsgsCredit meta={usgs.meta} />
    </section>
  );
}

const NEAR_KM = 300; // sama dengan jangkauan kajian gempa PVMBG di analisis titik
/** Analisis titik: gempa USGS 7 hari terakhir dalam 300 km, terpisah dari kajian PVMBG. */
export function UsgsNear({ usgs, lat, lng }) {
  if (!usgs?.enabled || !usgs.on) return null;
  const near = usgs.events
    .map((e) => ({ e, d: distanceKm(lat, lng, e.lat, e.lng) }))
    .filter((x) => x.d <= NEAR_KM)
    .sort((a, b) => a.d - b.d)
    .slice(0, 5);
  return (
    <section className="usgs-block">
      <h4 className="sec-title">
        <UsgsIcon size={15} color={USGS_COLOR} /> Gempa terkini di sekitar (≤{NEAR_KM} km, 7 hari) · USGS
      </h4>
      {!usgs.meta && usgs.error ? (
        <NotLoaded what="Gempa terkini USGS" />
      ) : (
        <div className="feed">
          {near.map(({ e, d }) => (
            <Row key={e.id} e={e} distance={d} />
          ))}
          {usgs.meta && near.length === 0 && <div className="small muted">Tidak ada gempa M ≥ 4,5 dalam {NEAR_KM} km pada feed USGS 7 hari terakhir.</div>}
        </div>
      )}
      <UsgsCredit meta={usgs.meta} />
    </section>
  );
}
