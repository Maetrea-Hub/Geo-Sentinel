// Lapisan bahasa awam: penjelas istilah di dalam teks resmi + kartu "Apa artinya bagi saya?".
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Lightbulb, BookOpen } from 'lucide-react';
import { GLOSSARY_RE, GLOSSARY_SOURCE, entryFor, mmiMax, mmiLabel, MMI_SCALE } from './glossary';
import { km } from './api';

/** Satu istilah bertanda: popover saat diarahkan (mouse), difokus (keyboard), atau diketuk (layar sentuh). */
function Term({ children, entry }) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null); // { x, y, above }
  const [pinned, setPinned] = useState(false);
  const show = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const w = Math.min(300, window.innerWidth - 16);
    const x = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
    const above = r.bottom + 190 > window.innerHeight && r.top > 200;
    setPos({ x, y: above ? r.top - 6 : r.bottom + 6, above, w });
  };
  const hide = () => {
    setPos(null);
    setPinned(false);
  };
  useEffect(() => {
    if (!pos) return undefined;
    const onKey = (e) => e.key === 'Escape' && hide();
    const onDown = (e) => !ref.current?.contains(e.target) && !e.target.closest?.('.term-pop') && hide();
    const onScroll = () => hide();
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [pos]);
  const src = GLOSSARY_SOURCE[entry.src];
  return (
    <>
      <button
        ref={ref}
        type="button"
        className="term"
        aria-expanded={Boolean(pos)}
        aria-label={`${children}: lihat penjelasan`}
        onPointerEnter={(e) => e.pointerType === 'mouse' && show()}
        onPointerLeave={(e) => e.pointerType === 'mouse' && !pinned && hide()}
        onFocus={show}
        onBlur={() => !pinned && hide()}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (pinned) hide();
          else {
            show();
            setPinned(true);
          }
        }}
      >
        {children}
      </button>
      {pos &&
        createPortal(
          <span className={`term-pop ${pos.above ? 'above' : ''}`} role="tooltip" style={{ left: pos.x, top: pos.y, width: pos.w }}>
            <b>{entry.term}</b>
            <span className="term-text">{entry.text}</span>
            <span className="term-src">
              <BookOpen size={11} />{' '}
              {src.url ? (
                <a href={src.url} target="_blank" rel="noreferrer">
                  {src.label}
                </a>
              ) : (
                src.label
              )}
            </span>
          </span>,
          document.body,
        )}
    </>
  );
}

/**
 * Teks resmi dengan istilah yang dijelaskan. Isi teks tidak diubah; tiap istilah ditandai sekali saja
 * (kemunculan pertama) agar tetap mudah dibaca.
 */
export function ExplainText({ text, className }) {
  if (!text) return null;
  const s = String(text);
  const out = [];
  const seen = new Set();
  let last = 0;
  for (const m of s.matchAll(GLOSSARY_RE)) {
    const e = entryFor(m[0]);
    if (!e || seen.has(e.term)) continue;
    seen.add(e.term);
    if (m.index > last) out.push(s.slice(last, m.index));
    out.push(
      <Term key={m.index} entry={e}>
        {m[0]}
      </Term>,
    );
    last = m.index + m[0].length;
  }
  out.push(s.slice(last));
  return <span className={className}>{out}</span>;
}

/** Ringkasan arti level resmi (diparafrase dari halaman Tingkat Aktivitas MAGMA, Permen ESDM 15/2011). */
const LEVEL_MEANING = {
  1: 'Pada Level I (Normal), masyarakat dapat beraktivitas seperti biasa; pada gunung tertentu ada ancaman gas di sekitar kawah.',
  2: 'Pada Level II (Waspada), masyarakat tetap beraktivitas dengan meningkatkan kewaspadaan dan tidak mendekati kawah.',
  3: 'Pada Level III (Siaga), masyarakat tidak beraktivitas di wilayah yang terancam dan mulai bersiap mengungsi sambil menunggu perintah pemerintah daerah.',
  4: 'Pada Level IV (Awas), masyarakat di wilayah terancam segera mengungsi berdasarkan perintah pemerintah daerah setempat.',
};
const field = (fields, label) => fields?.find((f) => f.label === label) || null;
const titleCase = (t) =>
  String(t || '')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
/** Teks atribut peta resmi kadang terpotong di sumber; beri elipsis dan arahkan ke teks lengkap. */
const clip = (t) => {
  if (!t) return '';
  const x = String(t).trim();
  return /[.!?)]$/.test(x) ? x : `${x.replace(/\s+\S*$/, '')}… (teks lengkap di rekomendasi resmi pada halaman gunung)`;
};

/** Bagian resmi yang gagal diperiksa untuk titik ini (mis. server peta tidak menjawab). Kosong = semua terperiksa. */
export function uncheckedParts(a) {
  const c = a.meta?.checks;
  if (!c) return [];
  return [!c.recommendation && 'zona rekomendasi resmi', (c.cap === 'failed' || c.cap === 'partial') && 'area peringatan resmi (CAP)'].filter(Boolean);
}

/**
 * Gunung yang larangan arah tertentu/aliran sungainya menjangkau jarak titik ini, padahal titik di luar lingkaran radius.
 * Arah tidak ditafsirkan otomatis dan peta zona resmi tidak memuat semua gunung, jadi pengguna diarahkan ke teks resmi.
 */
export function sectorReach(a) {
  return (a.nearbyVolcanoes || []).filter((v) => v.sectorKm);
}

/** Kalimat-kalimat sederhana dari hasil analisis titik (api.analyze). Tidak menafsirkan ulang status resmi. */
export function meaningSentences(a, { recBelow = false } = {}) {
  const out = [];
  const v = a.nearbyVolcanoes?.[0];
  if (v) {
    const r = v.radii?.[0]?.km;
    out.push({
      key: 'v',
      level: v.insideRadius ? 3 : v.status >= 3 ? 2 : 1,
      body: (
        <>
          Gunung api aktif terdekat adalah <b>{v.name}</b>, berstatus <b>{v.statusLabel}</b>, berjarak <b>{km(v.distanceKm)}</b> dari titik ini (titik berada di sisi {v.direction}{' '}
          gunung). {LEVEL_MEANING[v.status]}{' '}
          {r ? (
            v.insideRadius ? (
              <>
                Titik ini <b>berada di dalam radius larangan resmi {km(r)}</b>, jadi jangan beraktivitas di sini.
              </>
            ) : (
              <>
                Titik ini berada <b>{km(v.marginKm)} di luar</b> radius larangan resmi {km(r)}.
              </>
            )
          ) : (
            'Radius larangan tidak tercantum sebagai angka; baca rekomendasi resmi di halaman gunung.'
          )}
        </>
      ),
    });
  } else {
    out.push({
      key: 'v',
      level: 0,
      body: 'Tidak ada gunung api aktif dalam radius 100 km dari titik ini.',
    });
  }
  const rec = a.officialZones?.recommendation?.fields;
  if (rec) {
    out.push({
      key: 'rec',
      level: 3,
      body: (
        <>
          Titik ini masuk <b>zona rekomendasi resmi G. {titleCase(field(rec, 'Gunung api')?.value)}</b>, yaitu wilayah yang diminta untuk tidak dimasuki saat ini.{' '}
          {recBelow ? 'Lihat rekomendasi resmi lengkap di bawah.' : clip(field(rec, 'Rekomendasi')?.value)}
        </>
      ),
    });
  }
  if (a.activeCap?.length) {
    out.push({
      key: 'cap',
      level: 3,
      body: (
        <>
          Saat ini ada <b>peringatan resmi aktif</b> yang areanya mencakup titik ini: {a.activeCap[0].headline}.
        </>
      ),
    });
  }
  for (const s of sectorReach(a)) {
    out.push({
      key: `sek-${s.code}`,
      level: 2,
      body: (
        <>
          <b>Belum bisa dipastikan:</b> rekomendasi resmi G. {s.name} juga menyebut jarak sampai {km(s.sectorKm)} ke arah atau aliran sungai tertentu, dan titik ini {km(s.distanceKm)} dari
          puncak di sisi {s.direction}. Cocokkan arahnya dengan teks resmi: {[...new Set(s.sectors.map((x) => x.quote))].map((q) => `“${q}”`).join(' ')}{' '}
          <a href={`#/gunung/${s.code}`}>Baca rekomendasi lengkap</a>
        </>
      ),
    });
  }
  const unchecked = uncheckedParts(a);
  if (unchecked.length) {
    out.push({
      key: 'unk',
      level: 2,
      body: (
        <>
          <b>Belum bisa diperiksa saat ini:</b> {unchecked.join(' dan ')}. Jangan anggap titik ini berada di luar area tersebut; coba lagi sebentar atau lihat magma.esdm.go.id.
        </>
      ),
    });
  }
  const h = a.hazards || {};
  if (h.volcano) {
    out.push({
      key: 'krb',
      level: h.volcano.level >= 2 ? 2 : 1,
      body: (
        <>
          Titik ini termasuk <b>{h.volcano.zone}</b> {titleCase(h.volcano.volcanoName)}. Ini peta bahaya jangka panjang: wilayah yang berpotensi terdampak bila gunung meletus,
          bukan tanda bahaya saat ini.
        </>
      ),
    });
  }
  const gm = h.groundMovement?.susceptibility;
  const fc = field(a.officialZones?.forecast?.fields, 'Prakiraan potensi gerakan tanah');
  if (gm || fc) {
    out.push({
      key: 'gm',
      level: /tinggi/i.test(`${gm} ${fc?.value}`) ? 2 : 1,
      body: (
        <>
          {gm && (
            <>
              Kerentanan gerakan tanah (longsor) di titik ini <b>{String(gm).toLowerCase()}</b>.{' '}
            </>
          )}
          {fc && (
            <>
              Prakiraan PVMBG untuk bulan ini: potensi <b>{String(fc.value).toLowerCase()}</b>.{' '}
            </>
          )}
          Waspadai lereng curam dan retakan tanah saat hujan lebat.
        </>
      ),
    });
  }
  const q = a.nearbyEarthquakes?.[0];
  if (q) {
    const mmi = mmiMax(q.mmi);
    out.push({
      key: 'eq',
      level: q.tsunamiPotential ? 2 : 1,
      body: (
        <>
          Gempa terdekat dalam arsip kajian PVMBG: <b>M{q.magnitude}</b> pada {q.time} {q.timeZone}, sekitar {km(q.distanceKm)} dari sini
          {mmi ? (
            <>
              , dirasakan hingga <b>{mmiLabel(mmi)}</b> ({MMI_SCALE[mmi]})
            </>
          ) : null}
          {q.tsunamiPotential ? ' — dinyatakan berpotensi tsunami.' : '.'}
        </>
      ),
    });
  }
  return out;
}

export function MeaningCard({ a }) {
  const items = meaningSentences(a);
  return (
    <section className="meaning-card" aria-label="Apa artinya bagi saya">
      <div className="meaning-head">
        <Lightbulb size={16} /> Apa artinya bagi saya?
      </div>
      <ul>
        {items.map((it) => (
          <li key={it.key} className={`lv${it.level}`}>
            {it.body}
          </li>
        ))}
      </ul>
      <div className="meaning-foot">Ringkasan dari data resmi MAGMA Indonesia (PVMBG). Selalu ikuti arahan resmi PVMBG dan BPBD setempat.</div>
    </section>
  );
}
