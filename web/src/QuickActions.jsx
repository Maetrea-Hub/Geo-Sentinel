// "Langkah cepat" di Dashboard: aksi yang langsung dijalankan saat ditekan, hasilnya tampil di kartu.
import { useState } from 'react';
import { Crosshair, MapPinPlus, ListChecks, Share2, LoaderCircle, TriangleAlert, Undo2, BellRing } from 'lucide-react';
import { api, km, fmtTime } from './api';
import { getPosition, distanceKm } from './geo';
import { officialReasons, doubts, isStaleAnalysis as isStale } from './official';

const titleCase = (t) =>
  String(t || '')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
const place = (a) => [a.point.regency, a.point.province].filter(Boolean).map(titleCase).join(', ') || 'Wilayah tidak diketahui';
const SAME_PLACE_KM = 0.2;
const GEOFENCE_KM = 25;

/** Lokasi dari laptop/IP bisa meleset jauh: beri tahu pengguna bila akurasinya buruk. */
const accuracyNote = (m) => (m > 1000 ? `Lokasi dari perangkat ini hanya akurat ±${km(Math.round(m / 100) / 10)}; periksa titiknya di peta.` : null);

/** Teks ringkas untuk grup warga. Semua isi dari data resmi yang sudah tampil di Dashboard. */
function shareText(o) {
  const t = new Date(o.meta.fetchedAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' });
  const high = o.elevated.filter((v) => v.status >= 3);
  const er = o.eruptions24h;
  const q = o.latest?.earthquake;
  return [
    'KONDISI BAHAYA GEOLOGI INDONESIA',
    `Data per ${t} WIB${o.meta.stale ? ' (DATA LAMA, belum dapat diperbarui)' : ''}`,
    '',
    high.length ? `Gunung api Level III ke atas (${high.length}):` : 'Tidak ada gunung api Level III ke atas.',
    ...high.map((v) => `• ${v.name}: ${v.statusLabel}${v.radiusKm ? `, radius rekomendasi ${km(v.radiusKm)}` : ''}`),
    high.length ? 'Larangan bisa lebih jauh di arah tertentu (sektoral). Baca rekomendasi lengkap di magma.esdm.go.id' : null,
    '',
    `Letusan 24 jam terakhir: ${er.count ? `${er.atLeast ? 'sedikitnya ' : ''}${er.count} laporan (${er.volcanoes.join(', ')})` : 'tidak ada laporan'}`,
    q ? `Gempa terakhir yang dikaji PVMBG: M${String(q.magnitude).replace('.', ',')}, ${q.nearestCity || q.location}, ${q.time} ${q.timeZone || ''}`.trim() : null,
    '',
    'Sumber: MAGMA Indonesia, PVMBG. Ini bukan peringatan resmi; ikuti arahan PVMBG dan BPBD setempat.',
    window.location.protocol === 'https:' ? `Cek lokasi Anda: ${window.location.origin}` : null, // jangan bagikan alamat localhost
  ]
    .filter((x) => x !== null)
    .join('\n');
}

function ActionCard({ icon: Icon, title, text, st, onRun, children }) {
  const running = st.s === 'run';
  return (
    <div className={`quick-card ${st.s}`}>
      <button type="button" className="quick-run" onClick={onRun} disabled={running}>
        <span className="quick-title">{title}</span>
        <span className="small">{text}</span>
        {running ? <LoaderCircle size={38} className="quick-ico spin" /> : <Icon size={40} className="quick-ico" />}
      </button>
      <div className="quick-result" aria-live="polite">
        {running && <p className="muted">{st.note}</p>}
        {st.s === 'err' && (
          <p className="quick-err">
            <TriangleAlert size={13} /> <span>{st.note}</span>
          </p>
        )}
        {st.s === 'done' && children}
      </div>
    </div>
  );
}

const IDLE = { s: 'idle' };
const GPS_HINT = 'Anda juga bisa mengetuk titik di peta.';

export default function QuickActions({ overview, onPick, onPointsChanged }) {
  const [an, setAn] = useState(IDLE);
  const [mon, setMon] = useState(IDLE);
  const [chk, setChk] = useState(IDLE);
  const [shr, setShr] = useState(IDLE);

  async function locate(set) {
    set({ s: 'run', note: 'Mencari lokasi Anda…' });
    try {
      return await getPosition();
    } catch (e) {
      set({ s: 'err', note: `${e.message} ${GPS_HINT}` });
      return null;
    }
  }

  async function analyzeHere() {
    const p = await locate(setAn);
    if (!p) return;
    setAn({ s: 'run', note: 'Menganalisis bahaya di lokasi Anda…' });
    const a = await onPick(p.lat, p.lng);
    setAn(a ? { s: 'done', a, acc: accuracyNote(p.accuracy) } : { s: 'err', note: 'Analisis gagal. Rinciannya ada di panel "Analisis lokasi".' });
  }

  async function monitorHere() {
    const p = await locate(setMon);
    if (!p) return;
    setMon({ s: 'run', note: 'Menyimpan titik pantauan…' });
    try {
      const points = await api.points();
      const near = points.find((x) => distanceKm(x.lat, x.lng, p.lat, p.lng) <= SAME_PLACE_KM);
      const me = await api.me().catch(() => null);
      const noChannel = me ? !me.ntfy && !me.pushEnabled : false;
      if (near) return setMon({ s: 'done', label: near.label, existed: true, noChannel });
      const names = new Set(points.map((x) => x.label));
      let label = 'Lokasi saya';
      for (let i = 2; names.has(label); i++) label = `Lokasi saya ${i}`;
      const saved = await api.addPoint({ label, lat: p.lat, lng: p.lng, radius_km: GEOFENCE_KM });
      onPointsChanged?.();
      setMon({ s: 'done', id: saved.id, label, noChannel, acc: accuracyNote(p.accuracy) });
    } catch (e) {
      setMon({ s: 'err', note: e.message });
    }
  }
  async function undoMonitor() {
    const { id, label } = mon;
    setMon({ s: 'run', note: 'Membatalkan…' });
    try {
      await api.deletePoint(id);
      onPointsChanged?.();
      setMon({ s: 'done', undone: true, label });
    } catch (e) {
      setMon({ s: 'err', note: `Titik "${label}" belum terhapus: ${e.message}` });
    }
  }

  async function checkPoints() {
    setChk({ s: 'run', note: 'Mengambil daftar titik…' });
    try {
      const points = await api.points();
      if (!points.length) return setChk({ s: 'done', rows: [] });
      const rows = [];
      const queue = [...points];
      setChk({ s: 'run', note: `Memeriksa 0/${points.length} titik…` });
      const worker = async () => {
        for (let p = queue.shift(); p; p = queue.shift()) {
          try {
            const a = await api.analyze(p.lat, p.lng);
            const reasons = officialReasons(a);
            const unsure = doubts(a);
            rows.push({ p, reasons, unsure, stale: isStale(a), v: a.nearbyVolcanoes?.[0], rank: reasons.length ? 0 : unsure.length ? 1 : 2 });
          } catch (e) {
            rows.push({ p, reasons: [], unsure: [], failed: e.message, rank: 1 });
          }
          setChk({ s: 'run', note: `Memeriksa ${rows.length}/${points.length} titik…` });
        }
      };
      await Promise.all([worker(), worker()]);
      rows.sort((x, y) => x.rank - y.rank || x.p.label.localeCompare(y.p.label));
      setChk({ s: 'done', rows, at: new Date(), offline: !navigator.onLine });
    } catch (e) {
      setChk({ s: 'err', note: e.message });
    }
  }

  async function share() {
    setShr({ s: 'run', note: 'Menyusun teks…' });
    let text;
    try {
      text = shareText(overview || (await api.overview()));
    } catch (e) {
      return setShr({ s: 'err', note: e.message });
    }
    // Di HP: menu berbagi bawaan. Di komputer: langsung salin, lebih praktis untuk ditempel.
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ text });
        return setShr({ s: 'done', how: 'shared' });
      } catch (e) {
        if (e.name === 'AbortError') return setShr(IDLE); // pengguna menutup menu berbagi
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setShr({ s: 'done', how: 'copied', text });
    } catch {
      setShr({ s: 'done', how: 'manual', text });
    }
  }

  const rows = chk.rows || [];
  const attention = rows.filter((r) => r.rank === 0).length;
  const unknown = rows.filter((r) => r.rank === 1).length;
  const nearest = an.a?.nearbyVolcanoes?.[0];
  const anReasons = an.a ? officialReasons(an.a) : [];
  const anDoubts = an.a ? doubts(an.a) : [];

  return (
    <div className="quick">
      <h3>Langkah cepat</h3>
      <div className="muted small">Sekali tekan, langsung dijalankan</div>

      <ActionCard icon={Crosshair} title="Analisis lokasi saya" text="Ambil lokasi perangkat, lalu periksa zona bahaya dan gunung api terdekat." st={an} onRun={analyzeHere}>
        {an.a && (
          <>
            <p>
              <b>{place(an.a)}</b>
              {nearest ? ` · ${nearest.name} (${nearest.statusLabel}) ${km(nearest.distanceKm)}` : ' · tidak ada gunung api aktif dalam 100 km'}
            </p>
            {anReasons.length > 0 && (
              <p className="quick-err">
                <TriangleAlert size={13} /> <span>Titik ini {anReasons.join('; ')}.</span>
              </p>
            )}
            {anDoubts.length > 0 && <p className="quick-warn">Belum bisa dipastikan: {anDoubts.join('; ')}.</p>}
            {an.acc && <p className="muted">{an.acc}</p>}
            <p className="muted">Hasil lengkap ada di panel "Analisis lokasi".</p>
          </>
        )}
      </ActionCard>

      <ActionCard
        icon={MapPinPlus}
        title="Pantau lokasi saya"
        text={`Simpan lokasi perangkat sebagai titik pantauan dengan geofence ${GEOFENCE_KM} km.`}
        st={mon}
        onRun={monitorHere}
      >
        {mon.undone ? (
          <p>Dibatalkan. "{mon.label}" tidak lagi dipantau.</p>
        ) : (
          <>
            <p>
              {mon.existed ? (
                <>
                  Lokasi ini sudah dipantau sebagai <b>"{mon.label}"</b>.
                </>
              ) : (
                <>
                  Dipantau sebagai <b>"{mon.label}"</b>.
                </>
              )}
            </p>
            {mon.acc && <p className="muted">{mon.acc}</p>}
            {mon.noChannel && (
              <p className="quick-warn">
                Peringatan belum bisa dikirim.{' '}
                <a href="#/peringatan">
                  <BellRing size={12} /> Aktifkan notifikasi
                </a>
              </p>
            )}
            {mon.id && (
              <button type="button" className="btn sm" onClick={undoMonitor}>
                <Undo2 size={13} /> Batalkan
              </button>
            )}
          </>
        )}
      </ActionCard>

      <ActionCard
        icon={ListChecks}
        title="Periksa semua titik saya"
        text="Cocokkan semua titik pantauan dengan larangan dan peringatan resmi saat ini."
        st={chk}
        onRun={checkPoints}
      >
        {rows.length === 0 ? (
          <>
            <p>Belum ada titik pantauan.</p>
            <button type="button" className="btn sm" onClick={monitorHere}>
              <MapPinPlus size={13} /> Pantau lokasi saya sekarang
            </button>
          </>
        ) : (
          <>
            <p>
              <b>
                {attention
                  ? `${attention} dari ${rows.length} titik perlu perhatian`
                  : unknown
                    ? `${unknown} dari ${rows.length} titik belum bisa dipastikan`
                    : `${rows.length} titik tidak berada di area larangan atau peringatan resmi saat ini`}
              </b>
            </p>
            <ul className="quick-list">
              {rows.map((r) => (
                <li key={r.p.id}>
                  <button type="button" className={`rank${r.rank}`} onClick={() => onPick(r.p.lat, r.p.lng)} title="Buka di peta">
                    <i aria-hidden />
                    <span>
                      <b>{r.p.label}</b>
                      <small>
                        {r.failed
                          ? `Gagal diperiksa: ${r.failed}`
                          : r.reasons.length
                            ? r.reasons.join('; ')
                            : r.unsure.length
                              ? `Belum bisa dipastikan: ${r.unsure.join('; ')}`
                              : 'Tidak di area larangan atau peringatan resmi'}
                        {r.reasons.length > 0 && r.unsure.length > 0 && ` · belum bisa dipastikan: ${r.unsure.join('; ')}`}
                        {r.v && ` · ${r.v.name} (${r.v.statusLabel}) ${km(r.v.distanceKm)}`}
                        {r.stale && ' · data lama'}
                      </small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="muted">
              Diperiksa {fmtTime(chk.at)}
              {chk.offline ? ' dari data tersimpan (luring)' : ''} · Sumber: MAGMA Indonesia, PVMBG
            </p>
          </>
        )}
      </ActionCard>

      <ActionCard icon={Share2} title="Bagikan kondisi terkini" text="Susun ringkasan status gunung api dan letusan untuk grup warga." st={shr} onRun={share}>
        <p>
          {
            {
              shared: 'Teks dikirim ke aplikasi pilihan Anda.',
              copied: 'Teks disalin. Tempel di grup warga atau aplikasi pesan Anda.',
              manual: 'Browser tidak mengizinkan penyalinan otomatis. Salin teks ini:',
            }[shr.how]
          }
        </p>
        {shr.how !== 'shared' && <textarea className="quick-text" readOnly rows={5} value={shr.text} onFocus={(e) => e.target.select()} aria-label="Teks kondisi terkini" />}
      </ActionCard>
    </div>
  );
}
