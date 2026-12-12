import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X, ExternalLink, LoaderCircle, Cctv, ImageOff, RefreshCw } from 'lucide-react';
import { fmtTime, fmtAgo } from './api';

/** Tangkapan lebih dari 6 jam ditandai "gambar lama" agar tidak terkesan kondisi terkini (Ketentuan Teknis §8.4). */
export const STALE_FRAME_MS = 6 * 3600_000;
export const isStaleFrame = (t) => !t || Date.now() - new Date(t).getTime() > STALE_FRAME_MS;
/** Urutkan kamera: gambar terbaru dulu. */
export const byFreshness = (a, b) => (isStaleFrame(a.time) - isStaleFrame(b.time)) || String(b.time).localeCompare(String(a.time));

/**
 * Penampil CCTV layar penuh dengan geser kiri/kanan.
 * items: [{ id, src, title, subtitle, tag, time }]
 * Navigasi: tombol panah, keyboard ←/→/Esc, geser (swipe) di layar sentuh, dan thumbnail.
 */
export default function Lightbox({ items, index, onIndex, onClose }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [bust, setBust] = useState(0);
  const start = useRef(null);
  const thumbs = useRef(null);
  const item = items[index];
  const n = items.length;
  const go = (d) => onIndex((index + d + n) % n);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
    thumbs.current?.querySelector(`[data-i="${index}"]`)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [index, bust]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  });

  if (!item) return null;
  const src = bust ? `${item.src}${item.src.includes('?') ? '&' : '?'}r=${bust}` : item.src;

  return createPortal(
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={`CCTV ${item.title}`} onClick={onClose}>
      <div className="lb-inner" onClick={(e) => e.stopPropagation()}>
        <header className="lb-head">
          <div className="lb-title">
            <span className="lb-ico">
              <Cctv size={18} />
            </span>
            <div>
              <b>{item.title}</b>
              <div className="small muted">
                {item.subtitle}
                {item.time && (
                  <>
                    {' '}
                    · tangkapan {fmtTime(item.time)} ({fmtAgo(item.time)})
                  </>
                )}
              </div>
            </div>
          </div>
          <div className="lb-actions">
            <span className="lb-count">
              {index + 1} / {n}
            </span>
            <button className="icon-btn" onClick={() => setBust(Date.now())} title="Muat ulang gambar" aria-label="Muat ulang gambar">
              <RefreshCw size={16} />
            </button>
            <a className="icon-btn" href={item.src} target="_blank" rel="noreferrer" title="Buka gambar asli" aria-label="Buka gambar asli">
              <ExternalLink size={16} />
            </a>
            <button className="icon-btn" onClick={onClose} title="Tutup (Esc)" aria-label="Tutup">
              <X size={18} />
            </button>
          </div>
        </header>

        <div
          className="lb-stage"
          onPointerDown={(e) => (start.current = e.clientX)}
          onPointerUp={(e) => {
            if (start.current == null) return;
            const dx = e.clientX - start.current;
            start.current = null;
            if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
          }}
        >
          {!loaded && !failed && (
            <div className="lb-loading">
              <LoaderCircle size={28} className="spin" />
            </div>
          )}
          {failed ? (
            <div className="lb-loading">
              <ImageOff size={30} />
              <div className="small">Gambar sedang tidak tersedia dari sumber</div>
            </div>
          ) : (
            <img key={src} src={src} alt={`${item.title} ${item.subtitle || ''}`} draggable={false} onLoad={() => setLoaded(true)} onError={() => setFailed(true)} className={loaded ? 'in' : ''} />
          )}
          {item.tag && <span className="lb-tag">{item.tag}</span>}
          {isStaleFrame(item.time) && <span className="lb-stale">Gambar lama · {item.time ? fmtAgo(item.time) : 'waktu tidak diketahui'}</span>}
          {n > 1 && (
            <>
              <button className="lb-nav prev" onClick={() => go(-1)} aria-label="CCTV sebelumnya">
                <ChevronLeft size={26} />
              </button>
              <button className="lb-nav next" onClick={() => go(1)} aria-label="CCTV berikutnya">
                <ChevronRight size={26} />
              </button>
            </>
          )}
        </div>

        {n > 1 && (
          <div className="lb-thumbs" ref={thumbs}>
            {items.map((it, i) => (
              <button key={it.id} data-i={i} className={`lb-thumb ${i === index ? 'on' : ''}`} onClick={() => onIndex(i)} aria-label={`Tampilkan ${it.title}`}>
                <img src={it.src} alt="" loading="lazy" />
                <span>{it.title}</span>
              </button>
            ))}
          </div>
        )}
        <div className="lb-foot small muted">
          Sumber: MAGMA Indonesia, PVMBG · gambar tangkapan terakhir kamera pemantauan (bukan siaran video langsung) · geser atau tekan ← → untuk berpindah kamera
        </div>
      </div>
    </div>,
    document.body
  );
}

const RETRY_MS = 20_000;

/** Kartu CCTV yang dapat diklik untuk membuka Lightbox. */
export function CamCard({ cam, onOpen }) {
  const stale = isStaleFrame(cam.time);
  // Sumber gambar kadang butuh puluhan detik: beri keterangan, lalu coba sekali lagi (server menyimpan hasilnya)
  const [img, setImg] = useState({ src: cam.src, state: 'loading', tries: 0 });
  if (img.src !== cam.src) setImg({ src: cam.src, state: 'loading', tries: 0 });
  useEffect(() => {
    if (img.state !== 'failed' || img.tries > 0) return undefined;
    const t = setTimeout(() => setImg((s) => ({ ...s, state: 'loading', tries: s.tries + 1 })), RETRY_MS);
    return () => clearTimeout(t);
  }, [img]);
  return (
    <button className={`cam ${stale ? 'is-stale' : ''}`} onClick={onOpen} aria-label={`Perbesar CCTV ${cam.title}`}>
      <figcaption>
        <span>{cam.title}</span>
        <span className="cam-tag">{cam.tag}</span>
      </figcaption>
      <div className="cam-img">
        {img.state !== 'failed' && (
          <img
            src={img.tries ? `${img.src}?r=${img.tries}` : img.src}
            alt={`Kamera ${cam.title}`}
            loading="lazy"
            onLoad={() => setImg((s) => ({ ...s, state: 'ok' }))}
            onError={() => setImg((s) => ({ ...s, state: 'failed' }))}
          />
        )}
        {img.state !== 'ok' && <span className="cam-wait">{img.state === 'failed' ? 'Gambar belum bisa dimuat dari sumber' : 'Memuat gambar…'}</span>}
        <span className="cam-zoom">Perbesar</span>
        {stale && <span className="cam-stale">Gambar lama</span>}
      </div>
      <div className="cam-time">
        <span className={stale ? 'stale-dot' : 'live-dot'} /> {cam.time ? `${fmtTime(cam.time)} · ${fmtAgo(cam.time)}` : '-'}
      </div>
    </button>
  );
}
