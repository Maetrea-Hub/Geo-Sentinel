// Curah hujan Open-Meteo di satu titik: data pendamping, selalu terpisah dan berlabel sumber sendiri.
import { ArrowDown, ArrowUp, CloudRain, Equal, ExternalLink } from 'lucide-react';
import { api, fmtTime } from './api';
import { useAsync, Loading, NotLoaded } from './components';
import { ColumnChart } from './charts';

const COLOR = '#4f9fe0';
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const mm = (v) => (v == null ? 'belum ada data' : `${v.toLocaleString('id-ID', { maximumFractionDigits: 1 })} mm`);
const dayName = (ymd) => HARI[new Date(`${ymd}T00:00:00Z`).getUTCDay()];
const TAIL = { lalu: ' (sudah berlalu)', 'hari ini': ' (hari ini)', depan: ' (perkiraan)' };

/** Ringkasan satu kalimat untuk lembar cetak. */
export function rainSentence(r) {
  const next = r.next.map((d, i) => `${i === 0 ? 'besok' : 'lusa'} ${mm(d.mm)}${d.category ? ` (${d.category})` : ''}`).join(', ');
  return `3 hari terakhir ${mm(r.past3)}, hari ini ${mm(r.today)}, ${next}.`;
}

/** Selisih hujan satu hari terhadap rata-rata harian 3 hari terakhir (hitungan biasa, bukan penilaian risiko). */
function Versus({ value, mean }) {
  if (value == null || mean == null) return '–';
  const d = Math.round((value - mean) * 10) / 10;
  if (!d)
    return (
      <>
        <Equal size={13} /> sama
      </>
    );
  return (
    <>
      {d > 0 ? <ArrowUp size={13} /> : <ArrowDown size={13} />} {mm(Math.abs(d))} lebih {d > 0 ? 'banyak' : 'sedikit'}
    </>
  );
}

/** Tabel perbandingan: 3 hari terakhir, hari ini, besok, lusa. */
function RainTable({ r }) {
  const mean = r.past3 == null ? null : Math.round((r.past3 / 3) * 10) / 10;
  const category = r.days.find((d) => d.when === 'hari ini')?.category;
  const rows = [
    { key: 'kini', label: 'Hari ini', value: r.today, category, now: true },
    ...r.next.map((d, i) => ({ key: d.date, label: i === 0 ? 'Besok' : 'Lusa', note: 'perkiraan', value: d.mm, category: d.category })),
  ];
  return (
    <table className="rain-table">
      <thead>
        <tr>
          <th scope="col">Periode</th>
          <th scope="col" className="rain-mm">
            Curah hujan
          </th>
          <th scope="col">Dibanding rata-rata 3 hari terakhir</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">
            3 hari terakhir <small>jumlah</small>
          </th>
          <td className="rain-mm">{mm(r.past3)}</td>
          <td className="rain-diff">{mean == null ? '–' : `rata-rata ${mm(mean)} per hari`}</td>
        </tr>
        {rows.map((x) => (
          <tr key={x.key} className={x.now ? 'now' : undefined}>
            <th scope="row">
              {x.label} {x.note && <small>{x.note}</small>}
            </th>
            <td className="rain-mm">
              {mm(x.value)} {x.category && <small>{x.category}</small>}
            </td>
            <td className="rain-diff">
              <Versus value={x.value} mean={mean} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function RainCredit({ meta }) {
  return (
    <div className="small muted rain-credit">
      Data cuaca:{' '}
      <a href={meta.url} target="_blank" rel="noreferrer">
        {meta.source} <ExternalLink size={10} />
      </a>{' '}
      ({meta.license}), perkiraan model cuaca, bukan alat ukur dan bukan data PVMBG · {meta.stale ? 'data lama, dari' : 'diperbarui'} {fmtTime(meta.fetchedAt)}
    </div>
  );
}

/** `children` = catatan resmi yang disandingkan (mis. zona kerentanan PVMBG, kutipan rekomendasi tentang lahar). */
export default function RainPanel({ lat, lng, title = 'Curah hujan di sekitar titik', children }) {
  const r = useAsync(() => api.rain(lat, lng), [lat, lng]);
  return (
    <section className="rain-panel" aria-label={title}>
      <h4 className="sec-title">
        <CloudRain size={15} /> {title}
      </h4>
      {r.loading && <Loading text="Memuat curah hujan…" />}
      {r.error && <NotLoaded what="Data curah hujan Open-Meteo" />}
      {r.data && !r.loading && (
        <>
          <ColumnChart
            data={r.data.days.map((d) => ({ key: d.date, label: `${dayName(d.date)}, ${d.date}`, short: d.when === 'hari ini' ? 'Hari ini' : dayName(d.date), value: d.mm, tail: TAIL[d.when], hatched: d.when === 'depan' }))}
            unit="mm"
            color={COLOR}
            height={120}
            labelAll
          />
          <RainTable r={r.data} />
          {children}
          <RainCredit meta={r.data.meta} />
        </>
      )}
    </section>
  );
}
