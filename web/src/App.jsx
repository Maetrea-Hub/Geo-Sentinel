import { useEffect, useRef, useState } from 'react';
import { LayoutDashboard, ChartNoAxesColumn, BellRing, Info, WifiOff } from 'lucide-react';
import Dashboard from './Dashboard';
import AnalysisPage from './AnalysisPage';
import SummaryPage from './SummaryPage';
import GeofencePage from './GeofencePage';
import VolcanoPage from './VolcanoPage';
import AlertsPage from './AlertsPage';
import AboutPage from './AboutPage';
import { GeofenceIcon } from './icons';
import { api, fmtAgo } from './api';
import { storage } from './storage';
import ErrorBoundary from './ErrorBoundary';
import { PageSource } from './components';

function useHashRoute() {
  const [hash, setHash] = useState(window.location.hash || '#/');
  useEffect(() => {
    let lastPath = (window.location.hash || '#/').split('?')[0];
    const on = () => {
      const h = window.location.hash || '#/';
      setHash(h);
      // gulir ke atas hanya saat pindah halaman, bukan saat filter (query) berubah
      const p = h.split('?')[0];
      if (p !== lastPath) window.scrollTo(0, 0);
      lastPath = p;
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash.replace(/^#/, '');
}

const NAV = [
  ['/', 'Dashboard', LayoutDashboard],
  ['/analisis', 'Analisis', ChartNoAxesColumn],
  ['/titik', 'Geofence', GeofenceIcon],
  ['/peringatan', 'Peringatan', BellRing],
  ['/tentang', 'Tentang', Info],
];

/** Status luring: dari event browser + penanda service worker pada jawaban API (data tersimpan). */
function useOffline() {
  const [state, setState] = useState(() => (navigator.onLine ? null : { reason: 'offline', savedAt: null }));
  useEffect(() => {
    const onOff = (e) => setState((s) => ({ reason: e.detail?.reason || 'offline', savedAt: e.detail?.savedAt || s?.savedAt || null }));
    const onFresh = () => navigator.onLine && setState(null);
    const goOffline = () => setState((s) => s || { reason: 'offline', savedAt: null });
    window.addEventListener('gs-offline', onOff);
    window.addEventListener('gs-fresh', onFresh);
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', onFresh);
    return () => {
      window.removeEventListener('gs-offline', onOff);
      window.removeEventListener('gs-fresh', onFresh);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', onFresh);
    };
  }, []);
  return state;
}

export default function App() {
  const route = useHashRoute();
  const [alertCount, setAlertCount] = useState(0);
  const [fresh, setFresh] = useState(null);
  const offline = useOffline();
  const [, tick] = useState(0);
  const reloadFresh = useRef(null);
  useEffect(() => {
    const load = () =>
      api
        .volcanoes()
        .then((r) => setFresh(r.meta))
        .catch(() => setFresh({ stale: true }));
    reloadFresh.current = load;
    load();
    const t1 = setInterval(load, 5 * 60_000);
    const t2 = setInterval(() => tick((x) => x + 1), 30_000);
    return () => {
      clearInterval(t1);
      clearInterval(t2);
    };
  }, []);
  // Data lama ditampilkan dulu saat sumber lambat; server memperbaruinya di belakang layar → cek lagi sebentar kemudian
  useEffect(() => {
    if (!fresh?.stale) return undefined;
    const t = setTimeout(() => reloadFresh.current?.(), 20_000);
    return () => clearTimeout(t);
  }, [fresh]);
  // Angka di lonceng = peringatan belum dibaca (sejak halaman Peringatan terakhir dibuka)
  useEffect(() => {
    const count = () =>
      api
        .alerts({ limit: 100 })
        .then((a) => {
          const seen = Number(storage.get('gs_alerts_seen_at') || 0);
          setAlertCount(a.filter((x) => x.created_at > seen).length);
        })
        .catch(() => {});
    count();
    const onSeen = () => setAlertCount(0);
    window.addEventListener('gs-alerts-seen', onSeen);
    const t = setInterval(count, 5 * 60_000);
    return () => {
      window.removeEventListener('gs-alerts-seen', onSeen);
      clearInterval(t);
    };
  }, [route]);

  // Query string di hash (mis. #/analisis?prov=35) dipisahkan dari path rute
  const [path, qs] = route.split('?');
  let page;
  const m = path.match(/^\/gunung\/([A-Z]{2,4})$/);
  // key: pindah langsung antargunung/antarlokasi memulai halaman baru, agar peta & data lama tidak tersisa di judul yang baru
  if (m) page = <VolcanoPage key={m[1]} code={m[1]} />;
  else if (path === '/analisis') page = <AnalysisPage query={new URLSearchParams(qs || '')} />;
  else if (path === '/titik') page = <GeofencePage offline={Boolean(offline)} />;
  else if (path === '/ringkasan') page = <SummaryPage key={qs || ''} query={new URLSearchParams(qs || '')} />;
  else if (path === '/peringatan') page = <AlertsPage />;
  else if (path === '/tentang') page = <AboutPage />;
  else page = <Dashboard offline={Boolean(offline)} />;

  return (
    <div className="app">
      <header className="topbar">
        <a href="#/" className="brand" aria-label="GEO-SENTINEL, beranda">
          <img src="/logo-geosentinel.png" alt="GEO-SENTINEL" className="brand-logo" width="142" height="44" />
        </a>
        <nav className="topnav">
          {NAV.map(([href, label, Icon]) => (
            <a key={href} href={`#${href}`} className={path === href ? 'active' : ''}>
              <Icon size={16} />
              {label}
            </a>
          ))}
        </nav>
        <div className={`live-pill ${fresh?.stale || offline ? 'stale' : ''}`} title="Kesegaran data MAGMA Indonesia, PVMBG">
          <span className="live-dot" />
          {offline ? 'Luring' : fresh?.stale ? 'Data lama' : 'Live'}
          {fresh?.fetchedAt && <span className="muted"> · {fmtAgo(fresh.fetchedAt)}</span>}
        </div>
        <a href="#/peringatan" className="alert-btn" aria-label={`Peringatan, ${alertCount} belum dibaca`} title="Peringatan belum dibaca">
          <BellRing size={18} />
          {alertCount > 0 && <span className="count">{alertCount}</span>}
        </a>
      </header>
      {offline && (
        <div className="offline-banner" role="status">
          <WifiOff size={16} />
          <span>
            <b>{offline.reason === 'slow' ? 'Sinyal lemah' : 'Luring'}</b> — menampilkan data tersimpan terakhir di perangkat ini
            {offline.savedAt ? ` (disimpan ${fmtAgo(offline.savedAt)})` : ''}. Status gunung api bisa sudah berubah; peta dasar mungkin tidak tampil.
          </span>
        </div>
      )}
      <main>
        <ErrorBoundary key={path}>{page}</ErrorBoundary>
      </main>
      {/* Dashboard dan Geofence menulis pernyataannya sendiri karena datanya datang dari beberapa bagian */}
      {path !== '/ringkasan' && page.type !== Dashboard && page.type !== GeofencePage && <PageSource parts={[{ label: 'status gunung api', meta: fresh }]} offline={Boolean(offline)} />}
      <nav className="bottomnav">
        {NAV.map(([href, label, Icon]) => (
          <a key={href} href={`#${href}`} className={path === href ? 'active' : ''}>
            <Icon size={20} />
            {label}
          </a>
        ))}
      </nav>
    </div>
  );
}
