// Semua data diambil dari backend GEO-SENTINEL (bukan langsung dari MAGMA) sesuai aturan.
import { storage } from './storage';

const USER_KEY = 'gs_user_id';
if (!storage.get(USER_KEY) && storage.get('hr_user_id')) storage.set(USER_KEY, storage.get('hr_user_id'));

async function request(path, { method = 'GET', body, auth = false, again = false } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  const userId = auth ? await ensureUser() : null;
  if (userId) headers['X-User-Id'] = userId;
  const res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  // Mode luring: service worker menandai jawaban dari salinan tersimpan (lihat public/sw.js)
  if (method === 'GET') {
    const off = res.headers.get('x-gs-offline');
    window.dispatchEvent(new CustomEvent(off ? 'gs-offline' : 'gs-fresh', { detail: off ? { reason: off, savedAt: res.headers.get('x-gs-saved-at') } : null }));
  }
  if (res.status === 401 && auth) {
    // Server tidak mengenal id ini (mis. basis datanya baru): buat id baru dan ulangi sekali. Id yang sudah diperbarui
    // oleh permintaan lain yang berjalan bersamaan tidak boleh ikut terhapus.
    if (storage.get(USER_KEY) === userId) storage.remove(USER_KEY);
    if (!again) return request(path, { method, body, auth, again: true });
  }
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

let userPromise = null;
export function ensureUser() {
  const saved = storage.get(USER_KEY);
  if (saved) return Promise.resolve(saved);
  if (!userPromise) {
    userPromise = request('/api/users', { method: 'POST' })
      .then((r) => {
        storage.set(USER_KEY, r.userId);
        return r.userId;
      })
      .finally(() => {
        userPromise = null; // bila gagal, permintaan berikutnya mencoba lagi
      });
  }
  return userPromise;
}

export const api = {
  health: () => request('/api/health'),
  volcanoes: () => request('/api/volcanoes'),
  volcano: (code) => request(`/api/volcanoes/${encodeURIComponent(code)}`),
  exposure: (code) => request(`/api/volcanoes/${encodeURIComponent(code)}/exposure`),
  earthquakes: () => request('/api/earthquakes'),
  groundMovements: () => request('/api/ground-movements'),
  analyze: (lat, lng) => request(`/api/analyze?lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}`),
  rain: (lat, lng) => request(`/api/rain?lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}`),
  rainMap: () => request('/api/rain/map'),
  usgs: () => request('/api/usgs/earthquakes'),
  advice: (lat, lng) => request(`/api/advice?lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}`),
  me: () => request('/api/me', { auth: true }),
  points: () => request('/api/points', { auth: true }),
  addPoint: (p) => request('/api/points', { method: 'POST', body: p, auth: true }),
  updatePoint: (id, p) => request(`/api/points/${id}`, { method: 'PATCH', body: p, auth: true }),
  geofence: (id, days = 30) => request(`/api/points/${id}/geofence?days=${days}`, { auth: true }),
  overview: () => request('/api/overview'),
  places: () => request('/api/places'),
  capActive: () => request('/api/cap/active'),
  highlights: () => request('/api/highlights'),
  wmsLayers: () => request('/api/wms/layers'),
  wmsInfo: (i, lat, lng, z, period) => request(`/api/wms/info/${i}?lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}&z=${z}${period ? `&period=${period}` : ''}`),
  cameras: () => request('/api/cameras/highlight'),
  history: (region) => request(`/api/history/overview${region ? `?${new URLSearchParams(region)}` : ''}`),
  patterns: () => request('/api/history/patterns'),
  archive: (kind, days = 365, region) => request(`/api/history/events?${new URLSearchParams({ kind, days, ...(region || {}) })}`),
  provinces: () => request('/api/area/provinces'),
  cities: (provinceId) => request(`/api/area/provinces/${encodeURIComponent(provinceId)}/cities`),
  districts: (cityId) => request(`/api/area/cities/${encodeURIComponent(cityId)}/districts`),
  activity: (code, days = 30) => request(`/api/volcanoes/${encodeURIComponent(code)}/activity?days=${days}`),
  deletePoint: (id) => request(`/api/points/${id}`, { method: 'DELETE', auth: true }),
  alerts: ({ limit, before } = {}) => request(`/api/alerts${limit || before ? `?${new URLSearchParams({ ...(limit ? { limit } : {}), ...(before ? { before } : {}) })}` : ''}`, { auth: true }),
  monitor: () => request('/api/monitor'),
  enableNtfy: () => request('/api/ntfy', { method: 'POST', auth: true }),
  pushKey: () => request('/api/push/key'),
  subscribePush: (sub) => request('/api/push/subscribe', { method: 'POST', body: sub, auth: true }),
  unsubscribePush: () => request('/api/push/subscribe', { method: 'DELETE', auth: true }),
  disableNtfy: () => request('/api/ntfy', { method: 'DELETE', auth: true }),
  testNotify: () => request('/api/notify/test', { method: 'POST', auth: true }),
  simulate: (type) => request('/api/demo/simulate', { method: 'POST', body: { type }, auth: true }),
};

export { STATUS_COLOR } from './icons';

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export const monthLabel = (ym) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(2, 4)}`;

export function fmtTime(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  // Sertakan zona waktu (WIB/WITA/WIT): pengguna dan kejadian bisa berada di zona berbeda
  return d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
}

export function fmtAgo(iso) {
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.round(ms / 60000);
  if (m < 1) return 'baru saja';
  if (m < 60) return `${m} menit lalu`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} jam lalu`;
  return `${Math.round(h / 24)} hari lalu`;
}

export const km = (n) => (n == null ? '-' : `${n.toLocaleString('id-ID', { maximumFractionDigits: 1 })} km`);
