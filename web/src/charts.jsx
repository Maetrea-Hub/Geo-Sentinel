// Grafik SVG ringan (tanpa library): kolom, kolom bertumpuk, batang horizontal, ubin statistik.
// Spesifikasi: batang ≤24px, ujung data membulat 4px, jarak 2px antar segmen, garis referensi putus-putus,
// teks memakai warna teks (bukan warna seri), tooltip per batang, dan tampilan tabel.
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Table2, ChartColumn, TrendingUp, TrendingDown, Equal } from 'lucide-react';

export const SERIES = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b'];
export const OTHER = '#6b6b72';
const ACCENT = '#f26a1b';
const INK2 = '#9c9c9c';
const GRID = '#303030';
const AXIS = '#474747';

const fmt = (n, d = 0) => (n == null || Number.isNaN(n) ? '–' : Number(n).toLocaleString('id-ID', { maximumFractionDigits: d, minimumFractionDigits: 0 }));

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function niceMax(v) {
  if (!v || v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

/** Batang dengan ujung data membulat 4px dan pangkal persegi. */
function barPath(x, y, w, h, r = 4) {
  if (h <= 0) return '';
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

/** `accent` = warna hal yang diukur: dipakai ikon, garis atas, dan rona tipis kartu. */
export function ChartCard({ title, subtitle, icon: Icon = ChartColumn, table, children, actions, className = '', accent = null }) {
  const [showTable, setShowTable] = useState(false);
  return (
    <section className={`panel chart-card ${accent ? 'tinted' : ''} ${className}`} style={accent ? { '--c': accent } : undefined}>
      <header className="panel-head">
        <div className="panel-title">
          <Icon size={accent ? 18 : 16} {...(accent ? { color: accent } : {})} />
          <div>
            <h3>{title}</h3>
            {subtitle && <div className="panel-sub">{subtitle}</div>}
          </div>
        </div>
        <div className="panel-actions">
          {actions}
          {table && (
            <button className="icon-btn" onClick={() => setShowTable(!showTable)} title={showTable ? 'Tampilkan grafik' : 'Tampilkan tabel'} aria-label="Ganti tampilan tabel">
              {showTable ? <ChartColumn size={16} /> : <Table2 size={16} />}
            </button>
          )}
        </div>
      </header>
      {showTable && table ? <DataTable {...table} /> : children}
    </section>
  );
}

export function DataTable({ columns, rows }) {
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Tooltip({ tt }) {
  if (!tt) return null;
  return (
    <div className="chart-tip" style={{ left: tt.x, top: tt.y }}>
      <div className="tip-title">{tt.title}</div>
      {tt.rows.map((r) => (
        <div key={r.name} className="tip-row">
          {r.color && <i style={{ background: r.color }} />}
          <b>{r.value}</b> <span>{r.name}</span>
        </div>
      ))}
      {tt.hint && <div className="tip-hint">{tt.hint}</div>}
    </div>
  );
}

/**
 * Kolom satu seri. data: [{ key, label, value, partial }]. mean: garis referensi.
 */
export function ColumnChart({ data, mean, meanLabel = 'rata-rata', height = 170, unit = '', color = ACCENT, labelEvery, selectedKey = null, onSelect, labelAll = false, highlightKey = null, decimals = 1 }) {
  const [ref, W] = useWidth();
  const [tt, setTt] = useState(null);
  const hatch = `hatch-${useId().replace(/:/g, '')}`;
  const m = { l: 34, r: 12, t: 18, b: 24 };
  const iw = Math.max(0, W - m.l - m.r);
  const ih = height - m.t - m.b;
  const max = niceMax(Math.max(...data.map((d) => d.value || 0), mean || 0));
  const band = data.length ? iw / data.length : 0;
  const bw = Math.min(24, band * 0.62);
  const y = (v) => m.t + ih - (v / max) * ih;
  const every = labelEvery || Math.ceil(data.length / Math.max(1, Math.floor(iw / 44)));
  const maxIdx = data.reduce((b, d, i) => ((d.value || 0) > (data[b]?.value || 0) ? i : b), 0);
  return (
    <div ref={ref} className="chart" style={{ height }}>
      {W > 0 && (
        <svg width={W} height={height} role="img" aria-label="Grafik kolom">
          <defs>
            <pattern id={hatch} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="5" height="5" fill={color} opacity="0.28" />
              <rect width="2.2" height="5" fill={color} />
            </pattern>
          </defs>
          {(max < 2 ? [0, 1] : [0, 0.5, 1]).map((f) => (
            <g key={f}>
              <line x1={m.l} x2={W - m.r} y1={y(max * f)} y2={y(max * f)} stroke={f === 0 ? AXIS : GRID} strokeWidth="1" />
              <text x={m.l - 6} y={y(max * f) + 4} textAnchor="end" className="tick">
                {fmt(max * f, max < 5 ? 1 : 0)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const x = m.l + band * i + (band - bw) / 2;
            const v = d.value || 0;
            const missing = d.value == null; // gagal dimuat atau tidak ada di sumber, berbeda dari 0
            const missingText = d.noData ? 'tidak ada data di sumber' : 'belum bisa dimuat';
            const tail = d.tail != null ? d.tail : d.partial ? ' (berjalan)' : d.incomplete ? ' (data sumber tidak lengkap)' : '';
            const sel = selectedKey != null && d.key === selectedKey;
            const dim = (selectedKey != null && !sel) || (highlightKey != null && d.key !== highlightKey);
            const showLabel = labelAll || sel || (selectedKey == null && (i === data.length - 1 || i === maxIdx));
            const pick = onSelect ? () => onSelect(sel ? null : d.key) : undefined;
            return (
              <g
                key={d.key}
                className={onSelect ? 'col-pick' : undefined}
                role={onSelect ? 'button' : undefined}
                tabIndex={onSelect ? 0 : undefined}
                aria-pressed={onSelect ? sel : undefined}
                aria-label={onSelect ? `${d.label}${tail}: ${missing ? missingText : `${fmt(d.value, 1)} ${unit}`}` : undefined}
                onClick={pick}
                onKeyDown={pick ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pick()) : undefined}
                onPointerMove={(e) => {
                  const box = ref.current.getBoundingClientRect();
                  setTt({
                    x: e.clientX - box.left + 12,
                    y: e.clientY - box.top - 10,
                    title: d.label + tail,
                    rows: [{ name: unit || 'jumlah', value: missing ? missingText : fmt(d.value, 1), color }],
                    hint: onSelect ? (sel ? 'Klik untuk batal memilih' : 'Klik untuk menyaring peta') : null,
                  });
                }}
                onPointerLeave={() => setTt(null)}
              >
                <rect x={m.l + band * i} y={m.t} width={band} height={ih} fill="transparent" className="col-hit" />
                {sel && <rect x={m.l + band * i + 2} y={m.t} width={band - 4} height={ih} rx="6" className="col-sel" />}
                <path d={barPath(x, y(v), bw, y(0) - y(v))} fill={d.partial || d.incomplete || d.hatched ? `url(#${hatch})` : color} opacity={dim ? (highlightKey != null ? 0.5 : 0.32) : 1} />
                {missing && (
                  <text x={x + bw / 2} y={y(0) - 6} textAnchor="middle" className="tick">
                    {d.noData ? '–' : '?'}
                  </text>
                )}
                {showLabel && v > 0 && (
                  <text x={x + bw / 2} y={y(v) - 5} textAnchor="middle" className="val">
                    {fmt(v, decimals)}
                  </text>
                )}
                {i % every === 0 && (
                  <text x={x + bw / 2} y={height - 6} textAnchor="middle" className="tick">
                    {d.short || d.label}
                  </text>
                )}
              </g>
            );
          })}
          {mean != null && (
            <g>
              <line x1={m.l} x2={W - m.r} y1={y(mean)} y2={y(mean)} stroke={INK2} strokeWidth="1.5" strokeDasharray="6 4" />
              {meanLabel && (
                <text x={W - m.r} y={y(mean) - 5} textAnchor="end" className="ref">
                  {meanLabel} {fmt(mean, 1)}
                </text>
              )}
            </g>
          )}
        </svg>
      )}
      <Tooltip tt={tt} />
    </div>
  );
}

/**
 * Kolom bertumpuk. rows: [{ key, label, short, parts: {type: n}, partial }], types: urutan jenis (maks 5 + Lainnya).
 */
export function StackedColumns({ rows, types, height = 200 }) {
  const [ref, W] = useWidth();
  const [tt, setTt] = useState(null);
  const shown = types.slice(0, 5);
  const hasOther = types.length > 5;
  const keys = hasOther ? [...shown, 'Lainnya'] : shown;
  const colorOf = (k, i) => (k === 'Lainnya' ? OTHER : SERIES[i]);
  const stack = rows.map((r) => {
    const vals = shown.map((t) => r.parts[t] || 0);
    if (hasOther) vals.push(types.slice(5).reduce((s, t) => s + (r.parts[t] || 0), 0));
    return { ...r, vals, total: vals.reduce((a, b) => a + b, 0) };
  });
  const m = { l: 34, r: 10, t: 14, b: 24 };
  const iw = Math.max(0, W - m.l - m.r);
  const ih = height - m.t - m.b;
  const max = niceMax(Math.max(1, ...stack.map((s) => s.total)));
  const band = stack.length ? iw / stack.length : 0;
  const bw = Math.min(24, band * 0.7);
  const y = (v) => m.t + ih - (v / max) * ih;
  const every = Math.ceil(stack.length / Math.max(1, Math.floor(iw / 46)));
  return (
    <div>
      <div className="legend-row">
        {keys.map((k, i) => (
          <span key={k}>
            <i style={{ background: colorOf(k, i) }} />
            {k}
          </span>
        ))}
      </div>
      <div ref={ref} className="chart" style={{ height }}>
        {W > 0 && (
          <svg width={W} height={height} role="img" aria-label="Grafik kolom bertumpuk">
            {(max < 2 ? [0, 1] : [0, 0.5, 1]).map((f) => (
              <g key={f}>
                <line x1={m.l} x2={W - m.r} y1={y(max * f)} y2={y(max * f)} stroke={f === 0 ? AXIS : GRID} />
                <text x={m.l - 6} y={y(max * f) + 4} textAnchor="end" className="tick">
                  {fmt(max * f, max < 5 ? 1 : 0)}
                </text>
              </g>
            ))}
            {stack.map((s, i) => {
              const x = m.l + band * i + (band - bw) / 2;
              let acc = 0;
              const segs = s.vals.map((v, j) => {
                const y0 = y(acc);
                acc += v;
                const y1 = y(acc);
                const h = y0 - y1 - (v > 0 && acc < s.total ? 2 : 0); // celah 2px antar segmen
                const isTop = acc === s.total && v > 0;
                return v > 0 ? (
                  <path key={j} d={isTop ? barPath(x, y1, bw, y0 - y1) : `M${x},${y1 + 2}h${bw}v${Math.max(0, h)}h${-bw}Z`} fill={colorOf(keys[j], j)} opacity={s.partial ? 0.5 : 1} />
                ) : null;
              });
              return (
                <g
                  key={s.key}
                  onPointerMove={(e) => {
                    const box = ref.current.getBoundingClientRect();
                    setTt({
                      x: Math.min(e.clientX - box.left + 12, W - 170),
                      y: e.clientY - box.top - 10,
                      title: `${s.label}${s.partial ? ' (laporan belum lengkap)' : ''} · total ${fmt(s.total)}`,
                      rows: keys.map((k, j) => ({ name: k, value: fmt(s.vals[j]), color: colorOf(k, j) })).filter((r) => r.value !== '0'),
                    });
                  }}
                  onPointerLeave={() => setTt(null)}
                >
                  <rect x={m.l + band * i} y={m.t} width={band} height={ih} fill="transparent" />
                  {segs}
                  {i % every === 0 && (
                    <text x={x + bw / 2} y={height - 6} textAnchor="middle" className="tick">
                      {s.short || s.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}
        <Tooltip tt={tt} />
      </div>
    </div>
  );
}

/** Garis bantu sumbu yang pas dengan datanya: kelipatan 1/2/2,5/5 dan sekitar empat langkah. */
function axis(max) {
  const raw = (max || 1) / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find((k) => k * p >= raw) * p;
  const n = Math.max(1, Math.ceil((max || 1) / step));
  return { max: n * step, ticks: Array.from({ length: n + 1 }, (_, i) => i * step) };
}

/**
 * Diagram sebar: satu titik per kejadian. `points`: [{ x, y, title }]. Sentuh atau arahkan kursor untuk titik terdekat.
 */
export function ScatterChart({ points, xLabel, yLabel, xUnit = '', yUnit = '', color = ACCENT, height = 260 }) {
  const [ref, W] = useWidth();
  const [near, setNear] = useState(null);
  const m = { l: 48, r: 12, t: 12, b: 38 };
  const iw = Math.max(0, W - m.l - m.r);
  const ih = height - m.t - m.b;
  const { max: xMax, ticks: xTicks } = axis(Math.max(...points.map((p) => p.x), 0));
  const { max: yMax, ticks: yTicks } = axis(Math.max(...points.map((p) => p.y), 0));
  const px = (v) => m.l + (v / xMax) * iw;
  const py = (v) => m.t + ih - (v / yMax) * ih;
  function find(e) {
    const box = ref.current.getBoundingClientRect();
    const cx = e.clientX - box.left;
    const cy = e.clientY - box.top;
    let best = null;
    for (const p of points) {
      const d = Math.hypot(px(p.x) - cx, py(p.y) - cy);
      if (d < 16 && (!best || d < best.d)) best = { p, d };
    }
    setNear(best?.p || null);
  }
  return (
    <div ref={ref} className="chart" style={{ height }} onPointerMove={find} onPointerDown={find} onPointerLeave={() => setNear(null)}>
      {W > 0 && (
        <svg width={W} height={height} role="img" aria-label={`Diagram sebar ${yLabel} terhadap ${xLabel}, ${points.length} titik`}>
          {yTicks.map((v) => (
            <g key={v}>
              <line x1={m.l} x2={W - m.r} y1={py(v)} y2={py(v)} stroke={v === 0 ? AXIS : GRID} />
              <text x={m.l - 6} y={py(v) + 4} textAnchor="end" className="tick">
                {fmt(v)}
              </text>
            </g>
          ))}
          {xTicks.map((v) => (
            <text key={v} x={px(v)} y={height - m.b + 15} textAnchor={v === xMax ? 'end' : 'middle'} className="tick">
              {fmt(v, 1)}
            </text>
          ))}
          <text x={m.l + iw / 2} y={height - 5} textAnchor="middle" className="tick">
            {xLabel} ({xUnit})
          </text>
          {points.map((p, i) => (
            <circle key={i} cx={px(p.x)} cy={py(p.y)} r="2.8" fill={color} fillOpacity="0.55" stroke={color} strokeOpacity="0.9" strokeWidth="0.8" />
          ))}
          {near && <circle cx={px(near.x)} cy={py(near.y)} r="4.5" fill={color} stroke="#fff" strokeWidth="1.8" />}
        </svg>
      )}
      <Tooltip
        tt={
          near && {
            x: Math.min(px(near.x) + 12, Math.max(0, W - 190)),
            y: Math.max(0, py(near.y) - 62),
            title: near.title,
            rows: [
              { name: yLabel, value: `${fmt(near.y)} ${yUnit}`, color },
              { name: xLabel, value: `${fmt(near.x, 1)} ${xUnit}`, color },
            ],
          }
        }
      />
    </div>
  );
}

/** Batang horizontal satu seri (peringkat). Baris dengan onSelect bisa diklik; total → tampilkan persentase. */
export function HBars({ rows, color = ACCENT, unit = '', total }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="hbars">
      {rows.map((r) => {
        const pct = total ? Math.round((r.value / total) * 100) : null;
        const body = (
          <>
            <span className="hbar-label">{r.label}</span>
            <span className="hbar-track">
              <span className="hbar-fill" style={{ width: `${(r.value / max) * 100}%`, background: color }} />
            </span>
            <span className="hbar-val">
              {fmt(r.value)}
              {pct != null && <small> {pct}%</small>}
            </span>
          </>
        );
        const title = `${r.label}: ${fmt(r.value)} ${unit}${pct != null ? ` (${pct}%)` : ''}`;
        return r.onSelect ? (
          <button key={r.label} type="button" className="hbar pick" title={`${title} · klik untuk menyaring wilayah ini`} onClick={r.onSelect}>
            {body}
          </button>
        ) : (
          <div key={r.label} className="hbar" title={title}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Batang perbandingan horizontal berlabel (mis. "30 hari terakhir" vs "rata-rata" vs "bulan tertinggi").
 * Baris highlight = warna penuh; baris pembanding = warna yang sama lebih pudar; refValue = garis acuan putus-putus.
 */
export function CompareBars({ rows, color = ACCENT, unit = '', decimals = 0, refValue = null, refLabel = '' }) {
  const max = Math.max(1e-9, ...rows.map((r) => r.value || 0), refValue || 0);
  return (
    <div className="cbars">
      {rows.map((r) => (
        <div key={r.label} className={`cbar ${r.highlight ? 'hl' : ''}`} title={`${r.label}${r.note ? ` (${r.note})` : ''}: ${fmt(r.value, decimals)} ${unit}`}>
          <div className="cbar-label">
            <span>{r.label}</span>
            {r.note && <small>{r.note}</small>}
          </div>
          <div className="cbar-track">
            <span className="cbar-fill" style={{ width: `${((r.value || 0) / max) * 100}%`, background: r.color || color, opacity: r.highlight || r.color ? 1 : 0.42 }} />
            {refValue != null && <i className="cbar-ref" style={{ left: `${(refValue / max) * 100}%` }} />}
          </div>
          <div className="cbar-val">
            <b>{fmt(r.value, decimals)}</b> <small>{unit}</small>
          </div>
        </div>
      ))}
      {refValue != null && (
        <div className="cbar-legend">
          <i /> {refLabel} ({fmt(refValue, 1)})
        </div>
      )}
    </div>
  );
}

/** Garis tren mini (sparkline) 12 bulan; titik terakhir ditandai, bulan berjalan putus-putus. */
export function Sparkline({ values, color = ACCENT, width = 120, height = 34, partialLast = false, label }) {
  if (!values?.length) return null;
  const max = Math.max(1, ...values);
  const step = values.length > 1 ? (width - 6) / (values.length - 1) : 0;
  const pts = values.map((v, i) => [3 + i * step, height - 4 - (v / max) * (height - 10)]);
  const full = partialLast ? pts.slice(0, -1) : pts;
  const line = (p) => p.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
  const area = full.length > 1 ? `${line(full)}L${full[full.length - 1][0].toFixed(1)},${height - 2}L${full[0][0].toFixed(1)},${height - 2}Z` : '';
  const last = pts[pts.length - 1];
  return (
    <svg className="spark" width={width} height={height} role="img" aria-label={label || 'Tren 12 bulan'}>
      {area && <path d={area} fill={color} opacity="0.16" />}
      {full.length > 1 && <path d={line(full)} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
      {partialLast && pts.length > 1 && <path d={line(pts.slice(-2))} fill="none" stroke={color} strokeWidth="2" strokeDasharray="3 3" />}
      <circle cx={last[0]} cy={last[1]} r="3.5" fill={color} stroke="#19191c" strokeWidth="2" />
    </svg>
  );
}

/** Batang mini berlabel untuk membandingkan beberapa rentang (mis. rata-rata per hari 90/30/7 hari). */
export function MiniBars({ items, color = ACCENT, decimals = 1 }) {
  const max = Math.max(1e-9, ...items.map((i) => i.value || 0));
  return (
    <div className="minibars" role="img" aria-label={items.map((i) => `${i.label} ${fmt(i.value, decimals)}`).join(', ')}>
      {items.map((i, k) => (
        <div key={i.label} className="mb">
          <span className="mb-bar" style={{ height: `${Math.max(6, (i.value / max) * 100)}%`, background: color, opacity: k === items.length - 1 ? 1 : 0.45 }} />
          <span className="mb-l">{i.label}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * Ubin perbandingan "terbaru vs riwayat". Arah naik/turun selalu ditulis dengan kata + ikon,
 * tidak hanya warna. Ini perbandingan statistik jumlah laporan, bukan penilaian tingkat bahaya.
 */
export function CompareTile({ icon: Icon, label, value, unit, baseline, baselineLabel, decimals = 1, visual, color }) {
  let dir = null;
  let pct = null;
  if (value != null && baseline != null && baseline > 0) {
    pct = ((value - baseline) / baseline) * 100;
    dir = Math.abs(pct) < 10 ? 'flat' : pct > 0 ? 'up' : 'down';
  }
  const DirIcon = dir === 'up' ? TrendingUp : dir === 'down' ? TrendingDown : Equal;
  return (
    <div className="tile compare" style={color ? { '--c': color } : undefined}>
      <div className="tile-label">
        {Icon && <Icon size={16} />}
        {label}
      </div>
      <div className="tile-main">
        <div className="tile-value">
          {fmt(value, decimals)}
          {unit && <small> {unit}</small>}
        </div>
        {visual && <div className="tile-visual">{visual}</div>}
      </div>
      <div className={`tile-delta ${dir || ''}`}>
        {dir ? (
          <>
            <DirIcon size={14} />
            <span className="delta-pill">{dir === 'flat' ? 'setara' : dir === 'up' ? `+${fmt(Math.abs(pct), 0)}%` : `−${fmt(Math.abs(pct), 0)}%`}</span>
            {dir === 'flat' ? 'setara dengan' : dir === 'up' ? 'di atas' : 'di bawah'} {baselineLabel} ({fmt(baseline, decimals)})
          </>
        ) : (
          <span className="muted">Belum cukup riwayat untuk dibandingkan</span>
        )}
      </div>
    </div>
  );
}

export { fmt };
