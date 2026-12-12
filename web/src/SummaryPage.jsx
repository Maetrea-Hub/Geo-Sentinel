// Ringkasan situasi A4 (siap cetak / simpan PDF / bagikan) untuk satu titik, mis. kantor desa atau sekolah.
// Isi berasal dari data resmi MAGMA Indonesia (PVMBG), ditambah hujan (Open-Meteo) dan saran berbasis aturan yang diberi label sendiri.
import { useState } from 'react';
import { ArrowLeft, Printer, Link2, Check } from 'lucide-react';
import { api, km, fmtTime } from './api';
import { useAsync, Loading, ErrorBox } from './components';
import { meaningSentences, uncheckedParts, ExplainText } from './Explain';
import { mmiMax, mmiLabel } from './glossary';
import { rainSentence, RainCredit } from './RainPanel';
import { AdviceSheet } from './AdviceCard';

const field = (fields, label) => fields?.find((f) => f.label === label) || null;
const titleCase = (t) => String(t || '').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const cleanRec = (t) =>
  String(t || '')
    .replace(/<[^>]+>/g, '')
    .replace(/^\s*Rekomendasi\s*/i, '')
    .trim();

function Sheet({ a, label, vols, gf, rain, advice, url }) {
  const [now] = useState(() => new Date());
  const h = a.hazards;
  const nearest = a.nearbyVolcanoes[0];
  const rec = nearest ? vols?.volcanoes?.find((v) => v.code === nearest.code)?.report : null;
  const fc = field(a.officialZones?.forecast?.fields, 'Prakiraan potensi gerakan tanah');
  const zoneRec = a.officialZones?.recommendation?.fields;
  const unchecked = uncheckedParts(a).join(' ');
  const UNKNOWN = 'Belum bisa diperiksa saat ini';
  const rows = [
    ['Kawasan Rawan Bencana gunung api', h.volcano ? `${h.volcano.zone} ${titleCase(h.volcano.volcanoName)}` : 'Di luar KRB gunung api'],
    ['Zona rekomendasi resmi (saat ini)', zoneRec ? `Di dalam zona rekomendasi G. ${titleCase(field(zoneRec, 'Gunung api')?.value)}` : unchecked.includes('zona rekomendasi') ? UNKNOWN : 'Tidak di dalam zona rekomendasi'],
    ['Peringatan resmi aktif (CAP)', a.activeCap?.length ? a.activeCap.map((c) => c.headline).join('; ') : unchecked.includes('CAP') ? UNKNOWN : 'Tidak ada'],
    ['Kerentanan gerakan tanah', h.groundMovement ? titleCase(h.groundMovement.susceptibility) : 'Tidak ada data zona'],
    ['Prakiraan gerakan tanah bulan ini', fc ? titleCase(fc.value) : a.meta?.checks?.forecast === false ? UNKNOWN : 'Tidak tercantum'],
    ['Kawasan rawan gempa bumi', h.earthquake?.zone?.replace('Kawasan Rawan Bencana Gempabumi', 'KRB gempa') || 'Tidak ada data zona'],
    ['Zona rawan tsunami', h.tsunami ? h.tsunami.unsur || 'Di dalam zona' : 'Di luar zona'],
  ];
  return (
    <article className="summary-sheet">
      <header className="ss-head">
        <img src="/logo-geosentinel.png" alt="GEO-SENTINEL" className="ss-logo" />
        <div className="ss-title">
          <div className="ss-kicker">Ringkasan situasi bahaya geologi</div>
          <h1>{label || 'Titik terpilih'}</h1>
          <div className="ss-meta">
            {[a.point.regency, a.point.province].filter(Boolean).join(', ') || 'Wilayah tidak diketahui'} · {a.point.lat.toFixed(4)}, {a.point.lng.toFixed(4)}
          </div>
          <div className="ss-meta">Dibuat {now.toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' })}</div>
        </div>
      </header>

      <section className="ss-sec ss-meaning">
        <h2>Apa artinya bagi lokasi ini?</h2>
        <ul>
          {meaningSentences(a, { recBelow: true }).map((it) => (
            <li key={it.key} className={`lv${it.level}`}>
              {it.body}
            </li>
          ))}
        </ul>
      </section>

      <section className="ss-sec ss-split">
        <h2>Kesimpulan dan saran</h2>
        {advice ? <AdviceSheet d={advice} /> : <p>Saran otomatis belum bisa dimuat. Ikuti rekomendasi resmi PVMBG dan arahan BPBD setempat.</p>}
      </section>

      <section className="ss-sec">
        <h2>Gunung api terdekat (≤ 100 km)</h2>
        {a.nearbyVolcanoes.length ? (
          <table className="ss-table">
            <thead>
              <tr>
                <th>Gunung api</th>
                <th>Status resmi</th>
                <th>Jarak</th>
                <th>Radius larangan</th>
                <th>Posisi titik</th>
              </tr>
            </thead>
            <tbody>
              {a.nearbyVolcanoes.map((v) => {
                const r = v.radii?.[0]?.km;
                return (
                  <tr key={v.code}>
                    <td>{v.name}</td>
                    <td>{v.statusLabel}</td>
                    <td>{km(v.distanceKm)}</td>
                    <td>{r ? km(r) : 'tertulis di rekomendasi'}</td>
                    <td>
                      {r ? (v.insideRadius ? 'DI DALAM radius' : `${km(v.marginKm)} di luar`) : '–'}
                      {v.sectorKm && `; rekomendasi resmi mencakup sampai ${km(v.sectorKm)} ke arah atau aliran sungai tertentu, cocokkan arahnya`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p>Tidak ada gunung api aktif dalam 100 km.</p>
        )}
      </section>

      <section className="ss-sec">
        <h2>Zona bahaya resmi di titik ini</h2>
        <table className="ss-table kv">
          <tbody>
            {rows.map(([k, v]) => (
              <tr key={k}>
                <th>{k}</th>
                <td>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="ss-sec">
        <h2>Curah hujan di sekitar titik</h2>
        {rain ? (
          <>
            <p>{rainSentence(rain)}</p>
            <RainCredit meta={rain.meta} />
          </>
        ) : (
          <p>Data curah hujan belum bisa dimuat.</p>
        )}
      </section>

      <section className="ss-sec ss-two">
        <div>
          <h2>Gempa bumi terdekat (kajian PVMBG)</h2>
          {a.nearbyEarthquakes.length ? (
            <ul className="ss-list">
              {a.nearbyEarthquakes.slice(0, 3).map((e) => (
                <li key={e.id}>
                  <b>M{e.magnitude}</b> · {km(e.distanceKm)} · {e.time} {e.timeZone}
                  {mmiMax(e.mmi) ? ` · dirasakan hingga ${mmiLabel(mmiMax(e.mmi))}` : ''}
                  {e.tsunamiPotential ? ' · berpotensi tsunami' : ''}
                </li>
              ))}
            </ul>
          ) : (
            <p>Tidak ada kajian gempa dalam 300 km pada arsip yang tersedia.</p>
          )}
        </div>
        <div>
          <h2>Laporan gerakan tanah terdekat (PVMBG)</h2>
          {a.nearbyGroundMovements.length ? (
            <ul className="ss-list">
              {a.nearbyGroundMovements.slice(0, 3).map((g) => (
                <li key={g.id}>
                  {g.distanceKm == null ? 'Kabupaten sama, lokasi tepat tidak dicantumkan' : km(g.distanceKm)} · laporan {String(g.time).slice(0, 10)} · {g.title}
                </li>
              ))}
            </ul>
          ) : (
            <p>Tidak ada laporan gerakan tanah di sekitar selama 12 bulan terakhir.</p>
          )}
        </div>
      </section>

      {gf && (
        <section className="ss-sec">
          <h2>
            Pantauan geofence {km(gf.radiusKm)} · {gf.days} hari terakhir
          </h2>
          <p>
            Gunung api di dalam lingkar: {gf.volcanoes.length ? gf.volcanoes.map((v) => `${v.name} (${v.statusLabel}${v.eruptions != null ? `, ${v.eruptions} laporan letusan` : ''})`).join('; ') : 'tidak ada'}.
            Kajian gempa: {gf.earthquakes.length}. Laporan gerakan tanah: {gf.groundMovements.length}.
          </p>
        </section>
      )}

      {rec?.recommendation && (
        <section className="ss-sec">
          <h2>
            Rekomendasi resmi PVMBG — G. {nearest.name} ({rec.date})
          </h2>
          <div className="ss-rec">
            <ExplainText text={cleanRec(rec.recommendation)} />
          </div>
        </section>
      )}

      <footer className="ss-foot">
        <p>
          <b>Sumber:</b> MAGMA Indonesia, PVMBG — data diperbarui {fmtTime(a.meta?.volcanoes?.fetchedAt || now.toISOString())}
          {a.meta?.volcanoes?.stale ? ' (DATA LAMA, belum dapat diperbarui)' : ''}. Status gunung api ditampilkan apa adanya dari sumber resmi.
        </p>
        <p>
          GEO-SENTINEL bukan kanal peringatan resmi PVMBG. Ikuti selalu arahan PVMBG dan BPBD setempat. Nomor darurat nasional: <b>112</b>.
        </p>
        <p className="ss-url">{url}</p>
      </footer>
    </article>
  );
}

export default function SummaryPage({ query }) {
  const lat = Number(query?.get('lat'));
  const lng = Number(query?.get('lng'));
  const label = query?.get('label') || '';
  const pointId = Number(query?.get('point')) || null;
  const valid = Number.isFinite(lat) && Number.isFinite(lng) && query?.get('lat') && query?.get('lng');
  const a = useAsync(() => (valid ? api.analyze(lat, lng) : Promise.reject(new Error('Koordinat tidak valid'))), [lat, lng]);
  const vols = useAsync(() => api.volcanoes());
  const rain = useAsync(() => (valid ? api.rain(lat, lng) : Promise.resolve(null)), [lat, lng]);
  const advice = useAsync(() => (valid ? api.advice(lat, lng) : Promise.resolve(null)), [lat, lng]);
  const gf = useAsync(() => (pointId ? api.geofence(pointId, 30).catch(() => null) : Promise.resolve(null)), [pointId]);
  const [copied, setCopied] = useState(false);
  const url = window.location.href;
  return (
    <div className="page summary-page">
      <div className="summary-toolbar">
        <button className="btn" onClick={() => (window.history.length > 1 ? window.history.back() : (window.location.hash = '#/'))}>
          <ArrowLeft size={15} /> Kembali
        </button>
        <span className="grow" />
        <button
          className="btn"
          onClick={() =>
            navigator.clipboard?.writeText(url).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            })
          }
        >
          {copied ? <Check size={15} /> : <Link2 size={15} />} {copied ? 'Tautan disalin' : 'Salin tautan'}
        </button>
        <button className="btn primary" onClick={() => window.print()} disabled={!a.data}>
          <Printer size={15} /> Cetak / Simpan PDF
        </button>
      </div>
      {a.loading && <Loading text="Menyusun ringkasan dari data resmi…" />}
      <ErrorBox error={a.error} onRetry={a.reload} />
      {a.data && !rain.loading && !advice.loading && <Sheet a={a.data} label={label} vols={vols.data} gf={gf.data} rain={rain.data} advice={advice.data} url={url} />}
    </div>
  );
}
