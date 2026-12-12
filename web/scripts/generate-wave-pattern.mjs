// Membuat public/wave.svg: pola garis gelombang untuk latar top bar.
// Garis sejajar bergelombang yang ketebalannya mengikuti amplitudo; fase antar-garis bergeser sehingga puncak
// membentuk aliran diagonal, dan amplitudo naik-turun perlahan sehingga muncul "gulungan" seperti bukit.
// Semua fungsi periodik terhadap lebar W, sehingga pola dapat diulang horizontal tanpa sambungan.
// Jalankan: node scripts/generate-wave-pattern.mjs
import fs from 'node:fs';

const W = 960; // lebar satu ulangan (px)
const H = 80; // tinggi pola
const STEP = 8; // jarak sampel sepanjang x
const SPACING = 5; // jarak dasar antar-garis
const TAU = Math.PI * 2;
const r = (n) => Math.round(n * 10) / 10;

// Gelombang utama: 6 siklus per ulangan; amplitudo diatur oleh selubung 2 siklus per ulangan.
const amp = (x, i) => 6.5 + 4.5 * Math.sin((TAU * x) / W * 2 + 0.7 + i * 0.03);
const center = (x, i, y0) =>
  y0 +
  amp(x, i) * Math.sin((TAU * x) / W * 6 + i * 0.3) + // riak utama, fase bergeser per garis → aliran diagonal
  9 * Math.sin((TAU * x) / W + i * 0.08); // alun panjang, membuat lapisan terlihat seperti bukit
// Ketebalan pita mengikuti amplitudo: tebal di gulungan besar, tipis di bagian tenang.
const width = (x, i) => 0.3 + 0.13 * amp(x, i);

const paths = [];
for (let i = 0, y0 = -30; y0 <= H + 30; i++, y0 += SPACING) { // rentang lebih lebar agar tepi atas/bawah tetap terisi
  const top = [];
  const bottom = [];
  for (let x = 0; x <= W; x += STEP) {
    const c = center(x, i, y0);
    const w = width(x, i) / 2;
    top.push(`${x} ${r(c - w)}`);
    bottom.push(`${x} ${r(c + w)}`);
  }
  paths.push(`M${top.join('L')}L${bottom.reverse().join('L')}Z`);
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<!-- Pola gelombang GEO-SENTINEL (dibuat oleh web/scripts/generate-wave-pattern.mjs) -->
<path fill="#f26a1b" d="${paths.join('')}"/>
</svg>
`;
fs.writeFileSync(new URL('../public/wave.svg', import.meta.url), svg);
console.log(`wave.svg: ${paths.length} garis, ${(svg.length / 1024).toFixed(1)} KB`);
