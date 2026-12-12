// Pola antarbahaya (halaman Analisis, tingkat nasional). Semua hitungan dari server (patterns.js); di sini hanya tampilan.
// Setiap bagian selalu menyebut jumlah data, rentang waktunya, dan bahwa ini beriringan, bukan sebab akibat atau prakiraan.
import { useState } from 'react';
import { Waypoints, Info, ChartScatter } from 'lucide-react';
import { api, fmtTime } from './api';
import { useAsync, Loading, NotLoaded, StatusBadge } from './components';
import { ChartCard, ColumnChart, DataTable, ScatterChart, fmt } from './charts';
import { VolcanoIcon } from './icons';
import { ANALYSIS } from './palette';

const FIRST = ANALYSIS.eruption;
const SECOND = ANALYSIS.vona;
const count = (d, type) => (d.counts ? { value: d.counts[type] || 0 } : { value: null, noData: true });
const day = (ymd) => new Date(ymd.length === 10 ? `${ymd}T00:00:00` : ymd).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
const titleCase = (s) => String(s || '').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const num = (v) => (v == null ? '–' : v.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const quake = (t) => (/^tremor/i.test(t) ? t : `gempa ${t}`);
const when = (lag) => (lag ? `${lag} hari setelahnya` : 'pada hari yang sama');
const strength = (r) => (Math.min(Math.abs(r.rho), Math.abs(r.rhoFlat)) >= 0.6 ? 'cukup kuat' : 'sedang');

const VERDICT = { pola: 'Beriringan', tren: 'Belum pasti', tidak: 'Tidak terlihat' };
const METHOD =
  'ρ (Spearman) bernilai −1 sampai 1; 0 berarti tidak beriringan. "Tanpa tren" membandingkan perubahan dari satu data ke data berikutnya, supaya dua hal yang hanya sama-sama naik di musim yang sama tidak terbaca sebagai hubungan. Disebut beriringan bila kedua angka ≥ 0,30, searah, dan lolos uji kebetulan. "Belum pasti" berarti hanya lolos uji pertama.';

function Caveat({ children }) {
  return (
    <div className="small muted pattern-note">
      <Info size={13} />
      <span>{children} Ini data yang beriringan, bukan sebab akibat, dan bukan prakiraan. Status dan rekomendasi gunung api hanya dari PVMBG.</span>
    </div>
  );
}

function VolcanoSelect({ list, value, onChange, note }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label="Pilih gunung api">
      {list.map((x) => (
        <option key={x.code} value={x.code}>
          {x.name} ({note(x)})
        </option>
      ))}
    </select>
  );
}

// ---------- 1. Antarjenis gempa vulkanik ----------
function pairSentence(v, p) {
  if (p.verdict === 'pola')
    return `Di G. ${v.name}, hari dengan ${quake(p.a)} lebih banyak beriringan dengan ${quake(p.b)} yang ${p.rho > 0 ? 'lebih banyak' : 'lebih sedikit'} ${when(p.lag)} (kekuatan ${strength(p)}: ρ ${num(p.rho)}, tanpa tren ${num(p.rhoFlat)}, dari ${p.n} hari).`;
  if (p.verdict === 'tren')
    return `Di G. ${v.name}, ${quake(p.a)} dan ${quake(p.b)} tampak beriringan ${when(p.lag)} (ρ ${num(p.rho)}), tetapi angkanya menjadi ${num(p.rhoFlat)} setelah tren bersama dihilangkan. Belum bisa disebut pola.`;
  return `Tidak terlihat pola antara ${quake(p.a)} dan ${quake(p.b)} di G. ${v.name} (ρ ${num(p.rho)} dari ${p.n} hari).`;
}

const isPair = (p, a, b) => (p.a === a && p.b === b) || (p.a === b && p.b === a);

/** Mengapa dua jenis ini tidak punya angka korelasi; grafiknya tetap ditampilkan. */
function notCompared(v, a, b, data) {
  const why = v.others
    .filter((t) => t.type === a || t.type === b)
    .map((t) =>
      t.reason === 'tektonik'
        ? `${quake(t.type)} bukan aktivitas gunung api`
        : `${quake(t.type)} hanya tercatat ${fmt(t.total)} kali dalam ${t.active} hari (minimal ${data.minTotal} kali dan ${data.minActive} hari)`
    );
  return `Korelasinya tidak dihitung: ${why.join('; ')}. Grafiknya tetap bisa dilihat di bawah.`;
}

/** Pilihan jenis gempa untuk satu grafik; yang tidak dihitung korelasinya dipisah di kelompok sendiri. */
function TypeSelect({ v, value, color, label, onChange }) {
  const option = (t) => (
    <option key={t.type} value={t.type}>
      {t.type} ({fmt(t.total)})
    </option>
  );
  return (
    <div className="pattern-label">
      <i className="key" style={{ background: color }} />
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        <optgroup label="Dihitung korelasinya">{v.types.map(option)}</optgroup>
        {v.others.length > 0 && <optgroup label="Hanya grafik">{v.others.map(option)}</optgroup>}
      </select>
      <span>per hari</span>
    </div>
  );
}

const pairName = (p) => `${p.a} ${p.lag ? `→ ${p.lag} hari →` : '+'} ${p.b}`;

function SeismicPattern({ data }) {
  const [code, setCode] = useState(null);
  const [chosen, setChosen] = useState(null); // [jenis pertama, jenis kedua]; null = pasangan paling jelas
  const title = 'Hubungan antarjenis gempa vulkanik per gunung';
  const v = data.volcanoes.find((x) => x.code === code) || data.volcanoes[0];
  if (!v)
    return (
      <ChartCard title={title} subtitle={`Laporan harian, hingga ${data.window} hari terakhir`} icon={VolcanoIcon} accent={FIRST}>
        <div className="empty-note">
          Arsip di server ini belum cukup: dibutuhkan sedikitnya {data.minDays} laporan harian dan dua jenis gempa vulkanik. Arsip bertambah sendiri saat halaman gunung dibuka.
        </div>
      </ChartCard>
    );
  const [a, b] = chosen || [v.pairs[0].a, v.pairs[0].b];
  const p = v.pairs.find((x) => isPair(x, a, b));
  const show = (x) => setChosen([x.a, x.b]);
  // Memilih jenis yang sudah dipakai grafik satunya menukar keduanya, jadi tidak pernah membandingkan jenis yang sama
  const pickFirst = (t) => setChosen([t, t === b ? a : b]);
  const pickSecond = (t) => setChosen([t === a ? b : a, t]);
  const notable = v.pairs.filter((x) => x.verdict !== 'tidak');
  const cols = (type) => v.days.map((d) => ({ key: d.date, label: day(d.date), short: ['01', '15'].includes(d.date.slice(8)) ? day(d.date).replace(/ \d{4}$/, '') : ' ', ...count(d, type) }));
  return (
    <ChartCard
      title={title}
      subtitle={`${day(v.from)} – ${day(v.through)} · ${v.reportDays} laporan harian · ${v.pairs.length} pasangan jenis gempa diperiksa`}
      icon={VolcanoIcon}
      accent={FIRST}
      className="pattern-card"
      actions={<VolcanoSelect list={data.volcanoes} value={v.code} onChange={(c) => (setCode(c), setChosen(null))} note={(x) => `${x.reportDays} hari`} />}
      table={{ columns: ['Tanggal', ...[...v.types, ...v.others].map((t) => t.type)], rows: v.days.map((d) => [d.date, ...[...v.types, ...v.others].map((t) => (d.counts ? d.counts[t.type] || 0 : 'tidak ada laporan harian'))]).reverse() }}
    >
      <p className="pattern-verdict">
        {!notable.length && !chosen ? `Tidak terlihat pola antarjenis gempa vulkanik di G. ${v.name} selama ${v.reportDays} hari laporan.` : p ? pairSentence(v, p) : notCompared(v, a, b, data)} <StatusBadge status={v.status} label={v.statusLabel} />
      </p>
      {notable.length > 0 && (
        <div className="pair-list" role="group" aria-label="Pasangan jenis gempa">
          {notable.map((x) => (
            <button key={`${x.a}|${x.b}`} type="button" className={`pair ${x === p ? 'on' : ''}`} aria-pressed={x === p} title={VERDICT[x.verdict]} onClick={() => show(x)}>
              <i className={x.verdict} /> {pairName(x)} <span className="muted">{VERDICT[x.verdict].toLowerCase()}</span>
            </button>
          ))}
        </div>
      )}
      <TypeSelect v={v} value={a} color={FIRST} label="Jenis gempa pertama" onChange={pickFirst} />
      <ColumnChart data={cols(a)} unit={quake(a)} color={FIRST} height={130} labelEvery={1} decimals={0} />
      <TypeSelect v={v} value={b} color={SECOND} label="Jenis gempa kedua" onChange={pickSecond} />
      <ColumnChart data={cols(b)} unit={quake(b)} color={SECOND} height={130} labelEvery={1} decimals={0} />
      <details className="pattern-detail">
        <summary>Semua pasangan dan angkanya ({v.pairs.length})</summary>
        <DataTable
          columns={['Pasangan (klik untuk melihat)', 'ρ asli', 'ρ tanpa tren', 'Hari', 'Hasil']}
          rows={v.pairs.map((x) => [
            <button key="p" type="button" className="link-btn" onClick={() => show(x)}>
              {pairName(x)}
            </button>,
            num(x.rho),
            num(x.rhoFlat),
            x.n,
            VERDICT[x.verdict],
          ])}
        />
        <div className="small muted">
          {METHOD} Tiap pasangan diperiksa pada hari yang sama dan selisih 1–3 hari, lalu ditampilkan yang paling jelas. Gempa tektonik dan jenis yang jarang tercatat tidak dihitung korelasinya.
        </div>
      </details>
      <Caveat>Jumlah gempa diambil dari laporan aktivitas harian PVMBG; tiap pos bisa memakai alat dan cara hitung yang berbeda, jadi jangan bandingkan antargunung.</Caveat>
    </ChartCard>
  );
}

// ---------- 2. Ukuran letusan ----------
const SIZE_COLOR = { dur: ANALYSIS.depth, amp: ANALYSIS.magnitude };
const SIZE_NAME = { dur: 'durasi gempa letusan', amp: 'amplitudo gempa letusan' };

function sizeSentence(v, m) {
  const x = SIZE_NAME[m.key];
  if (m.verdict === 'pola') return `Di G. ${v.name}, letusan dengan ${x} lebih besar beriringan dengan kolom abu yang lebih ${m.rho > 0 ? 'tinggi' : 'rendah'} (kekuatan ${strength(m)}: ρ ${num(m.rho)}, tanpa tren ${num(m.rhoFlat)}).`;
  if (m.verdict === 'tren') return `Di G. ${v.name}, ${x} dan tinggi kolom abu tampak beriringan (ρ ${num(m.rho)}), tetapi angkanya menjadi ${num(m.rhoFlat)} setelah tren bersama dihilangkan. Belum bisa disebut pola.`;
  return `Tidak terlihat pola yang jelas antara ${x} dan tinggi kolom abu di G. ${v.name} (ρ ${num(m.rho)}).`;
}

function EruptionSize({ data }) {
  const [code, setCode] = useState(null);
  const [key, setKey] = useState('dur');
  const title = 'Ukuran letusan: rekaman gempa dan tinggi kolom abu';
  const v = data.volcanoes.find((x) => x.code === code) || data.volcanoes[0];
  if (!v)
    return (
      <ChartCard title={title} icon={ChartScatter} accent={SIZE_COLOR.dur}>
        <div className="empty-note">Arsip di server ini belum memuat {data.minEruptions} letusan yang tinggi kolom abunya teramati di satu gunung.</div>
      </ChartCard>
    );
  const m = v.measures.find((x) => x.key === key);
  return (
    <ChartCard
      title={title}
      subtitle={`Satu titik = satu letusan · ${fmt(v.points.length)} letusan, ${day(v.from)} – ${day(v.through)}`}
      icon={ChartScatter}
      accent={SIZE_COLOR[key]}
      className="pattern-card"
      actions={<VolcanoSelect list={data.volcanoes} value={v.code} onChange={setCode} note={(x) => `${fmt(x.points.length)} letusan`} />}
      table={{ columns: ['Waktu', 'Kolom abu (m)', 'Durasi (detik)', 'Amplitudo (mm)'], rows: v.points.map((q) => [fmtTime(q.time), fmt(q.ash), fmt(q.dur, 1), fmt(q.amp, 1)]).reverse() }}
    >
      <p className="pattern-verdict">{sizeSentence(v, m)}</p>
      <div className="seg small" role="group" aria-label="Ukuran rekaman gempa">
        {v.measures.map((x) => (
          <button key={x.key} type="button" className={x.key === key ? 'on' : ''} aria-pressed={x.key === key} onClick={() => setKey(x.key)}>
            {x.key === 'dur' ? 'Durasi' : 'Amplitudo'}
          </button>
        ))}
      </div>
      <div className="pattern-label">Tinggi kolom abu (m di atas puncak)</div>
      <ScatterChart points={v.points.map((q) => ({ x: q[key], y: q.ash, title: fmtTime(q.time) }))} xLabel={m.label} xUnit={m.unit} yLabel="Kolom abu" yUnit="m" color={SIZE_COLOR[key]} />
      <details className="pattern-detail">
        <summary>Angka korelasi dan cara membacanya</summary>
        <DataTable columns={['Dibanding tinggi abu', 'ρ asli', 'ρ tanpa tren', 'Letusan', 'Hasil']} rows={v.measures.map((x) => [x.label, num(x.rho), num(x.rhoFlat), fmt(x.n), VERDICT[x.verdict]])} />
        <div className="small muted">{METHOD}</div>
      </details>
      <Caveat>
        Hanya letusan yang kolom abunya teramati: {fmt(v.points.length)} dari {fmt(v.reports)} laporan yang tersimpan di server ini, bukan seluruh letusan. Saat malam atau berkabut, tingginya sering tidak tercatat.
      </Caveat>
    </ChartCard>
  );
}

/** Angka dengan batang kecil di dalam sel; batang relatif terhadap nilai terbesar kolomnya. */
function Cell({ value, max, color, extra }) {
  return (
    <span className="cellbar">
      <i style={{ width: `${max ? (value / max) * 100 : 0}%`, background: color }} />
      <span>
        {fmt(value)}
        {extra}
      </span>
    </span>
  );
}

function ProvinceProfile({ data }) {
  const [all, setAll] = useState(false);
  const rows = data.rows.filter((r) => r.hazards > 0);
  const max = (k) => Math.max(1, ...rows.map((r) => r[k]));
  const triple = rows.filter((r) => r.hazards === 3);
  const m = { raised: max('raised'), quakes: max('quakes'), landslides: max('landslides') };
  return (
    <ChartCard title="Profil multi-bahaya per provinsi" subtitle={`Jumlah laporan resmi sejak ${day(data.since)}, bukan tingkat risiko`} icon={Waypoints} accent={ANALYSIS.vona} className="pattern-card">
      <p className="pattern-verdict">
        {triple.length
          ? `${triple.length} provinsi mencatat ketiga jenis bahaya sekaligus (gunung api di atas Normal, kajian gempa, dan laporan gerakan tanah): ${triple.map((r) => titleCase(r.province)).join(', ')}.`
          : 'Belum ada provinsi yang mencatat ketiga jenis bahaya sekaligus dalam rentang ini.'}
      </p>
      <DataTable
        columns={['Provinsi', 'Gunung ≥ Level II', 'Kajian gempa', 'Laporan gerakan tanah']}
        rows={(all ? rows : rows.slice(0, 10)).map((r) => [
          titleCase(r.province),
          <Cell key="v" value={r.raised} max={m.raised} color={ANALYSIS.eruption} extra={<small className="muted"> dari {r.volcanoes}</small>} />,
          <Cell key="q" value={r.quakes} max={m.quakes} color={ANALYSIS.earthquake} />,
          <Cell key="g" value={r.landslides} max={m.landslides} color={ANALYSIS.ground} />,
        ])}
      />
      {rows.length > 10 && (
        <button className="btn sm load-more" onClick={() => setAll(!all)}>
          {all ? 'Tampilkan 10 teratas' : `Tampilkan semua (${rows.length} provinsi)`}
        </button>
      )}
      <Caveat>
        {data.quakesFrom ? `Arsip kajian gempa di sumber baru tersedia sejak ${day(data.quakesFrom)}. ` : ''}Provinsi gempa diambil dari lokasi episentrum pada kajian; gunung di perbatasan dihitung di kedua
        provinsi; kajian lahan relokasi tidak dihitung.
      </Caveat>
    </ChartCard>
  );
}

export default function Patterns() {
  const r = useAsync(() => api.patterns());
  const d = r.data;
  return (
    <section className="patterns" aria-label="Pola antarbahaya">
      <h3 className="sec-title">
        <Waypoints size={17} /> Pola Antarbahaya
        <span className="sec-hint muted">Seluruh Indonesia · perbandingan laporan resmi, bukan prakiraan</span>
      </h3>
      {!d && r.loading && <Loading text="Memuat pola antarbahaya…" />}
      {!d && r.error && <NotLoaded what="Pola antarbahaya" />}
      {d && (
        <>
          <SeismicPattern data={d.seismic} />
          <div className="grid-2 pattern-grid">
            <EruptionSize data={d.sizes} />
            <ProvinceProfile data={d.provinces} />
          </div>
          <div className="small muted pattern-foot">
            Sumber: {d.meta.source}, dari arsip laporan di server ini · {d.meta.stale ? 'data lama, dari' : 'diperbarui'} {fmtTime(d.meta.fetchedAt)}. Hasil di bagian ini tidak memengaruhi peringatan, saran, atau
            status apa pun. Hubungan dengan curah hujan tidak ditampilkan: yang sempat terlihat kuat hilang setelah tren musim dihilangkan, dan laporan gerakan tanah memakai tanggal laporan, bukan tanggal kejadian.
          </div>
        </>
      )}
    </section>
  );
}
