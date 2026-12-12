// Saran mitigasi dari server (sistem pakar berbasis aturan, server/src/advice.js). Di sini hanya tampilan: tidak ada aturan baru.
import { ListChecks, ExternalLink } from 'lucide-react';
import { api, fmtTime } from './api';
import { useAsync, Loading, NotLoaded } from './components';

const GROUPS = [
  ['now', 'Lakukan sekarang'],
  ['prepare', 'Siapkan'],
  ['watch', 'Pantau'],
];

function Source({ s }) {
  const outside = /^https?:/.test(s.url);
  return (
    <li>
      <a href={s.url} {...(outside ? { target: '_blank', rel: 'noreferrer' } : {})}>
        {s.title} {outside && <ExternalLink size={10} />}
      </a>
      {s.quote && <q>{s.quote}</q>}
    </li>
  );
}

function Item({ x }) {
  return (
    <li className="advice-item">
      <div>{x.text}</div>
      <details className="advice-why">
        <summary>Mengapa muncul?</summary>
        <dl>
          <dt>Data</dt>
          <dd>
            <ul>
              {x.because.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </dd>
          <dt>Aturan</dt>
          <dd>{x.rule}</dd>
          <dt>Sumber</dt>
          <dd>
            <ul>
              {x.sources.map((s) => (
                <Source key={s.title} s={s} />
              ))}
            </ul>
          </dd>
        </dl>
      </details>
    </li>
  );
}

export default function AdviceCard({ lat, lng }) {
  const r = useAsync(() => api.advice(lat, lng), [lat, lng]);
  const d = r.data;
  // Tanpa tindakan mendesak, kelompok "Siapkan" yang dibuka lebih dulu
  const openGroup = d?.advice.now.length ? 'now' : 'prepare';
  return (
    <section className="advice-card" aria-label="Kesimpulan dan saran">
      <div className="advice-head">
        <ListChecks size={16} /> Kesimpulan dan saran
      </div>
      {r.loading && <Loading text="Menyusun saran…" />}
      {r.error && <NotLoaded what="Saran otomatis" />}
      {d && !r.loading && (
        <>
          <p className="advice-conclusion">{d.conclusion.join(' ')}</p>
          {GROUPS.filter(([g]) => d.advice[g].length > 0).map(([g, title]) => (
            <details key={`${lat},${lng},${g}`} className={`advice-group ${g}`} open={g === openGroup}>
              <summary>
                {title} <span className="advice-count">{d.advice[g].length}</span>
              </summary>
              <ul>
                {d.advice[g].map((x) => (
                  <Item key={x.id} x={x} />
                ))}
              </ul>
            </details>
          ))}
          <div className="meaning-foot">
            {d.meta.label}. {d.rules.fired} dari {d.rules.total} aturan berlaku di titik ini. Sumber data: {d.meta.source}
            {d.meta.rain ? `; hujan: ${d.meta.rain.source}` : ''} · {d.meta.stale ? 'data lama, dari' : 'diperbarui'} {fmtTime(d.meta.dataAt)}
          </div>
        </>
      )}
    </section>
  );
}

/** Versi lembar cetak: kalimat saran beserta sumber singkatnya, tanpa bagian yang dilipat. */
export function AdviceSheet({ d }) {
  return (
    <>
      <p>{d.conclusion.join(' ')}</p>
      <div className="ss-advice">
        {GROUPS.filter(([g]) => d.advice[g].length > 0).map(([g, title]) => (
          <div key={g}>
            <h3>{title}</h3>
            <ul className="ss-list">
              {d.advice[g].map((x) => (
                <li key={x.id}>
                  {x.text} <span className="ss-src">({[...new Set(x.sources.map((s) => (/BNPB/.test(s.title) ? `BNPB hlm. ${s.title.split('hlm. ')[1]}` : /PVMBG|MAGMA|resmi/.test(s.title) ? 'PVMBG' : s.title)))].join(', ')})</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="ss-src">
        {d.meta.label}. BNPB: Buku Saku Menghadapi Bencana, edisi 2017.
      </p>
    </>
  );
}
