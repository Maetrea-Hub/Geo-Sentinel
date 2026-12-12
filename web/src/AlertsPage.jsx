import { useEffect, useState } from 'react';
import {
  Send,
  BellRing,
  BellOff,
  FlaskConical,
  Flame,
  Siren,
  ExternalLink,
  Radar,
  Lock,
  LoaderCircle,
  SendHorizontal,
  Plane,
  Activity,
  TriangleAlert,
  Layers,
  Printer,
  PlayCircle,
} from 'lucide-react';
import { api, fmtTime, fmtAgo } from './api';
import { storage } from './storage';
import { ExplainText } from './Explain';
import { useAsync, Loading, ErrorBox, Panel } from './components';
import { VolcanoIcon, QuakeIcon, LandslideIcon, UsgsIcon, HAZARD_COLOR, STATUS_COLOR, USGS_COLOR } from './icons';

const KIND = {
  status: { label: 'Perubahan status', Icon: VolcanoIcon, color: STATUS_COLOR[3] },
  radius: { label: 'Perubahan radius rekomendasi', Icon: Radar, color: STATUS_COLOR[3] },
  eruption: { label: 'Letusan', Icon: Flame, color: '#e76624' },
  vona: { label: 'VONA (abu vulkanik)', Icon: Plane, color: '#f08a24' },
  earthquake: { label: 'Gempa bumi', Icon: QuakeIcon, color: HAZARD_COLOR.earthquake },
  usgs: { label: 'Gempa terkini (USGS)', Icon: UsgsIcon, color: USGS_COLOR },
  ground: { label: 'Gerakan tanah', Icon: LandslideIcon, color: HAZARD_COLOR.ground },
  simulation: { label: 'Simulasi', Icon: FlaskConical, color: '#9c9ca3' },
  test: { label: 'Uji notifikasi', Icon: BellRing, color: '#9c9ca3' },
};

function urlBase64ToUint8Array(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent);
/** Brave menonaktifkan layanan push (FCM) secara bawaan → subscribe() gagal "Registration failed - push service error". */
const detectBrave = async () => {
  try {
    return Boolean(navigator.brave?.isBrave && (await navigator.brave.isBrave()));
  } catch {
    return false;
  }
};
const sameKey = (sub, key) => {
  const k = sub?.options?.applicationServerKey;
  if (!k) return true;
  const a = new Uint8Array(k);
  return a.length === key.length && a.every((x, i) => x === key[i]);
};
/** Terjemahkan galat Web Push dari browser menjadi penjelasan + langkah perbaikan. */
function pushErrorHelp(e, brave) {
  const m = `${e?.name || ''} ${e?.message || ''}`;
  if (/push service error|AbortError/i.test(m)) return brave ? 'brave' : 'service';
  if (/NotAllowedError|permission/i.test(m)) return 'denied';
  return null;
}

/** Kanal ntfy: aplikasi notifikasi open source. Alamat berlangganannya acak dan bersifat rahasia. */
function NtfyChannel({ me, health, onChange, setMsg }) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const host = health.data?.ntfy;
  const sub = me.data?.ntfy;
  const run = (work, done) => async () => {
    setBusy(true);
    try {
      await work();
      setMsg(done);
      onChange();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };
  const enable = run(api.enableNtfy, 'Kanal ntfy dibuat. Buka alamatnya di aplikasi ntfy, lalu tekan "Kirim notifikasi uji".');
  const disable = run(api.disableNtfy, 'Kanal ntfy dinonaktifkan. Alamat lama tidak akan menerima peringatan lagi.');
  const copy = () =>
    navigator.clipboard?.writeText(sub.web).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  return (
    <div className="channel">
      <span className={`ch-ico ${sub ? 'on' : ''}`}>
        <Send size={20} />
      </span>
      <div className="grow">
        <b>
          ntfy <span className="muted">aplikasi notifikasi open source</span>
        </b>
        <div className="small muted">
          {!host && !health.loading ? 'Dimatikan di server ini' : sub ? `Aktif melalui ${sub.server}` : 'Belum aktif · tanpa akun, untuk Android, iPhone, dan komputer'}
        </div>
      </div>
      <div className="btn-row">
        {sub ? (
          <button className="btn" onClick={disable} disabled={busy}>
            <BellOff size={15} /> Nonaktifkan
          </button>
        ) : (
          <button className="btn primary" onClick={enable} disabled={busy || !host}>
            {busy ? <LoaderCircle size={15} className="spin" /> : <Send size={15} />} Aktifkan
          </button>
        )}
      </div>
      {sub && (
        <div className="ntfy-steps small">
          <ol>
            <li>
              Pasang aplikasi ntfy dari{' '}
              <a href="https://f-droid.org/packages/io.heckel.ntfy/" target="_blank" rel="noreferrer">
                F-Droid
              </a>
              , Google Play, atau App Store. Di komputer cukup lewat browser.
            </li>
            <li>
              Berlangganan ke alamat pribadi Anda:
              <span className="btn-row ntfy-open">
                <a className="btn sm" href={sub.app}>
                  <Send size={13} /> Buka di aplikasi Android
                </a>
                <a className="btn sm" href={sub.web} target="_blank" rel="noreferrer">
                  <ExternalLink size={13} /> Buka di browser
                </a>
                <button type="button" className="btn sm" onClick={copy}>
                  {copied ? 'Tersalin ✓' : 'Salin alamat'}
                </button>
              </span>
            </li>
          </ol>
          <div className="muted">
            <Lock size={12} /> Alamat ini seperti kata sandi: siapa pun yang mengetahuinya bisa membaca peringatan Anda. Bila bocor, nonaktifkan lalu aktifkan lagi untuk mendapat alamat baru.
          </div>
        </div>
      )}
    </div>
  );
}

function PushChannel({ me, health, onChange, setMsg }) {
  const [busy, setBusy] = useState(false);
  const [perm, setPerm] = useState(() => ('Notification' in window ? Notification.permission : 'unsupported'));
  const [brave, setBrave] = useState(false);
  const [help, setHelp] = useState(null); // 'brave' | 'service' | 'denied'
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    detectBrave().then(setBrave);
  }, []);
  const enabled = me.data?.pushEnabled;
  const configured = health.data?.webPush;

  async function enable() {
    setBusy(true);
    try {
      if (!pushSupported())
        throw new Error(
          isIOS()
            ? 'Di iPhone/iPad: buka di Safari, tekan Bagikan → Tambah ke Layar Utama, lalu buka GEO-SENTINEL dari layar utama.'
            : 'Browser ini tidak mendukung notifikasi push.',
        );
      const { publicKey } = await api.pushKey();
      if (!publicKey) throw new Error('Web Push belum dikonfigurasi di server');
      const p = await Notification.requestPermission();
      setPerm(p);
      if (p !== 'granted') throw new Error('Izin notifikasi ditolak. Izinkan lewat ikon gembok di bilah alamat browser, lalu coba lagi.');
      const reg = await navigator.serviceWorker.ready;
      const key = urlBase64ToUint8Array(publicKey);
      let sub = await reg.pushManager.getSubscription();
      // Langganan lama dengan kunci server berbeda (mis. kunci diganti) harus dilepas dulu
      if (sub && !sameKey(sub, key)) {
        await sub.unsubscribe().catch(() => {});
        sub = null;
      }
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      await api.subscribePush(sub.toJSON());
      setHelp(null);
      setMsg('Notifikasi browser aktif. Coba kirim notifikasi uji.');
      onChange();
    } catch (e) {
      const h = pushErrorHelp(e, brave);
      setHelp(h);
      setMsg(
        h === 'brave'
          ? 'Notifikasi browser gagal didaftarkan: Brave menonaktifkan layanan push secara bawaan. Ikuti langkah di bawah, lalu tekan Aktifkan lagi.'
          : h === 'service'
            ? 'Notifikasi browser gagal didaftarkan karena browser tidak dapat menghubungi layanan push-nya. Lihat kemungkinan penyebab di bawah.'
            : e.message,
      );
    } finally {
      setBusy(false);
    }
  }
  async function disable() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      await sub?.unsubscribe();
      await api.unsubscribePush();
      setMsg('Notifikasi browser dinonaktifkan untuk perangkat ini.');
      onChange();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }
  const status = !configured
    ? 'Belum dikonfigurasi di server'
    : !pushSupported()
      ? isIOS()
        ? 'Di iPhone/iPad, tambahkan ke Layar Utama dulu (iOS 16.4+)'
        : 'Browser ini tidak mendukung'
      : perm === 'denied'
        ? 'Izin notifikasi diblokir di browser ini'
        : enabled
          ? 'Aktif — peringatan muncul sebagai notifikasi perangkat'
          : brave
            ? 'Belum aktif · di Brave, layanan push harus diaktifkan dulu (lihat petunjuk saat menekan Aktifkan)'
            : 'Belum aktif';
  const copySettings = () =>
    navigator.clipboard?.writeText('brave://settings/privacy').then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  return (
    <>
      <div className="channel">
        <span className={`ch-ico ${enabled ? 'on' : ''}`}>
          <BellRing size={20} />
        </span>
        <div className="grow">
          <b>Notifikasi browser</b>
          <div className="small muted">{status}</div>
        </div>
        <div className="btn-row">
          {enabled ? (
            <button className="btn" onClick={disable} disabled={busy}>
              <BellOff size={15} /> Nonaktifkan
            </button>
          ) : (
            <button className="btn primary" onClick={enable} disabled={busy || !configured}>
              {busy ? <LoaderCircle size={15} className="spin" /> : <BellRing size={15} />} Aktifkan
            </button>
          )}
        </div>
      </div>
      {help === 'brave' && (
        <div className="callout warn push-help">
          <TriangleAlert size={16} />
          <div>
            <b>Mengaktifkan notifikasi di Brave</b>
            <ol>
              <li>
                Salin alamat <code>brave://settings/privacy</code>{' '}
                <button className="link small" onClick={copySettings}>
                  {copied ? 'tersalin ✓' : 'salin'}
                </button>{' '}
                lalu buka di tab baru (halaman pengaturan browser tidak bisa dibuka langsung dari situs).
              </li>
              <li>
                Aktifkan <b>Use Google services for push messaging</b> (Gunakan layanan Google untuk pesan push).
              </li>
              <li>
                Tutup lalu buka lagi Brave, kembali ke halaman ini, dan tekan <b>Aktifkan</b>.
              </li>
            </ol>
            <div className="small muted">Tidak ingin mengubah pengaturan? Aktifkan kanal ntfy di bawah.</div>
          </div>
        </div>
      )}
      {help === 'service' && (
        <div className="callout warn push-help">
          <TriangleAlert size={16} />
          <div>
            <b>Browser tidak dapat menghubungi layanan push</b>
            <ul>
              <li>Mode Incognito/Private: buka di jendela biasa.</li>
              <li>VPN, jaringan kantor/sekolah, atau ekstensi pemblokir yang menutup layanan push: nonaktifkan untuk situs ini atau coba jaringan lain.</li>
              <li>Pengaturan privasi browser yang mematikan push: coba Chrome, Edge, atau Firefox.</li>
            </ul>
            <div className="small muted">Alternatif: aktifkan kanal ntfy di bawah.</div>
          </div>
        </div>
      )}
    </>
  );
}

// ---------- Tingkat keparahan ----------
// Namanya sengaja berbeda dari tingkat aktivitas resmi (Normal/Waspada/Siaga/Awas) agar tidak tertukar.
const SEV = {
  4: { label: 'Kritis', color: '#c62a2f' },
  3: { label: 'Tinggi', color: '#e5652a' },
  2: { label: 'Sedang', color: '#d79a18' },
  1: { label: 'Info', color: '#6b8bb5' },
};
const GROUPS = {
  all: { label: 'Semua jenis', kinds: null },
  volcano: { label: 'Gunung api', kinds: ['status', 'radius', 'eruption', 'vona'] },
  earthquake: { label: 'Gempa bumi', kinds: ['earthquake', 'usgs'] },
  ground: { label: 'Gerakan tanah', kinds: ['ground'] },
  demo: { label: 'Simulasi & uji', kinds: ['simulation', 'test'] },
};
const SEEN_KEY = 'gs_alerts_seen_at';

function SevBadge({ level }) {
  const s = SEV[level] || SEV[1];
  return (
    <span className="sev-badge" style={{ '--c': s.color }} title="Prioritas menurut dampak ke titik Anda, bukan status resmi gunung api">
      <i /> {s.label}
    </span>
  );
}

function dayLabel(ts) {
  const d = new Date(ts);
  const today = new Date();
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((startOf(today) - startOf(d)) / 86400000);
  if (diff === 0) return 'Hari ini';
  if (diff === 1) return 'Kemarin';
  return d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/** Status pemantauan: kapan server terakhir memeriksa tiap sumber data MAGMA. */
function MonitorPanel() {
  const m = useAsync(() => api.monitor());
  useEffect(() => {
    const t = setInterval(m.reload, 60_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const d = m.data;
  const until = d?.accessUntil ? Date.parse(d.accessUntil) : null;
  const left = until && d ? until - d.now : null; // pakai waktu server agar konsisten
  const stateOf = (s) => (!s.lastRunAt ? 'none' : s.lastErrorAt && (!s.lastOkAt || s.lastErrorAt > s.lastOkAt) ? 'err' : s.stale ? 'stale' : 'ok');
  const STATE = { ok: 'Normal', stale: 'Data lama', err: 'Gagal', none: 'Belum berjalan', idle: 'Belum dipakai' };
  const row = (s, idle) => {
    const st = idle && !s.lastRunAt ? 'idle' : stateOf(s);
    return (
      <li key={s.key} className={`mon-${st}`}>
        <i className="mon-dot" />
        <span className="grow">{s.label}</span>
        <span className="mon-state">{STATE[st]}</span>
        <span className="small muted">{s.lastOkAt ? `berhasil ${fmtAgo(s.lastOkAt)}` : ''}</span>
        {st === 'err' && (
          <span className="small mon-err" title={s.lastError}>
            {String(s.lastError).slice(0, 60)}
          </span>
        )}
      </li>
    );
  };
  return (
    <Panel title="Status pemantauan" subtitle="Server memeriksa sumber data MAGMA secara berkala; peringatan hanya bisa dikirim bila pemantauan berjalan" icon={Activity}>
      {m.loading && <Loading />}
      <ErrorBox error={m.error} onRetry={m.reload} />
      {d && (
        <>
          {d.stalled && (
            <div className="callout danger">
              <TriangleAlert size={16} />
              <span>
                <b>Pemantauan terhenti.</b> Pemeriksaan terakhir {d.lastPollAt ? fmtAgo(d.lastPollAt) : 'belum pernah'}. Peringatan dini tidak terkirim sampai pemantauan berjalan
                lagi.
              </span>
            </div>
          )}
          {left != null && left < 24 * 3600_000 && (
            <div className="callout warn">
              <TriangleAlert size={16} />
              <span>
                {left > 0 ? (
                  <>
                    Akses API MAGMA untuk kompetisi berakhir <b>{new Date(until).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</b> (
                    {left >= 3600_000 ? `${Math.round(left / 3600_000)} jam lagi` : `${Math.max(1, Math.round(left / 60_000))} menit lagi`}).
                  </>
                ) : (
                  <>Akses API MAGMA untuk kompetisi sudah berakhir. </>
                )}{' '}
                Setelah itu peringatan dini berhenti dan aplikasi menampilkan data terakhir dengan label "Data lama".
              </span>
            </div>
          )}
          <ul className="monitor-list">{d.sources.map((s) => row(s))}</ul>
          {d.companions?.length > 0 && (
            <>
              <div className="small muted mon-sub">Layanan pendamping, dihubungi saat dibutuhkan</div>
              <ul className="monitor-list">{d.companions.map((s) => row(s, true))}</ul>
            </>
          )}
          <div className="small muted">
            Interval pemeriksaan ±{d.intervalSec} detik (data di-cache sesuai aturan API){d.digestsPending ? ` · ${d.digestsPending} kejadian berulang menunggu ringkasan` : ''} ·
            Sumber: MAGMA Indonesia, PVMBG{d.sources.some((s) => s.key === 'usgs') ? '; gempa terkini dari USGS' : ''}
          </div>
        </>
      )}
    </Panel>
  );
}

function AlertCard({ a, isNew }) {
  const [open, setOpen] = useState(false);
  const k = KIND[a.kind] || KIND.simulation;
  const sev = SEV[a.severity] || SEV[1];
  const d = a.delivered || {};
  const summary =
    a.point_lat != null
      ? `#/ringkasan?${new URLSearchParams({ lat: String(a.point_lat), lng: String(a.point_lng), label: a.point_label || '', point: String(a.point_id) })}`
      : null;
  const long = (a.body || '').length > 260;
  return (
    <article className={`panel alert-card sev-${a.severity || 1}`} style={{ '--sev': sev.color }}>
      <div className="alert-ico" style={{ color: k.color, background: `${k.color}22` }}>
        <k.Icon size={20} color={k.color} />
      </div>
      <div className="grow">
        <div className="alert-meta">
          <SevBadge level={a.severity} />
          <span>{k.label}</span>
          <span>· titik {a.point_label || '-'}</span>
          <time className="muted" title={fmtTime(a.created_at)}>
            · {fmtAgo(a.created_at)}
          </time>
          {isNew && <span className="new-pill">Baru</span>}
        </div>
        <h4>{a.title}</h4>
        {a.reasons?.length > 0 && (
          <div className="reason-chips" aria-label="Mengapa Anda menerima peringatan ini">
            <span className="small muted">Mengapa:</span>
            {a.reasons.map((r) => (
              <span key={r} className="rchip">
                {r}
              </span>
            ))}
          </div>
        )}
        <div className={`official-text alert-body ${long && !open ? 'clamped' : ''}`}>
          <ExplainText text={a.body} />
        </div>
        {long && (
          <button className="link small" onClick={() => setOpen(!open)}>
            {open ? 'Ringkas' : 'Selengkapnya'}
          </button>
        )}
        <div className="alert-foot">
          {d.late ? (
            <span className="dchip held" title="Kejadian baru terbaca lebih dari 6 jam setelah terjadi (mis. server sempat mati), jadi tidak dikirim sebagai peringatan">
              <Layers size={12} /> Terlambat terbaca, tidak dikirim
            </span>
          ) : d.held ? (
            <span className="dchip held" title="Kejadian berulang ditahan lalu dikirim sebagai ringkasan">
              <Layers size={12} /> Digabung ke ringkasan
            </span>
          ) : (
            <>
              {d.ntfy && (
                <span className={`dchip ${d.ntfy === 'ok' ? 'ok' : 'fail'}`} title={d.ntfy}>
                  <Send size={12} /> ntfy {d.ntfy === 'ok' ? '✓' : '✗'}
                </span>
              )}
              {d.push && (
                <span className={`dchip ${d.push === 'ok' ? 'ok' : 'fail'}`} title={d.push}>
                  <BellRing size={12} /> Browser {d.push === 'ok' ? '✓' : '✗'}
                </span>
              )}
              {!d.ntfy && !d.push && <span className="dchip">Hanya tersimpan di aplikasi</span>}
            </>
          )}
          <span className="grow" />
          {a.link && (
            <a href={a.link.replace(/^\//, '')} className="small">
              Lihat di aplikasi
            </a>
          )}
          {summary && (
            <a href={summary} className="small">
              <Printer size={12} /> Ringkasan lokasi
            </a>
          )}
          {a.url && (
            <a href={a.url} target="_blank" rel="noreferrer" className="small">
              <ExternalLink size={12} /> {a.kind === 'usgs' ? 'Halaman USGS' : 'Sumber resmi'}
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

const SCENARIO = [
  ['status', 'Status gunung terdekat naik satu level'],
  ['eruption', 'Letusan — titik di dalam area peringatan resmi'],
  ['vona', 'VONA — abu menyebar searah titik'],
];

export default function AlertsPage() {
  const me = useAsync(() => api.me());
  const health = useAsync(() => api.health());
  const points = useAsync(() => api.points());
  const [list, setList] = useState(null);
  const [error, setError] = useState(null);
  const [more, setMore] = useState(true);
  const [msg, setMsg] = useState(null);
  const [testing, setTesting] = useState(false);
  const [scenario, setScenario] = useState(null);
  const [fKind, setFKind] = useState('all');
  const [fPoint, setFPoint] = useState('');
  const [fSev, setFSev] = useState(1);
  const [seenBefore] = useState(() => Number(storage.get(SEEN_KEY) || 0));
  const reloadMe = me.reload;

  async function load(append = false) {
    try {
      const before = append && list?.length ? list[list.length - 1].created_at : undefined;
      const rows = await api.alerts({ limit: 50, before });
      setList((cur) => (append ? [...(cur || []), ...rows] : rows));
      setMore(rows.length === 50);
      setError(null);
    } catch (e) {
      setError(e);
    }
  }
  useEffect(() => {
    api
      .alerts({ limit: 50 })
      .then((rows) => {
        setList(rows);
        setMore(rows.length === 50);
      })
      .catch(setError);
    // Tandai sudah dibaca saat halaman dibuka (penanda "Baru" tetap tampil untuk kunjungan ini)
    storage.set(SEEN_KEY, Date.now());
    window.dispatchEvent(new Event('gs-alerts-seen'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function simulate(type) {
    try {
      const r = await api.simulate(type);
      setMsg(r.sent ? `${r.sent} peringatan simulasi dikirim ke titik Anda.` : r.note);
      await load();
      storage.set(SEEN_KEY, Date.now());
      return r.sent;
    } catch (e) {
      setMsg(e.message);
      return 0;
    }
  }
  async function runScenario() {
    let sent = 0;
    for (let i = 0; i < SCENARIO.length; i++) {
      setScenario({ step: i + 1, label: SCENARIO[i][1] });
      const n = await simulate(SCENARIO[i][0]);
      if (!n) break; // penyebabnya sudah ditulis simulate(), mis. belum ada titik pantauan
      sent++;
      if (i < SCENARIO.length - 1) await new Promise((r) => setTimeout(r, 4000));
    }
    setScenario(null);
    if (sent === SCENARIO.length) setMsg('Skenario selesai: 3 peringatan SIMULASI dengan prioritas dan alasan berbeda dikirim ke titik Anda.');
  }
  async function test() {
    setTesting(true);
    try {
      const r = await api.testNotify();
      const parts = [r.push && `Browser: ${r.push}`, r.ntfy && `ntfy: ${r.ntfy}`].filter(Boolean);
      setMsg(parts.join(' · ') || 'Tidak ada kanal aktif.');
      me.reload();
      await load();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setTesting(false);
    }
  }

  const anyChannel = me.data?.ntfy || me.data?.pushEnabled;
  const kinds = GROUPS[fKind].kinds;
  const shown = (list || []).filter((a) => (!kinds || kinds.includes(a.kind)) && (!fPoint || String(a.point_id) === fPoint) && (a.severity || 1) >= fSev);
  const days = [];
  for (const a of shown) {
    const label = dayLabel(a.created_at);
    if (!days.length || days[days.length - 1].label !== label) days.push({ label, items: [] });
    days[days.length - 1].items.push(a);
  }
  return (
    <div className="page alerts-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">Sistem peringatan dini</div>
          <h2>Peringatan</h2>
          <p className="muted">
            Server memeriksa data MAGMA secara berkala: status dan radius rekomendasi gunung api, letusan dan VONA (feed CAP resmi), gempa bumi, dan gerakan tanah. Gempa
            terkini M ≥ 4,5 juga diperiksa dari USGS dan diberi label sumbernya sendiri. Kejadian baru
            dicocokkan dengan geofence setiap titik pantauan, diberi <b>prioritas</b> sesuai dampaknya ke titik, lalu dikirim ke kanal di bawah. Letusan berulang dari
            gunung yang sama digabung tiap 3 jam agar tidak membanjiri notifikasi, kecuali situasinya meningkat.
          </p>
        </div>
      </div>

      <div className="alerts-top">
        <Panel
          title="Kanal peringatan"
          icon={BellRing}
          actions={
            <button
              className="btn"
              onClick={test}
              disabled={!anyChannel || testing}
              title={anyChannel ? 'Kirim pesan uji ke semua kanal aktif' : 'Aktifkan minimal satu kanal dulu'}
            >
              {testing ? <LoaderCircle size={15} className="spin" /> : <SendHorizontal size={15} />} Kirim notifikasi uji
            </button>
          }
        >
          <PushChannel me={me} health={health} onChange={reloadMe} setMsg={setMsg} />
          <NtfyChannel me={me} health={health} onChange={reloadMe} setMsg={setMsg} />
          <div className="channel">
            <span className="ch-ico">
              <FlaskConical size={20} />
            </span>
            <div className="grow">
              <b>Simulasi kejadian (demo)</b>
              <div className="small muted">Kirim peringatan berlabel SIMULASI ke titik pantauan Anda sendiri, lewat semua kanal aktif.</div>
              {scenario && (
                <div className="scenario-progress small">
                  <LoaderCircle size={13} className="spin" /> Langkah {scenario.step}/{SCENARIO.length}: {scenario.label}
                </div>
              )}
            </div>
            <div className="btn-row wrap">
              <button className="btn primary" onClick={runScenario} disabled={Boolean(scenario)} title="Status naik → letusan di area resmi → VONA searah titik">
                <PlayCircle size={15} /> Skenario demo lengkap
              </button>
              <button className="btn" onClick={() => simulate('eruption')} disabled={Boolean(scenario)}>
                <Flame size={15} /> Erupsi
              </button>
              <button className="btn" onClick={() => simulate('vona')} disabled={Boolean(scenario)}>
                <Plane size={15} /> VONA
              </button>
              <button className="btn" onClick={() => simulate('earthquake')} disabled={Boolean(scenario)}>
                <QuakeIcon size={15} /> Gempa
              </button>
            </div>
          </div>
          {msg && <div className="callout">{msg}</div>}
        </Panel>
        <MonitorPanel />
      </div>

      <div className="sec-head">
        <h3 className="sec-title">
          <Siren size={16} /> Riwayat peringatan
        </h3>
        <div className="alert-filters" role="group" aria-label="Filter riwayat">
          <select value={fKind} onChange={(e) => setFKind(e.target.value)} aria-label="Jenis">
            {Object.entries(GROUPS).map(([k, g]) => (
              <option key={k} value={k}>
                {g.label}
              </option>
            ))}
          </select>
          <select value={fPoint} onChange={(e) => setFPoint(e.target.value)} aria-label="Titik pantauan">
            <option value="">Semua titik</option>
            {(points.data || []).map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.label}
              </option>
            ))}
          </select>
          <select value={fSev} onChange={(e) => setFSev(Number(e.target.value))} aria-label="Prioritas minimum">
            <option value={1}>Semua prioritas</option>
            <option value={2}>Sedang ke atas</option>
            <option value={3}>Tinggi ke atas</option>
            <option value={4}>Kritis saja</option>
          </select>
        </div>
      </div>
      <div className="sev-legend small muted">
        {[4, 3, 2, 1].map((l) => (
          <SevBadge key={l} level={l} />
        ))}
        <span>Prioritas dihitung dari dampak ke titik Anda (di dalam area resmi/radius larangan, KRB, arah abu, potensi tsunami, jarak), bukan status resmi gunung.</span>
      </div>
      {!list && !error && <Loading />}
      <ErrorBox error={error} onRetry={() => load()} />
      {list && list.length === 0 && <div className="empty-state">Belum ada peringatan. Peringatan muncul saat ada kejadian baru di dalam geofence titik pantauan Anda.</div>}
      {list && list.length > 0 && shown.length === 0 && <div className="empty-note">Tidak ada peringatan yang cocok dengan filter.</div>}
      {days.map((g) => (
        <section key={g.label} className="alert-day">
          <h4 className="day-label">{g.label}</h4>
          <div className="cards">
            {g.items.map((a) => (
              <AlertCard key={a.id} a={a} isNew={a.created_at > seenBefore} />
            ))}
          </div>
        </section>
      ))}
      {list && more && (
        <button className="btn load-more" onClick={() => load(true)}>
          Muat lebih banyak
        </button>
      )}
    </div>
  );
}
