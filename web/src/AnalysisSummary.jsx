// Halaman Analisis: kartu "Aktivitas terbaru dibanding riwayat" dan "Sorotan statistik".
// Semua kalimat disusun dari data terbaru (bukan teks tetap). Isinya statistik deskriptif jumlah laporan resmi,
// bukan penilaian atau prakiraan tingkat bahaya.
import { Fragment } from 'react';
import { Flame, Plane, Lightbulb, CalendarRange, TrendingUp, TrendingDown, Equal, MapPinned, Ruler, ArrowDownToLine, CircleAlert, Info, Mountain } from 'lucide-react';
import { CompareBars, ColumnChart, fmt } from './charts';
import { QuakeIcon, LandslideIcon, STATUS_COLOR } from './icons';
import { ANALYSIS } from './palette';

/** Warna kartu: empat rona yang berbeda jelas (lolos uji buta warna & normal vision pada latar gelap). */
const KPI_COLOR = ANALYSIS;

const MONTHS_FULL = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const mIdx = (ym) => Number(ym.slice(5, 7)) - 1;
const monthFull = (ym) => `${MONTHS_FULL[mIdx(ym)]} ${ym.slice(0, 4)}`;
const monthShort = (ym) => `${MONTHS_SHORT[mIdx(ym)]} ${ym.slice(0, 4)}`;
const MAG_ORDER = ['<5', '5–5,9', '6–6,9', '≥7'];
const magBin = (m) => (m == null ? null : m < 5 ? '<5' : m < 6 ? '5–5,9' : m < 7 ? '6–6,9' : '≥7');
const titleCase = (s) => String(s || '').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const plain = (s) => String(s || '').replace(/^(KABUPATEN|KOTA)\s+/i, '');
const sum = (a) => a.reduce((s, v) => s + (v || 0), 0);
const pctOf = (v, base) => (v != null && base ? ((v - base) / base) * 100 : null);
const B = ({ children }) => <b>{children}</b>;

/** "Januari–November 2026" atau "Desember 2025–November 2026". */
function span(a, b) {
  if (!a) return '';
  if (a === b) return monthFull(a);
  return a.slice(0, 4) === b.slice(0, 4) ? `${MONTHS_FULL[mIdx(a)]}–${MONTHS_FULL[mIdx(b)]} ${b.slice(0, 4)}` : `${monthFull(a)}–${monthFull(b)}`;
}
/** Kelompokkan bulan berurutan: ["Januari–Mei 2026", "Agustus 2026"]. `order` = urutan bulan pada seri. */
function runs(months, order) {
  const idx = months.map((m) => order.indexOf(m)).sort((x, y) => x - y);
  const out = [];
  for (const i of idx) {
    const last = out[out.length - 1];
    if (last && i === last[1] + 1) last[1] = i;
    else out.push([i, i]);
  }
  return out.map(([a, b]) => span(order[a], order[b]));
}
const joinId = (list) => (list.length <= 1 ? list[0] || '' : `${list.slice(0, -1).join(', ')} dan ${list[list.length - 1]}`);

/** Kalimat pembanding: "51% lebih rendah dari", "setara dengan", dst. */
function cmpWords(pct) {
  if (pct == null) return null;
  if (Math.abs(pct) < 10) return { word: 'setara dengan', dir: 'flat', pill: `${pct >= 0 ? '+' : '−'}${fmt(Math.abs(pct), 0)}%` };
  return { word: `${fmt(Math.abs(pct), 0)}% ${pct > 0 ? 'lebih tinggi dari' : 'lebih rendah dari'}`, dir: pct > 0 ? 'up' : 'down', pill: `${pct > 0 ? '+' : '−'}${fmt(Math.abs(pct), 0)}%` };
}

/** Ringkasan seri bulanan: bulan penuh, rata-rata, bulan tertinggi/terendah, bulan tanpa laporan. */
function seriesFacts(series) {
  const order = series.map((m) => m.month);
  const full = series.filter((m) => !m.partial && !m.incomplete && m.count != null); // bulan tanpa data sumber tidak dihitung
  if (!full.length) return null;
  const vals = full.map((m) => m.count);
  const max = Math.max(...vals);
  const min = Math.min(...vals);
  return {
    order,
    full,
    first: full[0].month,
    last: full[full.length - 1].month,
    partial: series.find((m) => m.partial)?.month || null,
    mean: sum(vals) / vals.length,
    max,
    maxMonths: full.filter((m) => m.count === max).map((m) => m.month),
    min,
    minMonths: full.filter((m) => m.count === min).map((m) => m.month),
    zeroMonths: full.filter((m) => m.count === 0).map((m) => m.month),
  };
}

function Interpretation({ children, note }) {
  return (
    <div className="act-interp">
      <div className="act-interp-label">
        <Lightbulb size={13} /> Interpretasi
      </div>
      <p>{children}</p>
      {note && (
        <p className="act-note">
          <Info size={12} /> {note}
        </p>
      )}
    </div>
  );
}

function ActivityCard({ color, icon: Icon, title, subtitle, value, unit, pill, dir, chart, children, note }) {
  return (
    <article className="act-card" style={{ '--c': color }}>
      <header className="act-head">
        <span className="act-ico">
          <Icon size={18} color={color} />
        </span>
        <div className="act-titles">
          <h4>{title}</h4>
          {subtitle && <div className="act-sub">{subtitle}</div>}
        </div>
        <div className="act-figure">
          <span className="act-value">{value}</span>
          {unit && <span className="act-unit">{unit}</span>}
          {pill && <span className={`act-pill ${dir || ''}`}>{dir === 'up' ? <TrendingUp size={12} /> : dir === 'down' ? <TrendingDown size={12} /> : <Equal size={12} />} {pill}</span>}
        </div>
      </header>
      <div className="act-chart">{chart}</div>
      <Interpretation note={note}>{children}</Interpretation>
    </article>
  );
}

/** Kartu gempa / gerakan tanah: 30 hari terakhir vs rata-rata, bulan tertinggi & terendah (12 bulan). */
function MonthlyCompareCard({ kind, data, regionPhrase }) {
  const isEq = kind === 'earthquake';
  const color = KPI_COLOR[kind];
  const noun = isEq ? 'kajian gempa bumi' : 'tanggapan gerakan tanah';
  const unitWord = isEq ? 'kajian' : 'tanggapan';
  const f = seriesFacts(data.monthly);
  const last30 = data.last30;
  const pct = pctOf(last30, f?.mean);
  const cmp = cmpWords(pct);
  const many = (list) => (list.length > 2 ? `${list.length} bulan` : list.map(monthShort).join(' & '));
  const rows = f
    ? [
        { label: '30 hari terakhir', value: last30, highlight: true },
        { label: 'Rata-rata per bulan', note: `${f.full.length} bulan penuh`, value: f.mean },
        { label: 'Bulan tertinggi', note: many(f.maxMonths), value: f.max },
        { label: 'Bulan terendah', note: many(f.minMonths), value: f.min },
      ]
    : [];
  return (
    <ActivityCard
      color={color}
      icon={isEq ? QuakeIcon : LandslideIcon}
      title={isEq ? 'Kajian gempa bumi' : 'Tanggapan gerakan tanah'}
      subtitle={f ? `30 hari terakhir dibanding ${f.full.length} bulan penuh yang datanya tersedia` : '30 hari terakhir'}
      value={fmt(last30)}
      unit={unitWord}
      pill={cmp ? `${cmp.pill} vs rata-rata` : null}
      dir={cmp?.dir}
      chart={f ? <CompareBars rows={rows} color={color} unit={unitWord} decimals={1} refValue={f.mean} refLabel="Garis putus = rata-rata per bulan" /> : <div className="empty-note">Belum ada riwayat bulanan.</div>}
      note={
        isEq
          ? 'Kajian dibuat PVMBG untuk gempa merusak, dirasakan, atau bermagnitudo ≥ 5, jadi angka ini bukan jumlah seluruh gempa yang terjadi.'
          : 'Angka ini adalah jumlah laporan PVMBG menurut tanggal laporan (termasuk kajian lahan relokasi), bukan jumlah seluruh kejadian longsor.'
      }
    >
      {f ? (
        <>
          {last30 == null ? (
            <>
              Jumlah 30 hari terakhir <B>belum bisa dimuat</B> dari sumber saat ini. Rata-rata bulanannya <B>{fmt(f.mean, 1)}</B> {unitWord}, yang dihitung dari{' '}
            </>
          ) : last30 === 0 ? (
            <>
              Dalam 30 hari terakhir <B>tidak ada</B> {noun} yang tercatat{regionPhrase}, sedangkan rata-rata bulanannya <B>{fmt(f.mean, 1)}</B> {unitWord}, yang dihitung dari{' '}
            </>
          ) : (
            <>
              Dalam 30 hari terakhir tercatat <B>{fmt(last30)}</B> {noun}
              {regionPhrase}. Jumlah ini {cmp ? <B>{cmp.word}</B> : 'belum dapat dibandingkan dengan'} rata-rata bulanan <B>{fmt(f.mean, 1)}</B> {unitWord}, yang dihitung dari{' '}
            </>
          )}
          {f.full.length} bulan penuh ({span(f.first, f.last)}). Sebagai pembanding, bulan dengan jumlah terbanyak adalah <B>{joinId(runs(f.maxMonths, f.order))}</B> ({fmt(f.max)}{' '}
          {unitWord}
          {f.maxMonths.length > 1 ? ' per bulan' : ''}) dan yang paling sedikit <B>{joinId(runs(f.minMonths, f.order))}</B> ({fmt(f.min)} {unitWord}
          {f.minMonths.length > 1 ? ' per bulan' : ''}).
        </>
      ) : (
        'Belum ada cukup data bulanan untuk dibandingkan.'
      )}
    </ActivityCard>
  );
}

/** Kartu laju harian (laporan letusan / VONA): rata-rata per hari 90 vs 30 vs 7 hari. */
function RateCard({ kind, stats }) {
  const isVen = kind === 'eruption';
  const key = isVen ? 'ven' : 'vona';
  const color = KPI_COLOR[kind];
  const n = (p) => stats?.[p]?.[key];
  const r = (p) => (n(p) != null ? n(p) / p : null);
  const cmp = cmpWords(pctOf(r(7), r(90)));
  const unitWord = isVen ? 'laporan/hari' : 'VONA/hari';
  const data = [90, 30, 7].map((p) => ({ key: String(p), label: `Rata-rata per hari, ${p} hari terakhir`, short: `${p} hari terakhir`, value: r(p) ?? 0 }));
  return (
    <ActivityCard
      color={color}
      icon={isVen ? Flame : Plane}
      title={isVen ? 'Laporan kejadian letusan (VEN)' : 'Peringatan abu untuk penerbangan (VONA)'}
      subtitle="Rata-rata per hari: 7 hari terakhir dibanding 30 & 90 hari"
      value={fmt(r(7), 1)}
      unit={unitWord}
      pill={cmp ? `${cmp.pill} vs 90 hari` : null}
      dir={cmp?.dir}
      chart={
        stats ? (
          <>
            <ColumnChart data={data} mean={r(90)} meanLabel={null} unit={unitWord} color={color} height={170} labelAll highlightKey="7" />
            <div className="cbar-legend">
              <i /> Garis putus = rata-rata 90 hari ({fmt(r(90), 1)} per hari) · batang terang = 7 hari terakhir
            </div>
          </>
        ) : (
          <div className="empty-note">Statistik belum tersedia.</div>
        )
      }
      note={
        isVen
          ? 'Satu gunung api dapat menerbitkan beberapa laporan letusan dalam sehari, jadi angka ini menunjukkan frekuensi laporan, bukan jumlah gunung yang meletus.'
          : 'VONA menginformasikan abu vulkanik bagi penerbangan dan terpisah dari tingkat aktivitas gunung api (Level I–IV).'
      }
    >
      {stats ? (
        <>
          Dalam 7 hari terakhir terbit <B>{fmt(n(7))}</B> {isVen ? 'laporan kejadian letusan' : 'VONA'} dari seluruh gunung api di Indonesia, atau rata-rata <B>{fmt(r(7), 1)}</B> per hari. Laju ini{' '}
          {cmp ? <B>{cmp.word}</B> : 'belum dapat dibandingkan dengan'} rata-rata 90 hari terakhir (<B>{fmt(r(90), 1)}</B> per hari dari {fmt(n(90))}{' '}
          {isVen ? 'laporan' : 'VONA'}). Rata-rata 30 hari terakhir adalah {fmt(r(30), 1)} per hari ({fmt(n(30))} {isVen ? 'laporan' : 'VONA'}).
        </>
      ) : (
        'Statistik Geohazard Dashboard MAGMA belum tersedia.'
      )}
    </ActivityCard>
  );
}

/** Kartu wilayah: gunung api per status resmi. */
function VolcanoStatusCard({ volcanoes, regionName }) {
  const levels = [1, 2, 3, 4].map((s) => ({ s, list: volcanoes.filter((v) => v.status === s) }));
  const LABEL = { 1: 'Level I (Normal)', 2: 'Level II (Waspada)', 3: 'Level III (Siaga)', 4: 'Level IV (Awas)' };
  const elevated = volcanoes.filter((v) => v.status >= 2);
  return (
    <ActivityCard
      color={KPI_COLOR.vona}
      icon={Mountain}
      title="Gunung api di wilayah"
      subtitle="Jumlah gunung api menurut status resmi PVMBG"
      value={fmt(volcanoes.length)}
      unit="gunung api"
      chart={
        volcanoes.length ? (
          <CompareBars rows={levels.map(({ s, list }) => ({ label: LABEL[s], value: list.length, color: STATUS_COLOR[s] }))} unit="gunung" />
        ) : (
          <div className="empty-note">Tidak ada gunung api aktif di wilayah ini.</div>
        )
      }
      note="Status gunung api ditampilkan apa adanya dari PVMBG dan tidak diubah atau ditafsirkan ulang oleh aplikasi."
    >
      {volcanoes.length ? (
        <>
          Terdapat <B>{fmt(volcanoes.length)}</B> gunung api di {regionName}.{' '}
          {elevated.length ? (
            <>
              <B>{fmt(elevated.length)}</B> di antaranya berstatus di atas normal: {joinId(elevated.map((v) => `${v.name} (${v.statusLabel})`))}.
            </>
          ) : (
            <>
              Seluruhnya berstatus <B>Level I (Normal)</B> menurut status resmi saat ini.
            </>
          )}
        </>
      ) : (
        `Tidak ada gunung api aktif yang tercatat di ${regionName}.`
      )}
    </ActivityCard>
  );
}

/** Kartu wilayah: laporan letusan 30 hari per gunung api (Level II ke atas). */
function RegionalEruptionCard({ volcanoes, regionName }) {
  const counted = volcanoes.filter((v) => v.eruptions30 != null);
  const missing = volcanoes.filter((v) => v.status >= 2 && v.eruptions30 == null); // gagal dimuat, bukan "tidak ada"
  const total = sum(counted.map((v) => v.eruptions30));
  const top = [...counted].sort((a, b) => b.eruptions30 - a.eruptions30);
  return (
    <ActivityCard
      color={KPI_COLOR.eruption}
      icon={Flame}
      title="Laporan kejadian letusan"
      subtitle="30 hari terakhir, per gunung api berstatus Level II ke atas"
      value={counted.length || !missing.length ? fmt(total) : '–'}
      unit="laporan"
      chart={
        counted.length ? (
          <CompareBars rows={top.map((v, i) => ({ label: v.name, note: v.statusLabel, value: v.eruptions30, highlight: i === 0 }))} color={KPI_COLOR.eruption} unit="laporan" />
        ) : (
          <div className="empty-note">
            {missing.length ? 'Jumlah laporan letusan belum bisa dimuat dari sumber.' : 'Tidak ada gunung api Level II ke atas di wilayah ini, sehingga tidak ada laporan letusan yang dihitung.'}
          </div>
        )
      }
      note="Satu gunung api dapat menerbitkan beberapa laporan letusan dalam sehari; angka menunjukkan frekuensi laporan, bukan besarnya letusan."
    >
      {counted.length ? (
        <>
          Dalam 30 hari terakhir tercatat <B>{fmt(total)}</B> laporan kejadian letusan dari {counted.length} gunung api berstatus Level II ke atas di {regionName}.
          {top[0]?.eruptions30 > 0 && (
            <>
              {' '}
              Laporan terbanyak berasal dari <B>{top[0].name}</B> ({fmt(top[0].eruptions30)} laporan).
            </>
          )}
          {missing.length > 0 && <> Belum termasuk {joinId(missing.map((v) => v.name))}, yang datanya belum bisa dimuat.</>}
        </>
      ) : missing.length ? (
        `Jumlah laporan letusan untuk ${joinId(missing.map((v) => v.name))} belum bisa dimuat dari sumber saat ini. Ini bukan berarti tidak ada letusan.`
      ) : (
        `Tidak ada gunung api berstatus Level II ke atas di ${regionName}, sehingga laporan letusan 30 hari tidak dihitung.`
      )}
    </ActivityCard>
  );
}

export function ActivityCards({ d, regional, regionName }) {
  const regionPhrase = regional ? ` di ${regionName}` : ' di seluruh Indonesia';
  return (
    <div className="act-grid">
      <MonthlyCompareCard kind="earthquake" data={d.earthquake} regionPhrase={regionPhrase} />
      <MonthlyCompareCard kind="ground" data={d.ground} regionPhrase={regionPhrase} />
      {regional ? (
        <>
          <VolcanoStatusCard volcanoes={d.volcano.volcanoes} regionName={regionName} />
          <RegionalEruptionCard volcanoes={d.volcano.volcanoes} regionName={regionName} />
        </>
      ) : (
        <>
          <RateCard kind="eruption" stats={d.volcano.stats} />
          <RateCard kind="vona" stats={d.volcano.stats} />
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Sorotan statistik
// ---------------------------------------------------------------------------------------------

function peakInsight(kind, data, reg) {
  const f = seriesFacts(data.monthly);
  if (!f || f.max < 2) return null;
  const isEq = kind === 'earthquake';
  const noun = isEq ? 'kajian gempa bumi' : 'tanggapan gerakan tanah';
  const unit = isEq ? 'kajian' : 'tanggapan';
  const ratio = f.mean > 0 ? f.max / f.mean : null;
  const months = joinId(runs(f.maxMonths, f.order));
  return {
    key: `peak-${kind}`,
    category: `Waktu · ${isEq ? 'gempa bumi' : 'gerakan tanah'}`,
    icon: CalendarRange,
    color: KPI_COLOR[kind],
    headline: `${months}: bulan dengan ${noun} terbanyak`,
    body: (
      <>
        Dari {f.full.length} bulan penuh yang datanya tersedia, {noun} terbanyak{reg} tercatat pada <B>{months}</B>. Kesimpulan ini didapat dari <B>{fmt(f.max)}</B> {unit}
        {f.maxMonths.length > 1 ? ' pada masing-masing bulan tersebut' : ' yang tercatat pada bulan tersebut'}
        {ratio ? (
          <>
            , atau <B>{fmt(ratio, 1)} kali</B> rata-rata bulanan ({fmt(f.mean, 1)} {unit} per bulan)
          </>
        ) : null}
        .
      </>
    ),
    basis: `Dasar: jumlah ${noun} per bulan, ${span(f.first, f.last)} (${f.full.length} bulan penuh).${f.partial ? ` Bulan berjalan (${monthFull(f.partial)}) tidak dihitung agar perbandingan adil.` : ''}`,
  };
}

function trendInsight(kind, data, reg) {
  const f = seriesFacts(data.monthly);
  if (!f || f.full.length < 6) return null;
  const isEq = kind === 'earthquake';
  const noun = isEq ? 'kajian gempa bumi' : 'tanggapan gerakan tanah';
  const unit = isEq ? 'kajian' : 'tanggapan';
  const last = f.full.slice(-3);
  const prev = f.full.slice(-6, -3);
  const a = sum(last.map((m) => m.count));
  const b = sum(prev.map((m) => m.count));
  const pct = b > 0 ? ((a - b) / b) * 100 : null;
  const dir = pct == null ? (a > 0 ? 'up' : 'flat') : Math.abs(pct) < 10 ? 'flat' : pct > 0 ? 'up' : 'down';
  const word = dir === 'up' ? 'meningkat' : dir === 'down' ? 'menurun' : 'relatif stabil';
  const lastSpan = span(last[0].month, last[2].month);
  const prevSpan = span(prev[0].month, prev[2].month);
  return {
    key: `trend-${kind}`,
    category: `Tren · ${isEq ? 'gempa bumi' : 'gerakan tanah'}`,
    icon: dir === 'up' ? TrendingUp : dir === 'down' ? TrendingDown : Equal,
    color: KPI_COLOR[kind],
    headline: `${noun[0].toUpperCase()}${noun.slice(1)} ${word} dalam 3 bulan terakhir${pct != null && dir !== 'flat' ? ` (${pct > 0 ? '+' : '−'}${fmt(Math.abs(pct), 0)}%)` : ''}`,
    body: (
      <>
        Pada <B>{lastSpan}</B> tercatat <B>{fmt(a)}</B> {noun}
        {reg}, dibanding <B>{fmt(b)}</B> {unit} pada tiga bulan sebelumnya ({prevSpan}).{' '}
        {pct == null ? (
          'Tiga bulan sebelumnya tidak ada laporan, sehingga persentase perubahan tidak dapat dihitung.'
        ) : dir === 'flat' ? (
          <>
            Jumlahnya hampir sama (selisih {fmt(Math.abs(pct), 0)}%), sehingga dapat dianggap <B>relatif stabil</B>.
          </>
        ) : (
          <>
            Artinya jumlah laporan <B>{pct > 0 ? 'naik' : 'turun'} {fmt(Math.abs(pct), 0)}%</B> antarperiode.
          </>
        )}
      </>
    ),
    basis: 'Dasar: jumlah 3 bulan penuh terakhir dibanding 3 bulan penuh sebelumnya; selisih di bawah ±10% dianggap relatif stabil. Tren menggambarkan jumlah laporan, bukan tingkat bahaya.',
  };
}

function regionInsight(kind, data, regional, regionName, cityLevel) {
  const isEq = kind === 'earthquake';
  const rows = data.byRegion || [];
  const total = data.total365;
  const top = rows[0];
  if (!top || top.n < 2 || !total) return null;
  const name = (r) => titleCase(isEq ? r.region : plain(r.region));
  const others = rows.slice(1, 3).filter((r) => r.n > 0);
  const noun = isEq ? 'kajian gempa bumi' : 'tanggapan gerakan tanah';
  const unit = isEq ? 'kajian' : 'tanggapan';
  const what = isEq ? (regional ? 'lokasi episentrum' : 'provinsi') : !regional ? 'provinsi' : cityLevel ? 'kecamatan' : 'kabupaten/kota';
  return {
    key: `region-${kind}`,
    category: `Wilayah · ${isEq ? 'gempa bumi' : 'gerakan tanah'}`,
    icon: MapPinned,
    color: KPI_COLOR[kind],
    headline: `${name(top)}: ${what} dengan ${noun} terbanyak`,
    body: (
      <>
        Dari <B>{fmt(total)}</B> {noun} dalam 365 hari terakhir{regional ? ` di ${regionName}` : ''}, sebanyak <B>{fmt(top.n)}</B> {unit} (<B>{fmt((top.n / total) * 100, 0)}%</B>){' '}
        {isEq ? 'berepisentrum di' : 'berada di'} <B>{name(top)}</B>
        {others.length ? (
          <>
            , disusul {joinId(others.map((r) => `${name(r)} (${fmt(r.n)} ${unit})`))}
          </>
        ) : null}
        .
      </>
    ),
    basis: isEq
      ? 'Dasar: lokasi episentrum/kota terdekat yang tercantum pada kajian, dicocokkan ke wilayah administratif. Total termasuk kajian yang lokasinya tidak teridentifikasi.'
      : 'Dasar: wilayah yang tercantum pada laporan tanggapan PVMBG. Total termasuk laporan tanpa koordinat.',
  };
}

function magnitudeInsight(events, reg) {
  const mags = events.filter((e) => e.magnitude != null);
  if (!mags.length) return null;
  const bins = MAG_ORDER.map((b) => ({ b, n: mags.filter((e) => magBin(e.magnitude) === b).length })).sort((x, y) => y.n - x.n);
  const strong = mags.filter((e) => e.magnitude >= 6);
  const maxE = mags.reduce((m, e) => (e.magnitude > m.magnitude ? e : m), mags[0]);
  return {
    key: 'mag',
    category: 'Karakter · magnitudo',
    icon: Ruler,
    color: KPI_COLOR.magnitude,
    headline: `Sebagian besar gempa yang dikaji bermagnitudo ${bins[0].b}`,
    body: (
      <>
        <B>{fmt(bins[0].n)}</B> dari {fmt(mags.length)} kajian gempa bumi{reg} (<B>{fmt((bins[0].n / mags.length) * 100, 0)}%</B>) berada pada rentang <B>M {bins[0].b}</B>. Gempa
        bermagnitudo 6 atau lebih tercatat <B>{fmt(strong.length)} kali</B>; yang terbesar adalah <B>M{fmt(maxE.magnitude, 1)}</B> di {titleCase(maxE.name)} pada{' '}
        {new Date(String(maxE.time).replace(' ', 'T')).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}.
      </>
    ),
    basis: 'Dasar: magnitudo yang tercantum pada kajian gempa 365 hari terakhir (arsip GEO-SENTINEL dari MAGMA).',
  };
}

function depthInsight(events, reg) {
  const ds = events.filter((e) => Number.isFinite(e.depthKm));
  if (!ds.length) return null;
  const shallow = ds.filter((e) => e.depthKm < 60).length;
  const mid = ds.filter((e) => e.depthKm >= 60 && e.depthKm <= 300).length;
  const deep = ds.filter((e) => e.depthKm > 300).length;
  const mean = sum(ds.map((e) => e.depthKm)) / ds.length;
  const share = (shallow / ds.length) * 100;
  return {
    key: 'depth',
    category: 'Karakter · kedalaman',
    icon: ArrowDownToLine,
    color: KPI_COLOR.depth,
    headline: `${fmt(share, 0)}% gempa yang dikaji tergolong dangkal`,
    body: (
      <>
        Dari {fmt(ds.length)} kajian gempa bumi{reg}, <B>{fmt(shallow)}</B> memiliki hiposenter <B>dangkal (&lt; 60 km)</B>, {fmt(mid)} menengah (60–300 km), dan {fmt(deep)} dalam
        (&gt; 300 km). Rata-rata kedalamannya <B>{fmt(mean, 0)} km</B>.
      </>
    ),
    basis: 'Dasar: kedalaman yang tercantum pada kajian. Kelas mengikuti pembagian umum seismologi: dangkal < 60 km, menengah 60–300 km, dalam > 300 km.',
  };
}

function gapInsight(d, reg) {
  const fe = seriesFacts(d.earthquake.monthly);
  const fg = seriesFacts(d.ground.monthly);
  const parts = [];
  if (fe?.zeroMonths.length) parts.push({ noun: 'kajian gempa bumi', months: fe.zeroMonths, f: fe });
  if (fg?.zeroMonths.length) parts.push({ noun: 'tanggapan gerakan tanah', months: fg.zeroMonths, f: fg });
  if (!parts.length) return null;
  const main = parts.sort((a, b) => b.months.length - a.months.length)[0];
  return {
    key: 'gap',
    category: 'Kelengkapan data',
    icon: CircleAlert,
    color: '#9c9ca3',
    headline: `Ada bulan tanpa laporan: ${joinId(runs(main.months, main.f.order))}`,
    body: (
      <>
        {parts.map((p, i) => (
          <Fragment key={p.noun}>
            {i > 0 && ' '}
            Tidak ada {p.noun} yang tercatat{reg} pada <B>{joinId(runs(p.months, p.f.order))}</B> ({p.months.length} dari {p.f.full.length} bulan penuh).
          </Fragment>
        ))}{' '}
        Ini bisa berarti memang tidak ada kejadian yang memenuhi kriteria laporan, atau data belum tersedia di sumber. Bulan kosong ikut dihitung dalam rata-rata bulanan, sehingga rata-rata
        bisa tampak lebih rendah.
      </>
    ),
    basis: 'Perhatikan hal ini saat membaca perbandingan "30 hari terakhir vs rata-rata bulanan".',
  };
}

/** "51% lebih rendah dari rata-rata bulanan" / "tidak ada laporan; rata-rata bulanan 0,4". */
function phrase30(v, mean, c) {
  if (v === 0 && mean > 0) return `tidak ada laporan; rata-rata bulanannya ${fmt(mean, 1)}`;
  return c ? `${c.word} rata-rata bulanan` : 'belum dapat dibandingkan';
}

/** Kesimpulan utama: 2–4 kalimat yang merangkum kartu di atas. */
function Conclusion({ d, regional, regionName }) {
  const reg = regional ? ` di ${regionName}` : ' di seluruh Indonesia';
  const fe = seriesFacts(d.earthquake.monthly);
  const fg = seriesFacts(d.ground.monthly);
  const ce = cmpWords(pctOf(d.earthquake.last30, fe?.mean));
  const cg = cmpWords(pctOf(d.ground.last30, fg?.mean));
  const st = d.volcano.stats;
  const cv = !regional && st?.[7] && st?.[90] ? cmpWords(pctOf(st[7].ven / 7, st[90].ven / 90)) : null;
  const dirs = [ce?.dir, cg?.dir].filter(Boolean);
  const overall = !dirs.length ? null : dirs.every((x) => x === 'down') ? 'lebih rendah dari' : dirs.every((x) => x === 'up') ? 'lebih tinggi dari' : dirs.every((x) => x === 'flat') ? 'setara dengan' : 'bervariasi terhadap';
  const topEq = d.earthquake.byRegion?.[0];
  const topGm = d.ground.byRegion?.[0];
  const small = regional && ((d.earthquake.total365 ?? 0) < 20 || (d.ground.total365 ?? 0) < 20);
  return (
    <div className="insight-summary">
      <div className="insight-summary-label">
        <Lightbulb size={14} /> Kesimpulan utama
      </div>
      <p>
        Dalam 30 hari terakhir{reg} tercatat <B>{fmt(d.earthquake.last30)}</B> kajian gempa bumi ({phrase30(d.earthquake.last30, fe?.mean, ce)}) dan <B>{fmt(d.ground.last30)}</B>{' '}
        tanggapan gerakan tanah ({phrase30(d.ground.last30, fg?.mean, cg)}).
        {cv && (
          <>
            {' '}
            Laporan letusan 7 hari terakhir rata-rata <B>{fmt(st[7].ven / 7, 1)}</B> per hari, {cv.word} rata-rata 90 hari.
          </>
        )}
        {regional && d.volcano.volcanoes && (
          <>
            {' '}
            Di wilayah ini terdapat {fmt(d.volcano.volcanoes.length)} gunung api, {fmt(d.volcano.volcanoes.filter((v) => v.status >= 2).length)} di antaranya berstatus di atas normal.
          </>
        )}
        {(fe?.max >= 2 || fg?.max >= 2) && (
          <>
            {' '}
            Puncak pada bulan yang datanya tersedia:{' '}
            {[fe?.max >= 2 && `kajian gempa pada ${joinId(runs(fe.maxMonths, fe.order))}`, fg?.max >= 2 && `tanggapan gerakan tanah pada ${joinId(runs(fg.maxMonths, fg.order))}`]
              .filter(Boolean)
              .join(', ')}
            .
          </>
        )}
        {(topEq?.n >= 2 || topGm?.n >= 2) && (
          <>
            {' '}
            Wilayah yang paling sering muncul:{' '}
            {[topEq?.n >= 2 && `${titleCase(topEq.region)} (gempa)`, topGm?.n >= 2 && `${titleCase(plain(topGm.region))} (gerakan tanah)`].filter(Boolean).join(' dan ')}.
          </>
        )}
        {overall && (
          <>
            {' '}
            Secara keseluruhan, jumlah laporan saat ini <B>{overall} rata-rata bulan yang datanya tersedia</B>.
          </>
        )}
      </p>
      {small && (
        <p className="insight-summary-note warn">
          <CircleAlert size={12} /> Jumlah kejadian di wilayah ini kecil ({fmt(d.earthquake.total365 ?? 0)} kajian gempa dan {fmt(d.ground.total365 ?? 0)} tanggapan gerakan tanah dalam 365 hari),
          sehingga persentase dan tren bisa berubah besar hanya karena satu atau dua laporan.
        </p>
      )}
      <p className="insight-summary-note">Ringkasan ini menghitung jumlah laporan resmi, bukan menilai tingkat bahaya. Untuk status gunung api, selalu rujuk status resmi PVMBG.</p>
    </div>
  );
}

export function Insights({ d, eqEvents, regional, regionName, cityLevel = false }) {
  const reg = regional ? ` di ${regionName}` : '';
  const items = [
    peakInsight('earthquake', d.earthquake, reg),
    peakInsight('ground', d.ground, reg),
    trendInsight('earthquake', d.earthquake, reg),
    trendInsight('ground', d.ground, reg),
    regionInsight('earthquake', d.earthquake, regional, regionName, cityLevel),
    regionInsight('ground', d.ground, regional, regionName, cityLevel),
    magnitudeInsight(eqEvents, reg),
    depthInsight(eqEvents, reg),
    gapInsight(d, reg),
  ].filter(Boolean);
  return (
    <section className="panel insights" aria-label="Sorotan statistik">
      <header className="panel-head">
        <div className="panel-title">
          <Lightbulb size={18} />
          <div>
            <h3>Sorotan Statistik</h3>
            <div className="panel-sub insights-desc">
              Analisis deskriptif terhadap data laporan resmi MAGMA Indonesia (PVMBG) selama 12 bulan terakhir{reg}: kapan laporan paling banyak muncul, bagaimana trennya, di wilayah
              mana paling sering tercatat, dan seperti apa karakter gempa yang dikaji. Semua angka dan kalimat dihitung otomatis dari data terbaru setiap kali halaman dimuat. Hasilnya
              menggambarkan kejadian yang sudah tercatat, bukan prakiraan bahaya.
            </div>
          </div>
        </div>
      </header>
      <Conclusion d={d} regional={regional} regionName={regionName} />
      {items.length ? (
        <div className="insight-cards">
          {items.map((it) => {
            const Icon = it.icon;
            return (
              <article key={it.key} className="insight-card" style={{ '--c': it.color }}>
                <div className="insight-kicker">
                  <Icon size={14} color={it.color} /> {it.category}
                </div>
                <h4>{it.headline}</h4>
                <p>{it.body}</p>
                <div className="insight-basis">
                  <Info size={12} /> {it.basis}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty-note">Belum ada cukup kejadian untuk dianalisis di wilayah ini.</div>
      )}
    </section>
  );
}
