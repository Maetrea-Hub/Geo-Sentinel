// Membuat THIRD_PARTY_LICENSES.md dari paket runtime yang benar-benar terpasang (server + bundel web).
// Jalankan di folder server: npm run licenses
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const LICENSE_FILE = /^(licen[sc]e|copying)(\.|-|$)/i;

/** Paket runtime menurut package-lock (tanpa devDependencies). */
function runtimePackages(dir) {
  const lock = readJson(path.join(ROOT, dir, 'package-lock.json'));
  return Object.entries(lock.packages)
    .filter(([p, v]) => p && !v.dev && !v.optional && !p.includes('@types/') && !p.endsWith('/csstype'))
    .map(([p]) => path.join(ROOT, dir, p))
    .filter((p) => fs.existsSync(path.join(p, 'package.json')));
}

function info(dir) {
  const pkg = readJson(path.join(dir, 'package.json'));
  const file = fs.readdirSync(dir).find((f) => LICENSE_FILE.test(f));
  const text = file ? fs.readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n').trim() : '';
  const copyright = [...new Set(text.split('\n').map((l) => l.trim()).filter((l) => /^(\(c\)|©|copyright\s+(\(c\)|©|\d|[A-Z]))/i.test(l)))].join('; ');
  const author = typeof pkg.author === 'string' ? pkg.author : pkg.author?.name;
  return { name: pkg.name, version: pkg.version, license: pkg.license, text, copyright: copyright || author || '-' };
}

const groups = { 'Server (runtime)': runtimePackages('server').map(info), 'Web (bundel yang dikirim ke browser)': runtimePackages('web').map(info) };
const all = Object.values(groups).flat();
const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/</g, '&lt;');
const table = (rows) => ['| Paket | Versi | Lisensi | Hak cipta |', '|---|---|---|---|', ...rows.sort((a, b) => a.name.localeCompare(b.name)).map((r) => `| ${r.name} | ${r.version} | ${r.license} | ${cell(r.copyright)} |`)].join('\n');

// Satu contoh teks lengkap per jenis lisensi; baris hak cipta tiap paket ada di tabel di atas
const texts = new Map();
for (const r of all) {
  const cur = texts.get(r.license);
  if (r.text && (!cur || r.text.length > 400 && r.text.length < cur.text.length)) texts.set(r.license, r);
}
const out = `# Lisensi pihak ketiga

Daftar paket open source yang dipakai GEO-SENTINEL saat berjalan, beserta hak cipta dan teks lisensinya.
Dibuat otomatis dari paket yang terpasang dengan \`npm run licenses\` (folder \`server\`). Data, peta, dan layanan luar tercantum di README.

${Object.entries(groups)
  .map(([title, rows]) => `## ${title}\n\n${table(rows)}`)
  .join('\n\n')}

## Teks lisensi

Teks di bawah mewakili setiap jenis lisensi; pemegang hak cipta tiap paket mengikuti tabel di atas.

${[...texts.entries()]
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([lic, r]) => `### ${lic}\n\nContoh dari paket \`${r.name}\`:\n\n\`\`\`text\n${r.text}\n\`\`\``)
  .join('\n\n')}
`;
fs.writeFileSync(path.join(ROOT, 'THIRD_PARTY_LICENSES.md'), out);
console.log(`${all.length} paket, ${texts.size} jenis lisensi → THIRD_PARTY_LICENSES.md`);
const missing = all.filter((r) => !r.license);
if (missing.length) console.warn('Tanpa lisensi:', missing.map((r) => r.name).join(', '));
