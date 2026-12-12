/** Batasi pekerjaan bersamaan: paling banyak `max` berjalan, sisanya antre sesuai urutan datang. */
export function limiter(max) {
  let active = 0;
  const waiting = [];
  return async (fn) => {
    if (active >= max) await new Promise((r) => waiting.push(r));
    else active++;
    try {
      return await fn();
    } finally {
      const next = waiting.shift();
      if (next) next(); // serahkan slot langsung ke antrean berikutnya
      else active--;
    }
  };
}
