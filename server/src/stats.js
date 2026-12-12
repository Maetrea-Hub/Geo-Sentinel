// Statistik kecil untuk analisis pola (murni, tanpa akses data). Dipakai patterns.js dan diuji di test/stats.test.js.

/** Peringkat 1..n; nilai sama mendapat rata-rata peringkat. */
export function ranks(values) {
  const order = values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const out = new Array(values.length);
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
    for (let k = i; k <= j; k++) out[order[k][1]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return out;
}

export function pearson(x, y) {
  const n = x.length;
  const mx = x.reduce((a, b) => a + b, 0) / n;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

/** Autokorelasi satu hari: aktivitas gunung hari ini mirip kemarin, jadi hari-hari itu bukan bukti yang saling lepas. */
const lag1 = (x) => (x.length > 3 ? pearson(x.slice(0, -1), x.slice(1)) ?? 0 : 0);

function normalTail(z) {
  const t = 1 / (1 + 0.2316419 * z);
  const d = Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);
  return d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
}

/**
 * Korelasi Spearman dengan jumlah data efektif (dikurangi sesuai autokorelasi) dan nilai p dua sisi
 * (transformasi Fisher, ragam 1,06/(n−3) untuk peringkat). null bila salah satu deret tidak bervariasi.
 */
export function spearman(x, y) {
  const n = x.length;
  if (n < 10) return null;
  const rx = ranks(x);
  const ry = ranks(y);
  const rho = pearson(rx, ry);
  if (rho == null) return null;
  const a = lag1(rx) * lag1(ry);
  const nEff = Math.max(4, Math.min(n, (n * (1 - a)) / (1 + a)));
  const z = Math.abs(Math.atanh(Math.max(-0.999999, Math.min(0.999999, rho)))) * Math.sqrt((nEff - 3) / 1.06);
  return { rho, n, nEff, p: Math.min(1, 2 * normalTail(z)) };
}
