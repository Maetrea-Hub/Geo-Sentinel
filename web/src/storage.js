// localStorage yang tidak pernah menggagalkan aplikasi: bila browser memblokir penyimpanan situs, nilainya
// hanya diingat sampai halaman ditutup.
const memory = new Map();

export const storage = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return memory.get(key) ?? null;
    }
  },
  set(key, value) {
    memory.set(key, String(value));
    try {
      localStorage.setItem(key, value);
    } catch {
      /* cukup di memori */
    }
  },
  remove(key) {
    memory.delete(key);
    try {
      localStorage.removeItem(key);
    } catch {
      /* cukup di memori */
    }
  },
};
