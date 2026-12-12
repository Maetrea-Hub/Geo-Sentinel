import { ExplainText } from './Explain';
import { useEffect, useRef, useState } from 'react';
import { Database, CircleAlert, LoaderCircle, RotateCw } from 'lucide-react';
import { fmtTime, fmtAgo } from './api';
import { STATUS_COLOR, VolcanoIcon, DANGER, DANGER_GRADIENT, DANGER_STEPS, KRB_COLOR } from './icons';

export { KRB_COLOR };

/** Atribusi wajib (Ketentuan Teknis §8): sumber, waktu, disclaimer, dan label data lama. */
export function Attribution({ meta, published, compact = false }) {
  if (!meta && !published) return null;
  return (
    <div className={`attribution ${meta?.stale ? 'is-stale' : ''}`}>
      {meta?.stale && (
        <strong className="stale-tag">
          <CircleAlert size={13} /> Data lama — belum dapat diperbarui
        </strong>
      )}
      <span>
        <Database size={12} /> Sumber: <b>MAGMA Indonesia, PVMBG</b>
        {published && <> · diterbitkan {published}</>}
        {meta?.fetchedAt && (
          <>
            {' '}
            · diperbarui {fmtAgo(meta.fetchedAt)} ({fmtTime(meta.fetchedAt)})
          </>
        )}
      </span>
      <span className="disclaimer">{compact ? 'Bukan kanal peringatan resmi PVMBG.' : 'GEO-SENTINEL bukan kanal peringatan resmi PVMBG.'}</span>
    </div>
  );
}

/**
 * Satu pernyataan sumber untuk seluruh halaman (Ketentuan Teknis §8.1). Waktunya diambil dari bagian yang paling lama
 * diperbarui, dan bagian yang memakai data lama disebut namanya (§8.4).
 * `parts`: [{ label, meta }]; bagian tanpa meta (belum dimuat) dilewati.
 */
export function PageSource({ parts = [], offline = false }) {
  const loaded = parts.filter((p) => p.meta);
  const times = loaded.map((p) => Date.parse(p.meta.fetchedAt)).filter(Number.isFinite);
  const oldest = times.length ? new Date(Math.min(...times)).toISOString() : null;
  const old = [...new Set(loaded.filter((p) => p.meta.stale).map((p) => p.label))];
  const stale = offline || old.length > 0;
  return (
    <footer className={`app-legal ${stale ? 'is-stale' : ''}`}>
      {stale && (
        <strong className="stale-tag">
          <CircleAlert size={13} /> Data lama, belum dapat diperbarui{!offline && old[0] ? `: ${old.join(', ')}` : ''}
        </strong>
      )}
      <span>
        Sumber data kebencanaan: <b>MAGMA Indonesia, PVMBG</b>
        {oldest && (
          <>
            {' '}
            · {stale ? 'data dari' : 'diperbarui'} {fmtAgo(oldest)} ({fmtTime(oldest)})
          </>
        )}
        . GEO-SENTINEL <b>bukan kanal peringatan resmi PVMBG</b>; ikuti arahan PVMBG dan BPBD setempat.
      </span>
    </footer>
  );
}

const LEVEL_NAME = { 1: 'Normal', 2: 'Waspada', 3: 'Siaga', 4: 'Awas' };

/** Status selalu tampil sebagai ikon + teks label resmi, tidak hanya warna. */
export function StatusBadge({ status, label }) {
  return (
    <span className="badge status" style={{ '--c': STATUS_COLOR[status] || '#888' }}>
      <VolcanoIcon size={13} color={STATUS_COLOR[status]} plume={status >= 2} />
      {label || `Level ${status} (${LEVEL_NAME[status]})`}
    </span>
  );
}


export function KrbBadge({ level }) {
  const text = level ? `KRB ${['', 'I', 'II', 'III'][level]}` : 'Di luar KRB';
  return (
    <span className="badge" style={{ '--c': KRB_COLOR[level || 0] }}>
      <i className="dot" style={{ background: KRB_COLOR[level || 0] }} />
      {text}
    </span>
  );
}

const asStale = (data) => (data?.meta ? { ...data, meta: { ...data.meta, stale: true } } : data);

/**
 * Muat data. Bila pemuatan ULANG gagal (jaringan putus sebentar), data terakhir tetap dikembalikan dengan tanda `stale`
 * bersama galatnya, supaya peta dan ringkasan tidak mendadak kosong.
 */
export function useAsync(fn, deps = []) {
  const [state, setState] = useState({ loading: true, data: null, error: null });
  const [tick, setTick] = useState(0);
  const loadedFor = useRef(null); // deps milik data yang sedang tampil
  useEffect(() => {
    let alive = true;
    fn()
      .then((data) => {
        if (!alive) return;
        loadedFor.current = deps;
        setState({ loading: false, data, error: null });
      })
      .catch((error) => {
        if (!alive) return;
        const same = loadedFor.current?.every((d, i) => Object.is(d, deps[i]));
        setState((s) => ({ loading: false, data: same ? asStale(s.data) : null, error }));
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

/** Bagian yang gagal diambil dari sumber: jangan terbaca sebagai "tidak ada". */
export function NotLoaded({ what }) {
  return (
    <div className="not-loaded small">
      <CircleAlert size={14} /> {what} belum bisa dimuat dari sumber saat ini. Ini bukan berarti tidak ada; coba lagi sebentar lagi.
    </div>
  );
}

export function Loading({ text = 'Memuat…' }) {
  return (
    <div className="loading">
      <LoaderCircle size={16} className="spin" /> {text}
    </div>
  );
}

export function ErrorBox({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="error">
      <CircleAlert size={16} />
      {/failed to fetch|networkerror|load failed/i.test(error.message || '')
        ? navigator.onLine
          ? 'Tidak dapat terhubung ke server GEO-SENTINEL. Periksa koneksi internet.'
          : 'Perangkat sedang luring; bagian ini membutuhkan koneksi internet.'
        : error.message}
      {onRetry && (
        <button className="link" onClick={onRetry}>
          <RotateCw size={13} /> Coba lagi
        </button>
      )}
    </div>
  );
}

/** Chip bahaya/kedekatan: warna skala merah→hijau + teks (tidak pernah warna saja). */
export function LevelChip({ level, children, title }) {
  return (
    <span className="badge level" style={{ '--c': DANGER[level] }} title={title}>
      <i className="dot" style={{ background: DANGER[level] }} />
      {children}
    </span>
  );
}

/**
 * Meter kedekatan. Setiap tingkat (sangat dekat → jauh) menempati seperempat lintasan dengan batas
 * km yang sama persis dengan label tingkatnya, sehingga posisi titik dan warna chip selalu cocok.
 * thresholds: [t1, t2, t3] km; maxKm: ujung kanan lintasan.
 */
export function ProximityMeter({ distanceKm, thresholds, maxKm = 100, radiusKm }) {
  const stops = [0, ...thresholds, Math.max(maxKm, thresholds[2] * 1.5)];
  const pos = (km) => {
    for (let i = 0; i < 4; i++) {
      if (km <= stops[i + 1]) return (i + (km - stops[i]) / (stops[i + 1] - stops[i])) * 25;
    }
    return 100;
  };
  const fmtKm = (n) => (n >= 10 ? Math.round(n) : Math.round(n * 10) / 10).toLocaleString('id-ID');
  return (
    <div className="prox-meter" role="img" aria-label={`Jarak ${distanceKm} km${radiusKm ? `, radius rekomendasi ${radiusKm} km` : ''}`}>
      <div className="prox-track" style={{ background: DANGER_STEPS }}>
        {[25, 50, 75].map((p) => (
          <span key={p} className="prox-tick" style={{ left: `${p}%` }} />
        ))}
        <span className="prox-dot" style={{ left: `${pos(distanceKm)}%` }} />
      </div>
      <div className="prox-scale">
        <span style={{ left: '0%' }}>0</span>
        {thresholds.map((t, i) => (
          <span key={i} style={{ left: `${(i + 1) * 25}%` }} className={i === 0 && radiusKm ? 'is-radius' : ''}>
            {i === 0 && radiusKm ? `radius ${fmtKm(t)}` : fmtKm(t)}
          </span>
        ))}
        <span style={{ left: '100%' }}>km</span>
      </div>
    </div>
  );
}

/** Legenda skala kedekatan. */
export function ProximityLegend({ note = 'Berdasarkan jarak; bukan status resmi.' }) {
  return (
    <div className="prox-legend">
      <div className="prox-bar" style={{ background: DANGER_GRADIENT }} />
      <div className="prox-legend-labels">
        <span>Sangat dekat</span>
        <span>Dekat</span>
        <span>Sedang</span>
        <span>Jauh</span>
      </div>
      {note && <div className="small muted">{note}</div>}
    </div>
  );
}

/** Teks rekomendasi resmi ditampilkan utuh (tidak diringkas/ditafsirkan). */
export function OfficialText({ text }) {
  if (!text) return null;
  return (
    <div className="official-text">
      <ExplainText text={text.replace(/<[^>]+>/g, '')} />
    </div>
  );
}

export function Panel({ title, subtitle, icon: Icon, actions, children, className = '' }) {
  return (
    <section className={`panel ${className}`}>
      {title && (
        <header className="panel-head">
          <div className="panel-title">
            {Icon && <Icon size={16} />}
            <div>
              <h3>{title}</h3>
              {subtitle && <div className="panel-sub">{subtitle}</div>}
            </div>
          </div>
          {actions && <div className="panel-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}
