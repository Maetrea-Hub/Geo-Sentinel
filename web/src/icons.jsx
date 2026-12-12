// Ikon bahaya deskriptif (SVG buatan sendiri) + HTML penanda peta.
// Ikon UI umum memakai lucide-react (ISC).

export const STATUS_COLOR = { 1: '#2fae4e', 2: '#f2c200', 3: '#f08a24', 4: '#e5383b' };
export const HAZARD_COLOR = {
  earthquake: '#9887ef',
  tsunami: '#338ced',
  ground: '#c98b4b',
  point: '#f26a1b',
};

/**
 * Warna identitas jenis bahaya bila keempatnya tampil berdampingan. Sekeluarga dengan warna di peta, tetapi digeser agar
 * semua pasangannya tetap berbeda, termasuk bagi buta warna merah-hijau. Bukan tingkat bahaya: tingkat memakai DANGER.
 */
export const HAZARD_IDENTITY = { volcano: '#d4501c', ground: '#be9646', earthquake: '#a482f8', tsunami: '#2580c1' };

/** Gunung api: lereng cekung, lava dari kawah, dan kolom abu (kolom abu muncul untuk Level ≥ II). */
export function VolcanoIcon({ size = 18, color = 'currentColor', plume = true, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...rest}>
      {plume && (
        <path d="M10.9 9.2c.1-1.3-.5-1.7-1.5-2a2.2 2.2 0 0 1 .1-4.2 3 3 0 0 1 5.4-.7 2.5 2.5 0 0 1 .5 4.9c-1.3.2-2.2.7-2.2 2z" fill={color} fillOpacity="0.5" stroke="none" />
      )}
      <path d="M1.6 21.4c3.4-1 5.2-3.5 6.8-6.9l1.5-3.3h4.2l1.5 3.3c1.6 3.4 3.4 5.9 6.8 6.9z" fill={color} fillOpacity="0.2" />
      <path d="M9.9 11.2h4.2l1.2 2.7c-.1 1.3-1.4 1.3-1.6.1-.2 2.4-.6 4.2-1.6 4.2s-1.2-1.6-1.4-3.2c-.4 1-1.7.8-1.9-.6z" fill={color} stroke="none" />
    </svg>
  );
}

/** Gempa bumi: rekaman seismogram di atas tanah yang retak dan bergeser. */
export function QuakeIcon({ size = 18, color = 'currentColor', ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...rest}>
      <path d="M1.6 9h3.6l1.9-3.4 2.5 6.8 2.9-10.2 2.7 9.4 1.9-4.2 1 1.6h4.3" strokeWidth="1.8" />
      <path d="M2.8 15.2h8.4l-2 2.4 2.7 1.3-1.7 3H2.8a1.2 1.2 0 0 1-1.2-1.2v-4.3a1.2 1.2 0 0 1 1.2-1.2z" fill={color} stroke="none" />
      <path d="M13.6 16.4h7.6a1.2 1.2 0 0 1 1.2 1.2v3.1a1.2 1.2 0 0 1-1.2 1.2h-9.1l1.8-3.3-2.8-1.2z" fill={color} fillOpacity="0.5" stroke="none" />
    </svg>
  );
}

/** Warna dan ikon gempa dari USGS: lencana bundar, sengaja berbeda dari pin kajian gempa PVMBG. */
export const USGS_COLOR = '#4fd1c5';
export function UsgsIcon({ size = 18, color = USGS_COLOR, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" aria-hidden {...rest}>
      <circle cx="12" cy="12" r="9.6" />
      <path d="M5.6 12.4h2.2l1.5-3.6 2 6.6 1.9-8.4 1.8 7.2 1.2-1.8h2.2" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Tsunami: gelombang besar yang menggulung di atas permukaan laut. */
export function TsunamiIcon({ size = 18, color = 'currentColor', ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...rest}>
      <path d="M1.6 18.2c3.9-.5 5.5-3.7 7-7.6C10.4 5.8 12.9 2.6 17 2.6c3.1 0 5.3 2 5.5 4.9-1.6-1.1-3.4-1-4.6.2-1.9 1.8-1.5 5.3.6 7.7.9 1.1 2.1 2 3.9 2.8z" fill={color} fillOpacity="0.2" />
      <path d="M10.3 7.3C11.9 4.3 14 2.6 17 2.6c3.1 0 5.3 2 5.5 4.9-1.6-1.1-3.4-1-4.6.2-.6.6-1 1.4-1.1 2.2-.9-1.2-2.3-1-2.7.5-.4-1.6-1.9-2.5-3.8-3.1z" fill={color} strokeWidth="1" />
      <path d="M1.6 21.6c1.7 0 1.7-.9 3.5-.9s1.7.9 3.5.9 1.7-.9 3.4-.9 1.7.9 3.5.9 1.7-.9 3.5-.9 1.7.9 3.4.9" strokeWidth="1.4" strokeOpacity="0.6" />
      <circle cx="21.4" cy="11" r="1" fill={color} stroke="none" />
    </svg>
  );
}

/** Gerakan tanah: lereng dengan bekas longsoran cekung dan bongkah batu yang menggelinding. */
export function LandslideIcon({ size = 18, color = 'currentColor', ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...rest}>
      <path d="M2 21.4V4.2c0-1 1.1-1.6 1.9-1 2 1.5 2.1 3.7 2.6 5.8.6 2.4 2 3.7 4.4 4.5 2.7.9 4.1 2.3 5.3 4.3 1 1.7 2.6 3.1 5.8 3.6z" fill={color} fillOpacity="0.2" />
      <path d="m11.6 6.3 2.7-.5 1.8 1.9-.5 2.6-2.5 1-2.2-1.6z" fill={color} stroke="none" />
      <path d="m17.6 12.1 2.1.1 1 1.8-1.1 1.8-2.2-.1-.9-1.9z" fill={color} stroke="none" />
      <circle cx="9.4" cy="4.4" r="1.1" fill={color} stroke="none" />
      <path d="M12.6 2.6l1.3 1.2M17.9 8.2l1.2 1.4" strokeWidth="1" strokeOpacity="0.6" />
    </svg>
  );
}

/** Geofence: titik dengan lingkar pantau. */
export function GeofenceIcon({ size = 18, color = 'currentColor', ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...rest}>
      <circle cx="12" cy="12" r="9" strokeDasharray="3 3" />
      <path d="M12 16s-3.2-3-3.2-5.4a3.2 3.2 0 0 1 6.4 0C15.2 13 12 16 12 16z" />
      <circle cx="12" cy="10.6" r="1" />
    </svg>
  );
}

/** Kode warna peringatan penerbangan (ICAO) seperti tercantum di VONA. */
export const AVIATION_COLOR = { GREEN: '#2fae4e', YELLOW: '#f2c200', ORANGE: '#f08a24', RED: '#e5383b' };
export const AVIATION_MEANING = {
  GREEN: 'Aktivitas normal, tidak ada erupsi',
  YELLOW: 'Aktivitas di atas normal',
  ORANGE: 'Erupsi berlangsung dengan sedikit/tanpa abu, atau peningkatan berpotensi erupsi',
  RED: 'Erupsi berlangsung dengan sebaran abu signifikan ke atmosfer',
};

export const HAZARD_ICON = { volcano: VolcanoIcon, earthquake: QuakeIcon, tsunami: TsunamiIcon, ground: LandslideIcon };
export const HAZARD_LABEL = { volcano: 'Gunung api', earthquake: 'Gempa bumi', tsunami: 'Tsunami', ground: 'Gerakan tanah' };

// ---------- HTML penanda peta (Leaflet divIcon) ----------
// Penanda beranimasi buatan GEO-SENTINEL. Animasi memakai CSS (lihat .mkv / .mkp di index.css) dan
// otomatis berhenti bila pengguna memilih "reduced motion". Semua HTML berasal dari aplikasi, bukan dari data.

const VOLCANO_SHADE = {
  1: ['#7fe0a0', '#1d7a3c'],
  2: ['#ffe680', '#c08f00'],
  3: ['#ffbe6b', '#c2550c'],
  4: ['#ff7b7b', '#9d1418'],
};

/** Gumpalan abu di sekitar (x, y); k = ukuran. */
const cloud = (x, y, k) => {
  const n = (v) => +(v * k).toFixed(2);
  return `M${+(x - n(2.6)).toFixed(2)} ${+(y + n(1.8)).toFixed(2)}a${n(2)} ${n(2)} 0 0 1 ${n(0.2)} ${n(-3.9)} ${n(2.7)} ${n(2.7)} 0 0 1 ${n(4.9)} ${n(-0.5)} ${n(2.2)} ${n(2.2)} 0 0 1 ${n(0.5)} ${n(4.4)}z`;
};

/**
 * Gunung api: lereng cekung bergradasi warna status dengan sisi bayangan dan gumpalan abu yang naik; bentuknya sama dengan
 * VolcanoIcon. Level III ke atas (atau sedang meletus) berlava pijar, level di bawahnya hanya puncak terang.
 */
function volcanoSvg(status, erupting) {
  const [lt, dk] = VOLCANO_SHADE[status] || VOLCANO_SHADE[1];
  const g = `gs-vg-${status}`;
  const heavy = status >= 3 || erupting;
  const puffs = heavy ? 4 : status === 2 ? 3 : 2;
  const smoke = Array.from({ length: puffs }, (_, i) => `<path class="puff p${i + 1}" d="${cloud(20 + (i % 2 ? 1.2 : -0.4), 14.5, (heavy ? 1.25 : 1) + i * 0.12)}"/>`).join('');
  const embers = heavy ? '<circle class="ember e1" cx="20" cy="14" r="1"/><circle class="ember e2" cx="19" cy="14" r=".9"/><circle class="ember e3" cx="21" cy="14" r=".8"/>' : '';
  return `<svg viewBox="0 0 40 40" class="mkv-svg" aria-hidden="true">
  <defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lt}"/><stop offset="1" stop-color="${dk}"/></linearGradient></defs>
  <ellipse cx="20" cy="35.8" rx="17.5" ry="2.4" fill="rgba(0,0,0,.4)"/>
  <g class="smoke s${status}${erupting ? ' erupting' : ''}">${smoke}</g>
  <g transform="translate(-1 -2.25) scale(1.75)">
    <path d="M1.6 21.4c3.4-1 5.2-3.5 6.8-6.9l1.5-3.3h4.2l1.5 3.3c1.6 3.4 3.4 5.9 6.8 6.9z" fill="url(#${g})" stroke="#15110e" stroke-width="1" stroke-linejoin="round"/>
    <path d="M12.6 11.2h1.5l1.5 3.3c1.6 3.4 3.4 5.9 6.8 6.9h-8.6c.7-3.3.5-7-1.2-10.2z" fill="rgba(0,0,0,.26)"/>
    <path d="M8.3 16.3c-.8 1.5-1.7 2.7-2.7 3.6" fill="none" stroke="rgba(255,255,255,.4)" stroke-width=".7" stroke-linecap="round"/>
    <path class="${heavy ? 'lava' : 'cap'}" d="M9.9 11.2h4.2l1.2 2.7c-.1 1.3-1.4 1.3-1.6.1-.2 2.4-.6 4.2-1.6 4.2s-1.2-1.6-1.4-3.2c-.4 1-1.7.8-1.9-.6z"/>
  </g>
  ${embers}
</svg>`;
}

/** Pin bergradasi; glyph digambar di kotak 24×24 lalu diletakkan di cakram gelap di kepala pin. */
function pinSvg(id, top, bottom, glyph) {
  return `<svg viewBox="0 0 32 42" class="mkp-svg" aria-hidden="true">
  <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>
  <path d="M16 41C12.6 36 2.8 25.6 2.8 15.8a13.2 13.2 0 0 1 26.4 0C29.2 25.6 19.4 36 16 41z" fill="url(#${id})" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
  <circle cx="16" cy="15.6" r="10.4" fill="rgba(12,12,18,.66)"/>
  <g transform="translate(7.6 7.2) scale(.7)" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round">${glyph}</g>
</svg>`;
}
// Glyph putih penanda: bentuknya sama dengan QuakeIcon, TsunamiIcon, dan LandslideIcon; class dipakai animasi CSS.
const QUAKE_GLYPH = '<path class="seis" d="M1 12.6h3.7l2.1-4.7 2.9 9.8 2.7-14 3 12.7 2.1-6.1 1.2 2.3H23" stroke-width="2.6"/>'; // tanpa retakan tanah: di ukuran peta hanya terlihat sebagai serpihan
const WAVE_GLYPH =
  '<g class="wave"><path d="M1.6 18.2c3.9-.5 5.5-3.7 7-7.6C10.4 5.8 12.9 2.6 17 2.6c3.1 0 5.3 2 5.5 4.9-1.6-1.1-3.4-1-4.6.2-1.9 1.8-1.5 5.3.6 7.7.9 1.1 2.1 2 3.9 2.8z" fill="#fff" fill-opacity=".28" stroke-width="1.7"/>' +
  '<path d="M10.3 7.3C11.9 4.3 14 2.6 17 2.6c3.1 0 5.3 2 5.5 4.9-1.6-1.1-3.4-1-4.6.2-.6.6-1 1.4-1.1 2.2-.9-1.2-2.3-1-2.7.5-.4-1.6-1.9-2.5-3.8-3.1z" fill="#fff" stroke-width="1"/></g>' +
  '<path class="sea" d="M3.4 21.8c1.5 0 1.5-.9 3-.9s1.5.9 2.9.9 1.5-.9 2.9-.9 1.5.9 2.9.9 1.5-.9 2.9-.9 1.5.9 2.9.9" stroke-width="1.6" stroke-opacity=".75"/>';
const SLIDE_GLYPH =
  '<path d="M2.4 20.8V5.2c0-1 1.1-1.6 1.9-1 1.9 1.5 2 3.5 2.5 5.5.6 2.3 1.9 3.5 4.2 4.3 2.6.9 3.9 2.2 5.1 4 .9 1.5 2.4 2.5 5 2.8z" fill="#fff" fill-opacity=".4" stroke-width="1.8"/>' +
  '<path class="rk k1" d="m11.6 6.3 2.7-.5 1.8 1.9-.5 2.6-2.5 1-2.2-1.6z" fill="#fff" stroke="none"/>' +
  '<path class="rk k2" d="m17.6 12.1 2.1.1 1 1.8-1.1 1.8-2.2-.1-.9-1.9z" fill="#fff" stroke="none"/>' +
  '<path class="trail" d="M9.4 3.4l1.6 1.5M17 8.6l1.3 1.5" stroke-width="1.4"/>';
// Titik pantauan: sasaran dengan lingkar geofence
const POINT_GLYPH = '<circle cx="12" cy="12" r="8.2" stroke-width="1.9" stroke-opacity=".75" stroke-dasharray="3.7 2.74"/><circle cx="12" cy="12" r="3.9" fill="#fff" stroke="none"/>';

/** Lencana gempa USGS: glyph gempa yang sama dengan pin, tetapi berbentuk bundar. */
const USGS_SVG = `<svg viewBox="0 0 32 32" class="mku-svg" aria-hidden="true">
  <defs><linearGradient id="gs-usgs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9df0e6"/><stop offset="1" stop-color="#12827a"/></linearGradient></defs>
  <circle cx="16" cy="16" r="14.8" fill="url(#gs-usgs)" stroke="#fff" stroke-width="1.5"/>
  <circle cx="16" cy="16" r="11.6" fill="rgba(12,12,18,.68)"/>
  <g transform="translate(6.64 6.4) scale(.78)" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round">${QUAKE_GLYPH}</g>
</svg>`;

export const markerHtml = {
  /** status 1–4; erupting = ada laporan letusan dalam 24 jam terakhir. */
  volcano: (status, erupting = false) => {
    const size = { 1: 26, 2: 32, 3: 40, 4: 46 }[status] || 24;
    const cls = `mk mkv lvl${status}${status >= 3 || erupting ? ' mk-pulse' : ''}${erupting ? ' erupting' : ''}`;
    return { html: `<div class="${cls}" style="width:${size}px;height:${size}px">${volcanoSvg(status, erupting)}</div>`, size };
  },
  earthquake: (mag, tsunami) => {
    const h = Math.round(Math.min(50, 34 + Math.max(0, (mag || 4.5) - 4.5) * 5));
    const w = Math.round(h * 0.76);
    const pin = tsunami ? pinSvg('gs-pin-ts', '#6fb8ff', '#1b5fb8', WAVE_GLYPH) : pinSvg('gs-pin-eq', '#b9a8ff', '#5a3fc0', QUAKE_GLYPH);
    return {
      html: `<div class="mk mkp ${tsunami ? 'ts' : 'eq'}" style="width:${w}px;height:${h}px"><span class="ripple"></span><span class="ripple r2"></span>${pin}</div>`,
      size: h,
      w,
      h,
      anchorBottom: true,
    };
  },
  ground: () => ({
    html: `<div class="mk mkp gm" style="width:30px;height:39px">${pinSvg('gs-pin-gm', '#e6b07a', '#8a5426', SLIDE_GLYPH)}</div>`,
    size: 39,
    w: 30,
    h: 39,
    anchorBottom: true,
  }),
  point: () => ({
    html: `<div class="mk mkp pt" style="width:28px;height:37px"><span class="ripple"></span>${pinSvg('gs-pin-pt', '#ffa060', '#d9530f', POINT_GLYPH)}</div>`,
    size: 37,
    w: 28,
    h: 37,
    anchorBottom: true,
  }),
  /** Gempa USGS: lencana bundar dengan gelombang menyebar, ukurannya mengikuti magnitudo. */
  usgs: (mag) => {
    const size = Math.round(Math.min(42, 25 + Math.max(0, (mag || 4.5) - 4.5) * 7));
    return { html: `<div class="mk mku" style="width:${size}px;height:${size}px"><span class="ripple"></span><span class="ripple r2"></span>${USGS_SVG}</div>`, size };
  },
  ringLabel: (text, color) => ({ html: `<div class="ring-label" style="--c:${color}">${text}</div>`, size: 18, w: 46, h: 18 }),
  dot: (color, size = 7) => ({ html: `<div class="mk-dot" style="width:${size}px;height:${size}px;background:${color}"></div>`, size }),
};

// ---------- Fasilitas (paparan) ----------
// Satu definisi bentuk dipakai untuk komponen React (legenda/tabel) dan HTML penanda peta.
const FAC_SHAPES = {
  permukiman: [['path', { d: 'M3 10.5 12 3l9 7.5V21H3z' }], ['path', { d: 'M9.5 21v-6h5v6' }]],
  pendidikan: [['path', { d: 'M2 9.5 12 4.5l10 5-10 5z' }], ['path', { d: 'M6 11.5v4.5c3.5 2.5 8.5 2.5 12 0v-4.5' }], ['path', { d: 'M22 9.5v5' }]],
  kesehatan: [['rect', { x: 3, y: 3, width: 18, height: 18, rx: 4 }], ['path', { d: 'M12 7.5v9M7.5 12h9' }]],
  ibadah: [['path', { d: 'M5 21v-6.5a7 7 0 0 1 14 0V21z' }], ['path', { d: 'M12 7.5V3.5' }], ['path', { d: 'M3 21h18' }], ['path', { d: 'M10 21v-3.5a2 2 0 0 1 4 0V21' }]],
};
const attrs = (o) => Object.entries(o).map(([k, v]) => `${k}="${v}"`).join(' ');
const facSvg = (k, stroke, size) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${stroke}" fill-opacity=".28" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${FAC_SHAPES[k].map(([t, a]) => `<${t} ${attrs(a)}/>`).join('')}</svg>`;

/** Ikon fasilitas sebagai komponen React (legenda & tabel). */
export function FacilityIcon({ kind, size = 14, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color} fillOpacity="0.22" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="fac-ico">
      {FAC_SHAPES[kind].map(([T, a], i) => (
        <T key={i} {...a} />
      ))}
    </svg>
  );
}

/** HTML penanda fasilitas (string statis buatan aplikasi); warna latar = zona KRB. */
export function facilityMarker(kind, bg) {
  return { html: `<div class="mk mk-fac" style="background:${bg}">${facSvg(kind, '#111', 12)}</div>`, size: 18 };
}

// ---------- Skala bahaya/kedekatan: merah → hijau ----------
// 4 tingkat dengan kecerahan naik bertahap (merah paling gelap, hijau paling terang) agar tetap
// terbaca oleh penderita buta warna merah-hijau. Setiap warna selalu disertai label teks.
export const DANGER = { 3: '#c62a2f', 2: '#e5652a', 1: '#eda52e', 0: '#a8eaab' };
export const DANGER_GRADIENT = `linear-gradient(90deg, ${DANGER[3]}, ${DANGER[2]}, ${DANGER[1]}, ${DANGER[0]})`;
export const KRB_COLOR = { 3: DANGER[3], 2: DANGER[2], 1: DANGER[1], 0: DANGER[0] };
export const GM_LEVEL = { Tinggi: 3, Menengah: 2, Rendah: 1, 'Sangat Rendah': 0 };
export const eqZoneLevel = (kelas) => (/tinggi/i.test(kelas || '') ? 3 : /menengah/i.test(kelas || '') ? 2 : /rendah/i.test(kelas || '') ? 1 : 0);

const PROX_LABEL = { 3: 'Sangat dekat', 2: 'Dekat', 1: 'Sedang', 0: 'Jauh' };

/**
 * Batas tingkat kedekatan [t1, t2, t3] dalam km: ≤t1 sangat dekat, ≤t2 dekat, ≤t3 sedang, selebihnya jauh.
 * Gunung api: relatif terhadap radius rekomendasi resmi bila tercantum.
 */
export const volcanoThresholds = (r) => (r ? [r, Math.max(2 * r, 10), Math.max(5 * r, 25)] : [5, 10, 25]);
export const QUAKE_THRESHOLDS = [25, 50, 100];
export const GROUND_THRESHOLDS = [5, 10, 25];

function levelFrom(d, [t1, t2, t3]) {
  return d <= t1 ? 3 : d <= t2 ? 2 : d <= t3 ? 1 : 0;
}
export function volcanoProximity(d, r) {
  const level = levelFrom(d, volcanoThresholds(r));
  return { level, label: level === 3 && r ? 'Di dalam radius rekomendasi' : PROX_LABEL[level] };
}
export function quakeProximity(d) {
  const level = levelFrom(d, QUAKE_THRESHOLDS);
  return { level, label: PROX_LABEL[level] };
}
export function groundProximity(d) {
  const level = levelFrom(d, GROUND_THRESHOLDS);
  return { level, label: PROX_LABEL[level] };
}
/** Gradasi bertahap: setiap tingkat menempati seperempat lintasan meter. */
export const DANGER_STEPS = `linear-gradient(90deg, ${DANGER[3]} 0%, ${DANGER[3]} 21%, ${DANGER[2]} 29%, ${DANGER[2]} 46%, ${DANGER[1]} 54%, ${DANGER[1]} 71%, ${DANGER[0]} 79%, ${DANGER[0]} 100%)`;
/** Cincin jarak di sekitar titik terpilih (km → tingkat). */
export const DISTANCE_RINGS = [
  { km: 5, level: 3 },
  { km: 10, level: 2 },
  { km: 25, level: 1 },
  { km: 50, level: 0 },
];

/** Pratinjau penanda peta (legenda, halaman Tentang): HTML yang sama dengan di peta. Statis kecuali animated. HTML berasal dari markerHtml (aplikasi sendiri, bukan data). */
export function MarkerPreview({ m, h = 18, animated = false }) {
  const w = Math.round(((m.w || m.size) / (m.h || m.size)) * h);
  const html = m.html.replace(/style="width:[^"]*"/, 'style="width:100%;height:100%"');
  return <i className={animated ? 'ml-mk live' : 'ml-mk'} style={{ width: w, height: h }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
}
