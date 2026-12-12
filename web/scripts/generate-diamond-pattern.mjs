// Membuat public/diamond-fade.svg: gradasi geometris belah ketupat untuk kartu angka di Dashboard.
// Arahnya 45°: paling rapat di sudut kiri bawah, lalu mengecil ke kanan atas sampai hilang sejauh REACH.
// Dipakai sebagai mask CSS berukuran tetap di sudut kartu, jadi warnanya mengikuti kartu (--c) dan tidak ikut melar.
// Jalankan: node scripts/generate-diamond-pattern.mjs
import fs from 'node:fs';

const COL = 12; // jarak antarkolom (px)
const ROW = COL / 2; // baris genap mengisi sela baris ganjil
const REACH = 124; // x + y (dari sudut kiri bawah) tempat pola habis
const GAP = 0.5; // celah tipis antarbentuk di bagian paling rapat
const MIN = 0.55; // lebih kecil dari ini tidak digambar
const r = (n) => Math.round(n * 100) / 100;

let d = '';
for (let i = 0; i * ROW <= REACH; i++) {
  for (let x = i % 2 ? ROW : 0; x + i * ROW <= REACH; x += COL) {
    const up = i * ROW;
    const s = (ROW - GAP) * (1 - (x + up) / REACH) ** 1.1; // setengah diagonal
    if (s >= MIN) d += `M${r(x)} ${r(REACH - up - s)}l${r(s)} ${r(s)}-${r(s)} ${r(s)}-${r(s)}-${r(s)}z`;
  }
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${REACH}" height="${REACH}" viewBox="0 0 ${REACH} ${REACH}"><path d="${d}"/></svg>\n`;
fs.writeFileSync(new URL('../public/diamond-fade.svg', import.meta.url), svg);
console.log(`diamond-fade.svg ${REACH}×${REACH}, ${(svg.length / 1024).toFixed(1)} KB`);
