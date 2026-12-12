// Pencocokan teks lokasi ke provinsi (nama resmi dari /api/v2/area/provinces).
// Dipakai untuk arsip kajian gempa (API filter gempa tidak punya id provinsi) dan nama provinsi gunung api.
// Urutan penting: aturan yang lebih spesifik dicek dulu (mis. MALUKU UTARA sebelum MALUKU).

export const norm = (s) =>
  String(s || '')
    .toUpperCase()
    .replace(/^(KABUPATEN|KAB\.?|KOTA)\s+/, '')
    .replace(/[^A-Z0-9]/g, '');

/** Kabupaten/kota yang sama? "KOTA X" dan "KABUPATEN X" dibedakan; tanpa prefiks dianggap kabupaten. */
export function sameRegency(a, b) {
  const isCity = (s) => /^\s*KOTA\b/i.test(String(s || ''));
  return Boolean(a && b) && norm(a) === norm(b) && isCity(a) === isCity(b);
}

const RULES = [
  ['ACEH', ['ACEH', 'SABANG', 'SINABANG', 'SIMEULUE', 'JANTHO', 'GAYOLUES', 'MEULABOH', 'SINGKIL']],
  ['KEPULAUAN RIAU', ['KEPRI', 'KEPULAUANRIAU', 'BATAM', 'NATUNA', 'ANAMBAS']],
  ['KEPULAUAN BANGKA BELITUNG', ['BABEL', 'BANGKABELITUNG', 'BELITUNG']],
  ['NUSA TENGGARA BARAT', ['NTB', 'NUSATENGGARABARAT', 'LOMBOK', 'SUMBAWA', 'BIMA', 'DOMPU']],
  ['NUSA TENGGARA TIMUR', ['NTT', 'NUSATENGGARATIMUR', 'SUMBA', 'WAIKABUBAK', 'WAINGAPU', 'ALOR', 'MBAY', 'NAGEKEO', 'TAMBOLAKA', 'KODI', 'WANOKAKA', 'KUPANG', 'FLORES', 'LARANTUKA', 'LEMBATA', 'ROTENDAO', 'PALUE']],
  ['MALUKU UTARA', ['MALUT', 'MALUKUUTARA', 'TERNATE', 'JAILOLO', 'HALMAHERA', 'LABUHA', 'DARUBA', 'PULAUDOI', 'MOROTAI', 'TIDORE', 'SANANA']],
  ['MALUKU', ['MALUKU', 'AMBON', 'SAUMLAKI', 'TANIMBAR', 'TIAKUR', 'SERAM', 'BANDANEIRA', 'LAUTBANDA', 'LANGGUR', 'KEPARU', 'NAMROLE', 'BURUSELATAN', 'PULAUBURU', 'MASOHI', 'KOTATUAL']],
  ['PAPUA BARAT DAYA', ['PAPUABARATDAYA', 'RAJAAMPAT', 'SORONG']],
  ['PAPUA BARAT', ['PAPUABRT', 'PAPUABARAT', 'MANOKWARI', 'KAIMANA', 'RANSIKI', 'ARFAK', 'FAKFAK', 'BINTUNI']],
  ['PAPUA PEGUNUNGAN', ['PAPUAPGNGN', 'PAPUAPEGUNUNGAN', 'WAMENA', 'JAYAWIJAYA', 'MAMBERAMOTENGAH', 'YAHUKIMO', 'TOLIKARA']],
  ['PAPUA SELATAN', ['PAPUASELATAN', 'BOVENDIGOEL', 'MERAUKE', 'TANAHMERAH', 'MAPPI', 'ASMAT']],
  ['PAPUA TENGAH', ['PAPUATENGAH', 'PUNCAKJAYA', 'NABIRE', 'MIMIKA', 'TIMIKA', 'PANIAI']],
  ['PAPUA', ['PAPUA', 'JAYAPURA', 'SARMI', 'KEEROM', 'BIAK', 'SUPIORI', 'WAROPEN']],
  ['SULAWESI UTARA', ['SULUT', 'SULAWESIUTARA', 'MELONGUANE', 'TALAUD', 'TAHUNA', 'SANGIHE', 'SITARO', 'TOMOHON', 'BOLAANG', 'TUTUYAN', 'MANADO', 'BITUNG', 'MINAHASA']],
  ['SULAWESI TENGAH', ['SULTENG', 'SULAWESITENGAH', 'PALU', 'BUOL', 'TOLITOLI', 'MOROWALI', 'BUNGKU', 'BANGGAI', 'POSO', 'DONGGALA', 'LUWUK']],
  ['SULAWESI SELATAN', ['SULSEL', 'SULAWESISELATAN', 'SELAYAR', 'MAKASSAR', 'TORAJA', 'LUWU', 'PAREPARE']],
  ['SULAWESI TENGGARA', ['SULTRA', 'SULAWESITENGGARA', 'KENDARI', 'BUTON', 'WAKATOBI']],
  ['SULAWESI BARAT', ['SULBAR', 'SULAWESIBARAT', 'MAMUJU', 'MAJENE']],
  ['GORONTALO', ['GORONTALO']],
  ['KALIMANTAN UTARA', ['KALTARA', 'KALIMANTANUTARA', 'TARAKAN', 'NUNUKAN']],
  ['KALIMANTAN BARAT', ['KALBAR', 'KALIMANTANBARAT', 'PONTIANAK']],
  ['KALIMANTAN TENGAH', ['KALTENG', 'KALIMANTANTENGAH', 'PALANGKARAYA']],
  ['KALIMANTAN SELATAN', ['KALSEL', 'KALIMANTANSELATAN', 'BANJARMASIN']],
  ['KALIMANTAN TIMUR', ['KALTIM', 'KALIMANTANTIMUR', 'BALIKPAPAN', 'SAMARINDA']],
  ['SUMATERA UTARA', ['SUMUT', 'SUMATERAUTARA', 'SUMATRAUTARA', 'NIAS', 'PANGURURAN', 'PADANGLAWAS', 'SIDIMPUAN', 'MEDAN', 'SIBOLGA', 'KARO', 'BERASTAGI', 'DELISERDANG']],
  ['SUMATERA BARAT', ['SUMBAR', 'SUMATERABARAT', 'SUMATRABARAT', 'MENTAWAI', 'SIBERUT', 'TUAPEJAT', 'PESISIRSELATAN', 'PADANG']],
  ['SUMATERA SELATAN', ['SUMSEL', 'SUMATERASELATAN', 'SUMATRASELATAN', 'PALEMBANG']],
  ['BENGKULU', ['BENGKULU', 'ENGGANO', 'MUKOMUKO', 'KAUR', 'LEBONG']],
  ['LAMPUNG', ['LAMPUNG', 'TANGGAMUS', 'KRUI', 'PESISIRBARAT']],
  ['JAMBI', ['JAMBI', 'KERINCI']],
  ['RIAU', ['RIAU', 'PEKANBARU']],
  ['DKI JAKARTA', ['DKI', 'JAKARTA']],
  ['BANTEN', ['BANTEN', 'PANDEGLANG', 'BAYAH', 'SUMUR', 'LEBAK', 'SERANG']],
  ['DI YOGYAKARTA', ['DIY', 'YOGYAKARTA', 'GUNUNGKIDUL', 'BANTUL', 'SLEMAN']],
  ['JAWA BARAT', ['JABAR', 'JAWABARAT', 'SUKABUMI', 'INDRAMAYU', 'PANGANDARAN', 'CIANJUR', 'GARUT', 'TASIKMALAYA', 'BANDUNG', 'BOGOR', 'MAJALENGKA']],
  ['JAWA TENGAH', ['JATENG', 'JAWATENGAH', 'JEPARA', 'CILACAP', 'KEBUMEN', 'WONOGIRI']],
  ['JAWA TIMUR', ['JATIM', 'JAWATIMUR', 'PACITAN', 'MALANG', 'JEMBER', 'BANYUWANGI', 'LUMAJANG', 'BLITAR']],
  ['BALI', ['BALI', 'JEMBRANA', 'BULELENG', 'NUSADUA', 'KARANGASEM']],
];

/** Provinsi pertama yang cocok untuk satu teks lokasi gempa (atau null). */
export function provinceOf(...texts) {
  for (const t of texts) {
    const n = norm(t);
    if (!n) continue;
    for (const [name, keys] of RULES) if (keys.some((k) => n.includes(k))) return name;
  }
  return null;
}

/** Semua provinsi yang disebut dalam teks (gunung api bisa berada di dua provinsi). */
export function provincesIn(text) {
  const n = norm(text);
  const out = new Set();
  let rest = n;
  for (const [name, keys] of RULES) {
    if (keys.some((k) => rest.includes(k))) {
      out.add(name);
      // hapus kata kunci spesifik agar "MALUKUUTARA" tidak ikut dihitung sebagai "MALUKU"
      for (const k of keys) rest = rest.split(k).join('');
    }
  }
  return out;
}

/** Apakah nama kabupaten/kota/kecamatan muncul di teks lokasi (tanpa prefiks KABUPATEN/KOTA). */
export function mentions(text, placeName) {
  const p = norm(placeName);
  return p.length >= 3 && norm(text).includes(p);
}
